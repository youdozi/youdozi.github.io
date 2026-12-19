---
{
  "title": "GodotとLÖVEを実践比較。同じ2Dミニゲームを作ってみる",
  "description": "GodotとLÖVEで同じ2Dゲームを作り、方向キーでの移動、壁との衝突、スコア、リスタートを確かめて開発手順を比較します。",
  "language": "ja",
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
  "reviewScope": "公式バージョン、ライセンス、APIを確認し、macOS arm64で両方の状態とネイティブのキー入力を検証して画面を描画しました。",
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

Godot 4.8とLÖVE 11.5で、オリジナルの2Dゲーム **Beacon Courier** を作りました。どちらも壁で止まり、ビーコンを順番に3つ集め、Rキーで最初の状態に戻れます。エディターでシーンを配置してノードを確認したいならGodot、ゲームループをコードで管理し、Luaファイル1つから始めたいならLÖVEが候補です。

## 両方に同じルールを使う

480 × 288の固定画面で、方向キーを使ってミント色の四角を動かし、壁を回り込みます。得点になるのは金色に塗られたビーコンだけです。枠線だけのビーコンは次に向かう場所を示します。有効なビーコンと重なると1点入り、次のビーコンが有効になります。3 / 3に達すると移動は止まります。Rを押すと開始位置に戻り、スコアは0になります。

![更新は入力から始まる。Rで状態を初期化し、クリア済みなら状態を保つ。それ以外は横と縦の移動を処理し、有効なビーコンとの重なりを調べて、結果を描画する。](/assets/img/architecture/2026-12-19-godot-love-2d-game-ja.svg)

図は1回の状態更新と、その後の描画を示しています。壁とフィールド境界の判定は移動の処理にまとめました。両バージョンとも方向ベクトルの長さを最大1にし、移動に使う時間を最大1/30秒に制限します。長いフレームでは、実際に経過した時間より短い時間で移動量を計算します。

## 公式文書で確認した違い

| バージョンとライセンス | 実装の構成 |
| --- | --- |
| [Godot 4.8、2026年12月10日](https://godotengine.org/download/archive/4.8-stable/) · [4.8-stableタグのMIT](https://github.com/godotengine/godot/blob/4.8-stable/LICENSE.txt) | シーンの `Node2D` にGDScriptを付けます。`_physics_process()` で固定間隔の更新を行い、`Rect2.intersects()` で重なりを調べます。[Nodeのリファレンス](https://docs.godotengine.org/en/4.8/classes/class_node.html) · [Rect2のリファレンス](https://docs.godotengine.org/en/4.8/classes/class_rect2.html) |
| [LÖVE 11.5、2023年12月3日](https://github.com/love2d/love/releases/tag/11.5) · [11.5タグのzlib/libpng](https://github.com/love2d/love/blob/11.5/license.txt) | LÖVEは2Dフレームワークです。Luaのコールバックで初期化、更新、描画を行います。この実習では矩形の重なり判定もコードで実装します。[LÖVEのコールバック](https://github.com/love2d/love/blob/11.5/src/modules/love/callbacks.lua#L135-L169) |

リリース日はUTC基準です。ライセンスは該当バージョンのタグが付いたエンジンのソースで確認しました。ゲームを配布する際は、エンジン、同梱ライブラリ、追加素材の表示要件を確認してください。

## ゲームを再現する

リリースページから標準版Godot 4.8とLÖVE 11.5をインストールします。以下では `godot` と `love` がPATHから実行できるものとします。macOSのアプリバンドルを使う場合は、`/Applications/Godot.app/Contents/MacOS/Godot` や `/Applications/love.app/Contents/MacOS/love` など、実行ファイルのパスに置き換えてください。任意の作業ディレクトリに以下のファイルを保存します。図形はコードで描画するため、インストール後は追加素材、プラグイン、ネット接続が不要です。

### Godot

シーン内の `Node2D` 1つにスクリプトを付けます。更新ごとにX軸、Y軸の順で移動先の候補を計算し、フィールド内に収めます。候補位置でキャラクターの矩形が壁と重なる場合は、その軸の移動を取り消します。最終位置で有効なビーコンと重なれば得点になります。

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

`love.update(dt)` はフレーム間隔を受け取ります。Godot版と同じくX軸、Y軸の順に移動し、等号を含まない4つの不等式で矩形の重なりを調べます。どちらの版でも、辺が触れるだけでは重なりにはなりません。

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

## 実行して動きを確かめる

```bash
godot --path godot
love love
```

開始位置の高さで右キーを押し続けると、1点入り、壁で止まるはずです。壁の上に回り、右に進んで2つ目を取り、下に進んで3つ目を取ります。3 / 3では方向キーを押しても位置は変わりません。Rを押すと0 / 3に戻ります。

```bash
godot --headless --path godot -- --self-test
love love --self-test
```

macOS 27.2.1（Apple M2、arm64）では、両方とも終了コード0で次の行を出力しました。自己テストは方向ベクトルを1/60秒間隔で直接渡し、同じ手順を再現します。テストの引数なしで起動すると、実際のウィンドウで通常の更新コールバックが動きます。

```text
PASS: wall, ordered pickups, finish lock, restart, bounds
```

別の確認では、macOSの方向キーとRキーのイベントをそれぞれのウィンドウに送り、一時的なログで状態を読み取りました。両方ともスコアは0 → 1 → 2 → 3 → 0と変わりました。この実行で、壁に止まったときのキャラクターの中心のx座標はGodotが213.3、LÖVEが212.0でした。離散的に移動すると最後に通過できた位置で止まるため、座標は1回の実行で観測した値です。

![Godotの実行画面。スコアは2 / 3で、キャラクターは壁の右上にいる。](/assets/img/architecture/2026-12-19-godot-love-2d-game-godot.png)

*2つ目のビーコンを取ったあとのGodot 4.8。*

![LÖVEの実行画面。スコアは2 / 3で、キャラクターの下に最後の金色のビーコンが残っている。](/assets/img/architecture/2026-12-19-godot-love-2d-game-love.png)

*同じ時点のLÖVE 11.5。実行中の両アプリに同じスクリプト入力を渡して、480 × 288の画面を保存しました。フォントと矩形の枠線に違いがあり、画像は1時点の状態を示しています。*

## 開発手順で選ぶなら

試作を複数の部屋や再利用できるオブジェクトに広げる場合、Godotのシーンツリーで構成とノードを確認できます。この例はノード1つで動きます。入力、状態、描画をコードで管理し続けたいなら、LÖVEはLuaファイル1つから始められます。ゲームが大きくなれば、レベル構成のルールや編集ツールはチームで用意することになります。

衝突判定は、更新時点ごとに軸に沿った矩形で行います。物体が速い場合や壁が薄い場合には、ステップを短くするか、移動経路上の衝突を調べる必要があります。今回の実測はデスクトップ1台、マップ1つ、数種類の挙動に限ります。フレーム間隔の安定性、コントローラー入力、エクスポート、機種ごとの性能は未検証です。

候補を広げる場合は[Godot・Bevy・Stride・O3DEの比較](/ja/posts/2026-11-02-open-source-game-engines/)へ。図形をスプライトに置き換える場合は[ピクセルアートの拡大と動きのチェック（英語）](/en/posts/2026-12-12-ai-pixel-art-game/)も参照できます。
