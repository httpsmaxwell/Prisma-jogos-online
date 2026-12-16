extends SceneTree

const Arena = preload("res://scenes/arena.tscn")
const AI = preload("res://scripts/duel_ai.gd")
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

	arena.select_map(4)
	arena.model.shot = 1
	var x := 450.0
	arena.fighters[0] = Vector2(x, arena.model.faces_at(x).x)
	arena.move_fighter(4)
	check(arena.model.high_tide() and arena.fighters[0].x == 452.0, "Maré reduz o deslocamento à metade")
	check(arena.model.tide_scale(300) == 1.0, "Maré só atua na área da espuma")

	arena.select_map(7)
	var center: float = arena.model.current_x()
	arena.model.shot = 4
	check(arena.model.current_x() != center, "Corrente muda de posição")
	arena.model.shot = 0
	arena.fighters[0] = Vector2(320, 140)
	arena.start_shot(45, 20, arena.weapons[0], 0)
	var no_current := AI.position_at(arena.shot_origin, arena.velocity, AI.acceleration(arena.shot_breeze), 1)
	arena.tick_projectile()
	check(is_equal_approx(arena.projectile.y, no_current.y - 0.72), "Corrente altera a trajetória real")

	arena.select_map(3)
	var barrel: Vector2 = arena.model.barrel_position(0)
	check(arena.model.material_at(barrel) == "barril", "Barril intercepta projétil")
	arena.start_shot(45, 50, arena.weapons[0], 0)
	arena.impact(barrel, "barril")
	check(arena.model.barrels[0] == 1, "Primeiro tiro só danifica o barril")
	barrel = arena.model.barrel_position(0)
	arena.fighters[0] = barrel + Vector2(20, 12)
	arena.start_shot(45, 50, arena.weapons[0], 0)
	arena.impact(barrel, "barril")
	check(arena.model.barrels[0] == 0 and arena.model.barrel_at(barrel) == -1 and arena.hp[0] < 84, "Segundo impacto explode e causa dano em área")

	arena.select_map(0)
	arena.model.shot = 10
	arena.model.update_chest(arena.hp, false)
	var treasure := Vector2(arena.model.chest.x, arena.model.chest.y)
	arena.collect_chest(treasure - Vector2(40, 0), treasure + Vector2(40, 0))
	check(arena.model.chest.is_empty() and arena.pow_charge[0] == 30, "Baú recolhido pela passagem do projétil")
	arena.model.update_chest(arena.hp, false)
	check(arena.model.chest.is_empty(), "Baú único")
	arena.select_map(0)
	arena.model.shot = 10
	arena.hp[0] = 19
	arena.model.update_chest(arena.hp, false)
	check(arena.model.chest.is_empty(), "Baú não aparece com jogador abaixo de 20 HP")

	arena.select_map(0)
	arena.start_shot(45, 55, arena.weapons[0], 0, "leque")
	check(arena.fan.size() == 3 and arena.shot_queue.is_empty(), "Leque dispara três projéteis juntos")
	arena.tick_projectile()
	check(arena.fan.size() == 3 and arena.fan[0].position != arena.fan[1].position and arena.turn == 0, "Abertura no mesmo quadro")
	for step in range(230):
		if not arena.shot_live:
			break
		arena.tick_projectile()
	check(arena.fan.is_empty() and arena.model.shot == 1 and arena.turn == 1, "Leque resolve três trajetórias em um único turno")
	print("Arco Godot · eventos dos mapas · %d falhas" % failures)
	quit(1 if failures else 0)
