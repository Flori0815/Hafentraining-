/**
 * Lemkenhafen (Fehmarn), aus dem Hafen-Editor übernommen (tools/hafen-editor/haefen/lemkenhafen.json).
 * Kanten aus dem amtlichen Luftbild DOP20 (© GeoBasis-DE/LVermGeo SH, CC BY 4.0), Dalbenreihen aus
 * einem Winter-Satellitenbild erkannt. Ursprung (0, 0) liegt zwischen den beiden Hafeneinfahrten.
 */
import data from './lemkenhafen.json';
import { buildFromEditor, type EditorHarbor } from '../realHarbor';
import type { Harbor } from '../harbor';

export function buildLemkenhafen(): Harbor {
  return buildFromEditor(data as unknown as EditorHarbor, {
    description:
      'Echter Hafen auf Fehmarn: zwei Becken mit eigenen schmalen Einfahrten (12–15 m) von Süden. Westbecken mit Mittelsteg und schmalen Boxen (3,0–3,7 m, eher für kleinere Boote), Ostbecken mit 4,1–4,2 m breiten Boxen an Mittelmole und Ostmole (dort mit langen Leinen zur Dalbenreihe), am Nordwestkai schmale Boxen.',
    start: { pos: { x: -16.3, y: -24 }, headingDeg: 0, speedKn: 1.5 },
    defaultTarget: 'box-mittelmole-ost-4',
    free: ['box-mittelmole-ost-4', 'box-mittelmole-ost-7', 'box-ostmole-9', 'box-ostmole-14', 'box-steg-ost-6', 'box-kai-nordwest-5'],
  });
}
