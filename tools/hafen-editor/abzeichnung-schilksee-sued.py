# Abzeichnung Kiel-Schilksee, Südbecken (Olympiahafen) – Pixel im Satellitenbild schilksee-sued-z18 (0,35 m/px)
from abzeichnen import Hafen
h = Hafen('schilksee-sued-z18', (700, 800))
quay = [(470, 470), (410, 612), (440, 712), (480, 815), (620, 1050), (690, 1192)]
h.land([(300, 440), (470, 470), (410, 612), (440, 712), (480, 815), (620, 1050), (690, 1192), (690, 1230), (300, 1230)], 'Kai West, Parkplatz')
h.kai(quay, 'Kai West')
# Stege (alle mit ≈ −0,45 Steigung, von Westen nach Ostnordost)
piers = [((462, 486), (820, 330), 'Grenzsteg zum Mittelbecken'), ((412, 620), (750, 470), 'Steg A'), ((442, 714), (785, 560), 'Steg B'),
         ((480, 822), (825, 665), 'Steg C'), ((535, 957), (860, 810), 'Steg D'), ((580, 1052), (872, 925), 'Steg E')]
for a, b, name in piers:
    h.finger(a, b, width=2.5, label=name, length=9, skip=20)
h.steg([(690, 1190), (935, 1142)], 3, 'Südsteg')
h.boxen((700, 1185), (930, 1140), -1, length=9, label='Südsteg Nord')
# Außenmole: Betonsteg innen, Steinschüttung außen
h.steg([(780, 420), (900, 760), (990, 1060), (1040, 1215)], 2.5, 'Molensteg')
h.mole([(805, 420), (880, 630), (930, 740), (995, 1020), (1050, 1215), (1100, 1215), (1050, 1010), (985, 740), (935, 620), (860, 420)], 'Außenmole')
h.fahrwasser([(830, 640), (905, 770), (975, 1060), (945, 1125), (890, 1135), (880, 935), (860, 820)], 'Gasse an der Mole')
h.speichern('schilksee-sued', 'Kiel-Schilksee, Südbecken (Olympiahafen)', crop=(380, 420, 1090, 1220))
