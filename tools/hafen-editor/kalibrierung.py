#!/usr/bin/env python3
"""Kalibrierung der Dalben-Suche (punkte.py) an von Hand bestätigten Referenzreihen.

  kalibrierung.py [kontrast …]

Für jede Referenz (Bildquelle, Ausschnitt, Reihen mit erster/letzter Dalbe und Anzahl)
zählt das Skript, wie viele Dalben jeder Reihe gefunden werden (Trefferquote), wie viele
Punkte außerhalb aller Reihen liegen (Fehlalarme) und ob die Reihensuche die Reihe mit
passender Länge wiederfindet. Die Bilder müssen vorher mit satellit.py/luftbild.py geholt sein.
"""
import json, math, os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from punkte import finde, reihen, HERE

REFERENZ = [
    {
        'bild': 'lemkenhafen-z19', 'box': (380, 260, 1400, 1000),
        'hinweis': 'Esri Zoom 19, Winter, Becken leer',
        'reihen': {
            'Kai West': [(454, 637), (530, 886), 16],
            'Steg West': [(509, 566), (592, 849), 16],
            'Steg Ost': [(668, 550), (746, 816), 15],
            'Mittelmole West': [(751, 559), (836, 869), 16],
            'Kai Süd': [(558, 896), (778, 922), 14],
            'Mittelmole Ost': [(967, 557), (1027, 785), 11],
            'Ostbecken Mitte': [(1217, 515), (1087, 935), 19],
            'Ostbecken Nord': [(998, 506), (1158, 366), 13],
        },
    },
    {
        'bild': 'timmendorf-z19-dop', 'box': (380, 380, 1480, 1000),
        'hinweis': 'DOP20 M-V, Sommer, gebogene Reihe an der Nordmole',
        # gebogene Reihe als Polygonzug, Anzahl aus 4,7 m Abstand
        'reihen': {
            'Nordmole': [[(489, 844), (552, 790), (612, 736), (674, 683), (757, 618), (852, 570), (952, 538), (1060, 527)], 26],
        },
    },
]


def abstand_zu_linie(p, linie):
    best = 1e9
    for a, b in zip(linie, linie[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)))
        best = min(best, math.dist(p, (a[0] + t * dx, a[1] + t * dy)))
    return best


def pruefe(kontrast):
    gesamt_soll = gesamt_treffer = gesamt_fehl = 0
    zeilen = []
    for ref in REFERENZ:
        meta = json.load(open(os.path.join(HERE, 'satellit', f"{ref['bild']}.json")))
        mpp = meta['metersPerPixel']
        x0, y0, x1, y1 = ref['box']
        gray = Image.open(os.path.join(HERE, 'satellit', f"{ref['bild']}.jpg")).convert('L').crop(ref['box'])
        pts = [(x + x0, y + y0) for x, y, _ in finde(gray, mpp, kontrast)]
        rs = reihen([(x, y, 0) for x, y in pts], mpp)
        tol = 0.8 / mpp
        zugeordnet = set()
        for name, r in ref['reihen'].items():
            linie, n = (r[0], r[1]) if len(r) == 2 else ([r[0], r[1]], r[2])
            treffer = [p for p in pts if abstand_zu_linie(p, linie) <= tol]
            zugeordnet |= set(treffer)
            # wiedergefundene Reihe: größte gefundene Reihe, deren Punkte auf dieser Linie liegen
            n_reihe = 0
            for fr in rs:
                fp = fr.get('punkte') or [fr['von'], fr['bis']]
                if sum(abstand_zu_linie(p, linie) <= tol for p in fp) >= 0.8 * len(fp):
                    n_reihe = max(n_reihe, fr['n'])
            gesamt_soll += n
            gesamt_treffer += min(n, len(treffer))
            zeilen.append(f"  {ref['bild']:22s} {name:18s} {min(n, len(treffer)):3d}/{n:<3d} Reihe n={n_reihe}")
        fehl = len([p for p in pts if p not in zugeordnet])
        gesamt_fehl += fehl
        zeilen.append(f"  {ref['bild']:22s} {'(Fehlalarme)':18s} {fehl:3d}")
    return gesamt_treffer / gesamt_soll, gesamt_fehl, zeilen


if __name__ == '__main__':
    werte = [float(v) for v in sys.argv[1:]] or [15, 20, 25, 30, 45]
    for k in werte:
        quote, fehl, zeilen = pruefe(k)
        print(f'Kontrast {k:4.0f}: Trefferquote {quote:.0%}, Fehlalarme {fehl}')
        if len(werte) == 1:
            print('\n'.join(zeilen))
