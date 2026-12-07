#!/usr/bin/env python3
"""Dalben-Suche: kleine helle Punkte auf dunklem Wasser finden und markieren.

  punkte.py <sat-id> x0 y0 x1 y1 <faktor> <out.png> [schwelle]

Schreibt ein vergrößertes Bild mit Raster und roten Kreisen um jeden Kandidaten und
gibt die Kandidaten als Pixelkoordinaten (Satellitenbild) aus.
"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sid, x0, y0, x1, y1, K, out = sys.argv[1], *map(int, sys.argv[2:7]), sys.argv[7]
T = int(sys.argv[8]) if len(sys.argv) > 8 else 28
im = Image.open(os.path.join(HERE, 'satellit', f'{sid}.jpg')).convert('L').crop((x0, y0, x1, y1))
bg = im.filter(ImageFilter.MedianFilter(9))
w, h = im.size
a, b = im.load(), bg.load()
pts = []
seen = set()
for y in range(2, h - 2):
    for x in range(2, w - 2):
        if (x, y) in seen or b[x, y] > 70:  # nur auf dunklem Wasser
            continue
        if a[x, y] - b[x, y] < T:
            continue
        # Blob einsammeln
        stack, blob = [(x, y)], []
        while stack:
            p = stack.pop()
            if p in seen:
                continue
            seen.add(p)
            px, py = p
            if 0 <= px < w and 0 <= py < h and a[px, py] - b[px, py] >= T * 0.6:
                blob.append(p)
                stack += [(px + 1, py), (px - 1, py), (px, py + 1), (px, py - 1)]
        if 1 <= len(blob) <= 12:
            cx = sum(p[0] for p in blob) / len(blob)
            cy = sum(p[1] for p in blob) / len(blob)
            pts.append((round(cx + x0, 1), round(cy + y0, 1)))
big = Image.open(os.path.join(HERE, 'satellit', f'{sid}.jpg')).convert('RGB').crop((x0, y0, x1, y1)).resize((w * K, h * K), Image.LANCZOS)
d = ImageDraw.Draw(big)
step = 20
for gx in range((x0 // step + 1) * step, x1, step):
    X = (gx - x0) * K
    d.line([(X, 0), (X, h * K)], fill=(255, 255, 0) if gx % 100 == 0 else (90, 90, 0), width=1)
    if gx % 100 == 0:
        d.text((X + 2, 2), str(gx), fill=(255, 255, 0))
for gy in range((y0 // step + 1) * step, y1, step):
    Y = (gy - y0) * K
    d.line([(0, Y), (w * K, Y)], fill=(0, 255, 255) if gy % 100 == 0 else (0, 90, 90), width=1)
    if gy % 100 == 0:
        d.text((2, Y + 2), str(gy), fill=(0, 255, 255))
for px, py in pts:
    X, Y = (px - x0) * K, (py - y0) * K
    d.ellipse((X - 5, Y - 5, X + 5, Y + 5), outline=(255, 40, 40), width=2)
big.save(out)
print(json.dumps(pts))
print(len(pts), 'Kandidaten', file=sys.stderr)
