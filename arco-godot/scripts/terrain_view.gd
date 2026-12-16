extends Node2D

const TerrainModel = preload("res://scripts/terrain_model.gd")

var model: TerrainModel
var patches: Array[Dictionary] = []
var island_art := preload("res://assets/terrenos/terreno_03_ilha_movel.png")
var bridge_art := preload("res://assets/terrenos/terreno_09_tabuleiro.png")
var edges := PackedVector2Array()
var show_collision := false
var revision := 0

func configure(terrain: TerrainModel) -> void:
	model = terrain
	patches.clear()
	var default_art := load("res://assets/" + str(model.map.terrain)) as Texture2D
	var sea_level := INF
	for i in range(model.COLUMNS):
		if model.map.id != "ponte" or i <= model.BRIDGE[0].y or i >= model.BRIDGE[2].x:
			sea_level = minf(sea_level, model.original[i])
	for span: Vector2i in model.spans():
		var art := default_art
		var bounds := Rect2(0, sea_level - 6.0, model.WIDTH, model.VIEW_BOTTOM - sea_level + 6.0)
		if model.map.id == "ponte" and span == model.BRIDGE[1]:
			art = bridge_art
			bounds = Rect2(span.x * model.STEP, model.original[span.x], (span.y - span.x) * model.STEP, 34)
		if model.map.id == "ilhas":
			for piece: Dictionary in model.map.platforms:
				if int(piece.from) == span.x:
					art = load("res://assets/" + str(piece.art)) as Texture2D
					break
			var top := INF
			for i in range(span.x, span.y + 1):
				top = minf(top, model.original[i])
			bounds = Rect2(span.x * model.STEP, top - 2.0, (span.y - span.x) * model.STEP, model.HEIGHT - top + 2.0)
		var scale_factor := maxf(bounds.size.x / art.get_width(), bounds.size.y / art.get_height())
		var origin := Vector2(bounds.get_center().x - art.get_width() * scale_factor * 0.5, bounds.position.y)
		patches.append({"span": span, "art": art, "origin": origin, "scale": scale_factor})
	rebuild()

func rebuild() -> void:
	revision += 1
	edges.clear()
	for patch in patches:
		var points := PackedVector2Array()
		var uv := PackedVector2Array()
		var indices := PackedInt32Array()
		var art: Texture2D = patch.art
		var image_size := art.get_size() * float(patch.scale)
		var origin: Vector2 = patch.origin
		for strip: PackedVector2Array in model.strips(patch.span):
			var triangles := Geometry2D.triangulate_polygon(strip)
			if triangles.is_empty():
				continue
			var top_count := strip.size() - 2
			if model.map.id == "ponte" or model.map.id == "ilhas":
				top_count = 2
			for k in range(1, top_count):
				edges.append(strip[k - 1])
				edges.append(strip[k])
			for index in triangles:
				indices.append(points.size() + index)
			for point in strip:
				points.append(point)
				uv.append((point - origin) / image_size)
		var mesh := ArrayMesh.new()
		if not points.is_empty():
			var arrays := []
			arrays.resize(Mesh.ARRAY_MAX)
			arrays[Mesh.ARRAY_VERTEX] = points
			arrays[Mesh.ARRAY_TEX_UV] = uv
			arrays[Mesh.ARRAY_INDEX] = indices
			mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], {}, Mesh.ARRAY_FLAG_USE_2D_VERTICES)
		patch.mesh = mesh
	queue_redraw()

func _draw() -> void:
	if model == null:
		return
	if model.map.id == "ponte":
		draw_bridge_ropes()
	for patch in patches:
		var mesh: ArrayMesh = patch.mesh
		if mesh.get_surface_count() > 0:
			draw_mesh(mesh, patch.art)
	if not edges.is_empty():
		draw_multiline(edges, Color(0.17, 0.12, 0.08, 0.7), 1.05, true)
		if show_collision:
			draw_multiline(edges, Color("#92ffb1"), 1.3, true)
			for span: Vector2i in model.spans():
				if model.map.id == "ilhas" or (model.map.id == "ponte" and span == model.BRIDGE[1]):
					for i in range(span.x, span.y):
						if model.profile[i] < model.bottom(span, i) or model.profile[i + 1] < model.bottom(span, i + 1):
							draw_line(Vector2(i * model.STEP, model.bottom(span, i)), Vector2((i + 1) * model.STEP, model.bottom(span, i + 1)), Color("#74dfff"), 1.1, true)
	var moving := model.moving_island()
	if moving.size.x > 0:
		var height := moving.size.x * island_art.get_height() / island_art.get_width()
		var r := moving
		r.size.y = height
		draw_colored_polygon(PackedVector2Array([moving.position, Vector2(moving.end.x, moving.position.y), Vector2(moving.end.x - 1.0, moving.end.y - 1.0), Vector2(moving.get_center().x, moving.end.y), Vector2(moving.position.x + 1.0, moving.end.y - 1.0)]), Color("#29434f"))
		draw_texture_rect(island_art, r, false)
		if show_collision:
			draw_rect(moving, Color("#74dfff"), false, 1.1)
	var mast: Variant = model.map.mast
	if mast is Dictionary:
		draw_rect(Rect2(float(mast.x) - float(mast.width) * 0.5, mast.y, mast.width, mast.depth), Color("#8e5733"))
	for spike: Array in model.map.ceiling:
		draw_colored_polygon(PackedVector2Array([Vector2(spike[0] - spike[1], 0), Vector2(spike[0], spike[2]), Vector2(spike[0] + spike[1], 0)]), Color("#405071"))

func draw_bridge_ropes() -> void:
	var rope := Color("#d0a678")
	draw_line(Vector2(144, 130), Vector2(144, model.profile[36]), rope, 4, true)
	draw_line(Vector2(496, 130), Vector2(496, model.profile[124]), rope, 4, true)
	var cable := PackedVector2Array()
	for x in range(144, 497, 4):
		var t := (x - 144) / 352.0
		cable.append(Vector2(x, 130.0 + 102.0 * t * (1.0 - t)))
	draw_polyline(cable, rope, 2, true)
	for i in range(50, 112, 4):
		var x := i * model.STEP
		var faces := model.faces_at(x)
		if faces.x < faces.y:
			var t := (x - 144.0) / 352.0
			draw_line(Vector2(x, 130.0 + 102.0 * t * (1.0 - t)), Vector2(x, faces.x), rope, 1.6, true)
