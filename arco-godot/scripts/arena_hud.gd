extends Control

const ArenaMinimap = preload("res://scripts/arena_minimap.gd")
const GOLD := Color("#ffd477")
const TEXT := Color("#fff2da")
const PANEL := Color(0.065, 0.13, 0.11, 0.86)
const BUTTON := Color(0.09, 0.19, 0.16, 0.94)
const EDGE := Color(0.65, 0.78, 0.69, 0.52)
const ICON_NAMES := {"calmaria": "brisa", "escavacao": "duna", "casulo": "casca",
	"impulso": "salto", "pulso": "lumo", "contravento": "nevoa", "salto": "saltoVento"}

var footer: Control
var upper: Control
var center_readout: Control
var map_card: Panel
var menu_button: Button
var footer_background: Panel
var practice_tools: HBoxContainer
var minimap: ArenaMinimap
var turn_label: Label
var count_label: Label
var wind_label: Label
var timer_label: Label
var angle_label: Label
var power_label: Label
var last_label: Label
var selected_button: Button
var power_button: Button
var fire_button: Button
var pass_button: Button
var down_button: Button
var up_button: Button
var manual_button: Button
var adjust_down: Button
var adjust_up: Button
var meter: ProgressBar
var aim_dial: Control
var current_angle := 45.0
var previous_force := -1.0
var manual := false
var selection := ""
var icons: Dictionary = {}

func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	upper = Control.new()
	upper.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(upper)
	turn_label = chip(upper, Rect2(12, 12, 244, 48), "", 20)
	center_readout = Control.new()
	center_readout.mouse_filter = Control.MOUSE_FILTER_IGNORE
	upper.add_child(center_readout)
	wind_label = chip(center_readout, Rect2(0, 12, 124, 48), "", 17)
	timer_label = chip(center_readout, Rect2(131, 9, 54, 54), "", 26, 27)
	pass_button = push_button(center_readout, Rect2(193, 12, 132, 48), "Passar")
	map_card = Panel.new()
	map_card.size = Vector2(146, 70)
	map_card.mouse_filter = Control.MOUSE_FILTER_IGNORE
	map_card.add_theme_stylebox_override("panel", surface(PANEL, 13))
	upper.add_child(map_card)
	count_label = text_label(map_card, Rect2(0, 4, 146, 23), "", 17)
	minimap = ArenaMinimap.new()
	minimap.size = map_card.size
	minimap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	map_card.add_child(minimap)
	footer = Control.new()
	footer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(footer)
	footer_background = Panel.new()
	footer_background.position.y = 42
	footer_background.mouse_filter = Control.MOUSE_FILTER_IGNORE
	footer_background.add_theme_stylebox_override("panel", surface(Color(0.045, 0.10, 0.09, 0.58), 0, Color.TRANSPARENT))
	footer.add_child(footer_background)
	down_button = push_button(footer, Rect2(117, 70, 57, 61), "−")
	down_button.tooltip_text = "Diminuir ângulo"
	up_button = push_button(footer, Rect2(250, 70, 57, 61), "+")
	up_button.tooltip_text = "Aumentar ângulo"
	angle_label = chip(footer, Rect2(180, 64, 64, 72), "", 22, 28)
	angle_label.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM
	aim_dial = Control.new()
	aim_dial.position = Vector2(180, 68)
	aim_dial.mouse_filter = Control.MOUSE_FILTER_IGNORE
	aim_dial.draw.connect(draw_angle)
	footer.add_child(aim_dial)
	power_label = text_label(footer, Rect2(322, 49, 183, 24), "", 20, HORIZONTAL_ALIGNMENT_LEFT)
	last_label = text_label(footer, Rect2(503, 49, 240, 24), "", 17, HORIZONTAL_ALIGNMENT_RIGHT)
	meter = ProgressBar.new()
	meter.position = Vector2(322, 82)
	meter.size = Vector2(421, 22)
	meter.show_percentage = false
	meter.mouse_filter = Control.MOUSE_FILTER_IGNORE
	meter.add_theme_stylebox_override("background", surface(Color("#344942"), 7))
	meter.add_theme_stylebox_override("fill", surface(GOLD, 7))
	footer.add_child(meter)
	meter.draw.connect(draw_scale)
	power_button = push_button(footer, Rect2(754, 68, 98, 62), "Poderes")
	power_button.icon = power_icon("tiros")
	power_button.vertical_icon_alignment = VERTICAL_ALIGNMENT_TOP
	power_button.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	power_button.add_theme_constant_override("icon_max_width", 22)
	fire_button = push_button(footer, Rect2(858, 44, 92, 92), "Disparar", true)
	fire_button.tooltip_text = "Segure para carregar e solte para disparar"
	manual_button = push_button(footer, Rect2(754, 8, 98, 47), "Manual")
	manual_button.icon = power_icon("manual")
	manual_button.add_theme_constant_override("icon_max_width", 18)
	manual_button.tooltip_text = "Ajustar a força manualmente"
	adjust_down = push_button(footer, Rect2(397, 7, 65, 48), "−5")
	adjust_down.tooltip_text = "Diminuir força"
	adjust_up = push_button(footer, Rect2(470, 7, 65, 48), "+5")
	adjust_up.tooltip_text = "Aumentar força"
	selected_button = push_button(footer, Rect2(583, 5, 160, 47), "")
	selected_button.add_theme_font_size_override("font_size", 15)
	selected_button.hide()
	set_manual(false)
	practice_tools = HBoxContainer.new()
	practice_tools.position = Vector2(14, 83)
	practice_tools.add_theme_constant_override("separation", 6)
	add_child(practice_tools)

func surface(color: Color, radius: int, border := EDGE) -> StyleBoxFlat:
	var style := StyleBoxFlat.new()
	style.bg_color = color
	style.set_corner_radius_all(radius)
	style.set_border_width_all(1)
	style.border_color = border
	return style

func push_button(parent: Control, rect: Rect2, title: String, round_button := false) -> Button:
	var button := Button.new()
	button.text = title
	button.position = rect.position
	button.custom_minimum_size = rect.size
	button.size = rect.size
	button.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	button.add_theme_font_size_override("font_size", 18 if not round_button else 17)
	var radius := 46 if round_button else 12
	var base := GOLD if round_button else BUTTON
	button.add_theme_stylebox_override("normal", surface(base, radius))
	button.add_theme_stylebox_override("hover", surface(base.lightened(0.12), radius, GOLD))
	button.add_theme_stylebox_override("pressed", surface(base.darkened(0.12), radius, GOLD))
	button.add_theme_stylebox_override("disabled", surface(base.darkened(0.36), radius))
	var focus := surface(Color.TRANSPARENT, radius, Color("#fff5d9"))
	focus.set_border_width_all(2)
	button.add_theme_stylebox_override("focus", focus)
	if round_button:
		for state in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
			button.add_theme_color_override(state, Color("#211b11"))
	parent.add_child(button)
	return button

func text_label(parent: Control, rect: Rect2, title: String, font_size: int, alignment := HORIZONTAL_ALIGNMENT_CENTER) -> Label:
	var label := Label.new()
	label.position = rect.position
	label.size = rect.size
	label.text = title
	label.horizontal_alignment = alignment
	label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	label.clip_text = true
	label.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	label.add_theme_font_size_override("font_size", font_size)
	label.add_theme_color_override("font_color", TEXT)
	parent.add_child(label)
	return label

func chip(parent: Control, rect: Rect2, title: String, font_size: int, radius := 12) -> Label:
	var background := Panel.new()
	background.position = rect.position
	background.size = rect.size
	background.mouse_filter = Control.MOUSE_FILTER_IGNORE
	background.add_theme_stylebox_override("panel", surface(PANEL, radius))
	parent.add_child(background)
	return text_label(parent, rect.grow(-3), title, font_size)

func add_menu_button() -> Button:
	menu_button = push_button(upper, Rect2(898, 12, 51, 49), "×")
	return menu_button

func place(view: Vector2) -> void:
	var right := view.x - 960
	center_readout.position.x = view.x * 0.5 - 158
	map_card.position = Vector2(view.x - 220, 8)
	if menu_button:
		menu_button.position.x = view.x - 62
	footer.position.y = view.y - 148
	footer_background.size = Vector2(view.x, 106)
	meter.size.x = 421 + right
	meter.queue_redraw()
	last_label.position.x = 503 + right
	selected_button.position.x = 583 + right
	manual_button.position.x = 754 + right
	power_button.position.x = 754 + right
	fire_button.position.x = 858 + right

func set_controls(show_controls: bool, charging: bool) -> void:
	footer.visible = show_controls
	pass_button.visible = show_controls
	pass_button.disabled = charging or not show_controls
	for button in [power_button, down_button, up_button, manual_button, adjust_down, adjust_up, selected_button]:
		button.disabled = charging

func set_manual(enabled: bool) -> void:
	manual = enabled
	manual_button.text = "Manual ×" if enabled else "Manual"
	adjust_down.visible = enabled
	adjust_up.visible = enabled
	fire_button.tooltip_text = "Toque para disparar com a força escolhida" if enabled else "Segure para carregar e solte para disparar"

func power_icon(id: String) -> Texture2D:
	var name := "dano" if id.begins_with("dano") else str(ICON_NAMES.get(id, id))
	if not icons.has(name):
		icons[name] = load("res://assets/icones/%s.svg" % name)
	return icons[name]

func set_selection(id: String, label: String) -> void:
	if selection == id:
		return
	selection = id
	selected_button.visible = not id.is_empty()
	selected_button.text = label + " ×" if selected_button.visible else ""
	selected_button.icon = power_icon(id) if selected_button.visible else null
	selected_button.add_theme_constant_override("icon_max_width", 20)
	selected_button.tooltip_text = "Cancelar " + label if selected_button.visible else ""

func set_aim(angle: float, force: float, last_angle: float, last_force: float) -> void:
	if current_angle != angle:
		current_angle = angle
		aim_dial.queue_redraw()
	angle_label.text = "%d°" % angle
	power_label.text = "Força %d%%" % force
	meter.value = force
	if previous_force != last_force:
		previous_force = last_force
		meter.queue_redraw()
	last_label.text = "Último · %d°  %d%%" % [last_angle, last_force] if last_force >= 0 else ""

func draw_angle() -> void:
	var center := Vector2(32, 35)
	aim_dial.draw_arc(center, 20, PI, TAU, 24, EDGE, 1.5, true)
	var direction := Vector2.from_angle(-deg_to_rad(current_angle))
	aim_dial.draw_line(center, center + direction * 19, GOLD, 3, true)
	aim_dial.draw_circle(center, 3, GOLD, true, -1, true)

func draw_scale() -> void:
	var width := meter.size.x
	var font := ThemeDB.fallback_font
	for tick in range(6):
		var x := width * tick / 5.0
		meter.draw_line(Vector2(x, 1), Vector2(x, 20), Color(1, 1, 1, 0.35), 1)
		var value := str(tick * 20)
		var label_width := font.get_string_size(value, HORIZONTAL_ALIGNMENT_LEFT, -1, 13).x
		meter.draw_string(font, Vector2(clampf(x - label_width * 0.5, 0, width - label_width), 39), value, HORIZONTAL_ALIGNMENT_LEFT, -1, 13, TEXT)
	if previous_force >= 0:
		var last_x := clampf(width * previous_force / 100.0, 2, width - 2)
		meter.draw_line(Vector2(last_x, -4), Vector2(last_x, 25), Color("#ff7774"), 3, true)
