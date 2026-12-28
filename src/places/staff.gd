class_name Staff
## Ordinary people, in what they were given to wear. They have a shift, and a peg,
## and something to say about whoever had the shift before. They are not part of
## the machinery and they are not what it is fed. They would tell you so.

const FLUIDS := Color(0.070, 0.020, 0.017)
const PARTS := Color(0.026, 0.036, 0.062)
const NOBODY := Color(0.105, 0.112, 0.102)


static func dressed(cloth: Color, toils := 0.0) -> ShaderMaterial:
	var m := Flock.body()
	m.set_shader_parameter("clothed", 1.0)
	m.set_shader_parameter("cloth", cloth.linear_to_srgb())
	m.set_shader_parameter("gore", 0.0)
	m.set_shader_parameter("toils", toils)
	return m


## One of them, by themselves, and with whatever they need for it.
static func one(to: Node3D, pose: String, at: Vector3, turn: float, skin: ShaderMaterial) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = BodyForge.who(pose)
	mi.material_override = skin
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visibility_range_end = 36.0
	mi.position = at
	mi.rotation.y = turn
	mi.set_meta("turn", turn)
	to.add_child(mi)
	var has := []
	match pose:
		"mops": has = [[Vector3(0.02, 0.72, 0.52), Vector3(0.028, 1.50, 0.028), Vector3(-0.30, 0, 0)], [Vector3(0.02, 0.05, 0.74), Vector3(0.36, 0.07, 0.16)]]
		"writes": has = [[Vector3(-0.03, 1.10, 0.36), Vector3(0.23, 0.012, 0.31), Vector3(0.45, 0, 0)]]
		"carries": has = [[Vector3(0, 1.08, 0.46), Vector3(0.46, 0.30, 0.30)], [Vector3(0, 1.24, 0.46), Vector3(0.50, 0.03, 0.34)]]
	if not has.is_empty():
		var thing := MeshInstance3D.new()
		thing.mesh = Flock.boxes(has)
		var m := Tissue.material("prop")
		m.set_shader_parameter("paint", {"mops": Color(0.36, 0.34, 0.30), "writes": Color(0.70, 0.70, 0.66), "carries": Color(0.30, 0.32, 0.31)}[pose])
		m.set_shader_parameter("decay", 0.12)
		thing.material_override = m
		thing.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.add_child(thing)
	return mi


## Pinned up, by hand, a little crooked. It is about the kettle, mostly.
static func note(w: Works, text: String, at: Vector3, turn: float) -> void:
	w.plate(text, at, turn, 0.036, Works.PLATE, Works.INK)
	var tilt := 0.05 * sin(at.x * 7.0 + at.z * 3.0)
	(w.get_child(-1) as Label3D).rotate_object_local(Vector3.BACK, tilt)
	(w.bench.get_child(-1) as Node3D).rotate_object_local(Vector3.BACK, tilt)


## Up and down between two places, all day, with something in both hands.
class Porter:
	extends Node3D
	const PACE := 0.95
	var stage: Descent
	var way: Array[Vector3] = []
	var body: MeshInstance3D
	var skin: ShaderMaterial
	var quiet := 0.0           ## 1: they have stopped with the rest
	var _s := 0.0
	var _wait := 0.0
	var _to := 1
	var _step := 0.0
	var _pace := 0.0

	func setup(p_stage: Descent, cloth: Color, points: Array[Vector3]) -> void:
		stage = p_stage
		way = points
		skin = Staff.dressed(cloth)
		body = Staff.one(self, "carries", way[0], 0.0, skin)

	func tick(dt: float) -> void:
		var me := stage.observer.feet()
		var to := (way[_to] - body.position) * Vector3(1, 0, 1)
		var dir := to.normalized()
		var by := (me - body.position) * Vector3(1, 0, 1)
		# If you are in the way they wait until you are not.
		var clear := by.length() > 1.5 or by.normalized().dot(dir) < 0.2
		_wait = maxf(_wait - dt, 0.0)
		var going := clear and _wait <= 0.0 and quiet < 0.05
		_pace = move_toward(_pace, PACE if going else 0.0, dt * 1.8)
		if to.length() < 0.15:
			_to = (_to + 1) % way.size()
			_wait = 3.5
		elif _wait <= 0.0:
			body.position += dir * _pace * dt
		var look := dir if quiet < 0.05 else by.normalized()
		body.rotation.y = rotate_toward(body.rotation.y, atan2(look.x, look.z), dt * 2.2)
		var before := _step
		_step += _pace * dt / 0.68 * PI
		skin.set_shader_parameter("walks", _pace / PACE)
		skin.set_shader_parameter("stride", _step)
		if int(before / PI) != int(_step / PI) and by.length() < 14.0:
			stage.acoustics.play("boot", body.position, -21.0, 1.05)
