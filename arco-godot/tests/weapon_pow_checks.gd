extends SceneTree

const Arena = preload("res://scenes/arena.tscn")
const Pow = preload("res://scripts/weapon_pow.gd")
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
	arena.audio.enabled = true
	var hashes := {}
	for weapon: Dictionary in arena.weapons:
		var id: String = weapon.id
		arena.select_map(0)
		arena.hp[0] = 60
		arena.pow_charge[0] = 60
		var rival: Vector2 = arena.fighters[1] - Vector2(0, 12)
		var previous: PackedFloat32Array = arena.model.profile.duplicate()
		arena.start_shot(45, 72, weapon, 2, "pow")
		check(arena.pow_windup > 0 and arena.trace.is_empty() and arena.pow_charge[0] == 0, "Ativação " + id)
		arena._process(Pow.WINDUP + 0.01)
		check(arena.pow_windup == 0 and arena.trace.size() == 1 and arena.turn == 0, "Disparo " + id)
		arena.impact(rival, "direto")
		check(arena.pow_impact_id == id and arena.pow_impact_time > 0 and arena.hp[1] < 100 and arena.turn == 1, "Impacto " + id)
		check(previous != arena.model.profile, "Cratera " + id)
		check(arena.hp[0] == (78 if id == "kitmedico" else 60), "Cura " + id)
		for cue: String in arena.audio.POW_CUES:
			var stream: AudioStreamWAV = arena.audio.sounds.get(cue + ":" + id)
			check(stream != null and stream.data.size() > 1000, "Som " + cue + " " + id)
			if stream:
				hashes[hash(stream.data)] = true
	check(hashes.size() == 24, "24 amostras sonoras distintas")
	arena.audio.set_enabled(false)
	check(arena.audio.voices.all(func(voice): return not voice.playing), "Mudo encerra os sons")
	print("Arco Godot · oito POWs · %d falhas" % failures)
	quit(1 if failures else 0)
