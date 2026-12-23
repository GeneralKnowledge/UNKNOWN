class_name UprightPlan
extends Creature
## Somebody, nearly. One trunk, two legs, a head, and more arms than that.
##
## It walks the way people walk: a leg swings while the other carries, arms go
## with the opposite leg. The arms that are left over hold on to the walls.
## Frightened, it goes down on its hands, which it is better at.

## What it wants of itself. Whoever decides for it sets these.
var want_low := 0.0           ## 1 = on all fours
var want_crouch := 0.0        ## 1 = as small as it goes
var face_to := Vector3.INF    ## a point to stand facing
var copying := 0.0            ## 1 = holds a hand up the way you hold a torch
var close_enough := 1.3       ## metres from a goal that count as being there
var at_wall := false          ## palms on the rock in front of it, and stay

var pos: Vector3              ## the ground between its feet
var vel := Vector3.ZERO
var yaw := 0.0                ## 0 faces -Z
var low := 0.0
var crouch := 0.0
var balked := 0.0             ## seconds it has stood at an edge

var _sockets: PackedVector3Array = []
var _look_for: PackedFloat32Array = []
var _size := 1.0
var _cramped := 0.0
var _trunk := Transform3D.IDENTITY
var _tick := 0
var _sway := 0.0


func centre() -> Vector3:
	return pos + Vector3.UP * lerpf(1.0, 0.6, low)


func eye() -> Vector3:
	return _trunk * ((Torso.NECK + Vector3(0, 0.12, 0.05)) * _size)


func distance_to(q: Vector3) -> float:
	return q.distance_to(Geometry3D.get_closest_point_to_segment(q, pos + Vector3.UP * 0.4, eye())) - 0.22


func extent() -> AABB:
	return AABB(pos - Vector3(2.2, 0.8, 2.2), Vector3(4.4, 3.6, 4.4))


func _grow(at: Vector3) -> void:
	nav.climbs = false
	mind.climbs = false
	_size = cfg.limb_length / Limb.LEG_LENGTH
	var t := Torso.new()
	t.size = _size
	torsos.append(t)
	for i in cfg.limb_count:
		var l := Limb.new()
		var arm := i >= 2
		var extra := i >= 4
		l.build(i, cfg.limb_joints if extra or i == 3 and cfg.asymmetry > 0.3 else 2, cfg.limb_length, cfg.limb_thickness * (0.9 if extra else 1.0), _dice("limb", i), cfg.limb_variation, arm)
		l.edit(_edit(i), cfg.joint_range)
		l.stretch = rng.randf_range(1.2, 1.5) if arm else 1.0
		var s := l.side
		if not arm:
			_sockets.append(Vector3(Torso.HIP.x * s, Torso.HIP.y, 0))
		elif not extra:
			_sockets.append(Vector3(Torso.SHOULDER.x * s, Torso.SHOULDER.y, Torso.SHOULDER.z))
		else:
			# Further down the ribs, and a little behind.
			var k := (i - 4) / 2
			_sockets.append(Vector3((0.150 - 0.02 * k) * s, 0.09 - 0.13 * k + rng.randf_range(-0.03, 0.03), -0.055))
		_look_for.append(rng.randf())
		l.state = Limb.REACH
		limbs.append(l)
	for f in faces:
		f.scale = _size * 1.02
	yaw = rng.randf() * TAU
	place(at)


func place(at: Vector3) -> void:
	pos = at + Vector3.DOWN * cave.trace(at, Vector3.DOWN, 30.0)
	vel = Vector3.ZERO
	_pose_trunk(1.0)
	for i in limbs.size():
		var l := limbs[i]
		l.root = _trunk * (_sockets[i] * _size)
		l.state = Limb.REACH
		l.tip = l.root + Vector3.DOWN * l.length * 0.9
		l.target = l.tip
		if i < 2:
			l.target = _ground(pos + _right() * l.side * 0.11)
			l.state = Limb.PLANTED
		l.solve()
	nav.invalidate()


func _forward() -> Vector3:
	return Vector3(-sin(yaw), 0, -cos(yaw))


func _right() -> Vector3:
	return Vector3(cos(yaw), 0, -sin(yaw))


func _ground(p: Vector3) -> Vector3:
	var from := Vector3(p.x, pos.y + 0.9, p.z)
	return from + Vector3.DOWN * cave.trace(from, Vector3.DOWN, 2.4)


func _live(dt: float) -> void:
	_tick += 1
	var gap := mind.goal - pos
	gap.y *= 0.4
	mind.tick(dt, eye(), gap.length() < close_enough)
	_move(dt)
	low = move_toward(low, maxf(want_low, _cramped), dt * 2.4)
	crouch = move_toward(crouch, want_crouch, dt * 1.6)
	_pose_trunk(1.0 - exp(-9.0 * dt))
	_step(dt)
	_use_arms(dt)
	distress = move_toward(distress, maxf(want_low * 0.6, mind.alert * 0.4), dt)


func _move(dt: float) -> void:
	var speed := cfg.speed * lerpf(1.0, 3.6, low) * mind.drive * lerpf(1.0, 0.55, crouch * (1.0 - low))
	var dir := Vector3.ZERO
	if speed > 0.02:
		dir = nav.steer(pos + Vector3.UP * 0.9, mind.goal, dt, 1.6, 0.35)
		dir.y = 0.0
		dir = dir.normalized()
		# It knows where the floor stops.
		if (_tick % 4) == 0 or balked > 0.0:
			var ahead := pos + dir * (0.7 + speed * 0.25) + Vector3.UP * 0.9
			balked = balked + dt * 4.0 if cave.dist(ahead) > 0.0 and cave.trace(ahead, Vector3.DOWN, 3.2) > 2.6 else 0.0
		if balked > 0.0:
			dir = Vector3.ZERO
	vel = vel.lerp(dir * speed, 1.0 - exp(-(3.0 + 5.0 * low) * dt))
	var turn_to := yaw
	if vel.length() > 0.25:
		turn_to = atan2(-vel.x, -vel.z)
	elif face_to != Vector3.INF:
		turn_to = atan2(pos.x - face_to.x, pos.z - face_to.z)
	var by := wrapf(turn_to - yaw, -PI, PI)
	yaw += clampf(by * 4.0, -1.0, 1.0) * lerpf(1.6, 4.5, low) * dt
	pos += vel * dt * clampf(1.2 - absf(by) * 0.5, 0.25, 1.0)
	for h: float in [0.5, 1.2]:
		var s := cave.probe(pos + Vector3.UP * h * lerpf(1.0, 0.6, low))
		if s.w < 0.30:
			var n := Vector3(s.x, 0.0, s.z)
			pos += n * (0.30 - s.w)
	pos.y = lerpf(pos.y, _ground(pos).y, 1.0 - exp(-9.0 * dt))
	if _tick % 12 == 0:
		_cramped = 1.0 if cave.trace(pos + Vector3.UP * 0.7, Vector3.UP, 2.0) < 1.0 * _size else 0.0


## Hips over the feet, trunk over the hips, or all of it level with the ground.
func _pose_trunk(blend: float) -> void:
	var leg := cfg.limb_length
	var hip := lerpf(leg * lerpf(1.03, 0.60, crouch), leg * 0.62, low)
	var fwd := _forward()
	_sway = lerpf(_sway, (float(limbs[0].state == Limb.PLANTED) - float(limbs[1].state == Limb.PLANTED)) * clampf(vel.length(), 0.0, 1.0) if limbs.size() > 1 else 0.0, blend)
	var up := (Vector3.UP + fwd * (0.05 + vel.length() * 0.06 + crouch * 0.35)).normalized()
	var y := up.lerp((fwd + Vector3.UP * 0.12).normalized(), smoothstep(0.0, 1.0, low)).normalized()
	var chest := fwd.lerp(Vector3.DOWN, smoothstep(0.0, 1.0, low))
	chest = (chest - y * chest.dot(y)).normalized()
	var p := pos + Vector3.UP * hip - _right() * _sway * 0.025
	p += y * -Torso.HIP.y * _size - fwd * low * 0.25
	var want := Transform3D(Basis(y.cross(chest), y, chest), p)
	_trunk = want if blend >= 1.0 else Transform3D(_trunk.basis.orthonormalized().slerp(want.basis.orthonormalized(), blend), _trunk.origin.lerp(want.origin, minf(blend * 2.0, 1.0)))


## Which limbs are carrying it: two when it is a person, four when it is not.
func _step(dt: float) -> void:
	var walkers := 4 if low > 0.45 and limbs.size() >= 4 else 2
	var speed := vel.length()
	var time := clampf(cfg.step_time - speed * 0.075, 0.15, 0.6)
	var fwd := _forward()
	var free := 0
	for i in walkers:
		free += int(limbs[i].state == Limb.SWING)
	for i in walkers:
		var l := limbs[i]
		l.root = _trunk * (_sockets[i] * _size)
		l.pole = (fwd + _right() * l.side * (0.15 + low * 0.8) + Vector3.UP * low * 0.9).normalized() if i < 2 \
				else (-fwd * 0.5 + _right() * l.side + Vector3.UP * 0.5).normalized()
		var wide := lerpf(0.10, 0.26, low)
		var home := _trunk.origin + _right() * l.side * wide * _size + fwd * (-0.02 if i < 2 else 0.0)
		if low > 0.45:
			home = l.root + _right() * l.side * 0.16 + fwd * (0.12 if i >= 2 else 0.05)
		else:
			home = pos + _right() * l.side * wide * _size
		if l.state == Limb.SWING:
			if l.advance_swing(dt, Vector3.UP):
				stepped.emit(l.target, 0.6)
		else:
			if l.state != Limb.PLANTED:
				l.state = Limb.PLANTED
				l.target = l.tip
			var off := l.target - home
			off.y = 0.0
			var lag := off.length()
			var over := l.root.distance_to(l.target) > l.length * 1.0
			# The one that is furthest behind goes first.
			var worst := true
			for k in walkers:
				if k != i and limbs[k].state == Limb.PLANTED and k % 2 != i % 2:
					var o := limbs[k].target - (home + (limbs[k].root - l.root))
					worst = worst and lag >= Vector2(o.x, o.z).length() - 0.05
			var may := free == 0 if walkers == 2 else free < 2 and limbs[(i + 2) % 4].state != Limb.SWING and limbs[i ^ 1].state != Limb.SWING
			if may and (over or (lag > 0.13 + speed * 0.10 and worst)):
				var to := _ground(home + vel * time * 1.55)
				var s := cave.probe(to + Vector3.UP * 0.1)
				l.swing(to, Vector3(s.x, s.y, s.z), time, cfg.step_height * (1.0 + low * 0.6))
				free += 1
		l.solve()
		l.curl = lerpf(l.curl, 0.12, minf(dt * 8.0, 1.0))


## Arms not needed for walking hang, or hold what there is to hold.
func _use_arms(dt: float) -> void:
	var fwd := _forward()
	for i in range(4 if low > 0.45 and limbs.size() >= 4 else 2, limbs.size()):
		var l := limbs[i]
		l.root = _trunk * (_sockets[i] * _size)
		var out := _right() * l.side
		l.pole = (out * 0.6 - fwd * 0.7 + Vector3.DOWN * 0.1).normalized()
		var extra := i >= 4
		if l.state == Limb.SWING:
			if l.advance_swing(dt, -(fwd + out).normalized() * 0.3):
				stepped.emit(l.target, 0.25)
		elif l.state == Limb.PLANTED:
			var stretch := l.root.distance_to(l.target)
			if stretch > l.length * 0.97 or stretch < l.length * 0.25 or (not extra and not at_wall):
				l.state = Limb.REACH
				_look_for[i] = rng.randf_range(0.15, 0.7)
		else:
			_look_for[i] -= dt
			if _look_for[i] <= 0.0 and (extra or at_wall) and copying < 0.5:
				_look_for[i] = rng.randf_range(0.3, 0.9)
				var way := (fwd + out * 0.25) if at_wall and not extra else (out + fwd * clampf(vel.length() * 0.6, 0.0, 0.7) + Vector3.UP * rng.randf_range(-0.2, 0.5))
				if Foothold.find(cave, l.root, l.root + way.normalized() * l.length * 0.82, -way.normalized(), l.length, rng, 4, 0.2) and Foothold.normal.y < 0.6:
					l.swing(Foothold.point, Foothold.normal, 0.55 if vel.length() < 1.5 else 0.3, 0.06)
			if l.state == Limb.REACH:
				l.ease_towards(_rest_hand(i, l, fwd, out), 5.0, dt)
		l.solve()
		var grip := 0.18 if l.state == Limb.PLANTED else (0.75 if copying > 0.5 and i == 2 else 0.42)
		l.curl = lerpf(l.curl, grip, minf(dt * 5.0, 1.0))


func _rest_hand(i: int, l: Limb, fwd: Vector3, out: Vector3) -> Vector3:
	if i == 2 and copying > 0.0:
		var up := l.root + fwd * l.length * 0.62 - out * 0.08 + Vector3.DOWN * 0.04
		return (l.root + Vector3.DOWN * l.length * 0.95).lerp(up, smoothstep(0.0, 1.0, copying))
	if i >= 4:
		# Folded against the ribs, wrists down.
		return l.root + (fwd * 0.42 + out * 0.10 + Vector3.DOWN * 0.22) * _size
	# With the leg on the other side, and only as much as walking gives it.
	var leg := limbs[1 - i % 2]
	var ahead := (leg.tip - leg.root).dot(fwd) * 0.45
	return l.root + (Vector3.DOWN * 0.965 + out * 0.09) * l.length + fwd * (0.05 + ahead)


func _draw_body() -> void:
	# Heads turn further than they should.
	_put_torso(0, _trunk, faces[0] if not faces.is_empty() else null, 1.0 / 60.0, 2.75, 1.5)
	status = "%s, %s" % [Mind.NAMES[mind.state], "on all fours" if low > 0.5 else "upright"]


func _head_mount() -> Transform3D:
	return Transform3D(HubPlan._basis_from_up(Vector3.UP, _forward()), eye() + Vector3.UP * 0.06)


func _tail_mount() -> Transform3D:
	return Transform3D(HubPlan._basis_from_up(Vector3.UP, -_forward()), _trunk * Vector3(0, Torso.HIP.y, -0.08))
