"""Gemeinsame Bausteine zum Abzeichnen eines Hafens aus Satellitenbild-Pixeln.

    from abzeichnen import Hafen
    h = Hafen('satellit-id', ursprung_px=(x, y))
    h.land([(x, y), ...]); h.steg([(x, y), (x, y)], 2.5, 'Steg 1'); h.finger(a, b, n=None)
    h.speichern('hafen-id', 'Name', crop=(x0, y0, x1, y1), notes='…')

Alle Eingaben in Pixeln des Satellitenbilds, gespeichert wird in Metern (x Ost, y Nord).
"""
import json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))


class Hafen:
    def __init__(self, sat_id, ursprung_px, z18=None):
        """z18=(dx, dy): Eingaben sind Pixel einer früheren Zoom-18-Abzeichnung, umgerechnet mit 2·p + (dx, dy)."""
        self.z18 = z18
        if z18:
            ursprung_px = (2 * ursprung_px[0] + z18[0], 2 * ursprung_px[1] + z18[1])
        self.sat_id = sat_id
        self.meta = json.load(open(os.path.join(HERE, 'satellit', f'{sat_id}.json')))
        self.mpp = self.meta['metersPerPixel']
        self.ox, self.oy = ursprung_px
        self.E = []

    def m(self, p):
        if self.z18:
            p = (2 * p[0] + self.z18[0], 2 * p[1] + self.z18[1])
        return [round((p[0] - self.ox) * self.mpp, 2), round(-(p[1] - self.oy) * self.mpp, 2)]

    def L(self, pts):
        return [self.m(p) for p in pts]

    def add(self, typ, label='', **kw):
        e = {'type': typ, 'label': label}
        for k, v in kw.items():
            e[k] = self.L(v) if k in ('poly', 'line', 'pier') else (self.m(v) if k == 'pos' else v)
        self.E.append(e)
        return e

    def land(self, pts, label='Land'):
        return self.add('land', label, poly=pts)

    def strand(self, pts, label='Strand'):
        return self.add('strand', label, poly=pts)

    def mole(self, pts, label='Mole'):
        return self.add('mole', label, poly=pts)

    def kai(self, pts, label='Kaimauer'):
        return self.add('kaimauer', label, line=pts)

    def steg(self, pts, width=2.5, label='Steg'):
        return self.add('steg', label, line=pts, width=width)

    def fahrwasser(self, pts, label='Fahrwasser'):
        return self.add('fahrwasser', label, poly=pts)

    def boxen(self, a, b, side, count=None, length=10, width=4.2, label='', gesehen=False, dalben=True):
        """Boxenreihe entlang a→b; side +1 = rechts in Laufrichtung (im Kartenbild), −1 = links.
        gesehen=True nur, wenn Dalben oder belegte Boxen im Bild wirklich zu erkennen sind."""
        if count is None:
            count = max(1, int(math.dist(self.m(a), self.m(b)) / width))
        return self.add('boxen', label, pier=[a, b], side=side, count=count, length=length, width=width, geschaetzt=not gesehen, **({} if dalben else {'dalben': False}))

    def finger(self, a, b, width=2, label='', length=10, both=True, skip=6, gesehen=False, dalben=True):
        """Fingersteg a→b mit Boxen auf beiden Seiten (die ersten `skip` Pixel am Hauptsteg frei)."""
        self.steg([a, b], width, label)
        dx, dy = b[0] - a[0], b[1] - a[1]
        s = skip / math.hypot(dx, dy)
        a2 = (a[0] + dx * s, a[1] + dy * s)
        self.boxen(a2, b, 1, length=length, label=f'{label} rechts', gesehen=gesehen in (True, 'beide', 'rechts'), dalben=dalben)
        if both:
            self.boxen(a2, b, -1, length=length, label=f'{label} links', gesehen=gesehen in (True, 'beide', 'links'), dalben=dalben)

    def reihe(self, d1, d2, n, a, b, label=''):
        """Boxenreihe aus einer im Bild gesehenen Dalbenreihe: erste und letzte Dalbe d1, d2, Anzahl n,
        a→b = Steg- oder Kaikante, an der die Boote mit dem Bug liegen. Seite, Länge und Breite
        werden daraus berechnet."""
        def proj(p):
            dx, dy = b[0] - a[0], b[1] - a[1]
            t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)
            return (a[0] + t * dx, a[1] + t * dy)
        p1, p2 = proj(d1), proj(d2)
        m1, m2, md = self.m(p1), self.m(p2), self.m(d1)
        L = math.hypot(m2[0] - m1[0], m2[1] - m1[1])
        u = ((m2[0] - m1[0]) / L, (m2[1] - m1[1]) / L)
        side = 1 if (md[0] - m1[0]) * u[1] - (md[1] - m1[1]) * u[0] > 0 else -1
        laenge = (math.dist(d1, p1) + math.dist(d2, p2)) / 2 * self.mpp
        return self.add('boxen', label, pier=[p1, p2], side=side, count=n - 1, length=round(laenge, 1),
                        width=round(L / (n - 1), 2), geschaetzt=False)

    def dalben(self, pts, label='Dalbe'):
        for p in pts:
            self.add('dalbe', label, pos=p, r=0.15)

    def boot(self, pos, heading, length=10, beam=3.4, label=''):
        return self.add('boot', label, pos=pos, heading=heading, length=length, beam=beam)

    def speichern(self, hid, name, crop, notes=''):
        n = 2 ** self.meta['zoom']
        tx = self.meta['tile0'][0] + self.ox / 256
        ty = self.meta['tile0'][1] + self.oy / 256
        lon = tx / n * 360 - 180
        lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * ty / n))))
        h = {
            'id': hid,
            'name': name,
            'origin': {'lat': round(lat, 7), 'lon': round(lon, 7)},
            'satellite': {'id': self.sat_id, 'originPx': [self.ox, self.oy], 'crop': list(crop)},
            'notes': notes or f"Abgezeichnet aus Esri World Imagery (Zoom {self.meta['zoom']}, {self.mpp:.2f} m/px). Dalben und Boxenbreiten geschätzt.",
            'elements': self.E,
        }
        with open(os.path.join(HERE, 'haefen', f'{hid}.json'), 'w') as f:
            json.dump(h, f, indent=1, ensure_ascii=False)
        idx_path = os.path.join(HERE, 'haefen', 'index.json')
        idx = json.load(open(idx_path)) if os.path.exists(idx_path) else []
        if hid not in idx:
            idx.append(hid)
            json.dump(idx, open(idx_path, 'w'))
        print(hid, len(self.E), 'Elemente', h['origin'])
