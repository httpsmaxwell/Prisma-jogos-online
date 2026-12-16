extends SceneTree

const Arena = preload("res://scenes/arena.tscn")
var failures := 0

func _initialize() -> void:
	call_deferred("run")

func check(condition: bool, message: String) -> void:
	if not condition:
		failures += 1
		push_error(message)

func run() -> void:
	var arena := Arena.instantiate()
	root.add_child(arena)
	arena.audio.enabled = false
	arena.change_mode(2)
	arena.select_map(8)
	check(arena.hud.footer.visible and not arena.power_strip.visible, "Treino abre com controles e poderes recolhidos")
	check(arena.charge_button.size.x == arena.charge_button.size.y and arena.hud.minimap.visible, "Disparar redondo e minimapa visível")
	var revision: int = arena.hud.minimap.revision
	var relief: PackedVector2Array = arena.hud.minimap.segments.duplicate()
	var center := Vector2(320, arena.model.faces_at(320).x)
	arena.model.excavate(center, 30, 1)
	arena.model.excavate(Vector2(center.x, center.y + 15), 30, 1)
	arena.terrain_view.rebuild()
	arena.update_readout()
	check(arena.hud.minimap.revision > revision and arena.hud.minimap.segments != relief, "Minimapa acompanha tábuas removidas")
	arena.toggle_power_strip()
	check(arena.hud.power_button.icon != null and arena.power_slots.get_child(0).icon != null, "Faixa usa os ícones originais dos poderes")
	arena.choose_power(2)
	check(not arena.power_strip.visible and arena.hud.selected_button.text == "Escavação ×" and arena.power_toggle.text == "Poderes", "Selo independente com nome e cancelar")
	arena.clear_special()
	check(not arena.hud.selected_button.visible and not arena.power_strip.visible, "Cancelar limpa apenas a seleção")
	arena.begin_charge()
	arena._process(0.75)
	check(arena.hud.footer.visible and arena.hud.meter.value > 10 and not arena.aim_points.is_empty(), "Carga exibe régua e trajetória")
	arena.release_charge()
	check(not arena.hud.footer.visible and arena.hud.minimap.visible, "Voo recolhe controles e conserva o minimapa")

	arena.start_quick()
	arena.pass_turn()
	check(not arena.hud.footer.visible and not arena.joystick.is_visible_in_tree() and not arena.pass_button.visible, "Vez da IA libera a arena")
	arena.set_camera_y(0)
	var camera: float = arena.camera_y
	arena.shift_camera(9.0)
	check(arena.camera_y > camera, "Câmera manual disponível na vez da IA")
	arena.end_shot("Fim da vez")
	check(arena.hud.footer.visible and not arena.power_strip.visible, "Vez humana restaura HUD fechado")

	arena.change_mode(0)
	arena.pass_turn()
	check(arena.turn == 1 and arena.hud.footer.visible, "Duas pessoas locais mantêm os controles compartilhados")
	arena.online = true
	arena.online_seat = 0
	arena.online_ready = false
	arena.update_readout()
	check(not arena.hud.footer.visible and arena.hud.minimap.visible, "Adversário online vê a arena livre")
	arena.turn = 0
	arena.online_ready = true
	arena.update_readout()
	check(arena.hud.footer.visible and not arena.power_strip.visible, "HUD volta na vez online confirmada")
	arena.online_pending = true
	arena.update_readout()
	check(not arena.hud.footer.visible, "Aguardando o servidor oculta controles")
	print("Arco Godot · HUD, mapa e troca de vez · %d falhas" % failures)
	quit(1 if failures else 0)
