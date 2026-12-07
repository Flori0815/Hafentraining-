# Abzeichnung Heiligenhafen, Yachthafen – Pixel im Satellitenbild heiligenhafen-z17 (0,70 m/px)
from abzeichnen import Hafen
h = Hafen('heiligenhafen-z17', (480, 850))
shore = [(430, 415), (330, 480), (235, 590), (205, 700), (185, 900), (200, 1060), (300, 1110), (600, 1215), (700, 1265)]
h.land([(170, 300), (800, 300), (790, 330)] + shore + [(700, 1290), (170, 1290)], 'Land, Promenade, Stadt')
h.kai(shore, 'Kai / Ufer')
h.land([(800, 330), (870, 330), (880, 500), (870, 700), (900, 850), (920, 980), (900, 1000), (870, 960), (830, 930), (800, 895), (735, 880), (740, 850), (815, 840), (825, 780), (835, 670), (850, 540), (830, 520)], 'Graswarder')
h.strand([(830, 870), (880, 875), (900, 1000), (870, 960), (830, 930)], 'Strand Graswarder')
h.mole([(872, 985), (885, 990), (812, 1125), (798, 1118)], 'Mole Graswarder')
h.steg([(700, 1265), (712, 1245), (765, 1185)], 3, 'Ostmole Yachthafen')
# Stege vom Nordufer (schräg nach Südost)
h.steg([(355, 475), (512, 712), (505, 795)], 2.5, 'Steg Nord 1')
h.boxen((370, 498), (510, 708), 1, length=10, label='Steg Nord 1 West')
h.boxen((370, 498), (510, 708), -1, length=10, label='Steg Nord 1 Ost')
h.finger((300, 525), (400, 685), label='Steg Nord 2', skip=8)
h.finger((250, 585), (300, 655), label='Steg Nord 3', skip=8)
# Stege vom Westufer (nach Osten)
for i, (a, b) in enumerate([((205, 708), (445, 742)), ((195, 772), (420, 808)), ((190, 832), (378, 860)), ((185, 895), (325, 915))]):
    h.finger(a, b, label=f'Steg West {i + 1}', skip=8)
# Stege vom Südwestufer (nach Nordost)
for i, (a, b) in enumerate([((245, 1060), (478, 838)), ((300, 1090), (495, 910)), ((370, 1110), (522, 965)), ((420, 1140), (548, 1020))]):
    h.finger(a, b, label=f'Steg Süd {i + 1}', skip=8)
# Südhafen: kurze Stege mit dicht liegenden Booten
for i, (a, b) in enumerate([((500, 1165), (612, 1065)), ((575, 1195), (660, 1100)), ((640, 1225), (712, 1135))]):
    h.finger(a, b, label=f'Steg Südhafen {i + 1}', skip=6, length=9)
h.fahrwasser([(805, 1130), (785, 1170), (700, 1095), (595, 1015), (620, 990), (720, 1065)], 'Einfahrt Südost')
h.speichern('heiligenhafen', 'Heiligenhafen, Yachthafen', crop=(170, 380, 920, 1280))
