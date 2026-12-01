---
{
  "title": "Как партнёрские ссылки на хостинг приносят доход",
  "description": "При каких условиях оплата хостинга читателем приносит автору комиссию.",
  "language": "ru",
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
  "reviewScope": "Порядок выплат и условия начисления кредитов сверены с официальными страницами DigitalOcean.",
  "reviewSources": [
    "https://www.digitalocean.com/affiliates",
    "https://www.digitalocean.com/referral-program"
  ]
}
---

Когда читатель регистрируется по партнёрской ссылке и пользуется платным хостингом, он платит за услуги хостинг-провайдеру. Если провайдер засчитывает это использование по условиям партнёрской программы, он выплачивает автору статьи комиссию. Сам по себе переход по ссылке комиссии не приносит.

Представим, что читатель нашёл руководство по развёртыванию приложения Spring Boot, зарегистрировался по партнёрской ссылке из статьи и платит за сервер, на котором работает приложение. DigitalOcean указывает, что за нового привлечённого платящего клиента в течение года каждый месяц выплачивается комиссия в размере 10 % от его расходов за месяц. [DigitalOcean Affiliate](https://www.digitalocean.com/affiliates)

Если за месяц на услуги, которые учитываются при расчёте комиссии, потрачено 12 долларов США, комиссия за этот месяц составит 1,20 доллара. Если расходы остаются такими же и условия выплаты выполняются все 12 месяцев, общая сумма составит 14,40 доллара. Ниже показано, как посчитать комиссию на условных суммах.

![Умножаем 12 долларов учитываемых месячных расходов на 10 %, затем складываем 12 ежемесячных выплат по 1,20 доллара и получаем 14,40 доллара.](/assets/img/architecture/hosting-affiliate-links-ru.svg)

Запустите код ниже в Node.js, чтобы вывести сначала комиссию за месяц, а затем сумму за 12 месяцев. Ожидаемый вывод — `1.20` и `14.40` соответственно.

```javascript
const eligibleMonthlySpend = 12;
const commissionRate = 0.10;
const eligibleMonths = 12;
const monthlyCommission = eligibleMonthlySpend * commissionRate;

console.log(monthlyCommission.toFixed(2));
console.log((monthlyCommission * eligibleMonths).toFixed(2));
```

DigitalOcean Referral — отдельная программа. При выполнении её условий тот, кто порекомендовал сервис, получает кредиты для оплаты услуг. [DigitalOcean Referral](https://www.digitalocean.com/referral-program)
