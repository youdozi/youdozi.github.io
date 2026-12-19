---
{
  "title": "Godot vs. LÖVE — 같은 2D 미니게임을 만들고 비교하기",
  "description": "Godot과 LÖVE로 같은 2D 게임을 만들고 방향키 이동, 벽 충돌, 점수, 재시작을 검증해 두 작업 방식을 비교합니다.",
  "language": "ko",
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
  "reviewScope": "공식 버전·라이선스·API를 확인하고 macOS arm64에서 두 엔진의 상태 검사, 키보드 입력 검사와 게임 렌더링을 실행했습니다.",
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

Godot 4.8과 LÖVE 11.5에서 창작 2D 게임 **Beacon Courier**를 만들었습니다. 두 버전 모두 벽에서 멈추고, 비콘 세 개를 순서대로 모으고, R 키로 처음 상태로 돌아갔습니다. 씬을 배치하고 노드를 눈으로 확인하려면 Godot부터, 게임 루프를 직접 다루며 Lua 파일 하나로 실험하려면 LÖVE부터 시작해 보세요.

## 두 버전에 같은 규칙 적용하기

고정된 480 × 288 화면에서 방향키로 민트색 사각형을 움직여 벽을 돌아갑니다. 금색으로 채워진 비콘만 점수가 됩니다. 테두리만 있는 비콘은 이후에 갈 위치입니다. 활성 비콘에 겹치면 점수가 1 오르고 다음 비콘이 활성화됩니다. 3 / 3에 도달하면 이동이 멈춥니다. R을 눌러 시작 위치와 점수를 초기화합니다.

![업데이트는 입력부터 시작한다. R이면 상태를 초기화하고, 완료 상태면 유지한다. 그 외에는 가로·세로 이동을 처리하고 활성 비콘과 겹치는지 검사한 뒤 결과를 그린다.](/assets/img/architecture/2026-12-19-godot-love-2d-game-ko.svg)

그림은 한 번의 상태 갱신과 그다음 화면 그리기를 보여줍니다. 벽과 경기장 경계 검사는 이동 단계에 묶었습니다. 두 버전 모두 방향 벡터 길이를 최대 1로, 이동에 반영하는 시간 간격을 최대 1/30초로 제한합니다. 긴 프레임에서는 실제 경과 시간만큼 이동하지 않습니다.

## 공식 문서에서 확인한 차이

| 버전과 라이선스 | 구현 구조 |
| --- | --- |
| [Godot 4.8, 2026년 12월 10일](https://godotengine.org/download/archive/4.8-stable/) · [4.8-stable 태그의 MIT](https://github.com/godotengine/godot/blob/4.8-stable/LICENSE.txt) | 씬의 `Node2D`에 GDScript를 붙입니다. `_physics_process()`에서 일정한 주기로 갱신하고 `Rect2.intersects()`로 겹침을 검사합니다. [Node 문서](https://docs.godotengine.org/en/4.8/classes/class_node.html) · [Rect2 문서](https://docs.godotengine.org/en/4.8/classes/class_rect2.html) |
| [LÖVE 11.5, 2023년 12월 3일](https://github.com/love2d/love/releases/tag/11.5) · [11.5 태그의 zlib/libpng](https://github.com/love2d/love/blob/11.5/license.txt) | LÖVE는 2D 프레임워크입니다. Lua 콜백에서 초기화하고, 매 프레임 상태를 갱신하고, 화면을 그립니다. 이 실습에서는 사각형 겹침 검사도 직접 작성합니다. [LÖVE 콜백 문서](https://github.com/love2d/love/blob/11.5/src/modules/love/callbacks.lua#L135-L169) |

릴리스 날짜는 UTC 기준입니다. 라이선스는 해당 버전 태그의 엔진 소스에서 확인했습니다. 게임을 배포할 때는 엔진과 번들 라이브러리, 추가한 에셋의 고지를 확인하세요.

## 게임 재현하기

릴리스 링크에서 표준 Godot 4.8과 LÖVE 11.5를 설치합니다. 아래 명령은 `godot`과 `love` 실행 파일을 PATH에서 찾을 수 있다고 가정합니다. macOS 앱 번들을 쓰면 `/Applications/Godot.app/Contents/MacOS/Godot`, `/Applications/love.app/Contents/MacOS/love`처럼 해당 실행 파일 경로로 바꾸세요. 작업 디렉터리를 하나 정하고 아래 파일을 저장합니다. 도형은 코드로 그리며 설치 후에는 추가 에셋, 플러그인, 네트워크가 필요 없습니다.

### Godot

씬에서 `Node2D` 하나에 스크립트를 붙입니다. 갱신마다 X축, Y축 순서로 이동 후보 위치를 구하고 경기장 경계 안으로 제한합니다. 후보 위치에서 캐릭터 사각형이 벽과 겹치면 축 이동을 취소합니다. 최종 위치가 활성 비콘과 겹치는지 확인해 점수를 올립니다.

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

`love.update(dt)`는 프레임 사이의 시간 간격을 받습니다. 같은 순서로 X축과 Y축을 이동하고, 네 개의 엄격한 부등식으로 사각형 겹침을 계산합니다. 두 버전 모두 변끼리 닿기만 하면 겹침으로 계산하지 않습니다.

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

## 실행과 검증

```bash
godot --path godot
love love
```

시작 줄에서 오른쪽 방향키를 누르고 있으면 점수가 1이 된 뒤 벽에서 멈춰야 합니다. 벽 위로 돌아 오른쪽의 두 번째 비콘을 모은 뒤 아래로 내려가 세 번째 비콘을 모읍니다. 3 / 3에서 방향키를 눌러도 위치가 유지돼야 합니다. R을 누르면 0 / 3으로 돌아옵니다.

```bash
godot --headless --path godot -- --self-test
love love --self-test
```

macOS 27.2.1(Apple M2, arm64)에서 두 버전 모두 종료 코드 0과 아래 출력을 기록했습니다. 자체 검사는 1/60초 간격의 방향 벡터를 직접 전달해 결과를 재현합니다. 검사 옵션 없이 창을 열면 각 런타임의 일반 갱신 콜백이 동작합니다.

```text
PASS: wall, ordered pickups, finish lock, restart, bounds
```

별도 검사에서는 두 게임 창에 macOS 방향키와 R 키 이벤트를 전달하고 임시 로그로 상태를 확인했습니다. 두 버전 모두 점수가 0 → 1 → 2 → 3 → 0으로 바뀌었습니다. 이 실행에서 벽에 붙은 캐릭터 중심의 x좌표는 Godot 213.3, LÖVE 212.0이었습니다. 일정 거리씩 이동하다 마지막으로 통과한 위치에서 멈추므로, 각 좌표는 한 번의 실행에서 관찰한 값입니다.

![Godot 실행 화면. 점수는 2 / 3이며 캐릭터는 벽 위쪽 오른편에 있다.](/assets/img/architecture/2026-12-19-godot-love-2d-game-godot.png)

*두 번째 비콘을 모은 뒤의 Godot 4.8 화면입니다.*

![LÖVE 실행 화면. 점수는 2 / 3이며 캐릭터 아래에 마지막 금색 비콘이 남아 있다.](/assets/img/architecture/2026-12-19-godot-love-2d-game-love.png)

*동일한 시점의 LÖVE 11.5 화면입니다. 실행 중인 두 앱에 같은 스크립트 입력을 전달해 480 × 288 화면을 캡처했습니다. 글꼴과 사각형 테두리 표현에 차이가 있고, 캡처는 한 시점의 상태를 보여줍니다.*

## 어떤 작업 방식이 맞을까?

프로토타입을 여러 방이나 재사용할 오브젝트로 늘릴 계획이라면 Godot의 씬 트리에서 구성을 확인하고 노드를 검사할 수 있습니다. 이 예제는 노드 하나로 실행됩니다. 입력·상태·그리기를 코드에서 계속 관리하고 싶다면 LÖVE의 Lua 파일 하나로 시작할 수 있습니다. 프로젝트가 커지면 레벨 구성과 편집 도구는 팀에서 정해야 합니다.

충돌은 갱신 시점마다 축에 맞춘 사각형으로 검사합니다. 물체가 빠르거나 벽이 얇다면 이동 간격을 줄이거나 이동 경로 전체에서 충돌을 검사해야 합니다. 이번 실습은 데스크톱 한 대에서 맵 하나와 몇 가지 동작을 검증했습니다. 프레임 간격의 안정성, 컨트롤러 입력, 내보내기, 기기별 성능은 검증하지 않았습니다.

후보를 더 넓히려면 [Godot·Bevy·Stride·O3DE 비교](/ko/posts/2026-11-02-open-source-game-engines/)를, 도형을 스프라이트로 바꾼다면 [픽셀 아트 스케일링과 움직임 점검](/ko/posts/2026-12-12-ai-pixel-art-game/)을 참고하세요.
