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
var low := 0.0                  ## 1 = lying on its belly
var want_low := 0.0
var climb_will := -1.0          ## 0..1 overrules its own liking for walls
var com := Vector3.ZERO         ## with everything that hangs off it
var balance := 1.0              ## 1 = weight over the middle of its feet, 0 = at the edge of them
var feeding := Vector3.INF      ## what it is eating
var _over := Vector3.ZERO       ## which way it is overbalancing
var _leaning := Vector3.ZERO    ## towards the edge of its feet, longer the nearer it is
var _tether := 1.0              ## 0 = held back by feet that cannot be spared yet
var _lead_off := 0.0
var _due: PackedFloat32Array = []   ## how much each foot wants to move, see _take_turns
var _feeders: Array[Limb] = []
var _stuck := 0.0

var _surface: MassSurface
var _rest: PackedVector3Array = []
var _cage: PackedVector3Array = []
var _cage_n: PackedVector3Array = []
var _cage_v: PackedVector3Array = []
var _strain: PackedFloat32Array = []


func jolt(_at: Vector3, push: Vector3) -> void:
	vel += push * 0.6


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
		if cfg.heritable:
			slot = i % 4
		var dice := _dice("limb", i)
		var arm := slot % 2 == 0 or dice.randf() < (cfg.hands - 0.5) * 2.0
		if cfg.heritable and cfg.hands < 0.5 and arm:
			arm = dice.randf() < cfg.hands * 2.0
		var e := _edit(i)
		l.build(i, e.get("joints", cfg.limb_joints), cfg.limb_length, cfg.limb_thickness, dice, cfg.limb_variation, e.get("arm", arm))
		l.edit(e, cfg.joint_range)
		var t := torsos[i / 4 if cfg.heritable else i % torsos.size()]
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
	var lumps := _dice("lobes", 0)
	for _k in 5:
		var axis := Vector3(lumps.randfn(), lumps.randfn() * 0.5, lumps.randfn()).normalized()
		var amp := lumps.randf_range(-0.30, 0.55) * (0.5 + cfg.asymmetry * 0.6)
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
		var rng := _dice("face", i)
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
		var rng := _dice("torso", k)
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
	_surface.setup(_dice("skin", 0), _rest, cfg.body_size, 22)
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
	var over := climb_will < 0.0 or gap.y < 0.0
	var there := gap.length() < (3.0 if climb_will < 0.0 else 1.0) + cfg.body_size or (over and Vector2(gap.x, gap.z).length() < 3.0 and cave.sees(pos, mind.goal))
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
	var held := 0.0
	for l in limbs:
		if l.state == Limb.PLANTED:
			planted += 1
			held += l.power
	_weight = pow(cfg.body_size, 3.0) * cfg.density + limbs.size() * 0.025
	for t in tails:
		_weight += t.weight()
	# Pushing up off a floor is easy. Hanging depends entirely on grip.
	_strength = cfg.grip * cfg.strength * pow(cfg.limb_thickness / 0.1, 2.0) * 0.2
	var posture := lerpf(1.0, 3.0, clampf(up.y, 0.0, 1.0))
	support = held * _strength * posture / _weight * _measure_balance(up)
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


## Where the weight is, against where the feet are. Bodies that hang evenly
## among their legs never notice. A long tail, legs all on one side or one leg
## much longer than the rest do: it leans, it slows, and in the end it goes over.
func _measure_balance(up: Vector3) -> float:
	com = pos
	var sum := pow(cfg.body_size, 3.0) * cfg.density + 0.001
	com *= sum
	for l in limbs:
		var w := 0.025 * l.power * l.length / 0.8
		com += l.joints[1] * w if l.primary else l.root * w
		sum += w
	for t in tails:
		com += t.middle() * t.weight()
		sum += t.weight()
	com /= sum
	var feet := Vector3.ZERO
	var share := 0.0
	for l in limbs:
		if l.state == Limb.PLANTED:
			feet += l.target * l.power
			share += l.power
	if share <= 0.0:
		balance = 0.0
		return 1.0
	feet /= share
	var off := com - feet
	off -= up * off.dot(up)
	# In step it is always a little ahead of its feet. That is walking, not falling.
	if vel.length() > 0.05:
		var along := vel.normalized()
		_lead_off = lerpf(_lead_off, clampf(off.dot(along), 0.0, cfg.limb_length * 0.3), 0.05)
		off -= along * _lead_off
	# How far the feet reach on the side it is leaning towards.
	var way := off.normalized()
	var rim := 0.05
	for l in limbs:
		if l.state == Limb.PLANTED:
			rim = maxf(rim, (l.target - feet).dot(way))
	balance = lerpf(balance, clampf(1.0 - off.length() / rim, -1.0, 1.0), 0.04)
	_leaning = way * clampf(1.0 - balance, 0.0, 1.5)
	var worry := clampf(0.12 - balance, 0.0, 1.0) if cfg.heritable else 0.0
	_over = way * worry
	return 1.0 - worry


func _head_mount() -> Transform3D:
	return Transform3D(frame, pos - frame.z * cfg.body_size * 0.55)


func _tail_mount() -> Transform3D:
	return Transform3D(frame.rotated(frame.y, PI), pos + frame.z * cfg.body_size * 0.45)


func _eye_seat(k: int) -> Transform3D:
	var c := (k * 37 + 11) % _cage.size()
	var n := _cage_n[c]
	return Transform3D(_frame(frame.y, n), _cage[c] + n * cfg.body_size * 0.03) if n.length_squared() > 0.5 else Transform3D(Basis.IDENTITY, _cage[c])


func _climbing() -> float:
	return cfg.climbing if climb_will < 0.0 else climb_will


func _choose_direction(dt: float, up: Vector3) -> void:
	var dir := nav.steer(pos, mind.goal, dt)
	_climb_timer -= dt
	if _climb_timer <= 0.0:
		_climb_timer = rng.randf_range(4.0, 12.0)
		_climb_mood = rng.randf() < _climbing()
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
		if climb_will >= 0.0:
			# Told where to climb, it goes up on the side that leads there.
			var there := mind.goal - pos
			there.y = 0.0
			toward = there.normalized() * 0.9 if up.y > 0.55 and there.length() > 0.5 else Vector3.UP * 0.3
		elif up.y > 0.55:
			toward = _side * 0.9
		dir = dir + toward * clampf(1.0 + up.y, 0.0, 1.0) * _climbing()
	elif up.y < 0.4 and _climbing() < 0.95:
		dir += Vector3.DOWN * 0.8
	var flat := dir - up * dir.dot(up)
	if flat.length() < 0.25 and dir.length() > 0.5:
		# The way on is straight through what it stands on: follow it round.
		flat = -frame.z + frame.x * 0.3
	_wish = _wish.lerp(flat.normalized() if flat.length() > 0.05 else Vector3.ZERO, 1.0 - exp(-4.0 * dt))


func _walk(dt: float, up: Vector3) -> void:
	# Feel for the rock under the belly rather than the nearest rock, so a low
	# roof does not confuse it.
	low = move_toward(low, want_low, dt * 0.7)
	var ride := lerpf(cfg.ride_height, minf(cfg.ride_height, cfg.body_size * 0.62), low)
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
		frame = Basis(frame.y, clampf(yaw, -1.0, 1.0) * dt * 1.2 * agility()) * frame
	if _over != Vector3.ZERO:
		var tip := frame.y.cross(_over)
		if tip.length_squared() > 1e-6:
			frame = Basis(tip.normalized(), minf(tip.length(), 1.0) * 1.1 * dt) * frame
	frame = frame.orthonormalized()

	var stance := clampf(1.7 * planted / maxf(limbs.size(), 1.0), 0.15, 1.0)
	var target := move * cfg.speed * mind.drive * (stance if not cfg.heritable else _tether) * (1.0 - _over.length() * 0.7)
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


## How readily it comes round. Weight held far out has to be swung.
func agility() -> float:
	var swing := maxf(cfg.density, 0.2)
	for t in tails:
		swing += t.length * t.weight() * 2.0
	return clampf(1.0 / sqrt(swing), 0.25, 1.6)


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


## With few legs, who may lift is a decision: never more at once than the rest
## can carry, the one that is furthest behind first. If none can be spared the
## body waits for them. This is where an odd number of legs, or one far longer
## than the others, turns into a way of walking.
func _take_turns(up: Vector3) -> void:
	var n := limbs.size()
	_due.resize(n)
	_due.fill(0.0)
	var strain := 0.0
	var wants := []
	for i in n:
		var l := limbs[i]
		if l.state != Limb.PLANTED or l in _feeders:
			continue
		var root := pos + frame * _sockets[i]
		var err := l.target.distance_to(pos + frame * _splay[i] - up * cfg.ride_height) / (l.length * 0.30)
		var pulled := root.distance_to(l.target) / l.length
		strain = maxf(strain, pulled)
		if err > 0.7 or pulled > 0.93:
			# Its own beat in the gait counts for something, being late for more.
			var beat := 0.6 if _gait.open(l.group) else 0.0
			# The ones it is leaning on stay down.
			var leant := maxf((l.target - com).normalized().dot(_leaning), 0.0)
			wants.append([err + pulled + beat - leant * 1.4, i])
	var carry := _strength * lerpf(1.0, 3.0, clampf(up.y, 0.0, 1.0))
	var need := clampi(ceili(_weight * 1.3 / maxf(carry, 0.001)), mini(3, maxi(n - 1, 1)), maxi(n - 1, 1))
	need = maxi(need, ceili(n * [0.45, 0.65, 0.55, 0.3][cfg.gait]))
	var spare := planted - need
	wants.sort_custom(func(a: Array, b: Array) -> bool: return a[0] > b[0])
	for k in clampi(spare, 0, wants.size()):
		_due[wants[k][1]] = 1.0
	_tether = lerpf(_tether, clampf((1.03 - strain) / 0.08, 0.1, 1.0) * clampf(balance * 2.5 + 0.35, 0.15, 1.0), 0.25)


func _place_feet(dt: float) -> void:
	var speed := vel.length()
	_gait.tick(dt, speed, cfg.limb_length * 0.4)
	var up := frame.y
	_choose_feeler(dt)
	var n := limbs.size()
	var swinging := 0
	for l in limbs:
		swinging += int(l.state != Limb.PLANTED)
	if cfg.heritable:
		_take_turns(up)
	for i in n:
		var l := limbs[i]
		l.root = pos + frame * _sockets[i]
		var out := frame * _splay[i]
		l.pole = (up + out.normalized() * 0.45).normalized()
		if l in _feeders:
			_eat(l, dt)
			continue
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
				if cfg.heritable:
					over = over and l.root.distance_to(l.target) > l.length * 1.02
					may = _due[i] > 0.0
				if over or (err > stride * (0.7 if cfg.heritable else 1.0) and may) or (err > stride * 2.0 and not cfg.heritable):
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


## Hands go to what is on the ground and then to a mouth, by turns.
func eat(at: Vector3) -> void:
	feeding = at
	_feeders.clear()
	if at == Vector3.INF:
		for l in limbs:
			if l.state == Limb.REACH:
				l.timer = 0.0
		return
	mind.attention = at
	var order := limbs.filter(func(l: Limb) -> bool: return l.primary and l != _feeler)
	order.sort_custom(func(a: Limb, b: Limb) -> bool: return a.root.distance_to(at) < b.root.distance_to(at))
	# It eats with what it can spare from standing.
	for l: Limb in order.slice(0, clampi(limbs.size() / 4, 0, 4)):
		_feeders.append(l)
		l.state = Limb.REACH
		l.timer = 0.4 * _feeders.size()
		l.reach(l.tip, l.normal, 0.3)


func _eat(l: Limb, dt: float) -> void:
	l.timer -= dt
	var there := l.follow_through(dt, frame.y)
	if there and l.timer <= 0.0:
		var side := _feeders.find(l)
		l.sole = 0.0
		if l.swing_to.distance_to(feeding) < 0.35:
			var mouth := pos - frame.z * cfg.body_size * 0.7
			if head_view and not faces.is_empty() and side < torsos.size():
				var near := INF
				for k in mini(torsos.size(), faces.size()):
					var m := pos + frame * (torsos[k].at * (Torso.NECK + Vector3(0, 0.12, 0.12)))
					if m.distance_to(l.root) < near:
						near = m.distance_to(l.root)
						mouth = m
			l.reach(mouth, frame.y, 0.9, 0.12)
			l.timer = 1.5
		else:
			var spot := feeding + Vector3(sin(side * 2.4), 0, cos(side * 2.4)) * 0.14
			l.reach(spot, Vector3.UP, 0.8, 0.1)
			l.timer = 1.1
			stepped.emit(l.tip, 0.15)
	l.curl = lerpf(l.curl, 0.85 if l.swing_to.distance_to(feeding) > 0.35 else 0.3, minf(dt * 5.0, 1.0))
	l.solve()
	if draw_debug:
		_line(l.root, l.tip, Color.VIOLET)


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
	status = "falling" if falling else "%s, %d/%d feet planted, holding %.1fx its weight%s" % [
			Mind.NAMES[mind.state], planted, limbs.size(), support, ", overbalancing" if _over.length() > 0.15 else ""]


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
