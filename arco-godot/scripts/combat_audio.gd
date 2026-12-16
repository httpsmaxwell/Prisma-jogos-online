extends Node

const SAMPLE_RATE := 22050
const PROFILES := {
	"tijolo": [158.0, 64.0, 0.73, 0.23], "cesto": [450.0, 187.0, 0.36, 0.32],
	"ventosa": [240.0, 92.0, 0.18, 0.30], "arcoiris": [560.0, 360.0, 0.13, 0.36],
	"trovao": [110.0, 51.0, 0.84, 0.39], "kitmedico": [660.0, 880.0, 0.08, 0.30],
	"cometa": [510.0, 211.0, 0.28, 0.27], "sino": [765.0, 510.0, 0.1, 0.42],
}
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
		var profile: Array = PROFILES.get(id, [405.0 + float(posmod(id.hash(), 260)), 270.0, 0.16, 0.25])
		var notes := profile.duplicate()
		match cue:
			"tiro": notes = [profile[0] * 1.48, profile[0] * 0.52, profile[2] * 0.6, 0.16]
			"terra": notes = [101.0, 46.0, 0.85, 0.17]
			"queda": notes = [270.0, 46.0, 0.27, 0.28]
			"pow": notes = [profile[0] * 0.69, profile[1] * 1.4, 0.45, 0.44]
		sounds[key] = tone(notes)
	var voice := voices[next_voice]
	next_voice = (next_voice + 1) % voices.size()
	voice.stop()
	voice.stream = sounds[key]
	voice.volume_db = -9 if cue == "terra" else -5
	voice.play()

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
