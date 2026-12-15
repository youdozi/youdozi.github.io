---
{"updatedAt": "2026-12-15T05:43:00Z"}
---

## Lesezugriffe und Bestellungen getrennt freigeben

In einer Übung darf die Produktliste 30 Sekunden alt sein. Für Bestellungen gelten höchstens 5 Sekunden möglicher Datenverlust und 60 Sekunden bis zur Wiederherstellung. Nach 20 Sekunden liegt das Replikat 12 Sekunden zurück. Die Liste kann online gehen, Bestellungen müssen warten.

Nach 75 Sekunden beträgt der Rückstand 3 Sekunden und die alte Datenbank nimmt keine Schreibzugriffe mehr an. Die Freigabekriterien der Übung sind erfüllt. Halten Sie auch die Überschreitung des Zeitziels um 15 Sekunden fest.

Prüfe zuerst, wie alt die Lesedaten sind. Für Schreibzugriffe müssen die Lücke zu den bestätigten Änderungen höchstens fünf Sekunden betragen und Schreibzugriffe auf die bisherige Primärdatenbank gesperrt sein. Nach 40 Sekunden beträgt die Lücke drei Sekunden, aber die alte Datenbank nimmt noch Schreibzugriffe an. Schreibzugriffe bleiben gesperrt. [AWS-Dokumentation zu RPO, RTO und Schreibsperren](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html)

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="184" viewBox="0 0 300 184" style="max-width:100%;height:auto" role="img" aria-label="Protokoll zur Wiederherstellung → Alter der Lesedaten prüfen → Schreibbedingungen und Zeit prüfen → Freigabe entscheiden">
<title>Protokoll zur Wiederherstellung → Alter der Lesedaten prüfen → Schreibbedingungen und Zeit prüfen → Freigabe entscheiden</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Protokoll zur Wiederherstellung</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Alter der Lesedaten prüfen</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Schreibbedingungen und Zeit prüfen</text>
<path d="M150 134v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="146" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="168" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Freigabe entscheiden</text>
</svg>
<figcaption>Die Entscheidungsschritte werden von oben nach unten gelesen.</figcaption>
</figure>

Speichere den Code als `recovery.py` und führe `python3 recovery.py` aus. Die Ausgabe zeigt Sekunden, Freigabe für Lesen, Freigabe für Schreiben und den Stand zum Zeitziel. Die Eingaben sind fiktiv. Der lokale Lauf misst keine Datenbankumschaltung.

~~~python
states = [
    (20, 12, 12, True),
    (40, 3, 3, False),
    (75, 3, 3, True),
]

for elapsed, read_age, write_gap, old_writer_fenced in states:
    reads = read_age <= 30
    writes = write_gap <= 5 and old_writer_fenced
    print(elapsed, reads, writes, "RTO missed" if elapsed > 60 else "within window")
~~~

~~~text
20 True False within window
40 True False within window
75 True True RTO missed
~~~

[Beitrag auf Koreanisch · 2026-07-12](/ko/digest/2026-07-12/#3-article-trade-offs-in-multi-region-architectures-latency-vs-cost)
