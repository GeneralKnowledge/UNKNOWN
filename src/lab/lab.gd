class_name Lab
extends Stage
## The creature laboratory: a cave, an observer and whatever has been grown.

const HELP := {
	Observer.Mode.FOLLOW: "Following.  Right-drag look, wheel zoom, click rock to call it there.   1 follow  2 fly  3 on foot   L lights  X x-ray  F torch  G flare  Tab panel",
	Observer.Mode.FLY: "Flying.  WASD move, Q/E down and up, Shift fast, right-drag look, click rock to call it there.   1 follow  2 fly  3 on foot   L lights  X x-ray  F torch  G flare  Tab panel",
	Observer.Mode.WALK: "On foot. It can hear you.  WASD walk, Shift run, Z or Ctrl crouch, Space jump, F torch, G throw a flare.   Esc free the mouse   1 follow  2 fly",
}

## Somebody sent here from the laboratory.
static var guest: CreatureConfig

var selected: Creature
var panel := LabPanel.new()

var _debug_mesh := ImmediateMesh.new()
var _debug_on := false
var _work_lights := Node3D.new()
var _speed := 1.0
var _grip := 0.0


func _ready() -> void:
	add_child(panel)
	panel.readout.text = "Carving rock..."
	await get_tree().process_frame
	await get_tree().process_frame
	build(CaveLayout.laboratory())
	_light_rooms()
	observer.called.connect(_on_called)
	observer.mode_changed.connect(func() -> void: panel.help.text = HELP[observer.mode])
	panel.help.text = HELP[observer.mode]
	if touch:
		_add_touch_controls()
	panel.spawn_requested.connect(_on_spawn)
	panel.regrow_requested.connect(_on_regrow)
	panel.remove_requested.connect(func() -> void: remove(selected))
	panel.option_changed.connect(_on_option)
	var dm := MeshInstance3D.new()
	dm.mesh = _debug_mesh
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.vertex_color_use_as_albedo = true
	mat.no_depth_test = true
	mat.render_priority = 100
	dm.material_override = mat
	dm.custom_aabb = cave.layout.bounds
	add_child(dm)
	_ready_done()


func _ready_done() -> void:
	spawn(guest if guest else CreatureConfig.amalgamation(), cave.layout.at("nave"))
	guest = null
	create_tween().tween_property(panel.veil, "color:a", 0.0, 1.5)


## Barely-there cold light in the chambers, so that things can be silhouettes.
func _light_rooms() -> void:
	for r in cave.layout.rooms:
		var faint := OmniLight3D.new()
		faint.position = r.pos + Vector3.UP * r.radius * 0.45 * r.flat
		faint.omni_range = r.radius * 1.9 + 5.0
		faint.light_color = Color(0.42, 0.62, 0.78)
		faint.light_energy = 2.6 if r.radius > 6.0 else 0.9
		faint.light_specular = 0.8
		faint.shadow_enabled = r.radius > 8.0 and not lite
		faint.distance_fade_enabled = true
		faint.distance_fade_begin = 25.0 if lite else 45.0
		add_child(faint)
		var work := OmniLight3D.new()
		work.position = r.pos + Vector3.UP * r.radius * 0.3 * r.flat
		work.omni_range = r.radius * 2.0 + 14.0
		work.light_color = Color(1.0, 0.95, 0.88)
		work.light_energy = 2.4
		_work_lights.add_child(work)
	_work_lights.visible = false
	add_child(_work_lights)


# --- Creatures -------------------------------------------------------------------

func spawn(cfg: CreatureConfig, at: Vector3) -> Creature:
	var c := grow(cfg, at)
	select(c)
	return c


func select(c: Creature) -> void:
	selected = c
	observer.subject = c
	panel.show_config(c.cfg if c else null)
	panel.set_check("autonomous", c == null or not c.mind.frozen_goal)


func remove(c: Creature) -> void:
	if c == null:
		return
	ungrow(c)
	select(creatures.back() if not creatures.is_empty() else null)


func _on_spawn(cfg: CreatureConfig, keep: bool) -> void:
	var at := selected.centre() if selected else cave.layout.at("nave")
	if keep and selected:
		# Somewhere else, not inside the other one.
		var far := cave.layout.rooms.filter(func(r: CaveLayout.Room) -> bool: return r.radius >= 6.0 and r.pos.distance_to(at) > 15.0)
		at = far.pick_random().stand
	elif not keep:
		while not creatures.is_empty():
			ungrow(creatures.back())
	# Big things need big rooms to start in.
	var here := cave.layout.locate(at)
	if here.room < 0 or cave.layout.rooms[here.room].radius < 5.0:
		at = cave.layout.at("nave")
	spawn(cfg, at)


func _on_regrow() -> void:
	if selected == null:
		return
	var old := selected
	var at := old.eye()
	var held := old.mind.frozen_goal
	var goal := old.mind.goal
	ungrow(old)
	var c := grow(old.cfg, at)
	selected = c
	observer.subject = c
	if held:
		c.mind.command(goal)


func _on_called(p: Vector3) -> void:
	if selected:
		selected.mind.command(p + Vector3.UP * 0.5)
		selected.nav.invalidate()
		panel.set_check("autonomous", false)


func _on_option(key: String, value: Variant) -> void:
	match key:
		"lights":
			_work_lights.visible = value
			air.clear(value)
		"debug":
			_debug_on = value
			if not value:
				_debug_mesh.clear_surfaces()
		"autonomous":
			if selected:
				if value:
					selected.mind.release()
				else:
					selected.mind.command(selected.mind.goal)
		"time":
			_speed = value


func _add_touch_controls() -> void:
	var t := TouchControls.new()
	t.observer = observer
	add_child(t)
	panel.help.visible = false
	panel.body.visible = false
	panel.body.offset_bottom = -120
	t.pressed.connect(_on_touch_button)


func _on_touch_button(action: String) -> void:
	match action:
		"Follow": observer.set_mode(Observer.Mode.FOLLOW)
		"Fly": observer.set_mode(Observer.Mode.FLY)
		"On foot": observer.set_mode(Observer.Mode.WALK)
		"Torch": observer.switch_torch()
		"Flare": throw_flare()
		"Crouch": observer.crouching = not observer.crouching
		"Panel": panel.body.visible = not panel.body.visible


# --- Loop ------------------------------------------------------------------------

func _physics_process(dt: float) -> void:
	if cave == null:
		return
	var scaled := dt * _speed
	if scaled > 0.0:
		# Slow motion shortens the step, it does not skip any.
		for c in creatures:
			c.draw_debug = _debug_on
		advance(scaled)
	if _debug_on:
		_draw_debug()
	_check_caught(dt)
	_update_readout()


func _check_caught(dt: float) -> void:
	if observer.mode != Observer.Mode.WALK:
		_grip = 0.0
		return
	var near := INF
	for c in creatures:
		near = minf(near, c.distance_to(observer.camera.position))
	_grip = clampf(_grip + (dt * 1.6 if near < 0.6 else -dt * 0.7), 0.0, 1.0)
	panel.veil.color = Color(0.05 * (1.0 - _grip), 0, 0, _grip * _grip)
	if _grip >= 1.0:
		# It has you. Wake somewhere else.
		_grip = 0.6
		var rooms := cave.layout.rooms.duplicate()
		rooms.sort_custom(func(a: CaveLayout.Room, b: CaveLayout.Room) -> bool: return a.pos.distance_to(creatures[0].centre()) > b.pos.distance_to(creatures[0].centre()))
		observer.camera.position = rooms[_rand(4)].stand
		observer.set_mode(Observer.Mode.WALK)


func _rand(n: int) -> int:
	return randi() % n


func _update_readout() -> void:
	var out := ""
	for c in creatures:
		out += "%s%s\n   %s\n   %d limbs, %.2f ms per step\n" % ["> " if c == selected and creatures.size() > 1 else "",
				c.cfg.title, c.status, c.limbs.size(), c.sim_usec / 1000.0]
	panel.readout.text = out + "%d fps" % Engine.get_frames_per_second()


func _draw_debug() -> void:
	_debug_mesh.clear_surfaces()
	for c in creatures:
		if c.debug_lines.is_empty():
			continue
		_debug_mesh.surface_begin(Mesh.PRIMITIVE_LINES)
		for i in c.debug_lines.size():
			_debug_mesh.surface_set_color(c.debug_colors[i])
			_debug_mesh.surface_add_vertex(c.debug_lines[i])
		_debug_mesh.surface_end()


func _unhandled_key_input(e: InputEvent) -> void:
	if not e.pressed or e.is_echo() or cave == null:
		return
	match e.physical_keycode:
		KEY_1: observer.set_mode(Observer.Mode.FOLLOW)
		KEY_2: observer.set_mode(Observer.Mode.FLY)
		KEY_3: observer.set_mode(Observer.Mode.WALK)
		KEY_F: observer.switch_torch()
		KEY_G: throw_flare()
		KEY_L: panel.toggle("lights")
		KEY_X: panel.toggle("debug")
		KEY_ESCAPE: Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		KEY_TAB: panel.body.visible = not panel.body.visible
		KEY_C:
			if not creatures.is_empty():
				select(creatures[(creatures.find(selected) + 1) % creatures.size()])
