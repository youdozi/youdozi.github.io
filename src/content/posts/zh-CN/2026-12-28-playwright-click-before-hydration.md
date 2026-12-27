---
{
  "language": "zh-CN",
  "translationKey": "2026-12-28-playwright-click-before-hydration",
  "routeSlug": "2026-12-28-playwright-click-before-hydration",
  "title": "为什么 Playwright 点击成功了，按钮却没反应",
  "description": "复现事件监听器注册前首次点击未被处理的情况，再通过初始 HTML 禁用按钮，让 Playwright 等待按钮就绪。",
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
  "reviewScope": "在 arm64 macOS 27.2.1 上使用 Node.js 24.13.0、Playwright 1.66.1 和 Chrome Headless Shell 161.0.8219.4 验证了两种按钮初始状态。",
  "reviewSources": [
    "https://playwright.dev/docs/navigations#hydration",
    "https://playwright.dev/docs/actionability",
    "https://github.com/microsoft/playwright/releases/tag/v1.66.1"
  ]
}
---

Playwright 的 `locator.click()` 可以成功结束，页面却仍保留原来的显示。如果初始 HTML 中的按钮已经启用，而 JavaScript 稍后才注册事件监听器，这段间隔内的点击可能得不到处理。给初始 HTML 中的按钮加上 `disabled`，注册监听器后再启用，Playwright 就会等到按钮启用后才点击。 [Playwright 的激活（hydration）指南](https://playwright.dev/docs/navigations#hydration)

## 暂缓返回注册监听器的脚本

激活（hydration）让已经渲染的 HTML 可以响应交互。本例用原生 JavaScript 模拟其中一个环节。页面上有一个 **Add seat** 按钮，并显示 `Seats: 0`。Playwright 拦截环回地址的请求并直接返回 HTML。测试显式放行后，异步脚本 `/bind.js` 才会收到响应。因此无需启动服务器，执行顺序也不受网络速度影响。

![初始 HTML 分为按钮已启用和已禁用两种情况。按钮启用时，需要等到监听器注册后再点一次，座位数才变成 1。按钮禁用时，点击会等待监听器注册，一次点击就能使座位数变成 1。](/assets/img/architecture/2026-12-28-playwright-click-before-hydration-zh-CN.svg)

第一个测试中，脚本响应尚未放行，点击已经完成。脚本加载后，座位数仍是 0，再点一次才变成 1。第二个测试在初始 HTML 中就禁用了按钮。测试发起点击，确认按钮处于禁用状态且座位数为 0，然后放行脚本。脚本先注册监听器，再启用按钮，等待中的点击随即更新座位数。

## 运行两个测试

在装有 Node.js 24 的环境中，进入一个空目录执行以下安装命令，再将 JavaScript 保存为 `hydration.spec.js`。安装命令固定了本次验证所用的版本。 [Playwright v1.66.1 发布页](https://github.com/microsoft/playwright/releases/tag/v1.66.1)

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

在 arm64 macOS 27.2.1 上使用 Node.js 24.13.0、Playwright 1.66.1 和 Chrome Headless Shell 161.0.8219.4，两个测试均通过。示例使用原生按钮和 DOM 事件监听器，并拦截环回地址上的请求。结果适用于本次测试的浏览器和示例页面。

| 初始 HTML | 脚本响应暂缓时 | 放行响应后 |
| --- | --- | --- |
| 按钮已启用 | 首次点击完成，`Seats: 0` | 加载后仍为 `Seats: 0`。再次点击变为 `Seats: 1` |
| 按钮已禁用 | 按钮仍禁用，`Seats: 0` | 等待中的点击使其变为 `Seats: 1` |

## 断言用户看得到的变化

`locator.click()` 会检查定位器是否只找到一个元素，以及该元素是否可见、稳定、能接收事件且已启用。只要按钮已启用，即使应用尚未注册监听器，浏览器也能派发点击事件。`await expect(status).toHaveText('Seats: 1')` 用来验证应用实际作出了响应。断言重试可以等待延迟出现的更新，却无法重放一次未被处理的点击。 [Playwright 可操作性检查](https://playwright.dev/docs/actionability)

固定等待时间只是在估算初始化需要多久。初始化慢时可能超时，快时会白等，用户也仍可能点得太早。应在应用能够处理操作时启用按钮。本例中的时机就是监听器注册完成之后。
