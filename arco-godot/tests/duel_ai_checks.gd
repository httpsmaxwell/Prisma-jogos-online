extends SceneTree

const AI = preload("res://scripts/duel_ai.gd")
const Model = preload("res://scripts/terrain_model.gd")
const Arena = preload("res://scenes/arena.tscn")
var failures := 0

func check(condition: bool, message: String) -> void:
	if not condition:
		failures += 1
		push_error(message)

func _initialize() -> void:
	call_deferred("run")

func run() -> void:
	var arena := Arena.instantiate()
	root.add_child(arena)
	for i in range(arena.maps.size()):
		for breeze in [-4, 0, 4]:
			arena.select_map(i)
			arena.computer_enabled = true
			arena.turn = 1
			arena.wind = breeze
			var shooter: Vector2 = arena.fighters[1] - Vector2(0, 16)
			var enemy: Vector2 = arena.fighters[0] - Vector2(0, 12)
			var search := AI.new(arena.model, shooter, enemy, breeze, -1.0, arena.weapons[0])
			var slices := 0
			while not search.search_slice(4000) and slices < 1000:
				slices += 1
			check(slices < 1000, "Busca deve terminar")
			var prediction := int(search.best.damage)
			var damage_measured := compare_flight(arena, search.best)
			check(damage_measured == prediction, "Previsão coincide com tiro %s vento %d: %d / %d" % [arena.model.map.id, breeze, prediction, damage_measured])
			print("%s · vento %+d · %d°/%d%% · dano %d" % [arena.model.map.id, breeze, search.best.angle, search.best.power, damage_measured])
	arena.select_map(0)
	arena.computer_enabled = true
	arena.end_shot("Teste")
	var old_position: Vector2 = arena.fighters[1]
	arena.move_fighter(4.0)
	arena.fire()
	check(not arena.shot_live and arena.fighters[1] == old_position, "Entrada humana bloqueada na vez da IA")
	for frame in range(1500):
		arena._process(1.0 / 60.0)
		if arena.turn == 0:
			break
	check(arena.turn == 0 and arena.model.shot == 2, "A IA dispara uma vez e devolve o turno")
	arena.turn = 1
	arena.tick_computer(0)
	arena.select_map(8)
	arena._process(1.0)
	check(arena.turn == 0 and not arena.shot_live and arena.computer_search == null, "Mapa novo limpa disparo pendente")
	print("Arco Godot · IA · %d falhas" % failures)
	quit(1 if failures else 0)

func compare_flight(arena, choice: Dictionary) -> int:
	arena.start_shot(choice.angle, choice.power, arena.weapons[0], 0)
	for frame in range(240):
		if not arena.shot_live:
			break
		arena._process(1.0 / (30.0 if frame % 2 == 0 else 90.0))
	check(not arena.shot_live and arena.model.shot == 1, "Tiro da IA termina exatamente uma vez")
	return 100 - arena.hp[0]
