/**
 * Musterlösungen erzeugen und prüfen.
 *
 * `solveTask` lässt den Autopiloten eine Aufgabe mit mehreren
 * Parametervarianten fahren und behält die beste erfolgreiche Fahrt
 * (wenigste harte Kontakte, wenigste Kontakte, schnellste Zeit) als
 * Aufzeichnung. `verifySolution` spielt eine Aufzeichnung ohne Nachführen
 * der Lage ab und prüft, dass die Aufgabe damit gelöst wird – so fällt
 * nach einer Physikänderung sofort auf, welche Lösung neu erzeugt werden muss.
 */
import { buildScenario } from '../harbor/harbor';
import { PRESETS, SAILING_YACHT_36, cloneConfig, type YachtConfig } from '../physics/yachtConfig';
import { Recorder, Replayer, physicsId, type Recording } from '../sim/recording';
import { Simulation } from '../sim/simulation';
import { taskEnv, type TaskDef } from '../tasks/types';
import { ASTERN_WIND, DEFAULT_PARAMS, departPlan, moorPlan, type PlanParams } from './plans';
import { CORNER, runPhases, WIND } from './pilot';

/** Yacht, mit der eine Musterlösung gefahren wird: Vorlage der Aufgabe, sonst die 36-Fuß-Referenz. */
export function solutionYacht(t: TaskDef): YachtConfig {
  return cloneConfig(PRESETS.find((p) => p.id === t.yacht) ?? SAILING_YACHT_36);
}

/** Simulation wie in der App für eine Aufgabe aufsetzen. */
export function simForTask(t: TaskDef, yacht = solutionYacht(t)): Simulation {
  const h = buildScenario(t.harbor);
  const sim = new Simulation(h, yacht, taskEnv(t));
  sim.setTask(t, h, yacht, taskEnv(t));
  return sim;
}

/** Varianten, die der Generator der Reihe nach probiert. */
export const VARIANTS: PlanParams[] = [
  DEFAULT_PARAMS,
  { ...DEFAULT_PARAMS, approach: 0.45 },
  { ...DEFAULT_PARAMS, cruise: 0.9, approach: 0.4, stage: 0.6 },
  { ...DEFAULT_PARAMS, approach: 0.7, stage: 0.4 },
  { ...DEFAULT_PARAMS, offset: 0.6 },
  { ...DEFAULT_PARAMS, offset: -0.6 },
  { ...DEFAULT_PARAMS, cruise: 1.5, approach: 0.6, stage: 0.45 },
  // Box vorwärts: hineingleiten, Leinen im Vorbeifahren (aus der Analyse einer eigenen Fahrt)
  { ...DEFAULT_PARAMS, glide: true },
  { ...DEFAULT_PARAMS, glide: true, radius: 12, arc: 0.8 },
  // mit Leinen (Manöverleinen über die Dalben, Luvleine …)
  { ...DEFAULT_PARAMS, lines: true },
  { ...DEFAULT_PARAMS, lines: true, stage: 0.4 },
];

export interface Attempt {
  params: PlanParams;
  ok: boolean;
  reason: string;
  time: number;
  contacts: number;
  hardContacts: number;
  /** Fortschritt Richtung Ziel 0 … 1 (Abstand zur Endlage bzw. Zielzone, verglichen mit dem Start) */
  progress: number;
  recording?: Recording;
}

/** Abstand zum Ziel: Endlage im Liegeplatz bzw. Mitte der Zielzone. */
function goalDistance(sim: Simulation): number {
  const p = sim.yacht.state.pos;
  const zone = sim.goalZone;
  if (zone) {
    const c = zone.reduce((a, q) => ({ x: a.x + q.x / zone.length, y: a.y + q.y / zone.length }), { x: 0, y: 0 });
    return Math.hypot(c.x - p.x, c.y - p.y);
  }
  const b = sim.targetBerth;
  if (!b) return 0;
  const c = b.poly.reduce((a, q) => ({ x: a.x + q.x / b.poly.length, y: a.y + q.y / b.poly.length }), { x: 0, y: 0 });
  return Math.hypot(c.x - p.x, c.y - p.y);
}

/** Eine Fahrt mit festen Parametern. */
export function attempt(t: TaskDef, params: PlanParams, trace?: (msg: string) => void, yacht?: YachtConfig): Attempt {
  // Windbewusstsein für diese Fahrt
  Object.assign(WIND, { helm: params.windHelm ?? 0, crab: params.windCrab ?? 0, ki: params.windKi ?? 0, thruster: params.thruster ? 1 : 0, current: params.currentCrab ?? 0 });
  ASTERN_WIND.minKn = params.asternWind ?? 0;
  Object.assign(CORNER, { slow: params.cornerSlow ? 1 : 0, speed: params.cornerSpeed ?? 0.6 });
  const sim = simForTask(t, yacht ? cloneConfig(yacht) : undefined);
  sim.quiet = true;
  const d0 = goalDistance(sim) || 1;
  const rec = new Recorder(sim);
  sim.recorder = rec;
  const phases = t.goal.kind === 'depart' ? departPlan(sim, params) : moorPlan(sim, params);
  const r = runPhases(sim, phases, 600, trace);
  const res = sim.status.result;
  return {
    params,
    ok: r.ok,
    reason: r.reason,
    time: r.time,
    contacts: sim.status.contacts,
    hardContacts: sim.status.hardContacts,
    progress: r.ok ? 1 : Math.max(0, Math.min(1, 1 - goalDistance(sim) / d0)),
    recording: { ...rec.finish(sim), source: 'autopilot', plan: { ...params }, ...(r.ok ? {} : { failure: r.reason }) },
    ...(res ? { contacts: res.contacts, hardContacts: res.hardContacts } : {}),
  };
}

const better = (a: Attempt, b: Attempt) =>
  a.hardContacts - b.hardContacts || a.contacts - b.contacts || a.time - b.time;

/** Wie weit ein Fehlversuch gekommen ist (Nummer der Phase, an der er scheiterte). */
const progress = (a: Attempt) => Number(/Phase (\d+)/.exec(a.reason)?.[1] ?? 99);
const betterFailure = (a: Attempt, b: Attempt) => progress(b) - progress(a) || a.hardContacts - b.hardContacts || a.contacts - b.contacts;

/**
 * Beste erfolgreiche Fahrt über alle Varianten (oder null) und – falls keine
 * gelingt – der Fehlversuch, der am weitesten kam (zum Ansehen in der App).
 */
export function solveTask(t: TaskDef, variants = VARIANTS, stopEarly = true): { best: Attempt | null; bestFailure: Attempt | null; attempts: Attempt[] } {
  const attempts: Attempt[] = [];
  let best: Attempt | null = null;
  let bestFailure: Attempt | null = null;
  for (const v of variants) {
    const a = attempt(t, v);
    attempts.push(a);
    if (a.ok && (!best || better(a, best) < 0)) best = a;
    if (!a.ok && (!bestFailure || betterFailure(a, bestFailure) < 0)) bestFailure = a;
    // drei Sterne gefunden: gut genug
    if (stopEarly && best && best.contacts === 0) break;
  }
  return { best, bestFailure, attempts };
}

/** Aufzeichnung ohne Nachführen abspielen; true, wenn die Aufgabe damit gelöst wird. */
export function verifySolution(t: TaskDef, rec: Recording): { ok: boolean; reason: string; time: number } {
  const sim = simForTask(t, rec.yacht);
  sim.crewMode = rec.crew;
  sim.replayer = new Replayer(rec, false);
  const max = rec.steps + 240 * 5;
  while (sim.stepCount < max && !sim.status.completed) sim.stepOnce();
  if (sim.status.completed) return { ok: true, reason: 'erfüllt', time: sim.time };
  return { ok: false, reason: sim.status.message || 'nicht erfüllt', time: sim.time };
}

export { physicsId };
