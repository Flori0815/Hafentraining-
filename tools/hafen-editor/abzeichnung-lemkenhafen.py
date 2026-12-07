# Abzeichnung Lemkenhafen (Fehmarn) – kleiner Hafen mit zwei Becken, Satellitenbild lemkenhafen-z18 (0,35 m/px, Winteraufnahme)
from abzeichnen import Hafen
h = Hafen('lemkenhafen-z18', (700, 750))
h.land([(680, 450), (1100, 450), (1100, 740), (1000, 720), (950, 690), (950, 640), (880, 632), (905, 545), (900, 520), (790, 525), (705, 630),
        (660, 640), (455, 648), (495, 862), (650, 872), (655, 880), (650, 920), (500, 920), (450, 880), (380, 650), (370, 620),
        (450, 600), (490, 590), (600, 565), (690, 520)], 'Land, Ort und Westmole')
h.mole([(660, 640), (705, 630), (750, 845), (695, 870)], 'Mittelmole')
h.mole([(930, 640), (950, 640), (950, 690), (880, 890), (790, 892), (790, 875), (855, 868), (930, 685)], 'Ostmole')
h.kai([(660, 640), (455, 648), (495, 862), (650, 872)], 'Kai Westbecken')
h.kai([(705, 630), (790, 525), (900, 520), (905, 545), (880, 632)], 'Kai Ostbecken')
h.finger((550, 655), (595, 808), label='Steg Westbecken', length=9, skip=4)
h.boxen((663, 662), (692, 850), 1, length=9, width=4, label='Mittelmole West')
h.boxen((712, 660), (748, 830), -1, length=9, width=4, label='Mittelmole Ost')
h.boxen((925, 700), (860, 860), 1, length=9, width=4, label='Ostmole innen')
h.fahrwasser([(655, 872), (697, 866), (705, 960), (650, 960)], 'Einfahrt Westbecken')
h.fahrwasser([(752, 846), (790, 872), (795, 960), (745, 960)], 'Einfahrt Ostbecken')
h.speichern('lemkenhafen', 'Lemkenhafen (Fehmarn)', crop=(340, 450, 1100, 1030))
