---
{
  "language": "ko",
  "translationKey": "2026-12-28-playwright-click-before-hydration",
  "routeSlug": "2026-12-28-playwright-click-before-hydration",
  "title": "Playwright 클릭이 성공했는데 버튼이 동작하지 않는 이유",
  "description": "이벤트 리스너가 연결되기 전에 첫 클릭이 무시되는 상황을 재현하고, 초기 HTML에서 버튼을 비활성화해 Playwright가 기다리게 합니다.",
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
  "reviewScope": "arm64 macOS 27.2.1에서 Node.js 24.13.0, Playwright 1.66.1, Chrome Headless Shell 161.0.8219.4로 두 버튼 상태를 확인했습니다.",
  "reviewSources": [
    "https://playwright.dev/docs/navigations#hydration",
    "https://playwright.dev/docs/actionability",
    "https://github.com/microsoft/playwright/releases/tag/v1.66.1"
  ]
}
---

Playwright의 `locator.click()`이 성공해도 화면이 그대로일 수 있습니다. 처음 받은 HTML의 버튼은 활성 상태인데 자바스크립트가 나중에 이벤트 리스너를 달면, 그 사이의 클릭은 처리되지 않을 수 있습니다. 초기 HTML에 `disabled`를 넣고 리스너를 연결한 뒤 버튼을 활성화하면 Playwright는 버튼이 활성화될 때까지 기다렸다가 클릭합니다. [Playwright 하이드레이션 문서](https://playwright.dev/docs/navigations#hydration)

## 리스너 스크립트 응답을 보류하기

하이드레이션은 렌더링된 HTML을 상호작용할 수 있는 상태로 만드는 과정입니다. 예제는 그중 한 부분을 순수 자바스크립트로 재현합니다. 페이지에는 **Add seat** 버튼과 `Seats: 0` 상태 표시가 있습니다. Playwright가 루프백 URL 요청을 가로채 HTML을 직접 응답합니다. 비동기 스크립트 `/bind.js` 응답은 테스트가 명시적으로 풀어 줄 때까지 보류합니다. 별도 서버가 필요 없고 네트워크 속도에 따라 순서가 바뀌지 않습니다.

![초기 HTML에서 활성 버튼과 비활성 버튼으로 나뉩니다. 활성 버튼에서는 리스너를 연결한 뒤 다시 클릭해야 좌석 수가 1이 됩니다. 비활성 버튼에서는 연결이 끝날 때까지 기다렸다가 클릭 한 번으로 1이 됩니다.](/assets/img/architecture/2026-12-28-playwright-click-before-hydration-ko.svg)

첫 번째 테스트에서는 스크립트를 보류한 상태에서 클릭이 완료됩니다. 스크립트가 로드된 뒤에도 좌석 수는 0이고, 다시 클릭하면 1이 됩니다. 두 번째 테스트의 HTML에는 처음부터 `disabled`가 있습니다. 테스트는 클릭을 시작한 뒤 버튼이 비활성 상태이고 좌석 수가 0임을 확인하고 스크립트 응답을 풀어 줍니다. 스크립트가 리스너를 연결한 후 버튼을 활성화하면 대기하던 클릭이 좌석 수를 바꿉니다.

## 테스트 두 개 실행하기

Node.js 24가 있는 환경에서 빈 디렉터리에 아래 설치 명령을 실행하고 자바스크립트 코드를 `hydration.spec.js`로 저장합니다. 설치 명령은 실습에서 확인한 버전을 고정합니다. [Playwright v1.66.1 릴리스](https://github.com/microsoft/playwright/releases/tag/v1.66.1)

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

arm64 macOS 27.2.1에서 Node.js 24.13.0, Playwright 1.66.1, Chrome Headless Shell 161.0.8219.4로 두 테스트 모두 통과했습니다. 예제는 네이티브 버튼과 DOM 리스너를 사용하고 루프백 요청을 가로챕니다. 결과는 이 브라우저와 실습 페이지에서 확인한 범위입니다.

| 초기 HTML | 스크립트 응답 보류 중 | 응답을 풀어 준 뒤 |
| --- | --- | --- |
| 버튼 활성 | 첫 클릭 완료, `Seats: 0` | 로드 후에도 `Seats: 0`. 다시 클릭하면 `Seats: 1` |
| 버튼 비활성 | 버튼 비활성 상태, `Seats: 0` | 대기하던 클릭으로 `Seats: 1` |

## 사용자가 보는 변화를 검증하기

`locator.click()`은 로케이터가 요소 하나를 가리키는지, 요소가 보이고 안정적이며 이벤트를 받을 수 있고 활성화됐는지 확인합니다. 버튼이 활성 상태라면 앱이 리스너를 연결하기 전에도 브라우저가 클릭 이벤트를 보낼 수 있습니다. `await expect(status).toHaveText('Seats: 1')`로 앱이 실제로 반응했는지 확인합니다. 이 단언의 재시도는 화면 갱신이 늦어질 때 기다려 주지만, 처리되지 않은 클릭을 다시 보내지는 않습니다. [Playwright 동작 가능 여부 검사](https://playwright.dev/docs/actionability)

고정된 대기 시간은 초기화에 걸리는 시간을 추측합니다. 초기화가 더 느리면 실패할 수 있고, 빠르면 불필요하게 기다리며, 사용자는 여전히 너무 일찍 클릭할 수 있습니다. 앱이 동작을 처리할 준비가 된 시점에 버튼을 활성화합니다. 이 예제에서는 리스너를 연결한 직후입니다.
