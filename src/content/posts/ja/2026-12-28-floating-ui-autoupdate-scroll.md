---
{
  "title": "Floating UIのautoUpdateでスクロール中もポップオーバーをボタンに追従させる",
  "description": "スクロール前後で固定配置のポップオーバーと基準ボタンの座標を測り、cleanup後に位置更新が止まることを確認します。",
  "language": "ja",
  "translationKey": "2026-12-28-floating-ui-autoupdate-scroll",
  "routeSlug": "2026-12-28-floating-ui-autoupdate-scroll",
  "kind": "post",
  "publishedAt": "2026-12-28T19:20:17+09:00",
  "categories": [
    "javascript"
  ],
  "tags": [
    "floating-ui",
    "javascript",
    "popover"
  ],
  "reviewedAt": "2026-12-28",
  "reviewStatus": "source-audited",
  "reviewScope": "Floating UIの公式ドキュメントを確認し、@floating-ui/dom 1.8.1を使ってローカルのChromeでスクロール前後の座標とcleanup後の更新呼び出しを測定しました。",
  "reviewSources": [
    "https://floating-ui.com/docs/computeposition",
    "https://floating-ui.com/docs/autoupdate"
  ]
}
---

スクロール領域内のボタンを基準に、`body`に追加した`position: fixed`のポップオーバーを配置します。[`computePosition()`](https://floating-ui.com/docs/computeposition)を1回だけ呼ぶと、スクロールしても適用済みの座標は変わりません。開いている間は、座標を計算して適用する関数を[`autoUpdate()`](https://floating-ui.com/docs/autoupdate)に渡すと、ポップオーバーがボタンに追従します。閉じるときは、返された関数（`cleanup`）を呼びます。

## スクロール前後で同じ座標を測る

ボタンは高さ280pxのスクロールコンテナに置き、ポップオーバーはコンテナの外の`document.body`に追加します。CSSの`position: fixed`とあわせて`strategy: 'fixed'`を指定します。このレイアウトでは、ビューポートがポップオーバーの配置基準になります。左から右に書くこの例では、`placement: 'bottom-start'`でポップオーバーの左端をボタンの左端に、上端をボタンの下端に合わせます。ミドルウェアは使いません。

![ポップオーバーを追加して初期座標を適用し、120pxまでスクロールします。座標計算が1回だけならポップオーバーはその場に残り、autoUpdateを使うとボタンに追従します。cleanupを呼んで取り除いた後、160pxまでスクロールして追加の更新を確認します。](/assets/img/architecture/2026-12-28-floating-ui-autoupdate-scroll-ja.svg)

図の右側の分岐は、`autoUpdate`のデフォルト設定と、`ancestorScroll`だけを有効にした比較用の実行を表します。どちらも閉じるときに`cleanup`を呼び、その後でポップオーバーを取り除きます。計算が1回だけのケースでは、ポップオーバーを取り除くだけです。

Node.js 24.13.0を使い、新しい一時ディレクトリで次の2つのコマンドを実行します。1つ目と2つ目の間に、下のHTMLを`index.html`として保存します。ブラウザーで`http://127.0.0.1:5173/`を開くと、3つのケースを順番に実行し、結果をJSONで表示します。

```sh
npm install --save-exact @floating-ui/dom@1.8.1 vite@8.4.6
npm exec -- vite --host 127.0.0.1 --port 5173 --strictPort
```

```html
<!doctype html>
<html lang="en" dir="ltr">
<meta charset="utf-8">
<title>Floating UI scroll check</title>
<style>
  body { margin: 0; }
  #scroller { margin: 24px; width: 300px; height: 280px; overflow: auto; }
  #track { position: relative; height: 720px; }
  #reference { position: absolute; top: 180px; left: 40px; width: 100px; height: 32px; }
  .popover { position: fixed; left: 0; top: 0; width: 120px; background: #dbeafe; }
</style>
<div id="scroller"><div id="track"><button id="reference">Anchor</button></div></div>
<pre id="results"></pre>
<script type="module">
  import {autoUpdate, computePosition} from '@floating-ui/dom';

  const scroller = document.querySelector('#scroller');
  const reference = document.querySelector('#reference');
  const results = document.querySelector('#results');
  const frames = () => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  );

  async function scrollTo(top) {
    if (scroller.scrollTop === top) return;
    const scrolled = new Promise(resolve =>
      scroller.addEventListener('scroll', resolve, {once: true})
    );
    scroller.scrollTop = top;
    await scrolled;
    await frames();
  }

  function point(element) {
    const {left, top} = element.getBoundingClientRect();
    return [left, top];
  }

  async function run(mode, options) {
    await scrollTo(0);
    const popover = document.createElement('div');
    popover.className = 'popover';
    popover.textContent = 'Popover';
    document.body.append(popover);

    let calls = 0;
    let pending;
    function update() {
      calls++;
      pending = computePosition(reference, popover, {
        placement: 'bottom-start',
        strategy: 'fixed',
      }).then(({x, y}) => {
        Object.assign(popover.style, {left: x + 'px', top: y + 'px'});
      });
      return pending;
    }

    let stop;
    if (mode === 'once') await update();
    else if (mode === 'default') stop = autoUpdate(reference, popover, update);
    else stop = autoUpdate(reference, popover, update, options);
    await pending;
    const measure = () => ({button: point(reference), popover: point(popover)});
    const before = measure();
    const callsBeforeScroll = calls;
    await scrollTo(120);
    await pending;
    const after = measure();
    const callsDuringScroll = calls - callsBeforeScroll;

    stop?.();
    popover.remove();
    const callsAtClose = calls;
    const {left, top} = popover.style;
    await scrollTo(160);
    await pending;
    return {
      mode, before, after, callsDuringScroll,
      afterClose: {
        scrollTop: scroller.scrollTop,
        button: point(reference),
        calls: calls - callsAtClose,
        styleChanged: popover.style.left !== left || popover.style.top !== top,
      },
    };
  }

  const scrollOnly = {
    ancestorScroll: true,
    ancestorResize: false,
    elementResize: false,
    layoutShift: false,
    animationFrame: false,
  };
  results.textContent = JSON.stringify([
    await run('once'),
    await run('default'),
    await run('scroll-only', scrollOnly),
  ], null, 2);
</script>
```

各ケースではスクロール位置を0に戻し、初期座標が適用されるまで待ちます。スクロールリスナーを登録してから`scrollTop`を変更し、`scroll`イベント、2回の`requestAnimationFrame`コールバック、最後に開始された座標計算の完了を待ちます。閉じた後は`scrollTop`を120から160に変えて同じ手順で待ち、新たな更新呼び出しの有無と、取り除いた要素のインラインの`left`と`top`が変わったかを確認します。

## Chromeで測定した座標

macOS 27.2.1 arm64のヘッドレスChrome 159.0.8154.113で、ビューポートを800 × 600に固定して3回実行しました。表に示すのは、3回とも一致した`getBoundingClientRect()`の左上の座標`(left, top)`です。単位はCSS pxです。

| 方法 | ボタン（0 → 120） | ポップオーバー（0 → 120） | 閉じた後の追加更新呼び出し |
| --- | --- | --- | --- |
| `computePosition`を1回 | (64, 204) → (64, 84) | (64, 236) → (64, 236) | 0 |
| `autoUpdate`のデフォルト設定 | (64, 204) → (64, 84) | (64, 236) → (64, 116) | 0 |
| `ancestorScroll`のみ | (64, 204) → (64, 84) | (64, 236) → (64, 116) | 0 |

ボタンの高さは32pxです。デフォルト設定ではスクロール後もポップオーバーの上端がボタンの上端より32px下にあり、両要素の端が接したままでした。別に実行した比較用のケースでは、`ancestorScroll`だけで同じ位置になり、120pxのスクロール中に更新が1回呼ばれました。デフォルト設定ではほかの監視オプションも有効なため、そのときの呼び出しをスクロールリスナーだけの結果とみなすことはできません。

閉じた後、ボタンは3つのケースすべてで(64, 44)に移動しました。`autoUpdate`を使った2つのケースでは追加の更新呼び出しが0回で、取り除いた要素のインライン座標も変わりませんでした。結果は、記載した環境でこのスクロール手順を観察した範囲に限ります。パフォーマンス、フォーカスやキーボード操作を含むアクセシビリティ、ほかのブラウザー、スクロール以外の更新条件は検証範囲に含めていません。
