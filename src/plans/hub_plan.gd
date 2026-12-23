class_name HubPlan
extends Creature
## A body hung in the middle of any number of legs. It walks on whatever its
## feet are holding: floor, wall and ceiling are not separate modes. It stays
## up only while the planted limbs can carry its weight.

const G := 9.8

var pos: Vector3
var vel := Vector3.ZERO
var frame := Basis.IDENTITY     ## y = away from the surface it clings to
var falling := false
var support := 1.0              ## carrying capacity / weight
var falls := 0
var planted := 0
var hangs := false              ## has not arrived until it is overhead

var _gait := GaitClock.new()
var _sockets: PackedVector3Array = []
var _splay: PackedVector3Array = []   ## rest foot offset in the body frame
var _strength := 0.0
var _weight := 1.0
var _feeler: Limb
var _feeler_time := 0.0
var _tick := 0
var _air := 0.0
var _climb_mood := true
var _climb_timer := 0.0
var _side := Vector3.RIGHT
var _wish := Vector3.ZERO
var _stuck := 0.0

var _surface: MassSurface
var _rest: PackedVector3Array = []
var _cage: PackedVector3Array = []
var _cage_n: PackedVector3Array = []
var _cage_v: PackedVector3Array = []
var _strain: PackedFloat32Array = []


func centre() -> Vector3:
	return pos


func distance_to(q: Vector3) -> float:
	return maxf(pos.distance_to(q) - cfg.body_size, 0.0)


func extent() -> AABB:
	var r := cfg.limb_length * 1.4 + cfg.body_size * 2.0
	return AABB(pos - Vector3.ONE * r, Vector3.ONE * r * 2.0)


func _grow(at: Vector3) -> void:
	pos = cave.to_surface(at - Vector3.UP * cave.dist(at) * 0.5)
	var s := cave.probe(pos + Vector3.UP * 0.2)
	frame = _basis_from_up(Vector3(s.x, s.y, s.z), Vector3.FORWARD)
	pos += frame.y * cfg.ride_height
	var n := cfg.limb_count
	_arrange_torsos()
	for i in n:
		var l := Limb.new()
		var slot := i / torsos.size()
		var arm := slot % 2 == 0 or rng.randf() < (cfg.hands - 0.5) * 2.0
		l.build(i, cfg.limb_joints, cfg.limb_length, cfg.limb_thickness, rng, cfg.limb_variation, arm)
		var t := torsos[i % torsos.size()]
		l.side = signf(Torso.socket(slot).x)
		l.primary = i < cfg.full_ik_limbs
		l.group = i
		var socket := t.at * (Torso.socket(slot) * t.size)
		_sockets.append(socket)
		# Hands and feet go down beyond the joint they hang from, as far as
		# that limb comfortably reaches at this height.
		var out := (Vector3(socket.x, 0, socket.z).normalized() + t.at.basis.x * l.side * 0.5)
		out.y = 0.0
		out = out.normalized()
		var drop := cfg.ride_height + socket.y
		_splay.append(Vector3(socket.x, 0, socket.z) + out * sqrt(maxf(pow(l.length * 0.8, 2.0) - drop * drop, pow(l.length * 0.2, 2.0))))
		l.root = pos + frame * socket
		l.tip = l.root + frame * out * 0.3
		l.target = l.tip
		l.pole = frame.y
		l.state = Limb.REACH
		l.timer = rng.randf() * 0.2
		limbs.append(l)
	_gait.setup(cfg.gait, n)
	for i in n:
		# Born standing.
		if Foothold.find(cave, limbs[i].root, pos + frame * _splay[i] - frame.y * cfg.ride_height, frame.y, limbs[i].length, rng, 5):
			limbs[i].target = Foothold.point
			limbs[i].normal = Foothold.normal
			limbs[i].state = Limb.PLANTED
		limbs[i].solve()
	MassSurface.prepare_cage()
	for u in MassSurface.cage_points:
		_rest.append(u * cfg.body_size * 0.66)
	# Lobes make a trunk, a paunch, a hump: never quite an animal.
	for _k in 5:
		var axis := Vector3(rng.randfn(), rng.randfn() * 0.5, rng.randfn()).normalized()
		var amp := rng.randf_range(-0.30, 0.55) * (0.5 + cfg.asymmetry * 0.6)
		for i in _rest.size():
			_rest[i] *= 1.0 + amp * pow(maxf(MassSurface.cage_points[i].dot(axis), 0.0), 3.0)
	for i in _rest.size():
		_rest[i].y *= 0.72
	_cage.resize(_rest.size())
	_cage_n.resize(_rest.size())
	_cage_v.resize(_rest.size())
	_strain.resize(_rest.size())
	for i in _rest.size():
		_cage[i] = pos + frame * _rest[i]
	for i in range(torsos.size(), faces.size()):
		var f := faces[i]
		# Faces favour the underside and the leading end.
		var best := -INF
		for c in _rest.size():
			var u := MassSurface.cage_points[c]
			var score := rng.randf() * 1.2 - u.y * 0.6 + (-u.z * 0.7 if i % 2 == 0 else 0.0)
			for o in range(torsos.size(), i):
				if faces[o].host == c or MassSurface.cage_points[faces[o].host].distance_to(u) < 0.45:
					score -= 5.0
			if score > best:
				best = score
				f.host = c
		f.scale = rng.randf_range(0.95, 1.2)
		f.roll = rng.randfn() * 1.2


## Trunks joined at the pelvis, like petals. Every other one is on its back.
func _arrange_torsos() -> void:
	var count := maxi(ceili(cfg.limb_count / 4.0), 1)
	var person := cfg.limb_length / Limb.LEG_LENGTH
	for k in count:
		var t := Torso.new()
		t.size = person * rng.randf_range(0.94, 1.06)
		var a := TAU * (k + rng.randf_range(-0.4, 0.4) * cfg.asymmetry) / count
		var rise := rng.randf_range(-0.05, 0.35) * (0.4 + cfg.asymmetry)
		if count > 9:
			# Too many for one ring: heap them.
			a = k * 2.39996
			rise = lerpf(-0.35, 1.2, pow(float(k) / count, 1.4))
		var y := Vector3(cos(a) * cos(rise), sin(rise), sin(a) * cos(rise))
		var chest := Vector3.UP if k % 2 else Vector3.DOWN
		chest = (chest - y * chest.dot(y)).normalized().rotated(y, rng.randfn() * 0.5 * cfg.asymmetry)
		t.at = Transform3D(Basis(y.cross(chest), y, chest), y * (cfg.body_size * 0.36 + 0.30 * t.size))
		torsos.append(t)


func _dress() -> void:
	super()
	_surface = MassSurface.new()
	_surface.setup(rng, _rest, cfg.body_size, 22)
	add_child(_surface)


static func _basis_from_up(up: Vector3, forward: Vector3) -> Basis:
	var x := forward.cross(up)
	if x.length_squared() < 0.0001:
		x = up.cross(Vector3.RIGHT if absf(up.x) < 0.9 else Vector3.FORWARD)
	x = x.normalized()
	# -Z is forward, as everywhere in Godot.
	return Basis(x, up, x.cross(up)).orthonormalized()


func place(at: Vector3) -> void:
	pos = cave.to_surface(at)
	var s := cave.probe(pos + (at - pos).normalized() * 0.3)
	frame = _basis_from_up(Vector3(s.x, s.y, s.z), Vector3.FORWARD)
	pos += frame.y * cfg.ride_height
	vel = Vector3.ZERO
	falling = false
	for i in limbs.size():
		var l := limbs[i]
		l.root = pos + frame * _sockets[i]
		l.state = Limb.REACH
		if Foothold.find(cave, l.root, pos + frame * _splay[i] - frame.y * cfg.ride_height, frame.y, l.length, rng, 5):
			l.target = Foothold.point
			l.normal = Foothold.normal
			l.state = Limb.PLANTED
		l.solve()
	for i in _cage.size():
		_cage[i] = pos + frame * _rest[i]
		_cage_v[i] = Vector3.ZERO
	nav.invalidate()


func _live(dt: float) -> void:
	_tick += 1
	# From the ceiling, being directly above something is having arrived.
	var gap := mind.goal - pos
	var there := gap.length() < 3.0 + cfg.body_size or (Vector2(gap.x, gap.z).length() < 3.0 and cave.sees(pos, mind.goal))
	if hangs:
		there = gap.length() < 1.6 and frame.y.y < -0.3
	mind.tick(dt, pos, there)
	var up := frame.y
	_measure_support(up)
	_choose_direction(dt, up)
	if falling:
		_fall(dt)
	else:
		_walk(dt, up)
	_place_feet(dt)
	distress = move_toward(distress, 0.9 if falling else mind.alert * 0.5, dt * 1.5)


func _measure_support(up: Vector3) -> void:
	planted = 0
	for l in limbs:
		planted += int(l.state == Limb.PLANTED)
	_weight = pow(cfg.body_size, 3.0) + limbs.size() * 0.025
	# Pushing up off a floor is easy. Hanging depends entirely on grip.
	_strength = cfg.grip * pow(cfg.limb_thickness / 0.1, 2.0) * 0.2
	var posture := lerpf(1.0, 3.0, clampf(up.y, 0.0, 1.0))
	support = planted * _strength * posture / _weight
	var was := falling
	if falling:
		falling = not (support > 1.0 and planted >= mini(3, limbs.size()))
	else:
		falling = support < 0.3 or planted == 0
	if falling and not was:
		falls += 1
		_air = 0.0
		if up.y < 0.3:
			# Lost its hold: everything lets go.
			for l in limbs:
				if l.state == Limb.PLANTED:
					l.state = Limb.REACH
					l.timer = rng.randf_range(0.25, 0.8)


func _choose_direction(dt: float, up: Vector3) -> void:
	var dir := nav.steer(pos, mind.goal, dt)
	_climb_timer -= dt
	if _climb_timer <= 0.0:
		_climb_timer = rng.randf_range(4.0, 12.0)
		_climb_mood = rng.randf() < cfg.climbing
		# Nearest wall, for getting off the floor.
		var near := INF
		for k in 8:
			var d := Vector3(cos(k * TAU / 8), 0.0, sin(k * TAU / 8))
			var s := cave.trace(pos, d, 14.0)
			s -= dir.dot(d) * 7.0
			if s < near:
				near = s
				_side = d
	if _climb_mood and mind.drive > 0.0:
		# Head for the rock whose face points down.
		var toward := Vector3.UP * 1.3
		if up.y > 0.55:
			toward = _side * 0.9
		dir = dir + toward * clampf(1.0 + up.y, 0.0, 1.0) * cfg.climbing
	elif up.y < 0.4 and cfg.climbing < 0.95:
		dir += Vector3.DOWN * 0.8
	var flat := dir - up * dir.dot(up)
	if flat.length() < 0.25 and dir.length() > 0.5:
		# The way on is straight through what it stands on: follow it round.
		flat = -frame.z + frame.x * 0.3
	_wish = _wish.lerp(flat.normalized() if flat.length() > 0.05 else Vector3.ZERO, 1.0 - exp(-4.0 * dt))


func _walk(dt: float, up: Vector3) -> void:
	# Feel for the rock under the belly rather than the nearest rock, so a low
	# roof does not confuse it.
	var ride := cfg.ride_height
	var h := cave.trace(pos, -up, ride * 3.0)
	var under := cave.probe(pos - up * minf(h, ride * 1.2) * 0.8)
	var want_up := Vector3(under.x, under.y, under.z)
	for l in limbs:
		if l.state == Limb.PLANTED:
			want_up += l.normal * 1.5 / maxf(planted, 1.0)
	var head_room := cave.trace(pos, up, ride + cfg.body_size)
	if head_room < cfg.body_size * 1.2:
		ride = minf(ride, (h + head_room) * 0.5)
	# Look ahead: rock in the way becomes the next floor.
	var move := _wish
	if move.length() > 0.2:
		var look := cfg.limb_length * 0.7 + cfg.body_size
		var s := cave.trace(pos, move.normalized(), look)
		if s < look:
			var hit := cave.probe(pos + move.normalized() * s)
			want_up += Vector3(hit.x, hit.y, hit.z) * 2.6 * (1.0 - s / look)
			move += up * (1.0 - s / look) * 0.8
	want_up = want_up.normalized()
	var turn := up.angle_to(want_up)
	if turn > 0.001:
		var axis := up.cross(want_up)
		if axis.length_squared() > 1e-6:
			frame = Basis(axis.normalized(), minf(turn, minf(2.4, turn * 5.0) * dt)) * frame
	# Yaw to face travel, slowly: it has no real front.
	var fwd := -frame.z
	var flat := _wish - frame.y * _wish.dot(frame.y)
	if flat.length() > 0.2:
		var yaw := fwd.signed_angle_to(flat, frame.y)
		frame = Basis(frame.y, clampf(yaw, -1.0, 1.0) * dt * 1.2) * frame
	frame = frame.orthonormalized()

	var stance := clampf(1.7 * planted / maxf(limbs.size(), 1.0), 0.15, 1.0)
	var target := move * cfg.speed * mind.drive * stance
	target += frame.y * clampf((ride - h) * 3.5, -3.0, 3.0)
	# Gait shudder: the body dips as groups of feet change over.
	target += frame.y * sin(_gait.clock * TAU * _gait.groups) * 0.12 * mind.drive
	var hold := clampf(support, 0.0, 1.0)
	vel += (target - vel).limit_length(3.0) * minf(9.0 * dt, 1.0) * hold
	vel += Vector3.DOWN * G * (1.0 - hold) * dt
	pos += vel * dt
	_collide(0.0)
	_stuck = _stuck + dt if mind.drive > 0.2 and vel.length() < cfg.speed * 0.08 else 0.0
	if _stuck > 2.5:
		_stuck = 0.0
		_climb_mood = not _climb_mood
		_climb_timer = 4.0
		nav.invalidate()


func _fall(dt: float) -> void:
	_air += dt
	vel += Vector3.DOWN * G * dt
	vel *= 1.0 - 0.05 * dt
	pos += vel * dt
	# Cat-like righting, only as fast as flailing limbs can manage.
	var s := cave.probe(pos)
	var want := Vector3(s.x, s.y, s.z) if s.w < cfg.limb_length else Vector3.UP
	var axis := frame.y.cross(want)
	if axis.length_squared() > 1e-6:
		frame = (Basis(axis.normalized(), minf(frame.y.angle_to(want), 3.2 * dt)) * frame).orthonormalized()
	_collide(0.15 + 0.4 * cfg.collision_response)


func _collide(bounce: float) -> void:
	var r := cfg.body_size * 0.75
	var s := cave.probe(pos)
	if s.w < r:
		var n := Vector3(s.x, s.y, s.z)
		pos += n * (r - s.w)
		var into := vel.dot(n)
		if into < 0.0:
			vel -= n * into * (1.0 + bounce)
			if falling:
				vel *= 0.8
			if into < -2.5:
				struck.emit(pos - n * r, -into)
				distress = minf(distress - into * 0.12, 1.0)
				for i in _cage_v.size():
					_cage_v[i] += n * into * 0.8


func _place_feet(dt: float) -> void:
	var speed := vel.length()
	_gait.tick(dt, speed, cfg.limb_length * 0.4)
	var up := frame.y
	_choose_feeler(dt)
	var n := limbs.size()
	var swinging := 0
	for l in limbs:
		swinging += int(l.state != Limb.PLANTED)
	for i in n:
		var l := limbs[i]
		l.root = pos + frame * _sockets[i]
		var out := frame * _splay[i]
		l.pole = (up + out.normalized() * 0.45).normalized()
		if l == _feeler:
			l.follow_through(dt, up)
			l.curl = lerpf(0.55, 0.2, smoothstep(0.4, 1.0, l.swing_t))
			l.solve()
			continue
		match l.state:
			Limb.PLANTED:
				if not l.primary and (_tick + i) % 3 != 0 and l.root.distance_to(l.target) < l.length:
					l.solve()
					continue
				var ideal := pos + out - up * cfg.ride_height
				var err := l.target.distance_to(ideal)
				var stride := l.length * 0.30
				var over := l.root.distance_to(l.target) > l.length * 0.97
				var neighbour := limbs[(i + 1) % n].state == Limb.SWING or limbs[(i + n - 1) % n].state == Limb.SWING
				var may := _gait.open(l.group) and (not neighbour or n > 24)
				if over or (err > stride and may) or err > stride * 2.0:
					# Keep enough feet on the rock unless this one is being torn off.
					if over or swinging < n * 0.6:
						if _seek(l, _landing(ideal, stride)):
							swinging += 1
						elif over:
							l.state = Limb.REACH
							l.timer = 0.1
							swinging += 1
			Limb.SWING:
				if l.advance_swing(dt, up):
					if l.root.distance_to(l.target) > l.length:
						l.state = Limb.REACH
						l.timer = 0.05
					else:
						stepped.emit(l.target, 0.8)
			_:
				# Nothing to hold. Draw it in, ready, and put it out again when
				# there is something in the right place.
				l.timer -= dt
				l.ease_towards(l.root + (out.normalized() * 0.55 - up * 0.45) * l.length * 0.75, 3.5, dt)
				if l.timer <= 0.0:
					l.timer = 0.08 + rng.randf() * 0.1
					_seek(l, _landing(pos + out - up * cfg.ride_height, l.length * 0.3))
		l.solve()
		l.curl = lerpf(l.curl, 0.12 if l.state == Limb.PLANTED else 0.55, minf(dt * 10.0, 1.0))
		if draw_debug:
			_line(l.root, l.target, Color.GREEN if l.state == Limb.PLANTED else Color.ORANGE_RED)
			if l.state == Limb.PLANTED:
				_line(l.target, l.target + l.normal * 0.4, Color.CYAN)
	if draw_debug:
		_line(pos, pos + _wish * 3.0, Color.YELLOW)
		_line(pos, pos + up * 2.0, Color.DODGER_BLUE)


## A foot is put down where the body is about to be, far enough ahead that it
## can stay there while the whole body passes over it.
func _landing(ideal: Vector3, stride: float) -> Vector3:
	return ideal + vel * cfg.step_time + (vel * 0.3).limit_length(stride * 0.75)


func _seek(l: Limb, ideal: Vector3) -> bool:
	if not Foothold.find(cave, l.root, ideal, frame.y, l.length, rng, 4 if l.primary else 2, 0.22):
		return false
	var hurry := clampf(1.0 - vel.length() * 0.06, 0.5, 1.0)
	l.swing(Foothold.point, Foothold.normal, cfg.step_time * hurry * rng.randf_range(0.85, 1.2),
			cfg.step_height * rng.randf_range(0.7, 1.2))
	return true


## One limb leaves the ground to investigate.
func _choose_feeler(dt: float) -> void:
	_feeler_time -= dt
	if _feeler and (_feeler_time <= 0.0 or falling):
		_feeler.state = Limb.REACH
		_feeler.timer = 0.0
		_feeler = null
		_feeler_time = rng.randf_range(1.0, 6.0) / maxf(cfg.curiosity, 0.05)
	elif _feeler == null and _feeler_time <= 0.0 and not falling and planted > 4 \
			and (mind.state == Mind.LISTEN or mind.state == Mind.INVESTIGATE):
		var best := 0.3
		var d := pos.direction_to(mind.attention)
		for i in limbs.size():
			var s := (frame * _splay[i]).normalized().dot(d)
			if s > best and limbs[i].primary:
				best = s
				_feeler = limbs[i]
		if _feeler:
			_feeler_time = rng.randf_range(2.5, 5.5)
			_plan_touch(_feeler)


## Reach out to one place in the direction of interest and rest there.
func _plan_touch(l: Limb) -> void:
	var d := (l.root.direction_to(mind.attention) + frame.y * 0.25).normalized()
	var to := l.root + d * l.length * 0.85
	var n := frame.y
	if Foothold.find(cave, l.root, to, frame.y, l.length * 0.95, rng, 3, 0.2):
		to = Foothold.point
		n = Foothold.normal
	l.reach(to, n, _feeler_time * 0.4, cfg.step_height * 0.5)


func _draw_body() -> void:
	var dt := 1.0 / 60.0
	var stiff := lerpf(260.0, 50.0, cfg.flexibility)
	var damp := lerpf(16.0, 6.0, cfg.flexibility)
	var breath := 1.0 + 0.025 * sin(Senses.now * 1.9) + 0.02 * sin(Senses.now * 5.3) * distress
	for i in _cage.size():
		var home := pos + frame * (_rest[i] * breath)
		var v := _cage_v[i]
		v += ((home - _cage[i]) * stiff + (vel - v) * damp) * dt
		_cage_v[i] = v
		var p := _cage[i] + v * dt
		var off := p - home
		if off.length() > cfg.body_size * 0.35:
			p = home + off.limit_length(cfg.body_size * 0.35)
		_cage[i] = p
		_strain[i] = off.dot(frame * _rest[i]) / (cfg.body_size * cfg.body_size)
	_cage_normals(_cage, _cage_n)
	_surface.upload(_cage, _cage_n, _strain, extent())
	for k in torsos.size():
		# They ride on the soft middle, and are late when it turns.
		var t := torsos[k]
		var lag := (_cage[k * 7 % _cage.size()] - pos - frame * _rest[k * 7 % _cage.size()]) * 0.5
		_put_torso(k, Transform3D(frame * t.at.basis, pos + frame * t.at.origin + lag), faces[k] if k < faces.size() else null, dt)
	for i in range(torsos.size(), faces.size()):
		var f := faces[i]
		var xf := _face_transform(_cage[f.host], _cage_n[f.host], frame.y, f)
		f.tick(dt, xf, mind.attention, distress)
		f.put(head_view, i, xf)
	status = "falling" if falling else "%s, %d/%d feet planted, holding %.1fx its weight" % [
			Mind.NAMES[mind.state], planted, limbs.size(), support]


static func _face_transform(p: Vector3, n: Vector3, up: Vector3, f: Face) -> Transform3D:
	var y := up - n * up.dot(n)
	y = y.normalized() if y.length_squared() > 0.001 else n.cross(Vector3.RIGHT).normalized()
	y = y.rotated(n, f.roll)
	var b := Basis(y.cross(n), y, n)
	return Transform3D(b * f.scale, p + n * f.scale * 0.015)


static func _cage_normals(p: PackedVector3Array, out: PackedVector3Array) -> void:
	out.fill(Vector3.ZERO)
	var faces_i := MassSurface.cage_faces
	for f in range(0, faces_i.size(), 3):
		var a := faces_i[f]
		var b := faces_i[f + 1]
		var c := faces_i[f + 2]
		var n := (p[c] - p[a]).cross(p[b] - p[a])
		out[a] += n
		out[b] += n
		out[c] += n
	for i in out.size():
		out[i] = out[i].normalized()
