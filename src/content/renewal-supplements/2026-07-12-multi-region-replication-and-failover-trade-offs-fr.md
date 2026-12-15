---
{"updatedAt": "2026-12-15T05:43:00Z"}
---

## Rouvrir le catalogue avant la prise de commandes

Dans un exercice, le catalogue tolère 30 secondes de décalage. Pour les commandes, la perte admissible couvre 5 secondes et le délai de reprise visé est de 60 secondes. Après 20 secondes, la réplique accuse 12 secondes de retard. Le catalogue peut rouvrir, les commandes attendent.

À 75 secondes, le retard tombe à 3 secondes et les écritures sur l’ancienne base sont bloquées. Les conditions de reprise de l’exercice sont réunies. Consignez aussi les 15 secondes de dépassement.

Vérifiez d’abord la fraîcheur des données de lecture. La réouverture des écritures exige un écart maximal de cinq secondes avec la dernière modification confirmée et le blocage des écritures sur l’ancienne base primaire. Après 40 secondes, l’écart est de trois secondes, mais l’ancienne base accepte encore les écritures. La prise de commandes reste suspendue. [Documentation AWS sur le RPO, le RTO et le blocage des écritures](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html)

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="184" viewBox="0 0 300 184" style="max-width:100%;height:auto" role="img" aria-label="Journal de reprise → Vérifier la fraîcheur des lectures → Vérifier les écritures et le délai → Décider de la reprise">
<title>Journal de reprise → Vérifier la fraîcheur des lectures → Vérifier les écritures et le délai → Décider de la reprise</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Journal de reprise</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Vérifier la fraîcheur des lectures</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Vérifier les écritures et le délai</text>
<path d="M150 134v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="146" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="168" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Décider de la reprise</text>
</svg>
<figcaption>Lisez les étapes de décision de haut en bas.</figcaption>
</figure>

Enregistrez le code dans `recovery.py` et lancez `python3 recovery.py`. La sortie indique le temps écoulé, la réouverture des lectures et des écritures et le respect du délai cible. Les entrées sont fictives. L’exécution locale ne mesure pas le basculement d’une base de données.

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

[Article en coréen · 2026-07-12](/ko/digest/2026-07-12/#3-article-trade-offs-in-multi-region-architectures-latency-vs-cost)
