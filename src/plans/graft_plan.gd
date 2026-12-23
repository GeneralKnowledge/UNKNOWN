class_name GraftPlan
extends Creature
## A body that never finished leaving the wall.
##
## It cannot go anywhere. It heaves with its own breath, strains towards
## whatever it notices, and its limbs reach, claw at the rock beside it, or
## hang. It is only ever as mobile as the flesh it is rooted in allows.

var at: Vector3               ## where it is rooted
var out := Vector3.UP         ## away from the wall
var strain := 0.0             ## how hard it is trying to come loose

var _across: Vector3
var _along: Vector3
var _lean := Vector3.ZERO
var _lean_v := Vector3.ZERO
var _rest: PackedVector3Array = []
var _cage: PackedVector3Array = []
var _cage_v: PackedVector3Array = []
var _cage_n: PackedVector3Array = []
var _stretch: PackedFloat32Array = []
var _held: PackedFloat32Array = []     ## 1 = part of the wall, 0 = free
var _host: PackedInt32Array = []
var _effort := 0.0
var _heave_in := 2.0
var _surface: MassSurface
var _crowd: Crowd


func centre() -> Vector3:
	return at + out * cfg.body_size * 0.4


func distance_to(q: Vector3) -> float:
	return maxf(centre().distance_to(q) - cfg.body_size, 0.0)


func extent() -> AABB:
	var r := cfg.body_size * 2.0 + cfg.limb_length * 1.6
	return AABB(at - Vector3.ONE * r, Vector3.ONE * r * 2.0)


func _grow(from: Vector3) -> void:
	# Root in the nearest wall, for preference one at the height of a person.
	var best := INF
	for k in 12:
		var d := Vector3(cos(k * TAU / 12), 0.15, sin(k * TAU / 12)).normalized()
		var s := cave.trace(from, d, 14.0)
		if s < best:
			best = s
			at = from + d * s
	at = cave.to_surface(at)
	var n := cave.probe(at + (from - at).normalized() * 0.3)
	out = Vector3(n.x, n.y, n.z)
	_across = (Vector3.UP if absf(out.y) < 0.9 else Vector3.RIGHT).cross(out).normalized()
	_along = out.cross(_across)
	MassSurface.prepare_cage()
	var lobes := []
	for _k in 6:
		lobes.append([Vector3(rng.randfn(), rng.randfn(), rng.randfn() * 0.6).normalized(), rng.randf_range(-0.2, 0.6) * (0.4 + cfg.asymmetry)])
	for u in MassSurface.cage_points:
		var r := 1.0
		for l in lobes:
			r += l[1] * pow(maxf(u.dot(l[0]), 0.0), 3.0)
		# Taller than it is deep: something like people, side by side.
		var q := Vector3(u.x * 0.95, u.y * 1.3, u.z * 0.62) * r * cfg.body_size
		_rest.append(q)
		_held.append(smoothstep(0.15, -0.25, u.z))
	_cage.resize(_rest.size())
	_cage_v.resize(_rest.size())
	_cage_n.resize(_rest.size())
	_stretch.resize(_rest.size())
	for i in _rest.size():
		_cage[i] = _home(i)
	HubPlan._cage_normals(_cage, _cage_n)
	var taken := {}
	# As many of them as there was room for, risen as far as the waist.
	for k in clampi(roundi(cfg.body_size * 3.2), 1, 8):
		var t := Torso.new()
		t.host = _pick(taken)
		t.roll = rng.randf_range(-1.6, 1.6) * cfg.asymmetry
		t.size = rng.randf_range(0.94, 1.08)
		t.sink = rng.randf_range(-0.05, 0.22)
		torsos.append(t)
	for i in cfg.limb_count:
		var l := Limb.new()
		l.build(i, cfg.limb_joints + int(rng.randf() < cfg.limb_variation * 0.25), cfg.limb_length, cfg.limb_thickness, _dice("limb", i), cfg.limb_variation,
				i < torsos.size() * 2 or _is_arm(i))
		l.edit(_edit(i), cfg.joint_range)
		_host.append(torsos[i / 2].host if i < torsos.size() * 2 else _pick(taken))
		_socket(i, l)
		l.tip = l.root + _cage_n[_host[i]] * l.length * 0.6
		l.target = l.tip
		l.state = Limb.LIMP
		l.timer = rng.randf_range(0.0, 3.0)
		limbs.append(l)
	for i in range(torsos.size(), faces.size()):
		var f := faces[i]
		f.host = _pick(taken)
		f.scale = rng.randf_range(0.95, 1.2)
		f.roll = rng.randfn() * 0.9


## Where a trunk is now. They lean the way the whole thing leans, and up.
func _torso_at(t: Torso) -> Transform3D:
	var n := _cage_n[t.host]
	var y := (n * 0.75 + Vector3.UP * 0.55 + _lean * 0.7 / cfg.body_size).normalized()
	var chest := (n - y * n.dot(y) + Vector3.DOWN * 0.2)
	chest = (chest - y * chest.dot(y)).normalized().rotated(y, t.roll)
	return Transform3D(Basis(y.cross(chest), y, chest), _cage[t.host] + y * (0.16 - t.sink))


func _socket(i: int, l: Limb) -> void:
	if i < torsos.size() * 2:
		var t := torsos[i / 2]
		l.side = 1.0 if i % 2 == 0 else -1.0
		l.root = _torso_at(t) * (Torso.SHOULDER * Vector3(l.side, 1, 1) * t.size)
	else:
		l.root = _cage[_host[i]] - _cage_n[_host[i]] * 0.05


func _pick(taken: Dictionary) -> int:
	var best := 0
	var score := -INF
	for c in _rest.size():
		if _held[c] > 0.25:
			continue
		var s := rng.randf()
		for o: int in taken:
			if MassSurface.cage_points[o].distance_to(MassSurface.cage_points[c]) < 0.42:
				s -= 1.0
		if s > score:
			score = s
			best = c
	taken[best] = true
	return best


func _home(i: int) -> Vector3:
	var q := _rest[i]
	return at + _across * q.x + _along * q.y + out * (q.z + cfg.body_size * 0.12)


func _dress() -> void:
	super()
	_surface = MassSurface.new()
	_surface.setup(rng, _rest, cfg.body_size, 34)
	add_child(_surface)
	_crowd = Crowd.new()
	_crowd.setup(_rest, roundi(17.0 * cfg.body_size * Quality.current().clutter), rng, cfg.rng_seed, func(u: Vector3) -> bool: return u.z > 0.25)
	add_child(_crowd)


func _live(dt: float) -> void:
	mind.tick(dt, centre(), true)
	var near := mind.attention.distance_to(centre())
	var noticed := mind.alert > 0.05 or mind.state != Mind.WANDER
	# It strains in fits, and gives up.
	_heave_in -= dt
	if _heave_in <= 0.0:
		_heave_in = rng.randf_range(1.2, 5.0) * (0.6 if noticed else 1.6)
		_effort = rng.randf_range(0.5, 1.0) * (1.0 if noticed else 0.4)
		if _effort > 0.75:
			struck.emit(at, 1.2)
	_effort = move_toward(_effort, 0.0, dt * 0.45)
	var want := centre().direction_to(mind.attention) * cfg.body_size * lerpf(0.05, 0.5, _effort) * (1.0 if noticed else 0.3)
	want -= out * minf(want.dot(out), 0.0)
	_lean_v += ((want - _lean) * 34.0 - _lean_v * 5.0) * dt * lerpf(0.5, 1.4, cfg.flexibility)
	_lean += _lean_v * dt
	strain = lerpf(strain, _effort if noticed else _effort * 0.4, 1.0 - exp(-5.0 * dt))
	distress = move_toward(distress, clampf(strain * 0.9 + mind.alert * 0.4 + mind.lit * 0.5, 0.0, 1.0), dt * 1.2)
	_flesh(dt)
	for i in limbs.size():
		_limb(i, limbs[i], near, noticed, dt)


func _flesh(dt: float) -> void:
	var breath := 0.05 * sin(Senses.now * 1.5) + 0.03 * sin(Senses.now * 2.3 + 1.0)
	for i in _rest.size():
		var free := 1.0 - _held[i]
		var u := MassSurface.cage_points[i]
		# Whoever is in there is not all pulling the same way.
		var own := Vector3(sin(Senses.now * 1.1 + u.x * 4.0), sin(Senses.now * 1.4 + u.y * 4.0), cos(Senses.now * 0.9 + u.x * 3.0)) * 0.06 * cfg.body_size
		var home := _home(i) + (_lean + own + (_across * u.x + _along * u.y + out * u.z) * breath * cfg.body_size) * free
		var v := _cage_v[i]
		v += ((home - _cage[i]) * lerpf(200.0, 60.0, cfg.flexibility) - v * 9.0) * dt
		_cage_v[i] = v
		_cage[i] += v * dt
		_stretch[i] = (_cage[i] - _home(i)).length() / cfg.body_size * 0.8
	HubPlan._cage_normals(_cage, _cage_n)


## Its hands have had a long time to learn how far they reach. Each picks one
## thing, goes to it without hurry and stays on it.
func _limb(i: int, l: Limb, near: float, noticed: bool, dt: float) -> void:
	var n := _cage_n[_host[i]]
	_socket(i, l)
	l.pole = (n + Vector3.UP * 0.4).normalized()
	l.timer -= dt
	if l.timer <= 0.0:
		_plan_reach(l, n, near, noticed)
	match l.state:
		Limb.REACH:
			var there := l.follow_through(dt, n)
			l.curl = lerpf(l.curl, 0.15 if not there else 0.5 + 0.2 * strain, minf(dt * 2.0, 1.0))
		Limb.SWING:
			if l.advance_swing(dt, n):
				stepped.emit(l.target, 0.6)
			l.curl = lerpf(l.curl, 0.1, minf(dt * 4.0, 1.0))
		Limb.PLANTED:
			if l.root.distance_to(l.target) > l.length:
				l.state = Limb.LIMP
		_:
			var hang := l.root + (Vector3.DOWN + n * 0.45).normalized() * l.length * 0.82
			var s := cave.probe(hang)
			if s.w < 0.06:
				hang += Vector3(s.x, s.y, s.z) * (0.06 - s.w)
			l.ease_towards(hang, 1.6, dt)
			l.curl = lerpf(l.curl, 0.45, minf(dt * 2.0, 1.0))
	l.solve()
	l.limber(dt, 5.0)
	if draw_debug:
		_line(l.root, l.hand(), Color.VIOLET if l.state == Limb.REACH else Color.GREEN)


func _plan_reach(l: Limb, n: Vector3, near: float, noticed: bool) -> void:
	var toward := l.root.direction_to(mind.attention)
	var slow := rng.randf_range(1.2, 2.2)
	if noticed and toward.dot(n) > 0.0 and rng.randf() < 0.75:
		# Towards whoever it is, all the way if they are close enough.
		var d := (toward + n * 0.35).normalized()
		l.reach(l.root + d * minf(l.length * 0.95, near), -d, slow * (0.5 if near < l.length * 1.5 else 1.0))
		l.timer = slow + rng.randf_range(1.5, 4.0)
	elif rng.randf() < 0.6 and Foothold.find(cave, l.root, l.root + (n * 0.5 - out * 0.8 + _across * rng.randfn() * 0.5 + _along * rng.randfn() * 0.5) * l.length * 0.8, out, l.length, rng, 3, 0.4):
		# Get a hand on the wall and push.
		l.swing(Foothold.point, Foothold.normal, slow * 0.7, 0.2)
		l.timer = slow + rng.randf_range(3.0, 9.0)
	else:
		l.state = Limb.LIMP
		l.timer = rng.randf_range(2.0, 7.0)


func _draw_body() -> void:
	_surface.upload(_cage, _cage_n, _stretch, extent())
	_crowd.upload(_cage, _cage_n, extent(), every_picture)
	for k in torsos.size():
		_put_torso(k, _torso_at(torsos[k]), faces[k] if k < faces.size() else null, 1.0 / 60.0)
	for i in range(torsos.size(), faces.size()):
		var f := faces[i]
		var xf := HubPlan._face_transform(_cage[f.host], _cage_n[f.host], _along, f)
		f.tick(1.0 / 60.0, xf, mind.attention, distress)
		f.put(head_view, i, xf)
	status = "%s, straining at %d%%" % [Mind.NAMES[mind.state], roundi(strain * 100.0)]


func _eye_seat(k: int) -> Transform3D:
	var c := (k * 37 + 11) % _cage.size()
	return Transform3D(_frame(Vector3.UP, _cage_n[c]), _cage[c] + _cage_n[c] * 0.03)
