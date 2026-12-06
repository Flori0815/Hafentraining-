/**
 * Aktionen an Deck als Daten. Oberfläche, Autopilot und Wiedergabe lösen
 * Befehle über `perform` aus; so lassen sie sich aufzeichnen und exakt
 * wiederholen. Festpunkte und Klampen werden über ihre IDs adressiert,
 * Leinen über ihre Nummer (die kleinste freie wird vergeben – bei gleicher
 * Abfolge also wieder dieselbe).
 */
import type { FenderSide } from '../physics/fenders';
import type { LineMode } from '../physics/lines';
import {
  orderBall,
  orderBallRemove,
  orderFenders,
  orderLeadAft,
  orderLine,
  orderPrepare,
  orderPrepareSlip,
  orderPreparedLeadAft,
  orderSlip,
  orderThrow,
  orderUnprepare,
} from './orders';
import type { Simulation } from './simulation';

export type Action =
  | { k: 'throw'; cleat: string; anchor: string }
  | { k: 'slip'; fixed: string; anchor: string; work: string }
  | { k: 'line'; id: number; act: LineMode | 'release' }
  | { k: 'aft'; id: number; on: boolean }
  | { k: 'fenders'; side: FenderSide }
  | { k: 'ball'; x: number; y: number }
  | { k: 'ballOff' }
  | { k: 'prep'; cleat: string }
  | { k: 'prepSlip'; fixed: string; work: string }
  | { k: 'prepAft'; id: number }
  | { k: 'unprep'; id: number }
  | { k: 'helm' };

/** Aktion ausführen; Rückgabe: Fehlermeldung oder null. */
export function perform(sim: Simulation, a: Action): string | null {
  const anchor = (id: string) => sim.harbor.anchors.find((x) => x.id === id);
  switch (a.k) {
    case 'throw': {
      const an = anchor(a.anchor);
      return an ? orderThrow(sim, a.cleat, an) : `Festpunkt ${a.anchor} unbekannt`;
    }
    case 'slip': {
      const an = anchor(a.anchor);
      return an ? orderSlip(sim, a.fixed, an, a.work) : `Festpunkt ${a.anchor} unbekannt`;
    }
    case 'line':
      orderLine(sim, a.id, a.act);
      return null;
    case 'aft':
      return orderLeadAft(sim, a.id, a.on);
    case 'fenders':
      orderFenders(sim, a.side);
      return null;
    case 'ball':
      return orderBall(sim, { x: a.x, y: a.y });
    case 'ballOff':
      orderBallRemove(sim);
      return null;
    case 'prep':
      return orderPrepare(sim, a.cleat);
    case 'prepSlip':
      return orderPrepareSlip(sim, a.fixed, a.work);
    case 'prepAft':
      return orderPreparedLeadAft(sim, a.id);
    case 'unprep':
      orderUnprepare(sim, a.id);
      return null;
    case 'helm':
      sim.crew.returnToHelm();
      return null;
  }
}
