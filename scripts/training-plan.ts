// Aufgaben für das verteilte Training (GitHub Actions) auf Runner aufteilen.
// vite-node scripts/training-plan.ts <auswahl> <runner>
//   auswahl: "ungelöst" (Standard), "unvollkommen" (ungelöst oder unter ★★★), "alle" oder Aufgaben-IDs (Leerzeichen getrennt)
// Ausgabe (stdout): JSON { ids, runs, parts, n } – Aufgaben, Zahl der Strategie-Läufe, Runner-Nummern
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TASKS } from '../src/tasks/catalog';
import { buildScenario } from '../src/harbor/harbor';
import { strategiesFor } from '../src/autopilot/strategies';

const [sel = 'ungelöst', runnersArg = '16'] = process.argv.slice(2);
const index = JSON.parse(readFileSync(join(process.cwd(), 'public', 'solutions', 'index.json'), 'utf8')) as {
  solutions: Record<string, { solved: boolean; stars?: number }>;
};
const pick = (() => {
  const s = sel.trim();
  if (s === '' || s === 'ungelöst' || s === 'ungeloest') return TASKS.filter((t) => !index.solutions[t.id]?.solved);
  if (s === 'unvollkommen') return TASKS.filter((t) => !index.solutions[t.id]?.solved || (index.solutions[t.id]?.stars ?? 0) < 3);
  if (s === 'alle') return TASKS;
  const ids = s.split(/[\s,]+/);
  return TASKS.filter((t) => ids.includes(t.id));
})();
// Aufwand je Aufgabe: Zahl der Strategien (je Strategie ein Trainingslauf)
const cost = pick.map((t) => {
  const b = buildScenario(t.harbor).berths.find((x) => x.id === t.goal.berth)!;
  return { id: t.id, n: strategiesFor(t, b.kind).length };
});
// alle Strategie-Läufe werden reihum auf die Runner verteilt (strategies.ts --part i/n)
const total = cost.reduce((a, c) => a + c.n, 0);
const runners = Math.max(1, Math.min(Number(runnersArg) || 16, 20, total || 1));
console.log(JSON.stringify({ ids: cost.map((c) => c.id).join(' '), runs: total, parts: Array.from({ length: runners }, (_, i) => i), n: runners }));
