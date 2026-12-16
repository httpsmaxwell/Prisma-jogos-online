extends RefCounted

const TerrainModel = preload("res://scripts/terrain_model.gd")
const DURATION := 0.55
const MAP_MATERIAL := {
	"colinas": "grass", "dunas": "sand", "ilhas": "granite", "conves": "wood",
	"praia": "shell", "caverna": "crystal", "canyon": "sandstone", "lagoa": "slate", "ponte": "roots",
}
const PALETTES := {
	"grass": [Color("#92bd4c"), Color("#ad6a3d")], "sand": [Color("#efb360"), Color("#ffe2a1")],
	"granite": [Color("#83849f"), Color("#d8ddea")], "wood": [Color("#c08042"), Color("#f4bf76")],
	"shell": [Color("#ff9c80"), Color("#fff0c7")], "crystal": [Color("#6bd9ff"), Color("#ca9dff")],
	"sandstone": [Color("#cf6545"), Color("#ffb56c")], "slate": [Color("#8478b7"), Color("#c8cefa")],
	"roots": [Color("#be7a44"), Color("#a4bd64")],
}
const STEPS := [
	Vector3(-41, 17, 1.0), Vector3(34, 29, 0.87), Vector3(-17, 39, 0.81),
	Vector3(44, 12, 0.68), Vector3(-32, 23, 0.72), Vector3(20, 31, 0.64),
]

static func removed(model: TerrainModel, old: PackedFloat32Array, current: PackedFloat32Array, impact: Vector2) -> Dictionary:
	if old.size() != current.size():
		return {}
	var nearest := -1
	for i in range(old.size()):
		if current[i] > old[i] and (nearest < 0 or absf(i * model.STEP - impact.x) < absf(nearest * model.STEP - impact.x)):
			nearest = i
	if nearest < 0:
		return {}
	var x := nearest * model.STEP
	var material: String = MAP_MATERIAL.get(model.map.id, "grass")
	var y := old[nearest]
	if model.map.id == "ponte" and nearest >= model.BRIDGE[1].x and nearest <= model.BRIDGE[1].y:
		material = "wood"
		y = clampf(impact.y, y, model.bottom(model.BRIDGE[1], nearest))
	return {"point": Vector2(x, y), "material": material}

static func draw(canvas: Node2D, event: Dictionary, compact: bool) -> void:
	var t := clampf(1.0 - float(event.time) / DURATION, 0, 1)
	var position: Vector2 = event.point
	var id: String = event.material
	var colors: Array = PALETTES[id]
	var drift := float(event.wind) * t * t
	if id in ["sand", "sandstone", "shell"]:
		for i in range(2 if compact else 3):
			var offset := Vector2((i - 1) * (4 + 15 * t) + drift, -3 - t * 10 - i % 2 * 4)
			canvas.draw_circle(position + offset, 3 + t * (8 + i), Color(colors[0], (1 - t) * 0.28), true, -1, true)
	for i in range(4 if compact else STEPS.size()):
		var path: Vector3 = STEPS[i]
		var at := position + Vector2(path.x * t + drift, -path.y * 4.0 * t * (1.0 - t))
		var tint := Color(colors[i % 2], minf(1.0, (1.0 - t) * 2.5))
		var size := path.z * (3.5 if not compact else 3.2)
		var angle := t * (3 if i % 2 == 0 else -3) + i
		chip(canvas, id, at, size, angle, tint, i)

static func chip(canvas: Node2D, id: String, at: Vector2, size: float, angle: float, tint: Color, variation: int) -> void:
	var axis := Vector2.from_angle(angle) * size
	var across := Vector2(-axis.y, axis.x)
	if id == "wood" or (id == "roots" and variation % 2 == 0):
		canvas.draw_polyline(PackedVector2Array([at - axis * 1.8, at + across * 0.35, at + axis * 1.8 - across * 0.15]), tint, 1.7, true)
	elif id == "sand":
		canvas.draw_circle(at, size * 0.50, tint, true, -1, true)
	elif id == "shell":
		canvas.draw_arc(at, size, -PI + angle, angle, 7, tint, 1.7, true)
		canvas.draw_line(at - across * 0.68, at + across * 0.4, tint, 1, true)
	else:
		var sharpness := 1.7 if id == "crystal" else (1.35 if id in ["slate", "grass", "roots"] else 1.0)
		canvas.draw_colored_polygon(PackedVector2Array([at - axis * sharpness, at + across * 0.72,
			at + axis * sharpness, at - across * 0.60]), tint)
		if id in ["crystal", "slate", "grass"]:
			canvas.draw_line(at - axis * 0.65, at + axis * 0.65, Color(1.0, 0.96, 0.83, tint.a * 0.7), 0.8, true)
