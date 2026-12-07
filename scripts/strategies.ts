// Strategien vergleichen: npm run strategies [-- --budget N] [--jobs J] [id-Teil …]
//   --emit datei.json  nur trainieren und die Ergebnisse in die Datei schreiben (ein Teil des Trainings in GitHub Actions)
//   --part i/n         nur jeden n-ten Strategie-Lauf ab i (für die Verteilung auf n Runner)
//   --collect ordner   Ergebnisse aller Teile einsammeln: Musterlösungen übernehmen, Tipps und Übersichten schreiben
//
// Für jede Aufgabe wird jede passende, umgesetzte Strategie aus dem Katalog
// (src/autopilot/strategies.ts) getrennt trainiert: ihre Parameter sind fest,
// der Rest (Fahrt, Bogen, Windeinstellungen …) wird variiert. Ergebnis:
// - docs/strategien/katalog.md: alle Strategien mit Quelle und Stand
// - docs/strategien/ergebnisse.md: Vergleich je Aufgabe
// - src/tasks/tips.generated.ts: bewährte Strategien als Tipps, wenn mehrere
//   eine Aufgabe gut (ab ★★) lösen – die App zeigt sie in der Einweisung
// - bessere Fahrten werden zur Musterlösung (danach Übersicht neu aufbauen)
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { TASKS } from '../src/tasks/catalog';
import { buildScenario } from '../src/harbor/harbor';
import { STRATEGIES, strategiesFor, type Strategy } from '../src/autopilot/strategies';
import type { Recording } from '../src/sim/recording';
import { runRank } from '../src/solutions/myRuns';

const args = process.argv.slice(2);
const valueOf = (flag: string) => (args.includes(flag) ? args.indexOf(flag) + 1 : -1);
const valueFlags = ['--budget', '--jobs', '--emit', '--collect', '--part'];
let budget = Number(args[valueOf('--budget')]) || 30;
const jobs = Number(args[valueOf('--jobs')]) || Math.max(1, cpus().length);
const emit = valueOf('--emit') > 0 ? args[valueOf('--emit')] : null;
const collect = valueOf('--collect') > 0 ? args[valueOf('--collect')] : null;
// --part i/n: nur jeden n-ten Strategie-Lauf ab i (verteiltes Training)
const [partI, partN] = valueOf('--part') > 0 ? args[valueOf('--part')].split('/').map(Number) : [0, 1];
const ids = args.filter((a, i) => !a.startsWith('--') && !valueFlags.some((f) => i === valueOf(f)));
// exakte IDs (aus dem Workflow) oder Teile davon
const list = ids.length ? TASKS.filter((t) => ids.includes(t.id) || ids.some((i) => !TASKS.some((x) => x.id === i) && t.id.includes(i))) : TASKS;
const solDir = join(process.cwd(), 'public', 'solutions');
const tmp = mkdtempSync(join(tmpdir(), 'hafentraining-strat-'));

interface Job {
  t: (typeof TASKS)[number];
  s: Strategy;
}
interface Outcome {
  task: string;
  strategy: string;
  solved: boolean;
  stars: number;
  time: number;
  contacts: number;
  hardContacts: number;
  failure?: string;
  rec: Recording | null;
}

const jobsList: Job[] = [];
for (const t of collect ? [] : list) {
  const h = buildScenario(t.harbor);
  const berth = h.berths.find((b) => b.id === t.goal.berth)!;
  for (const s of strategiesFor(t, berth.kind)) jobsList.push({ t, s });
}
if (partN > 1) {
  const mine = jobsList.filter((_, k) => k % partN === partI);
  jobsList.length = 0;
  jobsList.push(...mine);
}
if (!collect) console.log(`${jobsList.length} Strategie-Läufe für ${list.length} Aufgaben, je bis zu ${budget} Fahrten, ${jobs} parallel …`);

const run = (j: Job, n: number) =>
  new Promise<Outcome>((resolve) => {
    const out = join(tmp, `${n}.json`);
    const child = spawn(join(process.cwd(), 'node_modules', '.bin', 'vite-node'), ['scripts/train-worker.ts', j.t.id, String(budget), out, JSON.stringify(j.s.params ?? {})], {
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    child.on('exit', (code) => {
      // ein abgestürzter Lauf zählt als ungelöst, statt das ganze Training abzubrechen
      if (code !== 0) {
        console.error(`${j.t.id}/${j.s.id}: abgebrochen (${code})`);
        return resolve({ task: j.t.id, strategy: j.s.id, solved: false, stars: 0, time: 0, contacts: 0, hardContacts: 0, failure: `Trainingslauf abgebrochen (${code})`, rec: null });
      }
      const w = JSON.parse(readFileSync(out, 'utf8')) as { best: Recording | null; bestFailure: Recording | null };
      const rec = w.best ?? w.bestFailure;
      const r = w.best?.result;
      resolve({
        task: j.t.id,
        strategy: j.s.id,
        solved: !!r,
        stars: r?.stars ?? 0,
        time: r?.time ?? 0,
        contacts: r?.contacts ?? 0,
        hardContacts: r?.hardContacts ?? 0,
        failure: w.best ? undefined : (w.bestFailure?.failure ?? 'nichts aufgezeichnet'),
        rec: w.best ?? (rec ? null : null),
      });
    });
  });

let outcomes: Outcome[] = [];
let next = 0;
await Promise.all(
  Array.from({ length: Math.min(jobs, jobsList.length) }, async () => {
    while (next < jobsList.length) {
      const n = next++;
      const j = jobsList[n];
      const o = await run(j, n);
      outcomes.push(o);
      console.log(`${o.solved ? `${'★'.repeat(o.stars).padEnd(3, '☆')} ${o.time.toFixed(0).padStart(4)} s k${o.contacts}/${o.hardContacts}` : '✘ ungelöst      '}  ${j.t.id.padEnd(30)} ${j.s.name}`);
    }
  }),
);
rmSync(tmp, { recursive: true, force: true });

if (emit) {
  writeFileSync(emit, JSON.stringify({ budget, outcomes }));
  console.log(`${outcomes.length} Ergebnisse nach ${emit} geschrieben.`);
  process.exit(0);
}
// eingesammelte Teile (GitHub Actions): Ergebnisse aller Runner zusammenführen
let collected: (typeof TASKS)[number][] = [];
if (collect) {
  for (const f of readdirSync(collect, { recursive: true }) as string[]) {
    if (!f.endsWith('.json')) continue;
    const part = JSON.parse(readFileSync(join(collect, f), 'utf8')) as { budget: number; outcomes: Outcome[] };
    outcomes = outcomes.concat(part.outcomes);
    budget = part.budget;
  }
  collected = TASKS.filter((t) => outcomes.some((o) => o.task === t.id));
  console.log(`${outcomes.length} Ergebnisse für ${collected.length} Aufgaben eingesammelt.`);
}
const done = collect ? collected : list;

// bessere Fahrten als Musterlösung übernehmen
let adopted = 0;
for (const o of outcomes) {
  if (!o.rec?.result) continue;
  const file = join(solDir, `${o.task}.json`);
  const cur = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Recording) : null;
  if (cur?.result && !cur.failure && runRank(cur, o.rec) <= 0) continue;
  writeFileSync(file, JSON.stringify(o.rec));
  adopted++;
}
if (adopted) spawnSync(join(process.cwd(), 'node_modules', '.bin', 'vite-node'), ['scripts/generate-solutions.ts', '--reindex'], { stdio: 'inherit' });

// Ergebnisse, Tipps, Katalog
const byTask = new Map<string, Outcome[]>();
for (const o of outcomes) byTask.set(o.task, [...(byTask.get(o.task) ?? []), o]);
const name = (id: string) => STRATEGIES.find((s) => s.id === id)!;
const rank = (a: Outcome, b: Outcome) => Number(b.solved) - Number(a.solved) || b.stars - a.stars || a.hardContacts - b.hardContacts || a.contacts - b.contacts || a.time - b.time;
const tips: Record<string, { strategy: string; name: string; how: string; stars: number; time: number }[]> = {};
const rows: string[] = [];
for (const t of done) {
  const os = (byTask.get(t.id) ?? []).sort(rank);
  if (!os.length) continue;
  // gleiche Fahrt mit anderem Namen (Strategie wirkte nicht) nur einmal zählen
  const seen = new Set<string>();
  const good = os.filter((o) => {
    if (!o.solved || o.stars < 2) return false;
    const key = `${o.stars}|${o.time.toFixed(1)}|${o.contacts}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (good.length >= 2) tips[t.id] = good.map((o) => ({ strategy: o.strategy, name: name(o.strategy).name, how: name(o.strategy).how, stars: o.stars, time: Math.round(o.time) }));
  const cell = (o: Outcome) => (o.solved ? `${'★'.repeat(o.stars)}${'☆'.repeat(3 - o.stars)} ${o.time.toFixed(0)} s` : '✘');
  rows.push(`| ${t.id} | ${os.map((o) => `${name(o.strategy).name}: ${cell(o)}`).join('<br>')} | ${good.length >= 2 ? 'ja' : '–'} |`);
}

// Tipps: bisherige behalten, für die neu verglichenen Aufgaben ersetzen
const tipsFile = join(process.cwd(), 'src', 'tasks', 'tips.generated.ts');
let all: typeof tips = {};
if (existsSync(tipsFile)) {
  const m = /export const TIPS[^=]*= (\{[\s\S]*\});/.exec(readFileSync(tipsFile, 'utf8'));
  if (m) all = JSON.parse(m[1]);
}
for (const t of done) delete all[t.id];
Object.assign(all, tips);
const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(
  tipsFile,
  `// Von \`npm run strategies\` erzeugt – nicht von Hand bearbeiten.\n// Strategien, mit denen der Autopilot eine Aufgabe gut (ab ★★) löst, wenn es mehrere sind.\nexport interface TaskTip {\n  strategy: string;\n  name: string;\n  how: string;\n  stars: number;\n  time: number;\n}\n\nexport const TIPS: Record<string, TaskTip[]> = ${JSON.stringify(sorted, null, 2)};\n`,
);

mkdirSync(join(process.cwd(), 'docs', 'strategien'), { recursive: true });
// Ergebnisse: bisherige Zeilen behalten, die neu verglichenen Aufgaben ersetzen
const resFile = join(process.cwd(), 'docs', 'strategien', 'ergebnisse.md');
const rowId = (r: string) => /^\| ([^ |]+) \|/.exec(r)?.[1];
const fresh = new Set(done.map((t) => t.id));
const oldRows = existsSync(resFile)
  ? readFileSync(resFile, 'utf8')
      .split('\n')
      .filter((r) => r.startsWith('| ') && !r.startsWith('| Aufgabe') && !fresh.has(rowId(r) ?? ''))
  : [];
const allRows = [...oldRows, ...rows].sort((a, b) => (rowId(a) ?? '').localeCompare(rowId(b) ?? ''));
writeFileSync(
  resFile,
  `# Strategien im Vergleich\n\nJe Aufgabe jede passende Strategie getrennt trainiert (zuletzt bis ${budget} Fahrten). Sortiert vom besten Ergebnis. „Tipps“: mehrere Strategien lösen die Aufgabe ab ★★ – sie stehen in der Einweisung der Aufgabe.\n\n| Aufgabe | Strategien | Tipps |\n|---|---|---|\n${allRows.join('\n')}\n`,
);
const situations: Record<string, string> = {
  'box-bug': 'Box, Bug voran',
  'box-heck': 'Box, Heck voran',
  laengsseits: 'Längsseits anlegen',
  'ablegen-box': 'Ablegen aus der Box',
  'ablegen-laengsseits': 'Ablegen längsseits',
  fahrwasser: 'Im Fahrwasser',
};
const cat = Object.entries(situations)
  .map(
    ([k, title]) =>
      `## ${title}\n\n` +
      STRATEGIES.filter((s) => s.situation === k)
        .map((s) => `### ${s.name}${s.params ? '' : ' *(noch nicht im Autopiloten)*'}\n\n**Wann:** ${s.when}  \n**Wie:** ${s.how}  \n**Quelle:** ${s.source}\n`)
        .join('\n'),
  )
  .join('\n');
writeFileSync(join(process.cwd(), 'docs', 'strategien', 'katalog.md'), `# Katalog der Strategien\n\nAus Recherche und analysierten eigenen Fahrten. Quelle im Code: \`src/autopilot/strategies.ts\`. Vergleich: \`docs/strategien/ergebnisse.md\`.\n\n${cat}`);
console.log(`\n${Object.keys(tips).length} Aufgaben mit mehreren guten Strategien (Tipps), ${adopted} Musterlösungen verbessert.`);
