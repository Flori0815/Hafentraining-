# Hafen-Editor

Eigenständiges Werkzeug, getrennt von der App: echte Häfen vom Satellitenbild abzeichnen.
Fertige Häfen werden später einzeln in die Haupt-App übernommen.

## Ablauf

1. **Satellitenbild laden** (Esri World Imagery, bekannter Maßstab):
   `python3 tools/hafen-editor/satellit.py <id> <breite> <länge> <zoom> [halbe Breite] [halbe Höhe in Kacheln]`
   → `satellit/<id>.jpg` und `satellit/<id>.json` (Zoom 17 ≈ 0,69 m/px, Zoom 18 ≈ 0,35 m/px in Norddeutschland).
   Für Dalben Zoom 19 (≈ 0,17 m/px) nehmen; Zoom 20 liefert an der Ostsee keine Bilder.
   **Amtliches Luftbild** (DOP20, 20 cm, CC BY 4.0) für denselben Ausschnitt:
   `python3 tools/hafen-editor/luftbild.py <id> sh|mv` → `satellit/<id>-dop.jpg/.json`, gleiche Pixelkoordinaten.
   Esri-Winterbilder zeigen die Dalben in leeren Becken, die Luftbilder (Sommer) Belegung und Bootslängen.
2. **Dalben suchen**: `python3 tools/hafen-editor/punkte.py <id> x0 y0 x1 y1 <faktor> <out.png> --reihen`
   findet freistehende helle Punkte auf Wasser und ordnet sie zu geraden oder gebogenen Reihen
   (erste/letzte Dalbe, Anzahl, Abstand). Kalibriert an Referenzreihen: `kalibrierung.py`
   (Kontrast 20: etwa 90 % der Dalben gefunden, Fehlalarme fast nur echte Einzeldalben).
   Mit `Hafen.reihe(...)` wird aus einer Dalbenreihe eine Boxenreihe; `gesehen`/`geschätzt` kennzeichnet,
   was im Bild belegt ist (geschätzte Dalben erscheinen im Kontrollbild hohl).
3. **Abzeichnen**: Elemente in `haefen/<hafen>.json` (Format: `elemente.md`), z. B. per Skript wie
   `abzeichnung-schilksee-mitte.py` oder im Editor.
4. **Editor** zum Ansehen und Korrigieren: `npx vite tools/hafen-editor`, dann die angezeigte Adresse öffnen.
   Elemente wählen, Punkte ziehen, neue Elemente zeichnen, als JSON herunterladen.
5. **Kontrollbild**: `python3 tools/hafen-editor/bild.py <hafen> [faktor]` → `bilder/<hafen>.png`
   (links Satellit, rechts mit Karte).

Satellitenbilder und Kontrollbilder werden nicht eingecheckt (Bildrechte); sie lassen sich jederzeit neu erzeugen.
Quellen: Esri, Maxar, Earthstar Geographics, and the GIS User Community; © GeoBasis-DE/LVermGeo SH und © GeoBasis-DE/M-V (DOP20, CC BY 4.0).
