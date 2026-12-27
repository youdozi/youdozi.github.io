---
{
  "language": "en",
  "translationKey": "2026-12-28-playwright-click-before-hydration",
  "routeSlug": "2026-12-28-playwright-click-before-hydration",
  "title": "Why a Playwright click can succeed before the button works",
  "description": "Reproduce a lost first click before a page attaches its event listener, then make Playwright wait by disabling the button in the initial HTML.",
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
  "reviewScope": "Checked both button states on arm64 macOS 27.2.1 with Node.js 24.13.0, Playwright 1.66.1, and Chrome Headless Shell 161.0.8219.4.",
  "reviewSources": [
    "https://playwright.dev/docs/navigations#hydration",
    "https://playwright.dev/docs/actionability",
    "https://github.com/microsoft/playwright/releases/tag/v1.66.1"
  ]
}
---

A Playwright `locator.click()` can finish successfully while the page still shows the old state. If the initial HTML contains an enabled button and JavaScript attaches its listener later, a click in that gap can go unhandled. Put `disabled` in the initial HTML and enable the button after attaching its listener. Playwright then waits for the button to become enabled before clicking. [Playwright's guide to hydration](https://playwright.dev/docs/navigations#hydration)

## Hold the listener script on purpose

Hydration is the process of making already-rendered HTML interactive. This example models one part of it in plain JavaScript. The page has an **Add seat** button and a visible `Seats: 0` status. Playwright intercepts the loopback URL and serves the HTML itself. It holds the async `/bind.js` response until the test explicitly releases it, so there is no server to start and the order is independent of network speed.

![The initial HTML branches into enabled and disabled buttons. The enabled button leaves the count at zero until a second click after binding. The disabled button waits until binding and reaches one with one click.](/assets/img/architecture/2026-12-28-playwright-click-before-hydration-en.svg)

In the first test, the click finishes while the script is still held. The status remains at zero even after the script loads. The next click changes it to one. In the second test, the HTML already marks the button as disabled. The test starts a click, checks the initial disabled state and status, then releases the script. The script registers the listener before enabling the button, allowing the pending click to update the status.

## Run the two tests

In an empty directory with Node.js 24, run the setup commands and save the JavaScript below as `hydration.spec.js`. The install pins the tested version. [Playwright v1.66.1 release](https://github.com/microsoft/playwright/releases/tag/v1.66.1)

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

Both tests passed on arm64 macOS 27.2.1 with Node.js 24.13.0, Playwright 1.66.1, and Chrome Headless Shell 161.0.8219.4. The example exercises a native button with a plain DOM listener and intercepted loopback requests. Its results cover that browser and fixture.

| Initial HTML | With the script held | After release |
| --- | --- | --- |
| Button enabled | First click finishes, `Seats: 0` | Still `Seats: 0` at load. A second click changes it to `Seats: 1` |
| Button disabled | Button is disabled, `Seats: 0` | The pending click changes it to `Seats: 1` |

## Assert the change a user can see

For `locator.click()`, Playwright checks that the locator identifies one element and that it is visible, stable, able to receive events, and enabled. A browser can dispatch an event to an enabled button before the application has a handler for it. The status assertion `await expect(status).toHaveText('Seats: 1')` verifies the application's response. Retrying that assertion can accommodate a delayed update, but it cannot replay a click that went unhandled. [Playwright actionability checks](https://playwright.dev/docs/actionability)

A fixed sleep guesses how long initialization takes. A slower run can still exceed it, a faster run wastes time, and a user can still click too early. Tie the button's enabled state to the point when its handler can perform the action. Here that point is immediately after registering the listener.
