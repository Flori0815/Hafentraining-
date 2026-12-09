// Fahrt analysieren: npm run analyze -- <datei.json> [Aufgaben-ID-Teil]
//
// Spielt eine Aufzeichnung (eigene Fahrt aus „⬇ Meine Fahrten“ oder eine
// Musterlösung) in der Simulation ab und beschreibt die Strategie: Gänge und
// Schübe, Kurven, Anfahrt an Box/Steg, Leinen mit Zeitpunkt, Fahrt und
// Abstand, wie das Boot zum Stehen kam. Grundlage, um den Autopiloten
// gezielt zu verbessern.
import { readFileSync } from 'node:fs';
import { TASKS } from '../src/tasks/catalog';
import { simForTask } from '../src/autopilot/solve';
import { Replayer, type Recording } from '../src/sim/recording';
import { mooredPose } from '../src/sim/mooring';
import { NEUTRAL_ZONE } from '../src/physics/yacht';
import { dot, wrapAngle, type Vec2 } from '../src/physics/vec';
import type { RunExport } from '../src/solutions/myRuns';

const args = process.argv.slice(2);
const data = JSON.parse(readFileSync(args[0], 'utf8')) as RunExport | Recording;
const runs: Recording[] = 'runs' in data ? data.runs : [data];
const filter = args[1];

const deg = (r: number) => ((r * 180) / Math.PI).toFixed(0);
const f1 = (v: number) => v.toFixed(1);
const f2 = (v: number) => v.toFixed(2);

for (const rec of runs.filter((r) => !filter || r.taskId?.includes(filter))) {
  const t = TASKS.find((x) => x.id === rec.taskId);
  if (!t) continue;
  const sim = simForTask(t, rec.yacht);
  sim.crewMode = rec.crew;
  sim.replayer = new Replayer(rec, true);
  const berth = sim.targetBerth!;
  const env = t.env ?? {};
  console.log(`\n=== ${t.id}: ${t.title} ===`);
  console.log(
    `Yacht ${rec.yacht.name} (LüA ${rec.yacht.hull.loa} m, Breite ${rec.yacht.hull.beam} m) · ${rec.crew === 'solo' ? 'Einhand' : 'Mannschaft'} · ` +
      `Wind ${env.windSpeedKn ?? 0} kn aus ${env.windFromDeg ?? 0}° · Strom ${env.currentSpeedKn ?? 0} kn · ` +
      (rec.result ? `Ergebnis ${f1(rec.result.time)} s, ${'★'.repeat(rec.result.stars)}, Kontakte ${rec.result.contacts}/${rec.result.hardContacts} hart` : `nicht gelöst: ${rec.failure}`),
  );

  // Geometrie des Liegeplatzes: Richtung zum Steg, Dalbenreihe (Box) bzw. Stegkante
  const d = berth.pierDir;
  const lat = { x: d.y, y: -d.x };
  const c = berth.poly.reduce((a, q) => ({ x: a.x + q.x / berth.poly.length, y: a.y + q.y / berth.poly.length }), { x: 0, y: 0 });
  const mouthS = Math.min(...berth.poly.map((q) => dot(q, d)));
  const o = t.goal.kind === 'moor' ? (t.goal.orientation ?? (berth.kind === 'box' ? 'bowToPier' : 'portSide')) : 'bowToPier';
  const final = mooredPose(sim.yacht, berth, o);
  const L = rec.yacht.hull.loa;

  const events: string[] = [];
  const at = (s: number) => `t${f1(s / 240)}`;
  let lastDir = 0;
  let dirSince = 0;
  const gears: { dir: number; from: number; to: number; lever: number }[] = [];
  let maxLever = 0;
  let reverseTime = 0;
  let thrusterTime = 0;
  let hardHelmTime = 0;
  let crossed = false;
  let firstNeutralBefore: { s: number; gap: number; u: number } | null = null;
  const actionsAt = new Map<number, (typeof rec.actions)[number][1][]>();
  for (const [s, a] of rec.actions) actionsAt.set(s, [...(actionsAt.get(s) ?? []), a]);
  let samples = 0;
  let speedSum = 0;
  let turn: { from: number; psi0: number; rSum: number; n: number } | null = null;
  const turns: string[] = [];

  while (sim.stepCount < rec.steps) {
    const s = sim.stepCount;
    const st = sim.yacht.state;
    const cfgC = sim.yacht.controls;
    const dir = cfgC.throttle > NEUTRAL_ZONE ? 1 : cfgC.throttle < -NEUTRAL_ZONE ? -1 : 0;
    if (dir !== lastDir || s === 0) {
      if (s > 0) gears.push({ dir: lastDir, from: dirSince, to: s, lever: maxLever });
      lastDir = dir;
      dirSince = s;
      maxLever = 0;
    }
    maxLever = Math.max(maxLever, Math.abs(cfgC.throttle));
    if (dir < 0) reverseTime += 1 / 240;
    if (cfgC.thruster) thrusterTime += 1 / 240;
    if (Math.abs(cfgC.helm) > 0.8) hardHelmTime += 1 / 240;
    const along = dot(st.pos, d) - mouthS; // < 0: vor dem Liegeplatz
    const xte = dot({ x: st.pos.x - c.x, y: st.pos.y - c.y }, lat);
    // Kurs relativ zur Boxachse: + = Bug rechts (Stb) der Achse gedreht, wie ein Kompasskurs
    const herr = wrapAngle(st.psi - final.psi);
    // Kurven (Drehrate über 2°/s)
    if (Math.abs(st.r) > (2 * Math.PI) / 180) {
      turn ??= { from: s, psi0: st.psi, rSum: 0, n: 0 };
      turn.rSum += Math.abs(st.u / st.r);
      turn.n++;
    } else if (turn) {
      if (s - turn.from > 240 * 3)
        turns.push(`${at(turn.from)}–${at(s)}: ${deg(wrapAngle(st.psi - turn.psi0))}° gedreht, mittlerer Radius ${f1(turn.rSum / turn.n)} m`);
      turn = null;
    }
    if (berth.kind === 'box') {
      const front = o === 'sternToPier' ? along - L / 2 : along + L / 2; // vorderes Ende zum Steg
      const gap = -front;
      if (!crossed && gap < 0) {
        crossed = true;
        events.push(`${at(s)} Bug/Heck erreicht die Dalbenreihe: Fahrt ${f2(st.u)} m/s, Versatz zur Boxmitte ${f2(xte)} m, Kurs ${deg(herr)}° neben der Boxachse (+ = Bug nach Stb)`);
      }
      if (!crossed && dir === 0 && lastDir === 0 && gap < 6 && !firstNeutralBefore && s > 240) firstNeutralBefore = { s, gap, u: st.u };
    }
    for (const a of actionsAt.get(s) ?? []) {
      let extra = '';
      if (a.k === 'throw' || a.k === 'slip') {
        const an = sim.harbor.anchors.find((x) => x.id === (a as { anchor: string }).anchor)!;
        const cl = sim.yacht.cleatWorld(a.k === 'throw' ? a.cleat : a.fixed)!;
        extra = ` – Klampe ${f1(Math.hypot(an.pos.x - cl.x, an.pos.y - cl.y))} m vom Festpunkt`;
      }
      events.push(`${at(s)} ${JSON.stringify(a)} bei ${f2(st.u)} m/s, Rest bis Endlage ${f2(dot({ x: final.pos.x - st.pos.x, y: final.pos.y - st.pos.y }, d))} m${extra}`);
    }
    samples++;
    speedSum += Math.abs(st.u);
    const nLog = sim.log.length;
    sim.stepOnce();
    for (const e of sim.log.slice(nLog))
      if (/Kontakt|Berührung/.test(e.text))
        events.push(`${at(s)} ${e.text} – Lage (${f1(st.pos.x)}, ${f1(st.pos.y)}), Kurs ${deg(st.psi)}°, Fahrt ${f2(st.u)} m/s, ${berth.kind === 'box' ? `Bug ${f1(-(dot(st.pos, d) - mouthS) - L / 2)} m vor den Dalben, ` : ''}Versatz ${f2(dot({ x: st.pos.x - c.x, y: st.pos.y - c.y }, lat))} m`);
  }
  gears.push({ dir: lastDir, from: dirSince, to: sim.stepCount, lever: maxLever });

  const name = (g: number) => (g > 0 ? 'voraus' : g < 0 ? 'zurück' : 'neutral');
  const engaged = gears.filter((g) => g.dir !== 0);
  console.log(`\nMaschine: ${engaged.length} Mal eingekuppelt, ${gears.length} Gangwechsel; rückwärts ${f1(reverseTime)} s; Bugstrahl ${f1(thrusterTime)} s; Hartruder ${f1(hardHelmTime)} s; mittlere Fahrt ${f2(speedSum / samples)} m/s`);
  console.log(
    '  ' +
      gears
        .filter((g) => g.to - g.from > 120 || g.dir !== 0)
        .map((g) => `${at(g.from)} ${name(g.dir)}${g.dir ? ` ${Math.round(g.lever * 100)}%` : ''} ${f1((g.to - g.from) / 240)} s`)
        .join(' · '),
  );
  const short = engaged.filter((g) => g.to - g.from < 240 * 2).length;
  if (short) console.log(`  davon ${short} Schübe kürzer als 2 s`);
  if (turns.length) console.log(`\nKurven:\n  ${turns.join('\n  ')}`);
  if (firstNeutralBefore) console.log(`\nAuskuppeln vor den Dalben: ${at(firstNeutralBefore.s)}, ${f1(firstNeutralBefore.gap)} m davor bei ${f2(firstNeutralBefore.u)} m/s`);
  console.log(`\nAblauf:\n  ${events.join('\n  ')}`);
  const st = sim.yacht.state;
  const p: Vec2 = st.pos;
  console.log(
    `\nEndlage: ${f2(dot({ x: final.pos.x - p.x, y: final.pos.y - p.y }, d))} m vor der Soll-Lage, ${f2(dot({ x: p.x - final.pos.x, y: p.y - final.pos.y }, lat))} m seitlich, Kurs ${deg(wrapAngle(st.psi - final.psi))}° daneben`,
  );
}
