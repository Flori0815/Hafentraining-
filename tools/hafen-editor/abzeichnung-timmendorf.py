# Abzeichnung Timmendorf (Insel Poel) – kleiner Fischer- und Sportboothafen, Satellitenbild timmendorf-z19 (0,18 m/px); Koordinaten aus der Zoom-18-Abzeichnung umgerechnet.
# Im Zoom-19-Bild keine Dalben: die Boote liegen mit dem Bug an Mole und Steg (Heckleine/-anker).
from abzeichnen import Hafen
h = Hafen('timmendorf-z19', (720, 620), z18=(-512, -512))
h.strand([(640, 400), (990, 400), (990, 458), (700, 475), (630, 478), (650, 430)], 'Strand')
h.land([(1000, 300), (1060, 300), (1060, 880), (820, 880), (800, 805), (990, 805), (990, 470)], 'Land Ost (Ort)')
h.land([(810, 795), (990, 810), (990, 880), (850, 880)], 'Land Süd')
h.mole([(450, 680), (470, 640), (500, 590), (545, 550), (590, 520), (670, 480), (720, 465), (990, 458), (990, 475), (710, 485), (630, 510), (540, 570), (500, 625), (478, 685)], 'Nordmole')
h.mole([(650, 668), (668, 666), (700, 708), (750, 735), (810, 758), (990, 785), (990, 805), (810, 785), (720, 752), (645, 692)], 'Südmole')
h.kai([(990, 470), (990, 785)], 'Kai Ost')
h.boxen((680, 490), (815, 480), 1, length=9, width=3.8, label='Nordmole innen', gesehen=True, dalben=False)
h.finger((988, 508), (852, 520), label='Steg Nord', length=8, skip=4, gesehen=True, dalben=False)
h.finger((884, 652), (984, 660), label='Steg Mitte', length=8, skip=0, both=False, gesehen=True, dalben=False)
h.boxen((745, 738), (965, 788), -1, length=8, width=3.6, label='Südmole innen', gesehen=True, dalben=False)
h.fahrwasser([(470, 640), (560, 630), (700, 600), (860, 610), (870, 640), (870, 700), (700, 700), (650, 690), (480, 700)], 'Einfahrt und Wendebecken')
h.speichern('timmendorf', 'Timmendorf (Poel), Fischer- und Sportboothafen', crop=(288, 288, 1608, 1248), notes='Esri World Imagery Zoom 19 (0,18 m/px). Keine Dalben im Bild: Liegeplätze mit dem Bug an Mole und Steg, Lage aus den sichtbaren Booten.')
