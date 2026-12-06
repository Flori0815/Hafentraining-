// Entwicklungshilfe: einzelne Aufgaben mit dem Autopiloten fahren und das Ergebnis zeigen.
// npx vite-node scripts/try-solve.ts [--trace] [--v N] <id-Teil> …
import { TASKS } from '../src/tasks/catalog';
import { VARIANTS, attempt } from '../src/autopilot/solve';

const args = process.argv.slice(2);
const trace = args.includes('--trace');
const vi = args.indexOf('--v');
const variant = vi >= 0 ? Number(args[vi + 1]) : 0;
const ids = args.filter((a, i) => !a.startsWith('--') && (vi < 0 || i !== vi + 1));
const list = ids.length ? TASKS.filter((t) => ids.some((i) => t.id.includes(i))) : TASKS;
for (const t of list) {
  const t0 = Date.now();
  const a = attempt(t, VARIANTS[variant], trace ? (m) => console.log(m) : undefined);
  console.log(`${t.id.padEnd(34)} ${a.ok ? 'OK ' : 'XX '} ${a.time.toFixed(0).padStart(4)}s k${a.contacts}/${a.hardContacts} ${a.ok ? '' : a.reason} (${Date.now() - t0} ms)`);
}
