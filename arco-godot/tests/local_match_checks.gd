extends SceneTree

const Arena = preload("res://scenes/arena.tscn")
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
	var players := [{"kit": "duna", "skill": "calmaria", "weapon": "ventosa"},
		{"kit": "nevoa", "skill": "casulo", "weapon": "sino"}]
	arena.start_configured_match({"mode": "local", "map": "ponte", "players": players})
	check(arena.fighter_name(0) == "Duna" and arena.fighter_name(1) == "Névoa", "Dois personagens independentes")
	check(arena.selected_weapon_for(0).id == "ventosa" and arena.selected_weapon_for(1).id == "sino", "Duas armas independentes")
	check(not arena.effect.is_item_disabled(1) and arena.effect.is_item_disabled(3), "Jogador 1 recebe apenas a habilidade escolhida")
	arena.pass_turn()
	check(arena.effect.is_item_disabled(1) and not arena.effect.is_item_disabled(3), "Jogador 2 recebe a própria habilidade")
	for i in range(28):
		arena.pass_turn()
	check(not arena.outcome and arena.model.shot == 29, "Duelo segue até o último turno")
	arena.hp[1] = 82
	arena.pass_turn()
	check(arena.outcome and arena.local_result.winner == 0 and arena.local_result.turns == 30, "Limite de 30 com vitória por vida")
	arena.restart_local_match()
	check(not arena.outcome and arena.hp == [100, 100] and arena.turn == 1 and arena.model.shot == 0, "Revanche reinicia a rodada e troca a saída")
	check(arena.model.map.id == "ponte" and arena.selected_weapon_for(1).id == "sino", "Revanche mantém mapa e equipamento")
	for i in range(30):
		arena.pass_turn()
	check(arena.outcome and arena.local_result.winner == -1, "Vida igual dá empate")

	arena.start_configured_match({"mode": "local", "map": "ponte", "rule": "demolicao", "players": players})
	arena.fighters[0] = Vector2(170, 320)
	arena.falls[0] = true
	for i in range(45):
		arena._process(1.0 / 60.0)
	check(arena.outcome and arena.hp[0] == 85 and arena.local_result.winner == 1, "Demolição encerra por queda mesmo com vida restante")

	arena.start_configured_match({"mode": "local", "map": "colinas", "rule": "ventoForte"})
	check(arena.wind == 4 and arena.local_wind(-3) == -6, "Vento Forte dobra a intensidade")
	arena.start_configured_match({"mode": "local", "map": "colinas", "rule": "delay"})
	arena.start_shot(45, 50, arena.selected_weapon_for(0), 0, "calmaria")
	arena.finish_projectile("Teste")
	arena.pass_turn()
	check(arena.turn == 1 and arena.local_delay == [140, 100], "Linha do Tempo calcula atraso do especial")

	arena.start_configured_match({"mode": "computer", "map": "colinas", "difficulty": "easy", "players": players})
	check(arena.computer_enabled and arena.difficulty == "easy", "Configuração Fácil")
	arena.start_configured_match({"mode": "computer", "map": "colinas", "difficulty": "normal", "players": players})
	check(arena.computer_enabled and arena.difficulty == "normal", "Configuração Normal")
	arena.start_configured_match({"mode": "practice", "map": "colinas", "players": players})
	check(arena.practice and not arena.effect.is_item_disabled(17), "Treino continua com POW livre")
	print("Arco Godot · configuração, regras locais e revanche · %d falhas" % failures)
	quit(1 if failures else 0)
