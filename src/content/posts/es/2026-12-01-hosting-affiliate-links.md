---
{
  "title": "Cómo generan comisiones los enlaces de afiliado de hosting",
  "description": "Cuándo el gasto de un lector en hosting se traduce en una comisión para quien lo recomendó.",
  "language": "es",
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
  "reviewScope": "Se verificaron el método de pago y las condiciones de los créditos en las páginas oficiales de DigitalOcean.",
  "reviewSources": [
    "https://www.digitalocean.com/affiliates",
    "https://www.digitalocean.com/referral-program"
  ]
}
---

Cuando un lector se registra mediante un enlace de afiliado y usa un servicio de hosting de pago, abona el importe al proveedor. Si el proveedor reconoce ese uso como una recomendación válida para su programa de afiliados, paga una comisión a quien escribió el artículo. Hacer clic en el enlace por sí solo no genera ninguna comisión.

Imagina que un lector encuentra una guía para desplegar una aplicación Spring Boot, se registra mediante el enlace de afiliado de la guía y paga por un servidor para ejecutar la aplicación. Según DigitalOcean, la comisión se abona cada mes durante un año y equivale al 10 % del gasto mensual de cada nuevo cliente de pago recomendado. [DigitalOcean Affiliate](https://www.digitalocean.com/affiliates)

Si el gasto que se tiene en cuenta para la comisión es de 12 dólares estadounidenses en un mes, la comisión de ese mes es de 1,20 dólares. Si el gasto se mantiene y se siguen cumpliendo los requisitos durante 12 meses, el total asciende a 14,40 dólares. El siguiente cálculo usa esos importes como ejemplo.

![Se multiplica el gasto mensual elegible de 12 dólares por el 10 % y se suman 12 meses a 1,20 dólares por mes para obtener 14,40 dólares.](/assets/img/architecture/hosting-affiliate-links-es.svg)

Ejecuta el código en Node.js para imprimir la comisión mensual y el total de 12 meses en ese orden. Los resultados esperados son `1.20` y `14.40`.

```javascript
const eligibleMonthlySpend = 12;
const commissionRate = 0.10;
const eligibleMonths = 12;
const monthlyCommission = eligibleMonthlySpend * commissionRate;

console.log(monthlyCommission.toFixed(2));
console.log((monthlyCommission * eligibleMonths).toFixed(2));
```

DigitalOcean Referral es un programa independiente que otorga créditos para el servicio a quien hace la recomendación cuando se cumplen los requisitos. [DigitalOcean Referral](https://www.digitalocean.com/referral-program)
