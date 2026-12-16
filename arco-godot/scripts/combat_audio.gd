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
var enabled := true
var voices: Array[AudioStreamPlayer] = []
var sounds: Dictionary = {}
var next_voice := 0
var music: AudioStreamPlayer

func _ready() -> void:
	for i in range(5):
		var voice := AudioStreamPlayer.new()
		add_child(voice)
		voices.append(voice)
	music = AudioStreamPlayer.new()
	music.volume_db = -23
	add_child(music)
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
		for voice in voices:
			voice.stop()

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
		"terra": notes = [101.0, 46.0, 0.85, 0.17]
		"queda": notes = [270.0, 46.0, 0.27, 0.28]
		"pow": notes = [profile[0] * 0.69, profile[1] * 1.4, 0.45, 0.44]
	return tone(notes)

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

func start_music() -> void:
	if not enabled or music.playing:
		return
	if music.stream == null:
		music.stream = make_music()
	music.play()

func make_music() -> AudioStreamWAV:
	const BEAT := 0.46
	const MELODY := [76, 79, 81, 79, 74, 77, 81, 77, 72, 76, 79, 76, 74, 76, 77, 74]
	const BASS := [48, 45, 41, 43]
	var length := roundi(BEAT * MELODY.size() * SAMPLE_RATE)
	var data := PackedByteArray()
	data.resize(length * 2)
	for i in range(length):
		var time := i / float(SAMPLE_RATE)
		var step := mini(MELODY.size() - 1, floori(time / BEAT))
		var phase := fmod(time, BEAT)
		var melody := TAU * 440.0 * pow(2.0, (MELODY[step] - 69) / 12.0) * phase
		var bass := TAU * 440.0 * pow(2.0, (BASS[step / 4] - 69) / 12.0) * phase
		var envelope := minf(1.0, phase * 80.0) * pow(1.0 - phase / BEAT, 2)
		var sample := ((sin(melody) * 0.48 + sin(melody * 2.0) * 0.12) * envelope +
			sin(bass) * envelope * 0.38)
		data.encode_s16(i * 2, roundi(sample * 18000))
	var wav := AudioStreamWAV.new()
	wav.format = AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate = SAMPLE_RATE
	wav.loop_mode = AudioStreamWAV.LOOP_FORWARD
	wav.loop_end = length
	wav.data = data
	return wav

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
