# Hafen-Editor

Eigenständiges Werkzeug, getrennt von der App: echte Häfen vom Satellitenbild abzeichnen.
Fertige Häfen werden später einzeln in die Haupt-App übernommen.

## Ablauf

1. **Satellitenbild laden** (Esri World Imagery, bekannter Maßstab):
   `python3 tools/hafen-editor/satellit.py <id> <breite> <länge> <zoom> [halbe Breite] [halbe Höhe in Kacheln]`
   → `satellit/<id>.jpg` und `satellit/<id>.json` (Zoom 17 ≈ 0,69 m/px, Zoom 18 ≈ 0,35 m/px in Norddeutschland).
2. **Abzeichnen**: Elemente in `haefen/<hafen>.json` (Format: `elemente.md`), z. B. per Skript wie
   `abzeichnung-schilksee-mitte.py` oder im Editor.
3. **Editor** zum Ansehen und Korrigieren: `npx vite tools/hafen-editor`, dann die angezeigte Adresse öffnen.
   Elemente wählen, Punkte ziehen, neue Elemente zeichnen, als JSON herunterladen.
4. **Kontrollbild**: `python3 tools/hafen-editor/bild.py <hafen> [faktor]` → `bilder/<hafen>.png`
   (links Satellit, rechts mit Karte).

Satellitenbilder und Kontrollbilder werden nicht eingecheckt (Bildrechte); sie lassen sich jederzeit neu erzeugen.
Quelle: Esri, Maxar, Earthstar Geographics, and the GIS User Community.
