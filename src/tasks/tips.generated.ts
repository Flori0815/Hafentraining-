// Von `npm run strategies` erzeugt – nicht von Hand bearbeiten.
// Strategien, mit denen der Autopilot eine Aufgabe gut (ab ★★) löst, wenn es mehrere sind.
export interface TaskTip {
  strategy: string;
  name: string;
  how: string;
  stars: number;
  time: number;
}

export const TIPS: Record<string, TaskTip[]> = {
  "ablegen-laengsseits-ablandig": [
    {
      "strategy": "ab-vorspring",
      "name": "In die Vorspring eindampfen, Heck ausdrehen",
      "how": "Alle Leinen bis auf die Vorspring los, Ballfender an den Bug, Ruder zum Steg und langsam voraus eindampfen – das Heck schwenkt ab. Dann Spring los und rückwärts vom Steg weg.",
      "stars": 3,
      "time": 100
    },
    {
      "strategy": "ab-achterspring",
      "name": "In die Achterspring eindampfen, Bug ausdrehen",
      "how": "Alle Leinen bis auf die Achterspring los, Ballfender ans Heck, rückwärts in die Spring eindampfen – der Bug schwenkt ab. Dann Spring los und voraus weg. Bei auflandigem Wind drückt der Wind den Bug zurück.",
      "stars": 3,
      "time": 126
    }
  ],
  "ablegen-laengsseits-flaute": [
    {
      "strategy": "ab-vorspring",
      "name": "In die Vorspring eindampfen, Heck ausdrehen",
      "how": "Alle Leinen bis auf die Vorspring los, Ballfender an den Bug, Ruder zum Steg und langsam voraus eindampfen – das Heck schwenkt ab. Dann Spring los und rückwärts vom Steg weg.",
      "stars": 3,
      "time": 105
    },
    {
      "strategy": "ab-achterspring",
      "name": "In die Achterspring eindampfen, Bug ausdrehen",
      "how": "Alle Leinen bis auf die Achterspring los, Ballfender ans Heck, rückwärts in die Spring eindampfen – der Bug schwenkt ab. Dann Spring los und voraus weg. Bei auflandigem Wind drückt der Wind den Bug zurück.",
      "stars": 3,
      "time": 148
    }
  ],
  "ablegen-laengsseits-stb": [
    {
      "strategy": "ab-achterspring",
      "name": "In die Achterspring eindampfen, Bug ausdrehen",
      "how": "Alle Leinen bis auf die Achterspring los, Ballfender ans Heck, rückwärts in die Spring eindampfen – der Bug schwenkt ab. Dann Spring los und voraus weg. Bei auflandigem Wind drückt der Wind den Bug zurück.",
      "stars": 3,
      "time": 109
    },
    {
      "strategy": "ab-vorspring",
      "name": "In die Vorspring eindampfen, Heck ausdrehen",
      "how": "Alle Leinen bis auf die Vorspring los, Ballfender an den Bug, Ruder zum Steg und langsam voraus eindampfen – das Heck schwenkt ab. Dann Spring los und rückwärts vom Steg weg.",
      "stars": 3,
      "time": 115
    }
  ],
  "ablegen-seitenwind": [
    {
      "strategy": "ab-box-luv",
      "name": "Luv-Leinen halten, zügig rückwärts raus",
      "how": "Lee-Leinen zuerst los. Die Luv-Dalbenleine dichtholen, die Luv-Vorleine dosiert fieren und kurz festhalten, wenn der Bug abfällt – so bleibt das Boot in Luv. Dann kräftig rückwärts (kein langsames Herumtasten, erst mit Fahrt wirkt das Ruder), die Dalbenleine los, bevor das Heck die Dalbe passiert, die Vorleine, wenn der Bug frei ist. Gegen den Wind in der Gasse Heck voran mit viel Gas weiter.",
      "stars": 3,
      "time": 157
    },
    {
      "strategy": "fw-heck-voran",
      "name": "Heck voran gegen viel Wind",
      "how": "Rückwärts gegen den Wind fahren: Das Heck zeigt stabil in den Wind, der Bug fällt nicht unkontrolliert ab.",
      "stars": 2,
      "time": 150
    },
    {
      "strategy": "ab-box-gerade",
      "name": "Langsam gerade rückwärts heraus",
      "how": "Bugleinen los, langsam rückwärts; solange das Boot zwischen den Dalben steckt, den Radeffekt mit kurzen Gasstößen voraus und Ruder abfangen. Heckleinen erst los, wenn das Heck frei ist.",
      "stars": 2,
      "time": 188
    }
  ],
  "box-brise-vorn": [
    {
      "strategy": "box-luv",
      "name": "Von Luv anfahren, Bug in den Wind vorhalten",
      "how": "Auf der Luvseite der Box anfahren und den Bug in den Wind vorhalten – der Wind versetzt das Boot beim Einfahren zur Mitte. Ruder nach Luv halten, damit der Bug nicht abfällt; mit kurzen Schüben (Schraubenstrahl aufs Ruder) oder dem Bugstrahl nachhelfen.",
      "stars": 3,
      "time": 131
    },
    {
      "strategy": "box-standard",
      "name": "Aufstoppen, ausrichten, langsam einfahren",
      "how": "Im Bogen vor die Box, vor den Dalben aufstoppen, genau auf die Boxachse ausrichten und langsam gerade einfahren; Heckleinen über die Dalben, Bugleinen an den Steg.",
      "stars": 3,
      "time": 152
    },
    {
      "strategy": "box-achterleinen-winsch",
      "name": "Achterleinen über die Mittschiffsklampen auf die Winschen",
      "how": "Sobald die Dalben in Wurfweite der Mittelklampen sind, je eine Leine darüber und über die Klampe nach achtern auf die Winsch. Vom Ruder aus dosiert fieren – die Seite, zu der das Boot soll, mehr halten – und kurz vor dem Steg beide dichtnehmen: Sie stoppen das Boot und bleiben als Dalbenleinen.",
      "stars": 3,
      "time": 158
    },
    {
      "strategy": "box-luv-gleiten",
      "name": "Von Luv hineingleiten",
      "how": "Wie „von Luv anfahren“, aber ohne aufzustoppen: mit Vorhalt in die Box gleiten und die Luv-Heckleine zuerst über die Dalbe.",
      "stars": 3,
      "time": 159
    },
    {
      "strategy": "box-gleiten",
      "name": "Hineingleiten, Leinen im Vorbeifahren",
      "how": "Nach dem Bogen nicht aufstoppen: mit gut 0,5 m/s und Vorhalt zur Mitte weiter, kurz vor den Dalben auskuppeln und hineingleiten. Heckleinen über die Dalben, sobald das Heck vorbei ist, kurz vor dem Steg belegen – sie bremsen das Boot. Nur die Bugleinen dichtholen.",
      "stars": 3,
      "time": 172
    }
  ],
  "box-eng": [
    {
      "strategy": "box-luv-gleiten",
      "name": "Von Luv hineingleiten",
      "how": "Wie „von Luv anfahren“, aber ohne aufzustoppen: mit Vorhalt in die Box gleiten und die Luv-Heckleine zuerst über die Dalbe.",
      "stars": 3,
      "time": 136
    },
    {
      "strategy": "box-gleiten",
      "name": "Hineingleiten, Leinen im Vorbeifahren",
      "how": "Nach dem Bogen nicht aufstoppen: mit gut 0,5 m/s und Vorhalt zur Mitte weiter, kurz vor den Dalben auskuppeln und hineingleiten. Heckleinen über die Dalben, sobald das Heck vorbei ist, kurz vor dem Steg belegen – sie bremsen das Boot. Nur die Bugleinen dichtholen.",
      "stars": 3,
      "time": 147
    },
    {
      "strategy": "box-achterleinen-winsch",
      "name": "Achterleinen über die Mittschiffsklampen auf die Winschen",
      "how": "Sobald die Dalben in Wurfweite der Mittelklampen sind, je eine Leine darüber und über die Klampe nach achtern auf die Winsch. Vom Ruder aus dosiert fieren – die Seite, zu der das Boot soll, mehr halten – und kurz vor dem Steg beide dichtnehmen: Sie stoppen das Boot und bleiben als Dalbenleinen.",
      "stars": 2,
      "time": 139
    }
  ],
  "box-flaute": [
    {
      "strategy": "box-standard",
      "name": "Aufstoppen, ausrichten, langsam einfahren",
      "how": "Im Bogen vor die Box, vor den Dalben aufstoppen, genau auf die Boxachse ausrichten und langsam gerade einfahren; Heckleinen über die Dalben, Bugleinen an den Steg.",
      "stars": 3,
      "time": 141
    },
    {
      "strategy": "box-gleiten",
      "name": "Hineingleiten, Leinen im Vorbeifahren",
      "how": "Nach dem Bogen nicht aufstoppen: mit gut 0,5 m/s und Vorhalt zur Mitte weiter, kurz vor den Dalben auskuppeln und hineingleiten. Heckleinen über die Dalben, sobald das Heck vorbei ist, kurz vor dem Steg belegen – sie bremsen das Boot. Nur die Bugleinen dichtholen.",
      "stars": 3,
      "time": 157
    },
    {
      "strategy": "box-achterleinen-winsch",
      "name": "Achterleinen über die Mittschiffsklampen auf die Winschen",
      "how": "Sobald die Dalben in Wurfweite der Mittelklampen sind, je eine Leine darüber und über die Klampe nach achtern auf die Winsch. Vom Ruder aus dosiert fieren – die Seite, zu der das Boot soll, mehr halten – und kurz vor dem Steg beide dichtnehmen: Sie stoppen das Boot und bleiben als Dalbenleinen.",
      "stars": 3,
      "time": 163
    }
  ],
  "box-rueckenwind": [
    {
      "strategy": "box-luv-gleiten",
      "name": "Von Luv hineingleiten",
      "how": "Wie „von Luv anfahren“, aber ohne aufzustoppen: mit Vorhalt in die Box gleiten und die Luv-Heckleine zuerst über die Dalbe.",
      "stars": 3,
      "time": 157
    },
    {
      "strategy": "box-gleiten",
      "name": "Hineingleiten, Leinen im Vorbeifahren",
      "how": "Nach dem Bogen nicht aufstoppen: mit gut 0,5 m/s und Vorhalt zur Mitte weiter, kurz vor den Dalben auskuppeln und hineingleiten. Heckleinen über die Dalben, sobald das Heck vorbei ist, kurz vor dem Steg belegen – sie bremsen das Boot. Nur die Bugleinen dichtholen.",
      "stars": 3,
      "time": 181
    }
  ],
  "box-rueckwaerts": [
    {
      "strategy": "heck-manoeverleinen",
      "name": "Manöverleinen über die Dalben ins Cockpit",
      "how": "Sobald das Heck an den Dalben ist, je eine Manöverleine doppelt über die Achterklampen um die Dalben und ins Cockpit. Die Leine zur ferneren Dalbe dichtholen – sie zieht das Heck zur Mitte –, dann an beiden dosiert fierend rückwärts hinein.",
      "stars": 3,
      "time": 176
    },
    {
      "strategy": "heck-radeffekt",
      "name": "Radeffekt nutzen",
      "how": "Vor der Box leicht anstellen und den Radeffekt das Heck in die Lücke ziehen lassen; kurz vor dem Steg mit kräftigem Schub voraus aufstoppen.",
      "stars": 3,
      "time": 221
    },
    {
      "strategy": "heck-radeffekt-leinen",
      "name": "Radeffekt nutzen und Manöverleinen über die Dalben",
      "how": "Gegen die Zugrichtung des Radeffekts versetzt anfahren, sodass er das Heck vor die Box zieht; an den Dalben je eine Manöverleine doppelt über die Achterklampen ins Cockpit und an ihnen hinein.",
      "stars": 2,
      "time": 204
    }
  ],
  "box-seitenwind": [
    {
      "strategy": "box-gegen-strom",
      "name": "In der Gasse wenden, gegen den Strom einfahren",
      "how": "Mit dem Strom an der Box vorbei, gleich dahinter mit Fahrt wenden (Ruder hart, kräftig Gas). Gegen den Strom dicht vor den Dalben langsam zurück – der Strom von vorn gibt Ruderwirkung bei wenig Fahrt über Grund. Etwas stromauf der Box aufstoppen, Bug zur Box und gegen den Strom vorhalten, zügig hinein.",
      "stars": 2,
      "time": 218
    },
    {
      "strategy": "box-strom-dalbe",
      "name": "Gegen den Strom um die Dalbe eindrehen",
      "how": "Mit dem Strom an der Box vorbei, in der Gasse wenden. Gegen den Strom dicht an der Dalbenreihe entlang, bis der Bug an der Dalbe stromab (bei Strom von Bb: der Stb-Dalbe der Box) ist. Dann hart zur Box gegen die Dalbe lenken – das Boot dreht um sie, der Strom drückt es dagegen. Ballfender an die Bugschulter zur Dalbe, dann gerade hinein.",
      "stars": 2,
      "time": 272
    }
  ],
  "einhand-ablegen-laengsseits": [
    {
      "strategy": "ab-achterspring",
      "name": "In die Achterspring eindampfen, Bug ausdrehen",
      "how": "Alle Leinen bis auf die Achterspring los, Ballfender ans Heck, rückwärts in die Spring eindampfen – der Bug schwenkt ab. Dann Spring los und voraus weg. Bei auflandigem Wind drückt der Wind den Bug zurück.",
      "stars": 3,
      "time": 197
    },
    {
      "strategy": "ab-vorspring",
      "name": "In die Vorspring eindampfen, Heck ausdrehen",
      "how": "Alle Leinen bis auf die Vorspring los, Ballfender an den Bug, Ruder zum Steg und langsam voraus eindampfen – das Heck schwenkt ab. Dann Spring los und rückwärts vom Steg weg.",
      "stars": 2,
      "time": 152
    }
  ],
  "einhand-ablegen-sturm": [
    {
      "strategy": "ab-box-gerade",
      "name": "Langsam gerade rückwärts heraus",
      "how": "Bugleinen los, langsam rückwärts; solange das Boot zwischen den Dalben steckt, den Radeffekt mit kurzen Gasstößen voraus und Ruder abfangen. Heckleinen erst los, wenn das Heck frei ist.",
      "stars": 2,
      "time": 128
    },
    {
      "strategy": "fw-heck-voran",
      "name": "Heck voran gegen viel Wind",
      "how": "Rückwärts gegen den Wind fahren: Das Heck zeigt stabil in den Wind, der Bug fällt nicht unkontrolliert ab.",
      "stars": 2,
      "time": 130
    }
  ],
  "einhand-box-flaute": [
    {
      "strategy": "box-standard",
      "name": "Aufstoppen, ausrichten, langsam einfahren",
      "how": "Im Bogen vor die Box, vor den Dalben aufstoppen, genau auf die Boxachse ausrichten und langsam gerade einfahren; Heckleinen über die Dalben, Bugleinen an den Steg.",
      "stars": 2,
      "time": 274
    },
    {
      "strategy": "box-gegen-strom",
      "name": "In der Gasse wenden, gegen den Strom einfahren",
      "how": "Mit dem Strom an der Box vorbei, gleich dahinter mit Fahrt wenden (Ruder hart, kräftig Gas). Gegen den Strom dicht vor den Dalben langsam zurück – der Strom von vorn gibt Ruderwirkung bei wenig Fahrt über Grund. Etwas stromauf der Box aufstoppen, Bug zur Box und gegen den Strom vorhalten, zügig hinein.",
      "stars": 2,
      "time": 283
    },
    {
      "strategy": "box-strom-dalbe",
      "name": "Gegen den Strom um die Dalbe eindrehen",
      "how": "Mit dem Strom an der Box vorbei, in der Gasse wenden. Gegen den Strom dicht an der Dalbenreihe entlang, bis der Bug an der Dalbe stromab (bei Strom von Bb: der Stb-Dalbe der Box) ist. Dann hart zur Box gegen die Dalbe lenken – das Boot dreht um sie, der Strom drückt es dagegen. Ballfender an die Bugschulter zur Dalbe, dann gerade hinein.",
      "stars": 2,
      "time": 284
    },
    {
      "strategy": "box-achterleinen-winsch",
      "name": "Achterleinen über die Mittschiffsklampen auf die Winschen",
      "how": "Sobald die Dalben in Wurfweite der Mittelklampen sind, je eine Leine darüber und über die Klampe nach achtern auf die Winsch. Vom Ruder aus dosiert fieren – die Seite, zu der das Boot soll, mehr halten – und kurz vor dem Steg beide dichtnehmen: Sie stoppen das Boot und bleiben als Dalbenleinen.",
      "stars": 2,
      "time": 295
    }
  ],
  "einhand-laengsseits-flaute": [
    {
      "strategy": "laengs-mittelspring",
      "name": "In die Mittelspring eindampfen",
      "how": "Zuerst die Spring von der Mittelklampe zum Poller achteraus und belegen, dann mit wenig Gas voraus in sie eindampfen – das ganze Boot zieht sich parallel an den Steg und bleibt dort, während die übrigen Leinen in Ruhe kommen.",
      "stars": 3,
      "time": 222
    },
    {
      "strategy": "laengs-standard",
      "name": "Parallel heranfahren und aufstoppen",
      "how": "Flach an die Lücke, parallel zum Steg aufstoppen; der auflandige Wind drückt das Boot an. Vorleine, Achterleine, Springs.",
      "stars": 2,
      "time": 225
    }
  ],
  "einhand-manoeverleinen-box": [
    {
      "strategy": "heck-manoeverleinen",
      "name": "Manöverleinen über die Dalben ins Cockpit",
      "how": "Sobald das Heck an den Dalben ist, je eine Manöverleine doppelt über die Achterklampen um die Dalben und ins Cockpit. Die Leine zur ferneren Dalbe dichtholen – sie zieht das Heck zur Mitte –, dann an beiden dosiert fierend rückwärts hinein.",
      "stars": 2,
      "time": 349
    },
    {
      "strategy": "heck-radeffekt-leinen",
      "name": "Radeffekt nutzen und Manöverleinen über die Dalben",
      "how": "Gegen die Zugrichtung des Radeffekts versetzt anfahren, sodass er das Heck vor die Box zieht; an den Dalben je eine Manöverleine doppelt über die Achterklampen ins Cockpit und an ihnen hinein.",
      "stars": 2,
      "time": 445
    }
  ],
  "laengsseits-ablandig": [
    {
      "strategy": "laengs-steil",
      "name": "Steil gegen den Wind anlaufen, Mittelspring",
      "how": "Nicht parallel anlaufen – parallel und langsam versetzt der Wind das Boot vom Steg weg. Steil (35–45°) und zügig auf den Steg zu, kurz davor parallel aufschießen und mit Rückwärtsschub aufstoppen, Mittelspring zum Poller achteraus legen und belegen, in sie eindampfen.",
      "stars": 3,
      "time": 91
    },
    {
      "strategy": "laengs-ohne-halt",
      "name": "Ohne Aufstoppen mit Vorhalt in den Anlauf",
      "how": "Nicht vor der Lücke aufstoppen und auf der Stelle drehen – ein stehendes Boot treibt sofort vom Steg weg. Mit Fahrt parallel in den Anlauf, den Bug etwas zum Steg vorhalten (die Abdrift ausgleichen), erst neben dem Liegeplatz aufstoppen.",
      "stars": 3,
      "time": 120
    },
    {
      "strategy": "laengs-mittelspring",
      "name": "In die Mittelspring eindampfen",
      "how": "Zuerst die Spring von der Mittelklampe zum Poller achteraus und belegen, dann mit wenig Gas voraus in sie eindampfen – das ganze Boot zieht sich parallel an den Steg und bleibt dort, während die übrigen Leinen in Ruhe kommen.",
      "stars": 3,
      "time": 208
    },
    {
      "strategy": "laengs-standard",
      "name": "Parallel heranfahren und aufstoppen",
      "how": "Flach an die Lücke, parallel zum Steg aufstoppen; der auflandige Wind drückt das Boot an. Vorleine, Achterleine, Springs.",
      "stars": 2,
      "time": 140
    }
  ],
  "laengsseits-auflandig": [
    {
      "strategy": "laengs-mittelspring",
      "name": "In die Mittelspring eindampfen",
      "how": "Zuerst die Spring von der Mittelklampe zum Poller achteraus und belegen, dann mit wenig Gas voraus in sie eindampfen – das ganze Boot zieht sich parallel an den Steg und bleibt dort, während die übrigen Leinen in Ruhe kommen.",
      "stars": 2,
      "time": 86
    },
    {
      "strategy": "laengs-standard",
      "name": "Parallel heranfahren und aufstoppen",
      "how": "Flach an die Lücke, parallel zum Steg aufstoppen; der auflandige Wind drückt das Boot an. Vorleine, Achterleine, Springs.",
      "stars": 2,
      "time": 92
    }
  ],
  "laengsseits-flaute": [
    {
      "strategy": "laengs-standard",
      "name": "Parallel heranfahren und aufstoppen",
      "how": "Flach an die Lücke, parallel zum Steg aufstoppen; der auflandige Wind drückt das Boot an. Vorleine, Achterleine, Springs.",
      "stars": 3,
      "time": 108
    },
    {
      "strategy": "laengs-mittelspring",
      "name": "In die Mittelspring eindampfen",
      "how": "Zuerst die Spring von der Mittelklampe zum Poller achteraus und belegen, dann mit wenig Gas voraus in sie eindampfen – das ganze Boot zieht sich parallel an den Steg und bleibt dort, während die übrigen Leinen in Ruhe kommen.",
      "stars": 2,
      "time": 105
    }
  ],
  "laengsseits-stb": [
    {
      "strategy": "laengs-standard",
      "name": "Parallel heranfahren und aufstoppen",
      "how": "Flach an die Lücke, parallel zum Steg aufstoppen; der auflandige Wind drückt das Boot an. Vorleine, Achterleine, Springs.",
      "stars": 3,
      "time": 119
    },
    {
      "strategy": "laengs-mittelspring",
      "name": "In die Mittelspring eindampfen",
      "how": "Zuerst die Spring von der Mittelklampe zum Poller achteraus und belegen, dann mit wenig Gas voraus in sie eindampfen – das ganze Boot zieht sich parallel an den Steg und bleibt dort, während die übrigen Leinen in Ruhe kommen.",
      "stars": 2,
      "time": 100
    }
  ],
  "langkieler-box": [
    {
      "strategy": "box-achterleinen-winsch",
      "name": "Achterleinen über die Mittschiffsklampen auf die Winschen",
      "how": "Sobald die Dalben in Wurfweite der Mittelklampen sind, je eine Leine darüber und über die Klampe nach achtern auf die Winsch. Vom Ruder aus dosiert fieren – die Seite, zu der das Boot soll, mehr halten – und kurz vor dem Steg beide dichtnehmen: Sie stoppen das Boot und bleiben als Dalbenleinen.",
      "stars": 3,
      "time": 154
    },
    {
      "strategy": "box-gegen-strom",
      "name": "In der Gasse wenden, gegen den Strom einfahren",
      "how": "Mit dem Strom an der Box vorbei, gleich dahinter mit Fahrt wenden (Ruder hart, kräftig Gas). Gegen den Strom dicht vor den Dalben langsam zurück – der Strom von vorn gibt Ruderwirkung bei wenig Fahrt über Grund. Etwas stromauf der Box aufstoppen, Bug zur Box und gegen den Strom vorhalten, zügig hinein.",
      "stars": 3,
      "time": 253
    },
    {
      "strategy": "box-standard",
      "name": "Aufstoppen, ausrichten, langsam einfahren",
      "how": "Im Bogen vor die Box, vor den Dalben aufstoppen, genau auf die Boxachse ausrichten und langsam gerade einfahren; Heckleinen über die Dalben, Bugleinen an den Steg.",
      "stars": 2,
      "time": 146
    },
    {
      "strategy": "box-gleiten",
      "name": "Hineingleiten, Leinen im Vorbeifahren",
      "how": "Nach dem Bogen nicht aufstoppen: mit gut 0,5 m/s und Vorhalt zur Mitte weiter, kurz vor den Dalben auskuppeln und hineingleiten. Heckleinen über die Dalben, sobald das Heck vorbei ist, kurz vor dem Steg belegen – sie bremsen das Boot. Nur die Bugleinen dichtholen.",
      "stars": 2,
      "time": 146
    },
    {
      "strategy": "box-versetzen",
      "name": "In Luv aufstoppen und vor die Box versetzen lassen",
      "how": "Weit in Luv vor der Box aufstoppen, Bug zur Box. Ruder (und Bugstrahl) halten den Bug, kurze Schübe den Abstand zu den Dalben, der Wind versetzt das Boot seitlich vor die Box. Früh genug hinein – das Boot treibt weiter. Fällt der Bug trotz Hartruder ab: kräftiger Gasstoß, der Schraubenstrahl aufs Ruder dreht ihn zurück.",
      "stars": 2,
      "time": 191
    },
    {
      "strategy": "box-luv-gleiten",
      "name": "Von Luv hineingleiten",
      "how": "Wie „von Luv anfahren“, aber ohne aufzustoppen: mit Vorhalt in die Box gleiten und die Luv-Heckleine zuerst über die Dalbe.",
      "stars": 2,
      "time": 195
    },
    {
      "strategy": "box-strom-dalbe",
      "name": "Gegen den Strom um die Dalbe eindrehen",
      "how": "Mit dem Strom an der Box vorbei, in der Gasse wenden. Gegen den Strom dicht an der Dalbenreihe entlang, bis der Bug an der Dalbe stromab (bei Strom von Bb: der Stb-Dalbe der Box) ist. Dann hart zur Box gegen die Dalbe lenken – das Boot dreht um sie, der Strom drückt es dagegen. Ballfender an die Bugschulter zur Dalbe, dann gerade hinein.",
      "stars": 2,
      "time": 201
    }
  ],
  "langkieler-luecke-b": [
    {
      "strategy": "laengs-standard",
      "name": "Parallel heranfahren und aufstoppen",
      "how": "Flach an die Lücke, parallel zum Steg aufstoppen; der auflandige Wind drückt das Boot an. Vorleine, Achterleine, Springs.",
      "stars": 2,
      "time": 152
    },
    {
      "strategy": "laengs-mittelspring",
      "name": "In die Mittelspring eindampfen",
      "how": "Zuerst die Spring von der Mittelklampe zum Poller achteraus und belegen, dann mit wenig Gas voraus in sie eindampfen – das ganze Boot zieht sich parallel an den Steg und bleibt dort, während die übrigen Leinen in Ruhe kommen.",
      "stars": 2,
      "time": 139
    }
  ],
  "luecke-b": [
    {
      "strategy": "laengs-standard",
      "name": "Parallel heranfahren und aufstoppen",
      "how": "Flach an die Lücke, parallel zum Steg aufstoppen; der auflandige Wind drückt das Boot an. Vorleine, Achterleine, Springs.",
      "stars": 3,
      "time": 163
    },
    {
      "strategy": "laengs-mittelspring",
      "name": "In die Mittelspring eindampfen",
      "how": "Zuerst die Spring von der Mittelklampe zum Poller achteraus und belegen, dann mit wenig Gas voraus in sie eindampfen – das ganze Boot zieht sich parallel an den Steg und bleibt dort, während die übrigen Leinen in Ruhe kommen.",
      "stars": 2,
      "time": 142
    }
  ]
};
