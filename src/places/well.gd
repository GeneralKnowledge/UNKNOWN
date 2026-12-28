class_name Well
extends Node3D
## It goes up. There is somebody at the top of it, holding on with both hands,
## and looking down to see what is in the bottom.

const AT := Vector3(-4, 0, 66)
const SIZE := 25.0
const FACE := 50.0            ## metres up
const LOOK := 6.0             ## seconds of looking before it looks back

var stage: Descent
var fear := 0.0
var _floor := 0.0
var _up := 0.0
var _falling := -1.0
var _done := false
var _him := Node3D.new()
var _throat: MeshInstance3D
var _day: MeshInstance3D
var _breath: Acoustics.Voice
var _glow: Array[Lamp] = []


func setup(p_stage: Descent) -> void:
	stage = p_stage
	_floor = AT.y + 1.0 - stage.cave.trace(AT + Vector3.UP, Vector3.DOWN, 9.0)
	_line_it()
	_put_him_there()
	# People have been up there with candles. As far as anybody can see.
	var flames: Array[Transform3D] = []
	var a := 0.0
	var y := 9.0
	while y < 108.0:
		a += 0.31
		y += 0.24 + y * 0.004
		var out := Vector3(sin(a), 0, cos(a))
		var from := Vector3(AT.x, y, AT.z)
		var d := stage.cave.trace(from, out, 14.0) if y < 34.0 else 8.9
		flames.append(Transform3D(Basis.from_scale(Vector3.ONE * (1.0 + y * 0.03)), from + out * (minf(d, 12.0) - 0.25)))
	Flock.of(stage, self, Flock.card(0.36), Flock.fire(0.0), flames, 999.0, 200.0, 0.0, 30.0)
	for q: Array in [[14.0, 6.0, 22.0], [30.0, 7.0, 26.0]]:
		var l := Lamp.make(Lamp.Kind.STEADY, Color(1.0, 0.62, 0.30), q[1], q[2])
		l.position = Vector3(AT.x, q[0], AT.z)
		add_child(l)
		_glow.append(l)
	var face := Lamp.make(Lamp.Kind.STEADY, Color(1.0, 0.60, 0.34), 42.0, 40.0)
	face.position = Vector3(AT.x, FACE - 16.0, AT.z + 3.0)
	add_child(face)
	_glow.append(face)
	# Behind him it is not dark. It ought to be.
	var day := MeshInstance3D.new()
	var disc := CylinderMesh.new()
	disc.top_radius = 11.0
	disc.bottom_radius = 11.0
	disc.height = 0.1
	disc.radial_segments = 32
	day.mesh = disc
	var pale := StandardMaterial3D.new()
	pale.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	pale.albedo_color = Color(0.55, 0.58, 0.52)
	pale.disable_fog = true
	day.material_override = pale
	day.position = Vector3(AT.x, 132.0, AT.z)
	add_child(day)
	_day = day
	var back := Lamp.make(Lamp.Kind.STEADY, Color(0.75, 0.82, 0.78), 30.0, 60.0)
	back.position = Vector3(AT.x, 100.0, AT.z)
	add_child(back)
	add_child(Shaft.make(Vector3(AT.x + 1.5, 62.0, AT.z + 1.0), Vector3(AT.x, _floor, AT.z), 1.2, 4.2, Color(0.85, 0.80, 0.66), 0.4, null, 0.9, 0.35))
	stage.gore.spill(Vector3(AT.x, _floor, AT.z), 9.0)
	_breath = stage.acoustics.voice("rumble", -10.0)
	_breath.pitch = 0.6
	_breath.pos = Vector3(AT.x, 20.0, AT.z)


## Above where the cave leaves off.
func _line_it() -> void:
	const SIDES := 40
	const RINGS := 46
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var idx := PackedInt32Array()
	for j in RINGS + 1:
		var y := lerpf(33.5, 150.0, pow(float(j) / RINGS, 1.35))
		for i in SIDES:
			var a := TAU * i / SIDES
			var r := 8.75 + 0.55 * sin(a * 3.0 + y * 0.21) * sin(y * 0.33 + a) + 0.35 * sin(a * 7.0 - y * 0.6) + 0.5 * smoothstep(0.6, 1.0, sin(y * 0.55))
			v.append(Vector3(AT.x + sin(a) * r, y, AT.z + cos(a) * r))
			n.append(Vector3(-sin(a), 0, -cos(a)))
	for j in RINGS:
		for i in SIDES:
			var b := (i + 1) % SIDES
			var p := j * SIDES
			idx.append_array([p + i, p + SIDES + i, p + b, p + b, p + SIDES + i, p + SIDES + b])
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = v
	arrays[Mesh.ARRAY_NORMAL] = n
	arrays[Mesh.ARRAY_INDEX] = idx
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	_throat = MeshInstance3D.new()
	_throat.mesh = m
	var rock := Tissue.material("rock")
	_throat.material_override = rock
	_throat.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_throat)


func _put_him_there() -> void:
	add_child(_him)
	_him.position = Vector3(AT.x, FACE, AT.z)
	var skin := Tissue.material("hand")
	for q: Array in [["pale", Color(0.46, 0.40, 0.35)], ["raw", Color(0.36, 0.26, 0.22)], ["bruise", Color(0.30, 0.25, 0.25)], ["wetness", 0.25], ["perfect", 1.0]]:
		skin.set_shader_parameter(q[0], q[1])
	# Head first. The neck is at the bottom of him.
	var body := Transform3D(Basis(Vector3.RIGHT, PI - 0.32) * Basis.from_scale(Vector3.ONE * SIZE), Vector3.ZERO)
	body.origin = -(body.basis * Torso.NECK)
	var limbs := []
	var arm := (Limb.ARM[0] + Limb.ARM[1]) * SIZE * 0.93
	for side: float in [-1.0, 1.0]:
		var shoulder := body * (Torso.SHOULDER * Vector3(side, 1, 1))
		var to := Vector3(signf(shoulder.x) * 8.3, 0, 2.5 * side)
		to.y = shoulder.y - sqrt(maxf(arm * arm - Vector2(to.x - shoulder.x, to.z - shoulder.z).length_squared(), 4.0))
		limbs.append([shoulder, to, Vector3(signf(shoulder.x), 0.2, -0.4).normalized(), true, SIZE, 0.10])
	stage.sanctum._carve_people(_him, [body] as Array[Transform3D], limbs, skin, true)
	for g: GeometryInstance3D in _him.find_children("*", "GeometryInstance3D", true, false):
		g.visibility_range_end = 0.0
		g.custom_aabb = AABB(Vector3(-20, -40, -20), Vector3(40, 80, 40))


func here(p: Vector3) -> bool:
	return Vector2(p.x - AT.x, p.z - AT.z).length() < 10.0


func busy() -> bool:
	return _falling >= 0.0 or _done


func tick(dt: float) -> void:
	var o := stage.observer
	var feet := o.feet()
	var on := here(feet)
	var near := on or Vector2(feet.x - AT.x, feet.z - AT.z).length() < 26.0
	_him.visible = near
	_throat.visible = near
	_day.visible = near
	_breath.level = float(near)
	if not on:
		_up = 0.0
		fear = 0.0
		return
	if _falling >= 0.0:
		_fall(dt)
		return
	var off := Vector2(feet.x - AT.x, feet.z - AT.z).length()
	_up = _up + dt if o.pitch > 0.85 and off < 5.5 else maxf(_up - dt, 0.0)
	fear = clampf(_up / LOOK, 0.0, 1.0)
	# Your feet are not very heavy.
	o.lowered = -0.10 * smoothstep(2.0, LOOK, _up)
	if _up > LOOK and not _done:
		_falling = 0.0
		o.held = true
		stage.rite.climb()


## Which way was down was only ever an agreement.
func _fall(dt: float) -> void:
	_falling += dt
	var o := stage.observer
	var on := clampf(_falling / (Litany.END - 1.0), 0.0, 1.0)
	o.carry(Vector3(AT.x - o.feet().x, 0, AT.z - o.feet().z) * minf(dt * 0.5, 1.0))
	o.lowered = -0.10 - (FACE - 9.0) * pow(on, 2.1)
	o.pitch = lerpf(o.pitch, 1.45, minf(dt * 0.25, 1.0))
	stage.rite.at = o.camera.global_position + Vector3.UP * 3.0
	stage.rite.along = on
	fear = 0.6
	if _falling > Litany.END - 2.6 and not _done:
		_done = true
		stage.finish("up", Color.BLACK, 2.3)


func forget() -> void:
	_up = 0.0
	_done = false
	fear = 0.0
	if _falling >= 0.0:
		stage.observer.lowered = 0.0
		stage.observer.pitch = 0.0
	_falling = -1.0
