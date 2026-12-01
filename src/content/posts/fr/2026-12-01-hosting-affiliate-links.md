---
{
  "title": "Comment les liens d’affiliation pour l’hébergement génèrent des commissions",
  "description": "À quelles conditions les frais d’hébergement d’un lecteur donnent lieu à une commission.",
  "language": "fr",
  "translationKey": "2026-12-01-hosting-affiliate-links",
  "routeSlug": "2026-12-01-hosting-affiliate-links",
  "kind": "post",
  "publishedAt": "2026-12-01T10:22:19+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "hosting"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Le mode de versement et les conditions d’attribution des crédits ont été vérifiés sur les pages officielles de DigitalOcean.",
  "reviewSources": [
    "https://www.digitalocean.com/affiliates",
    "https://www.digitalocean.com/referral-program"
  ]
}
---

Quand un lecteur s’inscrit via un lien d’affiliation et utilise un hébergement payant, il règle les frais à l’hébergeur. Si l’hébergeur reconnaît cet usage comme une recommandation éligible au programme d’affiliation, il verse une commission à la personne qui a écrit l’article. Un simple clic sur le lien ne génère aucune commission.

Imaginons qu’un lecteur consulte un guide de déploiement d’une application Spring Boot, s’inscrive via le lien d’affiliation du guide et paie un serveur pour y faire tourner l’application. DigitalOcean indique verser chaque mois pendant un an une commission de 10 % sur les dépenses mensuelles de chaque nouveau client payant recommandé. [DigitalOcean Affiliate](https://www.digitalocean.com/affiliates)

Pour 12 dollars américains de dépenses mensuelles éligibles, la commission du mois est de 1,20 dollar. Si les dépenses restent les mêmes et que les conditions de versement sont remplies pendant 12 mois, le total atteint 14,40 dollars. Le calcul ci-dessous repose sur ces montants hypothétiques.

![On multiplie les 12 dollars de dépenses mensuelles éligibles par 10 %, puis on additionne 12 mensualités de 1,20 dollar pour obtenir 14,40 dollars.](/assets/img/architecture/hosting-affiliate-links-fr.svg)

Exécutez le code ci-dessous avec Node.js pour afficher la commission mensuelle, puis le total sur 12 mois. Les résultats attendus sont respectivement `1.20` et `14.40`.

```javascript
const eligibleMonthlySpend = 12;
const commissionRate = 0.10;
const eligibleMonths = 12;
const monthlyCommission = eligibleMonthlySpend * commissionRate;

console.log(monthlyCommission.toFixed(2));
console.log((monthlyCommission * eligibleMonths).toFixed(2));
```

DigitalOcean Referral est un programme distinct qui accorde des crédits de service à la personne qui recommande DigitalOcean lorsque les conditions sont remplies. [DigitalOcean Referral](https://www.digitalocean.com/referral-program)
