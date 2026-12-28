class_name Bleeding
extends Node3D
## The first thing that is done. They come in at the far end by the feet, they go
## the length of the hall along a rail, and what is in them goes down the gutter
## to where it is wanted.
##
## There is a row of people at work, and a place in the row.

const FLOOR := 1.0
const RAILS := [-56.6, -50.4]  ## x of them
const FROM := -1.0             ## z of either end
const TO := 26.0
const HIGH := 6.15
const APART := 1.35            ## metres from one to the next
const ROW := -55.35            ## x of where they stand
const PLACE := Vector3(ROW, FLOOR, 11.0)
const DAY := 46.0              ## seconds

var stage: Descent
var ending := ""
var _rows: Array[Node3D] = []
var _gone := 0.0               ## metres the rail has run
var _pace := 0.16
var _stood := 0.0
var _day := -1.0
var _staff: ShaderMaterial
var porter := Staff.Porter.new()
var hands: Array[MeshInstance3D] = []
var _count: Label3D
var _clock: Node3D
var _lamps: Array[Lamp] = []
var _drip := 0.0
var staff: Array[Flock] = []
var _wrong: MeshInstance3D     ## the one with their back to it


func setup(p_stage: Descent) -> void:
	stage = p_stage
	var room := AABB(Vector3(-60, 0, -2), Vector3(13, 7.4, 29))
	var w := Works.open(stage, self)
	var r := RandomNumberGenerator.new()
	r.seed = 6
	# The rails: somebody's back, and then somebody else's.
	var spine: Array[Transform3D] = []
	for x: float in RAILS:
		var z := FROM
		while z < TO:
			spine.append(Transform3D(Basis(Vector3(-1, 0, 0), Vector3(0, 0, 1), Vector3(0, 1, 0)), Vector3(x, HIGH - 0.12, z)))
			z += 0.145
		w.rod(w.bench, Vector3(x, HIGH - 0.02, FROM), Vector3(x, HIGH - 0.02, TO), 0.035, w.iron)
		for k in 8:
			w.box(w.bench, Vector3(0.06, 0.5, 0.10), w.iron, Vector3(x, HIGH + 0.12, FROM + 1.0 + k * 3.6))
	Flock.of(stage, self, Works.spine(), w.bone, spine, 99.0, 34.0, 0.0)
	var link := [[Vector3(0, 0.30, 0), Vector3(0.022, 1.05, 0.05)], [Vector3(0, -0.02, 0), Vector3(0.30, 0.035, 0.035)], [Vector3(0, 0.83, 0), Vector3(0.10, 0.12, 0.14)]]
	for k in RAILS.size():
		var x: float = RAILS[k]
		w.next()
		w.trough(Vector3(x, FLOOR, FROM + 0.05), TO - FROM - 0.1, 0.95)
		w.pipe([Vector3(x + (0.85 if k else -0.85), 3.6, TO - 0.1), Vector3(x + (0.85 if k else -0.85), 3.6, FROM + 0.2), Vector3(x + (0.85 if k else -0.85), FLOOR + 0.3, FROM + 0.2)], 0.10)
		var row := Node3D.new()
		add_child(row)
		_rows.append(row)
		var hung: Array[Transform3D] = []
		var z := FROM
		while z < TO + APART:
			hung.append(Transform3D(Basis(Vector3.UP, r.randf_range(-0.5, 0.5) + (PI / 2 if k == 0 else -PI / 2)), Vector3(x, HIGH - 1.02, z)))
			z += APART
		# They come and go through a slot at each end, so the row can be as long as it likes.
		for q: Array in [[BodyForge.who("hung"), Flock.body(""), 0.03], [Flock.boxes(link), w.iron, 0.0]]:
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.mesh = MeshForge.far(q[0], q[2]) if q[2] > 0.0 else q[0]
			mm.instance_count = hung.size()
			for i in hung.size():
				mm.set_instance_transform(i, hung[i])
			var mi := MultiMeshInstance3D.new()
			mi.multimesh = mm
			mi.material_override = q[1]
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			mi.extra_cull_margin = 2.0
			row.add_child(mi)
		for end: float in [FROM, TO]:
			w.box(w.bench, Vector3(1.5, 3.4, 0.5), w.steel, Vector3(x, 5.05, end))
			w.box(w.bench, Vector3(1.1, 3.0, 0.54), w.black, Vector3(x, 4.95, end))
		stage.gore.spill(Vector3(x, FLOOR, 12.5), 4.2)
	# A way across, for whoever is going east.
	w.next()
	w.grating(Vector3(-51.2, FLOOR + 0.27, 4.6), Vector2(1.6, 4.4))
	# The day's work, as the two departments see it.
	w.board("LITRES", 74, Vector3(-53.5, 4.6, FROM + 0.12), 0.0, "of 74")
	_count = w.get_child(-1)
	w.plate("FLUIDS\nBLEEDING", Vector3(-53.5, 5.65, FROM + 0.10), 0.0, 0.24, Works.FLUIDS)
	w.plate("PLEASE WALK ON THE LEFT", Vector3(-53.5, 5.5, TO - 0.10), PI, 0.17)
	w.plate("ENGINE", Vector3(-47.92, 4.3, 7.0), -PI / 2, 0.22, Works.FLUIDS)
	w.plate("MAIN  /  HOPPER  /  BOILER", Vector3(-56.2, 4.25, FROM + 0.10), 0.0, 0.13, Works.FLUIDS)
	w.plate("NO GAPS IN THE LINE", Vector3(-59.06, 3.1, 11.0), PI / 2, 0.15)
	for z: float in [3.0, 20.5]:
		w.gauge(Vector3(-59.05, 2.75, z), PI / 2, 0.62, 0.20)
		w.valve(Vector3(-57.45, 3.6, z + 1.0), Vector3.RIGHT)
	# The row. Everybody has a square, and every square has a number.
	var at: Array[Transform3D] = []
	for k in 11:
		var z := 1.6 + k * 2.0 - 0.6
		var here := Vector3(ROW, FLOOR + 0.012, z)
		if absf(z - PLACE.z) < 0.3:
			here.z = PLACE.z
		for q: Array in [[0.40, 0.0, 0.05, 0.85], [-0.40, 0.0, 0.05, 0.85], [0.0, 0.40, 0.85, 0.05], [0.0, -0.40, 0.85, 0.05]]:
			w.box(w.bench, Vector3(q[2], 0.012, q[3]), w.paint(Color(0.42, 0.33, 0.05), 0.0, Works.CLEAN), here + Vector3(q[0], 0, q[1]))
		w.letter("%d" % (k + 1), here + Vector3(0.62, 0.012, 0), PI / 2, 0.22, Color(0.42, 0.33, 0.05), -PI / 2)
		if k == 7:
			_wrong = MeshInstance3D.new()
			_wrong.position = Vector3(ROW, FLOOR, here.z)
		elif here.z != PLACE.z:
			at.append(Transform3D(Basis(Vector3.UP, -PI / 2 + r.randf_range(-0.1, 0.1)), Vector3(ROW, FLOOR, here.z)))
	_staff = Staff.dressed(Staff.FLUIDS, 1.0)
	staff.append(Flock.of(stage, self, BodyForge.who("staff"), _staff, at, 9.0, 40.0, 0.04))
	_wrong.mesh = BodyForge.who("staff")
	_wrong.visibility_range_end = 40.0
	_wrong.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_wrong)
	mistake(false)
	hands.append(Staff.one(self, "mops", Vector3(-52.6, FLOOR, 21.2), 2.4, _staff))
	add_child(porter)
	porter.setup(stage, Staff.FLUIDS, [Vector3(-52.0, FLOOR, 18.6), Vector3(-52.0, FLOOR, 6.6)])
	Staff.note(w, "Quota is %d from today.\nNo, we don't know why." % Expected.NUMBER, Vector3(-55.55, 2.66, TO - 0.09), PI)
	Staff.note(w, "Please rinse the gutter after you.\nSome of us have to walk in it.\n     - Days", Vector3(-56.4, 2.45, TO - 0.09), PI)
	Staff.note(w, "Days: it WAS rinsed.\n     - Nights", Vector3(-55.5, 2.42, TO - 0.09), PI)
	_clock = Node3D.new()
	_clock.position = Vector3(-53.5, 3.65, FROM + 0.14)
	add_child(_clock)
	w.gauge(Vector3(-53.5, 3.65, FROM + 0.12), 0.0, 0.0, 0.26)
	for q: Array in [[0.20, 0.018], [0.13, 0.03]]:
		var hand := Node3D.new()
		var mi := MeshInstance3D.new()
		mi.mesh = Flock.boxes([[Vector3(0, float(q[0]) * 0.5, 0.06), Vector3(q[1], q[0], 0.008)]])
		mi.material_override = w.black
		hand.add_child(mi)
		_clock.add_child(hand)
	for z: float in [2.5, 9.5, 16.5, 23.0]:
		_lamps.append(w.strip(Vector3(-53.5, 6.1, z), 0.0, Color(0.86, 0.95, 0.90), 3.4, 11.0))
	w.close(room)
	for n: Node3D in _rows:
		stage.sight.watch(n, room)



## One of them is facing the other way. The rest have not said anything.
func mistake(on: bool) -> void:
	_wrong.rotation.y = PI / 2 if on else -PI / 2
	_wrong.material_override = Staff.dressed(Staff.FLUIDS, 0.0 if on else 1.0)


func here(p: Vector3) -> bool:
	return p.x > -60.0 and p.x < -47.0 and p.z > -2.0 and p.z < 27.0 and p.y > 0.0


func busy() -> bool:
	return _day >= 0.0 or _stood > 1.5


func tick(dt: float) -> void:
	_gone += _pace * dt
	for n in _rows:
		n.position.z = -fposmod(_gone, APART)
	var o := stage.observer
	var feet := o.feet()
	if not here(feet):
		_stood = 0.0
		return
	porter.tick(dt)
	_drip -= dt * _pace * 6.0
	if _drip <= 0.0:
		_drip = randf_range(0.3, 1.1)
		var p := Vector3(RAILS[randi() % 2], HIGH - 3.0, feet.z + randf_range(-5.0, 4.0))
		stage.drips.drop(p, Vector3(p.x, FLOOR + 0.16, p.z), true)
		if randf() < 0.4:
			stage.acoustics.play("drip", Vector3(p.x, FLOOR, p.z), -16.0, randf_range(0.6, 0.9))
		if randf() < 0.12:
			stage.acoustics.play("creak", Vector3(p.x, HIGH, p.z), -22.0, randf_range(1.2, 1.5))
	if _day >= 0.0:
		_work(dt)
		return
	# Nobody asks. It is only that the place is empty, and then it is not.
	if ((feet - PLACE) * Vector3(1, 0, 1)).length() < 0.62:
		_stood += dt
		o.fear = clampf(_stood / 6.0, 0.0, 0.5)
		if _stood > 3.5:
			_day = 0.0
			o.held = true
			stage.acoustics.play("switch", Vector3(-53.5, 4, FROM), -4.0, 0.6)
	else:
		_stood = 0.0


## A day of it. It goes quickly, which is the worst that can be said of it.
func _work(dt: float) -> void:
	var o := stage.observer
	_day += dt
	var on := clampf(_day / DAY, 0.0, 1.0)
	var fast := smoothstep(0.0, 0.18, on) * smoothstep(1.0, 0.86, on)
	# Never quicker than two of them a second.
	_pace = lerpf(0.16, 2.2, fast)
	o.yaw = lerp_angle(o.yaw, PI / 2 + 0.10 * sin(_day * 0.4), dt * 1.2)
	o.pitch = lerpf(o.pitch, 0.05 - 0.10 * fast, dt * 0.8)
	var off := (PLACE - o.feet()) * Vector3(1, 0, 1)
	o.carry(off * minf(dt * 2.0, 1.0) + Vector3(0, 0, sin(_day * 5.0) * 0.004 * fast))
	o.fear = 0.0
	_staff.set_shader_parameter("toils", 1.0 + 0.7 * fast)
	var hours := 6.0 + 24.0 * smoothstep(0.02, 0.96, on)
	_clock.get_child(0).rotation.z = -TAU * hours
	_clock.get_child(1).rotation.z = -TAU * hours / 12.0
	_count.text = "%d   of 74" % clampi(int(74.0 * smoothstep(0.02, 0.96, on)), 0, 74)
	# Evening, and then the night shift. Slowly: nothing here blinks.
	var night := smoothstep(0.35, 0.55, on) * smoothstep(0.95, 0.75, on)
	for l in _lamps:
		l.power = lerpf(1.0, 0.30, night)
		l.light_color = Color(0.86, 0.95, 0.90).lerp(Color(1.0, 0.55, 0.28), night)
	if fmod(_day, lerpf(0.9, 0.42, fast)) < dt:
		stage.acoustics.play(["drip", "creak", "boot"][randi() % 3], PLACE + Vector3(-1.2, randf_range(0, 3), randf_range(-3, 3)), -20.0, randf_range(0.8, 1.2))
	if _day > DAY and ending == "":
		ending = "shift"
		stage.acoustics.play("switch", Vector3(-53.5, 4, FROM), -4.0, 0.6)
		stage.finish("shift", Color.BLACK, 5.0)


func forget() -> void:
	ending = ""
	_day = -1.0
	_stood = 0.0
	_pace = 0.16
	_count.text = "74   of 74"
	_staff.set_shader_parameter("toils", 1.0)
	for l in _lamps:
		l.power = 1.0
		l.light_color = Color(0.86, 0.95, 0.90)
