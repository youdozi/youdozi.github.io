---
{
  "title": "Making a Pixel Art Game with AI? What to Decide Before Generating Art",
  "description": "Use a sample prompt for a small underground passage to define the logical resolution, integer scaling, palette, and motion checks for an AI-assisted pixel art game.",
  "language": "en",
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
  "reviewScope": "I compared the original Mopan article with Godot's explanation of integer scaling and the materials on Pixel Snapper and PixelCore. I calculated the scale factors for the underground passage example from the specified settings. I did not build the game or test its rendering.",
  "reviewSources": [
    "https://mopan.ai/blog/how-to-make-real-pixel-art-games-with-ai",
    "https://docs.godotengine.org/en/stable/tutorials/rendering/multiple_resolutions.html#stretch-scale-mode",
    "https://github.com/Hugo-Dz/spritefusion-pixel-snapper",
    "https://youdozi.github.io/en/posts/2026-12-07-pixelcore-guide/",
    "https://news.hada.io/topic?id=38818"
  ]
}
---

A character looks crisp in a screenshot, but its outline jitters as soon as it moves. Resize the window and the edges of identical tiles vary in thickness. Before regenerating sprites, check **how the game renders the images** to narrow down the cause. When asking AI to make a pixel art game, specify the art style alongside testable requirements for the base resolution, scaling, colors, and motion. [Original Mopan article](https://mopan.ai/blog/how-to-make-real-pixel-art-games-with-ai)

## Logical resolution sets the size of the world you see

The logical resolution is the canvas size at which the game first draws the scene. With `16×16` tiles and a 24-pixel-tall character on a `320×180` canvas, the character stands one and a half tiles tall. Scaling that canvas to `1920×1080` gives a scale factor of 6. With nearest-neighbor scaling, each source pixel becomes a `6×6` block on screen. At 2.5×, some source pixels can span 2 screen pixels while others span 3. The difference is especially visible on repeating tiles and one-pixel outlines. [Godot documentation on multiple resolutions](https://docs.godotengine.org/en/stable/tutorials/rendering/multiple_resolutions.html#stretch-scale-mode)

Choose between `320×180` and `640×360` based on what players need to see. A smaller grid can work if players only need to make out the character's silhouette and the platforms. A finer grid makes it easier to show facial expressions or differences in equipment. If the face in a generated image is only recognizable at 48 pixels tall and you've set the in-game character height to 24 pixels, decide **whether to redraw the character so it reads at 24 pixels or change the base dimensions of the canvas and assets together**. Grid alignment tools can clean up misaligned edges. You'll still have to redesign any shapes that disappear at the smaller size. [Mopan's examples of correcting generated images](https://mopan.ai/blog/how-to-make-real-pixel-art-games-with-ai) · [Pixel Snapper](https://github.com/Hugo-Dz/spritefusion-pixel-snapper)

## Check the palette in the game itself

Suppose you're making an underground passage with a glowing lamp. If the background bricks and platforms are similar in brightness, the scene may look rich while making it hard to see where to land. View the first frame in grayscale to spot the problem. If the character, platforms, and hazards are hard to tell apart, adjust their brightness and silhouettes before adding more hues. Lowering the contrast of the distant background helps for the same reason. [Mopan on palettes and layers](https://mopan.ai/blog/how-to-make-real-pixel-art-games-with-ai)

If you're working with a limited palette, inspect the **composited frame** as well as the sprite files. Overlaying translucent yellow light on a wall blends the two and creates colors outside the palette. In a small scene, you can simply draw two or three distinct brightness levels around the lamp. If the light source needs to move, you can calculate the lighting and then map the final colors back to the palette. The PixelCore guide explains that rendering approach in more detail. [How to use PixelCore](https://youdozi.github.io/en/posts/2026-12-07-pixelcore-guide/)

## Build one room and check it both in still frames and in motion

Starting with one room containing one character, one platform, and one lamp makes it easier to spot what went wrong. Here's an example prompt for asking an AI coding agent to build the room.

```text
Build a small underground passage where the character can move left and right and jump.

Render the game at 320×180. Use 16×16 tiles and a 24-pixel-tall character.
Use nearest-neighbor scaling with integer scale factors only, and leave margins in the unused space.
Choose colors from the supplied palette and draw the lamp glow in three brightness levels.
Make the platforms and hazards stand out from the background even in grayscale.

Take screenshots at both 1280×720 and 1366×768.
Record the actual size of the game display area and the scale factor used.
Check for any outline jitter while the character walks slowly and jumps.
```

This specification calls for **4× scaling** at both `1280×720` and `1366×768`. In the second window, the game occupies `1280×720` and the remaining space becomes margins. If the game fills the whole window, check the scaling settings first. If the still frame is crisp but the outline jitters during movement, look at how the game handles coordinates when placing the camera and sprites on screen. If movement speed changes on displays with different refresh rates, start by checking the distance moved per frame and how the game accounts for time. Checking the three symptoms separately can save time you'd otherwise spend remaking assets. [Godot on integer scaling](https://docs.godotengine.org/en/stable/tutorials/rendering/multiple_resolutions.html#stretch-scale-mode) · [Mopan on camera and motion](https://mopan.ai/blog/how-to-make-real-pixel-art-games-with-ai)

You can check the grid and colors by the numbers. To see whether it's immediately clear where to jump and whether landings feel like they have weight, you have to play the game. Once you've checked both in the first room, use the same rules for the next room so you have a baseline as the number of assets grows.

*The passage is an example of applying the principles from the original article. I calculated the scale factors from the specified settings. I did not build the game or test its rendering.* [GeekNews summary](https://news.hada.io/topic?id=38818)
