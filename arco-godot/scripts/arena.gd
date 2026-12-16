extends Node2D

const TerrainModel = preload("res://scripts/terrain_model.gd")
const TerrainView = preload("res://scripts/terrain_view.gd")
const DuelAI = preload("res://scripts/duel_ai.gd")
const Combat = preload("res://scripts/combat_options.gd")
const CombatAudio = preload("res://scripts/combat_audio.gd")
const STAGE_SIZE := Vector2(960, 516)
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
var audio: CombatAudio
var projectile_art: Dictionary = {}
var weapon_art: Dictionary = {}
var used_specials: Array[Dictionary] = [{}, {}]
var pow_charge: Array[int] = [0, 0]
var shields: Array[int] = [0, 0]
var turns_taken: Array[int] = [0, 0]
var steps_used: Array[float] = [0.0, 0.0]
var kit_heals: Array[int] = [0, 0]
var shot_special := ""
var shot_breeze := 0.0
var shot_power_value := 0.0
var shot_angle_value := 0.0
var shot_queue: Array = []
var volley_damage := 0
var volley_absorbed := 0
var next_launch := 0.0
var pose_time := 0.0
var badge := ""
var badge_time := 0.0
var badge_point := Vector2.ZERO
var badge_color := Color.WHITE
var impact_color := Color.WHITE
var impact_weapon := ""
var impact_pow := false
var online := false
var online_seat := -1
var online_ready := false
var online_pending := false
var online_state: Dictionary = {}
var online_match := ""
var online_shot := -1
var online_paths: Array = []
var online_path_index := 0
var online_path_time := 0.0
var online_final: Dictionary = {}
var online_started_at := 0
var online_callback: JavaScriptObject
var lobby_controls: Array[Control] = []
var online_kits: Array[Texture2D] = []
var online_move := 0

func _ready() -> void:
	maps = JSON.parse_string(FileAccess.get_file_as_string("res://assets/dados/mapas.json"))
	weapons = JSON.parse_string(FileAccess.get_file_as_string("res://assets/dados/armas.json"))
	for entry: Dictionary in weapons:
		projectile_art[entry.id] = load("res://assets/combate/proj-" + str(entry.id) + ".png")
		weapon_art[entry.id] = load("res://assets/combate/weapon-" + str(entry.id) + ".png")
	audio = CombatAudio.new()
	add_child(audio)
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
	if OS.has_feature("web"):
		online_callback = JavaScriptBridge.create_callback(receive_online)
		var browser := JavaScriptBridge.get_interface("window")
		browser.arcoGodotReceive = online_callback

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
	effect.custom_minimum_size.x = 137
	effect.item_selected.connect(func(_index: int): update_readout())
	selectors.add_child(effect)
	add_button(selectors, "Reiniciar", func():
		if not online:
			select_map(picker.selected))
	add_button(selectors, "Passar", pass_turn)
	var mode := OptionButton.new()
	mode.add_item("Duelo local")
	mode.add_item("Contra a IA")
	mode.item_selected.connect(func(index: int):
		computer_enabled = index == 1
		select_map(picker.selected))
	selectors.add_child(mode)
	lobby_controls.assign([picker, weapon, mode])
	if OS.has_feature("web"):
		add_button(selectors, "Online", func(): bridge_send({"type": "open"}))
	var sound := CheckButton.new()
	sound.text = "Som"
	sound.button_pressed = audio.enabled
	sound.toggled.connect(audio.set_enabled)
	selectors.add_child(sound)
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
	charge_button.custom_minimum_size = Vector2(135, 62)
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
	status.add_theme_font_size_override("font_size", 13)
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
	used_specials = [{}, {}]
	pow_charge = [0, 0]
	shields = [0, 0]
	turns_taken = [0, 0]
	steps_used = [0.0, 0.0]
	kit_heals = [0, 0]
	shot_queue.clear()
	next_launch = 0.0
	badge_time = 0.0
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
	refresh_specials()
	update_readout()

func selected_special() -> String:
	return Combat.OPTIONS[maxi(0, effect.selected)][0]

func refresh_specials() -> void:
	effect.clear()
	for option: Array in Combat.OPTIONS:
		var id: String = option[0]
		var minimum := int(option[2])
		var already_used := used_specials[turn].has("habilidade" if Combat.is_skill(id) else id)
		var locked := turns_taken[turn] + 1 < minimum
		var label: String = option[1]
		if id == "pow":
			label += " %d/60" % pow_charge[turn]
		elif already_used:
			label += " · usado"
		elif locked:
			label += " · T%d" % minimum
		effect.add_item(label)
		effect.set_item_disabled(effect.item_count - 1, id != "" and
			(already_used or locked or (id == "pow" and pow_charge[turn] < 60)))
	effect.select(0)

func pass_turn() -> void:
	if online:
		if can_play_online() and not charging and not shot_live:
			send_online({"type": "pass"})
		return
	if not outcome and not computer_turn() and not shot_live and next_launch <= 0 and not charging and not falls.has(true):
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
	if online:
		if not can_play_online() or charging:
			return
		var fighter: Dictionary = online_state.arena.fighters[online_seat]
		var limit := 36 if selected_special() == "impulso" else (15 if fighter.kit == "casca" else (21 if fighter.kit == "salto" else 18))
		var next_move := clampi(online_move + roundi(delta), -limit, limit)
		var x := clampf(float(fighter.x) + next_move, 8, model.WIDTH - 8)
		var floor_y := model.support(x, 0)
		if is_finite(floor_y):
			online_move = next_move
			fighters[online_seat] = Vector2(x, floor_y)
			actors.queue_redraw()
		return
	if computer_turn() or shot_live or next_launch > 0 or charging or outcome or falls[turn]:
		return
	var available := 36 if selected_special() == "impulso" else 18
	if steps_used[turn] + absf(delta) > available:
		return
	var current := fighters[turn]
	var x := clampf(current.x + delta, 8, model.WIDTH - 8)
	var support := model.support(x, current.y - 12.0)
	fighters[turn].x = x
	steps_used[turn] += absf(x - current.x)
	falls[turn] = is_inf(support) or support > current.y + 4.0
	if not falls[turn]:
		fighters[turn].y = support
	actors.queue_redraw()

func change_angle(delta: float) -> void:
	if computer_turn() or (online and not can_play_online()):
		return
	angle = clampf(angle + delta, 5, 85)
	update_readout()

func change_power(delta: float) -> void:
	if not computer_turn() and not charging and (not online or can_play_online()):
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
			KEY_ESCAPE:
				if online and charging:
					bridge_send({"type": "cancelCharge"})
				charging = false
			KEY_F3: toggle_collision()
			_: return
		get_viewport().set_input_as_handled()

func begin_charge() -> void:
	if online and not can_play_online():
		return
	if computer_turn() or shot_live or next_launch > 0 or charging or outcome or remaining <= 0 or falls.has(true):
		return
	audio.start_music()
	charge_time = 0.0
	power = 0.0
	charging = true
	if online:
		bridge_send({"type": "beginCharge"})
	update_readout()

func release_charge() -> void:
	if charging:
		charging = false
		fire(true)

func fire(finished_charge: bool = false) -> void:
	if online:
		if can_play_online() and not shot_live:
			var fighter: Dictionary = online_state.arena.fighters[online_seat]
			var limit := 36 if selected_special() == "impulso" else (15 if fighter.kit == "casca" else (21 if fighter.kit == "salto" else 18))
			send_online({"type": "fire", "angle": clampi(roundi(angle), 8, 85), "power": maxi(10, roundi(power)), "move": clampi(online_move, -limit, limit), "special": selected_special()})
		return
	if computer_turn() or shot_live or next_launch > 0 or outcome or charging or (remaining <= 0 and not finished_charge) or falls.has(true):
		return
	power = maxf(10, power)
	var special := selected_special()
	if effect.is_item_disabled(effect.selected):
		special = ""
	if steps_used[turn] > 18 and special != "impulso":
		status.text = "Selecione Impulso para usar o movimento extra."
		return
	start_shot(angle, power, weapons[weapon.selected], 2 if special == "pow" else (1 if special == "escavacao" else 0), special)

func start_shot(shot_angle: float, shot_power: float, selected_weapon: Dictionary, selected_effect: int, special := "") -> void:
	audio.start_music()
	shot_effect = selected_effect
	shot_special = special
	shot_breeze = Combat.wind_for(special, wind)
	shot_angle_value = shot_angle
	shot_power_value = shot_power
	last_power = shot_power
	shot_weapon = selected_weapon
	volley_damage = 0
	volley_absorbed = 0
	shot_queue = Combat.offsets(special)
	if special != "":
		audio.play_cue("pow" if special == "pow" else "poder", special)
		show_badge(fighters[turn], Combat.label_for(special), Combat.COLORS.get(special, Color("#ffd77a")))
		if special == "pow":
			pow_charge[turn] = 0
		else:
			used_specials[turn]["habilidade" if Combat.is_skill(special) else special] = true
		if special == "casulo":
			shields[turn] = 15
		if special == "reparo":
			var gain := mini(15, 100 - hp[turn])
			hp[turn] += gain
			show_badge(fighters[turn], "+%d HP" % gain, Combat.COLORS.reparo)
	launch_next()

func launch_next() -> void:
	var offset := float(shot_queue.pop_front())
	var direction := 1.0 if turn == 0 else -1.0
	velocity = DuelAI.launch(clampf(shot_angle_value + offset, 5, 85), shot_power_value, direction, shot_weapon, shot_effect)
	projectile = fighters[turn] + Vector2(0, -16)
	shot_origin = projectile
	trace = PackedVector2Array([projectile])
	shot_frames = 0
	flight_budget = 0.0
	shot_live = true
	pose_time = 0.23
	audio.play_cue("tiro", shot_weapon.id)
	status.text = "%s disparou · %s." % [FIGHTER_NAMES[turn], Combat.label_for(shot_special)]

func _process(delta: float) -> void:
	if model == null:
		return
	if online:
		tick_online(delta)
		return
	var was_animating := shot_live or marker_time > 0 or falls.has(true) or badge_time > 0 or pose_time > 0
	pose_time = maxf(0, pose_time - delta)
	badge_time = maxf(0, badge_time - delta)
	if next_launch > 0:
		next_launch -= delta
		if next_launch <= 0:
			launch_next()
	if charging:
		charge_time += delta
		power = minf(100, charge_time * 100.0 / 3.8)
		update_readout()
		if power >= 100:
			release_charge()
	if not shot_live and next_launch <= 0 and not outcome and not computer_turn() and not falls.has(true):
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
	var redraw := was_animating or shot_live or marker_time > 0 or falls.has(true)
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
				audio.play_cue("queda")
			elif y >= model.HEIGHT + 30.0:
				falls[i] = false
				hp[i] = 0
				audio.play_cue("queda")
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
	projectile = DuelAI.position_at(shot_origin, velocity, DuelAI.acceleration(shot_breeze), shot_frames)
	trace.append(projectile)
	if trace.size() > 16:
		trace.remove_at(0)
	var rival := 1 - turn
	var enemy := fighters[rival] - Vector2(0, 12)
	var hit := model.sweep(last, projectile) if shot_special == "salto" else DuelAI.contact(model, last, projectile, enemy)
	if not hit.is_empty():
		impact(hit.position, hit.material)
	elif DuelAI.outside(model, projectile, shot_frames):
		finish_projectile("O tiro saiu da arena.")

func impact(point: Vector2, material: String) -> void:
	marker = point
	marker_time = 0.5
	impact_weapon = shot_weapon.id
	impact_color = Combat.COLORS.get(impact_weapon, Color("#ffd280"))
	impact_pow = shot_effect == 2
	audio.play_cue("impacto", impact_weapon)
	if shot_special == "salto":
		var surface := model.support(point.x, 0)
		if not is_inf(surface):
			fighters[turn] = Vector2(point.x, surface)
			show_badge(fighters[turn], "Salto de Vento", Combat.COLORS.salto)
		finish_projectile("Salto de Vento.")
		return
	var rival := 1 - turn
	var enemy := fighters[rival] - Vector2(0, 12)
	var damage := DuelAI.damage_at(point, enemy, shot_weapon)
	var distance := point.distance_to(enemy)
	if shot_effect == 1:
		damage = roundi(damage * 0.7)
	if shot_special == "pulso":
		damage = maxi(0, roundi((36.0 - distance * 0.53) * float(shot_weapon.damageScale) * 0.82)) if distance < 45 else 0
	if shot_special in ["duplo", "triplo", "leque"]:
		damage = roundi(damage * (0.65 if shot_special == "duplo" else 0.45))
	elif shot_special.begins_with("dano"):
		damage = roundi(damage * (1.0 + shot_special.substr(4).to_float() / 100.0))
	elif shot_effect == 2:
		var area := 35.0 * float(shot_weapon.pow.splashScale)
		damage = roundi((36.0 - distance * 0.68 / float(shot_weapon.pow.splashScale)) *
			float(shot_weapon.damageScale) * float(shot_weapon.pow.damageScale)) if distance < area else 0
		if damage > 0 and distance < 14:
			damage += int(shot_weapon.pow.get("directBonus", 0))
	if damage > 0 and shields[rival] > 0:
		var absorbed := mini(shields[rival], roundi(damage * 0.5))
		shields[rival] = 0
		damage -= absorbed
		volley_absorbed += absorbed
		show_badge(fighters[rival], "Casulo · %d absorvido" % absorbed, Combat.COLORS.casulo)
		audio.play_cue("poder", "casulo")
	damage = mini(damage, hp[rival])
	if damage > 0:
		hp[rival] -= damage
		volley_damage += damage
		pow_charge[rival] = mini(60, pow_charge[rival] + damage)
		if shot_effect != 2:
			pow_charge[turn] = mini(60, pow_charge[turn] + damage)
		if volley_absorbed == 0:
			show_badge(fighters[rival], "−%d" % damage, Color("#ffae9b"))
		var healing := int(shot_weapon.pow.get("healOnHit", 0)) if shot_effect == 2 else 0
		if shot_weapon.id == "kitmedico" and shot_effect != 2 and kit_heals[turn] < 2:
			kit_heals[turn] += 1
			healing = 5
		if healing > 0:
			hp[turn] = mini(100, hp[turn] + healing)
			audio.play_cue("poder", "reparo")
	if material == "solo" or material == "direto":
		var radius := (55.0 if shot_effect == 1 else 28.0) * float(shot_weapon.craterScale)
		var depth := 1.0
		if shot_effect == 2:
			radius *= float(shot_weapon.pow.craterScale)
			depth = float(shot_weapon.pow.craterDepth)
		var before := model.profile.duplicate()
		model.excavate(point, roundi(radius), depth)
		if before != model.profile:
			terrain_view.rebuild()
			audio.play_cue("terra", model.map.id)
	finish_projectile("Impacto · %d de dano." % volley_damage +
		(" · Casulo absorveu %d." % volley_absorbed if volley_absorbed > 0 else ""))

func finish_projectile(message: String) -> void:
	if not shot_queue.is_empty() and hp[1 - turn] > 0:
		shot_live = false
		next_launch = 0.20 if shot_special == "leque" else 0.36
		return
	shot_queue.clear()
	next_launch = 0.0
	end_shot(message)

func show_badge(at: Vector2, message: String, color: Color) -> void:
	badge_point = at
	badge = message
	badge_time = 0.9
	badge_color = color
	actors.queue_redraw()

func end_shot(message: String) -> void:
	shot_live = false
	turns_taken[turn] += 1
	steps_used[turn] = 0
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
	refresh_specials()
	audio.play_cue("turno", FIGHTER_NAMES[turn])
	status.text = message + (" Casca está mirando." if computer_turn() else "")
	finish_match()
	update_readout()

func finish_match() -> void:
	if hp[0] == 0 or hp[1] == 0:
		if not outcome:
			audio.play_cue("fim", "sino")
		outcome = true
		status.text = "%s venceu. Use Reiniciar para jogar de novo." % FIGHTER_NAMES[1 if hp[0] == 0 else 0]
		update_readout()

func update_readout() -> void:
	var last := " · Último %d%%" % last_power if last_power >= 0 else ""
	var old_wind := " (%+d anterior)" % previous_wind if has_previous_wind else ""
	var clock := " · %ds" % ceili(remaining) if not computer_turn() else " · IA"
	aim_label.text = "%s%s · %d° · %d%%%s · Vento %+d%s · Vida %d/%d · POW %d/60" % [
		FIGHTER_NAMES[turn], clock, angle, power, last, wind, old_wind, hp[0], hp[1], pow_charge[turn]]
	if online and online_state.has("players") and online_state.players.size() == 2:
		var player: Dictionary = online_state.players[turn]
		aim_label.text = "%s%s · %d° · %d%%%s · Vento %+d%s · Vida %d/%d · POW %d/60" % [
			player.name, clock, angle, power, last, wind, old_wind, hp[0], hp[1], pow_charge[online_seat]]
	force_meter.value = power
	aim_points.clear()
	if charging and power >= 8:
		var muzzle := fighters[turn] - Vector2(0, 16)
		var special := selected_special()
		var aim_velocity := DuelAI.launch(angle, power, 1.0 if turn == 0 else -1.0, weapons[weapon.selected], 2 if special == "pow" else 0)
		for i in range(2, 43, 2):
			var point := DuelAI.position_at(muzzle, aim_velocity, DuelAI.acceleration(Combat.wind_for(special, wind)), i)
			var previous := aim_points[aim_points.size() - 1] if not aim_points.is_empty() else muzzle
			if DuelAI.outside(model, point, i) or not model.sweep(previous, point).is_empty():
				break
			aim_points.append(point)
	actors.queue_redraw()

func bridge_send(value: Dictionary) -> void:
	if OS.has_feature("web"):
		var browser := JavaScriptBridge.get_interface("window")
		if browser.arcoGodotSend != null:
			browser.arcoGodotSend(JSON.stringify(value))

func can_play_online() -> bool:
	return online_ready and not online_pending and not outcome and turn == online_seat and online_paths.is_empty()

func send_online(command: Dictionary) -> void:
	online_pending = true
	bridge_send(command)
	update_readout()

func receive_online(args: Array) -> void:
	if args.is_empty():
		return
	var message: Variant = JSON.parse_string(str(args[0]))
	if not message is Dictionary:
		return
	match str(message.get("type", "")):
		"leave":
			online = false
			online_paths.clear()
			online_final.clear()
			online_match = ""
			online_state.clear()
			for control in lobby_controls:
				control.disabled = false
			select_map(picker.selected)
		"error":
			online_pending = false
			charging = false
			status.text = str(message.get("text", "A conexão falhou."))
			update_readout()
		"state":
			apply_online(message)

func apply_online(message: Dictionary) -> void:
	var state: Dictionary = message.state
	var snapshot: Dictionary = state.arena
	var match_id := str(state.matchId)
	var number := int(snapshot.shot)
	var new_match := not online or online_match != match_id
	online_pending = bool(message.pending)
	online_ready = bool(message.ready)
	online_seat = int(state.seat)
	if new_match:
		for i in range(maps.size()):
			if maps[i].id == snapshot.map:
				select_map(i)
				break
		online = true
		online_match = match_id
		computer_enabled = false
		online_paths.clear()
		for control in lobby_controls:
			control.disabled = true
		for i in range(2):
			if snapshot.fighters[i].kit == "brisa":
				online_kits.resize(2)
				online_kits[i] = FIGHTER_ART[0]
			elif snapshot.fighters[i].kit == "casca":
				online_kits.resize(2)
				online_kits[i] = FIGHTER_ART[1]
			else:
				online_kits.resize(2)
				online_kits[i] = load("res://assets/personagens/" + str(snapshot.fighters[i].kit) + ".png")
		online_shot = number
		online_state = state
		apply_online_snapshot(snapshot)
	elif number > online_shot:
		charging = false
		var last: Variant = snapshot.get("last")
		if number == online_shot + 1 and last is Dictionary and last.get("points") is Array and not last.points.is_empty() and online_paths.is_empty():
			online_paths = last.get("projectiles", [last]).duplicate()
			online_final = snapshot
			online_path_time = 0
			online_path_index = 0
			var seat := int(last.seat)
			if last.get("x") != null:
				fighters[seat].x = float(last.x)
			turn = seat
			for entry: Dictionary in weapons:
				if entry.id == snapshot.fighters[seat].weapon:
					shot_weapon = entry
					break
			shot_effect = 2 if last.get("special", "") == "pow" else 0
			projectile = online_point(online_paths[0].points[0])
			trace = PackedVector2Array([projectile])
			shot_live = true
			audio.start_music()
			audio.play_cue("tiro", shot_weapon.id)
		else:
			online_paths.clear()
			shot_live = false
			apply_online_snapshot(snapshot)
		online_shot = number
	online_state = state
	if online_paths.is_empty():
		turn = int(snapshot.turn)
	remaining = float(message.get("remaining", 0))
	online_started_at = Time.get_ticks_msec()
	status.text = "Disparo online" if not online_paths.is_empty() else str(message.get("text", ""))
	update_readout()

func apply_online_snapshot(snapshot: Dictionary) -> void:
	online_move = 0
	model.profile = PackedFloat32Array(snapshot.terrain)
	model.shot = int(snapshot.shot)
	turn = int(snapshot.turn)
	wind = int(snapshot.wind)
	outcome = snapshot.get("outcome") != null
	if outcome:
		bridge_send.call_deferred({"type": "result", "match": online_match})
	for i in range(2):
		var fighter: Dictionary = snapshot.fighters[i]
		var x := float(fighter.x)
		var y := model.faces_at(x).x
		if fighter.get("platform", "") == "island":
			y = model.moving_island().position.y
		fighters[i] = Vector2(x, float(fighter.y) if fighter.get("y") != null else (y if is_finite(y) else model.HEIGHT))
		hp[i] = int(fighter.hp)
		shields[i] = int(fighter.get("shield", 0))
		pow_charge[i] = int(fighter.get("pow", 0))
	var last: Variant = snapshot.get("last")
	if last is Dictionary:
		if last.get("power") != null:
			last_power = float(last.power)
		if last.get("turnWind") != null:
			has_previous_wind = true
			previous_wind = int(last.turnWind)
	terrain_view.rebuild()
	refresh_online_specials()

func refresh_online_specials() -> void:
	effect.clear()
	var fighter: Dictionary = online_state.arena.fighters[online_seat]
	var skills := {"brisa": "calmaria", "duna": "escavacao", "casca": "casulo", "salto": "impulso", "lumo": "pulso", "nevoa": "contravento"}
	var available_items: Array = fighter.get("supportItems", ["duplo", "reparo", "saltoVento"])
	var used: Dictionary = fighter.get("items", {})
	for option: Array in Combat.OPTIONS:
		var id: String = option[0]
		var label: String = option[1]
		var server_id := "saltoVento" if id == "salto" else ("tiroForte" if id == "dano20" else id)
		var enabled := id.is_empty()
		if id == "pow":
			enabled = int(fighter.pow) >= 60
			label += " %d/60" % int(fighter.pow)
		elif id in skills.values():
			enabled = id == skills.get(fighter.get("power", fighter.kit)) and not fighter.get("used", false)
		elif server_id in available_items:
			enabled = not used.get(server_id, false) and int(fighter.get("turns", 0)) + 1 >= int(option[2])
		effect.add_item(label)
		effect.set_item_disabled(effect.item_count - 1, not enabled)
	effect.select(0)

func online_point(pair: Array) -> Vector2:
	return Vector2(float(pair[0]), float(pair[1]))

func tick_online(delta: float) -> void:
	if charging:
		charge_time += delta
		power = minf(100, charge_time * 100.0 / 3.8)
		if not online_ready:
			charging = false
		elif power >= 100:
			release_charge()
		update_readout()
	elif can_play_online() and remaining > 0:
		var seconds := ceili(remaining)
		remaining = maxf(0, remaining - delta)
		if seconds != ceili(remaining):
			update_readout()
	if not online_paths.is_empty():
		var current: Dictionary = online_paths[0]
		var points: Array = current.points
		online_path_time += delta * maxf(42.0, points.size() / 1.45)
		var reached := mini(points.size() - 1, floori(online_path_time))
		while online_path_index < reached:
			online_path_index += 1
			projectile = online_point(points[online_path_index])
			trace.append(projectile)
			if trace.size() > 16:
				trace.remove_at(0)
		if reached == points.size() - 1 and online_path_time >= points.size() + 5:
			if current.get("impact") is Array:
				marker = online_point(current.impact)
				marker_time = 0.5
				impact_weapon = str(shot_weapon.id)
				impact_color = Combat.COLORS.get(impact_weapon, Color("#ffd280"))
				impact_pow = shot_effect == 2
				audio.play_cue("impacto", impact_weapon)
				var damage := int(current.get("damage", 0))
				if damage > 0:
					show_badge(fighters[1 - turn], "−%d" % damage, Color("#ffae9b"))
			if current.get("after") is Dictionary:
				for patch: Array in current.after.get("terrainPatch", []):
					model.profile[int(patch[0])] = float(patch[1])
				for i in range(2):
					hp[i] = int(current.after.fighters[i].hp)
				terrain_view.rebuild()
			online_paths.pop_front()
			online_path_index = 0
			online_path_time = 0
			trace.clear()
			if online_paths.is_empty():
				shot_live = false
				apply_online_snapshot(online_final)
				status.text = "Impacto confirmado." if not outcome else "Partida encerrada."
				update_readout()
			else:
				audio.play_cue("tiro", shot_weapon.id)
	marker_time = maxf(0, marker_time - delta)
	badge_time = maxf(0, badge_time - delta)
	actors.queue_redraw()

func draw_actors() -> void:
	for i in range(fighters.size()):
		if hp[i] <= 0:
			continue
		var p := fighters[i]
		var art: Texture2D = online_kits[i] if online and online_kits.size() == 2 else FIGHTER_ART[i]
		var size := Vector2(39.0 * art.get_width() / art.get_height(), 39)
		var recoil := Vector2((-1 if i == 0 else 1) * pose_time * 18, 0) if i == turn else Vector2.ZERO
		actors.draw_texture_rect(art, Rect2(p + recoil - Vector2(size.x * 0.5, size.y), size), false)
		if i == turn:
			var equipped := str(shot_weapon.get("id", "tijolo")) if shot_live else str(weapons[weapon.selected].id)
			if online and not shot_live and online_state.has("arena"):
				equipped = online_state.arena.fighters[i].weapon
			if computer_turn():
				equipped = "tijolo"
			var sprite: Texture2D = weapon_art.get(equipped)
			if sprite:
				var direction := 1.0 if i == 0 else -1.0
				var radians := deg_to_rad(shot_angle_value if shot_live else angle)
				var grip := p + Vector2(direction * 6, -15) + recoil
				actors.draw_set_transform(grip, -radians * direction, Vector2(direction, 1))
				actors.draw_texture_rect(sprite, Rect2(-4, -6, 17, 12), false)
				actors.draw_set_transform(Vector2.ZERO)
		if shields[i] > 0:
			actors.draw_arc(p - Vector2(0, 21), 19, 0, TAU, 24, Color(0.4, 1.0, 0.75, 0.73), 1.5, true)
		actors.draw_rect(Rect2(p + Vector2(-13, -46), Vector2(26, 3)), Color("#223228"))
		actors.draw_rect(Rect2(p + Vector2(-13, -46), Vector2(26.0 * hp[i] / 100.0, 3)), Color("#bcf29d"))
	if not computer_turn() and not shot_live and next_launch <= 0 and not outcome and not falls[turn] and (not online or can_play_online()):
		var start := fighters[turn] - Vector2(0, 16)
		var sign_x := 1.0 if turn == 0 else -1.0
		var radians := deg_to_rad(angle)
		var aim := Vector2(cos(radians) * sign_x, -sin(radians))
		for i in range(5):
			actors.draw_line(start + aim * (7 + i * 5), start + aim * (10 + i * 5), Color("#ffe49b"), 1.4, true)
	if shot_live:
		var tint: Color = Combat.COLORS.get(shot_weapon.id, Color("#ffd280"))
		if trace.size() > 1:
			actors.draw_polyline(trace, tint, 2.8 if shot_effect == 2 else 1.4, true)
		var sprite: Texture2D = projectile_art.get(shot_weapon.id)
		if sprite:
			var radius := 9.0 if shot_effect == 2 else 5.4
			actors.draw_texture_rect(sprite, Rect2(projectile - Vector2.ONE * radius, Vector2.ONE * radius * 2), false)
		else:
			actors.draw_circle(projectile, 3.2, tint)
	elif charging:
		for point in aim_points:
			actors.draw_circle(point, 1.5, Color("#9fe8ff"))
	if marker_time > 0:
		var progress := 1.0 - marker_time * 2
		var width := 24.0 if impact_pow else 14.0
		var tint := Color(impact_color, 1.0 - progress)
		actors.draw_arc(marker, 4.0 + progress * width, 0, TAU, 20, tint, 2.6 if impact_pow else 1.7, true)
		actors.draw_circle(marker, 6.0 * (1.0 - progress), tint)
		for i in range(10 if impact_pow else 6):
			var theta := i * 2.399 + float(posmod(impact_weapon.hash(), 13))
			var offset := Vector2.from_angle(theta) * progress * width * (0.65 + i % 3 * 0.3)
			actors.draw_circle(marker + offset + Vector2(0, progress * progress * 7), 1.8 * (1.0 - progress), tint)
	if badge_time > 0:
		var font := ThemeDB.fallback_font
		var length := font.get_string_size(badge, HORIZONTAL_ALIGNMENT_LEFT, -1, 11).x
		var pos := Vector2(clampf(badge_point.x - length * 0.5, 4, model.WIDTH - length - 4), badge_point.y - 48 - (0.9 - badge_time) * 15)
		actors.draw_string_outline(font, pos, badge, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, 3, Color("#202326"))
		actors.draw_string(font, pos, badge, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, badge_color)
