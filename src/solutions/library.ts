/**
 * Musterlösungen im Browser: Übersicht und Aufzeichnungen laden (liegen als
 * statische Dateien unter public/solutions, erzeugt mit `npm run solutions`),
 * dazu die Lage des „Geisterboots“ zu einem Zeitpunkt der Aufzeichnung.
 */
import type { Recording } from '../sim/recording';

export const SOLUTIONS_DIR_NAME = 'solutions';

export interface SolutionInfo {
  /** false: nur ein Fehlversuch des Autopiloten (zum Ansehen, wo es hakt) */
  solved: boolean;
  /** woran der Fehlversuch gescheitert ist */
  failure?: string;
  time: number;
  stars: number;
  contacts: number;
  hardContacts: number;
  crew: Recording['crew'];
  yacht: string;
}

export interface SolutionIndex {
  /** Physik, mit der die Lösungen zuletzt geprüft wurden */
  physics: string;
  solutions: Record<string, SolutionInfo>;
}

const base = () => `${import.meta.env?.BASE_URL ?? '/'}${SOLUTIONS_DIR_NAME}/`;

let indexPromise: Promise<SolutionIndex | null> | null = null;

/** Übersicht der vorhandenen Musterlösungen (null, wenn keine da sind). */
export function loadSolutionIndex(): Promise<SolutionIndex | null> {
  indexPromise ??= fetch(`${base()}index.json`)
    .then((r) => (r.ok ? (r.json() as Promise<SolutionIndex>) : null))
    .catch(() => null);
  return indexPromise;
}

export async function loadSolution(taskId: string): Promise<Recording> {
  const r = await fetch(`${base()}${encodeURIComponent(taskId)}.json`);
  if (!r.ok) throw new Error(`Musterlösung ${taskId} nicht gefunden`);
  return (await r.json()) as Recording;
}

export interface GhostPose {
  x: number;
  y: number;
  psi: number;
}

/** Lage der Musterlösung bei Schritt `step` (zwischen den Stützpunkten interpoliert). */
export function ghostPose(rec: Recording, step: number): GhostPose | null {
  const k = rec.checkpoints;
  if (!k.length) return null;
  if (step <= k[0][0]) return { x: k[0][1], y: k[0][2], psi: k[0][3] };
  // binäre Suche nach dem letzten Stützpunkt ≤ step
  let lo = 0;
  let hi = k.length - 1;
  if (step >= k[hi][0]) return { x: k[hi][1], y: k[hi][2], psi: k[hi][3] };
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (k[mid][0] <= step) lo = mid;
    else hi = mid;
  }
  const a = k[lo];
  const b = k[hi];
  const f = (step - a[0]) / (b[0] - a[0]);
  let dpsi = b[3] - a[3];
  dpsi = Math.atan2(Math.sin(dpsi), Math.cos(dpsi));
  return { x: a[1] + (b[1] - a[1]) * f, y: a[2] + (b[2] - a[2]) * f, psi: a[3] + dpsi * f };
}

/** Kurs der Musterlösung als Linienzug (für die Anzeige der Bahn). */
export function ghostTrack(rec: Recording): { x: number; y: number }[] {
  return rec.checkpoints.map((c) => ({ x: c[1], y: c[2] }));
}

/** Bewertung einer Lösung für die Anzeige: gut (★★★), mäßig (★/★★), ungelöst. */
export function solutionGrade(i: SolutionInfo): 'good' | 'weak' | 'failed' {
  if (!i.solved) return 'failed';
  return i.stars >= 3 ? 'good' : 'weak';
}
