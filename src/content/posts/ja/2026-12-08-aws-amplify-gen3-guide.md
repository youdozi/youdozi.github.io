---
{
  "title": "AWS Amplify Gen 3 入門 — GitHub の React アプリをデプロイする",
  "description": "GitHub 上の React + Vite アプリを Amplify Gen 3 に接続し、ビルド成果物、ブラウザーでのルーティング、Basic プランの上限を確認します。",
  "language": "ja",
  "translationKey": "2026-12-08-aws-amplify-gen3-guide",
  "routeSlug": "2026-12-08-aws-amplify-gen3-guide",
  "kind": "post",
  "publishedAt": "2026-12-08T13:08:22+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "aws",
    "deployment",
    "react",
    "vite"
  ],
  "reviewedAt": "2026-12-08",
  "reviewStatus": "source-audited",
  "reviewScope": "AWS 公式ドキュメントと照合し、Node.js 24.13.0 と Vite 8.4.1 でサンプルの React アプリをローカルでビルドしました。実際の AWS アカウントでのコンソールからのデプロイや、GitHub へのプッシュによる再デプロイは行っていません。",
  "reviewSources": [
    "https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/",
    "https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html",
    "https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html",
    "https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html#config-ref-deploy",
    "https://docs.aws.amazon.com/amplify/latest/userguide/redirects.html#redirects-example-spa",
    "https://aws.amazon.com/amplify/pricing/",
    "https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html"
  ]
}
---

React アプリで `npm run build` を実行すると、ブラウザーに配信する HTML、JavaScript、CSS が生成されます。GitHub リポジトリを AWS Amplify に接続すれば、ビルドとデプロイを任せられます。まずは Vite で作った React アプリを一つ接続し、`main` にプッシュした変更が公開 URL に反映されるか確認しましょう。

AWS が 2026 年 11 月 30 日に発表した **Amplify Gen 3** では、ウェブホスティングに PostgreSQL、データ API、ユーザー認証を追加できます。この記事では、リポジトリのルートにある React + Vite アプリのフロントエンドだけをデプロイします。 [AWS の公式発表](https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/)

## 1. デプロイするファイルをローカルで確認する

AWS アカウントと GitHub リポジトリが必要です。リポジトリのルートに `package.json` と `package-lock.json` をコミットし、同じディレクトリでビルドを実行します。

![React + Vite のソース → ローカルと Amplify でビルド → 成果物 dist/index.html → 公開 URL にデプロイ](/assets/img/architecture/amplify-gen3-deploy-ja.svg)

まず React + Vite のソースをローカルでビルドして成果物を確認します。Amplify は接続先の `main` ブランチからソースを再ビルドし、成果物を公開 URL にデプロイします。

```bash
npm ci
npm run build
test -f dist/index.html && echo "dist/index.html"
```

Vite の既定の出力先は `dist` です。プロジェクトで `build.outDir` を変更している場合は、実際の出力先を使います。Amplify はそのディレクトリに生成されたファイルをデプロイするので、先にローカルで `index.html` の場所を調べれば、指定すべきパスがわかります。 [AWS のアプリ作成・デプロイ手順](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

## 2. GitHub リポジトリを接続してデプロイする

1. **Amplify Gen 3 コンソール**で **Deploy from GitHub** を選びます。
2. GitHub App のインストール画面で **Only select repositories** を選び、デプロイするリポジトリを指定します。
3. リポジトリと本番ブランチ `main` を選び、**App name** を入力します。アプリがリポジトリのルートにあるなら、**Root directory** は `./` のままにします。
4. 検出されたフレームワークとビルド設定を確認します。この例のインストールコマンドは `npm ci`、ビルドコマンドは `npm run build`、出力先は `dist` です。**Create and Deploy** を選びます。
5. デプロイが完了したら、コンソールに表示された URL を開いてトップ画面を確認します。画面の文言を一つ変えて `main` にプッシュし、新しいデプロイに反映されれば、GitHub との接続も確認できたことになります。 [GitHub からのデプロイ手順](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

設定ファイルの資料を探すときは、コンソールで使っている製品名も確認します。**Gen 3** のリポジトリ設定には `amplify.jsonc` を使います。従来の **Amplify Hosting** のビルド設定には `amplify.yml` を使います。Gen 3 で出力先を指定するには、`deploy.output_directory` に実際のパスを設定します。 [Gen 3 と Amplify Hosting の比較](https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html) · [Gen 3 設定リファレンス](https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html#config-ref-deploy)

## 3. トップ画面は開くのに `/settings` を再読み込みすると 404 になる場合

React Router の `/settings` は、アプリの読み込み後にブラウザーが解決するルートです。アプリ内のリンクから開けたとしても、アドレスバーに `/settings` を直接入力したり再読み込みしたりすると、ブラウザーはそのパスをサーバーに要求します。対応するファイルがなければ、404 が返ることがあります。

ブラウザーでルーティングするアプリでは、`amplify.jsonc` のトップレベルに `"spa_fallback": "/index.html"` を追加します。以下の `react-demo` は、コンソールに入力したアプリ名に置き換えます。

```json
{
  "name": "react-demo",
  "deploy": {
    "install": "npm ci",
    "build": "npm run build",
    "output_directory": "dist"
  },
  "spa_fallback": "/index.html"
}
```

再デプロイ後に、**アドレスバーから `/settings` を直接開き、再読み込み**します。トップ画面とアプリ内のリンクだけを確認すると、この問題を見落としがちです。 [AWS の SPA ルーティング設定](https://docs.aws.amazon.com/amplify/latest/userguide/redirects.html#redirects-example-spa)

## 無料で始める前に確認すること

2026 年 12 月 8 日時点で、Gen 3 の **Basic** は **月額 0 米ドル**です。ビルドとコンピューティング、データ転送、CDN リクエストにはそれぞれ使用量の上限があります。Basic でデータ転送または CDN リクエストの上限を超えると、使用枠がリセットされるかプランをアップグレードするまでサイトの配信が停止します。S3、Route 53、CloudWatch Logs などの連携サービスには別途料金がかかる場合があります。個人のデモを超えて運用に使う場合は、月額料金に加え、**上限に達するとデプロイやサイトへのアクセスにどう影響するか**も確認しておくとよいでしょう。 [Amplify の料金](https://aws.amazon.com/amplify/pricing/) · [使用量の上限と超過時の動作](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html)

---

*AWS 公式ドキュメントと照合し、Node.js 24.13.0 と Vite 8.4.1 でサンプルの React アプリをローカルでビルドしました。実際の AWS アカウントでのコンソールからのデプロイや、GitHub へのプッシュによる再デプロイは行っていません。*
