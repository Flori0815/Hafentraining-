// Musterlösungen erzeugen: npm run solutions [-- --force] [--budget N] [--jobs J] [id-Teil …]
//
// Für jede Aufgabe wird zuerst geprüft, ob die gespeicherte Lösung mit der
// aktuellen Physik noch aufgeht (Wiedergabe ohne Nachführen). Wenn ja, bleibt
// sie (nur die Physik-Kennung wird aktualisiert). Wenn nein – oder mit
// --force – wird der Autopilot für die Aufgabe trainiert (src/autopilot/train.ts:
// bis zu N Fahrten mit variierten Einstellungen und Belohnung, J Aufgaben
// parallel). Eine gültige Lösung wird nur durch eine bessere ersetzen. Am Ende
// steht eine Übersicht und docs/training/letztes-training.md zeigt, welche
// Strategie und Windeinstellungen je Aufgabe gewonnen haben.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { TASKS } from '../src/tasks/catalog';
import { physicsId, verifySolution } from '../src/autopilot/solve';
import { SOLUTIONS_DIR_NAME, type SolutionIndex } from '../src/solutions/library';
import type { Recording } from '../src/sim/recording';
import { runRank, type RunExport } from '../src/solutions/myRuns';

const dir = join(process.cwd(), 'public', SOLUTIONS_DIR_NAME);
const args = process.argv.slice(2);
const force = args.includes('--force');
const importIdx = args.indexOf('--import');
const importFile = importIdx >= 0 ? args[importIdx + 1] : null;
const valueOf = (flag: string) => (args.includes(flag) ? args.indexOf(flag) + 1 : -1);
const ids = args.filter((a, i) => !a.startsWith('--') && i !== importIdx + 1 && i !== valueOf('--budget') && i !== valueOf('--jobs'));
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
const budget = Number(args[args.indexOf('--budget') + 1]) || (args.includes('--budget') ? 24 : 24);
const jobs = Number(args[args.indexOf('--jobs') + 1]) || Math.max(1, cpus().length);
const tmp = mkdtempSync(join(tmpdir(), 'hafentraining-train-'));
interface WorkerOut {
  id: string;
  ms: number;
  best: Recording | null;
  bestFailure: Recording | null;
  tries: { params: Record<string, unknown>; reward: number; ok: boolean; stars: number }[];
}
const learned: { id: string; tries: number; best?: Record<string, unknown>; reward: number; status: string }[] = [];

/** gespeicherte Lösung (kein Fehlversuch), die mit der aktuellen Physik noch aufgeht */
function validPrev(t: (typeof TASKS)[number]): Recording | null {
  const file = join(dir, `${t.id}.json`);
  if (!existsSync(file)) return null;
  const p = JSON.parse(readFileSync(file, 'utf8')) as Recording;
  return !p.failure && verifySolution(t, p).ok ? { ...p, physics } : null;
}

function record(t: (typeof TASKS)[number], rec: Recording | null, status: string, ms: number): void {
  const file = join(dir, `${t.id}.json`);
  if (rec?.result && !rec.failure) {
    const r = rec.result;
    solved++;
    rows.push(`${r.stars === 3 ? '✔' : '~'} ${t.id.padEnd(32)} ${'★'.repeat(r.stars).padEnd(3, '☆')} ${r.time.toFixed(0).padStart(4)} s  k${r.contacts}/${r.hardContacts}  ${status} (${(ms / 1000).toFixed(0)} s)`);
  } else if (rec) rows.push(`✘ ${t.id.padEnd(32)} ungelöst – bester Versuch: ${rec.failure} (${(ms / 1000).toFixed(0)} s)`);
  if (rec) {
    writeFileSync(file, JSON.stringify(rec));
    index.solutions[t.id] = infoOf(rec);
  } else {
    if (existsSync(file)) rmSync(file);
    delete index.solutions[t.id];
    rows.push(`✘ ${t.id.padEnd(32)} nichts aufgezeichnet`);
  }
  console.log(rows[rows.length - 1]);
}

// gültige Lösungen behalten (ohne --force), den Rest parallel trainieren
const queue: { t: (typeof TASKS)[number]; prev: Recording | null }[] = [];
for (const t of list) {
  const prev = validPrev(t);
  if (prev && !force) record(t, prev, 'geprüft', 0);
  else queue.push({ t, prev });
}
const worker = (t: (typeof TASKS)[number]) =>
  new Promise<WorkerOut>((resolve, reject) => {
    const out = join(tmp, `${t.id}.json`);
    const child = spawn(join(process.cwd(), 'node_modules', '.bin', 'vite-node'), ['scripts/train-worker.ts', t.id, String(budget), out], { stdio: ['ignore', 'ignore', 'inherit'] });
    child.on('exit', (code) => (code === 0 ? resolve(JSON.parse(readFileSync(out, 'utf8')) as WorkerOut) : reject(new Error(`${t.id}: Training abgebrochen (${code})`))));
  });
if (queue.length) console.log(`Training: ${queue.length} Aufgaben, je bis zu ${budget} Fahrten, ${jobs} parallel …`);
let next = 0;
await Promise.all(
  Array.from({ length: Math.min(jobs, queue.length) }, async () => {
    while (next < queue.length) {
      const { t, prev } = queue[next++];
      const w = await worker(t);
      let rec = w.best ?? w.bestFailure;
      let status = w.best ? `trainiert, ${w.tries.length} Fahrten` : `ungelöst nach ${w.tries.length} Fahrten`;
      // eine noch gültige Lösung (z. B. eigene Fahrt) nur durch eine bessere ersetzen
      if (prev && (!w.best?.result || runRank(prev, w.best) <= 0)) {
        rec = prev;
        status = `behalten (${prev.source === 'user' ? 'eigene Fahrt' : 'bisherige Lösung'} ist besser; ${w.tries.length} Fahrten trainiert)`;
      }
      const top = [...w.tries].sort((a, b) => b.reward - a.reward)[0];
      learned.push({ id: t.id, tries: w.tries.length, best: (rec?.plan as Record<string, unknown>) ?? top?.params, reward: top?.reward ?? 0, status });
      record(t, rec, status, w.ms);
    }
  }),
);
rmSync(tmp, { recursive: true, force: true });

// Was das Training gelernt hat: Gewinner-Strategien je Aufgabe
if (learned.length) {
  const flag = (p: Record<string, unknown> | undefined, k: string, label: string) => (p?.[k] ? label : '');
  const lines = learned
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((l) => {
      const p = l.best;
      const strat = [flag(p, 'glide', 'hineingleiten'), flag(p, 'lines', 'Manöverleinen'), flag(p, 'midSpring', 'Mittelleine'), flag(p, 'thruster', 'Bugstrahl'), p?.orient === 'stern' ? 'Heck voran' : '']
        .filter(Boolean)
        .join(', ');
      const wind = p ? `Wind: Ruder ${p.windHelm ?? 0}, Vorhalt ${p.windCrab ?? 0}, lernend ${p.windKi ?? 0}, Luv-Versatz ${p.windOffset ?? 0} m` : '';
      return `| ${l.id} | ${l.tries} | ${l.reward} | ${strat || '–'} | ${wind} | ${l.status} |`;
    });
  mkdirSync(join(process.cwd(), 'docs', 'training'), { recursive: true });
  writeFileSync(
    join(process.cwd(), 'docs', 'training', 'letztes-training.md'),
    `# Letztes Training\n\nPhysik ${physics}, bis zu ${budget} Fahrten je Aufgabe.\n\n| Aufgabe | Fahrten | beste Belohnung | Strategie | Windeinstellungen | Ergebnis |\n|---|---|---|---|---|---|\n${lines.join('\n')}\n`,
  );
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
