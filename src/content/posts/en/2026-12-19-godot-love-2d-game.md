---
{
  "title": "Godot vs. LÖVE for 2D games — build Beacon Courier in both",
  "description": "Build the same keyboard-controlled 2D game in Godot and LÖVE, then compare collision, scoring, restart, and the two development workflows.",
  "language": "en",
  "translationKey": "2026-12-19-godot-love-2d-game",
  "routeSlug": "2026-12-19-godot-love-2d-game",
  "kind": "post",
  "publishedAt": "2026-12-19T17:54:27+09:00",
  "categories": [
    "game-development"
  ],
  "tags": [
    "game-engine",
    "open-source",
    "godot",
    "love2d",
    "2d-game"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "Official version, license and API review. Both engines ran state and native-keyboard checks and rendered the game on macOS arm64.",
  "reviewSources": [
    "https://godotengine.org/download/archive/4.8-stable/",
    "https://github.com/godotengine/godot/blob/4.8-stable/LICENSE.txt",
    "https://docs.godotengine.org/en/4.8/classes/class_node.html",
    "https://docs.godotengine.org/en/4.8/classes/class_rect2.html",
    "https://github.com/love2d/love/releases/tag/11.5",
    "https://github.com/love2d/love/blob/11.5/license.txt",
    "https://github.com/love2d/love/blob/11.5/src/modules/love/callbacks.lua#L135-L169"
  ]
}
---

I built **Beacon Courier**, an original 2D game, in Godot 4.8 and LÖVE 11.5. Both versions stopped at the wall, collected three beacons in order, and reset with R. Choose Godot if you want to edit scenes and inspect nodes visually. Try LÖVE if you want to own the game loop and keep the prototype in one Lua file.

## Give both versions the same rules

Use the arrow keys to guide a mint square around the wall on a fixed 480 × 288 canvas. Only the solid gold beacon scores. The outlined beacons show where you’ll go later. Overlapping an active beacon adds one point and activates the next. At 3 / 3 movement stops. Hold R to put the courier back at the start and reset the score.

![Each update starts with input. R resets state and a completed round holds it. Otherwise the game resolves horizontal and vertical movement, tests the active beacon for overlap, and draws the result.](/assets/img/architecture/2026-12-19-godot-love-2d-game-en.svg)

The diagram covers an update of the game state and the next render. It groups wall and boundary checks into the movement step. Each version caps the direction vector at length 1 and caps the movement interval at 1/30 second. A long frame therefore advances the courier by less than the full elapsed time.

## What the official docs describe

| Version and license | Where the game lives |
| --- | --- |
| [Godot 4.8, Dec. 10, 2026](https://godotengine.org/download/archive/4.8-stable/) · [MIT at 4.8-stable](https://github.com/godotengine/godot/blob/4.8-stable/LICENSE.txt) | A scene contains a `Node2D` with a GDScript attached. Use `_physics_process()` for fixed-rate updates and `Rect2.intersects()` for overlap. [Node reference](https://docs.godotengine.org/en/4.8/classes/class_node.html) · [Rect2 reference](https://docs.godotengine.org/en/4.8/classes/class_rect2.html) |
| [LÖVE 11.5, Dec. 3, 2023](https://github.com/love2d/love/releases/tag/11.5) · [zlib/libpng at 11.5](https://github.com/love2d/love/blob/11.5/license.txt) | LÖVE is a 2D framework. Lua callbacks set up, update, and draw the game. This version defines its own rectangle overlap test. [LÖVE callbacks](https://github.com/love2d/love/blob/11.5/src/modules/love/callbacks.lua#L135-L169) |

Release dates use UTC. The licenses above refer to the tagged engine sources. For distribution, check the notices for the engine, its bundled libraries, and any assets you add.

## Reproduce the game

Install the standard Godot 4.8 and LÖVE 11.5 builds from the release links. The commands assume their executables are on your PATH as `godot` and `love`. When using macOS app bundles, substitute the executable paths, such as `/Applications/Godot.app/Contents/MacOS/Godot` and `/Applications/love.app/Contents/MacOS/love`. Save the following files under a working directory of your choice. The examples draw their own shapes and need no extra assets, plug-ins, or network access after installation.

### Godot

The scene attaches the script to a single `Node2D`. On each update the script proposes an X move and then a Y move, clamps each candidate to the field, and rejects it if the courier’s rectangle overlaps the wall. The final position determines whether the active beacon scores.

`godot/project.godot`

```ini
config_version=5

[application]
config/name="Beacon Courier"
run/main_scene="res://main.tscn"

[display]
window/size/viewport_width=480
window/size/viewport_height=288
window/size/resizable=false

[rendering]
renderer/rendering_method="gl_compatibility"
```

`godot/main.tscn`

```ini
[gd_scene load_steps=2 format=3]

[ext_resource type="Script" path="res://courier.gd" id="1"]

[node name="Courier" type="Node2D"]
script = ExtResource("1")
```

`godot/courier.gd`

```gdscript
extends Node2D

const FIELD := Rect2(16, 44, 448, 200)
const WALL := Rect2(224, 100, 24, 92)
const START := Vector2(48, 144)
const BEACONS := [Vector2(104, 144), Vector2(348, 64), Vector2(348, 208)]
const HALF := Vector2(10, 10)
const SPEED := 160.0

var courier := START
var score := 0
var visual_check := false

func _ready() -> void:
    var args := OS.get_cmdline_user_args()
    if "--self-test" in args or "--capture" in args:
        set_physics_process(false)
        visual_check = "--capture" in args
        run_checks()

func _physics_process(delta: float) -> void:
    if Input.is_physical_key_pressed(KEY_R):
        restart()
    else:
        var direction := Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")
        advance(direction, delta)
    queue_redraw()

func restart() -> void:
    courier = START
    score = 0

func advance(direction: Vector2, delta: float) -> void:
    if score == BEACONS.size():
        return
    var motion := direction.limit_length() * SPEED * minf(delta, 1.0 / 30.0)
    move_if_clear(Vector2(motion.x, 0))
    move_if_clear(Vector2(0, motion.y))
    if body_at(courier).intersects(beacon_at(BEACONS[score])):
        score += 1

func body_at(center: Vector2) -> Rect2:
    return Rect2(center - HALF, HALF * 2)

func beacon_at(center: Vector2) -> Rect2:
    return Rect2(center - Vector2(7, 7), Vector2(14, 14))

func move_if_clear(motion: Vector2) -> void:
    var candidate := (courier + motion).clamp(FIELD.position + HALF, FIELD.end - HALF)
    if not body_at(candidate).intersects(WALL):
        courier = candidate

func _draw() -> void:
    draw_rect(Rect2(0, 0, 480, 288), Color("#0c1526"))
    draw_rect(FIELD, Color("#13253c"))
    for x in range(32, 464, 16):
        for y in range(52, 244, 16):
            draw_circle(Vector2(x, y), 0.8, Color("#30445b"))
    draw_rect(WALL, Color("#586b86"))
    for index in range(score, BEACONS.size()):
        var color := Color("#ffd166") if index == score else Color("#425571")
        draw_rect(beacon_at(BEACONS[index]), color, index == score)
    draw_rect(body_at(courier), Color("#55e1c2"))
    var font := ThemeDB.fallback_font
    draw_string(font, Vector2(16, 29), "BEACON COURIER", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
    draw_string(font, Vector2(390, 29), "%d / 3" % score, HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)
    var tip := "ARROWS  Move     R  Restart"
    if score == BEACONS.size():
        tip = "DELIVERED     R  Restart"
    draw_string(font, Vector2(16, 270), tip, HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color("#b9c9de"))

func ticks(direction: Vector2, count: int) -> void:
    for index in range(count):
        advance(direction, 1.0 / 60.0)

func run_checks() -> void:
    ticks(Vector2.RIGHT, 90)
    var wall_ok := score == 1 and courier.x <= 214.0 and courier.x > 211.0
    ticks(Vector2.UP, 30)
    ticks(Vector2.RIGHT, 50)
    var second_ok := score == 2
    if visual_check:
        queue_redraw()
        await RenderingServer.frame_post_draw
        var path := OS.get_environment("COURIER_CAPTURE")
        if get_viewport().get_texture().get_image().save_png(path) != OK:
            get_tree().quit(1)
            return
    ticks(Vector2.DOWN, 54)
    var finish := courier
    ticks(Vector2.LEFT, 60)
    var finish_ok := score == 3 and courier == finish
    restart()
    var restart_ok := score == 0 and courier == START
    ticks(Vector2.LEFT, 90)
    var edge_ok := courier.x == 26.0
    if wall_ok and second_ok and finish_ok and restart_ok and edge_ok:
        print("PASS: wall, ordered pickups, finish lock, restart, bounds")
        get_tree().quit()
    else:
        push_error("Beacon Courier check failed")
        get_tree().quit(1)
```

### LÖVE

`love.update(dt)` uses the frame interval. The game code repeats the same X-then-Y movement and uses four strict inequalities to test whether the rectangles overlap. Touching an edge alone does not count as overlap in either version.

`love/main.lua`

```lua
local field = {x = 16, y = 44, w = 448, h = 200}
local wall = {x = 224, y = 100, w = 24, h = 92}
local beacons = {{104, 144}, {348, 64}, {348, 208}}
local half, speed = 10, 160
local keys, graphics = love.keyboard, love.graphics
local x, y, score
local checking, capture

local function restart()
    x, y, score = 48, 144, 0
end

local function overlaps(a, b)
    return a.x < b.x + b.w and a.x + a.w > b.x
       and a.y < b.y + b.h and a.y + a.h > b.y
end

local function bodyAt(cx, cy)
    return {x = cx - half, y = cy - half, w = 2 * half, h = 2 * half}
end

local function beaconAt(beacon)
    return {x = beacon[1] - 7, y = beacon[2] - 7, w = 14, h = 14}
end

local function moveIfClear(cx, cy)
    cx = math.max(field.x + half, math.min(cx, field.x + field.w - half))
    cy = math.max(field.y + half, math.min(cy, field.y + field.h - half))
    if not overlaps(bodyAt(cx, cy), wall) then
        x, y = cx, cy
    end
end

local function advance(dx, dy, dt)
    if score == #beacons then return end
    local length = math.max(1, math.sqrt(dx * dx + dy * dy))
    local distance = speed * math.min(dt, 1 / 30) / length
    moveIfClear(x + dx * distance, y)
    moveIfClear(x, y + dy * distance)
    if overlaps(bodyAt(x, y), beaconAt(beacons[score + 1])) then
        score = score + 1
    end
end

local function ticks(dx, dy, count)
    for i = 1, count do advance(dx, dy, 1 / 60) end
end

local function finishChecks(wallOK, secondOK)
    ticks(0, 1, 54)
    local finishX, finishY = x, y
    ticks(-1, 0, 60)
    local finishOK = score == 3 and x == finishX and y == finishY
    restart()
    local restartOK = score == 0 and x == 48 and y == 144
    ticks(-1, 0, 90)
    local edgeOK = x == 26
    if wallOK and secondOK and finishOK and restartOK and edgeOK then
        print("PASS: wall, ordered pickups, finish lock, restart, bounds")
        love.event.quit()
    else
        print("Beacon Courier check failed")
        love.event.quit(1)
    end
end

function love.load(args)
    for _, arg in ipairs(args) do
        checking = checking or arg == "--self-test" or arg == "--capture"
        capture = capture or arg == "--capture"
    end
    love.window.setMode(480, 288, {resizable = false})
    love.window.setTitle("Beacon Courier")
    graphics.setNewFont(16)
    restart()
    if checking then
        ticks(1, 0, 90)
        local wallOK = score == 1 and x <= 214 and x > 211
        ticks(0, -1, 30)
        ticks(1, 0, 50)
        local secondOK = score == 2
        if capture then
            graphics.captureScreenshot(function(image)
                local file = assert(io.open(os.getenv("COURIER_CAPTURE"), "wb"))
                file:write(image:encode("png"):getString())
                file:close()
                finishChecks(wallOK, secondOK)
            end)
        else
            finishChecks(wallOK, secondOK)
        end
    end
end

function love.update(dt)
    if checking then return end
    if keys.isScancodeDown("r") then
        restart()
    else
        local dx = (keys.isDown("right") and 1 or 0) - (keys.isDown("left") and 1 or 0)
        local dy = (keys.isDown("down") and 1 or 0) - (keys.isDown("up") and 1 or 0)
        advance(dx, dy, dt)
    end
end

local function color(r, g, b)
    graphics.setColor(r / 255, g / 255, b / 255)
end

local function rect(mode, box)
    graphics.rectangle(mode, box.x, box.y, box.w, box.h)
end

function love.draw()
    graphics.clear(12 / 255, 21 / 255, 38 / 255)
    color(19, 37, 60)
    rect("fill", field)
    color(48, 68, 91)
    for gx = 32, 463, 16 do
        for gy = 52, 243, 16 do
            graphics.circle("fill", gx, gy, 0.8)
        end
    end
    color(88, 107, 134)
    rect("fill", wall)
    for index = score + 1, #beacons do
        if index == score + 1 then
            color(255, 209, 102)
            rect("fill", beaconAt(beacons[index]))
        else
            color(66, 85, 113)
            rect("line", beaconAt(beacons[index]))
        end
    end
    color(85, 225, 194)
    rect("fill", bodyAt(x, y))
    color(255, 255, 255)
    graphics.print("BEACON COURIER", 16, 12)
    graphics.print(score .. " / 3", 390, 12)
    color(185, 201, 222)
    local tip = score == #beacons and "DELIVERED     R  Restart" or "ARROWS  Move     R  Restart"
    graphics.print(tip, 16, 253)
end
```

## Run and verify

```bash
godot --path godot
love love
```

Hold Right on the initial row. The score should reach 1 and the wall should stop the courier. Go up past the top of the wall, head right to the second beacon, then go down to the third. At 3 / 3 the arrow keys should leave the courier in place. Hold R to return to 0 / 3.

```bash
godot --headless --path godot -- --self-test
love love --self-test
```

On macOS 27.2.1 (Apple M2, arm64), both builds exited with status 0 and printed the following line. The self-tests feed directions directly at 1/60-second intervals so the results are repeatable. The game windows run their normal update callbacks when started without the test flag.

```text
PASS: wall, ordered pickups, finish lock, restart, bounds
```

In a second check, I sent macOS arrow and R key events to both game windows and read the state from temporary logging. The scores went 0 → 1 → 2 → 3 → 0 in both. At the wall, the courier’s center stopped at x = 213.3 in Godot and x = 212.0 in LÖVE in that run. Discrete steps stop at the last clear position, so take those coordinates as observations from one run.

![Godot game capture at 2 / 3, with the courier above and to the right of the wall](/assets/img/architecture/2026-12-19-godot-love-2d-game-godot.png)

*Godot 4.8, after collecting the second beacon.*

![LÖVE game capture at 2 / 3, with the last gold beacon below the courier](/assets/img/architecture/2026-12-19-godot-love-2d-game-love.png)

*LÖVE 11.5 at the same point. Both 480 × 288 captures came from the running applications with the same scripted input. The fonts and rectangle outlines differ. The captures show the game state at one moment.*

## Which workflow fits?

If the prototype will grow into several rooms or reusable objects, Godot gives you a scene tree and a place to inspect nodes. This example only needs one node. If you want to keep input, state, and drawing in code, LÖVE runs the prototype from one Lua file. In exchange, the project must supply its own conventions for levels and tools as the game grows.

The test uses discrete, axis-aligned rectangle checks. Fast objects or thin walls would need a smaller step or a swept collision test. These results cover one desktop, one map, and a few behaviors. Frame pacing, controller input, export, and performance across machines remain untested.

For a broader shortlist, see the [comparison of Godot, Bevy, Stride, and O3DE](/en/posts/2026-11-02-open-source-game-engines/). If you replace the shapes with sprites, see the [pixel-art scaling and motion checks](/en/posts/2026-12-12-ai-pixel-art-game/).
