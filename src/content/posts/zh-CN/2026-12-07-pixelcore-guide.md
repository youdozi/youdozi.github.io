---
{
  "title": "PixelCore 使用指南 — 用 AI 智能体制作带光照的像素艺术",
  "description": "了解 PixelCore 的 WebGL2 引擎如何合成图层和光照，再看一条示例提示词，制作雨后公交站的 6 秒循环动画。",
  "language": "zh-CN",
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
  "reviewScope": "验证范围。核对了 xikhar/pixelcore 固定提交中的 README、引擎入口、录制脚本和环境检查脚本。上面的公交站提示词是用法示例。验证未包含安装技能或渲染新场景。",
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

雨夜里，公交站的灯一亮，光也映进了地上的水洼。镜头移动时，近处的标牌和远处的建筑以不同的速度掠过。**PixelCore 是一款开源技能，可以配合 AI 编程智能体制作这样的像素艺术场景。** 除了操作说明，它还附带 WebGL2 渲染引擎和截图录制工具，可以制作静态图像、循环动画和小型浏览器游戏。 [PixelCore 官方仓库](https://github.com/xikhar/pixelcore)

## 把场景拆成图层、表面、光源和运动

制作公交站场景时，先为前景的标牌、中景的候车亭和远景的建筑设置不同的深度。镜头移动时，近处的标牌在画面上移动得更多，场景就有了纵深感。接着确定屋顶和地面的形状，并为湿地面这类受光后外观会变化的表面选用合适的材质。

引擎根据表面的颜色、朝向、深度和自发光信息合成光照与阴影，再把最终颜色映射到指定的调色板。移动灯的位置后，引擎可以重新计算整个场景的光照。官方图库把基础颜色、表面朝向、深度、自发光、光照和最终帧放在同一张渲染通道示例图中，可以用它观察这一步骤。 [引擎入口](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/pixelcore.js) · [渲染通道示例](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/gallery/source/render-passes-sheet.png)

![图层、表面、光源和运动 → 颜色、表面朝向、深度和自发光 → 合成光照和阴影 → 输出使用指定调色板的最终帧.](/assets/img/architecture/pixelcore-guide-zh-CN.svg)

## 第一次练习 · 6 秒夜间公交站循环

官方 README 给出了在当前项目中安装技能的命令。查看结果需要支持 WebGL2 的浏览器。截图和录制脚本使用 Node.js 22 或更高版本，以及 Chrome 或 Chromium。有 `ffmpeg` 时可以生成 MP4 或 GIF，否则录制工具会保存一组连续的 PNG 帧。 [安装与运行环境](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/README.md) · [录制脚本](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs)

```bash
npx skills add xikhar/pixelcore
```

刚开始时，**只有一个光源和一个循环动作的场景**比完整游戏更容易上手。在提示词中写明分辨率、构图、要动起来的对象以及交付格式。

```text
用 PixelCore 制作一个 320×180 的像素艺术场景和一段 6 秒循环动画。

场景是夜雨刚停后的一座小公交站。
把标牌放在前景，公交站和水洼放在中景，建筑放在远景。
背景以深藏蓝色为主，让公交站的橙色灯光映在湿地面上。

镜头保持固定，让水面泛起轻柔的涟漪。
6 秒后回到开头时，灯光和涟漪不要突然跳变。

请交付一个能在浏览器中打开的 HTML 和一张具有代表性的 PNG。
如果有 ffmpeg，再生成一个 MP4。
```

先查看一张静止帧，确认**灯照到地面的范围和倒影的位置是否合适**。然后反复播放片尾接回开头的地方。如果那里的涟漪或亮度突然跳变，先调整相应动画的周期。PixelCore 的 `shot.mjs` 可以捕获单帧和各光照通道的图像，而 `record.mjs` 会按固定的时间间隔录制帧。 [截图脚本](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/shot.mjs) · [录制脚本](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs)

把 PixelCore 用于游戏制作时，可以从**确定光照和运动表现的单屏原型**起步。定下画面氛围后，就可以在同一个场景中调整灯光颜色、阴影和涟漪，比较不同效果。加入角色操作后，除了看画面，还要实际游玩，检查按键输入、移动和碰撞。

*验证范围。核对了 `xikhar/pixelcore` 固定提交中的 README、引擎入口、录制脚本和环境检查脚本。上面的公交站提示词是用法示例。验证未包含安装技能或渲染新场景。* [已核对的提交](https://github.com/xikhar/pixelcore/tree/d6ed15e496217985402e6ef0f6c37bb6d35d7b42)
