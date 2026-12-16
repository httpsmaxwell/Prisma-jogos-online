extends Node2D

const TerrainModel = preload("res://scripts/terrain_model.gd")
const TerrainView = preload("res://scripts/terrain_view.gd")
const DuelAI = preload("res://scripts/duel_ai.gd")
const Combat = preload("res://scripts/combat_options.gd")
const CombatAudio = preload("res://scripts/combat_audio.gd")
const ArenaJoystick = preload("res://scripts/arena_joystick.gd")
const ArenaHud = preload("res://scripts/arena_hud.gd")
const ArenaMinimap = preload("res://scripts/arena_minimap.gd")
const WeaponPow = preload("res://scripts/weapon_pow.gd")
const MaterialEffects = preload("res://scripts/material_effects.gd")
const STAGE_SIZE := Vector2(960, 658)
const SCALE := 1.5
const CAMERA_HOME := 60.0
const CAMERA_VIEW_HEIGHT := STAGE_SIZE.y / SCALE
const FALL_ACCELERATION := 570.0
const LOCAL_TURN_LIMIT := 30
const VOID_FALL_DAMAGE := 15
const LOCAL_RULES := ["padrao", "demolicao", "ventoForte", "delay"]
const FIGHTER_ART := [preload("res://assets/personagens/brisa.png"), preload("res://assets/personagens/casca.png")]
const KITS := ["brisa", "duna", "casca", "salto", "lumo", "nevoa"]
const KIT_NAMES := ["Brisa", "Duna", "Casca", "Salto", "Lumo", "Névoa"]
const SKILLS := ["calmaria", "escavacao", "casulo", "impulso", "pulso", "contravento"]

var maps: Array
var weapons: Array
var model: TerrainModel
var terrain_view: TerrainView
var stage: Control
var world: Node2D
var actors: Node2D
var backdrop: Sprite2D
var fighters: Array[Vector2] = []
var hp: Array[int] = []
var falls: Array[bool] = []
var fall_speed := Vector2.ZERO
var online_falls: Dictionary = {}
var angle := 45.0
var power := 60.0
var wind := 2
var turn := 0
var camera_y := CAMERA_HOME
var camera_view_height := CAMERA_VIEW_HEIGHT
var scene_size := STAGE_SIZE
var camera_active := false
var camera_returning := false
var camera_takeoff := 0.0
var camera_impact_y := 0.0
var camera_hold := 0.0
var projectile := Vector2.ZERO
var shot_origin := Vector2.ZERO
var velocity := Vector2.ZERO
var trace := PackedVector2Array()
var shot_live := false
var shot_frames := 0
var flight_budget := 0.0
var outcome := false
var status: Label
var hud: ArenaHud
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
var remaining := 20.0
var last_power := -1.0
var last_angle := 45.0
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
var online_charge_ready := false
var online_notice := ""
var online_pending := false
var online_state: Dictionary = {}
var online_match := ""
var online_shot := -1
var online_paths: Array = []
var online_path_index := 0
var online_path_time := 0.0
var online_final: Dictionary = {}
var online_callback: JavaScriptObject
var lobby_controls: Array[Control] = []
var online_kits: Array[Texture2D] = []
var online_move := 0
var joystick: ArenaJoystick
var joystick_time := 0.0
var power_toggle: Button
var power_strip: PanelContainer
var power_scroll: ScrollContainer
var power_slots: HBoxContainer
var pass_button: Button
var mode_picker: OptionButton
var practice := false
var quick := false
var quick_map := -1
var selected_kits := [0, 2]
var quick_skills := ["", ""]
var quick_rival_weapon := 0
var practice_shot: Dictionary = {}
var kit_art: Array[Texture2D] = []
var shot_lift := 0.0
var fan: Array[Dictionary] = []
var fan_impacts: Array[Dictionary] = []
var fan_message := ""
var resolving_fan := false
var online_fan := false
var environment_time := 0.0
var fan_flashes: Array[Dictionary] = []
var pow_windup := 0.0
var pow_impact_time := 0.0
var pow_impact_point := Vector2.ZERO
var pow_impact_id := ""
var pow_impact_major := false
var material_bursts: Array[Dictionary] = []
var compact_effects := false
var local_rule := "padrao"
var difficulty := "normal"
var local_loadout := false
var local_weapons := [0, 0]
var local_skills := ["", ""]
var local_first := 0
var local_delay := [0, 0]
var local_voids: Array[bool] = [false, false]
var local_result: Dictionary = {}
var web_arena_active := true
var web_overlay := false
var web_config_controls: Array[Control] = []
var sound_control: CheckButton

func _ready() -> void:
	web_arena_active = not OS.has_feature("web")
	maps = JSON.parse_string(FileAccess.get_file_as_string("res://assets/dados/mapas.json"))
	weapons = JSON.parse_string(FileAccess.get_file_as_string("res://assets/dados/armas.json"))
	for kit: String in KITS:
		kit_art.append(load("res://assets/personagens/" + kit + ".png"))
	for entry: Dictionary in weapons:
		projectile_art[entry.id] = load("res://assets/combate/proj-" + str(entry.id) + ".png")
		weapon_art[entry.id] = load("res://assets/combate/weapon-" + str(entry.id) + ".png")
	audio = CombatAudio.new()
	add_child(audio)
	stage = Control.new()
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
	get_viewport().size_changed.connect(layout_arena)
	layout_arena()
	if OS.has_feature("web"):
		online_callback = JavaScriptBridge.create_callback(receive_online)
		var browser := JavaScriptBridge.get_interface("window")
		browser.arcoGodotReceive = online_callback
		notify_local_web({"type": "ready"})

func build_ui() -> void:
	hud = ArenaHud.new()
	add_child(hud)
	hud.place(STAGE_SIZE)
	joystick = ArenaJoystick.new()
	joystick.position = Vector2(8, 48)
	hud.footer.add_child(joystick)
	var selectors := hud.practice_tools
	var quick_button := add_button(selectors, "Partida rápida", start_quick)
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
	effect.hide()
	add_child(effect)
	var restart := add_button(selectors, "Reiniciar", func():
		if not online:
			select_map(picker.selected))
	pass_button = hud.pass_button
	pass_button.pressed.connect(func():
		if practice:
			repeat_practice_shot()
		else:
			pass_turn())
	mode_picker = OptionButton.new()
	var mode := mode_picker
	mode.add_item("Duelo local")
	mode.add_item("Contra a IA")
	mode.add_item("Treino")
	mode.item_selected.connect(change_mode)
	selectors.add_child(mode)
	lobby_controls.assign([picker, weapon, mode])
	if OS.has_feature("web"):
		quick_button.hide()
		mode.hide()
		web_config_controls.assign([picker, weapon, restart])
		var menu := hud.add_menu_button()
		menu.tooltip_text = "Menu da partida"
		menu.pressed.connect(func():
			if online:
				bridge_send({"type": "open"})
			else:
				notify_local_web({"type": "exit"}))
	sound_control = CheckButton.new()
	sound_control.text = "Som"
	sound_control.button_pressed = audio.enabled
	sound_control.toggled.connect(func(enabled: bool):
		audio.set_enabled(enabled)
		notify_local_web({"type": "sound", "enabled": enabled}))
	selectors.add_child(sound_control)
	sound_control.visible = not OS.has_feature("web")
	hud.down_button.pressed.connect(func(): change_angle(-2))
	hud.up_button.pressed.connect(func(): change_angle(2))
	hud.adjust_down.pressed.connect(func(): change_power(-5))
	hud.adjust_up.pressed.connect(func(): change_power(5))
	hud.manual_button.pressed.connect(func():
		hud.set_manual(not hud.manual)
		if hud.manual:
			power = maxf(10, power)
		update_readout())
	power_toggle = hud.power_button
	power_toggle.pressed.connect(toggle_power_strip)
	hud.selected_button.pressed.connect(clear_special)
	charge_button = hud.fire_button
	charge_button.button_down.connect(func():
		if not hud.manual:
			begin_charge())
	charge_button.button_up.connect(release_charge)
	charge_button.pressed.connect(func():
		if hud.manual:
			fire())
	status = Label.new()
	status.hide()
	add_child(status)
	build_power_strip()
	sync_web_controls()

func add_button(row: HBoxContainer, title: String, action: Callable) -> Button:
	var button := Button.new()
	button.text = title
	button.custom_minimum_size.y = 31
	button.pressed.connect(action)
	row.add_child(button)
	return button

func build_power_strip() -> void:
	power_strip = PanelContainer.new()
	power_strip.position = Vector2(146, STAGE_SIZE.y - 195)
	power_strip.size = Vector2(668, 73)
	var surface := StyleBoxFlat.new()
	surface.bg_color = Color(0.08, 0.15, 0.12, 0.96)
	surface.set_corner_radius_all(13)
	surface.set_content_margin_all(6)
	power_strip.add_theme_stylebox_override("panel", surface)
	add_child(power_strip)
	var row := HBoxContainer.new()
	power_strip.add_child(row)
	add_button(row, "‹", func(): power_scroll.scroll_horizontal -= 290).custom_minimum_size.x = 66
	power_scroll = ScrollContainer.new()
	power_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	power_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	row.add_child(power_scroll)
	power_slots = HBoxContainer.new()
	power_scroll.add_child(power_slots)
	add_button(row, "›", func(): power_scroll.scroll_horizontal += 290).custom_minimum_size.x = 66
	power_strip.hide()

func toggle_power_strip() -> void:
	if power_strip.visible:
		power_strip.hide()
	elif can_choose_special():
		rebuild_power_strip()
		power_scroll.scroll_horizontal = 0
		power_strip.show()

func clear_special() -> void:
	if can_choose_special():
		effect.select(0)
		power_strip.hide()
		update_readout()

func can_choose_special() -> bool:
	return can_show_controls() and not charging

func rebuild_power_strip() -> void:
	for child in power_slots.get_children():
		power_slots.remove_child(child)
		child.queue_free()
	for i in range(effect.item_count):
		if i == 0:
			continue
		var id: String = Combat.OPTIONS[i][0]
		if effect.is_item_disabled(i) and id != "pow" and (online or (Combat.is_skill(id) and (local_loadout or quick))):
			continue
		var slot := add_button(power_slots, effect.get_item_text(i), func(): choose_power(i))
		slot.custom_minimum_size = Vector2(102, 54)
		slot.icon = hud.power_icon(id)
		slot.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
		slot.vertical_icon_alignment = VERTICAL_ALIGNMENT_TOP
		slot.add_theme_constant_override("icon_max_width", 24)
		slot.add_theme_font_size_override("font_size", 14)
		slot.add_theme_stylebox_override("normal", hud.surface(ArenaHud.BUTTON, 10))
		slot.add_theme_stylebox_override("hover", hud.surface(ArenaHud.BUTTON.lightened(0.12), 10, ArenaHud.GOLD))
		slot.disabled = effect.is_item_disabled(i)
		slot.toggle_mode = true
		slot.button_pressed = i == effect.selected

func choose_power(index: int) -> void:
	if not can_choose_special() or effect.is_item_disabled(index):
		return
	effect.select(0 if effect.selected == index else index)
	power_strip.hide()
	update_readout()

func change_mode(index: int) -> void:
	if online:
		return
	mode_picker.select(index)
	quick = false
	practice = index == 2
	computer_enabled = index == 1
	local_loadout = false
	local_rule = "padrao"
	local_first = 0
	difficulty = "normal"
	selected_kits = [0, 2]
	select_map(picker.selected)

func start_quick() -> void:
	if online:
		return
	quick = true
	practice = false
	computer_enabled = true
	local_loadout = false
	local_rule = "padrao"
	local_first = 0
	difficulty = "easy"
	mode_picker.select(1)
	var next_map := randi_range(0, maps.size() - 1)
	if next_map == quick_map:
		next_map = (next_map + 1) % maps.size()
	quick_map = next_map
	var left := randi_range(0, KITS.size() - 1)
	var right := (left + randi_range(1, KITS.size() - 1)) % KITS.size()
	selected_kits = [left, right]
	quick_skills = [SKILLS.pick_random(), SKILLS.pick_random()]
	weapon.select(randi_range(0, weapons.size() - 1))
	quick_rival_weapon = randi_range(0, weapons.size() - 1)
	select_map(next_map)
	status.text = "Partida rápida · Fácil · %s × %s · %s" % [fighter_name(0), fighter_name(1), selected_weapon_for(0).name]

func start_configured_match(config: Dictionary) -> void:
	var mode := str(config.get("mode", "local"))
	if mode == "quick":
		start_quick()
		return
	quick = false
	practice = mode == "practice"
	computer_enabled = mode == "computer"
	local_loadout = true
	local_first = 0
	difficulty = "easy" if config.get("difficulty") == "easy" else "normal"
	var requested_rule := str(config.get("rule", "padrao"))
	local_rule = requested_rule if not practice and requested_rule in LOCAL_RULES else "padrao"
	var choices: Array[int] = []
	var requested_map := -1
	for index in range(maps.size()):
		var id: String = maps[index].id
		if local_rule == "demolicao" and id not in ["ilhas", "ponte"]:
			continue
		choices.append(index)
		if id == config.get("map"):
			requested_map = index
	var players: Array = config.get("players", [])
	for seat in range(2):
		var choice: Dictionary = players[seat] if seat < players.size() else {}
		var kit := KITS.find(str(choice.get("kit", "")))
		selected_kits[seat] = kit if kit >= 0 else (randi_range(0, KITS.size() - 1) if computer_enabled else seat * 2)
		var skill := str(choice.get("skill", ""))
		local_skills[seat] = skill if skill in SKILLS else SKILLS[selected_kits[seat]]
		local_weapons[seat] = randi_range(0, weapons.size() - 1) if computer_enabled and seat == 1 else 0
		for index in range(weapons.size()):
			if weapons[index].id == choice.get("weapon"):
				local_weapons[seat] = index
				break
	weapon.select(local_weapons[0])
	mode_picker.select(2 if practice else (1 if computer_enabled else 0))
	select_map(requested_map if requested_map >= 0 else int(choices.pick_random()))

func restart_local_match() -> void:
	if not computer_enabled and not practice:
		local_first = 1 - local_first
	select_map(picker.selected)

func sync_web_controls() -> void:
	for control in web_config_controls:
		control.visible = practice and not online

func layout_arena() -> void:
	var view := get_viewport_rect().size.max(STAGE_SIZE)
	scene_size = Vector2(view.x, minf(view.y, STAGE_SIZE.y))
	stage.size = scene_size
	var scale_factor := maxf(SCALE, scene_size.x / TerrainModel.WIDTH)
	world.scale = Vector2.ONE * scale_factor
	world.position.x = maxf(0, scene_size.x - TerrainModel.WIDTH * scale_factor) * 0.5
	camera_view_height = scene_size.y / scale_factor
	hud.place(scene_size)
	power_strip.position = Vector2((scene_size.x - power_strip.size.x) * 0.5, scene_size.y - 195)
	update_backdrop_layout()
	set_camera_y(camera_y)

func update_backdrop_layout() -> void:
	if not backdrop.texture:
		return
	var height := maxf(TerrainModel.VIEW_BOTTOM, camera_view_height)
	var picture := backdrop.texture
	var cover := maxf(TerrainModel.WIDTH / picture.get_width(), height / picture.get_height())
	backdrop.scale = Vector2.ONE * cover
	backdrop.position = (Vector2(TerrainModel.WIDTH, height) - picture.get_size() * cover) * 0.5

func fighter_name(seat: int) -> String:
	return KIT_NAMES[selected_kits[seat]]

func selected_weapon_for(seat: int) -> Dictionary:
	if online and online_state.has("arena"):
		var id: String = online_state.arena.fighters[seat].weapon
		for item: Dictionary in weapons:
			if item.id == id:
				return item
	var index := quick_rival_weapon if quick and seat == 1 else (0 if computer_enabled and seat == 1 else weapon.selected)
	if local_loadout and not online and (not practice or seat == 1):
		index = int(local_weapons[seat])
	return weapons[index]

func select_map(index: int) -> void:
	picker.select(index)
	model = TerrainModel.new(maps[index])
	audio.select_map(model.map.id)
	material_bursts.clear()
	terrain_view.configure(model)
	var picture := load("res://assets/" + str(model.map.background)) as Texture2D
	backdrop.texture = picture
	update_backdrop_layout()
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
	fan.clear()
	fan_impacts.clear()
	fan_flashes.clear()
	pow_windup = 0.0
	pow_impact_time = 0.0
	resolving_fan = false
	next_launch = 0.0
	badge_time = 0.0
	falls.assign([false, false])
	fall_speed = Vector2.ZERO
	online_falls.clear()
	local_voids.assign([false, false])
	local_delay.assign([0, 0])
	local_result.clear()
	wind = local_wind(2)
	has_previous_wind = false
	remaining = 20.0
	practice_shot.clear()
	pass_button.text = "Repetir tiro" if practice else "Passar"
	power_strip.hide()
	last_power = -1.0
	last_angle = 45.0
	hud.set_manual(false)
	turn = local_first
	angle = 45.0
	power = 60.0
	shot_live = false
	computer_search = null
	computer_delay = 0.0
	charging = false
	outcome = false
	trace.clear()
	marker_time = 0.0
	reset_camera()
	sync_web_controls()
	status.text = "Treino livre · teste armas e poderes · repita o último tiro" if practice else "Arraste o joystick ou use as setas · segure para disparar"
	refresh_specials()
	update_readout()

func selected_special() -> String:
	return Combat.OPTIONS[maxi(0, effect.selected)][0]

func refresh_specials() -> void:
	effect.clear()
	for option: Array in Combat.OPTIONS:
		var id: String = option[0]
		var minimum := int(option[2])
		var already_used := not practice and used_specials[turn].has("habilidade" if Combat.is_skill(id) else id)
		var locked := not practice and turns_taken[turn] + 1 < minimum
		var chosen_skill: String = quick_skills[turn] if quick else local_skills[turn]
		var other_skill := not practice and (quick or local_loadout) and Combat.is_skill(id) and id != chosen_skill
		var label: String = option[1]
		if id == "pow":
			label += " livre" if practice else " %d/60" % pow_charge[turn]
		elif already_used:
			label += " · usado"
		elif locked:
			label += " · T%d" % minimum
		effect.add_item(label)
		effect.set_item_disabled(effect.item_count - 1, id != "" and
			(already_used or locked or (id == "pow" and not practice and pow_charge[turn] < 60) or
			other_skill))
	effect.select(0)
	power_strip.hide()

func repeat_practice_shot() -> void:
	if practice_shot.is_empty() or shot_live or charging or next_launch > 0 or falls.has(true):
		return
	angle = practice_shot.angle
	power = practice_shot.power
	start_shot(angle, power, practice_shot.weapon, practice_shot.effect, practice_shot.special)

func pass_turn() -> void:
	if online:
		if can_play_online() and not charging and not shot_live:
			send_online({"type": "pass"})
		return
	if not outcome and not computer_turn() and not shot_live and next_launch <= 0 and not charging and not falls.has(true):
		end_shot("%s passou a vez." % fighter_name(turn), true)

func shift_camera(delta: float) -> void:
	if shot_live or next_launch > 0 or falls.has(true) or not online_falls.is_empty():
		return
	camera_active = false
	camera_returning = false
	set_camera_y(camera_y + delta)

func set_camera_y(value: float) -> void:
	camera_y = clampf(value, 0, camera_bottom_limit())
	world.position.y = -camera_y * world.scale.y

func camera_bottom_limit() -> float:
	return maxf(0, TerrainModel.VIEW_BOTTOM - camera_view_height)

func reset_camera() -> void:
	camera_active = false
	camera_returning = false
	camera_takeoff = 0.0
	camera_hold = 0.0
	set_camera_y(CAMERA_HOME)

func begin_combat_camera() -> void:
	camera_active = true
	camera_returning = false
	camera_takeoff = 0.12
	camera_hold = 0.0

func focus_impact(point: Vector2) -> void:
	camera_impact_y = point.y
	camera_hold = 0.28

func tick_camera(delta: float) -> void:
	if charging:
		camera_active = false
		camera_returning = false
		return
	var target := CAMERA_HOME
	if camera_active:
		if camera_hold > 0:
			camera_hold = maxf(0.0, camera_hold - delta)
			target = camera_impact_y - camera_view_height * 0.61
		elif (camera_takeoff > 0 and shot_live) or pow_windup > 0 or next_launch > 0:
			target = fighters[turn].y - camera_view_height * 0.68
		elif shot_live:
			target = flight_focus_y() - camera_view_height * 0.51
		elif falls.has(true) or not online_falls.is_empty():
			target = maxf(fighter_visual_position(0).y, fighter_visual_position(1).y) - camera_view_height * 0.78
		else:
			camera_active = false
			camera_returning = true
	elif not camera_returning:
		return
	if pow_windup <= 0:
		camera_takeoff = maxf(0.0, camera_takeoff - delta)
	var top := INF
	var bottom := -INF
	for seat in range(fighters.size()):
		if hp[seat] <= 0 and not online_falls.has(seat):
			continue
		var feet := fighter_visual_position(seat).y
		top = minf(top, feet - 54.0)
		bottom = maxf(bottom, feet + 9.0)
	var low := clampf(bottom - camera_view_height, 0.0, camera_bottom_limit())
	var high := clampf(top, low, camera_bottom_limit())
	target = clampf(target, low, high)
	var eased := lerpf(camera_y, target, 1.0 - exp(-delta * (7.5 if camera_active else 6.0)))
	# The easing stays inside the frame that can contain both fighters.
	set_camera_y(clampf(eased, low, high))
	if camera_returning and absf(camera_y - target) < 0.35:
		set_camera_y(target)
		camera_returning = false

func flight_focus_y() -> float:
	if online_fan and not online_paths.is_empty():
		var points: Array = online_paths[0].points
		return online_point(points[mini(points.size() - 1, floori(online_path_time))]).y
	if not fan.is_empty():
		return fan[0].position.y
	return projectile.y

func drag_camera(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		dragging_camera = event.pressed
	elif event is InputEventMouseMotion and dragging_camera and (event.button_mask & MOUSE_BUTTON_MASK_LEFT) != 0:
		shift_camera(-event.relative.y / world.scale.y)
	elif event is InputEventScreenDrag:
		shift_camera(-event.relative.y / world.scale.y)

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
		var x := clampf(float(fighter.x) + int(next_move * model.tide_scale(float(fighter.x))), 8, model.WIDTH - 8)
		var floor_y := model.support(x, 0)
		if is_finite(floor_y):
			online_move = next_move
			fighters[online_seat] = Vector2(x, floor_y)
			actors.queue_redraw()
			update_hud_minimap()
		return
	if computer_turn() or shot_live or next_launch > 0 or charging or outcome or falls.has(true):
		return
	var available := 36 if selected_special() == "impulso" else 18
	if steps_used[turn] + absf(delta) > available:
		return
	var current := fighters[turn]
	var x := clampf(current.x + delta * model.tide_scale(current.x), 8, model.WIDTH - 8)
	var support := model.support(x, current.y - 12.0)
	fighters[turn].x = x
	steps_used[turn] += absf(delta) if model.tide_scale(current.x) < 1 else absf(x - current.x)
	falls[turn] = is_inf(support) or support > current.y + 4.0
	if not falls[turn]:
		fighters[turn].y = support
	else:
		update_readout()
	actors.queue_redraw()
	update_hud_minimap()

func change_angle(delta: float) -> void:
	if not can_choose_special():
		return
	angle = clampf(angle + delta, 5, 85)
	update_readout()

func change_power(delta: float) -> void:
	if can_choose_special():
		power = clampf(power + delta, 10, 100)
	update_readout()

func _input(event: InputEvent) -> void:
	if not web_arena_active or web_overlay:
		return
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
			if hud.manual:
				fire()
			else:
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
				if power_strip.visible:
					power_strip.hide()
				elif charging:
					if online:
						bridge_send({"type": "cancelCharge"})
					charging = false
					update_readout()
				elif not online and not outcome:
					notify_local_web({"type": "exit"})
			KEY_F3: toggle_collision()
			_: return
		get_viewport().set_input_as_handled()

func begin_charge() -> void:
	if online and not can_play_online():
		return
	if computer_turn() or shot_live or next_launch > 0 or charging or outcome or remaining <= 0 or falls.has(true):
		return
	power_strip.hide()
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
		if (can_play_online() or (finished_charge and online_charge_ready)) and not shot_live:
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
		show_badge(fighters[turn], status.text, Color("#ffcfad"))
		update_readout()
		return
	start_shot(angle, maxf(10.0, power), selected_weapon_for(turn), 2 if special == "pow" else (1 if special == "escavacao" else 0), special)

func start_shot(shot_angle: float, shot_power: float, selected_weapon: Dictionary, selected_effect: int, special := "") -> void:
	audio.start_music()
	begin_combat_camera()
	power_strip.hide()
	if practice:
		practice_shot = {"angle": shot_angle, "power": shot_power, "weapon": selected_weapon, "effect": selected_effect, "special": special}
	shot_effect = selected_effect
	shot_special = special
	shot_breeze = Combat.wind_for(special, wind)
	shot_angle_value = shot_angle
	shot_power_value = shot_power
	last_angle = shot_angle
	last_power = shot_power
	shot_weapon = selected_weapon
	volley_damage = 0
	volley_absorbed = 0
	shot_queue = Combat.offsets(special)
	if special != "":
		if special == "pow":
			pow_charge[turn] = 0
			show_pow_activation()
		else:
			audio.play_cue("poder", special)
			show_badge(fighters[turn], Combat.label_for(special), Combat.COLORS.get(special, Color("#ffd77a")))
			used_specials[turn]["habilidade" if Combat.is_skill(special) else special] = true
		if special == "casulo":
			shields[turn] = 15
		if special == "reparo":
			var gain := mini(15, 100 - hp[turn])
			hp[turn] += gain
			show_badge(fighters[turn], "+%d HP" % gain, Combat.COLORS.reparo)
	if shot_effect == 2:
		shot_live = true
		update_readout()
		return
	launch_next()
	update_readout()

func show_pow_activation() -> void:
	pow_windup = WeaponPow.WINDUP
	var id: String = shot_weapon.id
	audio.play_cue("pow_ativar", id)
	show_badge(fighters[turn], "POW · " + str(WeaponPow.NAMES[id]), WeaponPow.COLORS[id])

func launch_next() -> void:
	var offset := float(shot_queue.pop_front())
	var direction := 1.0 if turn == 0 else -1.0
	velocity = DuelAI.launch(clampf(shot_angle_value + offset, 5, 85), shot_power_value, direction, shot_weapon, shot_effect)
	projectile = fighters[turn] + Vector2(0, -16)
	shot_origin = projectile
	trace = PackedVector2Array([projectile])
	shot_frames = 0
	shot_lift = 0
	flight_budget = 0.0
	shot_live = true
	pose_time = 0.23
	audio.play_cue("pow_tiro" if shot_effect == 2 else "tiro", shot_weapon.id)
	status.text = "%s disparou · %s." % [fighter_name(turn), Combat.label_for(shot_special)]
	if shot_special == "leque":
		fan.clear()
		fan_impacts.clear()
		fan_message = ""
		fan.append({"velocity": velocity, "position": projectile, "trail": trace.duplicate(), "lift": 0.0})
		for spread: float in shot_queue:
			fan.append({"velocity": DuelAI.launch(clampf(shot_angle_value + spread, 8.0, 85.0), shot_power_value, direction, shot_weapon, shot_effect),
				"position": projectile, "trail": trace.duplicate(), "lift": 0.0})
		shot_queue.clear()

func _process(delta: float) -> void:
	if model == null or not web_arena_active or (web_overlay and not online):
		return
	compact_effects = get_viewport().get_visible_rect().size.y <= 530 or DisplayServer.window_get_size().y <= 530
	for i in range(material_bursts.size() - 1, -1, -1):
		material_bursts[i].time -= delta
		if material_bursts[i].time <= 0:
			material_bursts.remove_at(i)
		actors.queue_redraw()
	var animate_environment: bool = model.high_tide() or model.map.id == "lagoa"
	if animate_environment:
		environment_time += delta
		if environment_time >= 60:
			environment_time -= 60
		if not shot_live and not charging and int(environment_time * 12) != int((environment_time - delta) * 12):
			actors.queue_redraw()
	tick_joystick(delta)
	var had_pow_impact := pow_impact_time > 0
	pow_impact_time = maxf(0, pow_impact_time - delta)
	if had_pow_impact:
		actors.queue_redraw()
	for i in range(fan_flashes.size() - 1, -1, -1):
		fan_flashes[i].time -= delta
		if fan_flashes[i].time <= 0:
			fan_flashes.remove_at(i)
		actors.queue_redraw()
	if online:
		tick_online(delta)
		tick_camera(delta)
		return
	if pow_windup > 0:
		pow_windup = maxf(0, pow_windup - delta)
		badge_time = maxf(0, badge_time - delta)
		if pow_windup == 0:
			launch_next()
		actors.queue_redraw()
		tick_camera(delta)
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
	if not practice and not shot_live and next_launch <= 0 and not outcome and not computer_turn() and not falls.has(true):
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
	if falls.has(true):
		tick_local_falls(delta)
		update_hud_minimap()
	tick_camera(delta)
	if redraw:
		actors.queue_redraw()
	if computer_turn() and not shot_live and not outcome and not falls.has(true):
		tick_computer(delta)

func tick_local_falls(delta: float) -> void:
	for seat in range(fighters.size()):
		if not falls[seat]:
			continue
		var p := fighters[seat]
		var distance := (fall_speed[seat] + FALL_ACCELERATION * delta * 0.5) * delta
		fall_speed[seat] += FALL_ACCELERATION * delta
		var y := minf(p.y + distance, model.HEIGHT + 30.0)
		var support := model.support(p.x, p.y - 0.1)
		if support <= y:
			y = support
		elif y < model.HEIGHT + 30.0:
			fighters[seat].y = y
			continue
		else:
			local_voids[seat] = true
		fighters[seat].y = y
		falls[seat] = false
		fall_speed[seat] = 0
		audio.play_cue("queda")
	if not falls.has(true):
		for seat in range(2):
			if local_voids[seat]:
				settle_void_fall(seat)
		finish_match()
		update_readout()

func settle_void_fall(seat: int) -> void:
	if not practice:
		hp[seat] = maxi(0, hp[seat] - VOID_FALL_DAMAGE)
		if local_rule == "demolicao" or hp[seat] == 0:
			return
	var preferred_x: float = model.map.spawns[seat] if practice else fighters[seat].x
	var best := Vector2.INF
	var distance := INF
	for sample in range(2, TerrainModel.COLUMNS - 2):
		var x := float(sample) * TerrainModel.STEP
		if absf(x - fighters[1 - seat].x) < 24 or absf(x - preferred_x) >= distance:
			continue
		var floor_y := model.support(x, 0)
		if is_finite(floor_y):
			best = Vector2(x, floor_y)
			distance = absf(x - preferred_x)
	if practice and is_finite(model.support(preferred_x, 0)) and absf(preferred_x - fighters[1 - seat].x) >= 24:
		best = Vector2(preferred_x, model.support(preferred_x, 0))
	if best.is_finite():
		fighters[seat] = best
		if practice:
			hp[seat] = 100
			status.text = "Treino livre · personagem recolocado."
		else:
			show_badge(best, "Queda · −15", Color("#ffae9b"))
	elif practice:
		select_map(picker.selected)
	else:
		hp[seat] = 0

func tick_joystick(delta: float) -> void:
	var can_move := can_show_controls() and not charging
	joystick.set_active(can_move)
	if not joystick.held:
		joystick_time = 0
		return
	var axis := joystick.vector
	if absf(axis.y) > absf(axis.x) and absf(axis.y) >= 0.26:
		shift_camera(-axis.y * delta * 105)
	elif absf(axis.x) >= 0.22:
		joystick_time -= delta
		if joystick_time <= 0:
			move_fighter(2.0 * signf(axis.x))
			joystick_time = 0.065

func computer_turn() -> bool:
	return computer_enabled and turn == 1

func tick_computer(delta: float) -> void:
	computer_delay = maxf(0.0, computer_delay - delta)
	var special: String = ""
	if not used_specials[1].has("habilidade"):
		special = quick_skills[1] if quick else (local_skills[1] if local_loadout else "")
	if special == "impulso":
		special = ""
	if computer_search == null:
		computer_search = DuelAI.new(model, fighters[1] - Vector2(0, 16),
			fighters[0] - Vector2(0, 12), Combat.wind_for(special, wind), -1.0, selected_weapon_for(1))
	if not computer_search.search_slice() or computer_delay > 0:
		return
	var choice := computer_search.best
	computer_search = null
	var angle_error := 5.0 if difficulty == "easy" else 1.0
	var power_error := 9.0 if difficulty == "easy" else 2.0
	var calculated_angle := clampf(float(choice.angle) + randf_range(-angle_error, angle_error), 8, 85)
	var calculated_power := clampf(float(choice.power) + randf_range(-power_error, power_error), 10, 100)
	start_shot(calculated_angle, calculated_power, selected_weapon_for(1), 1 if special == "escavacao" else 0, special)

func tick_projectile() -> void:
	if not fan.is_empty():
		tick_fan()
		return
	var last := projectile
	shot_frames += 1
	projectile = DuelAI.position_at(shot_origin, velocity, DuelAI.acceleration(shot_breeze), shot_frames)
	shot_lift += model.lift_at(projectile.x)
	projectile.y -= shot_lift
	trace.append(projectile)
	if trace.size() > 16:
		trace.remove_at(0)
	var rival := 1 - turn
	var enemy := fighters[rival] - Vector2(0, 12)
	var hit := model.sweep(last, projectile) if shot_special == "salto" else DuelAI.contact(model, last, projectile, enemy)
	collect_chest(last, hit.get("position", projectile))
	if not hit.is_empty():
		impact(hit.position, hit.material)
	elif DuelAI.outside(model, projectile, shot_frames):
		finish_projectile("O tiro saiu da arena.")

func tick_fan() -> void:
	shot_frames += 1
	var enemy := fighters[1 - turn] - Vector2(0, 12)
	var completed: Array[int] = []
	for i in range(fan.size()):
		var flight := fan[i]
		var previous: Vector2 = flight.position
		var point := DuelAI.position_at(shot_origin, flight.velocity, DuelAI.acceleration(shot_breeze), shot_frames)
		flight.lift += model.lift_at(point.x)
		point.y -= float(flight.lift)
		flight.position = point
		flight.trail.append(point)
		if flight.trail.size() > 16:
			flight.trail.remove_at(0)
		var hit := DuelAI.contact(model, previous, point, enemy)
		collect_chest(previous, hit.get("position", point))
		if not hit.is_empty() or DuelAI.outside(model, point, shot_frames):
			completed.append(i)
			fan_impacts.append(hit)
			if not hit.is_empty():
				fan_flashes.append({"point": hit.position, "time": 0.38, "color": Combat.COLORS.get(shot_weapon.id, Color("#ffd280"))})
	for i in range(completed.size() - 1, -1, -1):
		fan.remove_at(completed[i])
	if fan.is_empty():
		var impacts := fan_impacts.duplicate()
		fan_impacts.clear()
		for event: Dictionary in impacts:
			if event.get("material") == "barril":
				event["barrel"] = model.barrel_at(event.position)
		for i in range(impacts.size()):
			var hit: Dictionary = impacts[i]
			if not hit.is_empty():
				resolving_fan = i < impacts.size() - 1
				impact(hit.position, hit.material, int(hit.get("barrel", -1)))
			elif i == impacts.size() - 1:
				finish_projectile(fan_message if not fan_message.is_empty() else "O leque saiu da arena.")

func collect_chest(from: Vector2, to: Vector2) -> void:
	if model.chest.is_empty() or hp[0] < 20 or hp[1] < 20:
		return
	var treasure := Vector2(model.chest.x, model.chest.y)
	if treasure.distance_squared_to(Geometry2D.get_closest_point_to_segment(treasure, from, to)) >= 22.0 ** 2:
		return
	var heals: bool = model.chest.reward == "hp"
	if heals:
		hp[turn] = mini(100, hp[turn] + 10)
	else:
		pow_charge[turn] = mini(60, pow_charge[turn] + 30)
	model.chest.clear()
	show_badge(treasure, "Baú · +10 HP" if heals else "Baú · +30 POW", Color("#ffe281"))
	audio.play_cue("poder", "sino")

func impact(point: Vector2, material: String, barrel_index: int = -1) -> void:
	focus_impact(point)
	marker = point
	marker_time = 0.5
	impact_weapon = shot_weapon.id
	impact_color = Combat.COLORS.get(impact_weapon, Color("#ffd280"))
	impact_pow = shot_effect == 2
	if shot_effect != 2:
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
	if computer_enabled and difficulty == "easy" and turn == 0:
		damage = roundi(maxf(0.0, 36.0 * (1.0 - distance / 65.0)) * float(shot_weapon.damageScale))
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
	if computer_turn() and difficulty == "easy":
		damage = roundi(damage * minf(1.0, 0.65 + turns_taken[turn] * 0.04))
	if material == "barril":
		var barrel := barrel_index if barrel_index >= 0 else model.barrel_at(point)
		if barrel >= 0 and model.barrels[barrel] > 0:
			model.barrels[barrel] -= 1
			if model.barrels[barrel] == 0:
				impact_pow = true
				impact_color = Color("#ff9749")
				audio.play_cue("pow", "trovao")
				if point.distance_to(fighters[turn]) < 42:
					hp[turn] = maxi(0, hp[turn] - 16)
				if distance < 42:
					damage += 16
				show_badge(point, "Barril explodiu", impact_color)
	if damage > 0 and shields[rival] > 0:
		var absorbed := mini(shields[rival], roundi(damage * 0.5))
		shields[rival] = 0
		damage -= absorbed
		volley_absorbed += absorbed
		show_badge(fighters[rival], "Casulo · %d absorvido" % absorbed, Combat.COLORS.casulo)
		audio.play_cue("poder", "casulo")
	damage = mini(damage, hp[rival])
	if shot_effect == 2:
		show_pow_impact(point, damage >= 24)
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
	if material in ["solo", "direto", "barril"]:
		var radius := (55.0 if shot_effect == 1 else 28.0) * float(shot_weapon.craterScale)
		var depth := 1.0
		if shot_effect == 2:
			radius *= float(shot_weapon.pow.craterScale)
			depth = float(shot_weapon.pow.craterDepth)
		var before := model.profile.duplicate()
		model.excavate(point, roundi(radius), depth)
		if before != model.profile:
			terrain_view.rebuild()
			show_material(before, model.profile, point)
	finish_projectile("Impacto · %d de dano." % volley_damage +
		(" · Casulo absorveu %d." % volley_absorbed if volley_absorbed > 0 else ""))

func show_pow_impact(point: Vector2, major: bool) -> void:
	pow_impact_time = WeaponPow.IMPACT_TIME
	pow_impact_point = point
	pow_impact_id = str(shot_weapon.id)
	pow_impact_major = major
	marker_time = 0
	audio.play_cue("pow_impacto", pow_impact_id)

func show_material(before: PackedFloat32Array, current: PackedFloat32Array, at: Vector2) -> void:
	var burst := MaterialEffects.removed(model, before, current, at)
	if burst.is_empty():
		return
	burst["time"] = MaterialEffects.DURATION
	burst["wind"] = wind
	while material_bursts.size() >= 3:
		material_bursts.pop_front()
	material_bursts.append(burst)
	audio.play_material(burst.material)
	actors.queue_redraw()

func finish_projectile(message: String) -> void:
	if resolving_fan:
		fan_message = message
		resolving_fan = false
		return
	if not shot_queue.is_empty() and hp[1 - turn] > 0:
		shot_live = false
		next_launch = 0.36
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

func local_wind(base: int) -> int:
	return base * 2 if not online and local_rule == "ventoForte" else base

func end_shot(message: String, passed := false) -> void:
	shot_live = false
	pow_windup = 0
	turns_taken[turn] += 1
	if local_rule == "delay":
		var extra := 0
		if not passed:
			extra = 60 if shot_special == "pow" else (40 if Combat.is_skill(shot_special) else (45 if not shot_special.is_empty() else 0))
		local_delay[turn] += 100 + (0 if passed else roundi(steps_used[turn])) + extra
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
	if practice:
		hp[1] = 100
	elif local_rule == "delay":
		turn = 0 if local_delay[0] <= local_delay[1] else 1
	else:
		turn = 1 - turn
	previous_wind = wind
	has_previous_wind = true
	wind = local_wind(posmod(model.shot * 3 + 6, 9) - 4)
	remaining = 20.0
	computer_delay = 0.55
	refresh_specials()
	audio.play_cue("turno", fighter_name(turn))
	status.text = message + (" %s está mirando." % fighter_name(turn) if computer_turn() else "")
	finish_match()
	model.update_chest(hp, outcome)
	update_readout()

func finish_match() -> void:
	if practice or online or outcome or falls.has(true):
		return
	var winner := -2
	var reason := ""
	if local_rule == "demolicao" and local_voids.has(true):
		winner = -1 if local_voids[0] and local_voids[1] else (1 if local_voids[0] else 0)
		reason = "Os dois caíram da arena." if winner == -1 else "Queda para fora da arena."
	elif hp.has(0) or model.shot >= LOCAL_TURN_LIMIT:
		winner = -1 if hp[0] == hp[1] else (0 if hp[0] > hp[1] else 1)
		if not hp.has(0):
			reason = "Limite de 30 turnos atingido."
	local_voids.assign([false, false])
	if winner == -2:
		return
	outcome = true
	model.chest.clear()
	audio.play_cue("fim", "sino")
	var title := "Empate" if winner == -1 else "%s venceu" % fighter_name(winner)
	if computer_enabled and winner >= 0:
		title = "Você venceu" if winner == 0 else "Você perdeu"
	status.text = title
	local_result = {"type": "result", "title": title, "reason": reason, "winner": winner,
		"score": "%s %d × %s %d" % [fighter_name(0), hp[0], fighter_name(1), hp[1]], "turns": model.shot}
	notify_local_web(local_result)
	update_readout()

func update_readout() -> void:
	var show_controls := can_show_controls()
	hud.set_controls(show_controls, charging)
	if not show_controls or charging:
		power_strip.hide()
	hud.turn_label.text = "Treino livre" if practice else ("Sua vez · " if show_controls else "Vez de ") + hud_fighter_name(turn)
	if shot_live or next_launch > 0 or (online and online_pending):
		hud.turn_label.text = "Disparo em andamento" if shot_live or next_launch > 0 else "Aguardando servidor"
	elif online and not outcome and not online_ready and turn == online_seat and online_paths.is_empty():
		hud.turn_label.text = "A seguir · " + hud_fighter_name(turn)
	elif outcome:
		hud.turn_label.text = "Partida encerrada"
	elif falls.has(true) or not online_falls.is_empty():
		hud.turn_label.text = "Queda em andamento"
	if online and not outcome and online_notice in ["Reconectando", "Partida pausada"]:
		hud.turn_label.text = online_notice
	hud.count_label.text = "Treino" if practice else "Turno %d/%d" % [mini(model.shot + 1, LOCAL_TURN_LIMIT), LOCAL_TURN_LIMIT]
	hud.wind_label.text = "Vento %s" % wind_text(wind)
	if has_previous_wind:
		hud.wind_label.text += "\nAnt. %s" % wind_text(previous_wind)
	hud.timer_label.text = "—" if practice or not show_controls else str(ceili(remaining))
	hud.timer_label.modulate = Color("#ffac93") if not practice and show_controls and remaining <= 5 else Color.WHITE
	hud.set_aim(angle, power if charging or hud.manual else 0, last_angle, last_power)
	var special := selected_special()
	hud.set_selection(special, Combat.label_for(special))
	update_hud_minimap()
	aim_points.clear()
	if charging and power >= 8:
		var muzzle := fighters[turn] - Vector2(0, 16)
		var aim_velocity := DuelAI.launch(angle, power, 1.0 if turn == 0 else -1.0, selected_weapon_for(turn), 2 if special == "pow" else 0)
		var lift := 0.0
		var previous := muzzle
		for i in range(1, 43):
			var point := DuelAI.position_at(muzzle, aim_velocity, DuelAI.acceleration(Combat.wind_for(special, wind)), i)
			lift += model.lift_at(point.x)
			point.y -= lift
			if DuelAI.outside(model, point, i) or not model.sweep(previous, point).is_empty():
				break
			if i % 2 == 0:
				aim_points.append(point)
			previous = point
	actors.queue_redraw()

func hud_fighter_name(seat: int) -> String:
	if online and online_state.has("players") and online_state.players.size() == 2:
		return str(online_state.players[seat].name)
	return fighter_name(seat)

func wind_text(value: int) -> String:
	if value == 0:
		return "0"
	return "%s %d" % ["→" if value > 0 else "←", absi(value)]

func can_show_controls() -> bool:
	if not web_arena_active or web_overlay or outcome or shot_live or next_launch > 0 or falls.has(true) or computer_turn():
		return false
	return not online or (can_play_online() or (charging and turn == online_seat))

func update_hud_minimap() -> void:
	hud.minimap.sync(terrain_view, fighters, hp, turn)

func bridge_send(value: Dictionary) -> void:
	if OS.has_feature("web"):
		var browser := JavaScriptBridge.get_interface("window")
		if browser.arcoGodotSend != null:
			browser.arcoGodotSend(JSON.stringify(value))

func notify_local_web(value: Dictionary) -> void:
	if OS.has_feature("web"):
		var browser := JavaScriptBridge.get_interface("window")
		if browser.arcoGodotLocal != null:
			browser.arcoGodotLocal(JSON.stringify(value))

func can_play_online() -> bool:
	return online_ready and not online_pending and not outcome and turn == online_seat and online_paths.is_empty() and online_falls.is_empty()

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
		"local":
			if online:
				return
			web_arena_active = true
			start_configured_match(message.get("config", {}))
		"rematchLocal":
			if not online and outcome:
				web_arena_active = true
				restart_local_match()
		"menuLocal":
			if not online:
				web_arena_active = false
				charging = false
				joystick.set_active(false)
				audio.stop_music()
		"overlay":
			web_overlay = bool(message.get("open", false))
			if web_overlay and charging:
				if online:
					bridge_send({"type": "cancelCharge"})
				charging = false
			update_readout()
		"soundLocal":
			sound_control.set_pressed_no_signal(bool(message.get("enabled", true)))
			audio.set_enabled(sound_control.button_pressed)
		"leave":
			online = false
			online_paths.clear()
			online_final.clear()
			online_falls.clear()
			online_match = ""
			online_state.clear()
			for control in lobby_controls:
				control.disabled = false
			change_mode(0)
			web_arena_active = false
			audio.stop_music()
			notify_local_web({"type": "menu"})
		"error":
			online_pending = false
			charging = false
			status.text = str(message.get("text", "A conexão falhou."))
			show_badge(fighters[turn], status.text, Color("#ffcfad"))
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
	online_charge_ready = bool(message.get("chargeReady", false))
	online_notice = str(message.get("text", ""))
	online_seat = int(state.seat)
	if new_match:
		web_arena_active = true
		practice = false
		quick = false
		local_first = 0
		for i in range(maps.size()):
			if maps[i].id == snapshot.map:
				select_map(i)
				break
		online = true
		pass_button.text = "Passar"
		online_match = match_id
		computer_enabled = false
		sync_web_controls()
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
			online_fan = last.get("special", "") == "leque" and online_paths.size() > 1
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
			begin_combat_camera()
			audio.start_music()
			if shot_effect == 2:
				show_pow_activation()
			else:
				audio.play_cue("tiro", shot_weapon.id)
		else:
			online_paths.clear()
			shot_live = false
			pow_windup = 0
			apply_online_snapshot(snapshot)
		online_shot = number
	online_state = state
	if online_paths.is_empty():
		turn = int(snapshot.turn)
	remaining = float(message.get("remaining", 0))
	status.text = "Disparo online" if not online_paths.is_empty() else str(message.get("text", ""))
	update_readout()

func apply_online_snapshot(snapshot: Dictionary, animate_falls := false) -> void:
	online_move = 0
	model.profile = PackedFloat32Array(snapshot.terrain)
	model.shot = int(snapshot.shot)
	model.map_seed = int(snapshot.get("mapSeed", 2))
	var map_state: Variant = snapshot.get("mapState")
	if map_state is Dictionary and map_state.get("barrels") is Array:
		model.barrels.assign(map_state.barrels)
	var treasure: Variant = snapshot.get("chest")
	model.chest = treasure.duplicate() if treasure is Dictionary else {}
	turn = int(snapshot.turn)
	wind = int(snapshot.wind)
	outcome = snapshot.get("outcome") != null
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
	online_falls.clear()
	if last is Dictionary:
		if last.get("power") != null:
			last_power = float(last.power)
			last_angle = float(last.get("angle", last_angle))
		if last.get("turnWind") != null:
			has_previous_wind = true
			previous_wind = int(last.turnWind)
		if animate_falls:
			for event: Dictionary in last.get("falls", []):
				var seat := int(event.seat)
				if online_falls.has(seat):
					continue
				var from := Vector2(float(event.fromX), float(event.fromY))
				var into_void := bool(event.voidFall)
				var destination := Vector2(from.x, model.HEIGHT + 30.0) if into_void else fighters[seat]
				var duration := clampf(sqrt(2.0 * maxf(0.0, destination.y - from.y) / FALL_ACCELERATION), 0.13, 0.56)
				online_falls[seat] = {"from": from, "to": destination, "time": 0.0, "duration": duration}
	if outcome and online_falls.is_empty():
		bridge_send.call_deferred({"type": "result", "match": online_match})
	terrain_view.rebuild()
	refresh_online_specials()

func fighter_visual_position(seat: int) -> Vector2:
	if not online_falls.has(seat):
		return fighters[seat]
	var motion: Dictionary = online_falls[seat]
	var phase := pow(float(motion.time) / float(motion.duration), 2.0)
	var from: Vector2 = motion.from
	return from.lerp(motion.to, phase)

func tick_online_falls(delta: float) -> void:
	if online_falls.is_empty():
		return
	for seat: int in online_falls.keys():
		var motion: Dictionary = online_falls[seat]
		motion.time += delta
		if motion.time >= motion.duration:
			online_falls.erase(seat)
			audio.play_cue("queda")
	if online_falls.is_empty():
		if outcome:
			bridge_send.call_deferred({"type": "result", "match": online_match})
		update_readout()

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
	power_strip.hide()

func online_point(pair: Array) -> Vector2:
	return Vector2(float(pair[0]), float(pair[1]))

func tick_online(delta: float) -> void:
	tick_online_falls(delta)
	if pow_windup > 0:
		pow_windup = maxf(0, pow_windup - delta)
		badge_time = maxf(0, badge_time - delta)
		if pow_windup == 0 and not online_paths.is_empty():
			audio.play_cue("pow_tiro", shot_weapon.id)
		actors.queue_redraw()
		return
	if charging:
		charge_time += delta
		power = minf(100, charge_time * 100.0 / 3.8)
		if not online_ready and not online_charge_ready:
			charging = false
		elif power >= 100:
			release_charge()
		update_readout()
	elif can_play_online() and remaining > 0:
		var seconds := ceili(remaining)
		remaining = maxf(0, remaining - delta)
		if seconds != ceili(remaining):
			update_readout()
	if online_fan and not online_paths.is_empty():
		var longest := 1
		for flight: Dictionary in online_paths:
			longest = maxi(longest, flight.points.size())
		var previous := online_path_time
		online_path_time += delta * maxf(42.0, longest / 1.45)
		for flight: Dictionary in online_paths:
			if flight.get("impact") is Array and previous < flight.points.size() and online_path_time >= flight.points.size():
				fan_flashes.append({"point": online_point(flight.impact), "time": 0.38, "color": Combat.COLORS.get(shot_weapon.id, Color("#ffd280"))})
		if online_path_time >= longest + 5:
			var before := model.profile
			var material_target := Vector2.INF
			for flight: Dictionary in online_paths:
				if flight.get("impact") is Array:
					marker = online_point(flight.impact)
					marker_time = 0.5
					material_target = marker
			impact_weapon = str(shot_weapon.id)
			impact_color = Combat.COLORS.get(impact_weapon, Color("#ffd280"))
			impact_pow = false
			audio.play_cue("impacto", impact_weapon)
			online_paths.clear()
			online_fan = false
			shot_live = false
			apply_online_snapshot(online_final, true)
			if material_target.is_finite():
				focus_impact(material_target)
				show_material(before, model.profile, material_target)
			status.text = "Impactos confirmados." if not outcome else "Partida encerrada."
			update_readout()
	elif not online_paths.is_empty():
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
			var before := model.profile.duplicate()
			var material_target := Vector2.INF
			if current.get("impact") is Array:
				marker = online_point(current.impact)
				focus_impact(marker)
				material_target = marker
				marker_time = 0.5
				impact_weapon = str(shot_weapon.id)
				impact_color = Combat.COLORS.get(impact_weapon, Color("#ffd280"))
				impact_pow = shot_effect == 2
				var damage := int(current.get("damage", 0))
				if shot_effect == 2:
					show_pow_impact(marker, damage >= 24)
				else:
					audio.play_cue("impacto", impact_weapon)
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
				apply_online_snapshot(online_final, true)
				status.text = "Impacto confirmado." if not outcome else "Partida encerrada."
				update_readout()
			else:
				audio.play_cue("tiro", shot_weapon.id)
			if material_target.is_finite():
				show_material(before, model.profile, material_target)
	marker_time = maxf(0, marker_time - delta)
	badge_time = maxf(0, badge_time - delta)
	actors.queue_redraw()

func draw_actors() -> void:
	draw_map_objects()
	for burst: Dictionary in material_bursts:
		MaterialEffects.draw(actors, burst, compact_effects)
	for i in range(fighters.size()):
		if (hp[i] <= 0 or (not online and outcome and fighters[i].y >= model.HEIGHT + 30.0)) and not online_falls.has(i):
			continue
		var p := fighter_visual_position(i)
		var art: Texture2D = online_kits[i] if online and online_kits.size() == 2 else kit_art[selected_kits[i]]
		var size := Vector2(39.0 * art.get_width() / art.get_height(), 39)
		var recoil := Vector2((-1 if i == 0 else 1) * pose_time * 18, 0) if i == turn else Vector2.ZERO
		var falling := falls[i] or online_falls.has(i)
		var tilt := 0.16 * (1.0 if i == 0 else -1.0) if falling else 0.0
		if falling:
			actors.draw_set_transform(p + recoil, tilt)
			actors.draw_texture_rect(art, Rect2(Vector2(-size.x * 0.5, -size.y), size), false)
			actors.draw_set_transform(Vector2.ZERO)
		else:
			actors.draw_texture_rect(art, Rect2(p + recoil - Vector2(size.x * 0.5, size.y), size), false)
		if i == turn:
			var equipped := str(shot_weapon.get("id", "tijolo")) if shot_live else str(selected_weapon_for(i).id)
			var sprite: Texture2D = weapon_art.get(equipped)
			if sprite:
				var direction := 1.0 if i == 0 else -1.0
				var radians := deg_to_rad(shot_angle_value if shot_live else angle)
				var grip := p + Vector2(direction * 6, -15).rotated(tilt) + recoil
				actors.draw_set_transform(grip, tilt - radians * direction, Vector2(direction, 1))
				actors.draw_texture_rect(sprite, Rect2(-4, -6, 17, 12), false)
				actors.draw_set_transform(Vector2.ZERO)
		if shields[i] > 0:
			actors.draw_arc(p - Vector2(0, 21), 19, 0, TAU, 24, Color(0.4, 1.0, 0.75, 0.73), 1.5, true)
		draw_health(p, hp[i], i)
	if can_show_controls():
		var start := fighters[turn] - Vector2(0, 16)
		var sign_x := 1.0 if turn == 0 else -1.0
		var radians := deg_to_rad(angle)
		var aim := Vector2(cos(radians) * sign_x, -sin(radians))
		for i in range(4 if charging else 6):
			var a := start + aim * (7 + i * 5)
			var b := start + aim * (10 + i * 5)
			actors.draw_line(a, b, Color("#332710"), 3.5, true)
			actors.draw_line(a, b, Color("#ffe49b"), 1.9, true)
	if pow_windup > 0:
		var id: String = shot_weapon.id
		WeaponPow.activation(actors, id, fighters[turn] - Vector2(0, 21), pow_windup, projectile_art.get(id))
	elif shot_live and shot_effect == 2:
		var id: String = shot_weapon.id
		WeaponPow.flight(actors, id, trace, projectile, projectile_art.get(id), online_path_time / 42.0 if online else shot_frames / 42.0)
	elif shot_live and online_fan and not online_paths.is_empty():
		for flight: Dictionary in online_paths:
			if online_path_time >= flight.points.size():
				continue
			var end := mini(flight.points.size() - 1, floori(online_path_time))
			var wake := PackedVector2Array()
			for i in range(maxi(0, end - 12), end + 1):
				wake.append(online_point(flight.points[i]))
			draw_flight(wake, online_point(flight.points[end]))
	elif shot_live and not fan.is_empty():
		for flight: Dictionary in fan:
			draw_flight(flight.trail, flight.position)
	elif shot_live:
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
			actors.draw_circle(point, 2.5, Color("#253a47"), true, -1, true)
			actors.draw_circle(point, 1.6, Color("#9fe8ff"), true, -1, true)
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
	for flash: Dictionary in fan_flashes:
		var fade := float(flash.time) / 0.38
		actors.draw_arc(flash.point, 4.0 + (1.0 - fade) * 12.0, 0, TAU, 16, Color(flash.color, fade), 1.8, true)
	if pow_impact_time > 0:
		WeaponPow.impact(actors, pow_impact_id, pow_impact_point, pow_impact_time, pow_impact_major)
	if badge_time > 0:
		var font := ThemeDB.fallback_font
		var length := font.get_string_size(badge, HORIZONTAL_ALIGNMENT_LEFT, -1, 11).x
		var pos := Vector2(clampf(badge_point.x - length * 0.5, 4, model.WIDTH - length - 4), badge_point.y - 48 - (0.9 - badge_time) * 15)
		actors.draw_string_outline(font, pos, badge, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, 3, Color("#202326"))
		actors.draw_string(font, pos, badge, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, badge_color)

func draw_health(point: Vector2, life: int, seat: int) -> void:
	var left := clampf(point.x - 18, 3, model.WIDTH - 39)
	var top := point.y - 54
	var color: Color = ArenaMinimap.SIDES[seat]
	actors.draw_rect(Rect2(left, top, 36, 13), Color(0.04, 0.095, 0.08, 0.89))
	actors.draw_rect(Rect2(left + 2, top + 9, 32, 2.5), Color("#38534a"))
	actors.draw_rect(Rect2(left + 2, top + 9, 32.0 * life / 100, 2.5), color)
	actors.draw_string(ThemeDB.fallback_font, Vector2(left, top + 8), str(life), HORIZONTAL_ALIGNMENT_CENTER, 36, 9, Color("#fff4dd"))

func draw_flight(trail: PackedVector2Array, point: Vector2) -> void:
	var tint: Color = Combat.COLORS.get(shot_weapon.id, Color("#ffd280"))
	if trail.size() > 1:
		actors.draw_polyline(trail, tint, 1.5, true)
	var sprite: Texture2D = projectile_art.get(shot_weapon.id)
	if sprite:
		actors.draw_texture_rect(sprite, Rect2(point - Vector2(5, 5), Vector2(10, 10)), false)
	else:
		actors.draw_circle(point, 3.2, tint)

func draw_map_objects() -> void:
	if model.map.id == "praia":
		var foam := PackedVector2Array()
		for x in range(396, 533, 5):
			var y := model.faces_at(x).x
			var crest := sin(x * 0.09 + environment_time * 1.8)
			if model.high_tide():
				actors.draw_line(Vector2(x, y - 0.5), Vector2(x, y + 7 + crest * 3), Color(0.22, 0.72, 0.82, 0.43), 5)
			foam.append(Vector2(x, y + (crest - 1.0 if model.high_tide() else 3.0)))
		var white := Color(0.92, 0.99, 1.0, 0.86 if model.high_tide() else 0.26)
		actors.draw_polyline(foam, white, 1.4, true)
	elif model.map.id == "lagoa":
		for i in range(6):
			var progress := fposmod(environment_time * 0.26 + i / 6.0, 1.0)
			var pos := Vector2(model.current_x() + sin(i * 3.7 + environment_time) * 52, 300 - progress * 166)
			if pos.y >= model.faces_at(pos.x).x:
				continue
			var strength := sin(progress * PI)
			actors.draw_circle(pos, 8, Color(1.0, 0.78, 0.33, strength * 0.15), true, -1, true)
			actors.draw_rect(Rect2(pos - Vector2(2.5, 3.5), Vector2(5, 7)), Color(1.0, 0.83, 0.46, strength))
	elif model.map.id == "conves":
		for i in range(model.barrels.size()):
			if model.barrels[i] <= 0:
				continue
			var pos := model.barrel_position(i)
			var body := Color("#bb623d") if model.barrels[i] == 2 else Color("#85422e")
			actors.draw_circle(pos, 9, Color("#4b261c"), true, -1, true)
			actors.draw_rect(Rect2(pos - Vector2(7, 8), Vector2(14, 16)), body)
			for y in [-5, 4]:
				actors.draw_line(pos + Vector2(-7, y), pos + Vector2(7, y), Color("#daaa66"), 2, true)
			if model.barrels[i] == 1:
				actors.draw_polyline(PackedVector2Array([pos + Vector2(-2,-5), pos + Vector2(1,-1), pos + Vector2(-1,2), pos + Vector2(3,5)]), Color("#37211e"), 1.3, true)
	if not model.chest.is_empty():
		var pos := Vector2(model.chest.x, model.chest.y)
		actors.draw_circle(pos, 17, Color(1.0, 0.76, 0.29, 0.18), true, -1, true)
		actors.draw_rect(Rect2(pos - Vector2(10, 6), Vector2(20, 13)), Color("#663520"))
		actors.draw_rect(Rect2(pos - Vector2(10, 6), Vector2(20, 5)), Color("#ffce64"))
		actors.draw_rect(Rect2(pos - Vector2(10, 6), Vector2(20, 13)), Color("#efad46"), false, 1.4)
		actors.draw_rect(Rect2(pos - Vector2(2, 2), Vector2(4, 5)), Color("#ffe48e"))
