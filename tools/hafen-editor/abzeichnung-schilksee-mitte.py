# Abzeichnung Schilksee Mitte (erzeugt haefen/schilksee-mitte.json): python3 tools/hafen-editor/abzeichnung-schilksee-mitte.py
# – Koordinaten in Pixeln des Satellitenbilds schilksee-z17 (0,695 m/px)
import json, math, os
HERE = os.path.dirname(os.path.abspath(__file__))
meta = json.load(open(HERE + '/satellit/schilksee-z17.json'))
mpp = meta['metersPerPixel']; ox, oy = 520, 965  # Ursprung (Pixel)
z = meta['zoom']; n = 2 ** z
tx = meta['tile0'][0] + ox / 256; ty = meta['tile0'][1] + oy / 256
lon = tx / n * 360 - 180; lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * ty / n))))
m = lambda p: [round((p[0] - ox) * mpp, 2), round(-(p[1] - oy) * mpp, 2)]
L = lambda pts: [m(p) for p in pts]
E = []
# Land und Kaikanten
E.append({'type': 'land', 'label': 'Kai West / Parkplatz', 'poly': L([(290, 836), (337, 836), (341, 924), (362, 1098), (290, 1098)])})
E.append({'type': 'kaimauer', 'line': L([(337, 836), (341, 924), (362, 1098)])})
E.append({'type': 'strand', 'label': 'Strand', 'poly': L([(290, 700), (360, 700), (352, 820), (337, 834), (290, 834)])})
# Stege
E.append({'type': 'steg', 'label': 'Nordsteg', 'line': L([(337, 842), (567, 846)]), 'width': 3})
E.append({'type': 'steg', 'label': 'Mittelsteg', 'line': L([(341, 925), (600, 937)]), 'width': 3})
E.append({'type': 'steg', 'label': 'Molensteg', 'line': L([(567, 846), (633, 916), (690, 1062), (713, 1098)]), 'width': 2.5})
fingers = [((402, 929), (420, 1088)), ((459, 932), (483, 1089)), ((521, 935), (550, 1084)), ((585, 938), (614, 1078))]
for i, (a, b) in enumerate(fingers):
    E.append({'type': 'steg', 'label': f'Steg {i + 1}', 'line': L([a, b]), 'width': 2})
# Mole (Steinschüttung) östlich des Molenstegs
E.append({'type': 'mole', 'label': 'Ostmole', 'poly': L([(575, 856), (640, 912), (697, 1058), (718, 1098), (746, 1098), (712, 1040), (687, 973), (642, 884), (582, 852)])})
E.append({'type': 'mole', 'label': 'Nordmole', 'poly': L([(546, 772), (556, 772), (562, 838), (550, 838)])})
# Boxenreihen: Liegeplätze quer zu den Stegen (Bug zum Steg), Dalben außen
def boxen(a, b, side, count, length=10, width=4.2, label=''):
    E.append({'type': 'boxen', 'label': label, 'pier': L([a, b]), 'side': side, 'count': count, 'length': length, 'width': width})
boxen((345, 846), (563, 850), 1, 36, 11, label='Nordsteg Süd')
boxen((345, 922), (598, 934), -1, 40, 11, label='Mittelsteg Nord')
for i, (a, b) in enumerate(fingers):
    dx, dy = b[0] - a[0], b[1] - a[1]; s = 8 / math.hypot(dx, dy)
    a2 = (a[0] + dx * s, a[1] + dy * s)
    cnt = int(math.hypot(dx, dy) * mpp / 4.3) - 2
    boxen(a2, b, 1, cnt, 10, label=f'Steg {i + 1} West')
    boxen(a2, b, -1, cnt, 10, label=f'Steg {i + 1} Ost')
boxen((343, 935), (360, 1085), -1, 22, 10, label='Kai West')
# Fahrwasser (Gassen) und Einfahrt
E.append({'type': 'fahrwasser', 'label': 'Gasse an der Mole', 'poly': L([(612, 945), (632, 925), (684, 1062), (700, 1098), (628, 1098), (622, 1080)])})
E.append({'type': 'fahrwasser', 'label': 'Gasse Nord', 'poly': L([(345, 870), (565, 874), (606, 897), (345, 898)])})
h = {
    'id': 'schilksee-mitte', 'name': 'Kiel-Schilksee, mittleres Becken',
    'origin': {'lat': round(lat, 7), 'lon': round(lon, 7)},
    'satellite': {'id': 'schilksee-z17', 'originPx': [ox, oy], 'crop': [280, 690, 790, 1110]},
    'notes': 'Abgezeichnet aus Esri World Imagery (Zoom 17, 0,69 m/px). Dalben und Boxenbreiten geschätzt – im Bild nicht sichtbar.',
    'elements': E,
}
json.dump(h, open(HERE + '/haefen/schilksee-mitte.json', 'w'), indent=1, ensure_ascii=False)
print(len(E), 'Elemente', h['origin'])
