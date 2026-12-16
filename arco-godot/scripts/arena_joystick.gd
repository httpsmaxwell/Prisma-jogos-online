extends Control

var vector := Vector2.ZERO
var held := false
var active := true

func _ready() -> void:
	custom_minimum_size = Vector2(106, 98)
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	tooltip_text = "Arraste para os lados para mover ou na vertical para olhar o mapa"

func set_active(value: bool) -> void:
	if active == value:
		return
	active = value
	if not active:
		held = false
		vector = Vector2.ZERO
	queue_redraw()

func _gui_input(event: InputEvent) -> void:
	if not active:
		return
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		held = event.pressed
		vector = ((event.position - size * 0.5) / 36).limit_length() if held else Vector2.ZERO
		accept_event()
		queue_redraw()
	elif event is InputEventMouseMotion and held:
		vector = ((event.position - size * 0.5) / 36).limit_length()
		accept_event()
		queue_redraw()

func _draw() -> void:
	var center := size * 0.5
	var alpha := 1.0 if active else 0.46
	draw_circle(center, 43, Color(0.08, 0.15, 0.12, 0.74 * alpha), true, -1, true)
	draw_arc(center, 42, 0, TAU, 48, Color(0.72, 0.87, 0.79, 0.62 * alpha), 1.5, true)
	var thumb := center + vector * 21
	draw_circle(thumb, 23, Color(0.48, 0.64, 0.55, 0.6 * alpha), true, -1, true)
	for axis in [Vector2.LEFT, Vector2.RIGHT]:
		var tip: Vector2 = thumb + axis * 12
		var middle: Vector2 = tip - axis * 6
		draw_polyline(PackedVector2Array([middle + Vector2(0, -5), tip, middle + Vector2(0, 5)]), Color(1, 1, 1, alpha), 2, true)
