---
{
  "language": "ja",
  "translationKey": "2026-12-28-playwright-click-before-hydration",
  "routeSlug": "2026-12-28-playwright-click-before-hydration",
  "title": "Playwright のクリックが成功してもボタンが反応しない理由",
  "description": "イベントリスナーが登録される前に最初のクリックが処理されない状況を再現し、初期 HTML でボタンを無効にして Playwright の待機を利用します。",
  "categories": [
    "javascript"
  ],
  "tags": [
    "playwright",
    "testing",
    "hydration"
  ],
  "kind": "post",
  "publishedAt": "2026-12-28T08:52:21+09:00",
  "reviewedAt": "2026-12-28",
  "reviewStatus": "source-audited",
  "reviewScope": "arm64 の macOS 27.2.1 で Node.js 24.13.0、Playwright 1.66.1、Chrome Headless Shell 161.0.8219.4 を使い、ボタンの初期状態を変えた二つのケースを確認しました。",
  "reviewSources": [
    "https://playwright.dev/docs/navigations#hydration",
    "https://playwright.dev/docs/actionability",
    "https://github.com/microsoft/playwright/releases/tag/v1.66.1"
  ]
}
---

Playwright の `locator.click()` が成功しても、画面の表示が変わらない場合があります。初期 HTML のボタンが有効で、JavaScript が後からイベントリスナーを登録すると、その間のクリックは処理されないことがあります。初期 HTML に `disabled` を付け、リスナーを登録してからボタンを有効にすると、Playwright はボタンが有効になるまで待ってからクリックします。 [Playwright のハイドレーション解説](https://playwright.dev/docs/navigations#hydration)

## リスナーを登録するスクリプトの応答を保留する

ハイドレーションは、レンダリング済みの HTML を操作できる状態にする処理です。この例ではその一部を素の JavaScript で再現します。ページには **Add seat** ボタンと `Seats: 0` の表示があります。Playwright がループバック URL へのリクエストを捕捉し、HTML を直接返します。非同期スクリプト `/bind.js` の応答はテストが明示的に解放するまで保留するので、サーバーの起動は不要で、ネットワークの速度にも順序が左右されません。

![初期 HTML でボタンの有効と無効に分岐します。有効な場合は、リスナーを登録した後でもう一度クリックすると座席数が 1 になります。無効な場合は、登録まで待ち、一度のクリックで 1 になります。](/assets/img/architecture/2026-12-28-playwright-click-before-hydration-ja.svg)

一つ目のテストでは、スクリプトの応答を保留したままクリックが完了します。スクリプトが読み込まれた後も座席数は 0 のままで、もう一度クリックすると 1 になります。二つ目のテストでは、初期 HTML でボタンを無効にします。テストはクリックを開始し、ボタンが無効で座席数が 0 であることを確認してから、応答を解放します。スクリプトがリスナーを登録してからボタンを有効にすると、待機していたクリックで座席数が変わります。

## 二つのテストを実行する

Node.js 24 がある環境で、空のディレクトリに移動して以下のインストールコマンドを実行し、JavaScript を `hydration.spec.js` として保存します。コマンドは検証に使ったバージョンを指定しています。 [Playwright v1.66.1 リリース](https://github.com/microsoft/playwright/releases/tag/v1.66.1)

```sh
npm install --save-exact @playwright/test@1.66.1
npx playwright install chromium --only-shell
```

```js
const { test, expect } = require('@playwright/test');

async function openDemo(page, fixed) {
  const requested = Promise.withResolvers();
  const release = Promise.withResolvers();

  await page.route('http://127.0.0.1:4173/**', async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/') {
      await route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html>
          <button ${fixed ? 'disabled' : ''}>Add seat</button>
          <p role="status">Seats: 0</p>
          <script async src="/bind.js"></script>`,
      });
    } else if (pathname === '/bind.js') {
      requested.resolve();
      await release.promise;
      await route.fulfill({
        contentType: 'text/javascript',
        body: `
          const button = document.querySelector('button');
          const status = document.querySelector('[role="status"]');
          let seats = 0;
          button.addEventListener('click', () => {
            status.textContent = 'Seats: ' + ++seats;
          });
          button.disabled = false;
        `,
      });
    } else {
      await route.fulfill({ status: 404, body: '' });
    }
  });

  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
  await requested.promise;
  return release.resolve;
}

test('an enabled button loses the first click', async ({ page }) => {
  const releaseScript = await openDemo(page, false);
  const addSeat = page.getByRole('button', { name: 'Add seat' });
  const status = page.getByRole('status');

  try {
    await addSeat.click();
    await expect(status).toHaveText('Seats: 0');
  } finally {
    releaseScript();
  }

  await page.waitForLoadState('load');
  await expect(status).toHaveText('Seats: 0');
  await addSeat.click();
  await expect(status).toHaveText('Seats: 1');
});

test('a disabled button works on the first click', async ({ page }) => {
  const releaseScript = await openDemo(page, true);
  const addSeat = page.getByRole('button', { name: 'Add seat' });
  const status = page.getByRole('status');

  const click = addSeat.click();
  try {
    await expect(addSeat).toBeDisabled();
    await expect(status).toHaveText('Seats: 0');
  } finally {
    releaseScript();
    await click;
  }
  await expect(status).toHaveText('Seats: 1');
});
```

```sh
npx playwright test hydration.spec.js --workers=1 --reporter=line
```

arm64 の macOS 27.2.1 で Node.js 24.13.0、Playwright 1.66.1、Chrome Headless Shell 161.0.8219.4 を使い、両方のテストが通りました。この例ではネイティブのボタンと DOM のイベントリスナーを使い、ループバックへのリクエストを捕捉しています。結果はこのブラウザーとテスト用ページで確認したものです。

| 初期 HTML | スクリプトの応答を保留中 | 応答の解放後 |
| --- | --- | --- |
| ボタン有効 | 最初のクリックが完了し、`Seats: 0` | 読み込み後も `Seats: 0`。再クリックで `Seats: 1` |
| ボタン無効 | ボタンは無効で、`Seats: 0` | 待機していたクリックで `Seats: 1` |

## ユーザーに見える変化を検証する

`locator.click()` は、ロケーターが要素を一つだけ特定することと、その要素が表示され、安定し、イベントを受け取れ、有効であることを確認します。ボタンが有効なら、アプリがリスナーを登録する前でもブラウザーはクリックイベントを送れます。`await expect(status).toHaveText('Seats: 1')` でアプリが実際に反応したことを確認します。このアサーションは再試行によって表示の更新を待てますが、処理されなかったクリックを再送することはできません。 [Playwright の操作可能性チェック](https://playwright.dev/docs/actionability)

固定時間の待機は、初期化にかかる時間を推測する方法です。初期化が遅ければ待ち時間を超え、速ければ余計に待つことになり、ユーザーが早くクリックする問題も残ります。アプリが操作を処理できる時点でボタンを有効にします。この例ではリスナーを登録した直後です。
