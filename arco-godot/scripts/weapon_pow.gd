extends RefCounted

const WINDUP := 0.32
const IMPACT_TIME := 0.64
const NAMES := {
	"tijolo": "Impacto de alvenaria", "cesto": "Chuva de frutas", "ventosa": "Pressão profunda",
	"arcoiris": "Prisma radiante", "trovao": "Raio do Trovão", "kitmedico": "Pulso vital",
	"cometa": "Cometa em brasa", "sino": "Ressonância dourada",
}
const COLORS := {
	"tijolo": Color("#e78c61"), "cesto": Color("#ff8f94"), "ventosa": Color("#dc9cff"),
	"arcoiris": Color("#abdfff"), "trovao": Color("#fff79c"), "kitmedico": Color("#88efd0"),
	"cometa": Color("#ffc16d"), "sino": Color("#ffdc78"),
}
const RAINBOW := [Color("#ff9093"), Color("#ffe690"), Color("#8cf3c3"), Color("#9acaff"), Color("#eeb5ff")]

static func activation(canvas: Node2D, id: String, at: Vector2, left: float, sprite: Texture2D) -> void:
	var t := 1.0 - left / WINDUP
	var color: Color = COLORS[id]
	var radius := lerpf(24.0, 11.0, t)
	canvas.draw_circle(at, radius + 2, Color(color, 0.17), true, -1, true)
	canvas.draw_arc(at, radius, t * TAU, t * TAU + PI * 1.55, 18, color, 2, true)
	for i in range(4):
		var p := at + Vector2.from_angle(i * PI * 0.5 + t) * (radius + 5)
		motif(canvas, id, p, 2.2, color, i)
	if sprite:
		canvas.draw_texture_rect(sprite, Rect2(at - Vector2(10, 10), Vector2(20, 20)), false)

static func flight(canvas: Node2D, id: String, wake: PackedVector2Array, point: Vector2, sprite: Texture2D, time: float) -> void:
	var color: Color = COLORS[id]
	if wake.size() > 1:
		canvas.draw_polyline(wake, Color("#25243c"), 5.0, true)
		canvas.draw_polyline(wake, color, 3.0, true)
		if id == "arcoiris":
			for i in range(1, wake.size()):
				canvas.draw_line(wake[i - 1], wake[i], RAINBOW[i % RAINBOW.size()], 2.9, true)
		var step := maxi(2, wake.size() / 5)
		for i in range(0, wake.size() - 1, step):
			motif(canvas, id, wake[i] + Vector2(0, (i % 3 - 1) * 3), 2.0, Color(color, 0.7), i)
	var heading := (point - wake[maxi(0, wake.size() - 2)]).angle() if wake.size() > 1 else 0.0
	if id == "tijolo" or id == "cesto":
		heading = time * 8.0
	canvas.draw_circle(point, 9, Color(color, 0.24), true, -1, true)
	if sprite:
		canvas.draw_set_transform(point, heading)
		canvas.draw_texture_rect(sprite, Rect2(-9, -9, 18, 18), false)
		canvas.draw_set_transform(Vector2.ZERO)
	motif(canvas, id, point, 3.0, color, 0)

static func impact(canvas: Node2D, id: String, point: Vector2, left: float, major: bool) -> void:
	var t := clampf(1.0 - left / IMPACT_TIME, 0, 1)
	var strength := 1.0 - t
	var tint: Color = COLORS[id]
	var reach := (35.0 if major else 24.0) * (0.23 + t * 0.77)
	canvas.draw_circle(point, reach * 0.55, Color(tint, strength * 0.26), true, -1, true)
	match id:
		"trovao":
			var bolt := PackedVector2Array([point + Vector2(-13, -75), point + Vector2(6, -48),
				point + Vector2(-6, -33), point + Vector2(6, -18), point])
			canvas.draw_polyline(bolt, Color(tint, strength * 0.55), 7, true)
			canvas.draw_polyline(bolt, Color(Color.WHITE, strength), 2.3, true)
		"arcoiris":
			for i in range(5):
				canvas.draw_arc(point, reach + i * 3.4, -PI, 0, 17, Color(RAINBOW[i], strength), 2, true)
		"sino", "ventosa":
			for i in range(3):
				canvas.draw_arc(point, reach + i * 6.0, 0, TAU, 22, Color(tint, strength * (1.0 - i * 0.2)), 2.2, true)
		_:
			canvas.draw_arc(point, reach, 0, TAU, 20, Color(tint, strength * 0.8), 1.8, true)
	for i in range(8):
		var offset := Vector2.from_angle(i * 2.399) * reach * (0.7 + i % 3 * 0.26)
		motif(canvas, id, point + offset + Vector2(0, t * t * 8), (2.0 + i % 3) * strength, Color(tint, strength), i)

static func motif(canvas: Node2D, id: String, point: Vector2, size: float, color: Color, variation: int) -> void:
	match id:
		"tijolo":
			canvas.draw_rect(Rect2(point - Vector2(size, size * 0.6), Vector2(size * 2, size * 1.2)), color)
		"cesto":
			var fruit: Color = [Color("#ff9b82"), Color("#ffe5a0"), Color("#bbefa8")][variation % 3]
			canvas.draw_circle(point, size, Color(fruit, color.a), true, -1, true)
			canvas.draw_line(point + Vector2(0, -size), point + Vector2(size, -size * 1.6), Color("#aff2a0"), 1, true)
		"ventosa", "sino":
			canvas.draw_arc(point, size * 1.6, -PI * 0.72, PI * 0.72, 10, color, 1.3, true)
		"trovao":
			canvas.draw_polyline(PackedVector2Array([point + Vector2(-size, -size), point + Vector2(size, -size * 0.4),
				point + Vector2(-size * 0.4, size * 0.3), point + Vector2(size, size)]), color, 1.4, true)
		"kitmedico":
			canvas.draw_line(point - Vector2(size, 0), point + Vector2(size, 0), color, 1.6, true)
			canvas.draw_line(point - Vector2(0, size), point + Vector2(0, size), color, 1.6, true)
		"cometa", "arcoiris":
			canvas.draw_colored_polygon(PackedVector2Array([point - Vector2(0, size * 1.5), point + Vector2(size, 0),
				point + Vector2(0, size * 1.5), point - Vector2(size, 0)]), color)
