extends Lab
## Renders stills or film frames of a staged scenario.
##   godot --path . res://tools/shots.tscn -- c=hub to="south gallery" steps=60,300
## Scenario: c, at, to and any CreatureConfig property, as in trial.gd.
## Camera:   orbit, yaw, pitch, yawrate; tripod=<room> with lift; face=<n> with d.
## Look:     lights, debug, ui, notorch (each as name=1), torch=<energy>.
## Output:   out=<path prefix>. Stills: steps=<n,n,...>.
##           Film: film=<frames>, skip=<steps first>, stride=<steps per frame>.
## push=<radians> throws a mass that way, to see it brace.

const DT := 1.0 / 60.0

var _args := {}


func _ready_done() -> void:
	for a in OS.get_cmdline_user_args():
		if "=" in a:
			_args[a.get_slice("=", 0)] = a.get_slice("=", 1)
	panel.visible = _args.has("ui")
	panel.veil.color.a = 0.0
	set_physics_process(false)
	observer.set_physics_process(false)

	var cfg := CreatureConfig.by_name(_args.get("c", "mass"))
	for key: String in _args:
		if key in cfg:
			cfg.set(key, float(_args[key]))
	var c := spawn(cfg, cave.layout.at(_args.get("at", "nave")))
	if _args.has("to"):
		c.mind.command(cave.layout.at(_args.to))

	if _args.has("lights"):
		_on_option("lights", true)
	_debug_on = _args.has("debug")
	observer.torch.visible = not _args.has("notorch")
	if _args.has("torch"):
		observer.torch.light_energy = _number("torch", 5.5)
	observer.orbit = _number("orbit", 7.0)
	observer.yaw = _number("yaw", 0.6)
	observer.pitch = _number("pitch", -0.15)

	if _args.has("film"):
		await _film(c)
	else:
		await _stills(c)
	get_tree().quit()


func _stills(c: Creature) -> void:
	var done := 0
	for s: String in _args.get("steps", "60,240").split(","):
		_run(c, int(s) - done)
		done = int(s)
		if _args.has("face") and not c.faces.is_empty():
			_look_at_face(c)
		else:
			observer.camera.position = _camera_position(_subject(c))
			observer.camera.basis = _look()
		await _save(3, "%s_%s.jpg" % [_args.get("out", "/tmp/shot"), s])


func _film(c: Creature) -> void:
	_run(c, int(_number("skip", 0)))
	if _args.has("push") and c is MassPlan:
		var a := _number("push", 0.0)
		var throw := Vector3(cos(a), 0, sin(a)) * 8.0
		for k in MassPlan.N:
			c.v[k] += throw
		c.com_v += throw
	var stride := int(_number("stride", 2))
	var dt := stride * DT
	var focus := _subject(c)
	var position := Vector3.INF
	for f in int(_args.film):
		_run(c, stride)
		focus = focus.lerp(_subject(c), 1.0 - exp(-3.5 * dt))
		observer.yaw += _number("yawrate", 0.0) * dt
		var want := _camera_position(focus)
		position = want if position == Vector3.INF else position.lerp(want, 1.0 - exp(-4.0 * dt))
		observer.camera.position = position
		observer.camera.look_at(focus)
		await _save(1, "%s_%04d.jpg" % [_args.get("out", "/tmp/film"), f])


func _run(c: Creature, steps: int) -> void:
	c.draw_debug = _debug_on
	for k in steps:
		Senses.tick(DT)
		c.advance(DT)
	if _debug_on:
		_draw_debug()


func _save(frames: int, path: String) -> void:
	observer.torch.transform = observer.camera.transform.translated_local(Vector3(0.35, 0.3, 0))
	_update_readout()
	for k in frames:
		await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_jpg(path, 0.92)


func _look() -> Basis:
	return Basis(Vector3.UP, observer.yaw) * Basis(Vector3.RIGHT, observer.pitch)


func _camera_position(focus: Vector3) -> Vector3:
	if _args.has("tripod"):
		return cave.layout.at(_args.tripod) + Vector3(0, _number("lift", 0.0), 0)
	var back := _look() * Vector3.BACK
	return focus + back * maxf(cave.trace(focus, back, observer.orbit, 0.35), 1.2)


func _look_at_face(c: Creature) -> void:
	var o := int(_args.face) * 16
	var b: PackedFloat32Array = c.head_view._buf
	var at := Vector3(b[o + 3], b[o + 7], b[o + 11])
	var out := Vector3(b[o + 2], b[o + 6], b[o + 10]).normalized()
	var up := Vector3(b[o + 1], b[o + 5], b[o + 9]).normalized()
	observer.camera.position = at + out * _number("d", 1.2) + up * 0.1
	observer.camera.look_at(at, up)


func _subject(c: Creature) -> Vector3:
	return c.eye() if c is SpinePlan else c.centre()


func _number(key: String, default: float) -> float:
	return float(_args.get(key, default))
