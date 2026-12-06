/**
 * Aufzeichnung und Wiedergabe eines Manövers.
 *
 * Die Simulation ist deterministisch (fester Zeitschritt, Böen über einen
 * Startwert). Eine Aufzeichnung enthält deshalb nur die Eingaben – Hebel,
 * Ruder, Bugstrahl, Regler der Cockpit-Leinen und Aktionen an Deck – mit
 * der Schrittnummer, zu der sie wirken. Zusätzlich alle 0,5 s die Lage der
 * Yacht: Bei der Wiedergabe wird sie damit nachgeführt, so bleibt die Bahn
 * auch dann exakt, wenn ein anderer Browser minimal anders rechnet.
 */
import type { CrewMode } from './crew';
import { TUNING } from '../physics/yacht';
import type { YachtConfig } from '../physics/yachtConfig';
import { perform, type Action } from './actions';
import type { Simulation } from './simulation';

export const RECORDING_VERSION = 1;
/** Abstand der Lage-Stützpunkte [Schritte] (0,5 s) */
const CHECKPOINT_EVERY = 120;

/** Steuerstand: [Schritt, Hebel, Ruder, Bugstrahl, Lenken, beide fieren] */
type ControlEvent = [number, number, number, number, number, number];
/** Lage: [Schritt, x, y, Kurs, u, v, r] */
type Checkpoint = [number, number, number, number, number, number, number];

export interface Recording {
  v: number;
  taskId: string | null;
  /** Yacht, mit der aufgezeichnet wurde */
  yacht: YachtConfig;
  crew: CrewMode;
  /** Kennung der Physik (TUNING + Modellversion), um veraltete Aufzeichnungen zu erkennen */
  physics: string;
  steps: number;
  controls: ControlEvent[];
  actions: [number, Action][];
  notes: [number, string][];
  checkpoints: Checkpoint[];
  result?: { time: number; stars: number; contacts: number; hardContacts: number };
  /** Aufgabe nicht gelöst: woran der Autopilot gescheitert ist (Fehlversuch zum Ansehen) */
  failure?: string;
  /** Wer gefahren ist: Autopilot oder ein Mensch (eigene Fahrt aus der App) */
  source?: 'autopilot' | 'user';
  /** Zeitpunkt der Aufzeichnung (ISO) */
  recordedAt?: string;
  /** eigene Fahrt mit Geisterboot als Hilfe */
  ghost?: boolean;
  /** Autopilot: mit welchen Plan-Parametern gefahren (zum Nachvollziehen des Trainings) */
  plan?: Record<string, unknown>;
}

const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

/**
 * Versionsnummer des Physikmodells: bei Änderungen am Modell, die nicht in
 * TUNING stehen, erhöhen. Zusammen mit TUNING ergibt sie die Kennung, an der
 * veraltete Aufzeichnungen erkannt werden.
 */
export const PHYSICS_REVISION = 1;

/** Kennung der aktuellen Physik (kurzer Hash über Revision und TUNING). */
export function physicsId(): string {
  const s = JSON.stringify([PHYSICS_REVISION, TUNING]);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return `r${PHYSICS_REVISION}-${h.toString(16)}`;
}

export class Recorder {
  rec: Recording;
  private last: number[] | null = null;

  constructor(sim: Simulation, physics = physicsId()) {
    this.rec = {
      v: RECORDING_VERSION,
      taskId: sim.task?.id ?? null,
      yacht: JSON.parse(JSON.stringify(sim.yachtConfig)),
      crew: sim.crew.mode,
      physics,
      steps: 0,
      controls: [],
      actions: [],
      notes: [],
      checkpoints: [],
    };
  }

  /** Vor jedem Schritt: geänderte Eingaben und regelmäßig die Lage festhalten. */
  sample(sim: Simulation): void {
    const c = sim.yacht.controls;
    const now = [r4(c.throttle), r4(c.helm), r4(c.thruster), r4(sim.lines.steer), r4(sim.lines.ease)];
    if (!this.last || now.some((v, i) => v !== this.last![i])) {
      this.rec.controls.push([sim.stepCount, now[0], now[1], now[2], now[3], now[4]]);
      this.last = now;
    }
    if (sim.stepCount % CHECKPOINT_EVERY === 0) {
      const s = sim.yacht.state;
      this.rec.checkpoints.push([sim.stepCount, r4(s.pos.x), r4(s.pos.y), r4(s.psi), r4(s.u), r4(s.v), r4(s.r)]);
    }
  }

  action(sim: Simulation, a: Action): void {
    this.rec.actions.push([sim.stepCount, a]);
  }

  note(sim: Simulation, text: string): void {
    this.rec.notes.push([sim.stepCount, text]);
  }

  finish(sim: Simulation): Recording {
    this.rec.steps = sim.stepCount;
    const r = sim.status.result;
    if (r) this.rec.result = { time: r.time, stars: r.stars, contacts: r.contacts, hardContacts: r.hardContacts };
    return this.rec;
  }
}

export class Replayer {
  readonly rec: Recording;
  /** Lage an den Stützpunkten nachführen (für die Anzeige im Browser) */
  snap: boolean;
  private ci = 0;
  private ai = 0;
  private ni = 0;
  private ki = 0;
  /** Kommentar der Musterlösung wurde fällig */
  onNote?: (text: string) => void;

  constructor(rec: Recording, snap = true) {
    this.rec = rec;
    this.snap = snap;
  }

  get done(): boolean {
    return this.ci >= this.rec.controls.length && this.ai >= this.rec.actions.length && this.ni >= this.rec.notes.length;
  }

  /** Vor jedem Schritt: fällige Eingaben, Aktionen und Kommentare anwenden. */
  apply(sim: Simulation): void {
    const step = sim.stepCount;
    const r = this.rec;
    if (this.snap) {
      while (this.ki < r.checkpoints.length && r.checkpoints[this.ki][0] < step) this.ki++;
      const k = r.checkpoints[this.ki];
      if (k && k[0] === step) {
        const s = sim.yacht.state;
        s.pos = { x: k[1], y: k[2] };
        s.psi = k[3];
        s.u = k[4];
        s.v = k[5];
        s.r = k[6];
      }
    }
    while (this.ci < r.controls.length && r.controls[this.ci][0] <= step) {
      const [, t, h, b, st, ea] = r.controls[this.ci++];
      const c = sim.yacht.controls;
      c.throttle = t;
      c.helm = h;
      c.thruster = b;
      sim.lines.steer = st;
      sim.lines.ease = ea;
    }
    while (this.ai < r.actions.length && r.actions[this.ai][0] <= step) perform(sim, r.actions[this.ai++][1]);
    while (this.ni < r.notes.length && r.notes[this.ni][0] <= step) {
      const text = r.notes[this.ni++][1];
      sim.addLog(`💡 ${text}`, 'info');
      this.onNote?.(text);
    }
  }
}
