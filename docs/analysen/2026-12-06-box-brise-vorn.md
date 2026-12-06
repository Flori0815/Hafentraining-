# Analyse: „Leichte Brise von vorn“ (box-brise-vorn), eigene Fahrt vom 6.12.2026

Aufzeichnung: `runs/2026-12-06-box-brise-vorn.json` · Auswertung: `npm run analyze -- runs/2026-12-06-box-brise-vorn.json`

Dehler 37 CWS, Mannschaft, Wind 6 kn genau von vorn (aus 0°, die Box zeigt nach Norden).
Ergebnis: 2:05, ★★★, keine Kontakte, Endlage 0,33 m vor der Soll-Lage.

## Strategie

1. **Ausholen mit Schwung:** an der gegenüberliegenden Seite der Gasse entlang (y ≈ −33), etwa 1,3 m/s,
   durchgehend eingekuppelt – nur 5 Gangwechsel in der ganzen Fahrt, 0 s rückwärts.
2. **Weiter Bogen:** 78° in 20 s, Radius etwa 12 m, im Standgas, Hartruder erst gegen Ende.
   Hart eingedreht erst bei y ≈ −31, also nicht zu tief in der Gasse.
3. **Gerader Anlauf mit Vorhalt:** Kurs 6° zur Boxmitte. An der Dalbenreihe 0,6 m neben der Mitte –
   kein Problem, weil der Bug schmal ist und schon zur Mitte zeigt; bis die breiteste Stelle durch ist,
   liegt das Boot mittig.
4. **Auskuppeln 1,5 m vor den Dalben** bei 0,58 m/s, gegen den Wind ausgleiten, einmal 4 s Standgas,
   um die Fahrt zu halten.
5. **Leinen im Vorbeifahren:** Heckleinen über die Dalben, sobald das Heck 1,2 m daran vorbei ist
   (0,29 m/s), Bugleinen 2 m vor der Endlage. Heckleinen bei 0,5 m Rest belegt – sie bremsen das Boot.
6. **Nur die Bugleinen dichtholen**, die Heckleinen bleiben belegt.
7. **Keine Fender** (die Box ist eng, Fender würden an den Dalben hängen bleiben).

## Bewertung

- Gut: kein Aufstoppen vor der Box (der Autopilot verlor dort bisher die Ausrichtung), kein Rückwärtsgang
  und damit kein Radeffekt, Leinen als Bremse, wenige lange Schübe.
- Knapp: Bogen leicht überdreht (9° über die Achse), 0,6 m Versatz am Bug.
- Nur mit Gegenwind: Ausgleiten und Bremsen funktionieren, weil der Wind bremst. Bei Flaute braucht es
  weniger Fahrt; bei Rückenwind früher belegte Heckleinen oder Rückwärtsgang.

## Umsetzung im Autopiloten (Variante „hineingleiten“, `glide`)

- Nach dem Bogen nicht aufstoppen: mit 0,4 m/s auf der Achse, 1,5 m vor den Dalben auskuppeln,
  bei < 0,2 m/s kurz Standgas; ohne Gegenwind einmal kurz rückwärts, wenn deutlich zu schnell.
- Neu anlaufen nur, wenn die **Mitte** des Boots die Dalben mit mehr als 0,35 m Versatz erreichen würde.
- Leinen im Vorbeifahren, Heckleinen kurz vor der Endlage belegen (Bremse), nur Bugleinen dichtholen.
- Bogen mit mehr Abstand zu Hindernissen (das Heck schwenkt beim Eindrehen aus).

Ergebnis für den Autopiloten (Segelyacht 36): box-brise-vorn ★ → ★★★, box-eng ★ → ★★.
Dabei entdeckt: Die Glättung der Schübe griff zu früh und hielt mitunter einen falschen Gang – sie wirkt
jetzt erst am Ende jedes Entscheidungsschritts.
