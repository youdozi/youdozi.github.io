---
{
  "language": "zh-CN",
  "translationKey": "2026-12-20-gnm-camera-resize",
  "routeSlug": "2026-12-20-gnm-camera-resize",
  "title": "Google GNM 中把宽高传反了，为什么焦距还是一样？",
  "description": "一张 800×600 的图片，无论按哪种顺序输入，焦距都是 866.03 像素。用 Python 检查裁剪后主点的偏移，找出宽高顺序错误。",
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
  "reviewScope": "用 Python 3.13.0 复现 GNM Prediction 的计算公式，对比两种输入顺序。",
  "reviewSources": [
    "https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/README.md",
    "https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/gnm/prediction/README.md",
    "https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/gnm/prediction/predictors/core/camera.py"
  ]
}
---

如果人像经过裁剪和缩放后，标记点偏向左下方，先检查**传给相机函数的宽高顺序**。在这个 800×600 的例子里，颠倒顺序后焦距没变，主点却在缩放后的图中向左、向下各偏移了 50 像素。

## 从数组形状到相机参数

Google [于 12 月 17 日发布了 GNM Prediction](https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/README.md)，可以根据图像或单目视频估计三维头部网格。[官方 GMR 示例](https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/gnm/prediction/README.md) 用 `height, width = image.shape[:2]` 读取尺寸，随后在 `PinholeIntrinsics.from_image_sizes([(width, height)])` 中把宽放在前面。接着将相机矩阵转换到实际裁剪的感兴趣区域（ROI）坐标系。

[相机实现](https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/gnm/prediction/predictors/core/camera.py) 假设对角视场角为 60°，将对角线长度除以 2 × tan(30°) 得到焦距 f。两种顺序下对角线都长 1,000 像素。光轴与成像平面的交点称为主点。这里主点取 (宽/2, 高/2)，宽高传反时，两个坐标也会互换。

![宽在前时 (400, 300) 变成 (100, 100)，高在前时 (300, 400) 变成 (50, 150)。](/assets/img/architecture/2026-12-20-gnm-camera-resize-zh-CN.svg)

## 保存为 probe.py，运行 python3 probe.py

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

![WH 和 HW 的焦距相同，裁剪缩放后的主点分别为 (100, 100) 和 (50, 150)。](/assets/img/architecture/2026-12-20-gnm-camera-resize-terminal.png)

在 Python 3.13.0 中运行后，输出的最后三列依次是 f、x、y。以原图左上角为原点，从 (200, 100) 开始截取 400×400 的正方形，再缩放到 200×200。按 WH 顺序输入时，原图主点恰好落在这个区域的中心。换成 HW 后，x 变小，y 变大。图像坐标的 y 轴向下，所以点会下移。

## 为什么用正方形测试看不出问题

正方形的宽高相等，调换顺序不会影响结果。回归测试要用长方形图片，并同时检查主点的两个坐标。GNM 会用扩展和调整宽高比之后的 ROI 变换矩阵左乘相机矩阵。如果初始检测框和最终 ROI 不同，请用后者。本例只计算平移与缩放，没有运行模型推理，也没有测量人脸检测精度。

[延伸练习 · 将 Cinetic 字幕时间转换为帧编号](/zh-CN/posts/2026-12-20-cinetic-caption-frame-check/)
