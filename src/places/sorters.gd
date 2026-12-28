class_name Sorters
extends Node3D
## Along one side of sorting. Whoever is next comes out of a hatch, and is passed
## from roller to roller, and is put down on the table, and the table does it.
## It is very good at it. Two people stand by in case it is ever not.

const X := 29.25
const TOP := 1.95             ## how high whoever is on it lies
const HATCH := 105.95
const ROLLS := [105.15, 104.18, 103.21]
const TABLE := 101.45         ## the middle of it
const LONG := 2.3
const PACE := 0.17            ## metres a second
const APART := 3.3
const GRIP := 0.36

var stage: Descent
var hands: ShaderMaterial
var staff: Array[MeshInstance3D] = []
var skin: ShaderMaterial
var _rolls: Array[MeshInstance3D] = []
var _next: Array[MeshInstance3D] = []
var _gone := 0.0
var _slap := 0.0


func setup(p_stage: Descent) -> void:
	stage = p_stage
	var room := AABB(Vector3(26, 0, 88), Vector3(18, 8, 19))
	var w := Works.open(stage, self)
	var flesh := Flock.body()
	for q: Array in [["raw", Color(0.40, 0.28, 0.23)], ["bruise", Color(0.31, 0.24, 0.24)], ["gore", 0.45]]:
		flesh.set_shader_parameter(q[0], q[1])
	# A frame, with an axle for each, and a drip tray that is mostly for show.
	for side: float in [-1.0, 1.0]:
		w.box(w.bench, Vector3(0.10, 0.16, 3.1), w.steel, Vector3(X + side * 1.02, 1.62, 104.2))
		for z: float in [102.8, 104.05, 105.4]:
			w.box(w.bench, Vector3(0.08, 0.60, 0.08), w.steel, Vector3(X + side * 1.02, 1.30, z))
	for z: float in ROLLS:
		w.rod(w.bench, Vector3(X - 1.1, 1.60, z), Vector3(X + 1.1, 1.60, z), 0.045, w.iron)
		var mi := MeshInstance3D.new()
		mi.mesh = BodyForge.roller()
		mi.material_override = flesh
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.position = Vector3(X, 1.60, z)
		mi.rotation.x = _rolls.size() * 0.7
		add_child(mi)
		_rolls.append(mi)
		stage.sight.watch(mi, room)
	# Where they come from.
	w.box(w.bench, Vector3(2.5, 0.25, 0.22), w.steel, Vector3(X, 2.98, HATCH))
	for side: float in [-1.0, 1.0]:
		w.box(w.bench, Vector3(0.22, 1.7, 0.22), w.steel, Vector3(X + side * 1.14, 2.05, HATCH))
	w.box(w.bench, Vector3(2.1, 1.45, 0.06), w.black, Vector3(X, 2.20, HATCH + 0.02))
	w.plate("NEXT", Vector3(X, 2.98, HATCH - 0.13), PI, 0.16, Works.PARTS)
	# The table. Underneath is boxed in.
	var top := MeshInstance3D.new()
	top.mesh = BodyForge.backs()
	top.material_override = flesh
	top.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	top.position = Vector3(X, TOP - 0.13, TABLE)
	add_child(top)
	stage.sight.watch(top, room)
	for side: float in [-1.0, 1.0]:
		w.box(w.bench, Vector3(0.05, 0.84, LONG), w.steel, Vector3(X + side * 0.68, 1.42, TABLE))
		w.box(w.bench, Vector3(0.09, 0.05, LONG + 0.1), w.steel, Vector3(X + side * 0.69, 1.84, TABLE))
		w.box(w.bench, Vector3(1.40, 0.84, 0.05), w.steel, Vector3(X, 1.42, TABLE + side * LONG * 0.5))
	var up: Array[Transform3D] = []
	var held := [[] as Array[Transform3D], [] as Array[Transform3D]]
	var r := RandomNumberGenerator.new()
	r.seed = 77
	for i in 7:
		for k in 3:
			var at := Vector3(X + (k - 1) * 0.50 + r.randf_range(-0.06, 0.06), TOP - 0.10, TABLE + (i - 3) * 0.35 + r.randf_range(-0.08, 0.08))
			if k == 1 and i % 2:
				continue
			var turn := (PI / 2 if k == 0 else (-PI / 2 if k == 2 else 0.0)) + r.randfn() * 0.35
			var one := Transform3D(Basis(Vector3.UP, turn) * Basis(Vector3.RIGHT, r.randf_range(-0.25, 0.1)) * Basis.from_scale(Vector3.ONE * r.randf_range(0.80, 1.08)), at)
			up.append(one)
			if (i + k * 2) % 6 == 1:
				# Two of them have finished with something, and are passing it along.
				held[(i + k) % 2].append(Transform3D(Basis(Vector3.UP, turn) * Basis(Vector3.BACK, PI / 2 + 0.2), one * Vector3(0.28, 0.38, 0.24)))
	hands = Flock.body()
	hands.set_shader_parameter("toils", 1.0)
	hands.set_shader_parameter("gore", 0.6)
	Flock.of(stage, self, BodyForge.reach(), hands, up, 6.0, 30.0, 0.03)
	for k in 2:
		Flock.of(stage, self, BodyForge.limb(k == 0), flesh, held[k], 5.0, 26.0, 0.05)
	for k in 2:
		var mi := MeshInstance3D.new()
		mi.mesh = BodyForge.who("lying")
		mi.name = "Moves%d" % k
		mi.material_override = flesh
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.position.x = X
		add_child(mi)
		_next.append(mi)
		stage.sight.watch(mi, room)
	w.strip(Vector3(X + 0.2, 4.6, 102.6), 0.0, Color(0.92, 0.95, 0.90), 3.0, 7.0)
	skin = Staff.dressed(Staff.PARTS, 0.8)
	staff.append(Staff.one(self, "staff", Vector3(28.05, 1, 102.0), PI / 2, skin))
	staff.append(Staff.one(self, "writes", Vector3(28.0, 1, 100.6), PI / 2 + 0.2, skin))
	staff.append(Staff.one(self, "writes", Vector3(36.6, 1, 104.5), 0.30, skin))
	w.next()
	w.plate("DO NOT HELP THE TABLE", Vector3(27.36, 3.1, 102.4), PI / 2, 0.13)
	Staff.note(w, "Roller 3 pinches. Reported Monday.\nReported Monday.\nReported Monday.", Vector3(28.0, 2.55, HATCH - 0.10), PI)
	Staff.note(w, "Has anyone seen Ellis?\nHis boots are still here.", Vector3(30.72, 2.45, HATCH - 0.10), PI)
	w.close(room)


func here(p: Vector3) -> bool:
	return p.x > 26.0 and p.x < 43.5 and p.z > 88.5 and p.z < 107.0 and p.y > 0.0


func tick(dt: float) -> void:
	var o := stage.observer
	var feet := o.feet()
	if not here(feet):
		return
	_gone += dt * PACE
	for k in _rolls.size():
		_rolls[k].rotation.x -= dt * PACE / GRIP
	for k in _next.size():
		var s := fposmod(_gone + k * APART, APART * _next.size())
		var z := HATCH + 0.95 - s
		# The table takes them. It does not take long.
		var under := smoothstep(TABLE + 0.35, TABLE - 0.75, z)
		_next[k].visible = under < 0.98
		_next[k].position.z = maxf(z, TABLE - 0.75)
		_next[k].position.y = TOP + 0.02 - under * 0.52 + 0.012 * sin(z * 17.0) * (1.0 - under)
	_slap -= dt
	if _slap <= 0.0:
		_slap = randf_range(0.7, 1.9)
		stage.acoustics.play(["palm", "squelch", "palm", "tap"][randi() % 4], Vector3(X, TOP, randf_range(TABLE - 1.0, 105.0)), -20.0, randf_range(0.85, 1.2))
	# It is warm, and it will not be walked through.
	if feet.z > TABLE - LONG * 0.5 - 0.35 and feet.x < X + 1.45 and feet.x > X - 0.2:
		if feet.z < TABLE - LONG * 0.5 - 0.1:
			o.carry(Vector3(0, 0, TABLE - LONG * 0.5 - 0.35 - feet.z))
		else:
			o.carry(Vector3(X + 1.45 - feet.x, 0, 0))
