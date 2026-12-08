#!/usr/bin/env python3
"""Zwei Bilder desselben Ausschnitts gegeneinander ausrichten (z. B. Esri-Satellitenbild → amtliches Luftbild).

  ausrichten.py <von-id> <nach-id> [x0 y0 x1 y1]

Esri-Bilder sind nicht überall sauber entzerrt; im amtlichen DOP20 liegen Molen und Stege
lagerichtig. Das Skript vergleicht Kantenbilder in vielen kleinen Ausschnitten (Kreuzkorrelation),
misst je Ausschnitt den Versatz und passt eine affine Abbildung an (robust, Ausreißer werden
verworfen). Ergebnis: satellit/<von-id>--<nach-id>.json mit der Matrix, die Pixel im von-Bild
auf Pixel im nach-Bild abbildet, und den Restfehlern. `Hafen(..., quelle=<datei>)` wendet sie an.
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))


def kanten(path, box):
    g = Image.open(path).convert('L').crop(box).filter(ImageFilter.GaussianBlur(1.2))
    a = np.asarray(g, dtype=np.float32)
    gx = np.zeros_like(a)
    gy = np.zeros_like(a)
    gx[:, 1:-1] = a[:, 2:] - a[:, :-2]
    gy[1:-1, :] = a[2:, :] - a[:-2, :]
    return np.hypot(gx, gy)


def ncc_versatz(t, s):
    """Lage des Musters t (h×w) im Suchfenster s (H×W): Versatz und Korrelationsgüte."""
    h, w = t.shape
    H, W = s.shape
    t = (t - t.mean()) / (t.std() + 1e-6)
    F = np.fft.rfft2(s, (H, W))
    T = np.fft.rfft2(t[::-1, ::-1], (H, W))
    num = np.fft.irfft2(F * T, (H, W))[h - 1:H, w - 1:W]
    # lokale Normierung des Suchfensters
    c1 = np.cumsum(np.cumsum(np.pad(s, ((1, 0), (1, 0))), 0), 1)
    c2 = np.cumsum(np.cumsum(np.pad(s * s, ((1, 0), (1, 0))), 0), 1)
    box = lambda c: c[h:, w:] - c[:-h, w:] - c[h:, :-w] + c[:-h, :-w]
    n = h * w
    var = box(c2) - box(c1) ** 2 / n
    r = num / np.sqrt(np.maximum(var, 1e-6) * n)
    iy, ix = np.unravel_index(np.argmax(r), r.shape)
    return ix, iy, float(r[iy, ix])


def main():
    von, nach = sys.argv[1], sys.argv[2]
    meta = json.load(open(os.path.join(HERE, 'satellit', f'{von}.json')))
    box = tuple(map(int, sys.argv[3:7])) if len(sys.argv) >= 7 else (0, 0, *meta['size'])
    A = kanten(os.path.join(HERE, 'satellit', f'{von}.jpg'), box)
    B = kanten(os.path.join(HERE, 'satellit', f'{nach}.jpg'), box)
    P, S, STEP = 48, 40, 40  # halbe Mustergröße, Suchradius, Raster
    paare = []
    H, W = A.shape
    for cy in range(P + S, H - P - S, STEP):
        for cx in range(P + S, W - P - S, STEP):
            t = A[cy - P:cy + P, cx - P:cx + P]
            if t.std() < 6:  # kaum Struktur (freies Wasser)
                continue
            s = B[cy - P - S:cy + P + S, cx - P - S:cx + P + S]
            ix, iy, q = ncc_versatz(t, s)
            if q < 0.45 or ix in (0, 2 * S) or iy in (0, 2 * S):
                continue
            paare.append((cx + box[0], cy + box[1], cx + box[0] + ix - S, cy + box[1] + iy - S, q))
    if len(paare) < 6:
        sys.exit(f'zu wenige Passpunkte ({len(paare)})')
    X = np.array([[p[0], p[1], 1] for p in paare], dtype=float)
    Y = np.array([[p[2], p[3]] for p in paare], dtype=float)
    # robust: RANSAC über affine Abbildungen aus je 3 Paaren, dann Ausgleich über alle Inlier
    rng = np.random.default_rng(1)
    best = None
    for _ in range(2000):
        idx = rng.choice(len(paare), 3, replace=False)
        try:
            M = np.linalg.solve(X[idx], Y[idx])
        except np.linalg.LinAlgError:
            continue
        res = np.linalg.norm(X @ M - Y, axis=1)
        inl = res < 3.0
        if best is None or inl.sum() > best.sum():
            best = inl
    M, *_ = np.linalg.lstsq(X[best], Y[best], rcond=None)
    res = np.linalg.norm(X[best] @ M - Y[best], axis=1)
    roh = np.linalg.norm(Y - X[:, :2], axis=1)
    mpp = meta['metersPerPixel']
    out = {
        'von': von, 'nach': nach,
        'matrix': [[round(float(v), 6) for v in row] for row in M.T],  # [[a, b, c], [d, e, f]]: x' = a·x + b·y + c
        'passpunkte': int(best.sum()), 'verworfen': int((~best).sum()),
        'versatz_vorher_m': {'mittel': round(float(roh.mean() * mpp), 2), 'max': round(float(roh.max() * mpp), 2)},
        'rest_m': {'mittel': round(float(res.mean() * mpp), 2), 'max': round(float(res.max() * mpp), 2)},
    }
    json.dump(out, open(os.path.join(HERE, 'satellit', f'{von}--{nach}.json'), 'w'), indent=1)
    print(json.dumps(out, ensure_ascii=False))


if __name__ == '__main__':
    main()
