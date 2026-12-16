extends SceneTree

const Arena = preload("res://scenes/arena.tscn")
const Combat = preload("res://scripts/combat_options.gd")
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
	var brick: Dictionary = arena.weapons[0]
	check(arena.effect.item_count == 18, "Seis poderes e todos os itens no menu")
	check(arena.effect.is_item_disabled(9), "Tiro Duplo começa bloqueado")
	arena.turns_taken[0] = 2
	arena.refresh_specials()
	check(not arena.effect.is_item_disabled(9), "Tiro Duplo abre no turno 3")
	arena.start_shot(45, 50, brick, 0, "duplo")
	var target: Vector2 = arena.fighters[1] - Vector2(0, 12)
	arena.impact(target, "direto")
	check(arena.turn == 0 and arena.next_launch > 0 and arena.hp[1] == 77, "Primeiro projétil não encerra o turno")
	arena._process(0.37)
	check(arena.shot_live, "Segundo projétil saiu")
	arena.impact(target, "direto")
	check(arena.turn == 1 and arena.hp[1] == 54, "Segundo projétil tem impacto próprio")
	check(arena.used_specials[0].has("duplo") and not arena.used_specials[1].has("duplo"), "Consumo por jogador")
	arena.select_map(0)
	arena.hp[0] = 72
	arena.start_shot(45, 50, brick, 0, "reparo")
	check(arena.hp[0] == 87, "Reparo imediato")
	arena.select_map(0)
	arena.start_shot(45, 50, brick, 0, "casulo")
	arena.finish_projectile("Teste")
	arena.start_shot(45, 50, brick, 0)
	arena.impact(arena.fighters[0] - Vector2(0, 12), "direto")
	check(arena.hp[0] == 79 and arena.shields[0] == 0, "Casulo absorve 15 e é consumido")
	check(arena.pow_charge[0] == 21 and arena.pow_charge[1] == 21, "POW carrega pelo dano real")
	arena.select_map(0)
	arena.start_shot(45, 50, brick, 0, "dano30")
	arena.impact(arena.fighters[1] - Vector2(0, 12), "direto")
	check(arena.hp[1] == 53 and arena.used_specials[0].has("dano30") and not arena.used_specials[0].has("dano20"), "Bônus consome só o item escolhido")
	arena.select_map(0)
	var x := 220.0
	var surface: float = arena.model.support(x, 0)
	arena.start_shot(45, 50, brick, 0, "salto")
	arena.impact(Vector2(x, surface), "solo")
	check(is_equal_approx(arena.fighters[0].x, x) and arena.hp[1] == 100, "Salto pousa sem dano")
	arena.select_map(0)
	arena.start_shot(45, 50, brick, 0, "calmaria")
	check(arena.shot_breeze == 0, "Calmaria aplica vento zero")
	arena.select_map(0)
	arena.start_shot(45, 50, brick, 0, "contravento")
	check(arena.shot_breeze == -arena.wind, "Contravento inverte o vento")
	arena.select_map(0)
	arena.pow_charge[0] = 60
	arena.start_shot(45, 50, brick, 2, "pow")
	check(arena.pow_charge[0] == 0, "POW zera a carga")
	check(Combat.offsets("leque") == [0.0, -5.0, 5.0], "Leque tem três trajetórias distintas")
	arena.audio.enabled = true
	arena.audio.start_music()
	arena.audio.play_cue("impacto", "trovao")
	check(arena.audio.music.stream != null and arena.audio.sounds.has("impacto:trovao"), "Áudio sintetizado")
	print("Arco Godot · combate · %d falhas" % failures)
	quit(1 if failures else 0)
