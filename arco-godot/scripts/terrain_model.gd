extends RefCounted

const WIDTH := 640.0
const HEIGHT := 360.0
const VIEW_BOTTOM := 536.0
const STEP := 4.0
const COLUMNS := 161
const BRIDGE := [Vector2i(0, 36), Vector2i(48, 112), Vector2i(124, 160)]
const MOVING_WIDTH := 30.0
const MOVING_DEPTH := 12.0
const MOVING_Y := 118.0

var map: Dictionary
var profile := PackedFloat32Array()
var original := PackedFloat32Array()
var plank_hp := PackedInt32Array()
var ledge_hp := 0
var shot := 0
var map_seed := 2
var barrels: Array[int] = [2, 2]
var chest: Dictionary = {}
var chest_used := false
const BARREL_X := [186.0, 455.0]

func high_tide() -> bool:
	return map.id == "praia" and posmod((shot + map_seed % 3) / 3, 2) == 1

func tide_scale(x: float) -> float:
	return 0.5 if high_tide() and x >= 395.0 and x <= 532.0 else 1.0

func current_x() -> float:
	if map.id != "lagoa":
		return -1000.0
	return [320.0, 232.0, 408.0][posmod((shot + map_seed % 4) / 4, 3)]

func lift_at(x: float) -> float:
	return 0.72 if absf(x - current_x()) <= 70.0 else 0.0

func barrel_position(index: int) -> Vector2:
	var x: float = BARREL_X[index]
	return Vector2(x, faces_at(x).x - 10.0)

func barrel_at(point: Vector2) -> int:
	if map.id == "conves":
		for index in range(BARREL_X.size()):
			if barrels[index] > 0 and barrel_position(index).distance_squared_to(point) < 144.0:
				return index
	return -1

func update_chest(life: Array[int], ended: bool) -> void:
	if ended or life[0] < 20 or life[1] < 20:
		chest.clear()
	elif not chest_used and shot == 8 + map_seed % 4:
		var y := clampf(faces_at(WIDTH / 2).x - 64.0, 94, 166)
		chest = {"x": WIDTH / 2, "y": y, "reward": "hp" if life[0] <= 90 and life[1] <= 90 else "pow"}
		chest_used = true

func _init(config: Dictionary) -> void:
	map = config
	original = PackedFloat32Array(config.heights)
	profile = original.duplicate()
	plank_hp.resize(8)
	plank_hp.fill(24)
	if map.ledge is Dictionary:
		ledge_hp = int(map.ledge.hp)

func spans() -> Array:
	if map.id == "ponte":
		return BRIDGE
	if map.id == "ilhas":
		var islands: Array[Vector2i] = []
		for island in map.platforms:
			islands.append(Vector2i(int(island.from), int(island.to)))
		return islands
	return [Vector2i(0, COLUMNS - 1)]

func bottom(span: Vector2i, i: int) -> float:
	if map.id == "ponte" and span == BRIDGE[1]:
		return original[i] + 16.0
	if map.id == "ilhas":
		var t := float(i - span.x) / (span.y - span.x)
		return minf(HEIGHT, original[i] + 9.0 + minf(89.0, (span.y - span.x) * 2.6) * pow(maxf(0.0, sin(PI * t)), 0.65))
	return VIEW_BOTTOM

func section_at(x: float) -> Vector2i:
	for span: Vector2i in spans():
		if x >= span.x * STEP and x <= span.y * STEP:
			return span
	return Vector2i(-1, -1)

func faces_at(x: float) -> Vector2:
	var span := section_at(x)
	if span.x < 0:
		return Vector2(INF, INF)
	var i := clampi(floori(x / STEP), span.x, span.y)
	var j := mini(i + 1, span.y)
	var part := fposmod(x, STEP) / STEP
	var top := lerpf(profile[i], profile[j], part)
	if map.id != "ponte" and map.id != "ilhas" and absf(profile[i] - profile[j]) > 12.0:
		top = profile[i] if part < 0.5 else profile[j]
	elif map.id != "ponte" and map.id != "ilhas":
		top = lerpf(profile[i], profile[j], clampf((part * STEP - 0.5) / 3.0, 0.0, 1.0))
	return Vector2(top, lerpf(bottom(span, i), bottom(span, j), part))

func moving_island() -> Rect2:
	if map.id != "ilhas":
		return Rect2()
	var phase := posmod(shot + map_seed % 10, 10)
	var x := roundf(212.0 + 216.0 * (1.0 - absf(phase - 5) / 5.0))
	return Rect2(x - MOVING_WIDTH * 0.5, MOVING_Y, MOVING_WIDTH, MOVING_DEPTH)

func material_at(point: Vector2) -> String:
	if point.x < 0.0 or point.x > WIDTH or point.y >= HEIGHT:
		return ""
	if moving_island().has_point(point):
		return "ilha_movel"
	if map.mast is Dictionary:
		var mast: Dictionary = map.mast
		if Rect2(float(mast.x) - float(mast.width) * 0.5, float(mast.y), float(mast.width), float(mast.depth)).has_point(point):
			return "obstaculo"
	for spike: Array in map.ceiling:
		var fraction := 1.0 - absf(point.x - float(spike[0])) / float(spike[1])
		if fraction > 0.0 and point.y >= 0.0 and point.y <= float(spike[2]) * fraction:
			return "obstaculo"
	if barrel_at(point) >= 0:
		return "barril"
	var faces := faces_at(point.x)
	if faces.x < faces.y and point.y >= faces.x and point.y <= faces.y:
		return "solo"
	return ""

func sweep(from: Vector2, to: Vector2) -> Dictionary:
	var steps := maxi(1, ceili(from.distance_to(to) * 2.0))
	for i in range(1, steps + 1):
		var p := from.lerp(to, float(i) / steps)
		var material := material_at(p)
		if not material.is_empty():
			return {"position": p, "material": material}
	return {}

func support(x: float, min_y: float) -> float:
	var surface := faces_at(x)
	var result := INF
	if surface.x < surface.y and surface.x < HEIGHT and surface.x >= min_y:
		result = surface.x
	var moving := moving_island()
	if moving.size.x > 0 and x >= moving.position.x and x < moving.end.x and moving.position.y >= min_y:
		result = minf(result, moving.position.y)
	return result

func excavate(point: Vector2, radius: int, depth: float) -> void:
	var faces := faces_at(point.x)
	if faces.x >= faces.y:
		return
	var base := maxf(point.y, faces.x)
	for span: Vector2i in spans():
		for i in range(span.x, span.y + 1):
			var offset := absf(i * STEP - point.x)
			if offset >= radius:
				continue
			var lower := bottom(span, i)
			var carved := minf(HEIGHT - 20.0, base + roundf((radius - offset) * 0.55 * depth))
			profile[i] = maxf(profile[i], minf(carved, lower))
	if map.id == "ponte" and section_at(point.x) == BRIDGE[1]:
		var span: Vector2i = BRIDGE[1]
		var count := span.y - span.x + 1
		var plank := mini(7, floori((roundi(point.x / STEP) - span.x) * 8.0 / count))
		plank_hp[plank] = maxi(0, plank_hp[plank] - ceili(radius / 2.0))
		for i in range(span.x, span.y + 1):
			var part := mini(7, floori((i - span.x) * 8.0 / count))
			var lower := bottom(span, i)
			profile[i] = lower if plank_hp[part] == 0 else minf(profile[i], lower - 1.0)
	if map.sand is Dictionary:
		var rise := float(map.sand.rise)
		for i in range(1, COLUMNS):
			profile[i] = maxf(profile[i], profile[i - 1] - rise)
		for i in range(COLUMNS - 2, -1, -1):
			profile[i] = maxf(profile[i], profile[i + 1] - rise)
	if map.ledge is Dictionary and ledge_hp > 0 and absf(point.x - float(map.ledge.x)) < float(map.ledge.width) * 0.5:
		ledge_hp = maxi(0, ledge_hp - radius)
		if ledge_hp == 0:
			for i in range(COLUMNS):
				var part := 1.0 - absf(i * STEP - float(map.ledge.x)) / (float(map.ledge.width) * 0.5)
				if part > 0.0:
					profile[i] = minf(HEIGHT - 20.0, profile[i] + roundf(part * float(map.ledge.drop)))

func strips(span: Vector2i) -> Array[PackedVector2Array]:
	var result: Array[PackedVector2Array] = []
	for i in range(span.x, span.y):
		var x := i * STEP
		var a := profile[i]
		var b := profile[i + 1]
		var floor_a := bottom(span, i)
		var floor_b := bottom(span, i + 1)
		if a >= floor_a and b >= floor_b:
			continue
		if map.id == "ilhas" or map.id == "ponte":
			var strip := PackedVector2Array([Vector2(x, a), Vector2(x + STEP, b)])
			if b < floor_b:
				strip.append(Vector2(x + STEP, floor_b))
			if a < floor_a:
				strip.append(Vector2(x, floor_a))
			result.append(strip)
		elif a != b:
			var slope := 1.5 if absf(a - b) <= 12.0 else 0.0
			result.append(PackedVector2Array([Vector2(x, a), Vector2(x + 2.0 - slope, a), Vector2(x + 2.0 + slope, b), Vector2(x + STEP, b), Vector2(x + STEP, floor_b), Vector2(x, floor_a)]))
		else:
			result.append(PackedVector2Array([Vector2(x, a), Vector2(x + STEP, b), Vector2(x + STEP, floor_b), Vector2(x, floor_a)]))
	return result
