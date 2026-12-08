# Abzeichnung Lemkenhafen (Fehmarn) im amtlichen Luftbild lemkenhafen-z19-dop (DOP20 SH, 0,17 m/px-Raster).
# Kanten (Kai, Molen, Steg) im DOP gemessen. Dalbenreihen aus dem Esri-Winterbild (lemkenhafen-z19, Becken leer,
# punkte.py) und mit der Ausrichtung aus ausrichten.py ins DOP übertragen (Restfehler im Mittel 0,24 m).
# Sommerbild: Boote liegen in allen Reihen, im Ostbecken an der Ostmole mit langen Leinen zur Dalbenreihe in der Mitte.
import json, os
from abzeichnen import Hafen, HERE

A = json.load(open(os.path.join(HERE, 'satellit', 'lemkenhafen-z19--lemkenhafen-z19-dop.json')))['matrix']


def E(p):  # Esri-Pixel → DOP-Pixel
    return (A[0][0] * p[0] + A[0][1] * p[1] + A[0][2], A[1][0] * p[0] + A[1][1] * p[1] + A[1][2])


h = Hafen('lemkenhafen-z19-dop', (940, 1000))

# Kanten im DOP
KAI_W = [(388, 547), (475, 960)]
KAI_S = [(477, 962), (780, 978)]
KAI_N_W = [(388, 547), (823, 545)]
MOLE_W = [(823, 545), (925, 895)]           # Westkante Mittelmole
MOLE_O = [(890, 540), (975, 840)]           # Ostkante Mittelmole
KAI_NW = [(880, 495), (1152, 277)]          # Nordwestkai Ostbecken
OSTWAND = [(1315, 510), (1230, 840), (1197, 977)]
STEG = [(596, 547), (686, 857)]

h.land([(220, 480), (300, 430), (480, 420), (700, 370), (880, 280), (880, 250), (1152, 250), (1152, 277), (880, 495), (890, 540),
        (975, 840), (995, 895), (1000, 925), (930, 979), (885, 979), (880, 944), (925, 895), (823, 545), (388, 547), (475, 960),
        (477, 962), (780, 978), (810, 985), (810, 1030), (790, 1060), (710, 1070), (570, 1065), (480, 1050), (430, 1010), (380, 960),
        (335, 890), (300, 810), (275, 730), (255, 640), (240, 570)], 'Land, Ort, Westbecken und Mittelmole')
h.land([(1152, 250), (1400, 250), (1400, 690), (1345, 690), (1310, 760), (1270, 880), (1240, 1000), (1240, 1022), (1065, 1020), (1060, 1000), (1062, 985), (1197, 985), (1197, 977),
        (1230, 840), (1315, 510), (1240, 495), (1285, 345), (1152, 277)], 'Land Ost und Ostmole')
h.kai(KAI_N_W + [], 'Kai Nord Westbecken')
h.kai([(388, 547), (475, 960), (477, 962), (780, 978)], 'Kai West und Süd')
h.kai(MOLE_W, 'Mittelmole West')
h.kai(MOLE_O, 'Mittelmole Ost')
h.kai(KAI_NW + [(1285, 345)], 'Kai Nord Ostbecken')
h.kai(OSTWAND, 'Ostmole innen')
h.steg(STEG, 2.2, 'Steg Westbecken')

# Westbecken
h.reihe(E((454, 637)), E((530, 886)), 16, *KAI_W, 'Kai West')
h.reihe(E((509, 566)), E((592, 849)), 16, *STEG, 'Steg West')
h.reihe(E((668, 550)), E((746, 816)), 15, *STEG, 'Steg Ost')
h.reihe(E((751, 559)), E((836, 869)), 16, *MOLE_W, 'Mittelmole West')
h.reihe(E((558, 896)), E((778, 922)), 14, *KAI_S, 'Kai Süd')
# Ostbecken
h.reihe(E((967, 557)), E((1027, 785)), 11, *MOLE_O, 'Mittelmole Ost')
h.reihe(E((1217, 515)), E((1087, 935)), 19, OSTWAND[0], OSTWAND[2], 'Ostmole')
h.reihe(E((998, 506)), E((1158, 366)), 13, *KAI_NW, 'Kai Nordwest')

h.fahrwasser([(812, 985), (880, 950), (885, 1070), (812, 1070)], 'Einfahrt Westbecken')
h.fahrwasser([(1000, 925), (1062, 985), (1060, 1070), (990, 1070)], 'Einfahrt Ostbecken')
h.speichern('lemkenhafen', 'Lemkenhafen (Fehmarn)', crop=(300, 250, 1400, 1120),
            notes='Kanten aus DOP20 (© GeoBasis-DE/LVermGeo SH, CC BY 4.0) gemessen; Dalbenreihen aus Esri-Winterbild (Zoom 19) '
                  'erkannt und affin ins DOP übertragen. Im Ostbecken liegen die Boote an der Ostmole mit langen Leinen zur Dalbenreihe.')
