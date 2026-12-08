#!/usr/bin/env python3
"""Dalben-Suche: kleine, freistehende helle Punkte auf Wasser finden und zu Reihen ordnen.

  punkte.py <sat-id> x0 y0 x1 y1 <faktor> <out.png> [--kontrast 20] [--dunkel] [--reihen]

Erkennung (kalibriert an DOP20 Timmendorf und Esri Zoom 19 Lemkenhafen):
  * Spitze: Pixel ist das hellste in seiner 5×5-Umgebung und liegt mindestens `kontrast`
    über dem Hintergrund (Median 15×15, in dem ein Dalben verschwindet).
  * Fleck: zusammenhängende Pixel über der halben Höhe (Hintergrund + Kontrast/2), 1–0,8 m² groß.
  * Freistehend: Ring 4–7 Pixel um die Spitze ist ruhiges Wasser – kein Ringpixel über
    40 % der Spitzenhöhe, Streuung im Ring klein. Das verwirft Steinschüttung, Bootskanten, Gischt.
  * Wasser: Hintergrund dunkler als 120.
--dunkel sucht dunkle Punkte auf hellerem Wasser (Schatten, helle Flachwasserstellen).
--reihen ordnet die Punkte zu geraden Reihen mit gleichmäßigem Abstand und gibt sie aus.

Ausgabe: Bild mit Raster, gefundenen Punkten (rot) und Reihen (gelb); auf stdout JSON
{"punkte": [[x, y], …], "reihen": [{"von": [x, y], "bis": [x, y], "n": …, "abstand_m": …}, …]}.
"""
import argparse, json, math, os, sys
from PIL import Image, ImageDraw, ImageFilter, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))


def finde(gray, mpp, kontrast=20, wasser_max=120):
    """Gibt Liste von (x, y, kontrast) im Koordinatensystem von `gray` zurück."""
    w, h = gray.size
    bg = gray.filter(ImageFilter.MedianFilter(15))
    mx = gray.filter(ImageFilter.MaxFilter(5))
    a, b, m = gray.load(), bg.load(), mx.load()
    max_px = max(4, int(0.8 / (mpp * mpp)))  # Fleck höchstens ~0,8 m²
    ring = [(dx, dy) for dx in range(-7, 8) for dy in range(-7, 8) if 4 <= max(abs(dx), abs(dy))]
    out = []
    for y in range(8, h - 8):
        for x in range(8, w - 8):
            v = a[x, y]
            if v != m[x, y] or b[x, y] > wasser_max:
                continue
            k = v - b[x, y]
            if k < kontrast:
                continue
            # Ring: ruhig und deutlich dunkler als die Spitze
            rv = [a[x + dx, y + dy] for dx, dy in ring]
            rmed = sorted(rv)[len(rv) // 2]
            if max(rv) - rmed > 0.4 * k:
                continue
            mean = sum(rv) / len(rv)
            if math.sqrt(sum((r - mean) ** 2 for r in rv) / len(rv)) > max(6, 0.12 * k):
                continue
            # Fleck über halber Höhe
            half = rmed + k / 2
            blob = 0
            for dx in range(-3, 4):
                for dy in range(-3, 4):
                    if a[x + dx, y + dy] >= half:
                        blob += 1
            if blob > max_px:
                continue
            out.append((x, y, k))
    # Doppelte Spitzen (gleich hell nebeneinander) zusammenfassen
    out.sort(key=lambda p: -p[2])
    keep = []
    for p in out:
        if all((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 > 9 for q in keep):
            keep.append(p)
    return keep


def reihen(pts, mpp, min_n=4, abstand=(2.5, 7.0), tol_m=0.6):
    """Gerade Reihen mit gleichmäßigem Abstand: gierig, längste zuerst."""
    P = [(p[0], p[1]) for p in pts]
    lo, hi = abstand[0] / mpp, abstand[1] / mpp
    tol = tol_m / mpp
    frei = set(range(len(P)))
    found = []
    while True:
        best = None
        for i in frei:
            for j in frei:
                if j <= i:
                    continue
                d = math.dist(P[i], P[j])
                if not lo <= d <= hi:
                    continue
                u = ((P[j][0] - P[i][0]) / d, (P[j][1] - P[i][1]) / d)
                # Punkte nahe der Geraden, nach Lage entlang sortiert
                on = []
                for k in frei:
                    vx, vy = P[k][0] - P[i][0], P[k][1] - P[i][1]
                    if abs(vx * u[1] - vy * u[0]) <= tol:
                        on.append((vx * u[0] + vy * u[1], k))
                on.sort()
                # zusammenhängende Kette um i mit Lücken höchstens 2,5 Abstände
                ts = [t for t, _ in on]
                i0 = ts.index(0.0) if 0.0 in ts else min(range(len(ts)), key=lambda q: abs(ts[q]))
                a = b = i0
                while a > 0 and ts[a] - ts[a - 1] <= 2.5 * d:
                    a -= 1
                while b < len(ts) - 1 and ts[b + 1] - ts[b] <= 2.5 * d:
                    b += 1
                chain = on[a:b + 1]
                if len(chain) < min_n:
                    continue
                gaps = sorted(chain[q + 1][0] - chain[q][0] for q in range(len(chain) - 1))
                g = gaps[len(gaps) // 2]
                if not lo <= g <= hi:
                    continue
                # Gleichmäßigkeit: jede Lücke ≈ ganzzahliges Vielfaches des Abstands
                if any(abs(x / g - round(x / g)) > 0.3 for x in gaps):
                    continue
                score = len(chain)
                if not best or score > best[0]:
                    best = (score, chain, g)
        if not best:
            break
        _, chain, g = best
        idx = [k for _, k in chain]
        # Kette an beiden Enden verlängern, solange der nächste Punkt im Takt liegt und die
        # Richtung sich nur langsam ändert (gebogene Reihen entlang einer Mole)
        frei_k = frei - set(idx)
        for ende in (0, 1):
            while True:
                seq = idx if ende else idx[::-1]
                q = P[seq[-1]]
                p = P[seq[-min(4, len(seq))]]
                du = (q[0] - p[0], q[1] - p[1])
                lu = math.hypot(*du)
                u2 = (du[0] / lu, du[1] / lu)
                kand = None
                for k in frei_k:
                    v = (P[k][0] - q[0], P[k][1] - q[1])
                    t = v[0] * u2[0] + v[1] * u2[1]  # Weg entlang der Reihe
                    steps = round(t / g)
                    if not 1 <= steps <= 3 or abs(t / g - steps) > 0.3:
                        continue
                    seitlich = abs(v[0] * u2[1] - v[1] * u2[0])
                    if seitlich > tol + 0.03 * g * steps * steps:  # sanfte Krümmung erlaubt
                        continue
                    if not kand or t < kand[0]:
                        kand = (t, k)
                if not kand:
                    break
                frei_k.discard(kand[1])
                if ende:
                    idx.append(kand[1])
                else:
                    idx.insert(0, kand[1])
        # gerade oder gebogen?
        gerade = all(abs((P[k][0] - P[idx[0]][0]) * (P[idx[-1]][1] - P[idx[0]][1]) - (P[k][1] - P[idx[0]][1]) * (P[idx[-1]][0] - P[idx[0]][0]))
                     / math.dist(P[idx[0]], P[idx[-1]]) <= tol for k in idx)
        if not gerade:
            lang = sum(math.dist(P[idx[q]], P[idx[q + 1]]) for q in range(len(idx) - 1))
            found.append({'punkte': [P[k] for k in idx], 'n': round(lang / g) + 1, 'gesehen': len(idx),
                          'abstand_m': round(g * mpp, 2), 'gebogen': True})
            frei -= set(idx)
            continue
        # Gerade durch alle Punkte der Kette (Hauptachse)
        xs = [P[k][0] for k in idx]
        ys = [P[k][1] for k in idx]
        cx, cy = sum(xs) / len(xs), sum(ys) / len(ys)
        sxx = sum((x - cx) ** 2 for x in xs)
        syy = sum((y - cy) ** 2 for y in ys)
        sxy = sum((x - cx) * (y - cy) for x, y in zip(xs, ys))
        ang = 0.5 * math.atan2(2 * sxy, sxx - syy)
        u = (math.cos(ang), math.sin(ang))
        ts = sorted((x - cx) * u[0] + (y - cy) * u[1] for x, y in zip(xs, ys))
        von = (round(cx + u[0] * ts[0], 1), round(cy + u[1] * ts[0], 1))
        bis = (round(cx + u[0] * ts[-1], 1), round(cy + u[1] * ts[-1], 1))
        n = round((ts[-1] - ts[0]) / g) + 1
        found.append({'von': von, 'bis': bis, 'n': n, 'gesehen': len(idx), 'abstand_m': round(g * mpp, 2)})
        frei -= set(idx)
    return found


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('sid')
    ap.add_argument('box', type=int, nargs=4)
    ap.add_argument('faktor', type=int)
    ap.add_argument('out')
    ap.add_argument('--kontrast', type=float, default=20)
    ap.add_argument('--dunkel', action='store_true')
    ap.add_argument('--reihen', action='store_true')
    o = ap.parse_args()
    x0, y0, x1, y1 = o.box
    meta = json.load(open(os.path.join(HERE, 'satellit', f'{o.sid}.json')))
    mpp = meta['metersPerPixel']
    src = Image.open(os.path.join(HERE, 'satellit', f'{o.sid}.jpg')).convert('RGB')
    gray = src.convert('L').crop((x0, y0, x1, y1))
    if o.dunkel:
        gray = ImageOps.invert(gray)
    pts = [(x + x0, y + y0, k) for x, y, k in finde(gray, mpp, o.kontrast, 255 - 60 if o.dunkel else 120)]
    rs = reihen(pts, mpp) if o.reihen else []
    K = o.faktor
    w, h = x1 - x0, y1 - y0
    big = src.crop((x0, y0, x1, y1)).resize((w * K, h * K), Image.LANCZOS)
    d = ImageDraw.Draw(big)
    for gx in range((x0 // 20 + 1) * 20, x1, 20):
        X = (gx - x0) * K
        d.line([(X, 0), (X, h * K)], fill=(255, 255, 0) if gx % 100 == 0 else (90, 90, 0))
        if gx % 100 == 0:
            d.text((X + 2, 2), str(gx), fill=(255, 255, 0))
    for gy in range((y0 // 20 + 1) * 20, y1, 20):
        Y = (gy - y0) * K
        d.line([(0, Y), (w * K, Y)], fill=(0, 255, 255) if gy % 100 == 0 else (0, 90, 90))
        if gy % 100 == 0:
            d.text((2, Y + 2), str(gy), fill=(0, 255, 255))
    for r in rs:
        linie = r['punkte'] if r.get('gebogen') else [r['von'], r['bis']]
        d.line([((x - x0) * K, (y - y0) * K) for x, y in linie], fill=(255, 220, 0), width=2)
    for x, y, _ in pts:
        X, Y = (x - x0) * K, (y - y0) * K
        d.ellipse((X - 5, Y - 5, X + 5, Y + 5), outline=(255, 40, 40), width=2)
    big.save(o.out)
    print(json.dumps({'punkte': [[x, y] for x, y, _ in pts], 'reihen': rs}))
    print(len(pts), 'Punkte,', len(rs), 'Reihen', file=sys.stderr)


if __name__ == '__main__':
    main()
