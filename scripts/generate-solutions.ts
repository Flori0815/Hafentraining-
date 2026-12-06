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
import { runRank, type RunExport } from '../src/solutions/myRuns';

const dir = join(process.cwd(), 'public', SOLUTIONS_DIR_NAME);
const args = process.argv.slice(2);
const force = args.includes('--force');
const importIdx = args.indexOf('--import');
const importFile = importIdx >= 0 ? args[importIdx + 1] : null;
const ids = args.filter((a, i) => !a.startsWith('--') && i !== importIdx + 1);
const list = args.includes('--reindex') || importFile ? [] : ids.length ? TASKS.filter((t) => ids.some((i) => t.id.includes(i))) : TASKS;

mkdirSync(dir, { recursive: true });
const indexFile = join(dir, 'index.json');
const physics = physicsId();
const old: SolutionIndex = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : { physics, solutions: {} };
const index: SolutionIndex = { physics, solutions: { ...old.solutions } };

/** Übersicht aus einer gespeicherten Aufzeichnung */
function infoOf(rec: Recording): SolutionIndex['solutions'][string] {
  if (rec.result && !rec.failure) return { solved: true, ...rec.result, crew: rec.crew, yacht: rec.yacht.name };
  return { solved: false, failure: rec.failure, time: rec.steps / 240, stars: 0, contacts: 0, hardContacts: 0, crew: rec.crew, yacht: rec.yacht.name };
}
// --reindex: Übersicht nur aus den vorhandenen Dateien neu aufbauen (ohne zu fahren)
if (args.includes('--reindex')) {
  index.solutions = {};
  for (const t of TASKS) {
    const f = join(dir, `${t.id}.json`);
    if (existsSync(f)) index.solutions[t.id] = infoOf(JSON.parse(readFileSync(f, 'utf8')) as Recording);
  }
}

const rows: string[] = [];
let solved = 0;
for (const t of list) {
  const t0 = Date.now();
  const file = join(dir, `${t.id}.json`);
  let status = '';
  let rec: Recording | null = null;
  // gespeicherte Lösung (kein Fehlversuch), die mit der aktuellen Physik noch aufgeht
  let prev: Recording | null = null;
  if (existsSync(file)) {
    const p = JSON.parse(readFileSync(file, 'utf8')) as Recording;
    if (!p.failure && verifySolution(t, p).ok) prev = { ...p, physics };
  }
  if (prev && !force) {
    rec = prev;
    status = 'geprüft';
  } else {
    const { best, bestFailure } = solveTask(t);
    rec = best?.recording ?? bestFailure?.recording ?? null;
    status = best ? 'neu' : 'Fehlversuch';
    // eine noch gültige Lösung (z. B. eigene Fahrt) nur durch eine bessere ersetzen
    if (prev && (!best?.recording?.result || runRank(prev, best.recording) <= 0)) {
      rec = prev;
      status = `behalten (${prev.source === 'user' ? 'eigene Fahrt' : 'bisherige Lösung'} ist besser)`;
    }
  }
  if (rec?.result && !rec.failure) {
    const r = rec.result;
    index.solutions[t.id] = infoOf(rec);
    solved++;
    rows.push(`${r.stars === 3 ? '✔' : '~'} ${t.id.padEnd(32)} ${'★'.repeat(r.stars).padEnd(3, '☆')} ${r.time.toFixed(0).padStart(4)} s  k${r.contacts}/${r.hardContacts}  ${status} (${Date.now() - t0} ms)`);
  } else if (rec) {
    index.solutions[t.id] = infoOf(rec);
    rows.push(`✘ ${t.id.padEnd(32)} ungelöst – Fehlversuch gespeichert: ${rec.failure} (${Date.now() - t0} ms)`);
  }
  if (rec) writeFileSync(file, JSON.stringify(rec));
  else {
    if (existsSync(file)) rmSync(file);
    delete index.solutions[t.id];
    rows.push(`✘ ${t.id.padEnd(32)} nichts aufgezeichnet (${Date.now() - t0} ms)`);
  }
  console.log(rows[rows.length - 1]);
}
// --import <datei>: eigene Fahrten aus der App („⬇ Meine Fahrten“) prüfen und übernehmen, wenn besser
if (importFile) {
  const data = JSON.parse(readFileSync(importFile, 'utf8')) as RunExport;
  const runs = (data.runs ?? []).filter((r) => r.taskId && r.result).sort(runRank);
  for (const run of runs) {
    const t = TASKS.find((x) => x.id === run.taskId);
    if (!t) continue;
    const r = run.result!;
    const label = `${t.id.padEnd(32)} ${'★'.repeat(r.stars).padEnd(3, '☆')} ${r.time.toFixed(0).padStart(4)} s  k${r.contacts}/${r.hardContacts}`;
    const v = verifySolution(t, run);
    if (!v.ok) {
      console.log(`✘ ${label}  eigene Fahrt geht beim Abspielen nicht auf (${v.reason})`);
      continue;
    }
    const file = join(dir, `${t.id}.json`);
    const cur = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Recording) : null;
    if (cur && !cur.failure && cur.result && runRank(cur, run) <= 0) {
      console.log(`· ${label}  eigene Fahrt geht auf, bisherige Lösung ist gleich gut oder besser`);
      continue;
    }
    const rec: Recording = { ...run, physics, source: 'user', notes: run.notes?.length ? run.notes : [[0, 'Musterlösung aus einer eigenen Fahrt']] };
    writeFileSync(file, JSON.stringify(rec));
    index.solutions[t.id] = infoOf(rec);
    solved++;
    console.log(`✔ ${label}  eigene Fahrt übernommen`);
  }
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
const all = Object.values(index.solutions);
const good = all.filter((i) => i.solved && i.stars === 3).length;
const weak = all.filter((i) => i.solved && i.stars < 3).length;
console.log(`\nPhysik ${physics}: ${solved}/${list.length} Aufgaben dieses Laufs gelöst. Insgesamt ${good} ★★★, ${weak} mit Kontakt, ${TASKS.length - good - weak} ungelöst (von ${TASKS.length}).`);
