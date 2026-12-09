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
    id: 'box-achterleinen-winsch',
    name: 'Achterleinen über die Mittschiffsklampen auf die Winschen',
    situation: 'box-bug',
    when: 'schmale Box, Seitenwind, Einhand',
    how: 'Sobald die Dalben in Wurfweite der Mittelklampen sind, je eine Leine darüber und über die Klampe nach achtern auf die Winsch. Vom Ruder aus dosiert fieren – die Seite, zu der das Boot soll, mehr halten – und kurz vor dem Steg beide dichtnehmen: Sie stoppen das Boot und bleiben als Dalbenleinen.',
    source: 'YACHT-Lesertipp „Achterleinen als Spring“; YACHT „6 Schritte in die Box“ (Achterleine vom Cockpit über Winsch und Heckblock zur Luvdalbe); YACHT TV Zweihandcrew (Rudergänger bedient Achterleine und Spring aus dem Cockpit)',
    params: { lines: true },
  },
  {
    id: 'box-versetzen',
    name: 'In Luv aufstoppen und vor die Box versetzen lassen',
    situation: 'box-bug',
    when: 'kräftiger Seitenwind',
    how: 'Weit in Luv vor der Box aufstoppen, Bug zur Box. Ruder (und Bugstrahl) halten den Bug, kurze Schübe den Abstand zu den Dalben, der Wind versetzt das Boot seitlich vor die Box. Früh genug hinein – gut einen Meter in Luv der Boxmitte, mit wenig Fahrt (gut 0,3 m/s). Fällt der Bug ab: kräftiger Gasstoß mit Hartruder, der Schraubenstrahl aufs Ruder dreht ihn zurück, die Fahrt wächst dabei kaum.',
    source: 'eigene Fahrten (box-seitenwind)',
    params: { drift: true, windHelm: 1, windCrab: 1, driftDist: 16, driftLead: 6, driftTilt: -25, glideSpeed: 0.3, crabCap: 10, glideUpwind: 1.4, windEnter: 18, enterKick: 0.6 },
    minWind: 8,
  },
  {
    id: 'box-gegen-strom',
    name: 'In der Gasse wenden, gegen den Strom einfahren',
    situation: 'box-bug',
    when: 'Strom längs der Gasse',
    how: 'Mit dem Strom an der Box vorbei, gleich dahinter mit Fahrt wenden (Ruder hart, kräftig Gas). Gegen den Strom dicht vor den Dalben langsam zurück – der Strom von vorn gibt Ruderwirkung bei wenig Fahrt über Grund. Etwas stromauf der Box aufstoppen, Bug zur Box und gegen den Strom vorhalten, zügig hinein.',
    source: 'eigene Fahrt (box-stroemung), Skipper-Hinweis: „in der Gasse drehen und gegen die Strömung einfahren“',
    params: { upstream: true, upLead: 14, glideSpeed: 0.6, currentCrab: 1 },
  },
  {
    id: 'box-strom-dalbe',
    name: 'Gegen den Strom um die Dalbe eindrehen',
    situation: 'box-bug',
    when: 'Strom längs der Gasse',
    how: 'Mit dem Strom an der Box vorbei, in der Gasse wenden. Gegen den Strom dicht an der Dalbenreihe entlang, bis der Bug an der Dalbe stromab (bei Strom von Bb: der Stb-Dalbe der Box) ist. Dann hart zur Box gegen die Dalbe lenken – das Boot dreht um sie, der Strom drückt es dagegen. Ballfender an die Bugschulter zur Dalbe, dann gerade hinein.',
    source: 'Skipper-Hinweis und eigene Fahrt (box-stroemung)',
    params: { upstream: true, upPivot: true, pivotBallAt: -3, pivotBallX: 1.6 },
  },
  {
    id: 'box-einhand-gleiten',
    name: 'Einhand hineingleiten, Heckleinen im Vorbeigleiten',
    situation: 'box-bug',
    when: 'Einhand, wenig Wind',
    how: 'Langsam (gut 0,3 m/s) auf die Box zu, auskuppeln und hineingleiten. Das Ruder kurz verlassen: Schon kurz bevor das Heck die Dalben erreicht, beide Heckleinen darüberwerfen und eine belegen, sobald das Boot gut 1,5 m vor dem Steg ist – sie bremst. Die Bugleinen erst danach in Ruhe an den Steg.',
    source: 'eigene Fahrt (einhand-box-flaute)',
    params: { glide: true, soloGlide: true, glideSpeed: 0.3, pileThrowAt: -1.5, brakeRest: 1.5 },
  },
  {
    id: 'box-slipleine-dalbe',
    name: 'Slipleine um die Dalbe zurück auf die Cockpit-Winsch',
    situation: 'box-bug',
    when: 'Einhand, Seitenwind',
    how: 'Eine lange Leine von einer Klampe um die Luvdalbe und zurück auf die Cockpit-Winsch: mit wenig Gas voraus kriecht das Boot an der Leine entlang in die Box, der Skipper bleibt am Ruder und holt sie zuletzt über Slip ein.',
    source: 'BoatUS „Maneuvering a boat with docklines“, Einhand-Erfahrungen (sailboatowners.com)',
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
    params: { walkOffset: 1.5 },
  },
  {
    id: 'heck-radeffekt-leinen',
    name: 'Radeffekt nutzen und Manöverleinen über die Dalben',
    situation: 'box-heck',
    when: 'Wind und Radeffekt',
    how: 'Gegen die Zugrichtung des Radeffekts versetzt anfahren, sodass er das Heck vor die Box zieht; an den Dalben je eine Manöverleine doppelt über die Achterklampen ins Cockpit und an ihnen hinein.',
    source: 'YACHT „Hafenmanöver mit dem Radeffekt“, Einhand-Technik aus der App',
    params: { lines: true, walkOffset: 1.5 },
  },
  {
    id: 'heck-haengen',
    name: 'Im Vorbeifahren an die Dalben hängen, dann rückwärts hinein',
    situation: 'box-heck',
    when: 'Sturm aus Richtung der Box',
    how: 'Mit dem Wind dicht an den Dalben der Box vorbei und im Vorbeifahren je eine Manöverleine von den Achterklampen um die Dalben, Holepart ins Cockpit, sofort belegen. Das Boot hängt daran wie vor Anker, der Wind dreht das Heck zur Box. Dann rückwärts an die Dalben, die Leinen dabei dichtholen, und an ihnen in die Box – zuletzt Bugleinen an die Dalben, Heckleinen an den Steg, Manöverleinen los.',
    source: 'eigene Fahrt (box-sturm-rueckwaerts)',
    params: { lines: true, hang: true, windCrab: 1 },
    minWind: 15,
  },
  {
    id: 'heck-lange-leine',
    name: 'Lange Leine von der Heckdalbe zur Mittel- oder Bugklampe',
    situation: 'box-heck',
    when: 'auflandiger Wind auf den Steg',
    how: 'Eine lange Leine von der Luv-Heckdalbe zur Mittelklampe, besser zur Bugklampe – sie hält das Boot vom Steg ab, während die Heckleinen an Land gehen.',
    source: 'YACHT „Richtig festmachen – worauf es ankommt“',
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
  {
    id: 'laengs-steil',
    name: 'Steil gegen den Wind anlaufen, Mittelspring',
    situation: 'laengsseits',
    when: 'ablandiger Wind',
    how: 'Nicht parallel anlaufen – parallel und langsam versetzt der Wind das Boot vom Steg weg. Steil (35–45°) und zügig auf den Steg zu, kurz davor parallel aufschießen und mit Rückwärtsschub aufstoppen, Mittelspring zum Poller achteraus legen und belegen, in sie eindampfen.',
    source: 'eigene Fahrt (laengsseits-ablandig, ★★★)',
    params: { midSpring: true, steep: 35, steepSpeed: 1.3, steepLead: 2 },
    minWind: 8,
  },
  {
    id: 'laengs-ohne-halt',
    name: 'Ohne Aufstoppen mit Vorhalt in den Anlauf',
    situation: 'laengsseits',
    when: 'ablandiger Wind',
    how: 'Nicht vor der Lücke aufstoppen und auf der Stelle drehen – ein stehendes Boot treibt sofort vom Steg weg. Mit Fahrt parallel in den Anlauf, den Bug etwas zum Steg vorhalten (die Abdrift ausgleichen), erst neben dem Liegeplatz aufstoppen.',
    source: 'Analyse der Autopilot-Fahrten laengsseits-ablandig (beim Aufstoppen und Drehen 10 m vom Steg weg versetzt)',
    params: { rolling: true, windCrab: 1, windHelm: 1 },
    minWind: 8,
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
  {
    id: 'ab-box-luv',
    name: 'Luv-Leinen halten, zügig rückwärts raus',
    situation: 'ablegen-box',
    when: 'Seitenwind, Starkwind',
    how: 'Lee-Leinen zuerst los. Die Luv-Dalbenleine dichtholen, die Luv-Vorleine dosiert fieren und kurz festhalten, wenn der Bug abfällt – so bleibt das Boot in Luv. Dann kräftig rückwärts (kein langsames Herumtasten, erst mit Fahrt wirkt das Ruder), die Dalbenleine los, bevor das Heck die Dalbe passiert, die Vorleine, wenn der Bug frei ist. Gegen den Wind in der Gasse Heck voran mit viel Gas weiter.',
    source: 'Aufgaben-Einweisung „Ablegen bei Seitenwind“, eigene Fahrt (ablegen-sturm-box: Lee zuerst los, Luvleinen gearbeitet, 100 % rückwärts)',
    params: { departLuv: true, departSpeed: 1.6, departKick: false, asternWind: 12 },
    minWind: 12,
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
  {
    id: 'ablegen-vollgas-heck',
    name: 'Vollgas rückwärts, Heck voran zur Ausfahrt',
    situation: 'ablegen-box',
    when: 'Sturm, Ausfahrt gegen den Wind',
    how: 'Lee-Leinen los, an den Luv-Leinen langsam rückwärts zwischen die Dalben. Sobald das Heck frei ist: Vollgas rückwärts – erst mit gut 1 m/s greift das Ruder, dann dreht das Heck in den Wind zur Ausfahrt. Nicht aufstoppen und wenden, sondern Heck voran mit Vollgas die ganze Gasse entlang, etwas nach Luv vorhalten.',
    source: 'eigene Fahrt (ablegen-sturm-box)',
    params: { asternWind: 15, departLuv: true, departRoll: true, departSpeed: 1.0, rollClear: 1, departKick: false, rollLook: 6 },
    minWind: 15,
  },
  // ---------------------------------------------------------------- Fahrwasser
  {
    id: 'fw-heck-voran',
    name: 'Heck voran gegen viel Wind',
    situation: 'fahrwasser',
    when: 'Sturm, Wind von vorn im engen Fahrwasser',
    how: 'Rückwärts gegen den Wind fahren: Das Heck zeigt stabil in den Wind, der Bug fällt nicht unkontrolliert ab.',
    source: 'NauticEd, Skipper-Hinweis',
    params: { asternWind: 15 },
    minWind: 15,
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
  const list = STRATEGIES.filter((x) => fits(x) && (x.situation === s || x.situation === 'fahrwasser'));
  // freie Wahl der Lage: auch Heck voran
  if (t.goal.kind === 'moor' && berthKind === 'box' && !t.goal.orientation)
    list.push(...STRATEGIES.filter((x) => fits(x) && x.situation === 'box-heck').map((x) => ({ ...x, params: { ...x.params, orient: 'stern' as const } })));
  return list;
}
