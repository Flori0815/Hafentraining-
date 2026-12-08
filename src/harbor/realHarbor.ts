/**
 * Echte Häfen aus dem Hafen-Editor (tools/hafen-editor). Der Editor speichert
 * Elemente in Metern (x Ost, y Nord, Ursprung frei gewählt): Land- und
 * Molenflächen, Kaimauern, Stege mit Breite, Boxenreihen (Steg- oder Kaikante,
 * Seite, Anzahl, Länge, Breite, Dalben ja/nein), Einzeldalben, Fahrwasser.
 * `buildFromEditor` macht daraus einen `Harbor` für die Simulation:
 *  - Land und Molen → feste Mauern, Stege → Stegflächen je Abschnitt
 *  - Boxenreihen → Boxen mit Dalben (Festpunkte) und zwei Klampen je Box
 *  - belegte Boxen nach einem festen Muster (gleiches Bild bei jedem Laden)
 * Liegt die Stegkante einer Boxenreihe auf der Mittellinie eines Stegs (so
 * zeichnet der Editor Fingerstege), beginnen die Boxen an der Stegkante.
 */
import type { CircleObstacle, PolygonObstacle } from '../physics/collision';
import type { ShoreAnchor } from '../physics/lines';
import type { Vec2 } from '../physics/vec';
import { boatOutline, type Berth, type Harbor, type MooredBoat } from './harbor';

type P = [number, number];

export interface EditorElement {
  type: string;
  label?: string;
  poly?: P[];
  line?: P[];
  pier?: P[];
  pos?: P;
  width?: number;
  side?: number;
  count?: number;
  length?: number;
  geschaetzt?: boolean;
  dalben?: boolean;
  r?: number;
}

export interface EditorHarbor {
  id: string;
  name: string;
  notes?: string;
  elements: EditorElement[];
}

export interface RealHarborOptions {
  description: string;
  start: { pos: Vec2; headingDeg: number; speedKn: number };
  defaultTarget: string;
  /** Anteil belegter Boxen (Standard 0,75) */
  occupancy?: number;
  /** Boxen, die immer frei bleiben (z. B. Ziel der Standardaufgabe) */
  free?: string[];
}

const COLORS = ['#e8e4d8', '#dfe7ee', '#f2efe6', '#d9e2d5', '#ece3e3', '#e6e6f0'];

const v = (p: P): Vec2 => ({ x: p[0], y: p[1] });
const plus = (a: Vec2, b: Vec2, s = 1): Vec2 => ({ x: a.x + b.x * s, y: a.y + b.y * s });

/** ID-tauglicher Kurzname: „Steg West“ → „steg-west“ */
export function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** kleiner deterministischer Zufallsgenerator (mulberry32) */
function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function distToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

export function buildFromEditor(src: EditorHarbor, opts: RealHarborOptions): Harbor {
  const solids: PolygonObstacle[] = [];
  const piles: CircleObstacle[] = [];
  const anchors: ShoreAnchor[] = [];
  const berths: Berth[] = [];
  const boats: MooredBoat[] = [];
  const stege: { a: Vec2; b: Vec2; w: number }[] = [];
  const rand = rng([...src.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7));
  const free = new Set(opts.free ?? [opts.defaultTarget]);
  const occ = opts.occupancy ?? 0.75;

  src.elements.forEach((e, k) => {
    if ((e.type === 'land' || e.type === 'mole') && e.poly) {
      solids.push({ id: `${e.type}-${k}`, kind: 'wall', poly: e.poly.map(v) });
    } else if (e.type === 'steg' && e.line) {
      const w = e.width ?? 2.5;
      e.line.slice(1).forEach((q, i) => {
        const a = v(e.line![i]);
        const b = v(q);
        const l = Math.hypot(b.x - a.x, b.y - a.y);
        const n = { x: (-(b.y - a.y) / l) * (w / 2), y: ((b.x - a.x) / l) * (w / 2) };
        solids.push({ id: `steg-${k}-${i}`, kind: 'pier', poly: [plus(a, n), plus(b, n), plus(b, n, -1), plus(a, n, -1)] });
        stege.push({ a, b, w });
      });
    } else if (e.type === 'dalbe' && e.pos) {
      const id = `pile-${k}`;
      piles.push({ id, pos: v(e.pos), radius: e.r ?? 0.16 });
      anchors.push({ id, kind: 'pile', pos: v(e.pos), label: e.label || 'Dalbe' });
    }
  });

  for (const e of src.elements) {
    if (e.type !== 'boxen' || !e.pier || !e.count) continue;
    const name = e.label || 'Boxen';
    const pre = slug(name);
    let a = v(e.pier[0]);
    let b = v(e.pier[e.pier.length - 1]);
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    // zum Wasser hin (Editor: side +1 = rechts in Laufrichtung, rechts = (u.y, −u.x))
    const side = e.side ?? 1;
    const n = { x: u.y * side, y: -u.x * side };
    const width = Math.min(e.width ?? 4.2, L / e.count);
    // Stegkante: liegt die Linie auf einem Steg, um die halbe Stegbreite zum Wasser verschieben
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const steg = stege.find((s) => distToSegment(mid, s.a, s.b) < 0.6);
    const off = steg ? steg.w / 2 : 0;
    a = plus(a, n, off);
    b = plus(b, n, off);
    const len = (e.length ?? 12) - off;
    const withPiles = e.dalben !== false;
    const pileId = (i: number) => `pile-${pre}-${i}`;
    if (withPiles) {
      for (let i = 0; i <= e.count; i++) {
        const pos = plus(plus(a, u, i * width), n, len);
        piles.push({ id: pileId(i), pos, radius: 0.16 });
        anchors.push({ id: pileId(i), kind: 'pile', pos, label: `Dalbe ${name} ${i}` });
      }
    }
    for (let i = 0; i < e.count; i++) {
      const num = i + 1;
      const pa = plus(a, u, i * width);
      const pb = plus(a, u, (i + 1) * width);
      const ca = `cleat-${pre}-${num}a`;
      const cb = `cleat-${pre}-${num}b`;
      anchors.push({ id: ca, kind: 'bollard', pos: plus(plus(pa, u, 0.55), n, -0.35), label: `Klampe ${name} ${num} a` });
      anchors.push({ id: cb, kind: 'bollard', pos: plus(plus(pb, u, -0.55), n, -0.35), label: `Klampe ${name} ${num} b` });
      const id = `box-${pre}-${num}`;
      const requirements: Berth['requirements'] = [{ role: 'pier', label: 'Leine zum Steg', count: 2, anchors: [ca, cb] }];
      if (withPiles) requirements.push({ role: 'pile', label: 'Leine zu den Dalben', count: 2, anchors: [pileId(i), pileId(i + 1)] });
      const occupied = !free.has(id) && rand() < occ;
      berths.push({
        id,
        label: `Box ${name} ${num}`,
        kind: 'box',
        poly: [pa, pb, plus(pb, n, len), plus(pa, n, len)],
        pierDir: { x: -n.x, y: -n.y },
        requirements,
        occupied,
      });
      if (occupied) {
        const loa = Math.min(len - 1.2, 8.5 + rand() * 3.5);
        const beam = Math.min(width - 0.35, 2.9 + rand() * 0.6);
        if (loa < 5 || beam < 2) continue;
        const sternTo = rand() < 0.15;
        const toPier = Math.atan2(-n.x, -n.y) * (180 / Math.PI);
        boats.push({
          pos: plus(plus(pa, u, width / 2), n, 0.7 + loa / 2),
          headingDeg: (((sternTo ? toPier + 180 : toPier) % 360) + 360) % 360,
          loa,
          beam,
          color: COLORS[Math.floor(rand() * COLORS.length)],
          inBox: true,
        });
      }
    }
  }
  boats.forEach((bt, k) => solids.push({ id: `boat-${k}`, kind: 'boat', poly: boatOutline(bt) }));

  // Hafenbereich: Land, Stege, Dalben und Start, mit Rand für das Revier vor der Einfahrt
  const pts: Vec2[] = [opts.start.pos];
  for (const s of solids) if (s.kind !== 'boat') pts.push(...s.poly);
  for (const p of piles) pts.push(p.pos);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return {
    id: src.id,
    name: src.name,
    description: opts.description,
    bounds: { minX: Math.min(...xs) - 25, minY: Math.min(...ys) - 25, maxX: Math.max(...xs) + 25, maxY: Math.max(...ys) + 25 },
    solids,
    piles,
    anchors,
    berths,
    boats,
    start: opts.start,
    defaultTarget: opts.defaultTarget,
  };
}
