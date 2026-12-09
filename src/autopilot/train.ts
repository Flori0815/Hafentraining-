/**
 * Training des Autopiloten: Für eine Aufgabe werden viele Einstellungen
 * ausprobiert – erst die bekannten Strategien, dann abwechselnd zufällig
 * neue (erkunden) und leichte Abwandlungen der bisher besten (verfeinern).
 * Jede Fahrt bekommt eine Belohnung; die beste gelöste Fahrt wird zur
 * Musterlösung, ohne Lösung der Fehlversuch mit der höchsten Belohnung.
 * Deterministisch: der Zufall hat je Aufgabe einen festen Startwert.
 */
import type { TaskDef } from '../tasks/types';
import { DEFAULT_PARAMS, type PlanParams } from './plans';
import { VARIANTS, attempt, type Attempt } from './solve';

type Dim =
  | { key: keyof PlanParams; kind: 'num'; min: number; max: number }
  | { key: keyof PlanParams; kind: 'bool'; p: number }
  | { key: keyof PlanParams; kind: 'enum'; values: readonly unknown[] };

/** Suchraum: was das Training variieren darf. */
export const SPACE: Dim[] = [
  { key: 'cruise', kind: 'num', min: 0.8, max: 1.7 },
  { key: 'approach', kind: 'num', min: 0.35, max: 0.8 },
  { key: 'stage', kind: 'num', min: 0.3, max: 0.75 },
  { key: 'offset', kind: 'num', min: -1.5, max: 1.5 },
  { key: 'radius', kind: 'num', min: 5, max: 13 },
  { key: 'arc', kind: 'num', min: 0.55, max: 1.1 },
  { key: 'look', kind: 'num', min: 2, max: 7 },
  { key: 'straight', kind: 'num', min: 4, max: 12 },
  { key: 'windHelm', kind: 'num', min: 0, max: 1.5 },
  { key: 'windCrab', kind: 'num', min: 0, max: 1.5 },
  { key: 'windKi', kind: 'num', min: 0, max: 0.3 },
  { key: 'windOffset', kind: 'num', min: -0.5, max: 2.5 },
  { key: 'thruster', kind: 'bool', p: 0.5 },
  { key: 'glide', kind: 'bool', p: 0.5 },
  { key: 'lines', kind: 'bool', p: 0.3 },
  { key: 'midSpring', kind: 'bool', p: 0.4 },
  { key: 'orient', kind: 'enum', values: ['bow', 'stern'] },
  { key: 'departSpring', kind: 'enum', values: ['fwd', 'aft'] },
  { key: 'springThr', kind: 'num', min: 0.2, max: 0.75 },
  { key: 'walkOffset', kind: 'num', min: 0, max: 3 },
  { key: 'driftDist', kind: 'num', min: 3, max: 20 },
  { key: 'driftTilt', kind: 'num', min: -20, max: 30 },
  { key: 'driftLead', kind: 'num', min: 2, max: 16 },
  { key: 'glideSpeed', kind: 'num', min: 0.3, max: 0.8 },
  { key: 'glideKick', kind: 'enum', values: [0, 0, 0.6, 0.9] },
  { key: 'crabCap', kind: 'enum', values: [0, 0, 10, 15, 20, 30] },
  { key: 'glideUpwind', kind: 'enum', values: [0, 0, 0, 0.6, 1.2, 1.8] },
  { key: 'windEnter', kind: 'enum', values: [0, 0, 0, 10, 18, 25] },
  { key: 'enterKick', kind: 'num', min: 0.4, max: 1 },
  { key: 'soloGlide', kind: 'bool', p: 0.5 },
  { key: 'pileThrowAt', kind: 'num', min: -3, max: 0.8 },
  { key: 'brakeRest', kind: 'num', min: 0.6, max: 2.5 },
  { key: 'rollClear', kind: 'num', min: -2, max: 5 },
  { key: 'rollLook', kind: 'num', min: 4, max: 16 },
  { key: 'rollOffset', kind: 'enum', values: [0, 0, 2, 4, 6] },
  { key: 'rollPower', kind: 'num', min: 0.7, max: 1 },
  { key: 'hang', kind: 'bool', p: 0.3 },
  { key: 'hangGap', kind: 'num', min: 0.6, max: 2.5 },
  { key: 'hangSpeed', kind: 'num', min: 0.3, max: 0.9 },
  { key: 'hangBack', kind: 'num', min: 0.2, max: 0.7 },
  { key: 'hangNear', kind: 'num', min: 1.5, max: 6 },
  { key: 'hangXte', kind: 'num', min: 1.5, max: 8 },
  { key: 'rolling', kind: 'bool', p: 0.4 },
  { key: 'upstream', kind: 'bool', p: 0.5 },
  { key: 'upLead', kind: 'num', min: 0, max: 20 },
  { key: 'upCrab', kind: 'num', min: 0, max: 1.2 },
  { key: 'currentCrab', kind: 'num', min: 0, max: 1.5 },
  { key: 'upBall', kind: 'bool', p: 0.6 },
  { key: 'upPivot', kind: 'bool', p: 0.5 },
  { key: 'pivotGap', kind: 'num', min: 0.6, max: 2.5 },
  { key: 'pivotLead', kind: 'num', min: -1, max: 2.5 },
  { key: 'pivotThr', kind: 'num', min: 0.25, max: 0.8 },
  { key: 'pivotBallAt', kind: 'num', min: -4, max: 1 },
  { key: 'pivotBallX', kind: 'num', min: 1.2, max: 3.5 },
  { key: 'cornerSlow', kind: 'bool', p: 0.5 },
  { key: 'cornerSpeed', kind: 'num', min: 0.3, max: 0.9 },
  { key: 'steep', kind: 'enum', values: [0, 0, 30, 35, 40, 45, 50] },
  { key: 'steepGap', kind: 'num', min: 1.5, max: 3.5 },
  { key: 'steepShort', kind: 'num', min: 0, max: 4 },
  { key: 'steepLead', kind: 'num', min: 1, max: 4 },
  { key: 'steepSpeed', kind: 'num', min: 0.9, max: 1.8 },
  { key: 'steepLen', kind: 'num', min: 15, max: 35 },
  { key: 'uturnSpeed', kind: 'num', min: 0.4, max: 1.2 },
  { key: 'upCruise', kind: 'num', min: 0.5, max: 1.2 },
  { key: 'uturnSide', kind: 'num', min: 0.4, max: 0.75 },
  { key: 'stageArc', kind: 'enum', values: [0, 0, 4, 5, 6, 8] },
  { key: 'departRoll', kind: 'bool', p: 0.4 },
  { key: 'stageLead', kind: 'enum', values: [0, 0, 2, 4, 6, 8] },
  { key: 'sternUp', kind: 'bool', p: 0.4 },
  { key: 'sternUpGap', kind: 'num', min: 1, max: 5 },
  { key: 'sternUpPast', kind: 'num', min: 2, max: 12 },
  { key: 'sternUpSpeed', kind: 'num', min: 0.3, max: 0.9 },
  { key: 'sternUpLead', kind: 'num', min: -2, max: 5 },
  { key: 'departLuv', kind: 'bool', p: 0.5 },
  { key: 'departSpeed', kind: 'num', min: 0.25, max: 1.6 },
  { key: 'departKick', kind: 'bool', p: 0.6 },
  { key: 'asternWind', kind: 'enum', values: [0, 0, 10, 14, 18] },
];

/** kleiner, schneller Zufallsgenerator mit festem Startwert (mulberry32) */
export function rngFrom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (v: number) => Math.round(v * 100) / 100;

export function sampleParams(rng: () => number): PlanParams {
  const p: Record<string, unknown> = { ...DEFAULT_PARAMS };
  for (const d of SPACE) {
    if (d.kind === 'num') p[d.key] = round(d.min + rng() * (d.max - d.min));
    else if (d.kind === 'bool') p[d.key] = rng() < d.p;
    else p[d.key] = d.values[Math.floor(rng() * d.values.length)];
  }
  return p as unknown as PlanParams;
}

/** Abwandlung: jede Größe mit Wahrscheinlichkeit 1/3 leicht verschieben bzw. umschalten. */
export function mutateParams(base: PlanParams, rng: () => number, scale = 0.25): PlanParams {
  const p: Record<string, unknown> = { ...base };
  for (const d of SPACE) {
    if (rng() > 1 / 3) continue;
    if (d.kind === 'num') {
      const cur = typeof p[d.key] === 'number' ? (p[d.key] as number) : (d.min + d.max) / 2;
      const v = cur + (rng() * 2 - 1) * scale * (d.max - d.min);
      p[d.key] = round(Math.min(d.max, Math.max(d.min, v)));
    } else if (d.kind === 'bool') p[d.key] = !p[d.key];
    else p[d.key] = d.values[Math.floor(rng() * d.values.length)];
  }
  return p as unknown as PlanParams;
}

/**
 * Belohnung einer Fahrt. Gelöst: Sterne zählen am meisten, dann Kontakte und
 * Zeit. Nicht gelöst: Fortschritt Richtung Ziel, abzüglich Kontakte – so
 * lernt das Training auch aus Fahrten, die (noch) scheitern.
 */
export function reward(a: Attempt): number {
  const stars = a.recording?.result?.stars ?? 0;
  if (a.ok) return 1000 + 150 * stars - 40 * a.hardContacts - 15 * a.contacts - a.time / 5;
  return 400 * a.progress - 20 * a.hardContacts - 5 * a.contacts;
}

export interface TrainResult {
  best: Attempt | null;
  bestFailure: Attempt | null;
  tries: { params: PlanParams; reward: number; ok: boolean; stars: number }[];
}

/**
 * Eine Aufgabe trainieren. `budget`: Zahl der Fahrten. `onTry` meldet jede Fahrt.
 * Bricht ab, sobald eine Fahrt ★★★ erreicht.
 */
export function train(t: TaskDef, budget: number, onTry?: (a: Attempt, r: number, i: number) => void, fixed?: Partial<PlanParams>): TrainResult {
  const rng = rngFrom(t.id + (fixed ? JSON.stringify(fixed) : ''));
  // feste Parameter (eine bestimmte Strategie) gelten für jede Fahrt
  const fix = (p: PlanParams): PlanParams => (fixed ? { ...p, ...fixed } : p);
  const seeds = fixed ? [DEFAULT_PARAMS, ...VARIANTS.slice(1, 3)] : VARIANTS;
  const tries: TrainResult['tries'] = [];
  const scored: { a: Attempt; r: number }[] = [];
  let best: Attempt | null = null;
  let bestFailure: Attempt | null = null;
  const run = (raw: PlanParams) => {
    const params = fix(raw);
    const a = attempt(t, params);
    const r = reward(a);
    const stars = a.recording?.result?.stars ?? 0;
    tries.push({ params, reward: Math.round(r), ok: a.ok, stars });
    onTry?.(a, r, tries.length);
    // nur die besten Aufzeichnungen behalten (Speicher)
    if (a.ok && (!best || r > reward(best))) best = a;
    if (!a.ok && (!bestFailure || r > reward(bestFailure))) bestFailure = a;
    scored.push({ a: { ...a, recording: undefined }, r });
    scored.sort((x, y) => y.r - x.r);
    if (scored.length > 5) scored.length = 5;
    return stars === 3;
  };
  // 1. bekannte Strategien
  for (const v of seeds) {
    if (tries.length >= budget) break;
    if (run(v)) return { best, bestFailure, tries };
  }
  // 2. erkunden und verfeinern
  while (tries.length < budget) {
    const explore = rng() < 0.4 || !scored.length;
    const params = explore ? sampleParams(rng) : mutateParams(scored[Math.floor(rng() * Math.min(3, scored.length))].a.params, rng);
    if (run(params)) break;
  }
  return { best, bestFailure, tries };
}
