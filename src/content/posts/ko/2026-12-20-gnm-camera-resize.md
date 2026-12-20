---
{
  "language": "ko",
  "translationKey": "2026-12-20-gnm-camera-resize",
  "routeSlug": "2026-12-20-gnm-camera-resize",
  "title": "Google GNM에서 사진의 가로와 세로를 바꾸면 왜 초점거리는 그대로일까?",
  "description": "800×600 사진의 크기를 거꾸로 넘겨도 초점거리는 866.03픽셀입니다. Python으로 카메라 주점이 이동하는 이유와 잘라낸 영역에서 오류를 찾는 방법을 확인합니다.",
  "categories": [
    "ai"
  ],
  "tags": [
    "gnm",
    "python",
    "computer-vision",
    "camera"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T23:31:39+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "GNM Prediction 소스의 계산식을 Python 3.13.0으로 재현하고 두 입력 순서를 비교했습니다.",
  "reviewSources": [
    "https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/README.md",
    "https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/gnm/prediction/README.md",
    "https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/gnm/prediction/predictors/core/camera.py"
  ]
}
---

사진에서 얼굴을 잘라 크기를 줄였더니 표시한 점이 왼쪽 아래로 밀린다면 어디부터 확인할까요? **이미지 배열에서 읽은 높이와 너비를 카메라 함수에 어떤 순서로 넘겼는지** 먼저 보세요. 800×600 예제에서 두 값을 바꿔도 초점거리는 같았지만, 잘라낸 화면의 기준점은 왼쪽으로 50픽셀, 아래로 50픽셀 이동했습니다.

## 배열에서 읽은 순서와 함수가 받는 순서

Google이 [12월 17일 공개한 GNM Prediction](https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/README.md)은 사진이나 단안 영상에서 3D 머리 형상을 추정합니다. [공식 GMR 예제](https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/gnm/prediction/README.md)는 `height, width = image.shape[:2]`로 크기를 읽고 `PinholeIntrinsics.from_image_sizes([(width, height)])`로 순서를 바꿉니다. 이어서 실제로 잘라낼 관심 영역(ROI)에 맞춰 카메라 행렬을 변환합니다.

[카메라 구현](https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/gnm/prediction/predictors/core/camera.py)은 대각선 화각을 60도로 가정합니다. 초점거리 f는 대각선 길이를 2 × tan(30°)로 나눈 값입니다. 가로와 세로를 바꿔도 대각선은 1,000픽셀입니다. 반면 광축이 영상과 만나는 점인 주점은 이 모델에서 (너비/2, 높이/2)로 잡으므로 두 좌표가 뒤바뀝니다.

![가로부터 넘기면 주점이 (400, 300)에서 (100, 100)으로, 세로부터 넘기면 (300, 400)에서 (50, 150)으로 바뀝니다.](/assets/img/architecture/2026-12-20-gnm-camera-resize-ko.svg)

## probe.py로 저장하고 python3 probe.py 실행

```python
from math import hypot, radians, tan

def intrinsics(w, h):
    f = hypot(w, h) / (2 * tan(radians(30)))
    return f, w / 2, h / 2

def crop(f, x, y):
    return f / 2, (x - 200) / 2, (y - 100) / 2

h, w = 600, 800
good = intrinsics(w, h)
bad = intrinsics(h, w)
assert good[0] == bad[0]
for label, values in [("WH", good), ("HW", bad)]:
    for stage, row in [("full", values), ("crop", crop(*values))]:
        print(label, stage, *(round(v, 2) for v in row))
assert crop(*good)[1:] == (100, 100)
assert crop(*bad)[1:] == (50, 150)
```

![Python 출력에서 WH와 HW의 초점거리는 같고 축소 뒤 주점은 각각 (100, 100)과 (50, 150)입니다.](/assets/img/architecture/2026-12-20-gnm-camera-resize-terminal.png)

Python 3.13.0에서 실행했습니다. 출력의 마지막 세 열은 f, x, y입니다. 원본 왼쪽 위를 기준으로 (200, 100)에서 시작하는 400×400 영역을 200×200으로 줄였습니다. 정상 입력에서는 원본 주점이 잘라낸 영역의 정중앙에 옵니다. HW에서는 x가 작아지고 y가 커집니다. 이미지에서 y는 아래쪽으로 증가합니다.

## 정사각형 테스트가 놓치는 오류

정사각형 입력에서는 가로와 세로를 바꿔도 결과가 같습니다. 회귀 테스트에는 직사각형을 넣고 주점 두 좌표까지 검사하세요. 실제 GNM은 확장과 종횡비 조정을 마친 ROI의 변환 행렬을 카메라 행렬 왼쪽에 곱합니다. 처음 검출한 상자와 최종 ROI가 다르면 최종 값을 쓰세요. 이 실습은 단순한 평행이동과 축소만 계산했습니다. 모델 추론이나 얼굴 검출 정확도는 측정하지 않았습니다.

[함께 읽기 · Cinetic 자막을 프레임 번호로 바꾸는 법](/ko/posts/2026-12-20-cinetic-caption-frame-check/)
