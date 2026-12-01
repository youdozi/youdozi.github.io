---
{
  "title": "ホスティングのアフィリエイトリンクで収益が発生する仕組み",
  "description": "読者が支払うホスティング利用料は、どのような条件で紹介者への報酬につながるのでしょうか。",
  "language": "ja",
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
  "reviewScope": "DigitalOcean の公式案内で報酬の支払い方法とサービスクレジットの条件を確認しました。",
  "reviewSources": [
    "https://www.digitalocean.com/affiliates",
    "https://www.digitalocean.com/referral-program"
  ]
}
---

読者がアフィリエイトリンクから登録して有料ホスティングを使うと、ホスティング事業者に利用料を支払います。事業者がその利用をアフィリエイトの成果として認めると、記事を書いた紹介者に報酬を支払います。リンクをクリックしただけでは報酬は発生しません。

たとえば、Spring Boot アプリのデプロイ記事を読んだ人が、記事内のアフィリエイトリンクから登録し、アプリを動かすために有料サーバーを使うとします。DigitalOcean の案内によると、紹介した新規の有料ユーザーの月間利用額の 10% が、1 年間にわたって毎月支払われます。 [DigitalOcean Affiliate](https://www.digitalocean.com/affiliates)

報酬の計算対象となる月間利用額を 12 米ドルとすると、その月の報酬は 1.20 米ドルです。同じ利用額で支払いの対象となる条件を 12 か月間満たし続ければ、合計は 14.40 米ドルです。以下はこの仮定に基づく計算例です。

![対象となる月間利用額 12 米ドルに 10% を掛け、月 1.20 米ドルを 12 か月分合計すると 14.40 米ドルになります。](/assets/img/architecture/hosting-affiliate-links-ja.svg)

以下のコードを Node.js で実行すると、月ごとの報酬と 12 か月分の合計が順に出力されます。期待される出力はそれぞれ `1.20` と `14.40` です。

```javascript
const eligibleMonthlySpend = 12;
const commissionRate = 0.10;
const eligibleMonths = 12;
const monthlyCommission = eligibleMonthlySpend * commissionRate;

console.log(monthlyCommission.toFixed(2));
console.log((monthlyCommission * eligibleMonths).toFixed(2));
```

DigitalOcean Referral は別のプログラムで、条件を満たすと紹介者にサービスクレジットが付与されます。 [DigitalOcean Referral](https://www.digitalocean.com/referral-program)
