extends Node2D

const TerrainModel = preload("res://scripts/terrain_model.gd")
const TerrainView = preload("res://scripts/terrain_view.gd")
const DuelAI = preload("res://scripts/duel_ai.gd")
const STAGE_SIZE := Vector2(960, 540)
const SCALE := 1.5
const FIGHTER_ART := [preload("res://assets/personagens/brisa.png"), preload("res://assets/personagens/casca.png")]
const FIGHTER_NAMES := ["Brisa", "Casca"]

var maps: Array
var weapons: Array
var model: TerrainModel
var terrain_view: TerrainView
var world: Node2D
var actors: Node2D
var backdrop: Sprite2D
var fighters: Array[Vector2] = []
var hp: Array[int] = []
var falls: Array[bool] = []
var angle := 45.0
var power := 60.0
var wind := 2
var turn := 0
var camera_y := 60.0
var projectile := Vector2.ZERO
var shot_origin := Vector2.ZERO
var velocity := Vector2.ZERO
var trace := PackedVector2Array()
var shot_live := false
var shot_frames := 0
var flight_budget := 0.0
var outcome := false
var status: Label
var aim_label: Label
var picker: OptionButton
var effect: OptionButton
var weapon: OptionButton
var charge_button: Button
var charging := false
var charge_time := 0.0
var shot_effect := 0
var shot_weapon: Dictionary
var marker := Vector2(INF, INF)
var marker_time := 0.0
var dragging_camera := false
var computer_enabled := false
var computer_delay := 0.0
var computer_search: DuelAI
var force_meter: ProgressBar
var remaining := 20.0
var last_power := -1.0
var previous_wind := 0
var has_previous_wind := false
var aim_points := PackedVector2Array()

func _ready() -> void:
	maps = JSON.parse_string(FileAccess.get_file_as_string("res://assets/dados/mapas.json"))
	weapons = JSON.parse_string(FileAccess.get_file_as_string("res://assets/dados/armas.json"))
	var stage := Control.new()
	stage.size = STAGE_SIZE
	stage.clip_contents = true
	stage.mouse_filter = Control.MOUSE_FILTER_STOP
	stage.gui_input.connect(drag_camera)
	add_child(stage)
	world = Node2D.new()
	world.scale = Vector2.ONE * SCALE
	stage.add_child(world)
	backdrop = Sprite2D.new()
	backdrop.centered = false
	world.add_child(backdrop)
	terrain_view = TerrainView.new()
	world.add_child(terrain_view)
	actors = Node2D.new()
	actors.draw.connect(draw_actors)
	world.add_child(actors)
	build_ui()
	select_map(0)

func build_ui() -> void:
	var bar := PanelContainer.new()
	bar.position = Vector2(0, STAGE_SIZE.y)
	bar.size.x = STAGE_SIZE.x
	add_child(bar)
	var rows := VBoxContainer.new()
	bar.add_child(rows)
	var selectors := HBoxContainer.new()
	rows.add_child(selectors)
	picker = OptionButton.new()
	for entry: Dictionary in maps:
		picker.add_item(entry.name)
	picker.item_selected.connect(select_map)
	selectors.add_child(picker)
	picker.custom_minimum_size.x = 156
	weapon = OptionButton.new()
	for entry: Dictionary in weapons:
		weapon.add_item(entry.name)
	selectors.add_child(weapon)
	effect = OptionButton.new()
	effect.add_item("Tiro normal")
	effect.add_item("Escavação")
	effect.add_item("POW")
	selectors.add_child(effect)
	add_button(selectors, "Reiniciar", func(): select_map(picker.selected))
	add_button(selectors, "Passar", pass_turn)
	var mode := OptionButton.new()
	mode.add_item("Duelo local")
	mode.add_item("Contra a IA")
	mode.item_selected.connect(func(index: int):
		computer_enabled = index == 1
		select_map(picker.selected))
	selectors.add_child(mode)
	var inputs := HBoxContainer.new()
	rows.add_child(inputs)
	add_button(inputs, "Esq.", func(): move_fighter(-4))
	add_button(inputs, "Dir.", func(): move_fighter(4))
	add_button(inputs, "Ângulo −", func(): change_angle(-2))
	add_button(inputs, "Ângulo +", func(): change_angle(2))
	add_button(inputs, "Força −", func(): change_power(-5))
	add_button(inputs, "Força +", func(): change_power(5))
	charge_button = Button.new()
	charge_button.text = "Disparar"
	charge_button.custom_minimum_size = Vector2(112, 38)
	charge_button.button_down.connect(begin_charge)
	charge_button.button_up.connect(release_charge)
	inputs.add_child(charge_button)
	add_button(inputs, "Disparo manual", fire)
	force_meter = ProgressBar.new()
	force_meter.show_percentage = false
	force_meter.custom_minimum_size.y = 8
	rows.add_child(force_meter)
	aim_label = Label.new()
	rows.add_child(aim_label)
	status = Label.new()
	rows.add_child(status)

func add_button(row: HBoxContainer, title: String, action: Callable) -> void:
	var button := Button.new()
	button.text = title
	button.custom_minimum_size.y = 31
	button.pressed.connect(action)
	row.add_child(button)

func select_map(index: int) -> void:
	picker.select(index)
	model = TerrainModel.new(maps[index])
	terrain_view.configure(model)
	var picture := load("res://assets/" + str(model.map.background)) as Texture2D
	backdrop.texture = picture
	var cover := maxf(model.WIDTH / picture.get_width(), model.VIEW_BOTTOM / picture.get_height())
	backdrop.scale = Vector2.ONE * cover
	backdrop.position = (Vector2(model.WIDTH, model.VIEW_BOTTOM) - picture.get_size() * cover) * 0.5
	fighters.clear()
	for x: float in model.map.spawns:
		fighters.append(Vector2(x, model.support(x, 0)))
	hp.assign([100, 100])
	falls.assign([false, false])
	wind = 2
	has_previous_wind = false
	remaining = 20.0
	last_power = -1.0
	turn = 0
	shot_live = false
	computer_search = null
	computer_delay = 0.0
	charging = false
	outcome = false
	trace.clear()
	marker_time = 0.0
	camera_y = 60.0
	shift_camera(0)
	status.text = "←/→ mover · ↑/↓ mirar · Espaço carregar · roda do mouse para explorar o mapa"
	update_readout()

func pass_turn() -> void:
	if not outcome and not computer_turn() and not shot_live and not charging and not falls.has(true):
		end_shot("%s passou a vez." % FIGHTER_NAMES[turn])

func shift_camera(delta: float) -> void:
	camera_y = clampf(camera_y + delta, 0, TerrainModel.VIEW_BOTTOM - TerrainModel.HEIGHT)
	world.position.y = -camera_y * SCALE

func drag_camera(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		dragging_camera = event.pressed
	elif event is InputEventMouseMotion and dragging_camera and (event.button_mask & MOUSE_BUTTON_MASK_LEFT) != 0:
		shift_camera(-event.relative.y / SCALE)
	elif event is InputEventScreenDrag:
		shift_camera(-event.relative.y / SCALE)

func toggle_collision() -> void:
	terrain_view.show_collision = not terrain_view.show_collision
	terrain_view.queue_redraw()

func move_fighter(delta: float) -> void:
	if computer_turn() or shot_live or charging or outcome or falls[turn]:
		return
	var current := fighters[turn]
	var x := clampf(current.x + delta, 8, model.WIDTH - 8)
	var support := model.support(x, current.y - 12.0)
	fighters[turn].x = x
	falls[turn] = is_inf(support) or support > current.y + 4.0
	if not falls[turn]:
		fighters[turn].y = support
	actors.queue_redraw()

func change_angle(delta: float) -> void:
	if computer_turn():
		return
	angle = clampf(angle + delta, 5, 85)
	update_readout()

func change_power(delta: float) -> void:
	if not computer_turn() and not charging:
		power = clampf(power + delta, 10, 100)
	update_readout()

func _input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed:
		if event.button_index == MOUSE_BUTTON_WHEEL_UP:
			shift_camera(-22)
		if event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			shift_camera(22)
	if not event is InputEventKey:
		return
	if event.keycode == KEY_SPACE and not event.echo:
		get_viewport().set_input_as_handled()
		if event.pressed:
			begin_charge()
		else:
			release_charge()
	elif event.pressed:
		match event.keycode:
			KEY_LEFT: move_fighter(-4)
			KEY_RIGHT: move_fighter(4)
			KEY_UP: change_angle(1)
			KEY_DOWN: change_angle(-1)
			KEY_ESCAPE: charging = false
			KEY_F3: toggle_collision()
			_: return
		get_viewport().set_input_as_handled()

func begin_charge() -> void:
	if computer_turn() or shot_live or charging or outcome or remaining <= 0 or falls.has(true):
		return
	charge_time = 0.0
	power = 0.0
	charging = true
	update_readout()

func release_charge() -> void:
	if charging:
		charging = false
		fire(true)

func fire(finished_charge: bool = false) -> void:
	if computer_turn() or shot_live or outcome or charging or (remaining <= 0 and not finished_charge) or falls.has(true):
		return
	power = maxf(10, power)
	start_shot(angle, power, weapons[weapon.selected], effect.selected)

func start_shot(shot_angle: float, shot_power: float, selected_weapon: Dictionary, selected_effect: int) -> void:
	shot_effect = selected_effect
	last_power = shot_power
	shot_weapon = selected_weapon
	var direction := 1.0 if turn == 0 else -1.0
	velocity = DuelAI.launch(shot_angle, shot_power, direction, shot_weapon, shot_effect)
	projectile = fighters[turn] + Vector2(0, -16)
	shot_origin = projectile
	trace = PackedVector2Array([projectile])
	shot_frames = 0
	flight_budget = 0.0
	shot_live = true
	status.text = "%s disparou (%d° · %d%%)." % [FIGHTER_NAMES[turn], shot_angle, shot_power]

func _process(delta: float) -> void:
	if model == null:
		return
	if charging:
		charge_time += delta
		power = minf(100, charge_time * 100.0 / 3.8)
		update_readout()
		if power >= 100:
			release_charge()
	if not shot_live and not outcome and not computer_turn() and not falls.has(true):
		var old_seconds := ceili(remaining)
		remaining = maxf(0.0, remaining - delta)
		if remaining <= 0.0 and not charging:
			pass_turn()
		elif ceili(remaining) != old_seconds:
			update_readout()
	if shot_live:
		flight_budget += delta * 42.0
		while flight_budget >= 1.0 and shot_live:
			tick_projectile()
			flight_budget -= 1.0
	var redraw := shot_live or marker_time > 0 or falls.has(true)
	if marker_time > 0:
		marker_time = maxf(0.0, marker_time - delta)
	for i in range(fighters.size()):
		if falls[i]:
			var p := fighters[i]
			var y := minf(p.y + delta * 125.0, model.VIEW_BOTTOM)
			var target := model.support(p.x, p.y - 0.1)
			if target <= y:
				y = target
				falls[i] = false
			elif y >= model.HEIGHT + 30.0:
				falls[i] = false
				hp[i] = 0
				finish_match()
			fighters[i].y = y
	if redraw:
		actors.queue_redraw()
	if computer_turn() and not shot_live and not outcome and not falls.has(true):
		tick_computer(delta)

func computer_turn() -> bool:
	return computer_enabled and turn == 1

func tick_computer(delta: float) -> void:
	computer_delay = maxf(0.0, computer_delay - delta)
	if computer_search == null:
		computer_search = DuelAI.new(model, fighters[1] - Vector2(0, 16),
			fighters[0] - Vector2(0, 12), wind, -1.0, weapons[0])
	if not computer_search.search_slice() or computer_delay > 0:
		return
	var choice := computer_search.best
	computer_search = null
	start_shot(choice.angle, choice.power, weapons[0], 0)

func tick_projectile() -> void:
	var last := projectile
	shot_frames += 1
	projectile = DuelAI.position_at(shot_origin, velocity, DuelAI.acceleration(wind), shot_frames)
	trace.append(projectile)
	if trace.size() > 16:
		trace.remove_at(0)
	var rival := 1 - turn
	var enemy := fighters[rival] - Vector2(0, 12)
	var hit := DuelAI.contact(model, last, projectile, enemy)
	if not hit.is_empty():
		impact(hit.position, hit.material)
	elif DuelAI.outside(model, projectile, shot_frames):
		end_shot("O tiro saiu da arena.")

func impact(point: Vector2, material: String) -> void:
	marker = point
	marker_time = 0.5
	var rival := 1 - turn
	var damage := DuelAI.damage_at(point, fighters[rival] - Vector2(0, 12), shot_weapon)
	if damage > 0:
		hp[rival] = maxi(0, hp[rival] - damage)
	if material == "solo" or material == "direto":
		var radius := (55.0 if shot_effect == 1 else 28.0) * float(shot_weapon.craterScale)
		var depth := 1.0
		if shot_effect == 2:
			radius *= float(shot_weapon.pow.craterScale)
			depth = float(shot_weapon.pow.craterDepth)
		model.excavate(point, roundi(radius), depth)
		terrain_view.rebuild()
	end_shot("Impacto · %d de dano." % damage)

func end_shot(message: String) -> void:
	shot_live = false
	var old_island := model.moving_island()
	model.shot += 1
	var next_island := model.moving_island()
	for i in range(fighters.size()):
		var p := fighters[i]
		if old_island.size.x > 0 and is_equal_approx(p.y, old_island.position.y) and p.x >= old_island.position.x and p.x < old_island.end.x:
			fighters[i].x += next_island.position.x - old_island.position.x
		var support := model.support(fighters[i].x, p.y - 0.1)
		falls[i] = support > p.y + 0.1
	terrain_view.queue_redraw()
	turn = 1 - turn
	previous_wind = wind
	has_previous_wind = true
	wind = posmod(model.shot * 3 + 6, 9) - 4
	remaining = 20.0
	computer_delay = 0.55
	status.text = message + (" Casca está mirando." if computer_turn() else "")
	finish_match()
	update_readout()

func finish_match() -> void:
	if hp[0] == 0 or hp[1] == 0:
		outcome = true
		status.text = "%s venceu. Use Reiniciar para jogar de novo." % FIGHTER_NAMES[1 if hp[0] == 0 else 0]
		update_readout()

func update_readout() -> void:
	var last := " · Último %d%%" % last_power if last_power >= 0 else ""
	var old_wind := " (%+d anterior)" % previous_wind if has_previous_wind else ""
	var clock := " · %ds" % ceili(remaining) if not computer_turn() else " · IA"
	aim_label.text = "%s%s · %d° · Força %d%%%s · Vento %+d%s · Vida %d / %d" % [
		FIGHTER_NAMES[turn], clock, angle, power, last, wind, old_wind, hp[0], hp[1]]
	force_meter.value = power
	aim_points.clear()
	if charging and power >= 8:
		var muzzle := fighters[turn] - Vector2(0, 16)
		var aim_velocity := DuelAI.launch(angle, power, 1.0 if turn == 0 else -1.0, weapons[weapon.selected], effect.selected)
		for i in range(2, 43, 2):
			var point := DuelAI.position_at(muzzle, aim_velocity, DuelAI.acceleration(wind), i)
			var previous := aim_points[aim_points.size() - 1] if not aim_points.is_empty() else muzzle
			if DuelAI.outside(model, point, i) or not model.sweep(previous, point).is_empty():
				break
			aim_points.append(point)
	actors.queue_redraw()

func draw_actors() -> void:
	for i in range(fighters.size()):
		if hp[i] <= 0:
			continue
		var p := fighters[i]
		var art: Texture2D = FIGHTER_ART[i]
		var size := Vector2(39.0 * art.get_width() / art.get_height(), 39)
		actors.draw_texture_rect(art, Rect2(p - Vector2(size.x * 0.5, size.y), size), false)
		actors.draw_rect(Rect2(p + Vector2(-13, -46), Vector2(26, 3)), Color("#223228"))
		actors.draw_rect(Rect2(p + Vector2(-13, -46), Vector2(26.0 * hp[i] / 100.0, 3)), Color("#bcf29d"))
	if not computer_turn() and not shot_live and not outcome and not falls[turn]:
		var start := fighters[turn] - Vector2(0, 16)
		var sign_x := 1.0 if turn == 0 else -1.0
		var radians := deg_to_rad(angle)
		var aim := Vector2(cos(radians) * sign_x, -sin(radians))
		for i in range(5):
			actors.draw_line(start + aim * (7 + i * 5), start + aim * (10 + i * 5), Color("#ffe49b"), 1.4, true)
	if shot_live:
		if trace.size() > 1:
			actors.draw_polyline(trace, Color("#ffd692"), 1.4, true)
		actors.draw_circle(projectile, 3.2, Color("#ffd280"))
	elif charging:
		for point in aim_points:
			actors.draw_circle(point, 1.5, Color("#9fe8ff"))
	if marker_time > 0:
		actors.draw_arc(marker, 5.0 + (0.5 - marker_time) * 24.0, 0, TAU, 24, Color(1, .75, .38, marker_time * 2), 1.7, true)
