# Abzeichnung Lemkenhafen (Fehmarn) – Satellitenbild lemkenhafen-z19 (0,17 m/px, Winteraufnahme).
# Dalben mit punkte.py gesucht: im Westbecken klare Reihen, im Ostbecken nur teilweise.
from abzeichnen import Hafen

def c(p):  # Pixel aus der früheren Zoom-18-Abzeichnung → Zoom 19
    return (2 * p[0] - 512, 2 * p[1] - 768)

def C(pts):
    return [c(p) for p in pts]

h = Hafen('lemkenhafen-z19', c((700, 750)))
h.land(C([(680, 450), (1050, 450), (1050, 740), (1000, 720), (950, 690), (950, 640), (880, 632), (905, 545), (900, 520), (790, 525), (705, 630),
          (660, 640), (455, 648), (495, 862), (650, 872), (655, 880), (650, 920), (500, 920), (450, 880), (380, 650), (370, 620),
          (450, 600), (490, 590), (600, 565), (690, 520)]), 'Land, Ort und Westmole')
h.mole(C([(660, 640), (705, 630), (750, 845), (695, 870)]), 'Mittelmole')
h.mole(C([(930, 640), (950, 640), (950, 690), (880, 890), (790, 892), (790, 875), (855, 868), (930, 685)]), 'Ostmole')
h.kai(C([(660, 640), (455, 648), (495, 862), (650, 872)]), 'Kai Westbecken')
h.kai(C([(705, 630), (790, 525), (900, 520), (905, 545), (880, 632)]), 'Kai Ostbecken')
h.steg([(588, 542), (676, 848)], 2.5, 'Steg Westbecken')
# Westbecken: Dalbenreihen im Bild gesehen
h.reihe((454, 637), (530, 886), 16, (400, 540), (472, 925), 'Kai West')
h.reihe((509, 566), (592, 849), 16, (588, 542), (676, 848), 'Steg West')
h.reihe((683, 603), (746, 816), 12, (588, 542), (676, 848), 'Steg Ost')
h.reihe((755, 575), (830, 850), 14, (808, 512), (878, 952), 'Mittelmole West')
h.reihe((558, 896), (745, 918), 12, (478, 956), (788, 976), 'Kai Süd')
# Ostbecken: Reihe an der Mittelmole teilweise gesehen, zwei weitere Dalbenreihen ohne erkennbare Boxen
h.reihe((936, 529), (1038, 832), 17, (898, 492), (988, 922), 'Mittelmole Ost')
h.dalben([(1217, 515), (1208, 542), (1191, 597), (1181, 626), (1172, 654), (1164, 678), (1156, 700), (1148, 722), (1141, 748), (1135, 769),
          (1127, 794), (1120, 817), (1113, 841), (1107, 864), (1100, 888)], 'Dalbenreihe Beckenmitte')
h.dalben([(1158, 366), (1141, 382), (1106, 414), (1053, 461), (1038, 472), (1025, 482), (1010, 495), (998, 506)], 'Dalbenreihe Nord')
h.fahrwasser(C([(655, 872), (697, 866), (705, 960), (650, 960)]), 'Einfahrt Westbecken')
h.fahrwasser(C([(752, 846), (790, 872), (795, 960), (745, 960)]), 'Einfahrt Ostbecken')
h.speichern('lemkenhafen', 'Lemkenhafen (Fehmarn)', crop=(300, 250, 1420, 1180),
            notes='Abgezeichnet aus Esri World Imagery, Zoom 19 (0,17 m/px), Winteraufnahme. Boxenreihen aus den sichtbaren Dalben abgeleitet; im Ostbecken zwei Dalbenreihen ohne erkennbaren Zweck als Einzeldalben.')
