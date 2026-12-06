/**
 * Katalog der Strategien für Hafenmanöver – aus Recherche (Lehrbücher,
 * YACHT, NauticEd, Dockwa …) und aus analysierten eigenen Fahrten. Jede
 * Strategie gilt für bestimmte Situationen; die umgesetzten legen fest,
 * welche Plan-Parameter der Autopilot dafür fest einstellt (der Rest wird
 * trainiert). `npm run strategies` probiert jede passende Strategie je Aufgabe
 * aus, vergleicht sie und schreibt bewährte als Tipps in die Aufgaben.
 */
import type { TaskDef } from '../tasks/types';
import type { PlanParams } from './plans';

export type Situation = 'box-bug' | 'box-heck' | 'laengsseits' | 'ablegen-box' | 'ablegen-laengsseits' | 'fahrwasser';

export interface Strategy {
  id: string;
  name: string;
  situation: Situation;
  /** kurz: wann sinnvoll */
  when: string;
  /** Ablauf in wenigen Sätzen – wird als Tipp gezeigt */
  how: string;
  /** Herkunft */
  source: string;
  /** vom Autopiloten umgesetzt: diese Parameter fest, der Rest wird trainiert */
  params?: Partial<PlanParams>;
  /** nur sinnvoll ab so viel Wind [kn] */
  minWind?: number;
  /** im Autopiloten nur mit Mannschaft umgesetzt */
  crewOnly?: boolean;
}

export const STRATEGIES: Strategy[] = [
  // ---------------------------------------------------------------- Box, Bug voran
  {
    id: 'box-standard',
    name: 'Aufstoppen, ausrichten, langsam einfahren',
    situation: 'box-bug',
    when: 'Flaute, wenig Wind',
    how: 'Im Bogen vor die Box, vor den Dalben aufstoppen, genau auf die Boxachse ausrichten und langsam gerade einfahren; Heckleinen über die Dalben, Bugleinen an den Steg.',
    source: 'Grundmanöver (Lehrbücher)',
    params: { glide: false },
  },
  {
    id: 'box-gleiten',
    name: 'Hineingleiten, Leinen im Vorbeifahren',
    situation: 'box-bug',
    when: 'wenig bis mäßiger Wind, besonders von vorn',
    how: 'Nach dem Bogen nicht aufstoppen: mit gut 0,5 m/s und Vorhalt zur Mitte weiter, kurz vor den Dalben auskuppeln und hineingleiten. Heckleinen über die Dalben, sobald das Heck vorbei ist, kurz vor dem Steg belegen – sie bremsen das Boot. Nur die Bugleinen dichtholen.',
    source: 'eigene Fahrt (box-brise-vorn)',
    params: { glide: true },
    crewOnly: true,
  },
  {
    id: 'box-luv',
    name: 'Von Luv anfahren, Bug in den Wind vorhalten',
    situation: 'box-bug',
    when: 'Seitenwind',
    how: 'Auf der Luvseite der Box anfahren und den Bug in den Wind vorhalten – der Wind versetzt das Boot beim Einfahren zur Mitte. Ruder nach Luv halten, damit der Bug nicht abfällt; mit kurzen Schüben (Schraubenstrahl aufs Ruder) oder dem Bugstrahl nachhelfen.',
    source: 'eigene Fahrt (box-seitenwind), YACHT',
    params: { windOffset: 1.5, windCrab: 1, windHelm: 1 },
    minWind: 5,
  },
  {
    id: 'box-luv-gleiten',
    name: 'Von Luv hineingleiten',
    situation: 'box-bug',
    when: 'Seitenwind, wenig Platz zum Aufstoppen',
    how: 'Wie „von Luv anfahren“, aber ohne aufzustoppen: mit Vorhalt in die Box gleiten und die Luv-Heckleine zuerst über die Dalbe.',
    source: 'Kombination aus Recherche und eigener Fahrt',
    params: { glide: true, windOffset: 1.5, windCrab: 1, windHelm: 1 },
    minWind: 5,
    crewOnly: true,
  },
  {
    id: 'box-luvleine-winsch',
    name: 'Luv-Achterleine über die Mittschiffsklampe auf die Winsch',
    situation: 'box-bug',
    when: 'starker Seitenwind',
    how: 'Die Luv-Achterleine zuerst über die Dalbe, über die Mittschiffsklampe auf die Winsch und kontrolliert fieren – sie hält das Boot gegen den Wind auf Kurs.',
    source: 'YACHT (Lesertipp „Achterleinen als Spring“)',
  },
  // ---------------------------------------------------------------- Box, Heck voran
  {
    id: 'heck-standard',
    name: 'Rückwärts mit Kurskorrektur durch Gasstöße',
    situation: 'box-heck',
    when: 'Flaute, wenig Wind',
    how: 'Vor der Box Heck zur Box drehen, langsam rückwärts; weicht der Kurs ab, kurzer Gasstoß voraus mit Hartruder (Schraubenstrahl aufs Ruder). Vorher genug Anlauf, damit das Ruder rückwärts greift.',
    source: 'YACHT (Radeffekt), Lehrbücher',
    params: { lines: false },
  },
  {
    id: 'heck-manoeverleinen',
    name: 'Manöverleinen über die Dalben ins Cockpit',
    situation: 'box-heck',
    when: 'Wind und Radeffekt machen das Rückwärtsfahren schwer',
    how: 'Sobald das Heck an den Dalben ist, je eine Manöverleine doppelt über die Achterklampen um die Dalben und ins Cockpit. Die Leine zur ferneren Dalbe dichtholen – sie zieht das Heck zur Mitte –, dann an beiden dosiert fierend rückwärts hinein.',
    source: 'Einhand-Technik aus der App, YACHT',
    params: { lines: true },
  },
  {
    id: 'heck-wind',
    name: 'Heck in den Wind',
    situation: 'box-heck',
    when: 'viel Wind von vorn auf die Box',
    how: 'Rückwärts gegen den Wind ist stabil: Der Bug fällt nach Lee ab, das Heck zeigt von selbst in den Wind. Rückwärts mit wenig Ruder, der Wind hält den Kurs.',
    source: 'NauticEd „How to dock in heavy wind“, Skipper-Hinweis',
    params: { windHelm: 0.5 },
    minWind: 10,
  },
  {
    id: 'heck-radeffekt',
    name: 'Radeffekt nutzen',
    situation: 'box-heck',
    when: 'Box auf der Seite, zu der das Heck rückwärts zieht',
    how: 'Vor der Box leicht anstellen und den Radeffekt das Heck in die Lücke ziehen lassen; kurz vor dem Steg mit kräftigem Schub voraus aufstoppen.',
    source: 'YACHT „Hafenmanöver mit dem Radeffekt“',
  },
  // ---------------------------------------------------------------- längsseits
  {
    id: 'laengs-standard',
    name: 'Parallel heranfahren und aufstoppen',
    situation: 'laengsseits',
    when: 'Flaute, auflandiger Wind',
    how: 'Flach an die Lücke, parallel zum Steg aufstoppen; der auflandige Wind drückt das Boot an. Vorleine, Achterleine, Springs.',
    source: 'Grundmanöver',
    params: { midSpring: false },
  },
  {
    id: 'laengs-mittelspring',
    name: 'In die Mittelspring eindampfen',
    situation: 'laengsseits',
    when: 'ablandiger Wind, Einhand',
    how: 'Zuerst die Spring von der Mittelklampe zum Poller achteraus und belegen, dann mit wenig Gas voraus in sie eindampfen – das ganze Boot zieht sich parallel an den Steg und bleibt dort, während die übrigen Leinen in Ruhe kommen.',
    source: 'YACHT (Mittelspring), eigene Fahrt (laengsseits-ablandig)',
    params: { midSpring: true },
  },
  // ---------------------------------------------------------------- Ablegen aus der Box
  {
    id: 'ab-box-gerade',
    name: 'Langsam gerade rückwärts heraus',
    situation: 'ablegen-box',
    when: 'Box mit Bug zum Steg',
    how: 'Bugleinen los, langsam rückwärts; solange das Boot zwischen den Dalben steckt, den Radeffekt mit kurzen Gasstößen voraus und Ruder abfangen. Heckleinen erst los, wenn das Heck frei ist.',
    source: 'Lehrbücher, YACHT „6 Schritte in die Box“',
    params: {},
  },
  // ---------------------------------------------------------------- Ablegen längsseits
  {
    id: 'ab-vorspring',
    name: 'In die Vorspring eindampfen, Heck ausdrehen',
    situation: 'ablegen-laengsseits',
    when: 'auflandiger Wind, Flaute',
    how: 'Alle Leinen bis auf die Vorspring los, Ballfender an den Bug, Ruder zum Steg und langsam voraus eindampfen – das Heck schwenkt ab. Dann Spring los und rückwärts vom Steg weg.',
    source: 'YACHT „Ablegen längsseits ganz kontrolliert“',
    params: { departSpring: 'fwd' },
  },
  {
    id: 'ab-achterspring',
    name: 'In die Achterspring eindampfen, Bug ausdrehen',
    situation: 'ablegen-laengsseits',
    when: 'ablandiger Wind, Flaute, Platz voraus',
    how: 'Alle Leinen bis auf die Achterspring los, Ballfender ans Heck, rückwärts in die Spring eindampfen – der Bug schwenkt ab. Dann Spring los und voraus weg. Bei auflandigem Wind drückt der Wind den Bug zurück.',
    source: 'YACHT „Ablegen längsseits ganz kontrolliert“',
    params: { departSpring: 'aft' },
  },
  // ---------------------------------------------------------------- Fahrwasser
  {
    id: 'fw-heck-voran',
    name: 'Heck voran gegen viel Wind',
    situation: 'fahrwasser',
    when: 'Sturm, Wind von vorn im engen Fahrwasser',
    how: 'Rückwärts gegen den Wind fahren: Das Heck zeigt stabil in den Wind, der Bug fällt nicht unkontrolliert ab.',
    source: 'NauticEd, Skipper-Hinweis',
  },
];

/** Situation einer Aufgabe */
export function situationOf(t: TaskDef, berthKind: 'box' | 'alongside'): Situation {
  if (t.goal.kind === 'depart') return berthKind === 'box' ? 'ablegen-box' : 'ablegen-laengsseits';
  if (berthKind === 'alongside') return 'laengsseits';
  return t.goal.orientation === 'sternToPier' ? 'box-heck' : 'box-bug';
}

/** umgesetzte Strategien, die für eine Aufgabe in Frage kommen */
export function strategiesFor(t: TaskDef, berthKind: 'box' | 'alongside'): Strategy[] {
  const s = situationOf(t, berthKind);
  const wind = t.env?.windSpeedKn ?? 0;
  const fits = (x: Strategy) => !!x.params && (!x.minWind || wind >= x.minWind) && !(x.crewOnly && t.crew === 'solo');
  const list = STRATEGIES.filter((x) => fits(x) && x.situation === s);
  // freie Wahl der Lage: auch Heck voran
  if (t.goal.kind === 'moor' && berthKind === 'box' && !t.goal.orientation)
    list.push(...STRATEGIES.filter((x) => fits(x) && x.situation === 'box-heck').map((x) => ({ ...x, params: { ...x.params, orient: 'stern' as const } })));
  return list;
}
