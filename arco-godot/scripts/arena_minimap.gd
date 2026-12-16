extends Control

const TerrainModel = preload("res://scripts/terrain_model.gd")
const TerrainView = preload("res://scripts/terrain_view.gd")
const VIEW := Rect2(9, 27, 128, 41)
const SIDES := [Color("#a8f0c5"), Color("#ffb481")]

var terrain: TerrainModel
var revision := -1
var segments := PackedVector2Array()
var positions: Array[Vector2] = []
var living: Array[bool] = []
var island := Rect2()
var active_seat := -1

func sync(view: TerrainView, fighters: Array[Vector2], life: Array[int], turn: int) -> void:
	var changed := false
	if terrain != view.model or revision != view.revision:
		terrain = view.model
		revision = view.revision
		rebuild_relief()
		changed = true
	var moving := terrain.moving_island()
	if moving != island:
		island = moving
		changed = true
	if positions != fighters or active_seat != turn or living.size() != life.size():
		positions.assign(fighters)
		active_seat = turn
		changed = true
	for i in range(life.size()):
		if i >= living.size():
			living.append(life[i] > 0)
		elif living[i] != (life[i] > 0):
			living[i] = life[i] > 0
			changed = true
	if changed:
		queue_redraw()

func rebuild_relief() -> void:
	segments.clear()
	for span: Vector2i in terrain.spans():
		for column in range(span.x, span.y + 1):
			var top: float = terrain.profile[column]
			var bottom := minf(terrain.bottom(span, column), TerrainModel.HEIGHT)
			if top < bottom:
				var x := column * TerrainModel.STEP
				segments.append(project(Vector2(x, top)))
				segments.append(project(Vector2(x, bottom)))

func project(world_point: Vector2) -> Vector2:
	var normalized := world_point / Vector2(TerrainModel.WIDTH, TerrainModel.HEIGHT)
	return VIEW.position + normalized.clamp(Vector2.ZERO, Vector2.ONE) * VIEW.size

func _draw() -> void:
	if not segments.is_empty():
		draw_multiline(segments, Color("#8aa99b"), 1.15)
	if island.has_area():
		draw_line(project(island.position), project(Vector2(island.end.x, island.position.y)), Color("#dbb8fb"), 2, true)
	for i in range(positions.size()):
		if not living[i]:
			continue
		var dot := project(positions[i]) - Vector2(0, 4)
		if i == active_seat:
			draw_arc(dot, 5.2, 0, TAU, 20, Color("#f8e9b7"), 1.3, true)
		draw_circle(dot, 3.7, SIDES[i], true, -1, true)
