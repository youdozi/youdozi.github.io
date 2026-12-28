---
{
  "title": "스크롤하면 팝오버가 버튼에서 떨어지는 이유와 Floating UI autoUpdate",
  "description": "스크롤 컨테이너의 버튼과 body에 붙인 fixed 팝오버의 좌표를 재서 computePosition 1회 호출, autoUpdate 기본 설정, cleanup 이후를 비교합니다.",
  "language": "ko",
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
  "reviewScope": "Floating UI 공식 문서와 @floating-ui/dom 1.8.1 기준으로 로컬 Chrome에서 스크롤 전후 좌표 및 cleanup 이후 갱신 호출을 확인했다.",
  "reviewSources": [
    "https://floating-ui.com/docs/computeposition",
    "https://floating-ui.com/docs/autoupdate"
  ]
}
---

스크롤 영역 안의 버튼을 기준으로 `body`에 붙인 `position: fixed` 팝오버를 배치할 때, [`computePosition()`](https://floating-ui.com/docs/computeposition)을 한 번만 호출하면 스크롤 뒤에도 팝오버에 적용한 좌표는 그대로입니다. 팝오버가 열린 동안 [`autoUpdate()`](https://floating-ui.com/docs/autoupdate)에 좌표를 계산하고 적용하는 함수를 넘기면 버튼을 따라갑니다. 닫을 때는 반환된 함수(`cleanup`)를 호출합니다.

## 스크롤 전후에 같은 좌표를 잰다

버튼은 높이 280px인 스크롤 컨테이너 안에 둡니다. 팝오버는 컨테이너 밖의 `document.body`에 추가합니다. CSS의 `position: fixed`와 함께 `strategy: 'fixed'`를 지정합니다. 이 레이아웃에서 팝오버의 기준은 뷰포트입니다. `placement: 'bottom-start'`는 왼쪽에서 오른쪽으로 쓰는 이 예제에서 팝오버의 왼쪽을 버튼의 왼쪽에 맞추고, 위쪽을 버튼의 아래쪽에 맞춥니다. 미들웨어는 사용하지 않습니다.

![팝오버를 붙이고 초기 좌표를 적용한 뒤 120px 스크롤한다. 한 번만 계산한 팝오버는 제자리에 있고 autoUpdate를 켜면 버튼을 따라간다. cleanup과 제거 후 160px까지 스크롤해 갱신 호출을 확인한다.](/assets/img/architecture/2026-12-28-floating-ui-autoupdate-scroll-ko.svg)

그림의 오른쪽 분기는 `autoUpdate` 기본 설정과 `ancestorScroll`만 켠 대조군에 해당합니다. 닫을 때 두 경우 모두 `cleanup`을 호출한 뒤 팝오버를 제거합니다. 한 번만 계산한 경우에는 제거만 합니다.

Node.js 24.13.0에서 새 임시 폴더를 만들고 다음 두 명령을 실행합니다. 명령 사이에 아래 HTML을 `index.html`로 저장합니다. 브라우저에서 `http://127.0.0.1:5173/`을 열면 세 경우를 순서대로 실행하고 페이지에 JSON을 표시합니다.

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

각 실행에서 스크롤을 0으로 되돌리고 첫 좌표가 적용될 때까지 기다립니다. 스크롤 리스너를 먼저 등록한 뒤 `scrollTop`을 변경하고, `scroll` 이벤트와 두 번의 `requestAnimationFrame`, 마지막으로 시작된 좌표 계산을 기다립니다. 닫은 뒤에는 `scrollTop`을 120에서 160으로 바꿔 같은 절차로 대기하고, 새 갱신 호출과 제거한 요소의 인라인 `left`·`top` 변경 여부를 확인합니다.

## Chrome에서 측정한 위치

macOS 27.2.1 arm64의 헤드리스 Chrome 159.0.8154.113에서 뷰포트를 800 × 600으로 고정하고 세 번 실행했습니다. 표는 세 실행에서 일치한 `getBoundingClientRect()`의 좌상단 `(left, top)`이며 단위는 CSS px입니다.

| 방식 | 버튼 (0 → 120) | 팝오버 (0 → 120) | 닫은 뒤 추가 갱신 호출 |
| --- | --- | --- | --- |
| `computePosition` 1회 | (64, 204) → (64, 84) | (64, 236) → (64, 236) | 0 |
| `autoUpdate` 기본 설정 | (64, 204) → (64, 84) | (64, 236) → (64, 116) | 0 |
| `ancestorScroll`만 사용 | (64, 204) → (64, 84) | (64, 236) → (64, 116) | 0 |

버튼 높이는 32px입니다. 기본 설정에서는 버튼의 윗부분과 팝오버의 윗부분 간격이 스크롤 뒤에도 32px이어서 두 요소가 맞닿았습니다. 따로 실행한 대조군에서는 `ancestorScroll`만으로 같은 위치를 얻었고 120px 스크롤 구간에 갱신이 한 번 호출됐습니다. 기본 설정에는 다른 관찰 옵션도 있으므로 그 경우의 호출을 스크롤 리스너 하나의 결과로 해석할 수는 없습니다.

닫은 뒤 버튼은 세 경우 모두 (64, 44)로 이동했습니다. `autoUpdate`를 쓴 두 경우에서 추가 갱신 호출은 0회였고 제거한 요소의 인라인 좌표도 그대로였습니다. 이 결과는 위 환경에서 해당 스크롤을 관찰한 범위에 한합니다. 성능, 포커스·키보드 동작을 포함한 접근성, 다른 브라우저, 스크롤 외의 갱신 조건은 검증 범위에서 제외했습니다.
