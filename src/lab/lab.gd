class_name Lab
extends Node3D
## The creature laboratory: a cave, an observer and whatever has been grown.

const HELP := {
	Observer.Mode.FOLLOW: "Following.  Right-drag look, wheel zoom, click rock to call it there.   1 follow  2 fly  3 on foot   L lights  X x-ray  F torch  G flare  Tab panel",
	Observer.Mode.FLY: "Flying.  WASD move, Q/E down and up, Shift fast, right-drag look, click rock to call it there.   1 follow  2 fly  3 on foot   L lights  X x-ray  F torch  G flare  Tab panel",
	Observer.Mode.WALK: "On foot. It can hear you.  WASD walk, Shift run, Z or Ctrl crouch, Space jump, F torch, G throw a flare.   Esc free the mouse   1 follow  2 fly",
}

var cave: CaveField
var creatures: Array[Creature] = []
var selected: Creature
var observer := Observer.new()
var panel := LabPanel.new()
var synth := Synth.new()
var environment := Environment.new()

## The browser renderer has no volumetric fog, so it gets a plainer version.
var lite := RenderingServer.get_current_rendering_method() == "gl_compatibility"
var touch := OS.has_feature("web") and DisplayServer.is_touchscreen_available()

var _debug_mesh := ImmediateMesh.new()
var _debug_on := false
var _work_lights := Node3D.new()
var _speed := 1.0
var _grip := 0.0


func _ready() -> void:
	Senses.reset()
	if OS.has_feature("web"):
		add_child(WebFit.new())
	_build_environment()
	add_child(panel)
	panel.readout.text = "Carving rock..."
	await get_tree().process_frame
	await get_tree().process_frame
	cave = CaveField.create(CaveLayout.laboratory())
	var rock := Tissue.material("rock")
	for m in cave.build_meshes():
		var mi := MeshInstance3D.new()
		mi.mesh = m
		mi.material_override = rock
		add_child(mi)
	_light_rooms()
	add_child(synth)
	observer.cave = cave
	observer.synth = synth
	add_child(observer)
	if lite:
		observer.torch.light_energy *= 1.6
		observer.torch.shadow_normal_bias = 3.0
		observer.torch.shadow_bias = 0.12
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
	spawn(CreatureConfig.amalgamation(), cave.layout.at("nave"))
	create_tween().tween_property(panel.veil, "color:a", 0.0, 1.5)


func _build_environment() -> void:
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color.BLACK
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color(0.35, 0.45, 0.6)
	environment.ambient_light_energy = _ambient(false)
	environment.tonemap_mode = Environment.TONE_MAPPER_ACES
	environment.tonemap_exposure = 1.1
	environment.ssao_enabled = not lite
	environment.ssao_radius = 0.7
	environment.ssao_intensity = 2.5
	environment.glow_enabled = true
	environment.glow_intensity = 0.35
	environment.volumetric_fog_enabled = not lite
	environment.volumetric_fog_density = 0.018
	environment.volumetric_fog_albedo = Color(0.7, 0.75, 0.8)
	environment.volumetric_fog_length = 48.0
	environment.volumetric_fog_ambient_inject = 0.0
	if lite:
		# This renderer adds the torch after tone mapping, and a filmic curve
		# would crush everything it lights dimly.
		environment.tonemap_mode = Environment.TONE_MAPPER_LINEAR
		environment.fog_enabled = true
		environment.fog_light_color = Color(0.16, 0.23, 0.30)
		environment.fog_light_energy = 0.16
		environment.fog_density = 0.03
	var we := WorldEnvironment.new()
	we.environment = environment
	add_child(we)


func _ambient(work_lights: bool) -> float:
	return (0.7 if work_lights else 0.6) if lite else (0.35 if work_lights else 0.09)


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
	var c := Creature.spawn(cfg, cave, at)
	add_child(c)
	synth.attach(c)
	creatures.append(c)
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
	creatures.erase(c)
	c.queue_free()
	select(creatures.back() if not creatures.is_empty() else null)


func _on_spawn(cfg: CreatureConfig, keep: bool) -> void:
	var at := selected.centre() if selected else cave.layout.at("nave")
	if keep and selected:
		# Somewhere else, not inside the other one.
		var far := cave.layout.rooms.filter(func(r: CaveLayout.Room) -> bool: return r.radius >= 6.0 and r.pos.distance_to(at) > 15.0)
		at = far.pick_random().stand
	elif not keep:
		for c in creatures:
			c.queue_free()
		creatures.clear()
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
	creatures.erase(old)
	old.queue_free()
	var c := Creature.spawn(old.cfg, cave, at)
	add_child(c)
	synth.attach(c)
	creatures.append(c)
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
			environment.ambient_light_energy = _ambient(value)
			environment.volumetric_fog_enabled = not value and not lite
			environment.fog_enabled = not value and lite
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
		"Torch": observer.torch.visible = not observer.torch.visible
		"Flare": _throw_flare()
		"Crouch": observer.crouching = not observer.crouching
		"Panel": panel.body.visible = not panel.body.visible


# --- Loop ------------------------------------------------------------------------

func _physics_process(dt: float) -> void:
	if cave == null:
		return
	var scaled := dt * _speed
	if scaled > 0.0:
		# Slow motion shortens the step, it does not skip any.
		Senses.tick(scaled)
		for c in creatures:
			c.draw_debug = _debug_on
			c.advance(scaled)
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
		KEY_F: observer.torch.visible = not observer.torch.visible
		KEY_G: _throw_flare()
		KEY_L: panel.toggle("lights")
		KEY_X: panel.toggle("debug")
		KEY_ESCAPE: Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		KEY_TAB: panel.body.visible = not panel.body.visible
		KEY_C:
			if not creatures.is_empty():
				select(creatures[(creatures.find(selected) + 1) % creatures.size()])


func _throw_flare() -> void:
	var f := Flare.new()
	f.cave = cave
	f.synth = synth
	f.position = observer.camera.position - observer.camera.basis.z * 0.5
	f.velocity = -observer.camera.basis.z * 13.0 + Vector3.UP * 2.0
	add_child(f)
