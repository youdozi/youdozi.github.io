---
{
  "title": "How to use PixelCore to make lit pixel art with an AI agent",
  "description": "See how PixelCore’s WebGL2 engine combines layers and lighting, then try a sample prompt for a six-second loop at a bus stop after the rain.",
  "language": "en",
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
  "reviewScope": "Verification scope. I compared the README, engine entry point, recording script, and environment-check scripts at the pinned commit of xikhar/pixelcore. The bus stop prompt is an example. I did not install the skill or render a new scene.",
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

On a rainy night, the bus stop lamp comes on and its light spills into a puddle. As the camera moves, the nearby sign and the distant buildings pass at different speeds. **PixelCore is an open-source skill for making pixel art scenes like this with an AI coding agent.** It bundles a WebGL2 rendering engine and capture tools with its instructions, so you can create still images, looping animations, and small browser games. [Official PixelCore repository](https://github.com/xikhar/pixelcore)

## Build a scene from layers, surfaces, light, and motion

For the bus stop scene, start by giving the foreground sign, the midground shelter, and the background buildings different depths. When the camera moves, the nearby sign travels farther across the frame, giving the scene a sense of depth. Then define the shapes of the roof and ground and pick suitable materials for surfaces that change under light, such as wet pavement.

The engine uses surface color, direction, depth, and emission to combine lighting and shadows, then maps the final colors to the chosen palette. Move the lamp and the engine can recalculate the lighting across the scene. The official gallery shows this process in one render-pass sheet with base color, surface direction, depth, emission, lighting, and the final frame. [Engine entry point](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/pixelcore.js) · [Render-pass example](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/gallery/source/render-passes-sheet.png)

![Layers, surfaces, light and motion → Color, surface direction, depth and glow → Combine lighting and shadows → Final frame in the chosen palette.](/assets/img/architecture/pixelcore-guide-en.svg)

## First exercise · A six-second nighttime bus stop loop

The official README gives the following command to install the skill in the current project. You need a WebGL2-capable browser to view the results. The capture and recording scripts use Node.js 22 or later and Chrome or Chromium. With `ffmpeg`, you can make an MP4 or GIF. Without it, the recorder saves a sequence of PNG frames. [Installation and requirements](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/README.md) · [Recording script](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs)

```bash
npx skills add xikhar/pixelcore
```

For a first project, **a scene with one light and one looping motion** is easier to handle than a whole game. Give the prompt a resolution, composition, subject to animate, and output formats.

```text
Use PixelCore to make a 320×180 pixel art scene and a six-second looping animation.

Set the scene at a small bus stop at night, just after the rain.
Put a sign in the foreground, the bus stop and a puddle in the midground,
and buildings in the background. Use deep navy tones for the background
and have the bus stop's orange lamp reflect off the wet ground.

Keep the camera fixed and make the water ripple gently.
Make sure the light and ripples don't jump when the loop restarts after six seconds.

Deliver HTML I can open in a browser and one representative PNG.
If ffmpeg is available, make an MP4 as well.
```

Start with a still frame and check **where the lamp lights the ground and where its reflection appears**. Then replay the transition from the end of the clip to the beginning. If the water or brightness jumps at the seam, adjust the timing of that animation first. PixelCore’s `shot.mjs` can capture a frame and individual lighting passes, and `record.mjs` records frames at regular intervals. [Capture script](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/shot.mjs) · [Recording script](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs)

For a game, you can start with **a single-screen prototype to explore lighting and motion**. Once you have the mood, you can compare lamp colors, shadows, and ripples within the same scene. If you add character controls, play the scene to check keyboard input, movement, and collisions as well as how the frames look.

*Verification scope. I compared the README, engine entry point, recording script, and environment-check scripts at the pinned commit of `xikhar/pixelcore`. The bus stop prompt is an example. I did not install the skill or render a new scene.* [Commit reviewed](https://github.com/xikhar/pixelcore/tree/d6ed15e496217985402e6ef0f6c37bb6d35d7b42)
