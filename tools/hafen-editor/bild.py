#!/usr/bin/env python3
"""Kontrollbild: unsere Hafenkarte über dem Satellitenbild.

  python3 tools/hafen-editor/bild.py <hafen-id> [<faktor>]

Liest haefen/<id>.json und satellit/<satellit-id>.jpg/.json, zeichnet alle Elemente
halbtransparent über den Bildausschnitt und schreibt bilder/<id>.png – links das reine
Satellitenbild, rechts mit Karte, darunter Legende, Maßstab und Quellenangabe.
"""
import json, math, os, sys
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
hid = sys.argv[1]
K = int(sys.argv[2]) if len(sys.argv) > 2 else 2
h = json.load(open(os.path.join(HERE, 'haefen', f'{hid}.json')))
sat = h['satellite']
meta = json.load(open(os.path.join(HERE, 'satellit', f"{sat['id']}.json")))
mpp = meta['metersPerPixel']
ox, oy = sat['originPx']
x0, y0, x1, y1 = sat['crop']

base = Image.open(os.path.join(HERE, 'satellit', f"{sat['id']}.jpg")).convert('RGBA').crop((x0, y0, x1, y1))
base = base.resize(((x1 - x0) * K, (y1 - y0) * K), Image.LANCZOS)


def P(p):
    """Meter → Pixel im vergrößerten Ausschnitt"""
    return ((p[0] / mpp + ox - x0) * K, (-p[1] / mpp + oy - y0) * K)


def W(m):
    return max(1, round(m / mpp * K))


STYLE = {
    'land': ((150, 150, 150, 110), (90, 90, 90, 255)),
    'strand': ((240, 220, 150, 120), (200, 170, 90, 255)),
    'mole': ((120, 95, 70, 150), (70, 50, 35, 255)),
    'fahrwasser': ((60, 140, 255, 50), (60, 140, 255, 200)),
    'zone': ((60, 220, 90, 60), (40, 200, 70, 255)),
}
over = Image.new('RGBA', base.size, (0, 0, 0, 0))
d = ImageDraw.Draw(over)


def unit(a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    l = math.hypot(dx, dy) or 1
    return dx / l, dy / l


for e in h['elements']:
    t = e['type']
    if t in STYLE:
        fill, edge = STYLE[t]
        d.polygon([P(p) for p in e['poly']], fill=fill, outline=edge)
    elif t == 'kaimauer':
        d.line([P(p) for p in e['line']], fill=(30, 30, 30, 255), width=W(1.2))
    elif t == 'steg':
        d.line([P(p) for p in e['line']], fill=(205, 150, 80, 230), width=W(e.get('width', 2)), joint='curve')
    elif t == 'dalbe':
        x, y = P(e['pos'])
        r = W(e.get('r', 0.15)) + 2
        d.ellipse((x - r, y - r, x + r, y + r), fill=(250, 60, 60, 255))
    elif t == 'boot':
        x, y = P(e['pos'])
        a = math.radians(e['heading'])
        f = (math.sin(a), -math.cos(a))
        s = (math.cos(a), math.sin(a))
        L, B = e['length'] / mpp * K / 2, e['beam'] / mpp * K / 2
        pts = [(x + f[0] * L, y + f[1] * L), (x + f[0] * L * 0.3 + s[0] * B, y + f[1] * L * 0.3 + s[1] * B), (x - f[0] * L + s[0] * B * 0.8, y - f[1] * L + s[1] * B * 0.8), (x - f[0] * L - s[0] * B * 0.8, y - f[1] * L - s[1] * B * 0.8), (x + f[0] * L * 0.3 - s[0] * B, y + f[1] * L * 0.3 - s[1] * B)]
        d.polygon(pts, fill=(255, 255, 255, 120), outline=(255, 255, 255, 255))
    elif t == 'boxen':
        a, b = e['pier'][0], e['pier'][-1]
        u = unit(a, b)
        # Normale: side = +1 rechts der Linie (in Laufrichtung, Meter-System: rechts = (u.y, -u.x))
        nrm = (u[1] * e['side'], -u[0] * e['side'])
        total = math.hypot(b[0] - a[0], b[1] - a[1])
        n = e['count']
        w = min(e['width'], total / max(n, 1))
        for k in range(n + 1):
            s = k * w
            if s > total + 0.01:
                break
            p = (a[0] + u[0] * s, a[1] + u[1] * s)
            q = (p[0] + nrm[0] * e['length'], p[1] + nrm[1] * e['length'])
            d.line([P(p), P(q)], fill=(255, 230, 0, 170), width=1)
            # Dalbe am äußeren Ende (fehlt bei Liegeplätzen ohne Dalben, z. B. mit Heckanker)
            if e.get('dalben') is False:
                continue
            X, Y = P(q)
            r = 2 if K <= 2 else 3
            if e.get('geschaetzt'):
                d.ellipse((X - r - 1, Y - r - 1, X + r + 1, Y + r + 1), outline=(250, 60, 60, 255), width=1)
            else:
                d.ellipse((X - r, Y - r, X + r, Y + r), fill=(250, 60, 60, 255))

img = Image.alpha_composite(base, over)

# Nebeneinander: Satellit | Satellit mit Karte, darunter Legende
pad = 10
legend_h = 70
out = Image.new('RGBA', (img.width * 2 + pad * 3, img.height + pad * 2 + legend_h), (255, 255, 255, 255))
out.paste(base, (pad, pad))
out.paste(img, (img.width + pad * 2, pad))
D = ImageDraw.Draw(out)
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 14)
    small = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 11)
except OSError:
    font = small = ImageFont.load_default()
y = img.height + pad + 8
D.text((pad, y), f"{h['name']} – Satellitenbild (links) und abgezeichnete Hafenkarte (rechts)", fill=(0, 0, 0), font=font)
# Maßstab 50 m
bar = 50 / mpp * K
D.rectangle((pad, y + 26, pad + bar, y + 32), fill=(0, 0, 0))
D.text((pad + bar + 6, y + 22), '50 m', fill=(0, 0, 0), font=small)
items = [('Land/Kai', STYLE['land'][0]), ('Strand', STYLE['strand'][0]), ('Mole', STYLE['mole'][0]), ('Steg', (205, 150, 80, 230)), ('Boxen', (255, 230, 0, 200)), ('Dalbe gesehen', (250, 60, 60, 255)), ('Dalbe geschätzt', (255, 255, 255, 255)), ('Fahrwasser', STYLE['fahrwasser'][1])]
x = pad + bar + 60
for name, col in items:
    if name == 'Dalbe geschätzt':
        D.ellipse((x + 2, y + 24, x + 12, y + 34), outline=(250, 60, 60), width=2)
    else:
        D.rectangle((x, y + 24, x + 14, y + 34), fill=col[:3] + (255,), outline=(0, 0, 0))
    D.text((x + 18, y + 22), name, fill=(0, 0, 0), font=small)
    x += 30 + len(name) * 7
D.text((pad, y + 44), f"Bild: {meta['attribution']} · Zoom {meta['zoom']}, {mpp:.2f} m/px · {len(h['elements'])} Elemente", fill=(90, 90, 90), font=small)
os.makedirs(os.path.join(HERE, 'bilder'), exist_ok=True)
path = os.path.join(HERE, 'bilder', f'{hid}.png')
out.convert('RGB').save(path)
print(path)
