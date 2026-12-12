---
{
  "title": "AI로 픽셀 아트 게임 만들기, 그림을 뽑기 전에 정할 것들",
  "description": "AI로 픽셀 아트 게임을 만들기 전에 논리 해상도, 정수 배율, 팔레트와 움직임 검사 조건을 정하는 법을 작은 지하 통로 프롬프트로 살펴봅니다.",
  "language": "ko",
  "translationKey": "2026-12-12-ai-pixel-art-game",
  "routeSlug": "2026-12-12-ai-pixel-art-game",
  "kind": "post",
  "publishedAt": "2026-12-12T11:56:08+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "pixel-art",
    "game-development",
    "ai-agent"
  ],
  "reviewedAt": "2026-12-12",
  "reviewStatus": "source-audited",
  "reviewScope": "Mopan 원문과 Godot 문서의 정수 배율 설명, Pixel Snapper와 PixelCore 자료를 대조했다. 지하 통로 예시의 배율은 설정값으로 계산했으며 게임 제작과 렌더링은 직접 실행하지 않았다.",
  "reviewSources": [
    "https://mopan.ai/blog/how-to-make-real-pixel-art-games-with-ai",
    "https://docs.godotengine.org/en/stable/tutorials/rendering/multiple_resolutions.html#stretch-scale-mode",
    "https://github.com/Hugo-Dz/spritefusion-pixel-snapper",
    "https://youdozi.github.io/ko/posts/2026-12-07-pixelcore-guide/",
    "https://news.hada.io/topic?id=38818"
  ]
}
---

정지 화면에서는 선명했던 캐릭터가 움직이자 윤곽선이 떨린다. 창 크기를 바꾸니 같은 타일의 테두리도 어떤 곳은 두껍고 어떤 곳은 얇다. 이런 문제는 스프라이트를 다시 생성하기 전에 **게임이 이미지를 어떻게 그리는지**부터 확인하면 원인을 좁힐 수 있다. AI에게 픽셀 아트 게임을 맡길 때는 화풍과 함께 기준 해상도, 확대 방식, 색상, 움직임을 검사할 수 있는 조건으로 적어 두는 편이 좋다. [Mopan 원문](https://mopan.ai/blog/how-to-make-real-pixel-art-games-with-ai)

## 논리 해상도는 화면에 보이는 세계의 크기다

논리 해상도는 게임이 먼저 장면을 그리는 캔버스 크기다. `320×180` 화면에 `16×16` 타일과 높이 24픽셀인 캐릭터를 놓으면, 캐릭터는 타일 한 칸 반 높이로 보인다. 이 화면을 `1920×1080`으로 키우면 6배다. 최근접 이웃 방식으로 확대하면 원본 픽셀 하나가 화면의 `6×6` 블록이 된다. 반면 2.5배에서는 같은 원본 픽셀도 화면에서 어떤 것은 2픽셀, 어떤 것은 3픽셀을 차지할 수 있다. 반복되는 타일이나 한 픽셀짜리 윤곽선에서 차이가 잘 드러난다. [Godot 다중 해상도 문서](https://docs.godotengine.org/en/stable/tutorials/rendering/multiple_resolutions.html#stretch-scale-mode)

`320×180`과 `640×360` 중 무엇을 고를지는 화면에 보여 줄 정보로 결정한다. 캐릭터의 실루엣과 발판만 읽히면 되는 게임은 작은 격자로도 충분히 설계할 수 있다. 얼굴 표정이나 장비 차이를 알아봐야 한다면 더 촘촘한 격자가 작업하기 쉽다. 이미 생성한 이미지에서 얼굴을 알아보려면 높이 48픽셀이 필요한데 게임 속 캐릭터는 24픽셀로 정했다면, **24픽셀에서 읽히는 형태로 다시 그릴지, 화면과 에셋의 기준 크기를 함께 바꿀지** 결정해야 한다. 격자 보정 도구는 어긋난 경계를 정리하는 데 도움이 되지만, 축소하면서 사라진 형태를 설계해 주지는 않는다. [Mopan의 생성 이미지 보정 사례](https://mopan.ai/blog/how-to-make-real-pixel-art-games-with-ai) · [Pixel Snapper](https://github.com/Hugo-Dz/spritefusion-pixel-snapper)

## 팔레트는 실제 플레이 화면에서 확인한다

빛나는 램프가 있는 지하 통로를 만든다고 하자. 배경 벽돌과 발판의 밝기가 비슷하면 그림은 풍부해 보여도 어디에 착지해야 하는지 읽기 어렵다. 첫 프레임을 흑백으로 바꿔 보면 이 문제를 찾기 쉽다. 캐릭터와 발판, 위험 요소를 서로 구분하기 어렵다면 색조를 더 넣기 전에 밝기 차이와 실루엣부터 조정한다. 먼 배경의 대비를 낮추는 것도 같은 이유에서다. [Mopan의 팔레트·레이어 설명](https://mopan.ai/blog/how-to-make-real-pixel-art-games-with-ai)

팔레트를 제한하기로 했다면 스프라이트 파일뿐 아니라 **합성한 프레임**도 살펴야 한다. 반투명한 노란빛을 벽 위에 올리면 벽과 빛이 섞이면서 목록에 없던 색이 생긴다. 작은 장면이라면 램프 주변을 밝기가 다른 두세 단계로 직접 그리는 방법이 간단하다. 광원이 움직여야 한다면 조명을 계산한 뒤 최종 색을 팔레트에 맞추는 방법도 있다. 후자의 렌더링 방식은 기존 PixelCore 글에서 더 자세히 다뤘다. [PixelCore 사용법](https://youdozi.github.io/ko/posts/2026-12-07-pixelcore-guide/)

## 한 방을 만들고, 정지 화면과 움직이는 화면을 둘 다 본다

첫 작업 범위를 캐릭터 한 명, 발판 하나, 램프 하나가 있는 방으로 정하면 무엇이 어긋났는지 찾기 쉽다. 아래는 그 방을 AI 코딩 에이전트에 맡기는 예시다.

```text
좌우 이동과 점프가 되는 작은 지하 통로를 만들어 줘.

게임은 320×180에 그리고, 16×16 타일과 높이 24픽셀의 캐릭터를 써.
최근접 이웃 방식으로 정수 배율만 적용하고, 남는 공간에는 여백을 둬.
색은 함께 제공한 팔레트에서 고르고, 램프 빛은 밝기 세 단계로 그려.
발판과 위험 요소는 흑백 화면에서도 배경과 구별되게 해 줘.

1280×720과 1366×768에서 각각 캡처해 줘.
실제 게임 표시 영역의 크기와 적용 배율을 기록하고,
천천히 걷고 점프할 때 윤곽선이 흔들리는 구간이 있는지 확인해 줘.
```

이 명세에서 `1280×720`과 `1366×768`은 모두 **4배 확대**를 기대한다. 두 번째 창에서는 `1280×720`을 그리고 남는 공간이 여백이 된다. 전체 창을 채우고 있다면 먼저 확대 설정을 확인한다. 정지 화면이 선명한데 이동 중에만 윤곽이 흔들린다면 카메라와 스프라이트를 화면에 배치할 때 좌표를 어떻게 처리하는지 살핀다. 주사율이 다른 환경에서 이동 속도가 달라진다면 프레임당 이동량과 시간 기준부터 점검한다. 세 증상을 나눠 보면 에셋을 다시 만드는 데 드는 시간을 줄일 수 있다. [Godot 정수 배율 설명](https://docs.godotengine.org/en/stable/tutorials/rendering/multiple_resolutions.html#stretch-scale-mode) · [Mopan의 카메라·움직임 설명](https://mopan.ai/blog/how-to-make-real-pixel-art-games-with-ai)

격자와 색상은 수치로 검사할 수 있다. 어디로 뛰어야 할지 한눈에 보이는지, 착지 동작에 무게가 느껴지는지는 직접 플레이하면서 판단해야 한다. 첫 방에서 두 가지를 확인한 뒤 같은 규칙으로 다음 방을 만들면, 에셋이 늘어나도 비교할 기준이 생긴다.

*위 통로는 원문의 원칙을 적용한 예시다. 배율은 설정값으로 계산했으며 게임 제작과 렌더링은 직접 실행하지 않았다.* [GeekNews 소개 글](https://news.hada.io/topic?id=38818)
