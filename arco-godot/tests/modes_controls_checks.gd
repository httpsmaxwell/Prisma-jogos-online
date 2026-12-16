extends SceneTree

const Arena = preload("res://scenes/arena.tscn")
var failures := 0

func _initialize() -> void:
	call_deferred("run")

func check(value: bool, message: String) -> void:
	if not value:
		failures += 1
		push_error(message)

func run() -> void:
	var arena := Arena.instantiate()
	root.add_child(arena)
	arena.audio.enabled = false
	arena.start_quick()
	var map := str(arena.model.map.id)
	check(arena.quick and arena.computer_enabled and not arena.practice, "Partida rápida contra a IA")
	check(arena.selected_kits[0] != arena.selected_kits[1], "Personagens diferentes")
	arena.start_quick()
	check(str(arena.model.map.id) != map, "Mapa não se repete em Partida rápida")
	check(not arena.power_strip.visible and arena.selected_special().is_empty(), "Faixa fechada por padrão")
	arena.change_mode(2)
	arena.select_map(0)
	check(arena.practice and not arena.computer_enabled and not arena.effect.is_item_disabled(9) and not arena.effect.is_item_disabled(17), "Treino libera itens e POW")
	arena._process(30)
	check(arena.turn == 0 and arena.remaining == 20, "Treino sem cronômetro")
	arena.toggle_power_strip()
	check(arena.power_strip.visible, "Abre faixa de poderes")
	arena.choose_power(2)
	check(not arena.power_strip.visible and arena.selected_special() == "escavacao", "Selar e fechar faixa")
	arena.toggle_power_strip()
	check(arena.selected_special().is_empty(), "Cancela pelo selo")
	var pos: Vector2 = arena.fighters[0]
	arena.joystick.held = true
	arena.joystick.vector = Vector2.RIGHT
	arena.tick_joystick(0.08)
	check(arena.fighters[0].x > pos.x, "Joystick move personagem")
	var camera: float = arena.camera_y
	arena.joystick.vector = Vector2.UP
	arena.tick_joystick(0.08)
	check(arena.camera_y > camera, "Joystick move câmera")
	arena.joystick.held = false
	var key := InputEventKey.new()
	key.keycode = KEY_SPACE
	key.pressed = true
	arena._input(key)
	arena._process(0.7)
	key.pressed = false
	arena._input(key)
	check(arena.shot_live and not arena.charging and arena.last_power > 10, "Espaço carrega e dispara")
	for i in range(420):
		if not arena.shot_live:
			break
		arena._process(1.0 / 60)
	check(arena.model.shot == 1 and arena.turn == 0, "Treino mantém jogador após primeiro tiro")
	arena.repeat_practice_shot()
	check(arena.shot_live and is_equal_approx(arena.last_power, arena.practice_shot.power), "Repete tiro de treino")
	print("Arco Godot · modos e controles · %d falhas" % failures)
	quit(1 if failures else 0)
