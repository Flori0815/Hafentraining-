// Ein Trainingslauf für eine Aufgabe (wird von generate-solutions.ts parallel gestartet).
// vite-node scripts/train-worker.ts <aufgaben-id> <budget> <ausgabedatei>
import { writeFileSync } from 'node:fs';
import { TASKS } from '../src/tasks/catalog';
import { train } from '../src/autopilot/train';
import { STUCK } from '../src/autopilot/pilot';

// festgefahrene Fahrten nach 60 s ohne Bewegung beenden (spart viel Rechenzeit); STUCK=0 schaltet es ab
STUCK.after = Number(process.env.STUCK ?? 60);

const [id, budget, out, fixedJson] = process.argv.slice(2);
const t = TASKS.find((x) => x.id === id);
if (!t) throw new Error(`Aufgabe ${id} unbekannt`);
const t0 = Date.now();
const r = train(t, Number(budget), undefined, fixedJson ? JSON.parse(fixedJson) : undefined);
writeFileSync(
  out,
  JSON.stringify({
    id,
    ms: Date.now() - t0,
    best: r.best?.recording ?? null,
    bestFailure: r.bestFailure?.recording ?? null,
    tries: r.tries,
  }),
);
