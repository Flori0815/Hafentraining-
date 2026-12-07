#!/usr/bin/env python3
"""Hilfsmittel zum Abzeichnen: Ausschnitt eines Satellitenbilds vergrößert mit Pixelraster.
  python3 raster.py <satellit-id> <x0> <y0> <x1> <y1> <faktor> <schritt> <ausgabe.png>"""
import os, sys
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__))
sid, x0, y0, x1, y1, k, step, out = sys.argv[1], *map(int, sys.argv[2:8]), sys.argv[8]
img = Image.open(os.path.join(HERE, 'satellit', f'{sid}.jpg')).crop((x0, y0, x1, y1))
img = img.resize(((x1 - x0) * k, (y1 - y0) * k), Image.LANCZOS)
d = ImageDraw.Draw(img)
for x in range((x0 // step + 1) * step, x1, step):
    X = (x - x0) * k
    d.line([(X, 0), (X, img.height)], fill=(255, 255, 0), width=1)
    d.text((X + 2, 2), str(x), fill=(255, 255, 0))
for y in range((y0 // step + 1) * step, y1, step):
    Y = (y - y0) * k
    d.line([(0, Y), (img.width, Y)], fill=(0, 255, 255), width=1)
    d.text((2, Y + 2), str(y), fill=(0, 255, 255))
img.save(out)
