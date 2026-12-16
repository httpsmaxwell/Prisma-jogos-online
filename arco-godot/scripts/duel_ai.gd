extends RefCounted

const TerrainModel = preload("res://scripts/terrain_model.gd")
const MAX_FLIGHT := 220.0
const ANGLE_STEP := 4
const POWER_STEP := 4

var terrain: TerrainModel
var origin: Vector2
var target: Vector2
var wind: float
var direction: float
var weapon: Dictionary
var angle_index := 5
var power_index := 12
var best := {"angle": 45.0, "power": 60.0, "damage": 0}
var best_score := -INF

func _init(model: TerrainModel, muzzle: Vector2, enemy: Vector2, breeze: float, side: float, shot_weapon: Dictionary) -> void:
	terrain = model
	origin = muzzle
	target = enemy
	wind = breeze
	direction = side
	weapon = shot_weapon

static func launch(angle: float, power: float, direction: float, weapon: Dictionary, effect: int) -> Vector2:
	var radians := deg_to_rad(angle)
	var speed := (2.0 + power * 0.115) * float(weapon.get("speedScale", 1.0))
	if effect == 2:
		speed *= float(weapon.pow.speedScale)
	return Vector2(cos(radians) * direction, -sin(radians)) * speed

static func acceleration(breeze: float) -> Vector2:
	return Vector2(breeze * 0.018, 0.23)

static func position_at(muzzle: Vector2, velocity: Vector2, gravity: Vector2, elapsed: float) -> Vector2:
	return muzzle + velocity * elapsed + gravity * (0.5 * elapsed * elapsed)

static func contact(model: TerrainModel, from: Vector2, to: Vector2, enemy: Vector2) -> Dictionary:
	var hit := model.sweep(from, to)
	var nearest := Geometry2D.get_closest_point_to_segment(enemy, from, to)
	if nearest.distance_to(enemy) < 12.0 and (hit.is_empty() or from.distance_squared_to(nearest) < from.distance_squared_to(hit.position)):
		return {"position": nearest, "material": "direto"}
	return hit

static func outside(model: TerrainModel, point: Vector2, time: float) -> bool:
	return point.x < 0.0 or point.x > model.WIDTH or point.y > model.HEIGHT or time >= MAX_FLIGHT

static func damage_at(point: Vector2, enemy: Vector2, weapon: Dictionary) -> int:
	var distance := point.distance_to(enemy)
	return roundi((36.0 - distance * 0.68) * float(weapon.damageScale)) if distance < 35.0 else 0

func evaluate(angle: float, power: float) -> Dictionary:
	var velocity := launch(angle, power, direction, weapon, 0)
	var gravity := acceleration(wind)
	var previous := origin
	var lift := 0.0
	for frame in range(1, int(MAX_FLIGHT) + 1):
		var t := float(frame)
		var point := position_at(origin, velocity, gravity, t)
		lift += terrain.lift_at(point.x)
		point.y -= lift
		var hit := contact(terrain, previous, point, target)
		if not hit.is_empty():
			var distance := target.distance_to(hit.position)
			var damage := damage_at(hit.position, target, weapon)
			# An impact near the target may expose it on the next turn.
			var excavation := 4.0 if hit.material == "solo" else 0.0
			return {"angle": angle, "power": power, "damage": damage,
				"score": damage * 20.0 - distance + excavation}
		if outside(terrain, point, t):
			return {"angle": angle, "power": power, "damage": 0, "score": -700.0 - absf(target.x - point.x)}
		previous = point
	return {"angle": angle, "power": power, "damage": 0, "score": -1000.0}

func search_slice(budget_us: int = 2400) -> bool:
	if angle_index > 85 or int(best.damage) >= 28:
		return true
	var deadline := Time.get_ticks_usec() + budget_us
	while angle_index <= 85:
		var proposal := evaluate(angle_index, power_index)
		var score := float(proposal.score)
		if score > best_score:
			best = proposal
			best_score = score
		power_index += POWER_STEP
		if power_index > 100:
			power_index = 12
			angle_index += ANGLE_STEP
		if int(best.damage) >= 28 or Time.get_ticks_usec() >= deadline:
			break
	return angle_index > 85 or int(best.damage) >= 28
