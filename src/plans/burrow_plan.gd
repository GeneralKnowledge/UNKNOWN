class_name BurrowPlan
extends Creature
## Three trunks in a line, chest down, with somebody's arms grown for digging.
##
## It goes where its head has gone. Below ground that is all there is to it; on
## the surface the arms and legs have to keep up. Which of the two it is in
## depends only on which side of the rock it is.

const TRUNKS := 3
const LINK := 0.60

var pos: Vector3              ## the head end
var up := Vector3.UP
var vel := Vector3.ZERO
var way: Array = []           ## points still to pass through, [position, underground]
var rear := 0.0               ## reared up, arms wide
var want_rear := 0.0
var digging := 0.0            ## 1 = throwing soil
var pace := 1.0
var under := true

var _trail: PackedVector3Array = []    ## where the head has been, newest first
var _ups: PackedVector3Array = []
var _node: PackedVector3Array = []
var _node_up: PackedVector3Array = []
var _sockets: PackedVector3Array = []
var _on: PackedInt32Array = []         ## which trunk each limb is on
var _stroke := 0.0
var _tick := 0

signal dug(at: Vector3)


func centre() -> Vector3:
	return _node[1] if _node.size() > 1 else pos


func eye() -> Vector3:
	return pos


func distance_to(q: Vector3) -> float:
	var best := INF
	for i in _node.size() - 1:
		best = minf(best, q.distance_to(Geometry3D.get_closest_point_to_segment(q, _node[i], _node[i + 1])))
	return best - cfg.body_size


func extent() -> AABB:
	return AABB(centre() - Vector3.ONE * 2.6, Vector3.ONE * 5.2)


func _grow(at: Vector3) -> void:
	nav.climbs = false
	mind.climbs = false
	for k in TRUNKS:
		var t := Torso.new()
		t.size = [1.12, 1.0, 0.92][k]
		torsos.append(t)
	for i in cfg.limb_count:
		var l := Limb.new()
		var k := i / 2
		var front := k == 0
		var arm := k < 2
		l.build(i, 2, cfg.limb_length * (1.12 if front else 0.82), cfg.limb_thickness * (1.35 if front else 0.9), _dice("limb", i), cfg.limb_variation, arm)
		l.edit(_edit(i), cfg.joint_range)
		l.stretch = 1.75 if front else 1.1
		_on.append(mini(k, TRUNKS - 1))
		var s := Torso.SHOULDER if arm else Torso.HIP
		_sockets.append(Vector3(s.x * l.side, s.y, s.z))
		l.state = Limb.REACH
		limbs.append(l)
	_node.resize(TRUNKS + 1)
	_node_up.resize(TRUNKS + 1)
	place(at)


func place(at: Vector3) -> void:
	var d := cave.trace(at, Vector3.DOWN, 30.0)
	enter_at(at + Vector3.DOWN * (d + 3.0), Vector3.UP)


## Be under the rock at p, pointing out of it.
func enter_at(p: Vector3, out: Vector3) -> void:
	pos = p
	up = out.cross(Vector3(0.3, 0.1, 0.95)).normalized()
	vel = Vector3.ZERO
	way.clear()
	under = true
	_trail.clear()
	_ups.clear()
	for i in 40:
		_trail.append(p - out * i * 0.08)
		_ups.append(up)
	_follow()
	for i in limbs.size():
		var l := limbs[i]
		l.root = _node[_on[i]]
		l.tip = l.root
		l.target = l.root
		l.state = Limb.REACH
		l.solve()


func _live(dt: float) -> void:
	_tick += 1
	mind.tick(dt, pos, way.is_empty())
	_go(dt)
	_follow()
	rear = move_toward(rear, want_rear, dt * 2.2)
	if digging > 0.0 or (under and vel.length() > 0.3):
		var was := _stroke
		_stroke += dt * (1.7 if digging > 0.0 else 1.2)
		if int(_stroke * 2.0) != int(was * 2.0):
			dug.emit(pos + _heading() * 0.4)
	_walk(dt)
	distress = move_toward(distress, want_rear, dt * 2.0)


func _heading() -> Vector3:
	return _node[1].direction_to(pos)


func _go(dt: float) -> void:
	under = cave.dist(pos) < 0.05
	var speed := 0.0
	var to := Vector3.ZERO
	if not way.is_empty():
		var next: Array = way[0]
		to = next[0] - pos
		if not next[1]:
			to -= up * to.dot(up)
		if to.length() < 0.35:
			way.pop_front()
		speed = cfg.speed * pace * (0.6 if next[1] else 1.0)
	vel = vel.lerp(to.normalized() * speed, 1.0 - exp(-5.0 * dt))
	pos += vel * dt
	var surface: bool = way.is_empty() and not under or not way.is_empty() and not way[0][1] and cave.dist(pos) > -0.25
	if surface:
		var s := cave.probe(pos)
		var n := Vector3(s.x, s.y, s.z)
		up = up.slerp(n, 1.0 - exp(-8.0 * dt)).normalized() if up.dot(n) > -0.95 else n
		pos += n * (cfg.body_size * (0.95 + rear * 1.1) - s.w) * (1.0 - exp(-7.0 * dt))
	if _trail[0].distance_to(pos) > 0.05:
		_trail.insert(0, pos)
		_ups.insert(0, up)
		if _trail.size() > 90:
			_trail.resize(90)
			_ups.resize(90)


## Every part of it passes where the head passed.
func _follow() -> void:
	_node[0] = pos
	_node_up[0] = up
	var at := pos
	var k := 0
	for i in range(1, TRUNKS + 1):
		var left := LINK
		while k < _trail.size() - 1 and at.distance_to(_trail[k]) < left:
			left -= at.distance_to(_trail[k])
			at = _trail[k]
			k += 1
		at = at.move_toward(_trail[k], left)
		_node[i] = at
		_node_up[i] = _ups[k]


func _trunk_at(k: int) -> Transform3D:
	var y := _node[k + 1].direction_to(_node[k])
	var n := (_node_up[k] + _node_up[k + 1]).normalized()
	if k == 0 and rear > 0.0:
		y = (y + n * rear * 0.9).normalized()
	var chest := -(n - y * n.dot(y)).normalized()
	return Transform3D(Basis(y.cross(chest), y, chest), (_node[k] + _node[k + 1]) * 0.5 + n * rear * 0.12 * float(k == 0))


func _walk(dt: float) -> void:
	var speed := vel.length()
	for i in limbs.size():
		var l := limbs[i]
		var t := _trunk_at(_on[i])
		l.root = t * (_sockets[i] * torsos[_on[i]].size)
		var n := _node_up[_on[i]]
		var out := t.basis.x * l.side
		var on := t.basis.y
		l.pole = (n + out * 0.7 - on * 0.3).normalized()
		var hidden := cave.dist(t.origin) < 0.12
		var front := i < 2
		if hidden:
			l.state = Limb.REACH
			l.ease_towards(l.root + on * l.length * 0.3 + out * 0.1, 8.0, dt)
		elif front and (rear > 0.3 or digging > 0.0):
			l.state = Limb.REACH
			var to := l.root + (out * 0.75 + on * 0.55 + n * 0.55).normalized() * l.length * 0.92
			if digging > 0.0:
				# One arm, then the other: reach, bite, drag it back underneath.
				var a := fposmod(_stroke + 0.5 * (i % 2), 1.0)
				var pull := smoothstep(0.35, 0.85, a)
				to = l.root + on * lerpf(0.62, 0.05, pull) * l.length + out * 0.12 - n * (0.30 + 0.12 * sin(PI * pull)) + n * 0.35 * sin(PI * clampf(a / 0.35, 0.0, 1.0))
			l.ease_towards(to, 9.0, dt)
		elif l.state == Limb.SWING:
			if l.advance_swing(dt, n):
				stepped.emit(l.target, 1.2 if front else 0.6)
		else:
			var home := l.root + out * l.length * 0.38 + on * (0.18 if front else 0.05) - n * 0.3
			var far := l.target.distance_to(l.root) > l.length * 0.98
			var other := limbs[i ^ 1].state == Limb.SWING
			if l.state != Limb.PLANTED or far or (l.target.distance_to(home) > 0.34 and not other):
				if Foothold.find(cave, l.root, home + vel * cfg.step_time * 1.4, n, l.length, rng, 3, 0.2):
					l.swing(Foothold.point, Foothold.normal, clampf(cfg.step_time - speed * 0.03, 0.12, 0.4), cfg.step_height)
				else:
					l.state = Limb.REACH
					l.ease_towards(home, 6.0, dt)
		l.solve()
		l.curl = lerpf(l.curl, 0.35 if digging > 0.0 and front else 0.15, minf(dt * 8.0, 1.0))


func _draw_body() -> void:
	for k in TRUNKS:
		var t := _trunk_at(k)
		# Broad across the shoulders, and thick with it.
		var broad: Vector3 = [Vector3(1.5, 1.0, 1.45), Vector3(1.3, 1.05, 1.3), Vector3(1.05, 1.05, 1.1)][k]
		_put_torso(k, Transform3D(t.basis * Basis.from_scale(broad), t.origin), null, 1.0 / 60.0)
	if not faces.is_empty():
		# No use for eyes. They have closed over.
		var t := _trunk_at(0)
		var f := faces[0]
		var xf := Transform3D(t.basis * Basis(Vector3.RIGHT, -0.9 - rear * 0.2), t * Vector3(0, 0.47, 0.02)) * Transform3D(Basis.from_scale(Vector3.ONE * 1.15), Vector3.ZERO)
		f.tick(1.0 / 60.0, xf, mind.attention, distress)
		f.lid = 0.99
		f.mouth = clampf(0.1 + rear * 0.9 + 0.1 * digging, 0.0, 1.0)
		f.put(head_view, 0, xf)
	status = "under the rock" if under else ("warning you" if rear > 0.5 else ("digging" if digging > 0.0 else "out"))


func _head_mount() -> Transform3D:
	return Transform3D(HubPlan._basis_from_up(up, _heading()), pos + _heading() * 0.3)


func _tail_mount() -> Transform3D:
	return Transform3D(HubPlan._basis_from_up(_node_up[TRUNKS], _node[TRUNKS - 1].direction_to(_node[TRUNKS])), _node[TRUNKS])
