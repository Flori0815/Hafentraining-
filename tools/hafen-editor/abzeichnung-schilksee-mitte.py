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
E.append({'type': 'steg', 'label': 'Nordsteg', 'line': L([(337, 842), (572, 864)]), 'width': 3})
E.append({'type': 'steg', 'label': 'Mittelsteg', 'line': L([(341, 925), (600, 937)]), 'width': 3})
E.append({'type': 'steg', 'label': 'Molensteg', 'line': L([(572, 866), (620, 910), (636, 915), (675, 1020), (700, 1072), (712, 1098)]), 'width': 2.5})
fingers = [((402, 929), (420, 1088)), ((459, 932), (483, 1089)), ((521, 935), (550, 1084)), ((585, 938), (614, 1078))]
for i, (a, b) in enumerate(fingers):
    E.append({'type': 'steg', 'label': f'Steg {i + 1}', 'line': L([a, b]), 'width': 2})
# Mole (Steinschüttung) östlich des Molenstegs
E.append({'type': 'mole', 'label': 'Ostmole', 'poly': L([(590, 868), (622, 884), (645, 900), (657, 920), (667, 950), (682, 1020), (705, 1065), (714, 1098), (736, 1098), (717, 1055), (700, 1010), (682, 965), (680, 940), (667, 910), (652, 890), (630, 878), (600, 863)])})
E.append({'type': 'mole', 'label': 'Nordmole', 'poly': L([(540, 770), (556, 770), (562, 860), (548, 860)])})
# Boxenreihen: Liegeplätze quer zu den Stegen (Bug zum Steg), Dalben außen
def boxen(a, b, side, count, length=10, width=4.2, label=''):
    E.append({'type': 'boxen', 'label': label, 'pier': L([a, b]), 'side': side, 'count': count, 'length': length, 'width': width})
boxen((345, 848), (566, 869), 1, 36, 11, label='Nordsteg Süd')
boxen((345, 922), (598, 934), -1, 40, 11, label='Mittelsteg Nord')
for i, (a, b) in enumerate(fingers):
    dx, dy = b[0] - a[0], b[1] - a[1]; s = 8 / math.hypot(dx, dy)
    a2 = (a[0] + dx * s, a[1] + dy * s)
    cnt = int(math.hypot(dx, dy) * mpp / 4.3) - 2
    boxen(a2, b, 1, cnt, 10, label=f'Steg {i + 1} West')
    boxen(a2, b, -1, cnt, 10, label=f'Steg {i + 1} Ost')
boxen((343, 935), (360, 1085), -1, 22, 10, label='Kai West')
boxen((641, 940), (706, 1090), 1, 28, 9, label='Molensteg innen')
# Fahrwasser (Gassen) und Einfahrt
E.append({'type': 'fahrwasser', 'label': 'Gasse an der Mole', 'poly': L([(615, 940), (628, 925), (640, 965), (660, 1030), (680, 1098), (628, 1098), (622, 1080)])})
E.append({'type': 'fahrwasser', 'label': 'Gasse Nord', 'poly': L([(345, 870), (566, 890), (606, 905), (345, 898)])})
h = {
    'id': 'schilksee-mitte', 'name': 'Kiel-Schilksee, mittleres Becken',
    'origin': {'lat': round(lat, 7), 'lon': round(lon, 7)},
    'satellite': {'id': 'schilksee-z17', 'originPx': [ox, oy], 'crop': [280, 690, 790, 1110]},
    'notes': 'Abgezeichnet aus Esri World Imagery (Zoom 17, 0,69 m/px). Dalben und Boxenbreiten geschätzt – im Bild nicht sichtbar.',
    'elements': E,
}
json.dump(h, open(HERE + '/haefen/schilksee-mitte.json', 'w'), indent=1, ensure_ascii=False)
print(len(E), 'Elemente', h['origin'])
