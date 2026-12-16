extends SceneTree

const Model = preload("res://scripts/terrain_model.gd")
const SCENE = preload("res://scenes/arena.tscn")
var failures := 0

func check(condition: bool, message: String) -> void:
	if not condition:
		failures += 1
		push_error(message)

func _initialize() -> void:
	call_deferred("run")

func run() -> void:
	var arena := SCENE.instantiate()
	root.add_child(arena)
	check(arena.maps.size() == 9, "Os nove mapas devem carregar")
	for i in range(arena.maps.size()):
		arena.select_map(i)
		var model: Model = arena.model
		check(model.profile.size() == 161, "Perfil completo: " + str(model.map.id))
		var x := float(model.map.spawns[0])
		var top := model.faces_at(x).x
		var hit := model.sweep(Vector2(x, top - 25), Vector2(x, top + 5))
		check(hit.get("material") == "solo", "Tiro de cima: " + str(model.map.id))
		check(absf(hit.position.y - top) <= 0.5, "Contato alinhado à superfície")
		var patch: Dictionary = arena.terrain_view.patches.front()
		var origin: Vector2 = patch.origin
		var scale_factor: float = patch.scale
		model.excavate(hit.position, 24, 1.0)
		var first := model.faces_at(x).x
		model.excavate(Vector2(x, first), 24, 1.0)
		check(model.faces_at(x).x >= first and first > top, "Cratera acumulativa")
		arena.terrain_view.rebuild()
		check(patch.origin == origin and patch.scale == scale_factor, "UV fica presa ao mundo")
		for piece: Dictionary in arena.terrain_view.patches:
			check(piece.mesh.get_surface_count() == 1, "Terreno visível: " + str(model.map.id))
		arena.shift_camera(500)
		check(is_equal_approx(arena.camera_y + arena.CAMERA_VIEW_HEIGHT, Model.VIEW_BOTTOM), "Limite inferior da câmera")
		check(arena.world.scale.x == arena.world.scale.y, "Escala uniforme")
		if model.map.id == "ponte":
			test_bridge(arena, model)
		if model.map.id == "ilhas":
			var platform := model.moving_island()
			check(model.material_at(platform.get_center()) == "ilha_movel", "Colisão independente da ilha móvel")
			check(model.sweep(Vector2(180, 175), Vector2(180, 270)).is_empty(), "Vão entre as ilhas")
			var center := model.faces_at(320)
			check(not model.sweep(Vector2(320, center.y + 15), Vector2(320, center.x)).is_empty(), "Face inferior das Ilhas")
	arena.select_map(0)
	arena.weapon.select(0)
	arena.angle = 22
	arena.power = 15
	arena.fire()
	check(arena.shot_live, "O controle inicia um disparo na cena")
	for step in range(240):
		if not arena.shot_live:
			break
		arena._process(1.0 / 60.0)
	check(arena.model.shot == 1 and arena.turn == 1, "O projétil conclui o turno")
	check(arena.model.profile != arena.model.original, "O projétil do duelo escava e atualiza a malha")
	print("Arco Godot · nove mapas · %d falhas" % failures)
	var capture_dir := OS.get_environment("ARCO_CAPTURE_DIR")
	if not capture_dir.is_empty():
		await capture_bridge(arena, capture_dir)
	quit(1 if failures else 0)

func capture_bridge(arena, folder: String) -> void:
	arena.select_map(8)
	var model: Model = arena.model
	var y := model.faces_at(320).x
	model.excavate(Vector2(320, y), 28, 1)
	model.excavate(Vector2(320, model.faces_at(320).x), 28, 1)
	arena.terrain_view.rebuild()
	for size in [Vector2i(960, 658), Vector2i(800, 360)]:
		root.size = size
		arena.shift_camera(12)
		await process_frame
		await RenderingServer.frame_post_draw
		var image := root.get_texture().get_image()
		check(image.save_png(folder.path_join("arco-godot-ponte-%d.png" % size.x)) == OK, "Captura da Ponte")

func test_bridge(arena, model: Model) -> void:
	check(model.sweep(Vector2(170, 145), Vector2(170, 330)).is_empty(), "Projétil atravessa o vão lateral")
	check(model.sweep(Vector2(190, 250), Vector2(450, 250)).is_empty(), "Projétil passa sob o tabuleiro")
	check(not model.sweep(Vector2(320, 250), Vector2(320, 185)).is_empty(), "Tiro de baixo colide com a madeira")
	var center := model.faces_at(320)
	arena.fighters[0] = Vector2(320, center.x)
	model.excavate(Vector2(320, center.x), 28, 1)
	check(model.material_at(Vector2(320, center.y - 0.2)) == "solo", "Primeiro impacto ainda deixa madeira")
	model.excavate(Vector2(320, center.y - 1), 28, 1)
	check(model.sweep(Vector2(320, 180), Vector2(320, 250)).is_empty(), "Segundo impacto perfura a madeira")
	arena.end_shot("Teste de apoio")
	check(arena.falls[0], "Personagem perde apoio no tabuleiro destruído")
	for step in range(150):
		arena._process(1.0 / 60.0)
	check(arena.hp[0] == 85 and not arena.outcome and is_finite(model.support(arena.fighters[0].x, 0)),
		"Queda na abertura tira 15 de vida e recoloca no Duelo padrão")
