---
{
  "title": "Wie Hosting-Affiliate-Links Provisionen einbringen",
  "description": "Unter welchen Bedingungen die Hosting-Ausgaben eines Lesers zu einer Provision führen.",
  "language": "de",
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
  "reviewScope": "Das Auszahlungsmodell und die Bedingungen für das Guthaben wurden anhand der offiziellen DigitalOcean-Seiten geprüft.",
  "reviewSources": [
    "https://www.digitalocean.com/affiliates",
    "https://www.digitalocean.com/referral-program"
  ]
}
---

Wer sich über einen Affiliate-Link anmeldet und kostenpflichtiges Hosting nutzt, bezahlt den Hosting-Anbieter. Erkennt der Anbieter diese Nutzung als Vermittlung im Affiliate-Programm an, erhält die Person, die den Artikel geschrieben hat, eine Provision. Ein Klick auf den Link allein bringt keine Provision.

Angenommen, jemand liest eine Anleitung zur Bereitstellung einer Spring-Boot-Anwendung, meldet sich über den Affiliate-Link im Artikel an und bezahlt einen Server für die Anwendung. Laut DigitalOcean beträgt die Provision für neu vermittelte zahlende Kunden 10 % ihrer monatlichen Ausgaben und wird ein Jahr lang jeden Monat ausgezahlt. [DigitalOcean Affiliate](https://www.digitalocean.com/affiliates)

Bei provisionsberechtigten Ausgaben von 12 US-Dollar im Monat beträgt die Monatsprovision 1,20 US-Dollar. Bleiben die Ausgaben 12 Monate lang gleich und sind die Auszahlungsbedingungen durchgehend erfüllt, ergibt das insgesamt 14,40 US-Dollar. Die folgende Rechnung verwendet diese angenommenen Beträge.

![12 US-Dollar an provisionsberechtigten Monatsausgaben mal 10 % ergeben 1,20 US-Dollar monatlich. Über 12 Monate sind das 14,40 US-Dollar.](/assets/img/architecture/hosting-affiliate-links-de.svg)

Mit Node.js gibt der folgende Code zuerst die Monatsprovision und dann die Summe für 12 Monate aus. Die erwarteten Ausgaben lauten `1.20` und `14.40`.

```javascript
const eligibleMonthlySpend = 12;
const commissionRate = 0.10;
const eligibleMonths = 12;
const monthlyCommission = eligibleMonthlySpend * commissionRate;

console.log(monthlyCommission.toFixed(2));
console.log((monthlyCommission * eligibleMonths).toFixed(2));
```

DigitalOcean Referral ist ein separates Programm. Wenn die Bedingungen erfüllt sind, erhält die empfehlende Person Guthaben für den Dienst. [DigitalOcean Referral](https://www.digitalocean.com/referral-program)
