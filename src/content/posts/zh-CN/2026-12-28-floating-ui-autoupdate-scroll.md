---
{
  "title": "用 Floating UI 的 autoUpdate 让弹出层在滚动时跟随按钮",
  "description": "测量滚动前后固定定位的弹出层和锚点按钮的坐标，再确认调用 cleanup 后位置更新是否停止。",
  "language": "zh-CN",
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
  "reviewScope": "核对 Floating UI 官方文档，并在本地 Chrome 中使用 @floating-ui/dom 1.8.1 测量滚动前后的坐标及 cleanup 后的更新调用。",
  "reviewSources": [
    "https://floating-ui.com/docs/computeposition",
    "https://floating-ui.com/docs/autoupdate"
  ]
}
---

如果按钮位于滚动容器内，而固定定位（`position: fixed`）的弹出层挂在 `body` 下，只调用一次 [`computePosition()`](https://floating-ui.com/docs/computeposition)，滚动后已应用的坐标就会停在原处。弹出层打开期间，把计算并应用坐标的函数交给 [`autoUpdate()`](https://floating-ui.com/docs/autoupdate)，弹出层就会跟随按钮。关闭时调用返回的函数（`cleanup`）。

## 测量滚动前后的同一组坐标

把按钮放在高度为 280px 的滚动容器里，把弹出层添加到容器外的 `document.body`。CSS 使用 `position: fixed`，并指定 `strategy: 'fixed'`。在这个布局中，弹出层以视口为定位基准。这个示例从左向右排版，`placement: 'bottom-start'` 让弹出层左边缘对齐按钮左边缘，上边缘贴住按钮下边缘。示例没有使用中间件。

![挂载弹出层并应用初始坐标，再滚动到 120 像素。只计算一次时，弹出层留在原位；使用 autoUpdate 时，弹出层跟随按钮。调用 cleanup 并移除弹出层后，再滚动到 160 像素检查是否还有更新。](/assets/img/architecture/2026-12-28-floating-ui-autoupdate-scroll-zh-CN.svg)

图中右侧的分支对应两种情况：使用 `autoUpdate` 默认设置，以及只启用 `ancestorScroll` 的对照组。关闭时，两种情况都先调用 `cleanup`，再移除弹出层。只计算一次的情况直接移除弹出层。

使用 Node.js 24.13.0，在新建的临时目录中执行以下两条命令。在两条命令之间，把下面的 HTML 保存为 `index.html`。在浏览器中打开 `http://127.0.0.1:5173/`，页面会依次运行三种情况并显示 JSON 结果。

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

每种情况都先将滚动位置复位到 0，等待初始坐标应用到弹出层。代码先注册滚动监听器，再修改 `scrollTop`，然后等待 `scroll` 事件、两次 `requestAnimationFrame` 回调，以及最后一次启动的坐标计算完成。关闭后，将 `scrollTop` 从 120 改为 160，按同样的方式等待，再检查是否有新的更新调用，以及已移除元素的内联 `left` 和 `top` 是否变化。

## Chrome 中测得的坐标

在 macOS 27.2.1 arm64 上使用无头 Chrome 159.0.8154.113，将视口固定为 800 × 600，运行了三次。下表是三次结果一致的左上角坐标 `(left, top)`，由 `getBoundingClientRect()` 读取，单位为 CSS px。

| 方式 | 按钮（0 → 120） | 弹出层（0 → 120） | 关闭后的额外更新调用 |
| --- | --- | --- | --- |
| 调用一次 `computePosition` | (64, 204) → (64, 84) | (64, 236) → (64, 236) | 0 |
| `autoUpdate` 默认设置 | (64, 204) → (64, 84) | (64, 236) → (64, 116) | 0 |
| 只启用 `ancestorScroll` | (64, 204) → (64, 84) | (64, 236) → (64, 116) | 0 |

按钮高 32px。使用默认设置时，滚动后弹出层顶部仍在按钮顶部下方 32px，因此两者的边缘依然相接。单独运行的对照组只启用 `ancestorScroll` 也得到了相同的位置，滚动 120px 时调用了一次更新函数。默认设置还启用了其他观察选项，因此不能把默认设置下的调用全归因于滚动监听器。

关闭后，三种情况下按钮都移动到了 (64, 44)。使用 `autoUpdate` 的两种情况中，额外更新调用都是 0 次，已移除元素的内联坐标也没有变化。结果仅限于上述环境中的这组滚动操作。验证范围不包括性能、焦点和键盘操作等无障碍行为、其他浏览器，以及滚动以外的更新条件。
