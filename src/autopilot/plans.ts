/**
 * Manöverpläne des Autopiloten: Anlegen in der Box (vorwärts/rückwärts),
 * längsseits, Ablegen – mit Mannschaft oder Einhand. Die Pläne leiten alles
 * aus der Geometrie des Liegeplatzes ab (Richtung zum Steg, Markierung,
 * Festpunkte), nicht aus einem bestimmten Hafen.
 */
import type { Berth, Harbor } from '../harbor/harbor';
import { bodyToWorld, clamp, compassDir, dot, worldToBody, wrapAngle, type Vec2 } from '../physics/vec';
import { STD_FENDER, type FenderSide } from '../physics/fenders';
import { classifyLine, isTaut } from '../sim/evaluation';
import { mooredPose, mooringPlan, pierSide } from '../sim/mooring';
import type { Simulation } from '../sim/simulation';
import type { Orientation } from '../tasks/types';
import { WaterGrid } from './planner';
import { CORNER, hdg, retryLoop, TRACK, type Phase, type Pilot } from './pilot';

export interface PlanParams {
  /** Fahrt im Fahrwasser [m/s] */
  cruise: number;
  /** Fahrt beim Einfahren in den Liegeplatz [m/s] */
  approach: number;
  /** Abstand des Startpunkts vor der Box, Anteil der halben Fahrwasserbreite */
  stage: number;
  /** Seitlicher Vorhalt gegen Wind/Radeffekt beim Einfahren [m] (+ = Stb der Einfahrtsrichtung) */
  offset: number;
  /** Radius des Bogens beim Eindrehen in die Box [m] */
  radius: number;
  /** Fahrt im Bogen [m/s] */
  arc: number;
  /** Vorausschau im Bogen [m] (größer = früher einlenken) */
  look: number;
  /** gerades Stück zwischen Bogen und Dalben [m] */
  straight: number;
  /** Mit Leinen arbeiten (Manöverleinen über die Dalben, Luvleine …) statt nur mit Ruder und Gas */
  lines?: boolean;
  /** Box vorwärts: mit Fahrt hineingleiten, Leinen im Vorbeifahren, Heckleinen bremsen (statt vorher aufzustoppen) */
  glide?: boolean;
  /** Wind: Ruder-Vorsteuerung gegen das Abfallen, Vorhalt gegen die Abdrift, lernender Anteil (siehe WIND) */
  windHelm?: number;
  windCrab?: number;
  windKi?: number;
  /** Bugstrahlruder nutzen, falls vorhanden */
  thruster?: boolean;
  /** Anfahrt um so viele Meter nach Luv versetzt (bei 10 kn Querwind; skaliert mit dem Wind) */
  windOffset?: number;
  /** freie Wahl der Lage in der Box: Bug oder Heck voran (bei viel Wind: Heck in den Wind) */
  orient?: 'bow' | 'stern';
  /** längsseits: erst eine Leine von der Mittelklampe, dann in sie eindampfen (hält das Boot am Steg) */
  midSpring?: boolean;
  /** Ablegen längsseits: in die Vorspring (Heck schwenkt aus, rückwärts ab) oder Achterspring (Bug schwenkt aus, voraus ab) eindampfen */
  departSpring?: 'fwd' | 'aft';
  /** Hebel beim Eindampfen in eine Spring (Ablegen) */
  springThr?: number;
  /** Rückwärts in die Box: Anfahrt so viele Meter gegen die Zugrichtung des Radeffekts versetzt */
  walkOffset?: number;
  /** im Fahrwasser Heck voran fahren, wenn der Weg gegen viel Wind (ab so viel kn) führt; 0 = nie */
  asternWind?: number;
  /** Box vorwärts bei Seitenwind: in Luv vor der Box aufstoppen und sich seitlich vom Wind davor versetzen lassen */
  drift?: boolean;
  /** dabei: so viele Meter nach Luv und Bug so viel Grad in den Wind */
  driftDist?: number;
  driftTilt?: number;
  /** so viele Sekunden Abdrift vorausrechnen, bevor es hinein geht */
  driftLead?: number;
  /** höchster Vorhaltewinkel gegen den Wind beim Hineingleiten [°] (ohne Angabe unbegrenzt) */
  crabCap?: number;
  /** beim Hineingleiten so viele Meter nach Luv versetzt auf die Dalben zuhalten (Seitenwind) */
  glideUpwind?: number;
  /** Seitenwind: beim Hineingleiten den Bug fest so viele Grad in den Wind halten statt auf die Achse einzulenken */
  windEnter?: number;
  /** dabei Gasstoß, wenn der Bug abfällt (Hebel 0 … 1) */
  enterKick?: number;
  /** mit departRoll: so viele Meter hinter den Dalben in den Bogen übergehen */
  rollClear?: number;
  /** mit departRoll: Hebel rückwärts auf dem Weg zur Ausfahrt (Standard 1 = Vollgas) und Vorausschau auf der Gassenmitte [m] */
  rollPower?: number;
  rollLook?: number;
  rollOffset?: number;
  /** Hineingleiten auch einhand (der Skipper verlässt dafür kurz das Ruder) */
  soloGlide?: boolean;
  /** beim Hineingleiten die Heckleinen so viele Meter vor der Endlage belegen (bremst) */
  brakeRest?: number;
  /** Heckleinen werfen, sobald das Heck so weit hinter (+) bzw. vor (−) der Dalbenreihe ist [m] */
  pileThrowAt?: number;
  /** rückwärts in die Box bei viel Wind: im Vorbeifahren Manöverleinen um die Dalben, dann daran hängen (mit lines) */
  hang?: boolean;
  /** dabei Abstand der Bordwand zur Dalbenreihe [m], Anlauf und Weg über die Box hinaus [m], Fahrt [m/s] */
  hangGap?: number;
  hangRun?: number;
  hangPast?: number;
  hangSpeed?: number;
  /** so genau muss das Heck zur Box zeigen, bevor es rückwärts hineingeht [rad] */
  hangAlign?: number;
  /** dann rückwärts an die Dalben mit dieser Fahrt [m/s], bis das Heck so nah ist [m] */
  hangBack?: number;
  hangNear?: number;
  hangXte?: number;
  /** Ablegen aus der Box bei Seitenwind: Lee-Leinen zuerst los, Luv-Leinen halten das Boot in Luv, bis es frei ist */
  departLuv?: boolean;
  /** Fahrt rückwärts aus der Box, solange das Boot zwischen den Dalben steckt [m/s] (Standard DEPART_SLOW) */
  departSpeed?: number;
  /** dabei den Radeffekt mit Gasstößen voraus ausgleichen (Standard ja) */
  departKick?: boolean;
  /** Hineingleiten in die Box: Fahrt [m/s] (Standard GLIDE.speed) */
  glideSpeed?: number;
  /** dabei Gasstoß (Hebel) gegen das Abfallen des Bugs, wenn das Ruder allein nicht reicht; 0 = keiner */
  glideKick?: number;
  /** längsseits: ohne Aufstoppen und Drehen auf der Stelle in den Anlauf (der Wind versetzt ein stehendes Boot) */
  rolling?: boolean;
  /** Box bei Strom in der Gasse: an der Box vorbei stromab, wenden und gegen den Strom eindrehen */
  upstream?: boolean;
  /** dabei so viele Sekunden Stromversatz stromauf der Box aufstoppen */
  upLead?: number;
  /** Vorhalt gegen den Strom beim Eindrehen (Anteil des Stromwinkels) */
  upCrab?: number;
  /** Bahnregler: Vorhalt gegen Strom quer zur Bahn (0 = aus) */
  currentCrab?: number;
  /** Box gegen den Strom: Ballfender an die Bugschulter stromab (Standard ja) */
  upBall?: boolean;
  /** Box gegen den Strom um die Dalbe stromab eindrehen; Abstand der Bordwand zur Dalbenreihe, Vorlauf des Bugs, Hebel beim Drehen */
  upPivot?: boolean;
  pivotGap?: number;
  pivotLead?: number;
  pivotThr?: number;
  /** Ballfender setzen, sobald der Bug so weit [m] über die Dalbenreihe ist (negativ: schon davor) */
  pivotBallAt?: number;
  /** Abstand des Ballfenders vom Bug [m] */
  pivotBallX?: number;
  /** vor scharfen Ecken der Bahn (Abzweig in eine Gasse) langsamer werden, bis auf cornerSpeed [m/s] */
  cornerSlow?: boolean;
  cornerSpeed?: number;
  /** längsseits mit Mittelspring: steil (so viel Grad zum Steg) anlaufen statt parallel; Abstand des Endpunkts zum Steg, wie weit vor der Endlage, Vorlauf zum Eindrehen [s] */
  steep?: number;
  steepGap?: number;
  steepShort?: number;
  steepLead?: number;
  /** Fahrt beim steilen Anlauf [m/s] – zügig, sonst dreht der Bug nicht gegen den Wind */
  steepSpeed?: number;
  /** Länge des steilen Anlaufs [m] */
  steepLen?: number;
  /** vor dem Wenden in der Gasse bis auf diese Fahrt aufstoppen [m/s] */
  uturnSpeed?: number;
  /** Box gegen Wind/Strom: Fahrt an der Box vorbei [m/s] und Lage des Wendepunkts quer in der Gasse (Anteil der Breite) */
  upCruise?: number;
  uturnSide?: number;
  /** vor die Box im Viertelkreis mit diesem Radius [m] einschwenken statt auf der Stelle zu drehen; 0 = aus */
  stageArc?: number;
  /** Ablegen rückwärts gegen viel Wind: ohne Halt im Rückwärtsfahren das Heck herumdrehen (eigene Fahrt ablegen-sturm-box) */
  departRoll?: boolean;
  /** Aufstopp-Punkt vor der Box so viele Meter gegen den Versatz längs der Gasse vorhalten */
  stageLead?: number;
  /** Heck voran in die Box gegen viel Versatz: rückwärts gegen Wind/Strom an der Dalbenreihe zurück; Abstand, wie weit vorbei, Fahrt, Vorlauf */
  sternUp?: boolean;
  sternUpGap?: number;
  sternUpPast?: number;
  sternUpSpeed?: number;
  sternUpLead?: number;
}

/** Fahrt beim Ausfahren aus der Box, solange das Boot zwischen den Dalben ist [m/s] */
export let DEPART_SLOW = 0.3;
export let DEPART_KICK = 0.06;
/** Gasstoß voraus gegen den Radeffekt: Hebel und Ruder je rad Kursfehler */
export const KICK = { thr: 0.2, gain: 8 };
export let ASTERN_KICK = 0.06;
export let ASTERN_GAIN = 1;
export function setAsternKick(v: number, gain: number) {
  ASTERN_KICK = v;
  ASTERN_GAIN = gain;
}
export function setDepartSlow(v: number, k: number) {
  DEPART_SLOW = v;
  DEPART_KICK = k;
}

export const DEFAULT_PARAMS: PlanParams = { cruise: 1.2, approach: 0.55, stage: 0.5, offset: 0, radius: 9, arc: 0.75, look: 5, straight: 10 };

const grids = new Map<string, WaterGrid>();
export function gridFor(h: Harbor): WaterGrid {
  let g = grids.get(h.id);
  if (!g) {
    g = new WaterGrid(h);
    grids.set(h.id, g);
  }
  return g;
}

/**
 * Seitlicher Versatz der Anfahrt [m] entlang `lateral`: fester Anteil plus
 * Versatz nach Luv, der mit dem Querwind wächst.
 */
function sideOffset(sim: Simulation, lateral: Vec2, prm: PlanParams): number {
  const env = sim.env.settings;
  if (!prm.windOffset || !env.windSpeedKn) return prm.offset;
  const from = compassDir(env.windFromDeg);
  const cross = dot(from, lateral); // > 0: Wind kommt von der Seite, in die `lateral` zeigt
  return prm.offset + prm.windOffset * cross * Math.min(1.5, env.windSpeedKn / 10);
}

const centroid = (poly: Vec2[]): Vec2 => poly.reduce((a, q) => ({ x: a.x + q.x / poly.length, y: a.y + q.y / poly.length }), { x: 0, y: 0 });
const add = (a: Vec2, b: Vec2, k = 1): Vec2 => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const solo = (sim: Simulation) => sim.crew.mode === 'solo';

// ---------------------------------------------------------------------------
// Bausteine
// ---------------------------------------------------------------------------
/** Fahrt herausnehmen. */
function stopPhase(note?: string): Phase {
  return {
    note,
    timeout: 25,
    tick: (p) => {
      p.set(p.speedLever(0), 0);
      // bei viel Wind treibt das Boot seitlich – dann zählt nur die Fahrt voraus/zurück;
      // in Böen wird es nie ganz ruhig: nach einer Weile genügt wenig Fahrt
      return (Math.abs(p.u) < 0.12 || (p.phaseTime > 15 && Math.abs(p.u) < 0.3)) && (Math.abs(p.y.state.v) < 0.3 || p.phaseTime > 8) && p.phaseTime > 0.5;
    },
  };
}

/**
 * Auf der Stelle auf einen Kurs drehen. `loose`: Gelingt das (z. B. gegen den
 * Wind) nicht ganz, nach einer Weile mit dem erreichten Kurs weitermachen –
 * die folgende Fahrt dreht den Rest im Bogen.
 */
function turnPhase(heading: () => number, note?: string, loose = false): Phase {
  let h = 0;
  return {
    note,
    timeout: loose ? 120 : 60,
    start: () => (h = heading()),
    tick: (p) => {
      if (p.turnOnSpot(h)) return true;
      if (!loose) return false;
      const err = Math.abs(wrapAngle(h - p.psi));
      return (p.phaseTime > 25 && err < 0.8) || p.phaseTime > 45;
    },
  };
}

/** Der Bahn zum Punkt folgen (Weg aus der Hafenplanung). */
function travelPhase(target: () => Vec2, cruise: number, note?: string, endSpeed = 0, rolling = false): Phase {
  let path: Vec2[] | null = null;
  let astern = false;
  return {
    note,
    timeout: 240,
    start: (p) => {
      const g = gridFor(p.sim.harbor);
      const clear = p.y.model.cfg.hull.beam / 2 + 1.2;
      path = g.path(p.pos, target(), clear) ?? g.path(p.pos, target(), clear * 0.7) ?? [p.pos, target()];
      // Heck voran gegen viel Wind: rückwärts ist der Kurs stabil, der Bug fällt nicht ab
      astern = sternFirst(p.sim, path);
      if (astern) p.note('Gegen den Wind Heck voran: rückwärts ist der Kurs stabil, der Bug fällt nicht ab');
      // `rolling`: das Boot fährt schon rückwärts (aus der Box) – das Heck im Rückwärtsfahren herumdrehen, nicht auf der Stelle
      p.mem.turned = astern && !rolling ? 0 : 1;
    },
    tick: (p) => {
      if (astern && !p.mem.turned) {
        // erst das Heck in Fahrtrichtung drehen
        const t = path!.length > 1 ? path![1] : path![0];
        const h = hdg({ x: t.x - p.pos.x, y: t.y - p.pos.y }) + Math.PI;
        if (p.turnOnSpot(h) || (p.phaseTime > 40 && Math.abs(wrapAngle(h - p.psi)) < 0.6)) p.mem.turned = 1;
        return false;
      }
      p.asternPower = astern;
      // Ecken früher anschneiden, je mehr Fahrt (Wendekreis), wenn das Abbremsen vor Ecken aktiv ist
      const done = p.followPath(path!, cruise, CORNER.slow ? 3 + 6 * Math.abs(p.u) : 3, true, endSpeed, astern);
      if (done) p.asternPower = false;
      return done;
    },
  };
}

/** Führt der Weg gegen so viel Wind, dass Heck voran gefahren wird (ASTERN_WIND)? */
function sternFirst(sim: Simulation, path: Vec2[]): boolean {
  const env = sim.env.settings;
  const lim = ASTERN_WIND.minKn;
  if (!(lim > 0 && env.windSpeedKn >= lim && path.length > 1)) return false;
  const a = path[0];
  const b = path[path.length - 1];
  const dir = hdg({ x: b.x - a.x, y: b.y - a.y });
  const upwind = Math.abs(wrapAngle(dir - (env.windFromDeg * Math.PI) / 180)) < 1.1;
  return upwind && Math.hypot(b.x - a.x, b.y - a.y) > 8;
}

/** Heck voran im Fahrwasser ab so viel Wind (je Fahrt aus den Plan-Parametern gesetzt; 0 = aus) */
export const ASTERN_WIND = { minKn: 0 };

/**
 * Leinen nach dem Plan des Liegeplatzes werfen, dichtholen und belegen.
 * Mannschaft: alle gleichzeitig. Einhand: nacheinander, der Skipper geht von
 * Klampe zu Klampe und holt jede Leine einzeln dicht.
 */
function linesPhases(berth: Berth, o: Orientation): Phase[] {
  let pending: [string, string][] = [];
  const throwPhase: Phase = {
    note: berth.kind === 'box' ? 'Leinen über die Dalben und auf die Stegklampen' : 'Vorleine, Achterleine und Springs an die Poller',
    timeout: 40,
    start: (p) => {
      pending = mooringPlan(p.y, p.sim.harbor, berth, o);
      // Einhand: die Leinen nahe am Cockpit zuerst
      if (solo(p.sim)) {
        const helm = p.sim.crew.helm;
        const cleatDist = (id: string) => {
          const c = p.y.model.cleats.find((x) => x.id === id)!.pos;
          return Math.hypot(c.x - helm.x, c.y - helm.y);
        };
        pending.sort((a, b) => cleatDist(a[0]) - cleatDist(b[0]));
      }
    },
    tick: (p) => {
      p.set(solo(p.sim) ? 0 : p.speedLever(0), 0);
      if (p.sim.crew.busy) return false;
      // noch nicht geworfene Leinen (gleiche Klampe darf zweimal vorkommen)
      const have = p.sim.lines.lines.map((l) => `${l.cleatId}|${l.anchor.id}`);
      const todo = pending.filter((x) => !have.includes(`${x[0]}|${x[1]}`));
      if (!todo.length) return true;
      if (p.phaseTime - (p.mem.lastThrow ?? -9) < 1) return false;
      p.mem.lastThrow = p.phaseTime;
      for (const [cleat, anchor] of solo(p.sim) ? todo.slice(0, 1) : todo) p.act({ k: 'throw', cleat, anchor });
      return false;
    },
  };
  const heave: Phase = {
    note: 'Alle Leinen dichtholen',
    timeout: 90,
    tick: (p) => {
      p.set(0, 0);
      const ls = p.sim.lines.lines.filter((l) => !l.slip);
      if (!solo(p.sim)) {
        if (!p.mem.started) {
          p.mem.started = 1;
          for (const l of ls) p.act({ k: 'line', id: l.id, act: 'heave' });
        }
        if (p.phaseTime < 3) return false;
        if (ls.every((l) => l.slack < 0.05 || l.tension > 300) || p.phaseTime > 10) {
          for (const l of ls) p.act({ k: 'line', id: l.id, act: 'cleated' });
          return true;
        }
        return false;
      }
      // Einhand: nacheinander dichtholen (beim Weitergehen belegt der Skipper die Leine)
      if (p.sim.crew.busy) return false;
      const idx = p.mem.idx ?? 0;
      // erst weiter, wenn die gerade geholte Leine stramm ist
      const cur = idx > 0 ? ls[idx - 1] : null;
      const waited = p.phaseTime - (p.mem.since ?? -99);
      if (cur && waited < 15 && (waited < 2 || !isTaut(cur))) return false;
      if (idx < ls.length) {
        p.act({ k: 'line', id: ls[idx].id, act: 'heave' });
        p.mem.idx = idx + 1;
        p.mem.since = p.phaseTime;
        return false;
      }
      p.act({ k: 'helm' });
      return true;
    },
  };
  const settle: Phase = {
    note: 'Belegt – Maschine aus, Boot zur Ruhe kommen lassen',
    timeout: 150,
    tick: (p) => {
      p.set(0, 0);
      // hängt eine Leine durch, nachholen (die am weitesten durchhängende zuerst)
      if (p.phaseTime > 4 && !p.sim.crew.busy && p.sim.crew.atHelm && p.phaseTime - (p.mem.re ?? 0) > (solo(p.sim) ? 5 : 12)) {
        const slack = p.sim.lines.lines.filter((l) => !l.slip && !isTaut(l)).sort((a, b) => b.slack - a.slack);
        if (slack.length) {
          p.mem.re = p.phaseTime;
          for (const l of solo(p.sim) ? slack.slice(0, 1) : slack) p.act({ k: 'line', id: l.id, act: 'heave' });
          p.mem.reCleat = p.phaseTime + 3;
        }
      }
      // Einhand: erst zurück ans Ruder, wenn der Skipper an der Leine angekommen ist und sie stramm hat
      const attending = p.sim.lines.lines.find((l) => l.id === p.sim.crew.attending);
      if (solo(p.sim) && p.mem.reCleat && p.phaseTime < p.mem.reCleat + 20 && (p.sim.crew.busy || (attending && !isTaut(attending)))) return false;
      if (p.mem.reCleat && p.phaseTime > p.mem.reCleat) {
        p.mem.reCleat = 0;
        if (solo(p.sim)) p.act({ k: 'helm' });
        else for (const l of p.sim.lines.lines) if (l.mode !== 'cleated') p.act({ k: 'line', id: l.id, act: 'cleated' });
      }
      return false;
    },
  };
  return [throwPhase, heave, settle];
}

/** Einhand: Festmacher vorbereiten, solange das Ziel weit weg ist (Boot steht dabei). */
function prepPhases(cleats: string[]): Phase[] {
  return [
    {
      note: 'Festmacher an den Klampen belegen und klar über die Reling legen',
      timeout: 120,
      tick: (p) => {
        p.set(0, 0);
        if (!p.mem.sent) {
          p.mem.sent = 1;
          for (const c of new Set(cleats)) p.act({ k: 'prep', cleat: c });
        }
        return !p.sim.crew.busy && p.sim.crew.atHelm;
      },
    },
  ];
}

// ---------------------------------------------------------------------------
// Geometrie des Liegeplatzes
// ---------------------------------------------------------------------------
interface BoxGeo {
  /** Richtung zum Steg */
  d: Vec2;
  /** freie Breite vor der Box [m] */
  w: number;
  /** Mitte der Dalbenreihe (Boxeinfahrt) */
  mouth: Vec2;
  /** Startpunkt im Fahrwasser vor der Box */
  stage: Vec2;
  /** Ziel: festgemachte Lage */
  final: { pos: Vec2; psi: number };
}

export function boxGeo(sim: Simulation, berth: Berth, o: Orientation, prm: PlanParams): BoxGeo {
  const d = berth.pierDir;
  const c = centroid(berth.poly);
  const sPile = Math.min(...berth.poly.map((q) => dot(q, d)));
  const mouth = add(c, d, sPile - dot(c, d));
  // freie Breite vor der Box (bis zum nächsten Hindernis gegenüber)
  const g = gridFor(sim.harbor);
  let w = 2;
  while (w < 40 && g.clearanceAt(add(mouth, d, -(w + 0.5))) > 0.6) w += 0.5;
  const lateral = { x: d.y, y: -d.x }; // rechts der Einfahrtsrichtung (zum Steg blickend)
  const stageDist = Math.max(3, Math.min(w * prm.stage, sim.yacht.model.cfg.hull.loa));
  let stage = add(add(mouth, d, -stageDist), lateral, sideOffset(sim, lateral, prm));
  // Radeffekt: rückwärts zieht das Heck nach Bb (rechtsdrehender Propeller) – Anfahrt nach Stb versetzt
  if (o === 'sternToPier' && prm.walkOffset) {
    const stb = bodyToWorld({ x: 0, y: 1 }, hdg(d) + Math.PI);
    const sign = sim.yachtConfig.engine.propRotation === 'left' ? -1 : 1;
    stage = add(stage, stb, sign * prm.walkOffset);
  }
  return { d, w, mouth, stage, final: mooredPose(sim.yacht, berth, o) };
}

/** Fenderseite(n) für den Liegeplatz */
function fenderSides(berth: Berth, o: Orientation): FenderSide[] {
  return berth.kind === 'box' ? ['p', 's'] : [pierSide(o)];
}

/**
 * Enge Box: zwischen den Dalben ist kaum mehr Platz als die Breite der Yacht.
 * Fender würden beim Einfahren an den Dalben hängen bleiben – dann erst in
 * der Box ausbringen.
 */
function tightBox(sim: Simulation, berth: Berth): boolean {
  if (berth.kind !== 'box') return false;
  const c = centroid(berth.poly);
  const near = [...sim.harbor.piles].sort((a, b) => Math.hypot(a.pos.x - c.x, a.pos.y - c.y) - Math.hypot(b.pos.x - c.x, b.pos.y - c.y)).slice(0, 2);
  if (near.length < 2) return false;
  const gap = Math.hypot(near[0].pos.x - near[1].pos.x, near[0].pos.y - near[1].pos.y) - near[0].radius - near[1].radius;
  return gap < sim.yacht.model.cfg.hull.beam + 4 * STD_FENDER.r + 0.3;
}

/** Fender ausbringen (Einhand: in Neutral, der Skipper geht dafür an Deck). */
function fenderPhase(sim: Simulation, sides: FenderSide[], note: string, cruise: number | null): Phase {
  return {
    note,
    timeout: 60,
    tick: (p) => {
      if (solo(sim) || cruise === null) p.set(solo(sim) ? 0 : p.speedLever(0), 0);
      else p.set(p.speedLever(cruise), p.helmFor(p.psi));
      if (!p.mem.sent) {
        p.mem.sent = 1;
        for (const s of sides) p.act({ k: 'fenders', side: s });
      }
      return !sim.crew.busy && sim.crew.atHelm;
    },
  };
}

// ---------------------------------------------------------------------------
// Anlegen
// ---------------------------------------------------------------------------
export function moorPlan(sim: Simulation, prm: PlanParams): Phase[] {
  const berth = sim.targetBerth!;
  const task = sim.task;
  const o: Orientation =
    (task?.goal.kind === 'moor' && task.goal.orientation) || (berth.kind === 'box' ? (prm.orient === 'stern' ? 'sternToPier' : 'bowToPier') : 'portSide');
  const phases: Phase[] = [];
  const sides = fenderSides(berth, o);
  const late = tightBox(sim, berth);
  if (solo(sim)) phases.push(stopPhase('Einhand: erst aufstoppen und auskuppeln – dann an Deck'));
  if (!late) {
    const note = berth.kind === 'box' ? 'Fender auf beiden Seiten raus' : `Fender auf der Stegseite (${sides[0] === 'p' ? 'Bb' : 'Stb'}) raus`;
    phases.push(fenderPhase(sim, sides, note, prm.cruise * 0.6));
  }
  if (solo(sim)) {
    const bowLines = berth.kind === 'box' && o === 'bowToPier' && prm.lines;
    const cleats =
      berth.kind === 'box'
        ? bowLines
          ? ['mid-p', 'mid-s', 'bow-p', 'bow-s']
          : ['stern-p', 'stern-s', 'bow-p', 'bow-s']
        : [`bow-${pierSide(o)}`, `mid-${pierSide(o)}`, `stern-${pierSide(o)}`];
    phases.push(...prepPhases(cleats));
    // Einhand mit Achterleinen ins Cockpit: die Leinen an den Mittelklampen über die Klampe nach achtern auf die Winschen
    if (bowLines)
      phases.push({
        note: 'Die Leinen an den Mittelklampen über die Klampe nach achtern auf die Winschen führen',
        timeout: 60,
        tick: (p) => {
          p.set(0, 0);
          if (!p.mem.sent) {
            p.mem.sent = 1;
            for (const pr of p.sim.lines.prepared.filter((x) => x.cleatId.startsWith('mid-'))) p.act({ k: 'prepAft', id: pr.id });
          }
          return !p.sim.crew.busy && p.sim.crew.atHelm;
        },
      });
  }
  const lateFenders = late ? [fenderPhase(sim, sides, 'Enge Box: Fender erst jetzt raus – zwischen den Dalben wären sie hängen geblieben', null)] : [];
  return berth.kind === 'box' ? [...phases, ...moorBox(sim, berth, o, prm, lateFenders)] : [...phases, ...moorAlongside(sim, berth, o, prm)];
}

/**
 * Bogen zum Eindrehen in die Box: im Fahrwasser ausholen und mit einem
 * Viertelkreis (Radius R) auf die Achse der Box eindrehen. Rückgabe:
 * Anfang des Anlaufs und die Bahn bis kurz vor die Dalben.
 */
export function arcIn(sim: Simulation, g: BoxGeo, prm: PlanParams): { leadIn: Vec2; path: Vec2[]; e: Vec2 } {
  const L = sim.yacht.model.cfg.hull.loa;
  const beam = sim.yacht.model.cfg.hull.beam;
  const grid = gridFor(sim.harbor);
  const l = { x: g.d.y, y: -g.d.x };
  const pos = sim.yacht.state.pos;
  const sgn = Math.sign((g.mouth.x - pos.x) * l.x + (g.mouth.y - pos.y) * l.y) || 1;
  const e = { x: l.x * sgn, y: l.y * sgn }; // Fahrtrichtung entlang des Fahrwassers
  const build = (straight: number, R: number) => {
    const b = L / 2 + straight;
    const aEnd = add(add(g.mouth, g.d, -b), l, sideOffset(sim, l, prm));
    const c = add(aEnd, e, -R);
    const pts: Vec2[] = [];
    for (let k = 0; k <= 12; k++) {
      const th = (k / 12) * (Math.PI / 2);
      pts.push(add(add(c, g.d, -R * Math.cos(th)), e, R * Math.sin(th)));
    }
    const leadIn = add(pts[0], e, -L);
    return { leadIn, path: [leadIn, ...pts], e };
  };
  // Bogen endet ein gutes Stück vor den Dalben: auf dem geraden Rest bis zur
  // Box steuert der Bahnregler den letzten Versatz bei Fahrt aus. Gerades
  // Stück und Radius so weit verkleinern, bis der Bogen frei von Hindernissen ist.
  // beim Eindrehen schwenkt das Heck nach außen: reichlich Abstand
  const clear = beam / 2 + ARC_CLEAR;
  const free = (path: Vec2[]) => path.every((q, k) => k === 0 || grid.lineFree(path[k - 1], q, clear));
  let best: { leadIn: Vec2; path: Vec2[]; e: Vec2 } | null = null;
  for (let straight = prm.straight; straight >= 2 && !best; straight -= 1) {
    for (let R = prm.radius; R >= 4; R -= 1) {
      // der Bogen bleibt im Fahrwasser (nicht durch eine leere Box gegenüber)
      if (L / 2 + straight + R > g.w - beam / 2 - 1.2) continue;
      const cand = build(straight, R);
      // das Ende des Bogens liegt nah an der Box – dort zählt nur der Anfang
      if (free(cand.path.slice(0, 10))) {
        best = cand;
        break;
      }
    }
  }
  return best ?? build(2, Math.max(4, Math.min(prm.radius, g.w - L / 2 - 2 - beam / 2 - 1.2)));
}

/** Strom längs der Gasse: Richtung stromauf (Einheitsvektor längs der Gasse) oder null bei wenig Strom. */
function upstreamDir(sim: Simulation, g: BoxGeo): Vec2 | null {
  const env = sim.env.settings;
  // Versatz des Bootes längs der Gasse: Strom plus Abdrift durch den Wind (grob 3 % der Windgeschwindigkeit)
  const l = { x: g.d.y, y: -g.d.x };
  const cur = (env.currentSpeedKn ?? 0) * 0.514 * dot(compassDir(env.currentTowardDeg ?? 0), l);
  // Wind „aus“ windFromDeg weht in die Gegenrichtung
  const wind = -(env.windSpeedKn ?? 0) * 0.514 * 0.03 * dot(compassDir(env.windFromDeg ?? 0), l);
  const along = cur + wind;
  if (Math.abs(along) < 0.08) return null;
  return { x: -l.x * Math.sign(along), y: -l.y * Math.sign(along) };
}

/**
 * Box bei Strom in der Gasse (aus der eigenen Fahrt box-stroemung): mit dem
 * Strom an der Box vorbei, in der Gasse mit Fahrt wenden, gegen den Strom
 * dicht vor den Dalben langsam zurück – der Strom von vorn gibt Ruderwirkung
 * bei wenig Fahrt über Grund –, vor der Box aufstoppen und eindrehen.
 */
function upstreamPhases(sim: Simulation, prm: PlanParams, geo: () => BoxGeo, up: Vec2, intoBox: (g: BoxGeo) => number): Phase[] {
  const L = sim.yacht.model.cfg.hull.loa;
  // Wendepunkt: ein Stück stromab der Box, auf der gegenüberliegenden Gassenseite
  const turnAt = () => {
    const g = geo();
    return add(add(g.mouth, g.d, -g.w * (prm.uturnSide ?? 0.65)), up, -UTURN_PAST);
  };
  // Kriechlinie: parallel zur Dalbenreihe, ein gutes Stück vor ihr
  const lineY = () => {
    const g = geo();
    // stromauf vorhalten: beim Aufstoppen und Eindrehen versetzt der Strom noch ein Stück
    const cur = (sim.env.settings.currentSpeedKn ?? 0) * 0.514;
    return add(add(g.mouth, g.d, -(L / 2 + prm.stage * 6 + 1)), up, cur * (prm.upLead ?? 8));
  };
  const uturn: Phase[] = [
    // langsam an der Box vorbei: mit Wind/Strom von achtern bremst das Boot kaum, die Wende würde zu weit
    travelPhase(turnAt, Math.min(prm.cruise, prm.upCruise ?? 0.8), 'Mit dem Strom an der Box vorbei – gleich dahinter in der Gasse wenden', 0.6),
    {
      note: 'In der Gasse mit Fahrt wenden: Ruder hart, kräftig Gas – auf der Stelle versetzte der Strom zu weit',
      timeout: 60,
      tick: (p) => {
        const err = wrapAngle(hdg(up) - p.psi);
        if (Math.abs(err) < 0.35) return true;
        // vor dem Wind noch viel Fahrt: erst etwas aufstoppen, sonst wird der Bogen zu weit
        if (!p.mem.slowed && p.u > (prm.uturnSpeed ?? 0.9)) {
          p.set(-0.5, 0);
          return false;
        }
        p.mem.slowed = 1;
        // zur Boxreihe hin eindrehen: auf der gegenüberliegenden Seite begonnen, dort ist Platz
        p.mem.dir ??= Math.sign(wrapAngle(hdg(geo().d) - p.psi)) || Math.sign(err) || 1;
        p.set(UTURN_LEVER, p.mem.dir);
        return false;
      },
    },
  ];
  if (prm.upPivot) return [...uturn, ...pivotPhases(sim, prm, geo, up, intoBox)];
  return [
    ...uturn,
    retryLoop(
      (attempt) => [
        ...(attempt
          ? [
              {
                note: 'Rückwärts von den Dalben weg, stromauf neu ansetzen',
                timeout: 40,
                tick: (p: Pilot) => {
                  const g = geo();
                  const room = -dot({ x: p.pos.x - g.mouth.x, y: p.pos.y - g.mouth.y }, g.d) - p.loa / 2;
                  if (room < 4 && p.phaseTime < 30) {
                    p.set(p.speedLever(-0.4), 0);
                    return false;
                  }
                  p.set(p.speedLever(0), 0);
                  return Math.abs(p.u) < 0.12;
                },
              } as Phase,
              turnPhase(() => hdg(up), 'Bug wieder gegen den Strom', true),
            ]
          : []),
        {
          note: 'Gegen den Strom dicht vor den Dalben langsam zurück zur Box – Ballfender an die Bugschulter stromab',
          timeout: 120,
          tick: (p) => {
            if (!p.mem.ball && prm.upBall !== false) {
              // an die Dalbe stromab lehnt sich das Boot beim Einfahren: Ballfender dort an die Bugschulter
              p.mem.ball = 1;
              const h = intoBox(geo());
              const stb = { x: Math.cos(h), y: -Math.sin(h) };
              const side = Math.sign(-dot(up, stb)) || 1;
              const hull = p.y.model.cfg.hull;
              p.act({ k: 'ball', x: hull.loa / 2 - 1.6, y: side * hull.beam * 0.42 });
            }
            const c = lineY();
            const left = p.followLine(add(c, up, -30), c, prm.approach * 0.8);
            return left > -((p.u * p.u) / 0.5 + 0.5);
          },
        },
        stopPhase('Vor der Box aufstoppen – gegen den Strom'),
        turnPhase(
          () => {
            // Bug zur Box und etwas gegen den Strom vorhalten
            const cur = (sim.env.settings.currentSpeedKn ?? 0) * 0.514;
            const k = (prm.upCrab ?? 0.6) * (cur / ((prm.glideSpeed ?? GLIDE.speed) + 0.2));
            return hdg(add(geo().d, up, k));
          },
          'Bug zur Box drehen und gegen den Strom vorhalten: Ruder hart, kurze Gasstöße voraus',
          true,
        ),
        // gleich mit Fahrt und Vorhalt gegen den Strom hinein – ausgekuppelt treibt das Boot quer ab
        ...(solo(sim) ? enterBox(geo, prm, true, intoBox) : [glideIn(sim, sim.targetBerth!, 'bowToPier', geo, true, prm)]),
      ],
      3,
      'Zu weit seitlich an den Dalben – zurück und neu ansetzen',
    ),
  ];
}

/**
 * Box gegen den Strom um die Dalbe stromab eindrehen (Skipper-Hinweis zu
 * box-stroemung): gegen den Strom dicht an der Dalbenreihe entlang, bis der
 * Bug an der Dalbe stromab ist, dann hart zur Box – das Boot dreht um die
 * Dalbe, der Strom drückt es dagegen. Sobald der Bug an der Dalbe vorbei ist,
 * Ballfender an die Bugschulter dort. Dann gerade hinein.
 */
function pivotPhases(sim: Simulation, prm: PlanParams, geo: () => BoxGeo, up: Vec2, intoBox: (g: BoxGeo) => number): Phase[] {
  const berth = sim.targetBerth!;
  const L = sim.yacht.model.cfg.hull.loa;
  const B = sim.yacht.model.cfg.hull.beam;
  const lat0 = () => ({ x: geo().d.y, y: -geo().d.x });
  const half = () => {
    const l = lat0();
    const v = berth.poly.map((q) => dot(q, l));
    return (Math.max(...v) - Math.min(...v)) / 2;
  };
  // Dalbe stromab an der Boxöffnung
  const pile = () => add(geo().mouth, up, -half());
  // Kriechlinie: Bordwand zur Box gut einen Meter vor der Dalbenreihe
  const line = () => add(pile(), geo().d, -(B / 2 + (prm.pivotGap ?? 1.2)));
  return [
    {
      note: 'Gegen den Strom dicht an der Dalbenreihe entlang bis zur Dalbe stromab',
      timeout: 150,
      tick: (p) => {
        // Ballfender früh an die Bugschulter zur Box (braucht ein paar Sekunden, bis er sitzt)
        if ((prm.pivotBallAt ?? 0.3) <= -3 && !p.mem.ball && !p.sim.crew.busy) {
          p.mem.ball = 1;
          const stb = { x: Math.cos(p.psi), y: -Math.sin(p.psi) };
          const side = Math.sign(dot(geo().d, stb)) || 1;
          p.act({ k: 'ball', x: L / 2 - (prm.pivotBallX ?? 2.2), y: side * B * 0.42 });
        }
        const c = line();
        p.aheadPower = true;
        p.followLine(add(c, up, -40), add(c, up, 20), prm.approach * 0.7);
        // Bug auf Höhe der Dalbe (plus Vorlauf)?
        const bow = add(p.pos, { x: Math.sin(p.psi), y: Math.cos(p.psi) }, L / 2);
        return dot({ x: bow.x - pile().x, y: bow.y - pile().y }, up) > (prm.pivotLead ?? 0.5);
      },
    },
    {
      note: 'Hart zur Box gegen die Dalbe lenken – das Boot dreht um sie, der Strom drückt es dagegen; Bug vorbei: Ballfender dorthin',
      timeout: 60,
      tick: (p) => {
        const g = geo();
        const h = intoBox(g);
        const err = wrapAngle(h - p.psi);
        p.mem.dir ??= Math.sign(err) || 1;
        const bow = add(p.pos, { x: Math.sin(p.psi), y: Math.cos(p.psi) }, L / 2);
        const past = dot({ x: bow.x - g.mouth.x, y: bow.y - g.mouth.y }, g.d) > (prm.pivotBallAt ?? 0.3);
        if (past && !p.mem.ball && (prm.pivotBallAt ?? 0.3) > -3) {
          p.mem.ball = 1;
          // auf die Seite, auf der die Dalbe liegt
          const stb = { x: Math.cos(p.psi), y: -Math.sin(p.psi) };
          const pl = pile();
          const side = Math.sign(dot({ x: pl.x - p.pos.x, y: pl.y - p.pos.y }, stb)) || 1;
          p.act({ k: 'ball', x: L / 2 - (prm.pivotBallX ?? 2.2), y: side * B * 0.42 });
        }
        if (Math.abs(err) < 0.15) {
          p.aheadPower = false;
          return true;
        }
        p.set(prm.pivotThr ?? 0.5, p.mem.dir);
        return false;
      },
    },
    glideIn(sim, berth, 'bowToPier', geo, false, prm),
  ];
}

/**
 * Heck voran in die Box gegen starken Versatz (Wind/Strom längs der Gasse):
 * in Lee an der Box vorbei und dort aufstoppen – ohne zu wenden, der Bug zeigt
 * nach Lee –, dann rückwärts gegen den Versatz an der Dalbenreihe zurück (das
 * Heck läuft stabil in den Wind) und an der Box das Heck hineindrehen.
 */
function sternUpPhases(sim: Simulation, prm: PlanParams, geo: () => BoxGeo, up: Vec2, intoBox: (g: BoxGeo) => number): Phase[] {
  const L = sim.yacht.model.cfg.hull.loa;
  // Linie parallel zur Dalbenreihe: Bootsmitte so weit vor den Dalben, dass das Boot beim Hineindrehen Platz hat
  const lineAt = (along: number) => add(add(geo().mouth, geo().d, -(L / 2 + (prm.sternUpGap ?? 2))), up, along);
  return [
    {
      note: 'In Lee an der Box vorbei – nicht wenden, der Bug bleibt in Lee',
      timeout: 120,
      tick: (p) => {
        p.followLine(lineAt(40), lineAt(-60), Math.min(prm.cruise, prm.upCruise ?? 0.8));
        // vorbei, sobald die Bootsmitte das Stück in Lee der Box erreicht hat (seitlicher Versatz egal)
        return dot({ x: p.pos.x - geo().mouth.x, y: p.pos.y - geo().mouth.y }, up) < -(L / 2 + (prm.sternUpPast ?? 6));
      },
    },
    stopPhase('Aufstoppen – das Heck zeigt in den Wind'),
    turnPhase(() => hdg(up) + Math.PI, 'Bug genau nach Lee ausrichten', true),
    {
      note: 'Rückwärts gegen den Wind an der Dalbenreihe zurück – das Heck läuft stabil in den Wind',
      timeout: 120,
      tick: (p) => {
        p.asternPower = true;
        const a = lineAt(-40);
        const b = lineAt(20);
        p.followLine(a, b, -(prm.sternUpSpeed ?? 0.5));
        const along = dot({ x: p.pos.x - geo().mouth.x, y: p.pos.y - geo().mouth.y }, up);
        if (along > (prm.sternUpLead ?? 1)) {
          p.asternPower = false;
          return true;
        }
        return false;
      },
    },
    stopPhase('Vor der Box aufstoppen'),
    turnPhase(() => intoBox(geo()), 'Heck in die Box drehen: Ruder hart, kurze Gasstöße voraus – der Wind hilft', true),
  ];
}

function moorBox(sim: Simulation, berth: Berth, o: Orientation, prm: PlanParams, lateFenders: Phase[] = []): Phase[] {
  const geo = () => boxGeo(sim, berth, o, prm);
  const sternIn = o === 'sternToPier';
  const intoBox = (g: BoxGeo) => (sternIn ? hdg(g.d) + Math.PI : hdg(g.d));
  const up = !sternIn && prm.upstream ? upstreamDir(sim, geo()) : null;
  if (up)
    return solo(sim)
      ? [...upstreamPhases(sim, prm, geo, up, intoBox), ...lateFenders, ...linesPhases(berth, o)]
      : [...upstreamPhases(sim, prm, geo, up, intoBox), heaveBowPhase(), ...lateFenders, linesPhases(berth, o)[2]];
  if (!sternIn) {
    const tries = 3;
    const approachRun = (attempt: number): Phase[] => {
      let arc: { leadIn: Vec2; path: Vec2[]; e: Vec2 } | null = null;
      const backOff: Phase = {
        note: 'Rückwärts von den Dalben weg ins Fahrwasser',
        timeout: 40,
        tick: (p) => {
          const g = geo();
          const room = -dot({ x: p.pos.x - g.mouth.x, y: p.pos.y - g.mouth.y }, g.d) - p.loa / 2;
          if (room < 5 && p.phaseTime < 30) {
            p.set(p.speedLever(-0.4), 0);
            return false;
          }
          p.set(p.speedLever(0), 0);
          return Math.abs(p.u) < 0.12;
        },
      };
      return [
        ...(attempt ? [backOff] : []),
        travelPhase(
          () => (arc = arcIn(sim, geo(), prm)).leadIn,
          prm.cruise,
          attempt ? 'Zurück ins Fahrwasser und neu ausholen' : 'Durchs Fahrwasser – auf der gegenüberliegenden Seite ausholen',
        ),
        // kommt das Boot aus der falschen Richtung (neuer Anlauf), erst in Fahrtrichtung des Bogens drehen
        {
          timeout: 60,
          tick: (p) => {
            const h = hdg(arc!.e);
            if (!p.mem.chk) {
              p.mem.chk = 1;
              p.mem.need = Math.abs(wrapAngle(h - p.psi)) > 0.8 ? 1 : 0;
            }
            if (!p.mem.need) return true;
            return p.turnOnSpot(h) || (p.phaseTime > 30 && Math.abs(wrapAngle(h - p.psi)) < 0.5);
          },
        },
        {
          note: 'In einem Bogen auf die Achse der Box eindrehen – Schraubenstrahl aufs Ruder',
          timeout: 60,
          tick: (p) => {
            const done = p.followPath(arc!.path, prm.arc, prm.look, false);
            // Ruder hart: etwas mehr Gas, damit der Schraubenstrahl das Ruder kräftig anströmt
            const c = p.y.controls;
            if (Math.abs(c.helm) > 0.85 && p.u < prm.arc + 0.15) p.set(Math.max(c.throttle, 0.3), c.helm);
            return done;
          },
        },
        // beim letzten Versuch notfalls vor der Box seitlich versetzen statt neu anzulaufen
        ...(prm.lines
          ? [bowInWithLines(sim, berth, o, geo, intoBox)]
          : prm.glide && (!solo(sim) || prm.soloGlide)
            ? [glideIn(sim, berth, o, geo, attempt < tries - 1, prm)]
            : enterBox(geo, prm, false, intoBox, false, attempt < tries - 1)),
      ];
    };
    if (prm.drift)
      return solo(sim)
        ? [...driftPhases(sim, berth, o, prm, geo, intoBox), ...lateFenders, ...linesPhases(berth, o)]
        : [...driftPhases(sim, berth, o, prm, geo, intoBox), heaveBowPhase(), ...lateFenders, linesPhases(berth, o)[2]];
    if (prm.lines) return [retryLoop(approachRun, 1, ''), heaveBowPhase(), ...lateFenders, linesPhases(berth, o)[2]];
    // einhand (eigene Fahrt einhand-box-flaute): mit Standgas hineingleiten, im Vorbeigleiten die Heckleinen
    // über die Dalben, eine kurz vor der Endlage belegen (bremst), dann in Ruhe die Bugleinen
    if (prm.glide && solo(sim) && prm.soloGlide)
      return [retryLoop(approachRun, tries, 'Fehlanfahrt – abbrechen und neu anlaufen'), ...lateFenders, ...linesPhases(berth, o)];
    if (prm.glide && !solo(sim)) {
      const settle = linesPhases(berth, o)[2];
      const heaveBow = heaveBowPhase();
      return [retryLoop(approachRun, tries, 'Fehlanfahrt – abbrechen und neu anlaufen'), heaveBow, ...lateFenders, settle];
    }
    return [retryLoop(approachRun, tries, 'Fehlanfahrt – abbrechen und neu anlaufen'), ...lateFenders, ...linesPhases(berth, o)];
  }
  const upS = sternIn && prm.sternUp ? upstreamDir(sim, geo()) : null;
  if (upS) return [...sternUpPhases(sim, prm, geo, upS, intoBox), ...enterBox(geo, prm, true, intoBox), ...lateFenders, ...linesPhases(berth, o)];
  if (prm.lines) return prm.hang ? sternHangPhases(sim, berth, o, prm, geo, intoBox, lateFenders) : sternInWithLines(sim, berth, o, prm, geo, intoBox, lateFenders);
  return [
    ...stageApproach(
      sim,
      prm,
      geo,
      () => intoBox(geo()),
      sternIn ? 'Heck zur Box drehen: Ruder hart, kurze Gasstöße voraus' : 'Bug zur Box drehen: Ruder hart, kurze Gasstöße voraus',
    ),
    ...enterBox(geo, prm, true, intoBox),
    ...lateFenders,
    ...linesPhases(berth, o),
  ];
}

/**
 * Vor den Dalben auf die Achse der Box ausrichten: liegt das Boot seitlich
 * versetzt oder schräg, auf der Stelle zu einem Punkt auf der Achse drehen,
 * hinkriechen, dann wieder in Achsrichtung drehen – so oft wie nötig.
 */
function alignPhase(geo: () => BoxGeo, sternIn: boolean, intoBox: (g: BoxGeo) => number, retry = false): Phase {
  return {
    note: 'Vor den Dalben genau auf die Mitte der Box ausrichten',
    timeout: 150,
    tick: (p) => {
      const g = geo();
      const L = p.loa;
      const axisH = intoBox(g);
      const rel = { x: p.pos.x - g.mouth.x, y: p.pos.y - g.mouth.y };
      const along = dot(rel, g.d); // < 0: vor den Dalben
      const lat = { x: g.d.y, y: -g.d.x };
      const xte = dot(rel, lat);
      const herr = wrapAngle(axisH - p.psi);
      const m = p.mem;
      // Abstand des Bootsendes zur Dalbenreihe und gewünschter Anlauf (gut 6 m, wenn das Fahrwasser es hergibt)
      const room = -along - L / 2;
      const runup = Math.max(2.5, Math.min(12, g.w - L / 2 - 1.5) - L / 2);
      const st = m.st ?? 5;
      if (st === 5) {
        // sanft aufstoppen; solange noch Fahrt im Schiff ist, mit dem Ruder gegen den Radeffekt halten
        const u = p.u;
        const lever = u > 0.25 ? -0.35 : u > 0.05 ? -0.3 : u < -0.25 ? 0.35 : u < -0.05 ? 0.3 : 0;
        p.set(lever, Math.abs(u) > 0.15 ? p.helmFor(axisH, sternIn ? u > 0 : u < 0) : 0);
        if (Math.abs(p.u) < 0.1 && Math.abs(p.y.state.v) < 0.25) m.st = 0;
        return false;
      }
      if (st === 0) {
        if (room < runup - 1) {
          m.st = 6;
          return false;
        }
        if (Math.abs(xte) >= 1.1) {
          // zu weit neben der Achse: lieber neu anlaufen als auf der Stelle versetzen
          if (retry) return 'retry';
          m.st = 1;
          m.t = p.phaseTime;
          m.kick = 0;
          return false;
        }
        if (Math.abs(herr) >= 0.2) {
          m.st = 3;
          m.kick = 0;
          return false;
        }
        return Math.abs(p.r) < 0.05;
      }
      if (st === 6) {
        // weg von den Dalben, Kurs auf der Achse halten
        p.set(p.speedLever(sternIn ? 0.3 : -0.3), 0);
        if (room >= runup) m.st = 5;
        return false;
      }
      if (st === 1) {
        // zu einem Punkt auf der Achse drehen, gut zwei Meter weiter zur Box
        const tgt = add(add(g.mouth, g.d, along + 2.5), lat, 0);
        const dirTo = hdg({ x: tgt.x - p.pos.x, y: tgt.y - p.pos.y });
        const h = sternIn ? dirTo + Math.PI : dirTo;
        if (p.turnOnSpot(h)) {
          m.h = h;
          m.st = 2;
          m.t = p.phaseTime;
          m.x0 = Math.sign(xte);
        }
        return false;
      }
      if (st === 2) {
        // hinkriechen, bis die Achse (mit Auslauf beim Aufstoppen) erreicht ist
        p.set(p.speedLever(sternIn ? -0.28 : 0.28), p.helmFor(m.h, sternIn));
        const s = p.y.state;
        const latVel = dot(bodyToWorld({ x: s.u, y: s.v }, s.psi), lat);
        const pred = xte + latVel * 2.2;
        // beim Zurückdrehen auf der Stelle versetzt das Boot weiter in Kriechrichtung (≈ 1,6 m je rad)
        const drift = 0.15 + 1.6 * Math.abs(herr);
        if (Math.sign(pred) !== m.x0 || Math.abs(pred) < drift || p.phaseTime - m.t > 20) m.st = 5;
        return false;
      }
      // st 3: in Achsrichtung drehen
      if (p.turnOnSpot(axisH)) m.st = 5;
      return false;
    },
  };
}

/**
 * Gerade in die Box hinein und in der Endlage aufstoppen. Liegt das Boot kurz
 * vor den Dalben nicht mittig und gerade genug, wird abgebrochen, zurück-
 * gesetzt und neu ausgerichtet (wie es ein Skipper auch täte).
 */
function enterBox(geo: () => BoxGeo, prm: PlanParams, sternIn: boolean, intoBox: (g: BoxGeo) => number, underway = false, retry = false): Phase[] {
  const align = alignPhase(geo, sternIn, intoBox, retry);
  const approachNote = sternIn ? 'Langsam rückwärts einfahren, Kurs mit kleinen Ruderlagen halten' : 'Langsam und gerade einfahren, früh auskuppeln';
  const approach = (p: Pilot): boolean | 'abort' => {
    const g = geo();
    const v = sternIn ? -prm.approach : prm.approach;
    // Restweg bis zur Endlage entlang der Box; rechtzeitig aufstoppen
    const rest = dot({ x: g.final.pos.x - p.pos.x, y: g.final.pos.y - p.pos.y }, g.d);
    const brake = (p.u * p.u) / (2 * 0.15) + 0.5;
    if (rest < brake) return true;
    const lat = { x: g.d.y, y: -g.d.x };
    const xte = dot({ x: p.pos.x - g.mouth.x, y: p.pos.y - g.mouth.y }, lat);
    const herr = wrapAngle(intoBox(g) - p.psi);
    // Abstand des vorderen Endes (in Fahrtrichtung) zur Dalbenreihe
    const gap = -dot({ x: p.pos.x - g.mouth.x, y: p.pos.y - g.mouth.y }, g.d) - p.loa / 2;
    if (gap < 0.8 && gap > -0.5 && (Math.abs(xte) > 0.3 || Math.abs(herr) > 0.08)) return 'abort';
    // zwischen den Dalben nur noch kleine Kurskorrekturen – schräg passt das Boot nicht hinein
    const a = add(g.final.pos, g.d, -30);
    // vor den Dalben langsam (Zeit zum Ausrichten), in der Box mit etwas mehr Fahrt
    const vv = Math.sign(v) * (gap > 0 ? Math.min(Math.abs(v), 0.35) : rest < 4 ? Math.min(Math.abs(v), 0.3) : Math.min(Math.abs(v), 0.45));
    p.followLine(a, g.final.pos, vv, gap < 1.5 ? 0.1 : 0.3);
    // aus dem Stand nur wenig Ruder: sonst schiebt der Schraubenstrahl das Heck seitlich weg
    const lim = 0.15 + Math.abs(p.u) * 1.5;
    if (Math.abs(p.y.controls.helm) > lim) p.set(p.y.controls.throttle, Math.sign(p.y.controls.helm) * lim);
    // klemmt das Boot zwischen den Dalben (Fender drücken): etwas mehr Gas, bis es durchrutscht
    const touching = p.sim.collisions.contacts.length > 0;
    const slow = Math.abs(p.u) < Math.abs(v) * 0.3;
    const push = p.mem.push ?? 0;
    if (slow && (touching || push > 0)) p.mem.push = Math.min(0.4, push + 0.01);
    else if (!slow) p.mem.push = Math.max(0, push - 0.03);
    if (p.mem.push > 0) p.set(p.y.controls.throttle + Math.sign(v) * p.mem.push, p.y.controls.helm);
    // Rückwärts wirkt das Ruder bei langsamer Fahrt kaum gegen den Radeffekt: den Kurs mit
    // kurzen Gasstößen voraus und Hartruder (Schraubenstrahl aufs Ruder) korrigieren
    if (sternIn) {
      const st = p.y.state;
      const vel = bodyToWorld({ x: st.u, y: st.v }, st.psi);
      const vlat = dot(vel, lat);
      const corr = clamp(Math.atan((ASTERN_GAIN * TRACK.kx * xte + TRACK.kv * vlat) / (Math.abs(p.u) + TRACK.soft)), -(gap < 1.5 ? 0.1 : 0.3), gap < 1.5 ? 0.1 : 0.3);
      const want = hdg(g.d) - corr + Math.PI;
      const err = wrapAngle(want - p.psi);
      const m = p.mem;
      if (m.kickT === undefined && Math.abs(err) > ASTERN_KICK) m.kickT = p.phaseTime;
      if (m.kickT !== undefined) {
        if (Math.abs(err) < ASTERN_KICK * 0.4 || p.phaseTime - m.kickT > 1.5) m.kickT = undefined as unknown as number;
        else p.set(0.5, Math.sign(err));
      }
    }
    return false;
  };
  let mode: 'align' | 'approach' = 'align';
  let subMem: Record<string, number> = {};
  let subT0 = 0;
  return [
    {
      note: underway ? approachNote : 'Vor den Dalben genau auf die Mitte der Box ausrichten',
      timeout: 300,
      start: (p) => {
        mode = underway ? 'approach' : 'align';
        subMem = {};
        subT0 = p.phaseTime;
      },
      tick: (p) => {
        // Unterphasen mit eigenem Speicher und eigener Zeit
        const outerMem = p.mem;
        const outerT = p.phaseTime;
        p.mem = subMem;
        p.phaseTime = outerT - subT0;
        let r: boolean | 'fail' | 'abort' | 'retry';
        try {
          r = mode === 'align' ? align.tick(p) : approach(p);
        } finally {
          p.mem = outerMem;
          p.phaseTime = outerT;
        }
        if (mode === 'align' && r === true) {
          mode = 'approach';
          subMem = {};
          subT0 = outerT;
          p.note(approachNote);
          return false;
        }
        if (r === 'retry') return 'retry';
        if (mode === 'approach' && r === 'abort') {
          if (retry) return 'retry';
          mode = 'align';
          subMem = {};
          subT0 = outerT;
          p.note('Nicht gerade genug – zurücksetzen und neu ausrichten');
          return false;
        }
        return r === true;
      },
    },
    stopPhase(sternIn ? 'Aufstoppen – kurz voraus einkuppeln' : 'Aufstoppen – kurz rückwärts einkuppeln'),
  ];
}

/** Die beiden Dalben der Box, nach der aktuellen Lage der Yacht: Bb- und Stb-Seite. */
function pilesOf(sim: Simulation, berth: Berth): Record<'p' | 's', string> {
  const ids = new Set(berth.requirements.flatMap((r) => r.anchors));
  const st = sim.yacht.state;
  const piles = sim.harbor.anchors
    .filter((a) => a.kind === 'pile' && ids.has(a.id))
    .map((a) => ({ id: a.id, y: worldToBody({ x: a.pos.x - st.pos.x, y: a.pos.y - st.pos.y }, st.psi).y }))
    .sort((a, b) => a.y - b.y);
  return { p: piles[0].id, s: piles[piles.length - 1].id };
}

/**
 * Rückwärts in die Box mit Manöverleinen: Sobald die Dalben in Wurfweite
 * sind, je eine Manöverleine doppelt über die Achterklampe um die Dalbe und
 * ins Cockpit. Dann rückwärts hinein, die Leinen über die Winschen dosiert
 * fieren: beide bremsen und ziehen das Heck zur Mitte; welche Seite mehr
 * hält, lenkt. Wind und Radeffekt verlieren so ihren Schrecken.
 */
/**
 * Vor die Box (Aufstopp-Punkt `stage`) – normal: hinfahren, aufstoppen, auf der
 * Stelle drehen. Mit `stageArc`: im Viertelkreis auf den Punkt einschwenken, so
 * dass das Boot dort schon im Zielkurs liegt (z. B. Box am Ende einer Gasse vor
 * einer Mauer: geradeaus käme der Bug an die Mauer, bevor das Boot am Punkt ist).
 */
function stageApproach(sim: Simulation, prm: PlanParams, geo: () => BoxGeo, heading: () => number, turnNote: string): Phase[] {
  // Aufstopp-Punkt gegen den Versatz (Wind/Strom längs der Gasse) vorhalten: beim Drehen treibt das Boot zurück
  const stage = () => {
    const g = geo();
    const up = prm.stageLead ? upstreamDir(sim, g) : null;
    return up ? add(g.stage, up, prm.stageLead!) : g.stage;
  };
  if (!prm.stageArc)
    return [
      travelPhase(stage, prm.cruise, 'Durchs Fahrwasser vor die Box – ruhig und mittig'),
      stopPhase('Vor der Box aufstoppen'),
      turnPhase(heading, turnNote, true),
    ];
  const L = sim.yacht.model.cfg.hull.loa;
  const B = sim.yacht.model.cfg.hull.beam;
  const R = prm.stageArc;
  const right = (h: number) => ({ x: Math.cos(h), y: -Math.sin(h) });
  const fwd = (h: number) => ({ x: Math.sin(h), y: Math.cos(h) });
  let arc: Vec2[] = [];
  const build = (): Vec2 => {
    const T = stage();
    const h = heading();
    const grid = gridFor(sim.harbor);
    const pos = sim.yacht.state.pos;
    let best: { pts: Vec2[]; lead: Vec2; d: number } | null = null;
    for (const turn of [1, -1]) {
      // Rechtskurve (turn = 1): Mittelpunkt rechts vom Boot
      const C = add(T, right(h), turn * R);
      const pts: Vec2[] = [];
      for (let k = 0; k <= 12; k++) {
        const hk = h - turn * (Math.PI / 2) * (1 - k / 12);
        pts.push(add(C, right(hk), -turn * R));
      }
      const h0 = h - turn * (Math.PI / 2);
      const lead = add(pts[0], fwd(h0), -L);
      const free = [lead, ...pts].every((q, k, a) => k === 0 || grid.lineFree(a[k - 1], q, B / 2 + 0.5));
      const d = Math.hypot(lead.x - pos.x, lead.y - pos.y);
      if (free && (!best || d < best.d)) best = { pts: [lead, ...pts], lead, d };
    }
    if (!best) return T;
    arc = best.pts;
    return best.lead;
  };
  return [
    travelPhase(build, prm.cruise, 'Durchs Fahrwasser – Anlauf für den Bogen vor die Box'),
    {
      note: 'Im Bogen vor die Box einschwenken – dort schon im Kurs zum Rückwärtsfahren',
      timeout: 90,
      tick: (p) => (arc.length ? p.followPath(arc, prm.approach, 3, true, 0) : true),
    },
    stopPhase('Vor der Box aufstoppen'),
    turnPhase(heading, turnNote, true),
  ];
}

function sternInWithLines(
  sim: Simulation,
  berth: Berth,
  o: Orientation,
  prm: PlanParams,
  geo: () => BoxGeo,
  intoBox: (g: BoxGeo) => number,
  lateFenders: Phase[],
): Phase[] {
  const piles = () => pilesOf(sim, berth);
  const anchor = (id: string) => sim.harbor.anchors.find((a) => a.id === id)!;
  const axisState = (p: Pilot) => {
    const g = geo();
    const lat = { x: g.d.y, y: -g.d.x };
    const rel = { x: p.pos.x - g.mouth.x, y: p.pos.y - g.mouth.y };
    return {
      g,
      xte: dot(rel, lat),
      herr: wrapAngle(intoBox(g) - p.psi),
      rest: dot({ x: g.final.pos.x - p.pos.x, y: g.final.pos.y - p.pos.y }, g.d),
    };
  };
  const slips = () => sim.lines.lines.filter((l) => l.slip);
  const lean: Phase[] = solo(sim)
    ? [
        {
          note: 'Manöverleinen vorbereiten: doppelt über die Achterklampen, Holepart auf die Winschen',
          timeout: 120,
          tick: (p) => {
            p.set(0, 0);
            if (!p.mem.sent) {
              p.mem.sent = 1;
              for (const side of ['p', 's']) p.act({ k: 'prepSlip', fixed: `stern-${side}`, work: `stern-${side}` });
            }
            return !p.sim.crew.busy && p.sim.crew.atHelm;
          },
        },
      ]
    : [];
  return [
    ...lean,
    ...stageApproach(sim, prm, geo, () => intoBox(geo()), 'Heck zur Box drehen: Ruder hart, kurze Gasstöße voraus'),
    {
      note: 'Rückwärts an die Dalben – nur grob mittig, die Leinen richten den Rest',
      timeout: 90,
      tick: (p) => {
        const { g, herr, xte } = axisState(p);
        // Heck an der Dalbenreihe, grob mittig und beide Dalben in Wurfweite: Manöverleinen rüber
        const gap = -dot({ x: p.pos.x - g.mouth.x, y: p.pos.y - g.mouth.y }, g.d) - p.loa / 2;
        const reach = (['p', 's'] as const).every((side) => sim.lines.canReach(p.y, `stern-${side}`, anchor(piles()[side])).ok);
        if (reach && gap < 5 && Math.abs(xte) < 2.5 && Math.abs(herr) < 0.35) {
          p.set(0, 0);
          return true;
        }
        p.followLine(add(g.final.pos, g.d, -30), g.final.pos, -0.3, 0.3);
        // Kurs mit kurzem Gasstoß voraus und Hartruder halten
        if (Math.abs(herr) > 0.15) p.set(0.5, Math.sign(herr));
        return false;
      },
    },
    {
      note: 'Manöverleinen doppelt über die Achterklampen um die Dalben – Holepart ins Cockpit auf die Winschen',
      timeout: 40,
      tick: (p) => {
        p.set(p.speedLever(0), 0);
        if (!p.mem.sent) {
          p.mem.sent = 1;
          const pl = piles();
          for (const side of ['p', 's'] as const) p.act({ k: 'slip', fixed: `stern-${side}`, anchor: pl[side], work: `stern-${side}` });
        }
        return slips().length >= 2 && !p.sim.crew.busy && p.sim.crew.atHelm;
      },
    },
    {
      note: 'An den Leinen rückwärts hinein: dosiert fieren, die Seite, zu der das Heck soll, mehr halten',
      timeout: 240,
      tick: (p) => {
        const { xte, herr, rest } = axisState(p);
        const L = sim.lines;
        // vor dem Steg: beide Leinen dicht halten – sie stoppen das Boot
        if (rest < 0.6 + (p.u * p.u) / 0.3) {
          L.ease = 0;
          L.steer = 0;
          p.set(0, 0);
          return Math.abs(p.u) < 0.08;
        }
        const pair = L.cockpitPair(p.y);
        if (!pair) return false;
        const g = geo();
        const gap = -dot({ x: p.pos.x - g.mouth.x, y: p.pos.y - g.mouth.y }, g.d) - p.loa / 2;
        // Dalbe auf der Seite, zu der das Heck muss (die weiter entfernte)
        const side = (l: (typeof pair)[number]) => Math.abs(dot({ x: l.anchor.pos.x - p.pos.x, y: l.anchor.pos.y - p.pos.y }, { x: g.d.y, y: -g.d.x }));
        const farIdx = side(pair[0]) > side(pair[1]) ? 0 : 1;
        if (gap > -0.5 && Math.abs(xte) > 0.25) {
          // Heck noch vor den Dalben: die Leine zur fernen Dalbe auf der Winsch dichtholen –
          // sie zieht das Heck zur Mitte –, die andere fieren
          const far = pair[farIdx];
          if (far.mode !== 'heave' && !p.mem.heaving) {
            p.mem.heaving = 1;
            p.act({ k: 'line', id: far.id, act: 'heave' });
          }
          L.ease = 0.5;
          L.steer = farIdx === 0 ? 0.5 : -0.5;
          // ganz langsam, damit die Leine Zeit hat, das Heck herüberzuziehen; dicht vor den Dalben warten
          const vmax = gap > 1.5 ? 0.2 : Math.abs(xte) > 0.6 ? 0 : 0.12;
          p.set(p.u < -vmax - 0.05 ? 0.3 : p.u < -vmax ? 0 : -0.3, 0);
          return false;
        }
        if (p.mem.heaving) {
          p.mem.heaving = 0;
          for (const l of pair) if (l.mode !== 'cleated') p.act({ k: 'line', id: l.id, act: 'cleated' });
        }
        // zwischen den Dalben: dosiert fieren, die Seite, zu der das Heck soll, mehr halten
        const s = clamp(LINE_STEER.kx * xte + LINE_STEER.kh * herr, -0.5, 0.5);
        L.ease = LINE_STEER.ease;
        L.steer = Math.round(s * 100) / 100;
        p.set(p.u < -0.3 ? 0 : -LINE_STEER.thrust, 0);
        // der Bug schwenkt aus: kurzer Gasstoß voraus mit Hartruder (Schraubenstrahl aufs Ruder)
        const m = p.mem;
        if (m.kickT === undefined && Math.abs(herr) > LINE_STEER.kick) m.kickT = p.phaseTime;
        if (m.kickT !== undefined) {
          if (Math.abs(herr) < LINE_STEER.kick * 0.4 || p.phaseTime - m.kickT > 1.0) m.kickT = undefined as unknown as number;
          else p.set(0.5, Math.sign(herr));
        }
        return false;
      },
    },
    ...lateFenders,
    ...linesPhases(berth, o).slice(0, 2),
    {
      note: 'Festmacher sind dicht – Manöverleinen über Slip einholen',
      timeout: 60,
      tick: (p) => {
        p.set(0, 0);
        if (p.sim.crew.busy) return false;
        const sl = slips();
        if (!sl.length) return p.sim.crew.atHelm || (p.act({ k: 'helm' }), false);
        for (const l of solo(sim) ? sl.slice(0, 1) : sl) p.act({ k: 'line', id: l.id, act: 'release' });
        return false;
      },
    },
    linesPhases(berth, o)[2],
  ];
}

/**
 * Rückwärts in die Box bei viel Wind von der Box her (eigene Fahrt box-sturm-rueckwaerts):
 * nicht erst mühsam das Heck an die Dalben bringen, sondern mit dem Wind dicht an der
 * Dalbenreihe vorbeifahren und im Vorbeifahren je eine Manöverleine von den Achterklampen
 * um die Dalben der Box legen (Holepart ins Cockpit). Dann auskuppeln: Das Boot hängt an den
 * Dalben wie vor Anker, der Wind dreht das Heck von selbst in den Wind – zur Box. An den
 * Leinen rückwärts hinein wie bei „Manöverleinen über die Dalben“.
 */
function sternHangPhases(
  sim: Simulation,
  berth: Berth,
  o: Orientation,
  prm: PlanParams,
  geo: () => BoxGeo,
  intoBox: (g: BoxGeo) => number,
  lateFenders: Phase[],
): Phase[] {
  const full = sternInWithLines(sim, berth, o, { ...prm, stageArc: 0 }, geo, intoBox, lateFenders);
  const k = full.findIndex((ph) => ph.note?.startsWith('An den Leinen rückwärts hinein'));
  const lean = solo(sim) ? [full[0]] : [];
  const env = sim.env.settings;
  const B = sim.yacht.model.cfg.hull.beam;
  // Dalben der Box nach Seite in der Endlage (Bb-Achterklampe zur Bb-Dalbe der Endlage)
  const finalPiles = (): Record<'p' | 's', string> => {
    const f = mooredPose(sim.yacht, berth, o);
    const ids = new Set(berth.requirements.flatMap((r) => r.anchors));
    const ps = sim.harbor.anchors
      .filter((a) => a.kind === 'pile' && ids.has(a.id))
      .map((a) => ({ id: a.id, y: worldToBody({ x: a.pos.x - f.pos.x, y: a.pos.y - f.pos.y }, f.psi).y }))
      .sort((a, b) => a.y - b.y);
    return { p: ps[0].id, s: ps[ps.length - 1].id };
  };
  // längs der Dalbenreihe mit dem Wind
  const pass = (): [Vec2, Vec2] => {
    const g = geo();
    const lane = { x: g.d.y, y: -g.d.x };
    const downwind = -dot(compassDir(env.windFromDeg), lane) >= 0 ? lane : { x: -lane.x, y: -lane.y };
    const off = add(g.mouth, g.d, -(B / 2 + (prm.hangGap ?? 1.2)));
    return [add(off, downwind, -4), add(off, downwind, prm.hangPast ?? 10)];
  };
  const thrown = new Set<string>();
  return [
    ...lean,
    {
      note: 'Mit dem Wind dicht an den Dalben vorbei – im Vorbeifahren Manöverleinen von den Achterklampen um die Dalben, Holepart ins Cockpit',
      timeout: 180,
      tick: (p) => {
        const [a0, b] = pass();
        // die ganze Gasse entlang auf die Linie dicht vor den Dalben, ab hangRun vor der Box langsam
        const dir = { x: b.x - a0.x, y: b.y - a0.y };
        const len = Math.hypot(dir.x, dir.y) || 1;
        const a = add(a0, dir, -80 / len);
        const toBox = dot({ x: a0.x - p.pos.x, y: a0.y - p.pos.y }, { x: dir.x / len, y: dir.y / len });
        const v = toBox > (prm.hangRun ?? 16) + 8 ? Math.max(prm.hangSpeed ?? 0.5, Math.min(1.2, prm.cruise)) : (prm.hangSpeed ?? 0.5);
        const done = p.followLine(a, b, v, 0.5) >= 0;
        const pl = finalPiles();
        if (!p.sim.crew.busy)
          for (const side of ['p', 's'] as const) {
            if (thrown.has(side)) continue;
            const an = p.sim.harbor.anchors.find((x) => x.id === pl[side])!;
            if (!p.sim.lines.canReach(p.y, `stern-${side}`, an).ok) continue;
            thrown.add(side);
            p.act({ k: 'slip', fixed: `stern-${side}`, anchor: pl[side], work: `stern-${side}` });
            break;
          }
        // sofort belegen: die Leinen stoppen das Boot an den Dalben (eigene Fahrt: 2,5 s nach dem Wurf belegt)
        for (const l of p.sim.lines.lines)
          if (l.slip && l.mode !== 'cleated' && !p.mem['c' + l.id]) {
            p.mem['c' + l.id] = 1;
            p.act({ k: 'line', id: l.id, act: 'cleated' });
          }
        const slips = p.sim.lines.lines.filter((l) => l.slip).length;
        return (slips >= 2 && !p.sim.crew.busy) || done;
      },
    },
    {
      note: 'Auskuppeln und an den Dalben hängen – der Wind dreht das Heck in den Wind, zur Box',
      timeout: 90,
      tick: (p) => {
        // noch Fahrt voraus: rückwärts aufstoppen, dann auskuppeln
        p.set(p.u > 0.25 ? p.speedLever(0) : 0, 0);
        for (const l of p.sim.lines.lines) if (l.slip && l.mode !== 'cleated' && !p.mem['c' + l.id]) {
          p.mem['c' + l.id] = 1;
          p.act({ k: 'line', id: l.id, act: 'cleated' });
        }
        const herr = Math.abs(wrapAngle(intoBox(geo()) - p.psi));
        return (p.phaseTime > 8 && herr < (prm.hangAlign ?? 0.45) && Math.abs(p.r) < 0.05) || p.phaseTime > 80;
      },
    },
    {
      note: 'Rückwärts an die Dalben, die Manöverleinen auf den Winschen dabei dichtholen',
      timeout: 150,
      tick: (p) => {
        const g = geo();
        const gap = -dot({ x: p.pos.x - g.mouth.x, y: p.pos.y - g.mouth.y }, g.d) - p.loa / 2;
        const slips = p.sim.lines.lines.filter((l) => l.slip);
        if (!p.mem.heave) {
          p.mem.heave = 1;
          for (const l of slips) p.act({ k: 'line', id: l.id, act: 'heave' });
        }
        p.followLine(add(g.final.pos, g.d, -30), g.final.pos, -(prm.hangBack ?? 0.4), 0.4);
        const xte = dot({ x: p.pos.x - g.mouth.x, y: p.pos.y - g.mouth.y }, { x: g.d.y, y: -g.d.x });
        if (gap < (prm.hangNear ?? 3) && Math.abs(xte) < (prm.hangXte ?? 2.5)) {
          for (const l of slips) p.act({ k: 'line', id: l.id, act: 'cleated' });
          return true;
        }
        return false;
      },
    },
    ...full.slice(k),
  ];
}

/**
 * Vorwärts in die Box hineingleiten (aus der Analyse einer eigenen Fahrt):
 * nach dem Bogen nicht aufstoppen, sondern mit gut 0,5 m/s und Vorhalt zur
 * Mitte weiter, etwa 1,5 m vor den Dalben auskuppeln und ausgleiten lassen
 * (bei zu wenig Fahrt kurz Standgas). Die Heckleinen über die Dalben, sobald
 * das Heck daran vorbei ist, die Bugleinen, sobald der Steg in Wurfweite ist.
 * Kurz vor der Endlage die Heckleinen belegen – sie bremsen das Boot, ganz
 * ohne Rückwärtsgang und Radeffekt.
 */
function glideIn(_sim: Simulation, berth: Berth, o: Orientation, geo: () => BoxGeo, retry: boolean, prm: PlanParams = DEFAULT_PARAMS): Phase {
  const speed = prm.glideSpeed ?? GLIDE.speed;
  const kick = prm.glideKick ?? GLIDE.kick;
  const thrown = new Set<string>();
  return {
    note: 'Ohne Aufstoppen weiter: mit Vorhalt zur Mitte, kurz vor den Dalben auskuppeln und hineingleiten',
    timeout: 120,
    tick: (p) => {
      const g = geo();
      const lat = { x: g.d.y, y: -g.d.x };
      const rel = { x: p.pos.x - g.mouth.x, y: p.pos.y - g.mouth.y };
      const along = dot(rel, g.d);
      const xte = dot(rel, lat);
      const gap = -along - p.loa / 2; // Bug bis zur Dalbenreihe
      const rest = dot({ x: g.final.pos.x - p.pos.x, y: g.final.pos.y - p.pos.y }, g.d);
      const m = p.mem;
      // breiteste Stelle (Mitte) erreicht die Dalben noch zu weit seitlich: neu anlaufen
      if (retry && along > -1.5 && along < 0 && Math.abs(xte) > GLIDE.maxXte) return 'retry';
      // am Dalben hängen geblieben (Bug an der Dalbenreihe, weit seitlich, keine Fahrt): neu anlaufen
      if (retry && gap < 0.6 && Math.abs(xte) > 0.8 && Math.abs(p.u) < 0.05) {
        m.stuck = (m.stuck ?? 0) + 1 / 10;
        if (m.stuck > 4) return 'retry';
      } else m.stuck = 0;
      // Kurs mit Vorhalt zur Boxmitte; Standgas zum Steuern, ab kurz vor den Dalben ausgleiten
      // Seitenwind: auf einer nach Luv versetzten Linie anlaufen, der Wind versetzt das Boot beim Einfahren zur Mitte
      // (eigene Fahrt box-seitenwind: 1,4 m in Luv der Boxmitte an den Dalben); in der Box zurück zur Mitte
      let aim = g.final.pos;
      if (prm.glideUpwind) {
        const ww = Math.sign(dot(compassDir(_sim.env.settings.windFromDeg), lat)) || 1;
        aim = add(aim, lat, ww * prm.glideUpwind * clamp((gap + 1) / 3, 0, 1));
      }
      const a = add(aim, g.d, -30);
      const v = gap > GLIDE.neutralGap ? speed : 0;
      p.crabScale = clamp((gap - 1) / 2, 0, 1);
      // Vorhalt gegen den Wind begrenzen (eigene Fahrt box-seitenwind: Bug etwa 20° in den Wind, nicht quer)
      if (prm.crabCap) p.crabMax = (prm.crabCap * Math.PI) / 180;
      if (prm.windEnter) {
        // Seitenwind (eigene Fahrt box-seitenwind): nicht auf die Achse einlenken, sondern den Bug fest etwas in den
        // Wind halten und gerade hinein; nur kleine Korrektur, wenn das Boot zu weit in Luv oder Lee ist
        const ww = Math.sign(dot(compassDir(_sim.env.settings.windFromDeg), lat)) || 1;
        const up = dot({ x: p.pos.x - aim.x, y: p.pos.y - aim.y }, lat) * ww; // > 0: in Luv der Ziellinie
        const tilt = (prm.windEnter * Math.PI) / 180 * clamp((gap + 2) / 3, 0, 1);
        const h = hdg(g.d) + ww * clamp(tilt - 0.12 * up, -0.25, 0.6);
        const helm = p.helmFor(h);
        // fällt der Bug nach Lee ab: kräftig Gas mit Hartruder – der Schraubenstrahl aufs Ruder holt ihn zurück,
        // die Fahrt wächst dabei nur langsam (eigene Fahrt: 12 s Vollgas, an den Dalben 0,34 m/s)
        const fall = wrapAngle(h - p.psi) * ww; // > 0: Bug ist nach Lee abgefallen
        if (gap < -p.loa / 2) m.inBox = 1;
        const lever = !m.inBox && fall > 0.06 && p.u < 0.5 ? (prm.enterKick ?? 0.8) : p.speedLever(Math.max(v, 0.06));
        p.set(lever, helm);
      } else p.followLine(a, aim, Math.max(v, 0.06), gap < 1 ? 0.12 : 0.3);
      // deutlich zu schnell und noch Platz bis zu den Dalben: einmal kurz rückwärts (ohne Gegenwind bremst nichts)
      if (gap > 3 && p.u > speed + 0.15) p.set(-0.3, p.y.controls.helm);
      if (gap <= GLIDE.neutralGap && !(prm.windEnter && !m.inBox)) {
        // ausgleiten; nur bei zu wenig Fahrt Standgas
        const helm = p.y.controls.helm;
        const keep = p.u < GLIDE.minSpeed && rest > 1;
        // kaum noch Fahrt, obwohl noch Weg ist (Fender reibt an der Dalbe): etwas mehr Gas
        const push = p.u < 0.12 && rest > 1.5;
        // Notbremse: zu schnell kurz vor der Endlage – kurz rückwärts einkuppeln
        const brake = rest < (p.u * p.u) / 0.3 + 0.2 && p.u > 0.25;
        // Seitenwind: reibt das Boot am Lee-Nachbarn, braucht es mehr Schub (eigene Fahrt: Vollgas beim Einfahren)
        p.set(brake ? -0.3 : push ? (prm.windEnter ? 0.6 : 0.35) : keep ? IDLE_LEVER_P : 0, helm);
      }
      // Ruder hart und der Bug fällt trotzdem ab (Seitenwind): kräftiger Gasstoß voraus – der Schraubenstrahl
      // aufs Ruder dreht den Bug zurück, bevor viel Fahrt entsteht (so aus der eigenen Fahrt box-seitenwind)
      if (kick && Math.abs(p.y.controls.helm) > 0.9 && rest > 2 && !m.kickBlock) {
        const err = wrapAngle(hdg(g.d) - p.psi);
        if (Math.abs(err) > 0.12 && Math.sign(err) === Math.sign(p.y.controls.helm) && p.r * Math.sign(err) < 0.02) {
          p.set(kick, p.y.controls.helm);
          if (p.u > speed + 0.25) m.kickBlock = 1;
        }
      }
      // Leinen im Vorbeifahren
      const plan = mooringPlan(p.y, p.sim.harbor, berth, o);
      for (const [cleat, anchorId] of plan) {
        if (thrown.has(cleat)) continue;
        const an = p.sim.harbor.anchors.find((x) => x.id === anchorId)!;
        const isPile = an.kind === 'pile';
        // einhand: im Gleiten nur die Heckleinen über die Dalben, die Bugleinen danach in Ruhe
        if (solo(p.sim) && !isPile) continue;
        // Heckleinen erst, wenn das Heck an den Dalben vorbei ist (pileThrowAt < 0: schon davor über die Dalbe werfen)
        if (isPile && along - p.loa / 2 < (prm.pileThrowAt ?? 0.5)) continue;
        if (!p.sim.lines.canReach(p.y, cleat, an).ok) continue;
        thrown.add(cleat);
        p.act({ k: 'throw', cleat, anchor: anchorId });
      }
      // Heckleinen kurz vor der Endlage belegen: sie bremsen das Boot
      const pileLines = p.sim.lines.lines.filter((l) => l.anchor.kind === 'pile' && !l.slip);
      const one = solo(p.sim);
      if (!m.braked && rest < (prm.brakeRest ?? GLIDE.brakeRest) && pileLines.length >= (one ? 1 : 2)) {
        m.braked = 1;
        for (const l of pileLines) p.act({ k: 'line', id: l.id, act: 'cleated' });
      }
      const need = one ? plan.filter(([, id]) => p.sim.harbor.anchors.find((x) => x.id === id)?.kind === 'pile').length : plan.length;
      return thrown.size >= need && p.sim.lines.lines.length >= need && Math.abs(p.u) < 0.06 && rest < 1.6;
    },
  };
}

/**
 * Längsseits in die Mittelleine eindampfen (aus der Analyse einer eigenen Fahrt
 * bei ablandigem Wind): parallel heranfahren, die Vorspring von der
 * Mittelklampe zum Poller achteraus legen und belegen, dann mit wenig Gas
 * voraus in sie eindampfen – sie zieht das Boot parallel an den Steg und hält
 * es dort gegen den Wind. In Ruhe die übrigen Leinen ausbringen und
 * dichtholen, zuletzt auskuppeln.
 */
function alongsideMidSpring(sim: Simulation, berth: Berth, o: Orientation, prm: PlanParams, fin: () => { pos: Vec2; psi: number }, s1: () => Vec2): Phase[] {
  const side = pierSide(o);
  const springOf = () => mooringPlan(sim.yacht, sim.harbor, berth, o).find(([c]) => c === `mid-${side}`);
  const toPier = side === 'p' ? -1 : 1; // Ruder zum Steg
  const eindampf = (p: Pilot) => p.set(MIDSPRING.thr, -toPier * MIDSPRING.helm);
  // steil gegen den ablandigen Wind anlaufen (eigene Fahrt laengsseits-ablandig): erst kurz vor dem Steg parallel drehen
  const steep: Phase[] = prm.steep
    ? (() => {
        const ang = (prm.steep * Math.PI) / 180;
        const geo2 = () => {
          const f = fin();
          const fw = { x: Math.sin(f.psi), y: Math.cos(f.psi) };
          const d = berth.pierDir;
          // Ende des Anlaufs: etwas vor und neben der Endlage
          const B = add(add(f.pos, d, -(prm.steepGap ?? 2.2)), fw, -(prm.steepShort ?? 1.5));
          const dir = { x: fw.x * Math.cos(ang) + d.x * Math.sin(ang), y: fw.y * Math.cos(ang) + d.y * Math.sin(ang) };
          return { A: add(B, dir, -(prm.steepLen ?? 24)), B, f, d };
        };
        return [
          travelPhase(() => geo2().A, prm.cruise, 'Weit vor der Lücke ansetzen – steil gegen den ablandigen Wind auf den Steg zu', prm.steepSpeed ?? 1.1),
          {
            note: 'Steil auf den Steg zu, mit Fahrt – der Wind versetzt ein langsames, paralleles Boot vom Steg weg',
            timeout: 90,
            tick: (p) => {
              const { A, B, d } = geo2();
              const left = p.followLine(A, B, prm.steepSpeed ?? 1.1);
              // rechtzeitig vor dem Steg eindrehen (Wendekreis bei der Fahrt): Abstand quer zum Steg bis zur Linie durch B
              const toPier = dot({ x: B.x - p.pos.x, y: B.y - p.pos.y }, d);
              return toPier < Math.abs(p.u) * (prm.steepLead ?? 3) || left > 2;
            },
          },
          {
            note: 'Parallel zum Steg aufschießen: Ruder herum, Fahrt mit kurzem Rückwärtsschub wegnehmen',
            timeout: 40,
            tick: (p) => {
              const err = wrapAngle(fin().psi - p.psi);
              const lever = p.u > 0.35 ? -0.5 : p.u > 0.12 ? -0.3 : p.u < -0.1 ? 0.3 : Math.abs(err) > 0.2 ? 0.3 : 0;
              p.set(lever, clamp(2.2 * err - 2.5 * p.r, -1, 1));
              return Math.abs(err) < 0.15 && Math.abs(p.u) < 0.2;
            },
          },
        ];
      })()
    : [];
  return [
    ...(prm.steep ? steep : approachAlongside(s1, () => fin().psi, prm)),
    {
      note: 'Langsam an den Steg, Vorspring von der Mittelklampe zum Poller achteraus',
      timeout: 120,
      tick: (p) => {
        const f = fin();
        const fw = { x: Math.sin(f.psi), y: Math.cos(f.psi) };
        const b = add(f.pos, berth.pierDir, -MIDSPRING.gap);
        const left = p.followLine(add(b, fw, -30), b, prm.approach);
        const sp = springOf();
        if (!sp) return 'fail';
        const an = p.sim.harbor.anchors.find((x) => x.id === sp[1])!;
        if (!p.mem.thrown && p.sim.lines.canReach(p.y, sp[0], an).ok && left > -3) {
          p.mem.thrown = 1;
          p.act({ k: 'throw', cleat: sp[0], anchor: sp[1] });
        }
        if (p.mem.thrown && p.sim.lines.lines.some((l) => l.cleatId === sp[0])) {
          if (solo(p.sim)) p.set(0, 0);
          return !p.sim.crew.busy;
        }
        return left > 1.5 ? 'fail' : false;
      },
    },
    {
      note: 'Vorspring belegen und mit wenig Gas voraus eindampfen – die Leine zieht das Boot parallel an den Steg',
      timeout: 120,
      tick: (p) => {
        const sp = p.sim.lines.lines.find((l) => l.cleatId === `mid-${side}`);
        if (!sp) return 'fail';
        if (!p.mem.cleated) {
          p.mem.cleated = 1;
          p.act({ k: 'line', id: sp.id, act: 'cleated' });
        }
        eindampf(p);
        // die übrigen Leinen, sobald in Reichweite (Einhand: nacheinander, die Maschine bleibt eingekuppelt)
        const plan = mooringPlan(p.y, p.sim.harbor, berth, o);
        const have = p.sim.lines.lines.map((l) => `${l.cleatId}|${l.anchor.id}`);
        const todo = plan.filter(([c, a]) => !have.includes(`${c}|${a}`) && !(c === `mid-${side}`));
        if (!p.sim.crew.busy && todo.length && p.phaseTime - (p.mem.last ?? -9) > 1.5) {
          p.mem.last = p.phaseTime;
          for (const [cleat, anchor] of solo(p.sim) ? todo.slice(0, 1) : todo) p.act({ k: 'throw', cleat, anchor });
        }
        return !todo.length && !p.sim.crew.busy && p.phaseTime > 6;
      },
    },
    {
      note: 'Leinen dichtholen, solange die Maschine in die Spring dampft – dann auskuppeln',
      timeout: 90,
      tick: (p) => {
        eindampf(p);
        const ls = p.sim.lines.lines.filter((l) => !l.slip && l.cleatId !== `mid-${side}`);
        if (p.sim.crew.busy) return false;
        const idx = p.mem.idx ?? 0;
        if (idx < ls.length && p.phaseTime - (p.mem.since ?? -9) > (solo(p.sim) ? 5 : 0.5)) {
          p.act({ k: 'line', id: ls[idx].id, act: 'heave' });
          p.mem.idx = idx + 1;
          p.mem.since = p.phaseTime;
          return false;
        }
        if (idx >= ls.length && p.phaseTime - (p.mem.since ?? 0) > 6) {
          for (const l of p.sim.lines.lines) if (l.mode !== 'cleated') p.act({ k: 'line', id: l.id, act: 'cleated' });
          if (solo(p.sim)) p.act({ k: 'helm' });
          return true;
        }
        return false;
      },
    },
    linesPhases(berth, o)[2],
  ];
}

/**
 * Ablegen längsseits über die Achterspring (Recherche, z. B. YACHT „Ablegen
 * längsseits ganz kontrolliert“): alle Leinen bis auf die Achterspring los,
 * Ballfender ans Heck auf der Stegseite, rückwärts in die Spring eindampfen –
 * das Heck legt sich an den Steg, der Bug schwenkt ab. Dann Spring los und
 * voraus vom Steg weg.
 */
function departAftSpring(
  prm: PlanParams,
  berth: Berth,
  o: Orientation,
  releaseAll: (keep?: (id: number) => boolean) => Phase,
  toZone: (note: string) => Phase[],
): Phase[] {
  let springId = -1;
  const pierToPort = pierSide(o) === 'p';
  const off = (p: Pilot) => Math.abs(wrapAngle(p.psi - mooredPose(p.y, berth, o).psi));
  return [
    {
      note: 'Alle Leinen bis auf die Achterspring los',
      timeout: 120,
      start: (p) => {
        const spring = p.sim.lines.lines.find((l) => classifyLine('alongside', p.y, l) === 'aftSpring');
        springId = spring?.id ?? -1;
      },
      tick: (p) => (springId < 0 ? 'fail' : releaseAll((id) => id === springId).tick(p)),
    },
    {
      note: 'Ballfender ans Heck auf der Stegseite – dort legt sich das Heck beim Eindampfen an',
      timeout: 40,
      tick: (p) => {
        p.set(0, 0);
        if (!p.mem.sent) {
          p.mem.sent = 1;
          const hull = p.y.model.cfg.hull;
          p.act({ k: 'ball', x: -hull.loa / 2 + 1.0, y: (pierToPort ? -1 : 1) * hull.beam * 0.4 });
        }
        return !p.sim.crew.busy && p.sim.crew.atHelm && !!p.sim.fenders.ball && p.sim.time >= (p.sim.fenders.ball.readyAt ?? 0);
      },
    },
    {
      note: 'Rückwärts in die Achterspring eindampfen – der Bug schwenkt vom Steg ab',
      timeout: 40,
      tick: (p) => {
        p.set(-(prm.springThr ?? 0.35), 0);
        return off(p) > 0.5 || (p.phaseTime > 25 && off(p) > 0.3);
      },
    },
    {
      note: 'Achterspring los und voraus vom Steg weg',
      timeout: 40,
      tick: (p) => {
        if (!p.mem.sent) {
          p.mem.sent = 1;
          p.act({ k: 'line', id: springId, act: 'release' });
        }
        if (p.sim.crew.busy) {
          p.set(-0.2, 0);
          return false;
        }
        if (!p.sim.crew.atHelm) {
          p.act({ k: 'helm' });
          return false;
        }
        const h = mooredPose(p.y, berth, o).psi + (pierToPort ? 1 : -1) * 0.5;
        p.set(0.45, p.helmFor(h));
        if (!p.mem.t0) p.mem.t0 = p.phaseTime;
        const f = mooredPose(p.y, berth, o).pos;
        const away = -dot({ x: p.pos.x - f.x, y: p.pos.y - f.y }, berth.pierDir);
        return (p.phaseTime - p.mem.t0 > 4 && away > p.y.model.cfg.hull.beam + 3) || p.phaseTime - p.mem.t0 > 20;
      },
    },
    stopPhase('Aufstoppen'),
    ...toZone('Zur Ausfahrt'),
  ];
}

/** Abstimmung: Eindampfen in die Mittelleine (Hebel, Ruder vom Steg weg, Zielabstand zum Steg beim Heranfahren) */
export const MIDSPRING = { thr: 0.25, helm: 0.15, gap: 1.6 };

/**
 * Vorwärts in die Box mit Achterleinen über die Mittschiffsklampen auf die
 * Winschen (YACHT-Lesertipp „Achterleinen als Spring“, „6 Schritte in die
 * Box“): sobald die Dalben in Wurfweite der Mittelklampen sind, je eine Leine
 * darüber, über die Klampe nach achtern ins Cockpit. Vom Ruder aus dosiert
 * fieren – die Seite, zu der das Boot soll, mehr halten –, kurz vor dem Steg
 * beide dicht: Sie stoppen das Boot. Die Leinen bleiben als Dalbenleinen.
 */
function bowInWithLines(sim: Simulation, berth: Berth, o: Orientation, geo: () => BoxGeo, intoBox: (g: BoxGeo) => number): Phase {
  return {
    note: 'Langsam in die Box: Leinen von den Mittelklampen über die Dalben, nach achtern auf die Winschen',
    timeout: 180,
    tick: (p) => {
      const g = geo();
      const lat = { x: g.d.y, y: -g.d.x };
      const rel = { x: p.pos.x - g.mouth.x, y: p.pos.y - g.mouth.y };
      const xte = dot(rel, lat);
      const herr = wrapAngle(intoBox(g) - p.psi);
      const gap = -dot(rel, g.d) - p.loa / 2;
      const rest = dot({ x: g.final.pos.x - p.pos.x, y: g.final.pos.y - p.pos.y }, g.d);
      const L = p.sim.lines;
      const m = p.mem;
      const piles = pilesOf(sim, berth);
      const anchor = (id: string) => p.sim.harbor.anchors.find((a) => a.id === id)!;
      // Leinen über die Dalben, sobald beide Mittelklampen sie erreichen
      if (!m.thrown && gap < 3 && (['p', 's'] as const).every((s) => L.canReach(p.y, `mid-${s}`, anchor(piles[s])).ok)) {
        m.thrown = 1;
        for (const s of ['p', 's'] as const) p.act({ k: 'throw', cleat: `mid-${s}`, anchor: piles[s] });
      }
      const mids = L.lines.filter((l) => l.cleatId.startsWith('mid-') && l.anchor.kind === 'pile');
      if (m.thrown && !m.aft && mids.length >= 2 && !p.sim.crew.busy) {
        m.aft = 1;
        for (const l of mids) if (!l.cockpit) p.act({ k: 'aft', id: l.id, on: true });
      }
      // Bugleinen an den Steg, sobald in Reichweite
      if (!m.bow) {
        const plan = mooringPlan(p.y, p.sim.harbor, berth, o).filter(([, a]) => anchor(a).kind !== 'pile');
        if (plan.length && plan.every(([c, a]) => L.canReach(p.y, c, anchor(a)).ok) && !p.sim.crew.busy) {
          m.bow = 1;
          for (const [cleat, a] of solo(p.sim) ? plan : plan) p.act({ k: 'throw', cleat, anchor: a });
        }
      }
      const pair = L.cockpitPair(p.y);
      // Fahrt: langsam voraus auf der Achse
      p.followLine(add(g.final.pos, g.d, -30), g.final.pos, gap > 0 ? 0.35 : 0.3, gap < 1 ? 0.12 : 0.3);
      if (pair) {
        // mit den Leinen lenken und bremsen
        const stop = rest < 0.5 + (p.u * p.u) / 0.4;
        L.ease = stop ? 0 : BOWLINES.ease;
        L.steer = stop ? 0 : Math.round(clamp(BOWLINES.kx * xte + BOWLINES.kh * herr, -0.5, 0.5) * 100) / 100;
        if (stop) p.set(0, p.y.controls.helm);
      }
      return !!pair && !!m.bow && rest < 1.2 && Math.abs(p.u) < 0.05 && L.lines.length >= 4 && !p.sim.crew.busy;
    },
  };
}

/** Abstimmung: vorwärts mit Achterleinen ins Cockpit */
export const BOWLINES = { ease: 0.8, kx: 0.4, kh: 0.8 };

/**
 * Box vorwärts bei Seitenwind: in Luv vor der Box aufstoppen, Bug zur Box und
 * etwas in den Wind, dann sich seitlich vom Wind vor die Box versetzen lassen
 * – Ruder und (falls vorhanden) Bugstrahl halten den Bug, kurze Schübe halten
 * den Abstand zu den Dalben. Ist das Boot vor der Box, hineingleiten.
 * (Eigene Fahrt box-seitenwind.)
 */
function driftPhases(sim: Simulation, berth: Berth, o: Orientation, prm: PlanParams, geo: () => BoxGeo, intoBox: (g: BoxGeo) => number): Phase[] {
  const env = sim.env.settings;
  const windward = () => {
    const g = geo();
    const lat = { x: g.d.y, y: -g.d.x };
    return Math.sign(dot(compassDir(env.windFromDeg), lat)) || 1;
  };
  const upwind = () => {
    const g = geo();
    const lat = { x: g.d.y, y: -g.d.x };
    return add(add(g.mouth, g.d, -(sim.yacht.model.cfg.hull.loa / 2 + 3)), lat, windward() * (prm.driftDist ?? 6));
  };
  // Bug etwas nach Lee gedreht (eigene Fahrt box-seitenwind: 15–30°): so treibt das Boot ruhig quer, beim Einfahren
  // dreht ein Gasstoß mit Hartruder den Bug durch die Achse nach Luv (negatives driftTilt: Bug in den Wind)
  const heading = () => intoBox(geo()) - windward() * ((prm.driftTilt ?? 15) * Math.PI) / 180;
  return [
    travelPhase(upwind, prm.cruise, 'In Luv vor der Box ansteuern'),
    stopPhase('Aufstoppen'),
    turnPhase(heading, 'Bug zur Box und etwas in den Wind', true),
    {
      note: 'Seitlich vom Wind vor die Box versetzen lassen – Ruder und Schübe halten den Bug und den Abstand',
      timeout: 120,
      tick: (p) => {
        const g = geo();
        const lat = { x: g.d.y, y: -g.d.x };
        const rel = { x: p.pos.x - g.mouth.x, y: p.pos.y - g.mouth.y };
        const xte = dot(rel, lat) * windward(); // > 0: noch in Luv der Achse
        const st = p.y.state;
        const drift = dot(bodyToWorld({ x: st.u, y: st.v }, st.psi), lat) * windward(); // < 0: treibt zur Achse
        // Abstand zu den Dalben halten: Bug etwa 2,5 m davor
        const gap = -dot(rel, g.d) - p.loa / 2;
        const v = gap > 3 ? 0.15 : gap < 1.8 ? -0.1 : 0;
        p.set(p.speedLever(v), p.helmFor(heading()));
        // vor der Box (mit dem, was der Wind noch versetzt) – nicht zu früh: erst richtig versetzen lassen
        // (mit glideUpwind schon so viele Meter in Luv der Mitte hinein – das Boot treibt beim Einfahren weiter)
        return p.phaseTime > 3 && xte + drift * (prm.driftLead ?? 5) < 0.4 + (prm.glideUpwind ?? 0);
      },
    },
    ...(solo(sim) ? enterBox(geo, prm, false, intoBox, true) : [glideIn(sim, berth, o, geo, false, prm)]),
  ];
}

/** Nur die Leinen zum Steg dichtholen – die belegten Dalbenleinen halten gegen. */
function heaveBowPhase(): Phase {
  return {
        note: 'Heckleinen bleiben belegt, Bugleinen zum Steg dichtholen',
        timeout: 40,
        tick: (p) => {
          p.set(0, 0);
          const bow = p.sim.lines.lines.filter((l) => l.anchor.kind !== 'pile' && !l.slip);
          if (!p.mem.started) {
            p.mem.started = 1;
            for (const l of bow) p.act({ k: 'line', id: l.id, act: 'heave' });
          }
          if (p.phaseTime < 2) return false;
          if (bow.every((l) => isTaut(l) || l.tension > 300) || p.phaseTime > 12) {
            for (const l of p.sim.lines.lines) if (l.mode !== 'cleated') p.act({ k: 'line', id: l.id, act: 'cleated' });
            return true;
          }
          return false;
        },
      };
}

/** Abstimmung des Hineingleitens */
/** Abstand des Bogens zu Hindernissen über die halbe Breite hinaus [m] (das Heck schwenkt aus) */
export let ARC_CLEAR = 3;
export function setArcClear(v: number) {
  ARC_CLEAR = v;
}
export const GLIDE = { speed: 0.4, neutralGap: 1.5, minSpeed: 0.2, brakeRest: 0.9, maxXte: 0.35, kick: 0 };
const IDLE_LEVER_P = 0.11;
/** Wenden in der Gasse mit Fahrt (Box gegen den Strom) */
export const UTURN_LEVER = 0.7;
export const UTURN_PAST = 4;

/** Abstimmung der Leinensteuerung (Rückwärts mit Manöverleinen) */
export const LINE_STEER = { kx: -0.4, kh: 0.8, ease: 1, thrust: 0.45, kick: 0.12 };

/** Längsseits in den Anlauf: hinfahren, aufstoppen, parallel drehen – oder ohne Halt mit Anlauffahrt weiter. */
function approachAlongside(s1: () => Vec2, psi: () => number, prm: PlanParams): Phase[] {
  if (prm.rolling) return [travelPhase(s1, prm.cruise, 'Parallel zum Steg ansteuern, ohne Aufstoppen in den Anlauf – ein stehendes Boot versetzt der Wind', prm.approach)];
  return [travelPhase(s1, prm.cruise, 'Parallel zum Steg ansteuern, etwas Abstand halten'), stopPhase(), turnPhase(psi, 'Parallel zum Steg ausrichten', true)];
}

function moorAlongside(sim: Simulation, berth: Berth, o: Orientation, prm: PlanParams): Phase[] {
  const fin = () => mooredPose(sim.yacht, berth, o);
  const d = berth.pierDir;
  const L = sim.yacht.model.cfg.hull.loa;
  const s1 = () => {
    const f = fin();
    const fw = { x: Math.sin(f.psi), y: Math.cos(f.psi) };
    return add(add(f.pos, d, -(4 + prm.offset)), fw, -1.4 * L);
  };
  const s2 = () => add(fin().pos, d, -2.0);
  if (prm.midSpring) return alongsideMidSpring(sim, berth, o, prm, fin, s1);
  return [
    ...(prm.rolling ? approachAlongside(s1, () => fin().psi, prm) : [
      travelPhase(s1, prm.cruise, 'Parallel zum Steg ansteuern, etwas Abstand halten'),
      stopPhase(),
      turnPhase(() => fin().psi, 'Parallel zum Steg ausrichten'),
    ]),
    {
      note: 'Flach an die Lücke heranfahren und neben dem Liegeplatz aufstoppen',
      timeout: 90,
      tick: (p) => {
        const a = s1();
        const b = s2();
        const left = p.followLine(a, b, prm.approach);
        return left > -((p.u * p.u) / (2 * 0.25) + 0.3);
      },
    },
    stopPhase('Aufstoppen'),
    ...linesPhases(berth, o),
  ];
}

// ---------------------------------------------------------------------------
// Ablegen
// ---------------------------------------------------------------------------
export function departPlan(sim: Simulation, prm: PlanParams): Phase[] {
  const task = sim.task!;
  if (task.goal.kind !== 'depart') return [];
  const zoneC = centroid(task.goal.zone);
  const berth = sim.targetBerth!;
  const o: Orientation = task.startMoored ?? (berth.kind === 'box' ? 'bowToPier' : 'portSide');
  const releaseAll = (keep?: (id: number) => boolean): Phase => ({
    note: 'Leinen los',
    timeout: 120,
    tick: (p) => {
      p.set(0, 0);
      if (p.sim.crew.busy) return false;
      const ls = p.sim.lines.lines.filter((l) => !keep?.(l.id));
      if (!ls.length) return p.sim.crew.atHelm || (p.act({ k: 'helm' }), false);
      for (const l of solo(sim) ? ls.slice(0, 1) : ls) p.act({ k: 'line', id: l.id, act: 'release' });
      return false;
    },
  });
  const toZone = (note: string): Phase[] => [
    turnPhase(() => {
      const g = gridFor(sim.harbor);
      const path = g.path(sim.yacht.state.pos, zoneC, sim.yacht.model.cfg.hull.beam / 2 + 1.2);
      const next = path && path.length > 1 ? path[1] : zoneC;
      // gegen viel Wind geht es Heck voran weiter: dann das Heck zur Ausfahrt drehen
      const back = path ? sternFirst(sim, path) : false;
      return hdg({ x: next.x - sim.yacht.state.pos.x, y: next.y - sim.yacht.state.pos.y }) + (back ? Math.PI : 0);
    }, 'Auf der Stelle Richtung Ausfahrt drehen', true),
    travelPhase(() => zoneC, prm.cruise, note),
  ];
  if (berth.kind === 'box') {
    const out = o === 'bowToPier' ? -1 : 1; // Fahrtrichtung aus der Box
    const astern0 = () => {
      const g = boxGeo(sim, berth, o, prm);
      const path = gridFor(sim.harbor).path(g.stage, zoneC, sim.yacht.model.cfg.hull.beam / 2 + 1.2);
      return !!path && sternFirst(sim, path);
    };
    // Luvseite (Body-System, +1 = Stb): Wind von Bb strömt nach Stb → Luv ist Bb
    const luvLines = (p: Pilot) => {
      const wb = worldToBody(p.sim.env.windAt(p.pos), p.psi);
      const luv = wb.y > 0 ? -1 : 1;
      return p.sim.lines.lines.filter((l) => {
        const c = p.y.model.cleats.find((k) => k.id === l.cleatId);
        return c && Math.sign(c.pos.y) === luv;
      });
    };
    let held: number[] = [];
    let rollPath: Vec2[] = [];
    const release: Phase[] = prm.departLuv
      ? [
          {
            note: 'Lee-Leinen los, Luv-Leinen bleiben – sie halten das Boot gegen den Seitenwind',
            timeout: 120,
            start: (p) => {
              // einhand: nur die Luv-Dalbenleine (achtern, vom Steuerstand erreichbar); die Bugleine kann keiner fieren
              held = luvLines(p)
                .filter((l) => !solo(sim) || l.anchor.kind === 'pile')
                .map((l) => l.id);
            },
            tick: (p) => releaseAll((id) => held.includes(id)).tick(p),
          },
        ]
      : [releaseAll()];
    return [
      ...release,
      {
        note: out < 0 ? 'Rückwärts gerade aus der Box' : 'Voraus aus der Box',
        timeout: 90,
        tick: (p) => {
          const g = boxGeo(sim, berth, o, prm);
          const a = add(g.final.pos, g.d, 2);
          // solange das Boot noch zwischen den Dalben steckt: langsam (wenig Radeffekt), danach zügig
          const inside = dot({ x: p.pos.x - g.mouth.x, y: p.pos.y - g.mouth.y }, g.d) > -p.loa / 2 - 1;
          const v = (inside ? (prm.departSpeed ?? DEPART_SLOW) : prm.approach + 0.15) * out;
          if (held.length) {
            // Luv-Leinen: unter Zug fieren (Hand: rutscht über der Haltekraft), Dalbenleine vor dem Passieren los
            const along = (l: { anchor: { pos: Vec2 } }) => dot({ x: l.anchor.pos.x - p.pos.x, y: l.anchor.pos.y - p.pos.y }, g.d);
            for (const l of p.sim.lines.lines.filter((x) => held.includes(x.id))) {
              const pile = l.anchor.kind === 'pile';
              // Festpunkt in Fahrtrichtung (out) noch vor dem Boot? Dann gleich überholt es ihn → los
              const ahead = along(l) * out;
              const done = pile ? ahead < p.loa / 2 - 1.5 : !inside;
              if (done && !p.sim.crew.busy) p.act({ k: 'line', id: l.id, act: 'release' });
              else if (!done) {
                // Bugleine: dosiert fieren, fällt der Bug ab, kurz festhalten (das Boot dreht an der Leine zurück) –
                // aber nur, solange es Fahrt macht: sonst hielte die Leine das Boot in der Box fest
                const err = Math.abs(wrapAngle(hdg(g.d) - p.psi));
                const want = pile ? 'heave' : err > 0.05 && p.u < -0.25 ? 'hand' : 'ease';
                if (l.mode !== want) p.act({ k: 'line', id: l.id, act: want });
              }
            }
            held = held.filter((id) => p.sim.lines.lines.some((l) => l.id === id));
          }
          const left = p.followLine(a, g.stage, v, inside ? 0.1 : 0.3);
          if (out < 0 && prm.departKick !== false) {
            // Radeffekt dreht das Heck weg: mit kurzem Gasstoß voraus und Ruder (Schraubenstrahl) gegenhalten
            const err = wrapAngle(hdg(g.d) - p.psi);
            const m = p.mem;
            // bringt der Gasstoß nichts (Boot liegt an), eine Weile einfach weiter rückwärts
            const suppressed = p.phaseTime < (m.noKickUntil ?? 0);
            if (!suppressed && Math.abs(err) > (inside ? DEPART_KICK : 0.2)) {
              if (m.kickFrom === undefined || p.phaseTime - (m.kickLast ?? 0) > 0.5) {
                m.kickFrom = p.phaseTime;
                m.kickErr = Math.abs(err);
              }
              m.kickLast = p.phaseTime;
              if (p.phaseTime - m.kickFrom > 3 && Math.abs(err) > m.kickErr - 0.02) {
                m.noKickUntil = p.phaseTime + 6;
                m.kickFrom = undefined as unknown as number;
              } else p.set(KICK.thr, clamp(err * KICK.gain, -1, 1));
            }
          }
          // mit voller Kraft weiter (departRoll): ist das Heck an den Dalben, Vollgas rückwärts – erst mit Fahrt
          // greift das Ruder und dreht das Heck in den Wind (eigene Fahrt ablegen-sturm-box: in 5 s auf 1,4 m/s)
          const sternOut = dot({ x: p.pos.x - g.mouth.x, y: p.pos.y - g.mouth.y }, g.d) < p.loa / 2 - 1;
          if (prm.departRoll && out < 0 && sternOut) p.set(-1, p.helmFor(hdg(g.d), true));
          // sobald das Boot frei von den Dalben ist, gleich im Bogen weiter –
          // nicht erst zum Aufstopp-Punkt, sonst treibt es bei viel Wind weit nach Lee (eigene Fahrt ablegen-sturm-box)
          const clear = dot({ x: p.pos.x - g.mouth.x, y: p.pos.y - g.mouth.y }, g.d) * out > p.loa / 2 + (prm.rollClear ?? 2);
          return left > -1 || (!!prm.departRoll && out < 0 && clear);
        },
      },
      // rückwärts raus und gegen viel Wind weiter Heck voran: nicht aufstoppen und drehen, gleich im Bogen weiter
      ...(out < 0 && astern0()
        ? [
            prm.departRoll
              ? {
                  note: 'Mit voller Kraft rückwärts weiter, das Heck im Bogen zur Ausfahrt drehen',
                  timeout: 240,
                  start: (p: Pilot) => {
                    // Gassenmitte: vom Aufstopp-Punkt vor der Box zur Zielzone (Umweg über die Hafenplanung, falls nötig)
                    const g = boxGeo(sim, berth, o, prm);
                    rollPath = gridFor(p.sim.harbor).path(g.stage, zoneC, p.y.model.cfg.hull.beam / 2 + 1.2) ?? [g.stage, zoneC];
                  },
                  tick: (p: Pilot) => {
                    // Vollgas rückwärts, das Heck auf einen Punkt ein Stück voraus auf der Gassenmitte:
                    // mit Fahrt hält das Ruder das Heck im Wind, das Boot bleibt von den Dalben weg
                    let best = { d: Infinity, q: rollPath[0], k: 0 };
                    for (let k = 0; k + 1 < rollPath.length; k++) {
                      const a = rollPath[k];
                      const b = rollPath[k + 1];
                      const dx = b.x - a.x;
                      const dy = b.y - a.y;
                      const tt = clamp(((p.pos.x - a.x) * dx + (p.pos.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
                      const q = { x: a.x + tt * dx, y: a.y + tt * dy };
                      const d = Math.hypot(q.x - p.pos.x, q.y - p.pos.y);
                      if (d < best.d) best = { d, q, k };
                    }
                    const nx = rollPath[Math.min(best.k + 1, rollPath.length - 1)];
                    const dl = Math.hypot(nx.x - best.q.x, nx.y - best.q.y) || 1;
                    const look = prm.rollLook ?? 10;
                    let t = dl > look ? add(best.q, { x: (nx.x - best.q.x) / dl, y: (nx.y - best.q.y) / dl }, look) : nx;
                    // Vorhalt nach Luv: der Wind versetzt das Boot quer zur Gasse
                    if (prm.rollOffset) {
                      const n = { x: -(nx.y - best.q.y) / dl, y: (nx.x - best.q.x) / dl };
                      const sgn = Math.sign(dot(compassDir(sim.env.settings.windFromDeg), n)) || 1;
                      t = add(t, n, sgn * prm.rollOffset);
                    }
                    const h = hdg({ x: t.x - p.pos.x, y: t.y - p.pos.y }) + Math.PI;
                    p.set(-(prm.rollPower ?? 1), p.helmFor(h, true));
                    return Math.hypot(zoneC.x - p.pos.x, zoneC.y - p.pos.y) < 3;
                  },
                }
              : travelPhase(() => zoneC, prm.cruise, 'Ohne langes Aufstoppen das Heck zur Ausfahrt drehen und Heck voran gegen den Wind weiter', 0, false),
          ]
        : [stopPhase('Im Fahrwasser aufstoppen'), ...toZone('Durchs Fahrwasser zur Ausfahrt')]),
    ];
  }
  // längsseits: in die Vorspring eindampfen, dann rückwärts ablegen
  let springId = -1;
  const pierToPort = pierSide(o) === 'p';
  if (prm.departSpring === 'aft') return departAftSpring(prm, berth, o, releaseAll, toZone);
  return [
    {
      note: 'Alle Leinen bis auf die Vorspring los',
      timeout: 120,
      start: (p) => {
        const spring = p.sim.lines.lines.find((l) => classifyLine('alongside', p.y, l) === 'fwdSpring');
        springId = spring?.id ?? -1;
      },
      tick: (p) => releaseAll((id) => id === springId).tick(p),
    },
    {
      note: 'Ballfender an den Bug auf der Stegseite – dort drückt der Bug beim Eindampfen gegen den Steg',
      timeout: 40,
      tick: (p) => {
        p.set(0, 0);
        if (!p.mem.sent) {
          p.mem.sent = 1;
          const hull = p.y.model.cfg.hull;
          // Bugschulter auf der Stegseite (Body-System: y > 0 = Steuerbord)
          p.act({ k: 'ball', x: hull.loa / 2 - 1.2, y: (pierToPort ? -1 : 1) * hull.beam * 0.4 });
        }
        return !p.sim.crew.busy && p.sim.crew.atHelm && !!p.sim.fenders.ball && p.sim.time >= (p.sim.fenders.ball.readyAt ?? 0);
      },
    },
    {
      note: 'In die Vorspring eindampfen: Ruder zum Steg, langsam voraus – das Heck schwenkt ab',
      timeout: 40,
      tick: (p) => {
        p.set(prm.springThr ?? 0.3, pierToPort ? -1 : 1);
        const off = Math.abs(wrapAngle(p.psi - mooredPose(p.y, berth, o).psi));
        return off > 0.45 || (p.phaseTime > 25 && off > 0.25);
      },
    },
    {
      note: 'Vorspring los und rückwärts vom Steg weg',
      timeout: 40,
      tick: (p) => {
        if (!p.mem.sent) {
          p.mem.sent = 1;
          if (springId >= 0) p.act({ k: 'line', id: springId, act: 'release' });
        }
        if (p.sim.crew.busy) {
          p.set(0, 0);
          return false;
        }
        if (!p.sim.crew.atHelm) {
          p.act({ k: 'helm' });
          return false;
        }
        p.set(-0.45, 0);
        if (!p.mem.t0) p.mem.t0 = p.phaseTime;
        // weit genug vom Steg, dass das Drehen auf der Stelle nicht wieder dorthin treibt
        const f = mooredPose(p.y, berth, o).pos;
        const off = -dot({ x: p.pos.x - f.x, y: p.pos.y - f.y }, berth.pierDir);
        return (p.phaseTime - p.mem.t0 > 6 && off > p.y.model.cfg.hull.beam + 4) || p.phaseTime - p.mem.t0 > 20;
      },
    },
    stopPhase('Aufstoppen'),
    ...toZone('Zur Ausfahrt'),
  ];
}

/** Nur für Tests/Abstimmung: Einfahren in die Ziel-Box ab der aktuellen Lage. */
export function boxEntryPhases(sim: Simulation, prm: PlanParams, underway: boolean): Phase[] {
  const berth = sim.targetBerth!;
  const task = sim.task;
  const o: Orientation = (task?.goal.kind === 'moor' && task.goal.orientation) || 'bowToPier';
  const sternIn = o === 'sternToPier';
  const intoBox = (g: BoxGeo) => (sternIn ? hdg(g.d) + Math.PI : hdg(g.d));
  const geo = () => boxGeo(sim, berth, o, prm);
  if (sternIn && prm.lines) return sternInWithLines(sim, berth, o, prm, geo, intoBox, []).slice(solo(sim) ? 4 : 3, solo(sim) ? 8 : 7);
  return enterBox(geo, prm, sternIn, intoBox, underway);
}
