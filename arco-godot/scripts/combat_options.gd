extends RefCounted

const OPTIONS := [
	["", "Tiro normal", 1],
	["calmaria", "Calmaria", 1],
	["escavacao", "Escavação", 1],
	["casulo", "Casulo", 1],
	["impulso", "Impulso", 1],
	["pulso", "Pulso", 1],
	["contravento", "Contravento", 1],
	["reparo", "Reparo +15", 5],
	["salto", "Salto de Vento", 1],
	["duplo", "Tiro Duplo", 3],
	["triplo", "Rajada Tripla", 5],
	["leque", "Tiro em Leque", 4],
	["dano10", "Dano +10%", 1],
	["dano20", "Dano +20%", 1],
	["dano30", "Dano +30%", 3],
	["dano40", "Dano +40%", 4],
	["dano50", "Dano +50%", 5],
	["pow", "POW", 1],
]

const COLORS := {
	"tijolo": Color("#ffb162"), "cesto": Color("#ffd45f"), "ventosa": Color("#ff95ea"),
	"arcoiris": Color("#a9c8ff"), "trovao": Color("#fff181"), "kitmedico": Color("#9ef69b"),
	"cometa": Color("#ffa888"), "sino": Color("#ffcb67"),
	"calmaria": Color("#9df7ff"), "escavacao": Color("#ffc187"), "casulo": Color("#80e5ba"),
	"impulso": Color("#fcb27e"), "pulso": Color("#ffd367"), "contravento": Color("#dcb3ff"),
	"reparo": Color("#98f394"), "salto": Color("#b2e0ff"), "pow": Color("#ffe179"),
}

static func is_skill(id: String) -> bool:
	return id in ["calmaria", "escavacao", "casulo", "impulso", "pulso", "contravento"]

static func wind_for(id: String, breeze: float) -> float:
	if id == "calmaria":
		return 0.0
	return -breeze if id == "contravento" else breeze

static func offsets(id: String) -> Array:
	match id:
		"duplo": return [0.0, 0.0]
		"triplo": return [0.0, 0.0, 0.0]
		"leque": return [0.0, -5.0, 5.0]
		_: return [0.0]

static func label_for(id: String) -> String:
	for option in OPTIONS:
		if option[0] == id:
			return option[1]
	return ""
