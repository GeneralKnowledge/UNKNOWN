class_name EngineRoom
extends Node3D
## What it is all for, as far as anybody can tell. It has to be kept going, and it
## has to be kept in time, and that is what the singing is.
##
## Out here is the bottom end of it: rods, and a shaft, and the wheel that is
## walked round by hand so that it never comes to rest on a dead centre. There are
## twelve bars on the wheel. Somebody is off today.

const BANK := Vector3(-14.5, 0, 19.0)   ## the first of the rods, and where the shaft runs
const EACH := 3.3
const MANY := 4
const SHAFT := 7.6            ## metres up
const THROW := 0.80
const ROD := 3.3              ## an arm, from the shoulder to the wrist, at that size
const WHEEL := Vector3(-21.0, 0, 3.5)
const BARS := 12
const GAP := 0
const REACH := 3.15           ## metres from the middle to where they push
const TURN := 0.16            ## radians a second

var stage: Descent
var ending := ""
var going := 1.0              ## 0: it has stopped
var stopped := -1.0           ## seconds
var in_it := -1.0
var _angle := 0.0
var _phase := 0.0
var _floor := 0.0
var _wheel := Node3D.new()
var _axle := Node3D.new()
var _rods: Array[Node3D] = []
var _pistons: Array[Node3D] = []
var _pushers: MultiMesh
var _near: MultiMesh
var _homes: Array[Transform3D] = []
var _turned := 0.0
var _thump: Acoustics.Voice
var _done := false
var _stroke := 0
var _once := false


func setup(p_stage: Descent) -> void:
	stage = p_stage
	var cave := stage.cave
	var w := Works.open(stage, self)
	_floor = w.floor_at(WHEEL + Vector3(0, 3, 0))
	# --- the rods
	var base := INF
	for k in MANY:
		base = minf(base, w.floor_at(BANK + Vector3(k * EACH, 4, 0)))
	var bed := maxf(base, -0.2)
	add_child(_axle)
	_axle.position = Vector3(0, SHAFT, BANK.z)
	var web := []
	for k in MANY:
		var x := BANK.x + k * EACH
		w.next()
		# A steel sleeve, bolted down, and a thigh in it that goes up and down.
		for q: Array in [[0.62, bed - 1.2, bed + 1.9], [0.74, bed + 1.72, bed + 1.9], [0.80, bed - 1.2, bed + 0.12], [0.70, bed + 0.8, bed + 0.95]]:
			w.rod(w.bench, Vector3(x, q[1], BANK.z), Vector3(x, q[2], BANK.z), q[0], w.steel)
		for i in 8:
			var a := TAU * i / 8.0
			w.rod(w.bench, Vector3(x + cos(a) * 0.68, bed + 1.9, BANK.z + sin(a) * 0.68), Vector3(x + cos(a) * 0.68, bed + 1.97, BANK.z + sin(a) * 0.68), 0.045, w.iron)
		w.plate("%d" % (k + 1), Vector3(x, bed + 1.3, BANK.z - 0.66), PI, 0.24, Works.FLUIDS)
		var up := Node3D.new()
		add_child(up)
		_pistons.append(up)
		var bone := MeshInstance3D.new()
		bone.mesh = Works.femur()
		bone.material_override = w.bone
		bone.scale = Vector3(3.4, 2.7, 3.4)
		bone.position = Vector3(0, -2.55, 0)
		up.add_child(bone)
		var arm := Node3D.new()
		add_child(arm)
		_rods.append(arm)
		stage.sanctum._carve_people(arm, [Transform3D(Basis.from_scale(Vector3.ONE * 0.001), Vector3.ZERO)] as Array[Transform3D],
				[[Vector3.ZERO, Vector3(0, -ROD, 0), Vector3(0, 0, -1), true, ROD / 0.545, 0.95]], null, false)
		# The crank: two cheeks and a pin through the shoulder.
		var a := TAU * k / MANY
		var out_ := Vector3(0, cos(a), sin(a))
		for side: float in [-0.42, 0.42]:
			web.append([Vector3(x + side, 0, 0) + out_ * THROW * 0.4, Vector3(0.20, THROW * 1.9, 0.62), Vector3(a, 0, 0)])
		web.append([Vector3(x, 0, 0) + out_ * THROW, Vector3(0.9, 0.24, 0.24), Vector3(a, 0, 0)])
	for k in MANY + 1:
		web.append([Vector3(BANK.x + (k - 0.5) * EACH, 0, 0), Vector3(EACH - 0.84, 0.30, 0.30)])
		web.append([Vector3(BANK.x + (k - 0.5) * EACH, 0, 0), Vector3(EACH - 0.84, 0.30, 0.30), Vector3(PI / 4, 0, 0)])
	var turning := MeshInstance3D.new()
	turning.mesh = Flock.boxes(web)
	turning.material_override = w.steel
	_axle.add_child(turning)
	# What carries it.
	for k in MANY + 1:
		var x := BANK.x + (k - 0.5) * EACH
		w.next()
		var top := cave.trace(Vector3(x, SHAFT, BANK.z), Vector3.UP, 14.0)
		w.box(w.bench, Vector3(0.34, 0.9, 0.9), w.iron, Vector3(x, SHAFT, BANK.z))
		w.box(w.bench, Vector3(0.24, top, 0.42), w.iron, Vector3(x, SHAFT + 0.45 + top * 0.5, BANK.z))
	# A belt, off the end of the shaft. It has been let out twice, and there are the seams.
	w.next()
	var hide := w.paint(Color(0.47, 0.33, 0.25), 0.0, 0.18)
	var from := Vector3(BANK.x - 2.0, SHAFT, BANK.z)
	var to := Vector3(WHEEL.x, SHAFT + 0.6, WHEEL.z)
	for side: float in [-1.0, 1.0]:
		for k in 9:
			var a := from.lerp(to, k / 9.0) + Vector3(0, side * 0.55 - 0.25 * sin(PI * k / 9.0), 0)
			var b := from.lerp(to, (k + 1) / 9.0) + Vector3(0, side * 0.55 - 0.25 * sin(PI * (k + 1) / 9.0), 0)
			var piece := w.box(w.bench, Vector3(0.62, 0.03, a.distance_to(b) + 0.02), hide, (a + b) * 0.5)
			piece.look_at_from_position((a + b) * 0.5, b)
			for s in 6:
				var stitch := w.box(w.bench, Vector3(0.03, 0.045, 0.16), w.black, Vector3.ZERO)
				stitch.transform = piece.transform * Transform3D(Basis.IDENTITY, Vector3(-0.26 + s * 0.104, 0, a.distance_to(b) * 0.5))
	for p: Vector3 in [from, to]:
		w.rod(w.bench, p - Vector3(0.40, 0, 0), p + Vector3(0.40, 0, 0), 0.55, w.iron)
	# --- the wheel
	add_child(_wheel)
	_wheel.position = Vector3(WHEEL.x, _floor, WHEEL.z)
	var hub := []
	var long := SHAFT - _floor + 0.4
	for k in 3:
		hub.append([Vector3(0, long * 0.5, 0), Vector3(0.62, long, 0.62), Vector3(0, k * PI / 6, 0)])
	hub.append([Vector3(0, 1.12, 0), Vector3(1.5, 0.5, 1.5)])
	hub.append([Vector3(0, 1.12, 0), Vector3(1.5, 0.5, 1.5), Vector3(0, PI / 4, 0)])
	hub.append([Vector3(0, long - 0.3, 0), Vector3(1.9, 0.30, 1.9)])
	hub.append([Vector3(0, long - 0.3, 0), Vector3(1.9, 0.30, 1.9), Vector3(0, PI / 4, 0)])
	var post := MeshInstance3D.new()
	post.mesh = Flock.boxes(hub)
	post.material_override = w.iron
	_wheel.add_child(post)
	var bars := MultiMesh.new()
	bars.transform_format = MultiMesh.TRANSFORM_3D
	bars.mesh = Works.femur()
	bars.instance_count = BARS
	for k in BARS:
		var a := TAU * k / BARS
		bars.set_instance_transform(k, Transform3D(Basis(Vector3(-sin(a), 0, cos(a)), Vector3(cos(a), 0, sin(a)), Vector3.UP) * Basis.from_scale(Vector3(1.05, 3.1, 1.05)), Vector3(cos(a) * 0.6, 1.14, sin(a) * 0.6)))
		if k != GAP:
			# Behind the bar, both hands on it, going the way it goes.
			var along := Vector3(-sin(a), 0, cos(a))
			for r: float in ([REACH - 0.95, REACH] if k % 2 else [REACH]):
				_homes.append(Transform3D(Basis(Vector3.UP, atan2(along.x, along.z)), Vector3(cos(a) * r, 0, sin(a) * r) - along * 0.52))
	var spokes := MultiMeshInstance3D.new()
	spokes.multimesh = bars
	spokes.material_override = w.bone
	_wheel.add_child(spokes)
	var cloth := Flock.cloth(1.0)
	cloth.set_shader_parameter("fervour", 0.0)
	_pushers = MultiMesh.new()
	_pushers.transform_format = MultiMesh.TRANSFORM_3D
	_pushers.mesh = MeshForge.pilgrim(true, not Quality.lite())
	_pushers.instance_count = _homes.size()
	var them := MultiMeshInstance3D.new()
	them.multimesh = _pushers
	them.material_override = cloth
	them.extra_cull_margin = 2.0
	_wheel.add_child(them)
	_face(0.0)
	# A worn place in the floor, all the way round.
	w.next()
	for k in 40:
		var a := TAU * k / 40.0
		var p := WHEEL + Vector3(cos(a), 0, sin(a)) * REACH
		p.y = w.floor_at(p + Vector3(0, 2, 0)) + 0.012
		w.box(w.bench, Vector3(0.9, 0.02, 0.55), w.iron, p, Vector3(0, -a, 0))
	# To one side of the way past, and turned to whoever comes in.
	var sign_ := WHEEL + Vector3(2.0, 0, 8.5)
	var turn := -PI * 0.78
	var facing := Basis(Vector3.UP, turn)
	sign_.y = w.floor_at(sign_ + Vector3(0, 2, 0))
	for s: float in [-0.7, 0.7]:
		w.rod(w.bench, sign_ + facing.x * s, sign_ + facing.x * s + Vector3(0, 2.3, 0), 0.035, w.iron)
	w.plate("KEEP IT GOING", sign_ + facing.z * 0.05 + Vector3(0, 2.05, 0), turn, 0.17, Works.FLUIDS)
	w.board("DAYS WITHOUT\nA STOPPAGE", 80, sign_ + facing.z * 0.05 + Vector3(0, 1.25, 0), turn, "and before that")
	w.close(AABB(Vector3(-30, -1, -4), Vector3(32, 16, 26)))
	var box := AABB(Vector3(-28, -1, -4), Vector3(30, 14, 26))
	for n: Node3D in [_axle, _wheel] + _rods + _pistons:
		stage.sight.watch(n, box)
	var lamp := w.strip(Vector3(BANK.x + 5.0, 5.4, BANK.z - 2.6), PI / 2, Color(1.0, 0.78, 0.50), 9.0, 19.0)
	lamp.nerve = 0.2
	if Quality.lite():
		lamp.power = 0.35
		lamp.omni_range = 9.0
	var over := w.strip(Vector3(WHEEL.x + 2.0, 6.8, WHEEL.z - 2.0), 0.3, Color(1.0, 0.80, 0.55), 9.0, 17.0)
	over.nerve = 0.2
	if Quality.lite():
		over.omni_range = 7.0     # a phone pays for every light that reaches a thing
	# Down where the work is, where anybody can see what they are doing.
	for q: Array in [[Vector3(WHEEL.x + 4.6, _floor + 3.6, WHEEL.z - 3.4), 9.0, 13.0], [Vector3(BANK.x + 1.6, 3.4, BANK.z - 4.2), 9.0, 11.0], [Vector3(BANK.x + 8.2, 3.4, BANK.z - 4.2), 9.0, 11.0]]:
		var l := Lamp.make(Lamp.Kind.STEADY, Color(1.0, 0.74, 0.44), q[1], q[2])
		l.position = q[0]
		l.nerve = 0.2
		l.plain = Quality.lite()
		add_child(l)
		var n := w.next(q[0])
		w.box(n, Vector3(0.34, 0.24, 0.34), w.iron, Vector3(0, 0.1, 0))
		w.rod(n, Vector3(0, 0.2, 0), Vector3(0, 9.0, 0), 0.02, w.iron)
	w.combine()
	_thump = stage.acoustics.voice("rumble", -9.0)
	_thump.pitch = 0.8
	_thump.pos = BANK + Vector3(5, 3, 0)


func here(p: Vector3) -> bool:
	return Vector2(p.x + 12.0, p.z - 6.0).length() < 24.0


func busy() -> bool:
	return stopped >= 0.0 or in_it >= 0.0


## Where the gap is just now, on the floor.
func gap() -> Vector3:
	var a := -_angle + TAU * GAP / BARS
	var along := Vector3(-sin(a), 0, cos(a))
	return Vector3(WHEEL.x, _floor, WHEEL.z) + Vector3(cos(a), 0, sin(a)) * REACH - along * 0.5


func tick(dt: float) -> void:
	var o := stage.observer
	var feet := o.feet()
	var near := here(feet)
	_thump.level = float(near) * going
	if not near and feet.distance_to(WHEEL) > 60.0:
		return
	_phase += dt * 1.15 * going
	_angle += dt * TURN * going * -1.0
	_wheel.rotation.y = _angle
	_axle.rotation.x = _phase
	for k in MANY:
		var a := TAU * k / MANY + _phase
		var pin := Vector3(BANK.x + k * EACH, SHAFT + cos(a) * THROW, BANK.z + sin(a) * THROW)
		var foot := Vector3(pin.x, pin.y - sqrt(ROD * ROD - pow(pin.z - BANK.z, 2.0)), BANK.z)
		_pistons[k].position = foot
		_rods[k].position = pin
		_rods[k].rotation.x = -atan2(foot.z - pin.z, -(foot.y - pin.y))
	if near and int(_phase / (TAU / MANY)) != _stroke:
		_stroke = int(_phase / (TAU / MANY))
		stage.acoustics.play("thud", BANK + Vector3((_stroke % MANY) * EACH, 2, 0), -17.0, 0.55)
	if not near or _done:
		return
	var off := ((feet - gap()) * Vector3(1, 0, 1)).length()
	if in_it >= 0.0:
		_push(dt)
		return
	if stopped < 0.0:
		if off < 1.7 and not stage.hollow.moving and stage.hollow.in_line() == null:
			# All of it, at once: the rods, the wheel, the song.
			stopped = 0.0
			stage.acoustics.play("thud", BANK + Vector3(5, 2, 0), 0.0, 0.4)
			stage.rite.hush()
		return
	stopped += dt
	going = maxf(going - dt * 2.5, 0.0)
	stage.chant.hush = minf(stage.chant.hush + dt * 1.5, 1.0)
	_turned = smoothstep(0.8, 2.2, stopped)
	_face(_turned)
	o.fear = clampf(stopped * 0.15, 0.0, 0.7)
	if off < 0.75 and stopped > 2.0:
		in_it = 0.0
		o.held = true
	elif off > 7.0:
		# Somebody else will have to be found.
		_let_go(dt)


## They all look round, one at a time, and it is not at you. It is at the gap.
func _face(much: float) -> void:
	for i in _homes.size():
		var t := _homes[i]
		if much > 0.0:
			var to := _wheel.global_transform.affine_inverse() * (stage.observer.feet() if in_it < 0.0 else gap())
			var at := t.origin
			var late := clampf(much * 2.0 - fposmod(i * 0.618, 1.0), 0.0, 1.0)
			t.basis = Basis(Vector3.UP, lerp_angle(t.basis.get_euler().y, atan2(to.x - at.x, to.z - at.z), late))
		_pushers.set_instance_transform(i, t)


func _let_go(dt: float) -> void:
	_turned = maxf(_turned - dt, 0.0)
	_face(_turned)
	if _turned <= 0.0:
		stopped = -1.0
		going = 1.0
		stage.chant.hush = 0.0
		stage.rite.relent()


## Your hands know where it goes.
func _push(dt: float) -> void:
	var o := stage.observer
	in_it += dt
	if in_it > 1.6:
		going = minf(going + dt * 0.25, 1.0)
		stage.chant.hush = maxf(stage.chant.hush - dt * 0.3, 0.0)
		if not _once:
			_once = true
			stage.acoustics.play("thud", BANK + Vector3(5, 2, 0), -4.0, 0.4)
	_turned = clampf(1.6 - in_it, 0.0, 1.0)
	_face(_turned)
	var to := gap() - o.feet()
	o.carry(to * Vector3(1, 0, 1) * minf(dt * 6.0, 1.0))
	var a := -_angle + TAU * GAP / BARS
	var along := Vector3(-sin(a), 0, cos(a))
	o.yaw = lerp_angle(o.yaw, atan2(-along.x, -along.z), minf(dt * 1.6, 1.0))
	o.pitch = lerpf(o.pitch, -0.12, minf(dt, 1.0))
	o.fear = maxf(0.4 - in_it * 0.05, 0.0)
	if in_it > 15.0:
		_done = true
		stage.finish("stoppage", Color.BLACK, 6.0)


func forget() -> void:
	ending = ""
	stopped = -1.0
	in_it = -1.0
	going = 1.0
	_done = false
	_once = false
	_turned = 0.0
	stage.chant.hush = 0.0
	_face(0.0)
