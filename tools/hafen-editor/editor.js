// Hafen-Editor: Elemente über dem Satellitenbild ansehen und bearbeiten.
// Läuft ohne Build (ES-Modul). Start: npx vite tools/hafen-editor  (oder ein beliebiger statischer Server in diesem Ordner)
// Koordinaten der Elemente in Metern (x Ost, y Nord) relativ zum Ursprung des Hafens.

const STYLE = {
  land: { fill: 'rgba(150,150,150,.45)', edge: '#5a5a5a', kind: 'poly' },
  strand: { fill: 'rgba(240,220,150,.5)', edge: '#c8aa5a', kind: 'poly' },
  mole: { fill: 'rgba(120,95,70,.6)', edge: '#463223', kind: 'poly' },
  fahrwasser: { fill: 'rgba(60,140,255,.2)', edge: 'rgba(60,140,255,.8)', kind: 'poly' },
  zone: { fill: 'rgba(60,220,90,.25)', edge: '#28c846', kind: 'poly' },
  kaimauer: { edge: '#1e1e1e', kind: 'line', width: 1.2 },
  steg: { edge: 'rgba(205,150,80,.95)', kind: 'line' },
  boxen: { edge: 'rgba(255,230,0,.8)', kind: 'pier' },
  dalbe: { edge: '#fa3c3c', kind: 'point' },
  boot: { edge: '#fff', kind: 'point' },
};
const NEW_DEFAULTS = { steg: { width: 2.5 }, boxen: { side: 1, count: 10, length: 10, width: 4.2, geschaetzt: false }, dalbe: { r: 0.15 }, boot: { heading: 0, length: 10, beam: 3.4 } };

const $ = (id) => document.getElementById(id);
const cv = $('c');
const ctx = cv.getContext('2d');
let H = null; // Hafen
let meta = null; // Satellitenbild
let img = null;
let view = { s: 1, x: 0, y: 0 }; // Bildschirm = Bildpixel * s + (x, y)
let sel = -1;
let drawing = null; // {type, pts}
let drag = null;

const mpp = () => meta.metersPerPixel;
// Meter -> Satellitenbild-Pixel -> Bildschirm
const toImg = (p) => [p[0] / mpp() + H.satellite.originPx[0], -p[1] / mpp() + H.satellite.originPx[1]];
const toScr = (p) => { const q = toImg(p); return [q[0] * view.s + view.x, q[1] * view.s + view.y]; };
const fromScr = (x, y) => { const ix = (x - view.x) / view.s, iy = (y - view.y) / view.s; return [round((ix - H.satellite.originPx[0]) * mpp()), round(-(iy - H.satellite.originPx[1]) * mpp())]; };
const round = (v) => Math.round(v * 100) / 100;

async function loadIndex() {
  const ids = await (await fetch('haefen/index.json')).json();
  $('harbor').innerHTML = ids.map((id) => `<option>${id}</option>`).join('');
  $('harbor').onchange = () => load($('harbor').value);
  await load(ids[0]);
}

async function load(id) {
  H = await (await fetch(`haefen/${id}.json`)).json();
  meta = await (await fetch(`satellit/${H.satellite.id}.json`)).json();
  img = new Image();
  img.src = `satellit/${H.satellite.id}.jpg`;
  await img.decode();
  $('attr').textContent = `Bild: ${meta.attribution}`;
  const [x0, y0, x1, y1] = H.satellite.crop;
  const r = cv.getBoundingClientRect();
  view.s = Math.min(r.width / (x1 - x0), r.height / (y1 - y0));
  view.x = -x0 * view.s;
  view.y = -y0 * view.s;
  sel = -1;
  list();
  draw();
}

function pointsOf(e) {
  return e.poly ?? e.line ?? e.pier ?? (e.pos ? [e.pos] : []);
}

function draw() {
  const r = cv.getBoundingClientRect();
  if (cv.width !== r.width * devicePixelRatio) {
    cv.width = r.width * devicePixelRatio;
    cv.height = r.height * devicePixelRatio;
  }
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  ctx.clearRect(0, 0, r.width, r.height);
  if (!H) return;
  ctx.drawImage(img, view.x, view.y, img.width * view.s, img.height * view.s);
  ctx.globalAlpha = $('alpha').value / 100;
  H.elements.forEach((e, i) => drawEl(e, i === sel));
  ctx.globalAlpha = 1;
  if (drawing) {
    ctx.strokeStyle = '#ff00ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    drawing.pts.forEach((p, k) => { const s = toScr(p); k ? ctx.lineTo(...s) : ctx.moveTo(...s); });
    ctx.stroke();
  }
  // Maßstab
  const bar = (50 / mpp()) * view.s;
  ctx.fillStyle = '#000';
  ctx.fillRect(12, r.height - 22, bar, 5);
  ctx.fillStyle = '#fff';
  ctx.fillText('50 m', 16 + bar, r.height - 16);
}

function drawEl(e, selected) {
  const st = STYLE[e.type] ?? { edge: '#f0f', kind: 'line' };
  const px = mpp() / view.s; // Meter je Bildschirmpixel
  ctx.lineWidth = selected ? 3 : 1;
  if (st.kind === 'poly') {
    ctx.beginPath();
    e.poly.forEach((p, k) => { const s = toScr(p); k ? ctx.lineTo(...s) : ctx.moveTo(...s); });
    ctx.closePath();
    ctx.fillStyle = st.fill;
    ctx.fill();
    ctx.strokeStyle = selected ? '#ff00ff' : st.edge;
    ctx.stroke();
  } else if (st.kind === 'line') {
    ctx.beginPath();
    e.line.forEach((p, k) => { const s = toScr(p); k ? ctx.lineTo(...s) : ctx.moveTo(...s); });
    ctx.strokeStyle = selected ? '#ff00ff' : st.edge;
    ctx.lineWidth = Math.max(selected ? 3 : 1, (e.width ?? st.width ?? 2) / px);
    ctx.lineJoin = 'round';
    ctx.stroke();
  } else if (e.type === 'boxen') {
    const [a, b] = [e.pier[0], e.pier[e.pier.length - 1]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const n = [u[1] * e.side, -u[0] * e.side];
    const w = Math.min(e.width, len / Math.max(1, e.count));
    ctx.strokeStyle = selected ? '#ff00ff' : st.edge;
    for (let k = 0; k <= e.count && k * w <= len + 0.01; k++) {
      const p = [a[0] + u[0] * k * w, a[1] + u[1] * k * w];
      const q = [p[0] + n[0] * e.length, p[1] + n[1] * e.length];
      ctx.beginPath();
      ctx.moveTo(...toScr(p));
      ctx.lineTo(...toScr(q));
      ctx.stroke();
      const s = toScr(q);
      if (e.dalben === false) continue;
      if (e.geschaetzt) {
        ctx.save();
        ctx.strokeStyle = '#fa3c3c';
        ctx.strokeRect(s[0] - 2.5, s[1] - 2.5, 5, 5);
        ctx.restore();
      } else {
        ctx.fillStyle = '#fa3c3c';
        ctx.fillRect(s[0] - 2, s[1] - 2, 4, 4);
      }
    }
  } else if (e.type === 'dalbe') {
    const s = toScr(e.pos);
    ctx.fillStyle = selected ? '#ff00ff' : st.edge;
    ctx.beginPath();
    ctx.arc(s[0], s[1], Math.max(3, (e.r ?? 0.15) / px), 0, 7);
    ctx.fill();
  } else if (e.type === 'boot') {
    const s = toScr(e.pos);
    ctx.save();
    ctx.translate(...s);
    ctx.rotate((e.heading * Math.PI) / 180);
    const L = e.length / px / 2, B = e.beam / px / 2;
    ctx.beginPath();
    ctx.moveTo(0, -L);
    ctx.lineTo(B, -L * 0.3);
    ctx.lineTo(B * 0.8, L);
    ctx.lineTo(-B * 0.8, L);
    ctx.lineTo(-B, -L * 0.3);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.fill();
    ctx.strokeStyle = selected ? '#ff00ff' : '#fff';
    ctx.stroke();
    ctx.restore();
  }
  if (selected)
    for (const p of pointsOf(e)) {
      const s = toScr(p);
      ctx.fillStyle = '#ff00ff';
      ctx.fillRect(s[0] - 4, s[1] - 4, 8, 8);
    }
}

function list() {
  $('list').innerHTML = H.elements
    .map((e, i) => `<div data-i="${i}" class="${i === sel ? 'sel' : ''}"><span class="sw" style="background:${STYLE[e.type]?.fill ?? STYLE[e.type]?.edge}"></span>${e.type}${e.label ? ' – ' + e.label : ''}</div>`)
    .join('');
  for (const d of $('list').children) d.onclick = () => select(+d.dataset.i);
  props();
}

function select(i) {
  sel = i;
  list();
  draw();
}

function props() {
  const e = H.elements[sel];
  if (!e) return ($('props').innerHTML = '');
  const keys = Object.keys(e).filter((k) => !['type', 'poly', 'line', 'pier', 'pos'].includes(k));
  $('props').innerHTML =
    `<h2>${e.type}</h2>` +
    keys
      .map((k) =>
        typeof e[k] === 'boolean'
          ? `<label><input data-k="${k}" type="checkbox" ${e[k] ? 'checked' : ''}> ${k}</label>`
          : `<label>${k}<input data-k="${k}" type="${typeof e[k] === 'number' ? 'number' : 'text'}" step="0.1" value="${e[k]}"></label>`,
      )
      .join('') +
    `<button id="del">Löschen</button>`;
  for (const inp of $('props').querySelectorAll('input'))
    inp.oninput = () => {
      e[inp.dataset.k] = inp.type === 'checkbox' ? inp.checked : inp.type === 'number' ? Number(inp.value) : inp.value;
      draw();
    };
  $('del').onclick = remove;
}

function remove() {
  if (sel < 0) return;
  H.elements.splice(sel, 1);
  sel = -1;
  list();
  draw();
}

function hit(x, y) {
  // Punkt eines gewählten Elements?
  if (sel >= 0) {
    const pts = pointsOf(H.elements[sel]);
    for (let k = 0; k < pts.length; k++) {
      const s = toScr(pts[k]);
      if (Math.hypot(s[0] - x, s[1] - y) < 8) return { el: sel, pt: k };
    }
  }
  // sonst das oberste Element in der Nähe (Punkte, Linien, Flächen)
  for (let i = H.elements.length - 1; i >= 0; i--) {
    const e = H.elements[i];
    const pts = pointsOf(e).map(toScr);
    if (e.poly && inside([x, y], pts)) return { el: i };
    for (let k = 0; k < pts.length; k++) {
      const a = pts[k], b = pts[k + 1] ?? pts[k];
      if (segDist([x, y], a, b) < 6) return { el: i };
    }
  }
  return null;
}
const inside = (p, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++)
    if (poly[i][1] > p[1] !== poly[j][1] > p[1] && p[0] < ((poly[j][0] - poly[i][0]) * (p[1] - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0]) c = !c;
  return c;
};
const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
};

function finish() {
  if (!drawing) return;
  const { type, pts } = drawing;
  const st = STYLE[type];
  const e = { type, label: '', ...(NEW_DEFAULTS[type] ?? {}) };
  if (st.kind === 'poly' && pts.length >= 3) e.poly = pts;
  else if (st.kind === 'line' && pts.length >= 2) e.line = pts;
  else if (st.kind === 'pier' && pts.length >= 2) e.pier = [pts[0], pts[pts.length - 1]];
  else if (st.kind === 'point' && pts.length >= 1) e.pos = pts[0];
  else return cancel();
  H.elements.push(e);
  drawing = null;
  for (const b of $('types').children) b.classList.remove('on');
  select(H.elements.length - 1);
}
function cancel() {
  drawing = null;
  for (const b of $('types').children) b.classList.remove('on');
  draw();
}

$('types').innerHTML = Object.keys(STYLE).map((t) => `<button data-t="${t}">${t}</button>`).join('');
for (const b of $('types').children)
  b.onclick = () => {
    cancel();
    drawing = { type: b.dataset.t, pts: [] };
    b.classList.add('on');
  };

cv.addEventListener('contextmenu', (ev) => ev.preventDefault());
cv.addEventListener('mousedown', (ev) => {
  const r = cv.getBoundingClientRect();
  const x = ev.clientX - r.left, y = ev.clientY - r.top;
  if (ev.button === 2) return (drag = { pan: true, x, y, vx: view.x, vy: view.y });
  if (drawing) {
    drawing.pts.push(fromScr(x, y));
    if (STYLE[drawing.type].kind === 'point') finish();
    else draw();
    return;
  }
  const h = hit(x, y);
  if (!h) return select(-1);
  if (h.el !== sel) select(h.el);
  if (h.pt !== undefined) drag = { el: h.el, pt: h.pt };
  else drag = { el: h.el, move: fromScr(x, y) };
});
cv.addEventListener('mousemove', (ev) => {
  if (!drag) return;
  const r = cv.getBoundingClientRect();
  const x = ev.clientX - r.left, y = ev.clientY - r.top;
  if (drag.pan) {
    view.x = drag.vx + x - drag.x;
    view.y = drag.vy + y - drag.y;
  } else {
    const e = H.elements[drag.el];
    const m = fromScr(x, y);
    const pts = pointsOf(e);
    if (drag.pt !== undefined) {
      pts[drag.pt][0] = m[0];
      pts[drag.pt][1] = m[1];
    } else {
      const dx = m[0] - drag.move[0], dy = m[1] - drag.move[1];
      for (const p of pts) {
        p[0] = round(p[0] + dx);
        p[1] = round(p[1] + dy);
      }
      drag.move = m;
    }
  }
  draw();
});
addEventListener('mouseup', () => (drag = null));
cv.addEventListener('dblclick', finish);
cv.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  const r = cv.getBoundingClientRect();
  const x = ev.clientX - r.left, y = ev.clientY - r.top;
  const k = Math.exp(-ev.deltaY * 0.0015);
  view.x = x - (x - view.x) * k;
  view.y = y - (y - view.y) * k;
  view.s *= k;
  draw();
}, { passive: false });
addEventListener('keydown', (ev) => {
  if (ev.target.tagName === 'INPUT') return;
  if (ev.key === 'Escape') cancel();
  if (ev.key === 'Enter') finish();
  if (ev.key === 'Delete' || ev.key === 'Backspace') remove();
});
addEventListener('resize', draw);
$('alpha').oninput = draw;
$('export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(H, null, 1)], { type: 'application/json' }));
  a.download = `${H.id}.json`;
  a.click();
};

loadIndex();
