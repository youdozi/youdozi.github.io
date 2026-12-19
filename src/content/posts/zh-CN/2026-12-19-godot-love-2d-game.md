---
{
  "title": "Godot 与 LÖVE 实战对比：用两套工具做同一个 2D 小游戏",
  "description": "用 Godot 和 LÖVE 制作同一个键盘操控的 2D 游戏，验证碰撞、计分和重开，再比较两种开发方式。",
  "language": "zh-CN",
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
  "reviewScope": "核对官方版本、许可证与 API，在 macOS arm64 上运行两个版本，检查状态、原生键盘输入和游戏渲染。",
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

我用 Godot 4.8 和 LÖVE 11.5 各做了一版原创 2D 游戏 **Beacon Courier**。两个版本都会在墙前停下，按顺序收集三个信标，也能用 R 键重开。如果你想在编辑器里布置场景、查看节点，可以从 Godot 开始。如果你想自己掌控游戏循环，先用一个 Lua 文件做出原型，可以试试 LÖVE。

## 给两个版本定下同一套规则

在固定的 480 × 288 画面上，用方向键控制薄荷绿方块绕过墙壁。只有金色实心信标可以得分，空心信标标出了接下来的路线。方块与当前信标重叠时加 1 分，并激活下一个信标。分数达到 3 / 3 后，方块停止移动。按住 R，角色回到起点，分数清零。

![每次更新先读取输入。R 键重置状态，已完成时保持状态。其余情况下依次处理横向和纵向移动，检查是否与当前信标重叠，再绘制结果。](/assets/img/architecture/2026-12-19-godot-love-2d-game-zh-CN.svg)

图中展示一次状态更新和随后的绘制，墙壁与场地边界检查归在移动步骤。两个版本都将方向向量的长度限制在 1 以内，将用于计算移动的时间步长限制为最多 1/30 秒。因此遇到耗时较长的一帧，角色的移动距离会小于按实际耗时算出的距离。

## 官方文档中的实现差异

| 版本与许可证 | 实现结构 |
| --- | --- |
| [Godot 4.8，2026 年 12 月 10 日](https://godotengine.org/download/archive/4.8-stable/) · [4.8-stable 标签的 MIT 许可证](https://github.com/godotengine/godot/blob/4.8-stable/LICENSE.txt) | 在场景中给 `Node2D` 挂载 GDScript。用 `_physics_process()` 按固定频率更新，用 `Rect2.intersects()` 判断重叠。[Node 文档](https://docs.godotengine.org/en/4.8/classes/class_node.html) · [Rect2 文档](https://docs.godotengine.org/en/4.8/classes/class_rect2.html) |
| [LÖVE 11.5，2023 年 12 月 3 日](https://github.com/love2d/love/releases/tag/11.5) · [11.5 标签的 zlib/libpng 许可证](https://github.com/love2d/love/blob/11.5/license.txt) | LÖVE 是 2D 框架。在 Lua 回调里初始化、更新和绘制。这个版本自行实现矩形重叠检查。[LÖVE 回调文档](https://github.com/love2d/love/blob/11.5/src/modules/love/callbacks.lua#L135-L169) |

发布日期采用 UTC。表中的许可证来自对应版本标签下的引擎源码。分发游戏时，请检查引擎、随附库以及新增素材各自的声明要求。

## 复现游戏

从发布页面安装 Godot 4.8 标准版和 LÖVE 11.5。下文假设 PATH 中能找到 `godot` 和 `love`。如果在 macOS 上使用应用包，请换成包内的可执行文件路径，例如 `/Applications/Godot.app/Contents/MacOS/Godot` 和 `/Applications/love.app/Contents/MacOS/love`。选一个工作目录，按下文保存文件。图形由代码绘制，安装后运行无需额外素材、插件或网络。

### Godot

场景把脚本挂到一个 `Node2D` 上。每次更新先计算 X 轴的候选位置，再计算 Y 轴的候选位置。每一步都把位置限制在场地内，如果角色矩形与墙壁重叠就放弃这一步。最终位置决定是否收集到当前信标。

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

`love.update(dt)` 接收帧间隔。游戏沿用先 X 后 Y 的移动顺序，用四个严格不等式检查矩形重叠。两个版本都要求矩形有相交面积，仅边缘接触时不算重叠。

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

## 运行与验证

```bash
godot --path godot
love love
```

在起点沿原来的高度按住右方向键，应该先得到 1 分，然后被墙挡住。向上绕过墙顶，再向右拿到第二个信标，最后向下收集第三个。达到 3 / 3 后，按方向键时位置应保持不变。按住 R，分数回到 0 / 3。

```bash
godot --headless --path godot -- --self-test
love love --self-test
```

在 macOS 27.2.1（Apple M2，arm64）上，两个版本都以状态码 0 退出并输出下面一行。自测以 1/60 秒的间隔直接传入方向向量，便于重复验证。不带测试参数启动窗口时，游戏走正常的更新回调。

```text
PASS: wall, ordered pickups, finish lock, restart, bounds
```

另一次验证通过 macOS 向两个游戏窗口发送方向键和 R 键事件，并用临时日志读取状态。得分都按 0 → 1 → 2 → 3 → 0 变化。这次运行时，角色中心在墙边停下的 x 坐标分别为 Godot 的 213.3 和 LÖVE 的 212.0。离散步进会停在最后一次通过检查的位置，因此坐标是单次运行的观测值。

![Godot 画面显示 2 / 3，角色位于墙壁上方偏右。](/assets/img/architecture/2026-12-19-godot-love-2d-game-godot.png)

*Godot 4.8 收集第二个信标后的画面。*

![LÖVE 画面显示 2 / 3，最后一个金色信标在角色下方。](/assets/img/architecture/2026-12-19-godot-love-2d-game-love.png)

*同一时刻的 LÖVE 11.5 画面。两个应用都在实际运行时接收相同的脚本输入，截图尺寸均为 480 × 288。字体和矩形轮廓有差异。截图记录的是单个时刻的游戏状态。*

## 如何选择开发方式？

如果原型会扩展成多个房间，或需要复用游戏对象，Godot 的场景树可以用来查看结构和检查节点。这个例子只用到一个节点。如果希望一直用代码管理输入、状态和绘制，LÖVE 可以从一个 Lua 文件开始。随着游戏变大，团队需要自行约定关卡组织方式并准备编辑工具。

这次碰撞判断采用离散时间步和轴对齐矩形。遇到高速物体或很薄的墙，需要缩短时间步长，或检测物体沿路径移动时是否相撞。此次只在一台桌面电脑上验证了一张地图和几项行为。帧节奏、手柄输入、导出以及不同设备上的性能均未测试。

想扩大选型范围，可以看 [Godot、Bevy、Stride 和 O3DE 对比](/zh-CN/posts/2026-11-02-open-source-game-engines/)。如果准备把方块换成精灵图，可以参考[像素画缩放与动作检查（英文）](/en/posts/2026-12-12-ai-pixel-art-game/)。
