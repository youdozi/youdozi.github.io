---
{"updatedAt": "2026-12-14T00:33:35Z"}
---

## Rouvrir le catalogue avant la prise de commandes

Dans un exercice, le catalogue tolère 30 secondes de décalage. Pour les commandes, la perte admissible couvre 5 secondes et le délai de reprise visé est de 60 secondes. Après 20 secondes, la réplique accuse 12 secondes de retard. Le catalogue peut rouvrir, les commandes attendent.

À 75 secondes, le retard tombe à 3 secondes et les écritures sur l’ancienne base sont bloquées. Les conditions de reprise de l’exercice sont réunies. Consignez aussi les 15 secondes de dépassement.

[Article en coréen · 2026-07-12](/ko/digest/2026-07-12/#3-article-trade-offs-in-multi-region-architectures-latency-vs-cost)
