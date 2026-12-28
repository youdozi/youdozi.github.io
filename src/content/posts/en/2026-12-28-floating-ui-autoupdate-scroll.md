---
{
  "title": "Keep a Popover Anchored While Scrolling with Floating UI autoUpdate",
  "description": "Measure a fixed popover and its anchor button before and after scrolling, then verify that Floating UI cleanup stops position updates.",
  "language": "en",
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
  "reviewScope": "Checked the official Floating UI docs and measured scroll coordinates and post-cleanup update calls with @floating-ui/dom 1.8.1 in local Chrome.",
  "reviewSources": [
    "https://floating-ui.com/docs/computeposition",
    "https://floating-ui.com/docs/autoupdate"
  ]
}
---

When you append a `position: fixed` popover to `body` and anchor it to a button inside a scroll container, one call to [`computePosition()`](https://floating-ui.com/docs/computeposition) leaves the applied coordinates in place after scrolling. Pass a function that calculates and applies new coordinates to [`autoUpdate()`](https://floating-ui.com/docs/autoupdate) while the popover is open so it follows the button. Call the returned function (`cleanup`) when the popover closes.

## Measure the same coordinates before and after scrolling

Place the button inside a 280px-high scroll container and append the popover to `document.body` outside that container. Pair CSS `position: fixed` with `strategy: 'fixed'`. In this layout, the popover is positioned relative to the viewport. With `placement: 'bottom-start'` in this left-to-right example, the popover’s left edge aligns with the button’s left edge, and its top edge meets the button’s bottom edge. The example uses no middleware.

![Mount the popover, apply its initial coordinates, then scroll to 120 pixels. With one calculation the popover stays put. With autoUpdate it follows the button. Run cleanup, remove the popover, and scroll to 160 pixels to check for further updates.](/assets/img/architecture/2026-12-28-floating-ui-autoupdate-scroll-en.svg)

The right branch covers both the default `autoUpdate` settings and the control with only `ancestorScroll` enabled. On close, both call `cleanup` before removing the popover. The one-call case just removes it.

Using Node.js 24.13.0 in a new temporary directory, run these two commands. Between them, save the HTML below as `index.html`. Open `http://127.0.0.1:5173/` in a browser to run the three cases in sequence and see the JSON on the page.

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

Each run resets the scroll position to 0 and waits for the initial coordinates to be applied. The code attaches the scroll listener before changing `scrollTop`, then awaits the `scroll` event, two `requestAnimationFrame` callbacks, and the last position calculation that started. After closing, it changes `scrollTop` from 120 to 160 and waits the same way, checking for new update calls and changes to the removed element’s inline `left` and `top`.

## Coordinates measured in Chrome

The example ran three times in headless Chrome 159.0.8154.113 on macOS 27.2.1 arm64 with an 800 × 600 viewport. All three runs agreed on these top-left `(left, top)` values from `getBoundingClientRect()`, in CSS px.

| Mode | Button (0 → 120) | Popover (0 → 120) | Further update calls after close |
| --- | --- | --- | --- |
| One `computePosition` call | (64, 204) → (64, 84) | (64, 236) → (64, 236) | 0 |
| Default `autoUpdate` | (64, 204) → (64, 84) | (64, 236) → (64, 116) | 0 |
| Only `ancestorScroll` | (64, 204) → (64, 84) | (64, 236) → (64, 116) | 0 |

The button is 32px high. With the default settings, the popover’s top remained 32px below the button’s top after scrolling, so the edges still met. The separate control reached the same position using only `ancestorScroll`, with one update call during the 120px scroll. The default settings have other observation options enabled, so this measurement cannot attribute the default case’s calls to the scroll listener alone.

After closing, the button moved to (64, 44) in all three cases. Both `autoUpdate` cases recorded zero further update calls and retained the removed element’s inline coordinates. The result covers this scroll sequence in the stated environment. Performance, accessibility including focus and keyboard behavior, other browsers, and update triggers besides scrolling were outside the test scope.
