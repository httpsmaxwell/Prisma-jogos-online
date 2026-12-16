extends SceneTree

const Arena = preload("res://scenes/arena.tscn")
const Effects = preload("res://scripts/material_effects.gd")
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
	var tracks := {}
	var atmospheres := {}
	var samples := {}
	for index in range(arena.maps.size()):
		arena.select_map(index)
		var map_id: String = arena.model.map.id
		var song := arena.audio.music.stream as AudioStreamWAV
		var ambience := arena.audio.ambience.stream as AudioStreamWAV
		check(song != null and ambience != null, "Duas camadas em " + map_id)
		if song and ambience:
			check(song.loop_mode == AudioStreamWAV.LOOP_FORWARD and song.get_length() > 35.0, "Trilha em loop " + map_id)
			check(ambience.loop_mode == AudioStreamWAV.LOOP_FORWARD and ambience.get_length() > 7.0, "Ambiente em loop " + map_id)
			tracks[hash(song.data)] = true
			atmospheres[hash(ambience.data)] = true
		var before: PackedFloat32Array = arena.model.profile.duplicate()
		var x: float = arena.model.map.spawns[0]
		var hit := Vector2(x, arena.model.faces_at(x).x)
		arena.show_material(before, before, hit)
		check(arena.material_bursts.is_empty(), "Sem detrito quando o terreno está intacto")
		arena.model.excavate(hit, 28, 1)
		arena.show_material(before, arena.model.profile, hit)
		check(arena.material_bursts.size() == 1 and arena.material_bursts[0].material == Effects.MAP_MATERIAL[map_id], "Material de " + map_id)
		var sample: AudioStreamWAV = arena.audio.sounds["terra:" + Effects.MAP_MATERIAL[map_id]]
		samples[hash(sample.data)] = true
	check(tracks.size() == 9 and atmospheres.size() == 9 and samples.size() == 9, "Nove trilhas, ambientes e impactos distintos")
	var before: PackedFloat32Array = arena.model.profile.duplicate()
	var deck := Vector2(320, arena.model.faces_at(320).x + 1)
	arena.model.excavate(deck, 28, 1)
	var wood := Effects.removed(arena.model, before, arena.model.profile, deck)
	check(wood.get("material") == "wood", "Tabuleiro usa madeira e margens usam raízes")
	for i in range(8):
		arena.show_material(before, arena.model.profile, deck)
	check(arena.material_bursts.size() == 3, "Sobrecarga de partículas limitada")
	arena.audio.start_music()
	check(arena.audio.music.playing and arena.audio.ambience.playing, "Trilha e ambiente juntos")
	arena.audio.set_enabled(false)
	check(not arena.audio.music.playing and not arena.audio.ambience.playing, "Mudo para as duas camadas")
	print("Arco Godot · materiais e áudio dos mapas · %d falhas" % failures)
	quit(1 if failures else 0)
