#!/usr/bin/env python3
"""Amtliches Luftbild (DOP20) für denselben Ausschnitt wie ein vorhandenes Satellitenbild holen.

  luftbild.py <sat-id> sh|mv

Ruft den WMS der Landesvermessung in EPSG:3857 mit genau der Ausdehnung und Pixelgröße von
satellit/<sat-id>.jpg ab und legt satellit/<sat-id>-dop.jpg/.json an. Pixelkoordinaten bleiben
damit gleich, Abzeichnungen lassen sich direkt mit Hafen('<sat-id>-dop', …) gegenprüfen.
"""
import io, json, os, subprocess, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
DIENSTE = {
    'sh': ('https://dienste.gdi-sh.de/WMS_SH_DOP20col_OpenGBD', 'sh_dop20_rgb',
           '© GeoBasis-DE/LVermGeo SH (CC BY 4.0), DOP20'),
    'mv': ('https://www.geodaten-mv.de/dienste/adv_dop', 'mv_dop',
           '© GeoBasis-DE/M-V (CC BY 4.0), DOP20'),
}
sid, land = sys.argv[1], sys.argv[2]
url, layer, attribution = DIENSTE[land]
meta = json.load(open(os.path.join(HERE, 'satellit', f'{sid}.json')))
R = 20037508.342789244
res = 2 * R / (256 * 2 ** meta['zoom'])
W, H = meta['size']
x0 = meta['tile0'][0] * 256 * res - R
y1 = R - meta['tile0'][1] * 256 * res
out = Image.new('RGB', (W, H))
STEP = 1024  # in Kacheln abrufen, damit der Dienst die Bildgröße nicht ablehnt
for py in range(0, H, STEP):
    for px in range(0, W, STEP):
        w, h = min(STEP, W - px), min(STEP, H - py)
        bbox = (x0 + px * res, y1 - (py + h) * res, x0 + (px + w) * res, y1 - py * res)
        q = (f'{url}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS={layer}&STYLES=&CRS=EPSG:3857'
             f'&BBOX={",".join(f"{v:.3f}" for v in bbox)}&WIDTH={w}&HEIGHT={h}&FORMAT=image/jpeg')
        data = subprocess.run(['curl', '-s', '-m', '120', q], capture_output=True, check=True).stdout
        try:
            out.paste(Image.open(io.BytesIO(data)).convert('RGB'), (px, py))
        except Exception:
            sys.exit(f'Antwort ist kein Bild: {data[:300]!r}')
out.save(os.path.join(HERE, 'satellit', f'{sid}-dop.jpg'), quality=90)
meta = dict(meta, id=f'{sid}-dop', attribution=attribution, quelle=url)
json.dump(meta, open(os.path.join(HERE, 'satellit', f'{sid}-dop.json'), 'w'), ensure_ascii=False)
print(sid + '-dop', W, 'x', H, attribution)
