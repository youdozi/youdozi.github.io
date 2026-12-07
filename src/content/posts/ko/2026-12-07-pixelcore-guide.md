---
{
  "title": "PixelCore 사용법 — AI 에이전트로 조명이 살아 있는 픽셀 아트 만들기",
  "description": "PixelCore의 WebGL2 엔진이 레이어와 조명을 합성하는 흐름을 살펴보고, 비가 그친 밤의 정류장을 6초 루프로 만드는 예시 프롬프트를 확인합니다.",
  "language": "ko",
  "translationKey": "2026-12-07-pixelcore-guide",
  "routeSlug": "2026-12-07-pixelcore-guide",
  "kind": "post",
  "publishedAt": "2026-12-07T18:36:21+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "pixelcore",
    "pixel-art",
    "ai-agent"
  ],
  "reviewedAt": "2026-12-07",
  "reviewStatus": "source-audited",
  "reviewScope": "검증 범위. xikhar/pixelcore의 고정 커밋에서 README, 엔진 진입점, 녹화 및 환경 점검 스크립트를 대조했다. 위 정류장 프롬프트는 적용 예시이며, 스킬 설치나 새 장면 렌더링은 실행하지 않았다.",
  "reviewSources": [
    "https://github.com/xikhar/pixelcore",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/pixelcore.js",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/gallery/source/render-passes-sheet.png",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/README.md",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/shot.mjs",
    "https://github.com/xikhar/pixelcore/tree/d6ed15e496217985402e6ef0f6c37bb6d35d7b42",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/gfx/renderer.js",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/selftest.mjs",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/harness.mjs"
  ]
}
---

비 오는 밤, 정류장의 램프가 켜지면 바닥 웅덩이에도 빛이 번진다. 카메라가 움직이면 가까운 표지판과 먼 건물이 서로 다른 속도로 지나간다. **PixelCore는 이런 픽셀 아트 장면을 AI 코딩 에이전트와 함께 만드는 오픈소스 스킬이다.** 작업 지침에 WebGL2 렌더링 엔진과 캡처 도구가 함께 들어 있어, 정지 이미지부터 반복 애니메이션과 작은 브라우저 게임까지 만들 수 있다. [PixelCore 공식 저장소](https://github.com/xikhar/pixelcore)

## 한 장면을 레이어·표면·빛·움직임으로 나눈다

PixelCore에서 정류장 장면을 만든다면, 먼저 전경 표지판과 중경 정류장, 원경 건물에 서로 다른 깊이를 준다. 같은 카메라 이동에도 가까운 표지판이 더 많이 움직이면 화면에 깊이감이 생긴다. 그다음 지붕과 바닥의 형태를 정하고, 젖은 바닥처럼 빛을 받았을 때 달라지는 표면에는 그에 맞는 재질을 설정한다.

엔진은 표면의 색상·방향·깊이·발광 정보를 바탕으로 조명과 그림자를 합성하고, 최종 색을 지정한 팔레트에 맞춘다. 그래서 램프 위치를 바꿀 때 장면 전체의 조명을 다시 계산할 수 있다. 공식 갤러리의 렌더링 단계 예제에는 기본 색상, 표면 방향, 깊이, 발광, 조명, 최종 프레임이 한 장에 담겨 있어 이 과정을 살펴볼 수 있다. [엔진 진입점](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/pixelcore.js) · [렌더링 단계 예제](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/gallery/source/render-passes-sheet.png)

![레이어·표면·빛·움직임 → 색상·표면 방향·깊이·발광 → 조명·그림자 합성 → 팔레트에 맞춘 최종 프레임.](/assets/img/architecture/pixelcore-guide-ko.svg)

## 첫 실습 · 6초짜리 야간 정류장 루프

공식 README는 아래 명령으로 현재 프로젝트에 스킬을 설치하는 방법을 안내한다. 결과물을 열려면 WebGL2를 지원하는 브라우저가 필요하다. 캡처·녹화 스크립트는 Node.js 22 이상과 Chrome 또는 Chromium을 사용한다. `ffmpeg`가 있으면 MP4나 GIF를 만들 수 있고, 없으면 녹화 도구가 PNG 프레임 시퀀스를 남긴다. [설치와 실행 환경](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/README.md) · [녹화 스크립트](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs)

```bash
npx skills add xikhar/pixelcore
```

첫 작업으로는 게임 전체보다 **빛 하나와 반복 동작 하나가 있는 장면**이 다루기 쉽다. 해상도, 구도, 움직일 대상, 결과물 형식을 프롬프트에 넣는다.

```text
PixelCore로 320×180 픽셀 아트 장면과 6초 반복 애니메이션을 만들어 줘.

장면은 비가 그친 밤의 작은 버스 정류장이야.
전경에는 표지판, 중경에는 정류장과 웅덩이, 원경에는 건물을 배치해.
배경은 짙은 남색 계열로 두고, 정류장의 주황색 램프가
젖은 바닥에 비치도록 만들어 줘.

카메라는 고정하고 물결이 잔잔하게 움직이도록 해.
6초가 지나 처음으로 돌아갈 때 빛과 물결이 갑자기 튀지 않게 해 줘.

브라우저에서 볼 수 있는 HTML과 대표 PNG 한 장을 전달해 줘.
ffmpeg가 있으면 MP4도 만들어 줘.
```

결과를 확인할 때는 먼저 정지 프레임에서 **램프가 비추는 바닥과 반사 위치가 맞는지** 본다. 그다음 영상이 끝에서 처음으로 넘어가는 구간을 반복 재생한다. 물결이나 밝기가 그 지점에서 튄다면, 장면 전체를 다시 만드는 대신 해당 애니메이션의 주기부터 조정한다. PixelCore의 `shot.mjs`는 프레임과 조명 단계별 이미지를 캡처할 수 있고, `record.mjs`는 일정한 시간 간격으로 프레임을 기록한다. [캡처 스크립트](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/shot.mjs) · [녹화 스크립트](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs)

PixelCore를 게임 제작에 적용한다면, **한 화면에서 조명과 움직임의 방향을 잡는 프로토타입**으로 시작할 수 있다. 화면의 분위기가 정해지면 같은 장면에서 램프 색, 그림자, 물결만 바꿔 비교하기 쉽다. 캐릭터 조작까지 붙이는 경우에는 프레임의 모양과 함께 키 입력, 이동, 충돌도 플레이하면서 확인해야 한다.

*검증 범위. `xikhar/pixelcore`의 고정 커밋에서 README, 엔진 진입점, 녹화 및 환경 점검 스크립트를 대조했다. 위 정류장 프롬프트는 적용 예시이며, 스킬 설치나 새 장면 렌더링은 실행하지 않았다.* [확인한 커밋](https://github.com/xikhar/pixelcore/tree/d6ed15e496217985402e6ef0f6c37bb6d35d7b42)
