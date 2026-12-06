// Musterlösungen erzeugen: npm run solutions [-- --force] [id-Teil …]
//
// Für jede Aufgabe wird zuerst geprüft, ob die gespeicherte Lösung mit der
// aktuellen Physik noch aufgeht (Wiedergabe ohne Nachführen). Wenn ja, bleibt
// sie (nur die Physik-Kennung wird aktualisiert). Wenn nein – oder mit
// --force – fährt der Autopilot die Aufgabe neu. Am Ende steht eine Übersicht,
// welche Aufgaben eine Musterlösung haben.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TASKS } from '../src/tasks/catalog';
import { physicsId, solveTask, verifySolution } from '../src/autopilot/solve';
import { SOLUTIONS_DIR_NAME, type SolutionIndex } from '../src/solutions/library';
import type { Recording } from '../src/sim/recording';

const dir = join(process.cwd(), 'public', SOLUTIONS_DIR_NAME);
/** Eine Musterlösung soll vorbildlich sein: höchstens leichte Berührungen */
const MIN_STARS = 2;
const args = process.argv.slice(2);
const force = args.includes('--force');
const ids = args.filter((a) => !a.startsWith('--'));
const list = ids.length ? TASKS.filter((t) => ids.some((i) => t.id.includes(i))) : TASKS;

mkdirSync(dir, { recursive: true });
const indexFile = join(dir, 'index.json');
const physics = physicsId();
const old: SolutionIndex = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : { physics, solutions: {} };
const index: SolutionIndex = { physics, solutions: { ...old.solutions } };

const rows: string[] = [];
let solved = 0;
for (const t of list) {
  const t0 = Date.now();
  const file = join(dir, `${t.id}.json`);
  let status = '';
  let rec: Recording | null = null;
  if (!force && existsSync(file)) {
    const prev = JSON.parse(readFileSync(file, 'utf8')) as Recording;
    if (verifySolution(t, prev).ok) {
      rec = { ...prev, physics };
      status = 'geprüft';
    }
  }
  if (!rec) {
    const { best } = solveTask(t);
    if (best?.recording?.result && best.recording.result.stars >= MIN_STARS) {
      rec = best.recording;
      status = 'neu';
    } else if (best?.recording?.result) status = `nur ${best.recording.result.stars}★ (k${best.contacts}/${best.hardContacts}) – verworfen`;
  }
  if (rec?.result) {
    writeFileSync(file, JSON.stringify(rec));
    index.solutions[t.id] = { ...rec.result, crew: rec.crew, yacht: rec.yacht.name };
    solved++;
    const r = rec.result;
    rows.push(`✔ ${t.id.padEnd(32)} ${'★'.repeat(r.stars).padEnd(3, '☆')} ${r.time.toFixed(0).padStart(4)} s  k${r.contacts}/${r.hardContacts}  ${status} (${Date.now() - t0} ms)`);
  } else {
    if (existsSync(file)) rmSync(file);
    delete index.solutions[t.id];
    rows.push(`✘ ${t.id.padEnd(32)} ${status || 'keine Lösung gefunden'} (${Date.now() - t0} ms)`);
  }
  console.log(rows[rows.length - 1]);
}
// Einträge für Aufgaben, die es nicht mehr gibt, entfernen
for (const id of Object.keys(index.solutions)) {
  if (!TASKS.some((t) => t.id === id)) {
    delete index.solutions[id];
    const f = join(dir, `${id}.json`);
    if (existsSync(f)) rmSync(f);
  }
}
// stabile Reihenfolge (kleine Diffs)
index.solutions = Object.fromEntries(Object.entries(index.solutions).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(indexFile, JSON.stringify(index, null, 1) + '\n');
const total = Object.keys(index.solutions).length;
console.log(`\nPhysik ${physics}: ${solved}/${list.length} Aufgaben dieses Laufs gelöst, ${total}/${TASKS.length} Musterlösungen insgesamt.`);
