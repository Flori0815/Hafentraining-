# Elemente des Hafen-Editors

Koordinaten in Metern, x nach Osten, y nach Norden, Ursprung `origin` (Breite/Länge).
Jede Datei `haefen/<id>.json` beschreibt einen Hafen; `satellite` verweist auf das
Satellitenbild (`satellit/<id>.json`), aus dem abgezeichnet wurde.

| Typ | Felder | Bedeutung |
|---|---|---|
| `land` | `poly` | Land, Kaifläche, Parkplatz – nicht befahrbar |
| `kaimauer` | `line` | senkrechte Kante Land/Wasser (Anlegen längsseits möglich) |
| `strand` | `poly` | Sandstrand / Düne – flach, nicht befahrbar |
| `mole` | `poly` | Steinschüttung, Wellenbrecher |
| `steg` | `line`, `width` | Schwimm- oder Pfahlsteg, begehbar, mit Klampen |
| `boxen` | `pier` (Linie entlang der Stegkante), `side` (+1 rechts/−1 links der Linie), `count`, `length`, `width` | Boxenreihe: Liegeplätze quer zum Steg, Dalben am äußeren Ende |
| `dalbe` | `pos`, `r` | einzelner Pfahl |
| `boot` | `pos`, `heading` (Grad), `length`, `beam` | liegendes Boot |
| `fahrwasser` | `poly` | Gasse / Fahrwasser (nur zur Orientierung) |
| `zone` | `poly`, `label` | Start-/Zielzone für Aufgaben |
