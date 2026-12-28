class_name Twin
extends Node3D
## Inspection. A clean room with two tables in it, and somebody with a form. It
## worked. It works every time. One of the doors says PASS and the other does not,
## and whoever lies down again is the one who stays.

const AT := Vector3(-4, 1, 122)
const YOURS := Vector3(-2.4, 1, 124.2)
const ITS := Vector3(-5.8, 1, 124.2)

var stage: Descent
var fear := 0.0
var in_it := false
var t := 0.0
var step := 0                 ## how far it has got
var _next := 0.0
var _off := 0.0               ## seconds of dark left
var _poses := {}
var _lamp: Lamp
var _hum: Acoustics.Voice
var _done := false
var _lain := 0.0
var _glass: Node3D            ## it is looking for something


func setup(p_stage: Descent) -> void:
	stage = p_stage
	var props := Props.new()
	add_child(props)
	props.setup(stage.cave, stage.acoustics)
	var steel := props.paint(Color(0.42, 0.44, 0.43), 0.75, 0.06)
	var dark := props.paint(Color(0.05, 0.05, 0.05), 0.2, 0.5)
	for p: Vector3 in [YOURS, ITS]:
		var n := props.ground(p + Vector3.UP * 0.5)
		props.box(n, Vector3(0.95, 0.06, 2.1), steel, Vector3(0, 0.82, 0))
		props.box(n, Vector3(0.34, 0.8, 0.5), steel, Vector3(0, 0.4, 0))
		for x: float in [-0.49, 0.49]:
			props.box(n, Vector3(0.03, 0.07, 2.1), steel, Vector3(x, 0.87, 0))
		for z: float in [-0.7, 0.1, 0.75]:
			props.box(n, Vector3(0.09, 0.015, 0.05), dark, Vector3(0.52, 0.86, z))
	for side: float in [-1.0, 1.0]:
		var there := AT + Vector3(side * 5.92, 0, 0)
		for z: float in [-1.0, 1.0]:
			props.box(props, Vector3(0.18, 2.5, 0.16), steel, there + Vector3(0, 1.25, z))
		props.box(props, Vector3(0.18, 0.16, 2.2), steel, there + Vector3(0, 2.55, 0))
		add_child(Flock.label("PASS" if side < 0.0 else "REJECT", 0.24, Transform3D(Basis(Vector3.UP, -side * PI / 2), there + Vector3(-side * 0.12, 2.90, 0)), Color(0.62, 0.66, 0.60)))
	props.combine()
	_inspector()
	_eye()
	_lamp = Lamp.make(Lamp.Kind.STEADY, Color(0.80, 0.95, 0.88), 5.0, 12.0)
	_lamp.position = AT + Vector3(0, 3.6, 0.5)
	add_child(_lamp)
	var skin := Flock.body("alike")
	skin.set_shader_parameter("clothed", 1.0)
	skin.set_shader_parameter("cloth", Color(0.30, 0.17, 0.06))
	skin.set_shader_parameter("gore", 0.0)
	for pose in ["lying", "standing"]:
		var mi := MeshInstance3D.new()
		mi.mesh = BodyForge.who(pose)
		mi.material_override = skin
		mi.visible = false
		add_child(mi)
		_poses[pose] = mi
	_hum = stage.acoustics.voice("rumble", -16.0)
	_hum.pitch = 1.9
	_hum.pos = _lamp.position
	forget()


## He has not looked up yet. He only needs the one thing that is different.
func _inspector() -> void:
	var w := Works.open(stage, self)
	var at := AT + Vector3(0.0, 0, -3.6)
	w.box(w.bench, Vector3(1.7, 0.05, 0.75), w.steel, at + Vector3(0, 0.95, 0))
	for x: float in [-0.78, 0.78]:
		w.box(w.bench, Vector3(0.06, 0.95, 0.66), w.steel, at + Vector3(x, 0.47, 0))
	for k in 2:
		w.box(w.bench, Vector3(0.23, 0.02, 0.32), w.white, at + Vector3(-0.3 + 0.6 * k, 0.99, 0.05), Vector3(0, 0.1 * k, 0))
	w.plate("INSPECTION", AT + Vector3(0, 3.0, -5.62), 0.0, 0.30, Works.INK)
	w.plate("ONE OF THESE IS SATISFACTORY", AT + Vector3(0, 2.45, -5.62), 0.0, 0.12, Works.PLATE, Works.INK)
	w.board("PASSED", 74, AT + Vector3(4.2, 2.3, -5.60), 0.0, "no address")
	w.close(AABB(AT - Vector3(7, 1, 7), Vector3(14, 6, 14)))
	Staff.one(self, "writes", at + Vector3(0, 0, -0.62), 0.0, Staff.dressed(Staff.NOBODY))


## An instrument, and a chair for whoever it is used on. It is never switched off.
func _eye() -> void:
	var w := Works.open(stage, self)
	var at := AT + Vector3(3.3, 0, -3.3)
	w.box(w.bench, Vector3(0.62, 0.10, 0.62), w.steel, at + Vector3(0, 0.05, 0))
	w.rod(w.bench, at, at + Vector3(0, 1.42, 0), 0.055, w.steel)
	var seat := at + Vector3(-0.55, 0, 1.25)
	var turn := atan2(0.55, -1.25)
	var b := Basis(Vector3.UP, turn + PI)
	for q: Array in [[Vector3(0, 0.46, 0), Vector3(0.46, 0.06, 0.44)], [Vector3(0, 0.84, 0.22), Vector3(0.44, 0.46, 0.05)], [Vector3(0, 1.22, 0.22), Vector3(0.24, 0.16, 0.06)], [Vector3(-0.27, 0.68, 0), Vector3(0.06, 0.04, 0.40)], [Vector3(0.27, 0.68, 0), Vector3(0.06, 0.04, 0.40)], [Vector3(0, 0.23, 0), Vector3(0.08, 0.46, 0.08)], [Vector3(0, 0.02, 0), Vector3(0.50, 0.04, 0.50)]]:
		w.box(w.bench, q[1], w.black if (q[0] as Vector3).y > 0.4 else w.steel, seat + b * (q[0] as Vector3), Vector3(0, turn + PI, 0))
	w.plate("PLEASE KEEP STILL", at + Vector3(-1.05, 2.25, -2.32), 0.0, 0.10, Works.PLATE, Works.INK)
	_glass = Node3D.new()
	_glass.position = at + Vector3(0, 1.52, 0)
	add_child(_glass)
	var part := func(mesh: Mesh, m: Material, p: Vector3, lie: Vector3) -> void:
		var mi := MeshInstance3D.new()
		mi.mesh = mesh
		mi.material_override = m
		mi.transform = Transform3D(Basis.from_euler(lie), p)
		_glass.add_child(mi)
	part.call(Flock.boxes([[Vector3(0, 0, -0.10), Vector3(0.24, 0.24, 0.46)], [Vector3(0, 0.15, -0.12), Vector3(0.05, 0.06, 0.34)], [Vector3(0.15, 0, -0.16), Vector3(0.06, 0.07, 0.07)], [Vector3(-0.15, 0, -0.16), Vector3(0.06, 0.07, 0.07)]]), w.white, Vector3.ZERO, Vector3.ZERO)
	for q: Array in [[0.105, 0.16, 0.20, w.black], [0.085, 0.06, 0.262, w.steel], [0.070, 0.02, 0.288, w.black]]:
		var c := CylinderMesh.new()
		c.top_radius = q[0]
		c.bottom_radius = q[0]
		c.height = q[1]
		c.radial_segments = 20
		part.call(c, q[3], Vector3(0, 0, q[2]), Vector3(PI / 2, 0, 0))
	# Somebody has to keep it like this. That part has been done already.
	Staff.one(self, "mops", AT + Vector3(-3.7, 0, -4.3), PI - 0.3, Staff.dressed(Staff.NOBODY, 0.7))
	var pail := AT + Vector3(-2.75, 0, -4.9)
	w.rod(w.bench, pail, pail + Vector3(0, 0.30, 0), 0.14, w.steel)
	Staff.note(w, "It has already been cleaned.\nCleaned.  Cleaned.  Cleaned.", AT + Vector3(-3.0, 1.75, -5.62), 0.0)
	Staff.note(w, "Can the PASSED please stop asking\nwhere they are going. We have told them.", AT + Vector3(1.9, 1.62, -5.62), 0.0)
	w.close(AABB(AT - Vector3(7, 1, 7), Vector3(14, 6, 14)))


## As slowly as it can, so that you only notice it has.
func _look_for(dt: float) -> void:
	var to := stage.observer.camera.global_position - _glass.position
	var flat := Vector2(to.x, to.z).length()
	_glass.rotation.y = rotate_toward(_glass.rotation.y, atan2(to.x, to.z), dt * 0.22)
	_glass.rotation.x = rotate_toward(_glass.rotation.x, clampf(-atan2(to.y, flat), -0.7, 0.7), dt * 0.12)


func here(p: Vector3) -> bool:
	return p.x > -19.5 and p.x < 7.5 and p.z > 115.0 and p.z < 129.0


func busy() -> bool:
	return in_it


func tick(dt: float) -> void:
	var o := stage.observer
	var feet := o.feet()
	in_it = here(feet)
	_hum.level = float(in_it and _off <= 0.0)
	if not in_it:
		return
	_look_for(dt)
	if stage.hollow.moving:
		return
	t += dt
	fear = clampf(step * 0.2, 0.0, 0.7)
	if _off > 0.0:
		_off -= dt
		if _off <= 0.0:
			_lamp.power = 1.0
			stage.acoustics.play("tap", _lamp.position, -10.0, 1.6)
	elif t > _next and step < 5:
		_next = t + [7.0, 7.0, 6.5, 6.0, 5.0][step]
		step += 1
		_off = 0.9
		_lamp.power = 0.0
		stage.acoustics.play("tap", _lamp.position, -6.0, 0.8)
		_stand()
	# When it is up it does what you do. It is only a little late.
	var it: MeshInstance3D = _poses.standing
	if it.visible and _off <= 0.0:
		var to := o.camera.global_position - it.position
		it.rotation.y = lerp_angle(it.rotation.y, atan2(to.x, to.z), minf(dt * 1.6, 1.0))
	if _done:
		return
	# Back where you started, and let them get on with it.
	_lain = _lain + dt if ((feet - YOURS) * Vector3(1, 0, 1)).length() < 1.0 and t > 9.0 else 0.0
	if _lain > 4.0:
		_done = true
		stage.finish("copy", Color(0.72, 0.80, 0.76), 5.0)
	elif feet.x > AT.x + 7.6:
		_done = true
		stage.hollow.move("nest", 2.0)
	elif feet.x < AT.x - 7.6:
		step = 5           # you have passed, and it is not waited for
		_next = INF
	elif step == 5 and t > _next:
		_done = true
		stage.finish("original", Color.BLACK, 6.0)


## Where it is when the light comes back.
func _stand() -> void:
	var lying: MeshInstance3D = _poses.lying
	var up: MeshInstance3D = _poses.standing
	lying.visible = step < 2
	up.visible = step >= 2 and step < 5
	var o := stage.observer.feet()
	match step:
		1: lying.rotation.y = PI            # the other way round, and that is all
		2: up.position = ITS + Vector3(-0.85, 0, -0.3)
		3: up.position = Vector3(-6.0 if o.x > AT.x else -2.0, 1, 120.4)
		4: up.position = Vector3(-9.6 if o.x > AT.x else 1.6, 1, 122.0)
	if up.visible:
		up.position.y = 1.0 + 1.0 - stage.cave.trace(up.position + Vector3.UP, Vector3.DOWN, 3.0)


func forget() -> void:
	t = 0.0
	step = 0
	in_it = false
	_next = 8.0
	_off = 0.0
	_done = false
	_lain = 0.0
	fear = 0.0
	_lamp.power = 1.0
	_glass.rotation = Vector3(0, atan2(-0.55, 1.25), 0)
	var lying: MeshInstance3D = _poses.lying
	lying.visible = true
	lying.position = ITS + Vector3(0, 0.86, 0)
	lying.rotation.y = 0.0
	(_poses.standing as MeshInstance3D).visible = false
