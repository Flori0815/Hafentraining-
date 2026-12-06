/**
 * Autopilot: Regler (Kurs, Fahrt, Drehen auf der Stelle, Bahn folgen) und
 * ein einfacher Ablauf-Motor für Manöverphasen. Jede Phase kann einen
 * Kommentar tragen, der in der Musterlösung angezeigt wird.
 */
import { IDLE_LEVER, NEUTRAL_ZONE } from '../physics/yacht';
import { bodyToWorld, clamp, wrapAngle, type Vec2 } from '../physics/vec';
import type { Action } from '../sim/actions';
import type { Simulation } from '../sim/simulation';

/** Kurs (rechtweisend, rad) einer Richtung */
export const hdg = (v: Vec2) => Math.atan2(v.x, v.y);
export const fwdOf = (psi: number): Vec2 => ({ x: Math.sin(psi), y: Math.cos(psi) });
const q2 = (v: number) => Math.round(v * 100) / 100;
const DEG = Math.PI / 180;

/** Ticks pro Sekunde, mit denen der Autopilot entscheidet */
export const PILOT_HZ = 10;
/** Mindestdauer eines eingelegten Gangs [s] */
export const GEAR_MIN_S = 2.5;
/** Ruderlage je Bahnkrümmung [1/(1/m)]: Hartruder ≈ Wendekreis-Radius 6,5 m */
const KAPPA_HELM = 6;
/** Bahnregler: Gewicht Querversatz, Quergeschwindigkeit, Weichheit bei kleiner Fahrt */
export const TRACK = { kx: 0.3, kv: 1, soft: 0.8 };

export class Pilot {
  readonly sim: Simulation;
  /** Zeit seit Beginn der aktuellen Phase [s] */
  phaseTime = 0;
  /** freier Speicher für Phasen */
  mem: Record<string, number> = {};

  constructor(sim: Simulation) {
    this.sim = sim;
  }

  get y() {
    return this.sim.yacht;
  }
  get pos() {
    return this.sim.yacht.state.pos;
  }
  get psi() {
    return this.sim.yacht.state.psi;
  }
  /** Fahrt voraus über Grund [m/s] (negativ = achteraus) */
  get u() {
    return this.sim.yacht.state.u;
  }
  get r() {
    return this.sim.yacht.state.r;
  }
  get loa() {
    return this.sim.yacht.model.cfg.hull.loa;
  }


  /**
   * Hebel und Ruder setzen (auf 0,01 gerundet, damit die Wiedergabe exakt ist).
   * Mehrfaches Setzen innerhalb eines Entscheidungsschritts ist erlaubt – erst
   * `commit` am Ende des Schritts glättet das Schalten.
   */
  set(throttle: number, helm: number): void {
    const c = this.sim.yacht.controls;
    c.throttle = q2(clamp(throttle, -1, 1));
    c.helm = q2(clamp(helm, -1, 1));
  }

  /**
   * Schalten glätten wie ein Skipper: Ein eingelegter Gang bleibt mindestens
   * GEAR_MIN_S drin – Schalten und Hochdrehen dauern gut eine Sekunde,
   * kürzere Schübe bringen fast nichts. Am Ende jedes Entscheidungsschritts.
   */
  commit(): void {
    const c = this.sim.yacht.controls;
    const want = c.throttle > NEUTRAL_ZONE ? 1 : c.throttle < -NEUTRAL_ZONE ? -1 : 0;
    const now = this.sim.time;
    if (want === this.gearDir) {
      if (want !== 0) this.lastLever = c.throttle;
      return;
    }
    if (this.gearDir !== 0 && now - this.gearSince < GEAR_MIN_S) {
      // Gang noch halten: mit der bisherigen Stellung weiter
      c.throttle = this.lastLever;
      return;
    }
    this.gearDir = want;
    this.gearSince = now;
    if (want !== 0) this.lastLever = c.throttle;
  }

  /** eingelegte Richtung des Hebels (−1, 0, 1), seit wann, und die Stellung dabei */
  private gearDir = 0;
  private gearSince = -99;
  private lastLever = 0;

  act(a: Action): string | null {
    return this.sim.act(a);
  }

  /** Nur für die Fehlersuche: Ausgabe zusätzlicher Meldungen */
  trace?: (msg: string) => void;

  note(text: string): void {
    this.sim.recorder?.note(this.sim, text);
    this.trace?.(`t${this.sim.time.toFixed(1)}   » ${text} @(${this.pos.x.toFixed(1)},${this.pos.y.toFixed(1)}) ${(this.psi * 57.3).toFixed(0)}°`);
  }

  // ------------------------------------------------------------------ Regler
  /** Hebel, um die Fahrt v [m/s] (vorzeichenbehaftet) zu halten. */
  speedLever(v: number): number {
    const u = this.u;
    if (Math.abs(v) < 0.05) {
      if (u > 0.25) return -0.55;
      if (u > 0.05) return -0.3;
      if (u < -0.25) return 0.55;
      if (u < -0.05) return 0.3;
      return 0;
    }
    if (v > 0) {
      if (u > v + 0.35) return -0.45;
      if (u > v + 0.06) return 0;
      const ff = v <= 1.08 ? IDLE_LEVER : 0.11 + (v - 1.08) * 0.33;
      return clamp(ff + 0.4 * Math.max(0, v - u), IDLE_LEVER, 0.8);
    }
    const s = -v;
    const w = -u;
    if (w > s + 0.35) return 0.45;
    if (w > s + 0.06) return 0;
    return -clamp(0.3 + 0.5 * Math.max(0, s - w), IDLE_LEVER, 0.8);
  }

  /** Ruder für Kurs h voraus (bzw. achteraus: Ruder wirkt umgekehrt). */
  helmFor(h: number, astern = false): number {
    const err = wrapAngle(h - this.psi);
    const cmd = 2.2 * err - 2.5 * this.r;
    return clamp(astern ? -cmd : cmd, -1, 1);
  }

  /** Kurs h halten bei Fahrt v. */
  drive(h: number, v: number): void {
    this.set(this.speedLever(v), this.helmFor(h, v < 0));
  }

  /**
   * Auf der Stelle auf Kurs h drehen: Ruder hart, kurze Gasstöße voraus
   * (Schraubenstrahl aufs Ruder), Fahrt voraus mit kurzem Rückwärtsstoß
   * wegnehmen. true, wenn ausgerichtet und ruhig.
   */
  turnOnSpot(h: number): boolean {
    const err = wrapAngle(h - this.psi);
    const dir = Math.sign(err) || 1;
    const rr = this.r;
    if (Math.abs(err) < 5 * DEG && Math.abs(rr) < 2.5 * DEG) {
      this.set(this.speedLever(0), 0);
      return true;
    }
    // läuft die Drehung schon genug: Gas weg, Gegenruder
    const coastAngle = (rr * rr) / (2 * 0.02) + 4 * DEG;
    if (rr * dir > 0 && Math.abs(err) < coastAngle) {
      this.set(this.speedLever(0), -dir * 0.6);
      return false;
    }
    if (this.u > 0.45) {
      this.set(-0.6, dir);
      return false;
    }
    if (this.u < -0.35) {
      this.set(0.5, dir);
      return false;
    }
    // Takt: Gasstoß voraus mit Hartruder (Strahl aufs Ruder), dann zurück,
    // bis die Vorausfahrt weg ist – so bleibt das Boot auf der Stelle
    const m = this.mem;
    const t = this.phaseTime;
    if (!m.kick) {
      m.kick = 1;
      m.kickT = t;
    }
    if (m.kick === 1) {
      this.set(0.6, dir);
      if (t - m.kickT >= 2.5) {
        m.kick = 2;
        m.kickT = t;
      }
    } else if (m.kick === 2) {
      this.set(-0.55, dir);
      if (this.u < -0.03 || t - m.kickT >= 3) {
        m.kick = 3;
        m.kickT = t;
      }
    } else {
      this.set(0, dir);
      if (t - m.kickT >= 0.4) m.kick = 0;
    }
    return false;
  }

  /**
   * Bahnregler (Stanley mit Drehraten-Vorsteuerung): Fahrtrichtung entlang
   * der Bahn, Querversatz `xte` (+ = Boot rechts der Bahn) einsteuern,
   * Krümmung `kappa` (+ = Rechtskurve) als Soll-Drehrate. `astern`: Das Boot
   * fährt rückwärts entlang der Bahn, das Heck voran.
   */
  private trackHelm(t: Vec2, xte: number, kappa: number, astern: boolean, maxCorr = 0.45): number {
    const speed = Math.abs(this.u);
    // Quergeschwindigkeit zur Bahn (+ = nach rechts weg) dämpft das Einschwenken
    const st = this.y.state;
    const vel = bodyToWorld({ x: st.u, y: st.v }, st.psi);
    const vlat = vel.x * t.y - vel.y * t.x;
    const corr = (TRACK.kx * xte + TRACK.kv * vlat) / (speed + TRACK.soft);
    const travel = hdg(t) - clamp(Math.atan(corr), -maxCorr, maxCorr);
    const h = astern ? travel + Math.PI : travel;
    const err = wrapAngle(h - this.psi);
    // Vorsteuerung: Ruderlage für die Krümmung (Ruder ≈ proportional zur Bahnkrümmung)
    const cmd = 2.2 * err - 2.5 * (this.r - kappa * speed) + KAPPA_HELM * kappa;
    return clamp(astern ? -cmd : cmd, -1, 1);
  }

  /**
   * Einer Geraden a→b folgen, mit Fahrt v (v < 0: rückwärts, das Heck
   * voran). Rückgabe: Fortschritt entlang a→b relativ zu b [m] (≥ 0 = b
   * erreicht).
   */
  followLine(a: Vec2, b: Vec2, v: number, maxCorr = 0.45): number {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const t = { x: dx / len, y: dy / len };
    const rx = this.pos.x - a.x;
    const ry = this.pos.y - a.y;
    const s = rx * t.x + ry * t.y;
    const xte = rx * t.y - ry * t.x;
    const helm = this.trackHelm(t, xte, 0, v < 0, maxCorr);
    let lever = this.speedLever(v);
    // ausgekuppelt wirkt das Ruder bei Hafenfahrt kaum: zum Steuern Standgas einlegen
    if (lever === 0 && Math.abs(helm) > 0.12 && Math.abs(this.u - v) < 0.35) lever = Math.sign(v) * IDLE_LEVER;
    this.set(lever, helm);
    return s - len;
  }

  /**
   * Bahn (Wegpunkte) voraus folgen; true am Ende. `preview`: so weit voraus
   * wird die Richtung der Bahn genommen (Ruderverzug ausgleichen).
   * `brakeAtEnd` = vor dem Ende langsamer werden.
   */
  followPath(path: Vec2[], v: number, preview = 3, brakeAtEnd = true, endSpeed = 0): boolean {
    const segs = path.slice(0, -1).map((a, k) => {
      const b = path[k + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1e-6;
      return { a, b, len, t: { x: (b.x - a.x) / len, y: (b.y - a.y) / len } };
    });
    // nächstgelegenes Segment
    let best = { d: Infinity, k: 0, s: 0 };
    segs.forEach((g, k) => {
      const s = clamp((this.pos.x - g.a.x) * g.t.x + (this.pos.y - g.a.y) * g.t.y, 0, g.len);
      const d = Math.hypot(this.pos.x - (g.a.x + g.t.x * s), this.pos.y - (g.a.y + g.t.y * s));
      if (d < best.d) best = { d, k, s };
    });
    const g0 = segs[best.k];
    const xte = (this.pos.x - g0.a.x) * g0.t.y - (this.pos.y - g0.a.y) * g0.t.x;
    // Richtung und Krümmung etwas voraus
    let k = best.k;
    let rem = best.s + preview;
    while (k < segs.length - 1 && rem > segs[k].len) {
      rem -= segs[k].len;
      k++;
    }
    const t = segs[k].t;
    let kappa = 0;
    if (k < segs.length - 1 && segs[k].len < 3) {
      kappa = wrapAngle(hdg(segs[k + 1].t) - hdg(t)) / ((segs[k].len + segs[k + 1].len) / 2);
    } else if (k > 0 && segs[k].len < 3) {
      kappa = wrapAngle(hdg(t) - hdg(segs[k - 1].t)) / ((segs[k].len + segs[k - 1].len) / 2);
    }
    const end = path[path.length - 1];
    const toEnd = Math.hypot(end.x - this.pos.x, end.y - this.pos.y);
    const err = Math.abs(wrapAngle(hdg(t) - this.psi));
    // langsamer in engen Kurven und kurz vor dem Ende
    let vv = v;
    if (err > 45 * DEG) vv = Math.min(vv, 0.7);
    if (brakeAtEnd && toEnd < 15) vv = Math.min(vv, Math.max(endSpeed, 0.2 + toEnd * 0.06));
    this.set(this.speedLever(vv), this.trackHelm(t, xte, kappa, false));
    const last = segs[segs.length - 1];
    const past = (this.pos.x - end.x) * last.t.x + (this.pos.y - end.y) * last.t.y > 0;
    return toEnd < 1.2 || (!brakeAtEnd && past);
  }
}

// ---------------------------------------------------------------------------
// Ablauf
// ---------------------------------------------------------------------------
export interface Phase {
  /** Kommentar für die Musterlösung (beim Start der Phase) */
  note?: string;
  /** Zeitlimit [s]; danach gilt das Manöver als gescheitert */
  timeout: number;
  start?: (p: Pilot) => void;
  /** true = Phase fertig, 'fail' = Abbruch */
  /** genauere Beschreibung, woran die Phase gescheitert ist */
  failReason?: () => string;
  /** true = fertig, 'fail' = Abbruch, 'retry' = neu anlaufen (nur innerhalb von `retryLoop`) */
  tick: (p: Pilot) => boolean | 'fail' | 'retry';
}

export interface RunResult {
  ok: boolean;
  reason: string;
  time: number;
}

/** Phasen nacheinander ausführen, bis die Aufgabe erfüllt ist. */
export function runPhases(sim: Simulation, phases: Phase[], maxTime = 400, trace?: (msg: string) => void): RunResult {
  const p = new Pilot(sim);
  p.trace = trace;
  const stepsPerTick = Math.round(240 / PILOT_HZ);
  let i = 0;
  let started = -1;
  while (sim.time < maxTime) {
    if (sim.status.completed) return { ok: true, reason: 'erfüllt', time: sim.time };
    if (sim.stepCount % stepsPerTick === 0) {
      if (i >= phases.length) return { ok: false, reason: 'Phasen beendet, Aufgabe nicht erfüllt', time: sim.time };
      const ph = phases[i];
      if (started !== i) {
        started = i;
        p.phaseTime = 0;
        p.mem = {};
        if (ph.note) p.note(ph.note);
        ph.start?.(p);
        trace?.(`t${sim.time.toFixed(1)} Phase ${i + 1}: ${ph.note ?? ''} @(${p.pos.x.toFixed(1)},${p.pos.y.toFixed(1)}) ${(p.psi * 57.3).toFixed(0)}° u${p.u.toFixed(2)}`);
      }
      const r = ph.tick(p);
      p.commit();
      p.phaseTime += 1 / PILOT_HZ;
      if (r === 'fail' || r === 'retry') return { ok: false, reason: `Phase ${i + 1} abgebrochen${ph.failReason ? ` (${ph.failReason()})` : ''}`, time: sim.time };
      if (trace && Math.round(sim.time * 10) % 30 === 0)
        trace(`  t${sim.time.toFixed(1)} (${p.pos.x.toFixed(1)},${p.pos.y.toFixed(1)}) ${(p.psi * 57.3).toFixed(0)}° u${p.u.toFixed(2)} r${(p.r * 57.3).toFixed(1)} thr${sim.yacht.controls.throttle} helm${sim.yacht.controls.helm}`);
      if (r === true) i++;
      else if (p.phaseTime > ph.timeout) return { ok: false, reason: `Phase ${i + 1} (${ph.note ?? '–'}) Zeitlimit`, time: sim.time };
    }
    sim.stepOnce();
  }
  return { ok: false, reason: 'Zeitlimit', time: sim.time };
}

/**
 * Phasenfolge, die bei Bedarf von vorn beginnt („Fehlanfahrt – neu
 * anlaufen“): meldet eine Unterphase 'retry' oder überschreitet sie ihr
 * Zeitlimit, wird die Folge neu gebaut (aus der dann aktuellen Lage) und neu
 * gestartet – höchstens `tries`-mal. Danach entscheidet das Zeitlimit.
 */
export function retryLoop(build: (attempt: number) => Phase[], tries: number, retryNote: string): Phase {
  let phases: Phase[] = [];
  let i = 0;
  let attempt = 0;
  let mem: Record<string, number> = {};
  let t0 = 0;
  let started = -1;
  return {
    note: undefined,
    timeout: 1e9,
    failReason: () => `${tries} Anläufe, zuletzt: ${phases[Math.min(i, phases.length - 1)]?.note ?? '–'}`,
    start: () => {
      attempt = 0;
      phases = build(0);
      i = 0;
      started = -1;
    },
    tick: (p) => {
      const outerMem = p.mem;
      const outerT = p.phaseTime;
      if (i >= phases.length) return true;
      const ph = phases[i];
      if (started !== i) {
        started = i;
        mem = {};
        t0 = outerT;
        p.mem = mem;
        p.phaseTime = 0;
        if (ph.note) p.note(ph.note);
        ph.start?.(p);
      }
      p.mem = mem;
      p.phaseTime = outerT - t0;
      let r: boolean | 'fail' | 'retry';
      try {
        r = ph.tick(p);
        if (r === false && p.phaseTime > ph.timeout) r = attempt + 1 < tries ? 'retry' : 'fail';
      } finally {
        p.mem = outerMem;
        p.phaseTime = outerT;
      }
      if (r === 'retry' && attempt + 1 < tries) {
        attempt++;
        p.note(retryNote);
        phases = build(attempt);
        i = 0;
        started = -1;
        return false;
      }
      if (r === 'retry' || r === 'fail') return 'fail';
      if (r === true) i++;
      return i >= phases.length;
    },
  };
}
