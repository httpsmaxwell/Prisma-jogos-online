extends SceneTree

const Arena = preload("res://scenes/arena.tscn")
const FRAME := 1.0 / 60.0
var failures := 0

func _initialize() -> void:
	call_deferred("run")

func check(condition: bool, message: String) -> void:
	if not condition:
		failures += 1
		push_error(message)

func run() -> void:
	var arena := Arena.instantiate()
	root.add_child(arena)
	arena.audio.enabled = false
	arena.change_mode(2)
	arena.shift_camera(58.0)
	var manual_y: float = arena.camera_y
	arena.begin_charge()
	arena._process(0.35)
	check(arena.charging and is_equal_approx(arena.camera_y, manual_y), "Carga respeita a câmera manual")
	for shot in range(10):
		arena.select_map(shot % arena.maps.size())
		arena.start_shot(19.0 + shot * 6.0, 36.0 + shot * 7.0, arena.weapons[shot % arena.weapons.size()], 0)
		var panned := false
		var frame_kept_fighters := true
		for frame in range(500):
			var previous_y: float = arena.camera_y
			arena._process(FRAME)
			panned = panned or absf(arena.camera_y - previous_y) > 0.1
			if arena.shot_live:
				for p in arena.fighters:
					frame_kept_fighters = frame_kept_fighters and p.y - 46.0 >= arena.camera_y - 0.01 and p.y <= arena.camera_y + arena.CAMERA_VIEW_HEIGHT
			if not arena.shot_live and not arena.camera_active and not arena.camera_returning:
				break
		check(frame_kept_fighters and panned and is_equal_approx(arena.camera_y, arena.CAMERA_HOME), "Tiro %d mantém os dois no quadro e recentraliza" % (shot + 1))
		check(arena.camera_y >= 0 and arena.camera_y + arena.CAMERA_VIEW_HEIGHT <= arena.model.VIEW_BOTTOM, "Câmera permanece dentro do fundo")
		check(arena.world.scale.is_equal_approx(Vector2.ONE * arena.SCALE), "Proporção de personagens e terreno estável")
	check_local_falls(arena)
	check_online_fall(arena)
	print("Arco Godot · câmera e quedas · %d falhas" % failures)
	quit(1 if failures else 0)

func check_local_falls(arena: Node) -> void:
	arena.select_map(0)
	var floor_y: float = arena.fighters[0].y
	arena.fighters[0].y -= 20.0
	arena.falls[0] = true
	arena.tick_local_falls(FRAME)
	check(arena.falls[0] and arena.fighters[0].y < floor_y - 18.0, "Queda começa suavemente")
	for frame in range(40):
		arena.tick_local_falls(FRAME)
	check(not arena.falls[0] and is_equal_approx(arena.fighters[0].y, floor_y), "Personagem aterrissa na superfície")
	for i in range(arena.maps.size()):
		if arena.maps[i].id == "ponte":
			arena.select_map(i)
			break
	var spawn: Vector2 = arena.fighters[0]
	arena.fighters[0] = Vector2(320, 330)
	arena.falls[0] = true
	for frame in range(50):
		arena.tick_local_falls(FRAME)
	check(not arena.falls[0] and arena.hp[0] == 100 and arena.fighters[0].is_equal_approx(spawn), "Treino recoloca o personagem após queda no vão")

func check_online_fall(arena: Node) -> void:
	var spawn: Vector2 = arena.fighters[0]
	var rival: Vector2 = arena.fighters[1]
	var snapshot := {"terrain": Array(arena.model.profile), "shot": 1, "turn": 0, "wind": 1, "outcome": null,
		"fighters": [{"x": spawn.x, "y": spawn.y, "hp": 75, "pow": 0, "kit": "brisa", "weapon": "tijolo"},
			{"x": rival.x, "y": rival.y, "hp": 100, "pow": 0, "kit": "casca", "weapon": "tijolo"}],
		"last": {"falls": [{"seat": 0, "fromX": 320, "fromY": 242, "voidFall": true}]}}
	arena.online = true
	arena.online_seat = 0
	arena.online_ready = true
	arena.online_state = {"arena": snapshot}
	arena.apply_online_snapshot(snapshot, true)
	check(arena.fighters[0].is_equal_approx(spawn) and arena.fighter_visual_position(0) == Vector2(320, 242), "Replay separa a queda do estado confirmado")
	check(not arena.can_play_online(), "Replay protege o início do próximo turno")
	arena.tick_online_falls(0.2)
	check(arena.fighter_visual_position(0).y > 242 and arena.fighter_visual_position(0).y < 390, "Replay mostra descida gradual")
	arena.tick_online_falls(0.5)
	check(arena.can_play_online() and arena.fighter_visual_position(0).is_equal_approx(spawn) and arena.hp[0] == 75, "Replay termina na posição e vida do servidor")
