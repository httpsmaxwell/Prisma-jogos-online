extends Node

const SAMPLE_RATE := 22050
const PROFILES := {
	"tijolo": [158.0, 64.0, 0.73, 0.23], "cesto": [450.0, 187.0, 0.36, 0.32],
	"ventosa": [240.0, 92.0, 0.18, 0.30], "arcoiris": [560.0, 360.0, 0.13, 0.36],
	"trovao": [110.0, 51.0, 0.84, 0.39], "kitmedico": [660.0, 880.0, 0.08, 0.30],
	"cometa": [510.0, 211.0, 0.28, 0.27], "sino": [765.0, 510.0, 0.1, 0.42],
}
const POW_SCORES := {
	"tijolo": [[125.0, 58.0, 0.62], [186.0, 55.0, 0.78], [78.0, 37.0, 0.86]],
	"cesto": [[260.0, 480.0, 0.08], [550.0, 258.0, 0.22], [360.0, 187.0, 0.32]],
	"ventosa": [[110.0, 230.0, 0.16], [420.0, 113.0, 0.12], [340.0, 72.0, 0.14]],
	"arcoiris": [[440.0, 760.0, 0.03], [647.0, 319.0, 0.08], [783.0, 496.0, 0.04]],
	"trovao": [[58.0, 165.0, 0.43], [220.0, 58.0, 0.92], [90.0, 26.0, 0.96]],
	"kitmedico": [[392.0, 587.0, 0.02], [880.0, 660.0, 0.04], [523.0, 880.0, 0.03]],
	"cometa": [[220.0, 410.0, 0.15], [1100.0, 252.0, 0.37], [260.0, 87.0, 0.48]],
	"sino": [[311.0, 475.0, 0.02], [620.0, 400.0, 0.02], [680.0, 660.0, 0.01]],
}
const POW_CUES := ["pow_ativar", "pow_tiro", "pow_impacto"]
const MATERIAL_SOUNDS := {
	"grass": [150.0, 78.0, 0.52, 0.24], "sand": [390.0, 125.0, 0.84, 0.29],
	"granite": [236.0, 92.0, 0.38, 0.27], "wood": [360.0, 123.0, 0.34, 0.23],
	"shell": [595.0, 366.0, 0.50, 0.26], "crystal": [1046.0, 784.0, 0.09, 0.43],
	"sandstone": [180.0, 66.0, 0.69, 0.30], "slate": [420.0, 151.0, 0.27, 0.31],
	"roots": [201.0, 90.0, 0.44, 0.27],
}
var enabled := true
var voices: Array[AudioStreamPlayer] = []
var sounds: Dictionary = {}
var next_voice := 0
var music: AudioStreamPlayer
var ambience: AudioStreamPlayer
var active_map := ""
var music_started := false
var duck := 0.0

func _ready() -> void:
	for i in range(5):
		var voice := AudioStreamPlayer.new()
		add_child(voice)
		voices.append(voice)
	music = AudioStreamPlayer.new()
	music.volume_db = -23
	add_child(music)
	ambience = AudioStreamPlayer.new()
	ambience.volume_db = -23
	add_child(ambience)
	var config := ConfigFile.new()
	if config.load("user://arco-audio.cfg") == OK:
		enabled = bool(config.get_value("audio", "enabled", true))

func set_enabled(value: bool) -> void:
	enabled = value
	var config := ConfigFile.new()
	config.set_value("audio", "enabled", value)
	config.save("user://arco-audio.cfg")
	if not enabled:
		music.stop()
		ambience.stop()
		for voice in voices:
			voice.stop()
	elif music_started:
		start_music()

func play_cue(cue: String, id: String = "tijolo") -> void:
	if not enabled or voices.is_empty():
		return
	var key := cue + ":" + id
	if not sounds.has(key):
		if cue in POW_CUES and POW_SCORES.has(id):
			sounds[key] = pow_tone(id, POW_CUES.find(cue))
		else:
			sounds[key] = basic_cue(cue, id)
	var voice := voices[next_voice]
	next_voice = (next_voice + 1) % voices.size()
	voice.stop()
	voice.stream = sounds[key]
	voice.volume_db = -9 if cue == "terra" else (-7 if cue == "pow_impacto" else -5)
	voice.play()

func basic_cue(cue: String, id: String) -> AudioStreamWAV:
	var profile: Array = PROFILES.get(id, [405.0 + float(posmod(id.hash(), 260)), 270.0, 0.16, 0.25])
	var notes := profile.duplicate()
	match cue:
		"tiro": notes = [profile[0] * 1.48, profile[0] * 0.52, profile[2] * 0.6, 0.16]
		"terra": return material_tone(id)
		"queda": notes = [270.0, 46.0, 0.27, 0.28]
		"pow": notes = [profile[0] * 0.69, profile[1] * 1.4, 0.45, 0.44]
	return tone(notes)

func material_tone(id: String) -> AudioStreamWAV:
	var profile: Array = MATERIAL_SOUNDS.get(id, MATERIAL_SOUNDS.grass)
	var wave := tone(profile)
	var bytes := wave.data
	var samples := bytes.size() / 2
	var duration: float = profile[3]
	for i in range(samples):
		var time := i / float(SAMPLE_RATE)
		var texture := 1.0
		if id == "sand" or id == "sandstone":
			texture = 0.47 + 0.53 * absf(sin(time * 197))
		elif id == "wood" or id == "roots":
			texture = 0.62 + 0.38 * pow(absf(sin(time * 83 + time * time * 210)), 5)
		var ring := 0.0
		if id in ["granite", "slate", "shell", "crystal"]:
			var frequency := float(profile[0]) * (1.4 if id == "crystal" else 2.37)
			ring = sin(TAU * frequency * time) * exp(-time * 19) * minf(1, time * 450) * 3800
		var value := roundi(bytes.decode_s16(i * 2) * texture + ring * (1.0 - time / duration))
		bytes.encode_s16(i * 2, clampi(value, -32000, 32000))
	wave.data = bytes
	return wave

func pow_tone(id: String, stage: int) -> AudioStreamWAV:
	var note: Array = POW_SCORES[id][stage]
	var duration := float([0.28, 0.24, 0.52][stage])
	var profile := note + [duration]
	var wave := tone(profile)
	var data := wave.data
	var samples := data.size() / 2
	var volume := 4150.0 if stage == 2 else 2100.0
	for i in range(samples):
		var t := i / float(samples)
		var pulse := 1.0
		if id == "cesto" or id == "arcoiris":
			pulse = pow(absf(sin(t * TAU * 2.5)), 3.0)
		elif id == "trovao" or id == "cometa":
			pulse = 0.55 + 0.45 * sin(t * (97.0 if id == "trovao" else 31.0))
		var ratio := 2.71 if id == "sino" else (1.5 if id == "kitmedico" else 0.53)
		var ringing := sin(TAU * float(note[1]) * ratio * duration * t)
		var envelope := minf(t * 48.0, 1.0) * pow(1.0 - t, 1.8)
		data.encode_s16(i * 2, clampi(data.decode_s16(i * 2) + roundi(ringing * volume * pulse * envelope), -32000, 32000))
	wave.data = data
	return wave

func select_map(map_id: String) -> void:
	if active_map == map_id:
		return
	active_map = map_id
	music.stop()
	ambience.stop()
	music.stream = load_loop("trilha", map_id)
	ambience.stream = load_loop("ambiente", map_id)
	if music_started and enabled:
		start_music()

func load_loop(layer: String, map_id: String) -> AudioStream:
	return ResourceLoader.load("res://assets/audio/%s-%s.wav" % [layer, map_id], "", ResourceLoader.CACHE_MODE_IGNORE) as AudioStreamWAV

func start_music() -> void:
	if not enabled or music.playing:
		return
	music_started = true
	if music.stream:
		music.play()
	if ambience.stream:
		ambience.play()

func stop_music() -> void:
	music_started = false
	music.stop()
	ambience.stop()
	for voice in voices:
		voice.stop()

func play_material(id: String) -> void:
	if not enabled:
		return
	duck = 0.28
	play_cue("terra", id)

func _process(delta: float) -> void:
	if not enabled or not music_started:
		return
	duck = maxf(0, duck - delta)
	music.volume_db = move_toward(music.volume_db, -21.0 if duck > 0 else -16.0, delta * 20)
	ambience.volume_db = move_toward(ambience.volume_db, -26.0 if duck > 0 else -22.0, delta * 20)

func tone(profile: Array) -> AudioStreamWAV:
	var length := roundi(float(profile[3]) * SAMPLE_RATE)
	var data := PackedByteArray()
	data.resize(length * 2)
	var random := RandomNumberGenerator.new()
	random.seed = 71
	var phase := 0.0
	for i in range(length):
		var progress := i / float(length)
		phase += TAU * lerpf(profile[0], profile[1], progress) / SAMPLE_RATE
		var envelope := minf(1.0, progress * 65.0) * pow(1.0 - progress, 2.3)
		var color := sin(phase) * 0.60 + sin(phase * 1.51) * 0.21 + sin(phase * 2.0) * 0.1
		var sound := lerpf(color, random.randf_range(-1.0, 1.0), float(profile[2]) * (1.0 - progress * 0.6))
		data.encode_s16(i * 2, roundi(sound * envelope * 24600))
	var wav := AudioStreamWAV.new()
	wav.format = AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate = SAMPLE_RATE
	wav.data = data
	return wav
