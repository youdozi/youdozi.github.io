---
{
  "language": "en",
  "translationKey": "2026-12-20-gnm-camera-resize",
  "routeSlug": "2026-12-20-gnm-camera-resize",
  "title": "Why swapping width and height leaves the focal length unchanged in Google GNM",
  "description": "An 800×600 example gives a focal length of 866.03 pixels in either order. Use Python to catch the shift in the principal point after cropping.",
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
  "reviewScope": "Reproduced the GNM Prediction equations with both input orders in Python 3.13.0.",
  "reviewSources": [
    "https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/README.md",
    "https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/gnm/prediction/README.md",
    "https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/gnm/prediction/predictors/core/camera.py"
  ]
}
---

If a marker drifts down and left on a cropped portrait, **check the order of the dimensions passed to the camera function**. In this 800×600 example, reversing them leaves the focal length unchanged but moves the principal point 50 pixels left and 50 pixels down in the resized crop.

## From array shape to camera parameters

Google [released GNM Prediction on December 17](https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/README.md) to estimate 3D head meshes from images or monocular video. The [GMR example](https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/gnm/prediction/README.md) reads `height, width = image.shape[:2]` and reverses the order in `PinholeIntrinsics.from_image_sizes([(width, height)])`. It then maps the camera matrix into the region of interest (ROI) used for cropping.

The [camera implementation](https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/gnm/prediction/predictors/core/camera.py) assumes a 60° diagonal field of view. It divides the diagonal by 2 × tan(30°) to estimate focal length f. Both orders give a 1,000-pixel diagonal. The principal point, where the optical axis meets the image plane, is set to (width/2, height/2). Its coordinates trade places.

![Width first maps (400, 300) to (100, 100). Height first maps (300, 400) to (50, 150).](/assets/img/architecture/2026-12-20-gnm-camera-resize-en.svg)

## Save as probe.py and run python3 probe.py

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

![WH and HW have equal focal lengths but different crop coordinates of (100, 100) and (50, 150).](/assets/img/architecture/2026-12-20-gnm-camera-resize-terminal.png)

I ran this with Python 3.13.0. The last three columns show f, x and y. Take a 400×400 square starting at (200, 100) from the top left and resize it to 200×200. With WH the original principal point lands in the center of this particular crop. With HW, x decreases and y increases. Image y increases downward.

## Why a square test passes

Swapping equal dimensions changes nothing. Use a rectangular fixture and assert both coordinates. GNM left-multiplies the camera matrix by the ROI transform after expansion and aspect adjustment. Use that final ROI if it differs from the initial detection box. This exercise covers translation and scaling only. It does not measure inference or face detection accuracy.

[Related exercise · Map Cinetic captions to frames](/en/posts/2026-12-20-cinetic-caption-frame-check/)
