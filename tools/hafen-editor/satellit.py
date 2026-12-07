#!/usr/bin/env python3
"""Satellitenbild (Esri World Imagery) für einen Hafen laden und zusammensetzen.

  python3 tools/hafen-editor/satellit.py <id> <breite> <länge> <zoom> [<halbe Breite in Kacheln>] [<halbe Höhe>]

Schreibt tools/hafen-editor/satellit/<id>.jpg und <id>.json (Ausschnitt in Web-Mercator,
Mittelpunkt, Meter pro Pixel). Kacheln werden zwischengespeichert (tools/hafen-editor/.kacheln).
Quelle: Esri, Maxar, Earthstar Geographics und die GIS-Nutzergemeinschaft.
"""
import json, math, os, subprocess, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, '.kacheln')
URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'

def tile_xy(lat, lon, z):
    n = 2 ** z
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y

def get(z, x, y):
    p = os.path.join(CACHE, str(z), str(x), f'{y}.jpg')
    if not os.path.exists(p) or os.path.getsize(p) < 100:
        os.makedirs(os.path.dirname(p), exist_ok=True)
        subprocess.run(['curl', '-sf', '--max-time', '30', '-o', p, URL.format(z=z, x=x, y=y)], check=True)
    return Image.open(p).convert('RGB')

def main():
    hid, lat, lon, z = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), int(sys.argv[4])
    hx = int(sys.argv[5]) if len(sys.argv) > 5 else 2
    hy = int(sys.argv[6]) if len(sys.argv) > 6 else hx
    cx, cy = tile_xy(lat, lon, z)
    x0, y0 = int(cx) - hx, int(cy) - hy
    nx, ny = 2 * hx + 1, 2 * hy + 1
    img = Image.new('RGB', (nx * 256, ny * 256))
    for i in range(nx):
        for j in range(ny):
            img.paste(get(z, x0 + i, y0 + j), (i * 256, j * 256))
    out = os.path.join(HERE, 'satellit')
    os.makedirs(out, exist_ok=True)
    img.save(os.path.join(out, f'{hid}.jpg'), quality=90)
    mpp = 156543.03392 * math.cos(math.radians(lat)) / 2 ** z
    meta = {
        'id': hid, 'zoom': z, 'tile0': [x0, y0], 'tiles': [nx, ny], 'size': [nx * 256, ny * 256],
        'center': {'lat': lat, 'lon': lon},
        # Pixel des Mittelpunkts im Bild
        'centerPx': [(cx - x0) * 256, (cy - y0) * 256],
        'metersPerPixel': mpp,
        'attribution': 'Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    }
    with open(os.path.join(out, f'{hid}.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    print(json.dumps(meta))

main()
