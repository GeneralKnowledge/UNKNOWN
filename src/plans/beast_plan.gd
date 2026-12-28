class_name BeastPlan
extends Creature
## A beast. It goes on its toes, two feet at a time, and its tail knows where the
## rest of it has just been.
##
## It has a small number of things it can do with its body, and somebody else
## decides when: stand, go, watch, lie, spring, hold on, give way and die.

enum Do { ROAM, SPRING, HOLD, BACK_OFF, WATCH, LIE, DEAD }

signal landed(on: Vector3)       ## the spring has come down

var forge: BeastForge
static var heft := 1.0           ## of the next one: some of them are not brought out often
var act := Do.ROAM
var act_t := 0.0
var pos: Vector3                 ## ground under the chest
var yaw := 0.0                   ## 0 faces -Z
var vel := Vector3.ZERO
var target := Vector3.INF        ## what it is springing at, holding or watching
var health := 1.0
var gape := 0.0                  ## the jaw, 0..1
var gore := 0.0
var angry := 0.0                 ## carries itself lower and faster
var keep_off := 0.0              ## metres it will not come nearer than, to its goal

var _rear: Vector3               ## ground under the hips
var _stand := 1.0                ## share of its height it is standing at
var _air := 0.0
var _whip := Vector3.ZERO        ## a blow, going through it
var _roll := 0.0
var _look := Vector2.ZERO
var _spine := PackedVector3Array()
var _tail := PackedVector3Array()
var _view: MeshInstance3D
var _skin: ShaderMaterial
var _pose := PackedVector4Array()
var _undo: Array[Transform3D] = []
var _from: Vector3
var _phase := 0.0
var _tick := 0
var _g: BeastForge.Genes
var _s := 1.0
var _blink := 0.0
var _lean := 0.0
var _hocks := {}


func centre() -> Vector3:
	return pos.lerp(_rear, 0.4) + Vector3.UP * _high() * 0.95


func eye() -> Vector3:
	return _spine[_spine.size() - 1] if not _spine.is_empty() else centre()


func distance_to(q: Vector3) -> float:
	var hip := _rear + Vector3.UP * _high()
	var best := q.distance_to(Geometry3D.get_closest_point_to_segment(q, hip, pos + Vector3.UP * _high()))
	return minf(best, q.distance_to(eye())) - _g.girth * _s


func extent() -> AABB:
	var box := AABB(pos, Vector3.ZERO).expand(_rear).expand(eye())
	for p in _tail:
		box = box.expand(p)
	return box.grow(1.6 * _s)


func _high() -> float:
	return _g.leg * _s * _stand


func _forward() -> Vector3:
	return Vector3(-sin(yaw), 0, -cos(yaw))


func _right() -> Vector3:
	return Vector3(cos(yaw), 0, -sin(yaw))


func _grow(at: Vector3) -> void:
	nav.climbs = false
	mind.climbs = false
	forge = BeastForge.of(cfg.rng_seed, int(cfg.body_length) if cfg.body_length < 8.0 else -1)
	_g = forge.genes
	_s = _g.size * heft
	cfg.limb_thickness = _g.limb * _s * 1.4
	cfg.body_size = _g.girth * _s * 1.6
	for q: Array in forge.legs:
		var l := Limb.new()
		var j: PackedVector3Array = q[1]
		l.index = limbs.size()
		l.has_hand = false
		l.side = q[3]
		l.bones = PackedFloat32Array([j[0].distance_to(j[1]), j[1].distance_to(j[2])])
		l.radii = PackedFloat32Array([0.05, 0.04, 0.03])
		l.joints = PackedVector3Array([j[0], j[1], j[2]])
		l.length = l.bones[0] + l.bones[1] + j[2].distance_to(j[3]) * 0.9
		l.state = Limb.PLANTED
		limbs.append(l)
	for r in forge.rest:
		_undo.append(r.affine_inverse())
	_pose.resize(BeastForge.MOST * 3)
	yaw = rng.randf() * TAU
	place(at)


func place(at: Vector3) -> void:
	pos = at + Vector3.DOWN * cave.trace(at, Vector3.DOWN, 30.0)
	_rear = _ground(pos - _forward() * _g.body * _s)
	vel = Vector3.ZERO
	_tail.clear()
	for k in forge.pelvis + 1:
		_tail.append(_rear + Vector3.UP * _high() - _forward() * 0.2 * k * _s)
	_set_spine(1.0)
	for i in limbs.size():
		limbs[i].target = _home(i)
		limbs[i].tip = limbs[i].target
		limbs[i].state = Limb.PLANTED
		limbs[i].joints[2] = limbs[i].target
	nav.invalidate()


func _ground(p: Vector3) -> Vector3:
	var from := Vector3(p.x, pos.y + 1.0, p.z)
	if cave.dist(from) < 0.05:
		return Vector3(p.x, pos.y, p.z)
	return from + Vector3.DOWN * cave.trace(from, Vector3.DOWN, 3.2)


# --- What it can be told to do ------------------------------------------------------------

func set_act(a: Do, at := Vector3.INF) -> void:
	if act == Do.DEAD:
		return
	act = a
	act_t = 0.0
	if at != Vector3.INF:
		target = at
	if a == Do.SPRING:
		_from = pos


## Something has got it. `from` is where that came from.
func hurt(much: float, from: Vector3) -> void:
	if act == Do.DEAD:
		return
	health -= much
	gore = minf(gore + much * 1.2, 1.0)
	distress = minf(distress + 0.4, 1.0)
	var away := centre() - from
	away.y = 0.2
	_whip += away.normalized() * (0.5 + much * 2.0)
	vel += away.normalized() * 1.5
	if act == Do.HOLD:
		set_act(Do.BACK_OFF)
	if health <= 0.0:
		act = Do.DEAD
		act_t = 0.0
		_lean = 1.0 if rng.randf() < 0.5 else -1.0


# --- Moving -------------------------------------------------------------------------------

func _live(dt: float) -> void:
	_tick += 1
	act_t += dt
	var there := (mind.goal - pos) * Vector3(1, 0.3, 1)
	mind.tick(dt, eye(), there.length() < maxf(1.2, keep_off))
	_whip *= exp(-5.0 * dt)
	distress = move_toward(distress, angry * 0.5, dt * 0.25)
	_move(dt)
	_carry(dt)
	_set_spine(1.0 - exp(-14.0 * dt))
	_swish(dt)
	_step(dt)
	_blink = maxf(_blink - dt, 0.0)
	if _blink <= 0.0 and rng.randf() < dt * 0.18:
		_blink = 0.16


func _move(dt: float) -> void:
	var dir := Vector3.ZERO
	var speed := 0.0
	var turn_to := yaw
	match act:
		Do.ROAM:
			speed = cfg.speed * mind.drive * lerpf(1.0, 2.6, angry)
			if speed > 0.05:
				dir = nav.steer(pos + Vector3.UP * 0.8, mind.goal, dt, 1.6, 0.4)
				dir.y = 0.0
				dir = dir.normalized()
			elif target != Vector3.INF:
				turn_to = atan2(pos.x - target.x, pos.z - target.z)
		Do.SPRING:
			dir = target - _from
			dir.y = 0.0
			var far := dir.length()
			dir = dir.normalized()
			turn_to = atan2(-dir.x, -dir.z)
			# It gathers itself, and then it is there.
			if act_t > 0.32:
				speed = clampf(far / 0.42, 2.0, 11.0)
				vel = dir * speed
			if act_t > 0.76:
				_air = 0.0
				vel *= 0.3
				set_act(Do.HOLD)
				landed.emit(target)
		Do.HOLD, Do.WATCH:
			if target != Vector3.INF:
				turn_to = atan2(pos.x - target.x, pos.z - target.z)
		Do.BACK_OFF:
			if target != Vector3.INF:
				dir = pos - target
				dir.y = 0.0
				dir = dir.normalized()
				turn_to = atan2(pos.x - target.x, pos.z - target.z)
			speed = 2.2
			if act_t > 0.9:
				set_act(Do.ROAM)
	if act == Do.DEAD:
		vel *= exp(-6.0 * dt)
	else:
		vel = vel.lerp(dir * speed, 1.0 - exp(-(5.0 if act != Do.SPRING else 14.0) * dt))
		if act == Do.ROAM and vel.length() > 0.3:
			turn_to = atan2(-vel.x, -vel.z)
		var by := wrapf(turn_to - yaw, -PI, PI)
		yaw += clampf(by * 5.0, -1.0, 1.0) * (3.2 + 2.0 * angry) * dt * (1.0 if speed > 0.1 or absf(by) > 0.25 or act != Do.ROAM else 0.0)
		if act == Do.ROAM:
			vel *= lerpf(1.0, 0.82, clampf(absf(by) - 0.6, 0.0, 1.0))
	pos += vel * dt
	for q: Vector3 in [pos, _rear]:
		var s := cave.probe(q + Vector3.UP * _g.leg * _s * 0.9)
		var r := _g.girth * _s + 0.16
		if s.w < r:
			var push := Vector3(s.x, 0, s.z) * (r - s.w)
			if q == pos:
				pos += push
			else:
				_rear += push
	pos.y = lerpf(pos.y, _ground(pos).y, 1.0 - exp(-10.0 * dt))
	# The hips follow the shoulders, as far behind as they have always been.
	var back := _rear - pos
	back.y = 0.0
	var want := -_forward()
	var dir_back := back.normalized().slerp(want, minf(dt * (2.0 + vel.length() * 1.5), 1.0)) if back.normalized().dot(want) > -0.9 else want
	var rear := pos + dir_back.normalized() * _g.body * _s
	_rear = Vector3(rear.x, lerpf(_rear.y, _ground(rear).y, 1.0 - exp(-10.0 * dt)), rear.z)


## How high, how open, how angry.
func _carry(dt: float) -> void:
	var low := 1.0
	var open := 0.06 + 0.04 * sin(Senses.now * 2.1 + cfg.rng_seed) + angry * 0.22
	match act:
		Do.SPRING:
			if act_t < 0.32:
				low = 0.62
			_air = 0.75 * sin(PI * clampf((act_t - 0.32) / 0.44, 0.0, 1.0))
			open = 1.0
		Do.HOLD:
			open = 0.22
			low = 0.86
		Do.LIE:
			low = 0.30
		Do.WATCH:
			open = 0.12 + distress * 0.8
			low = 0.96
		Do.DEAD:
			low = 0.24
			open = 0.5
			_roll = lerpf(_roll, _lean * 1.25, 1.0 - exp(-2.4 * dt))
	if act == Do.ROAM:
		low = lerpf(1.0, 0.86, angry)
	_stand = lerpf(_stand, low, 1.0 - exp(-(4.0 if act != Do.SPRING else 12.0) * dt))
	gape = lerpf(gape, open, 1.0 - exp(-(10.0 if act != Do.DEAD else 2.0) * dt))


## From the hips to the back of the skull.
func _set_spine(blend: float) -> void:
	var from := forge.pelvis
	var parts := forge.chest - from
	var fwd := _forward()
	var lift := Vector3.UP * (_high() + _air)
	# At a run the back opens and shuts.
	var run := clampf((vel.length() - 2.5) / 4.0, 0.0, 1.0) if act != Do.DEAD else 0.0
	var bound := sin(_phase * TAU) * run * 0.13 * _s
	var breath := sin(Senses.now * lerpf(1.6, 5.0, maxf(angry, run))) * 0.008 * _s * float(act != Do.DEAD)
	var hip := _rear + lift + Vector3.UP * bound
	var top := pos + lift + Vector3.UP * (breath - bound)
	if act == Do.SPRING and act_t > 0.32:
		top += Vector3.UP * 0.22 * _s
	var want := PackedVector3Array()
	var span := hip.distance_to(top)
	var hind := (hip - _tail[maxi(from - 1, 0)]).normalized() if _tail.size() > from else fwd
	for k in parts + 1:
		var t := float(k) / parts
		var p := hip.bezier_interpolate(hip + hind.lerp(fwd, 0.6) * span * 0.33, top - fwd * span * 0.33, top, t)
		p.y += 0.06 * _s * sin(PI * t) * (1.0 + 2.4 * run * (sin(_phase * TAU + 1.4) * 0.5 + 0.5))
		want.append(p + _whip * 0.16 * sin(PI * t))
	# The neck, and what it is looking at.
	var necks := forge.trunk.size() - 1 - forge.chest
	var look := (mind.attention if target == Vector3.INF else target) - eye() if not _spine.is_empty() else fwd
	var flat := look.rotated(Vector3.UP, -yaw)
	var aim := Vector2(clampf(atan2(-flat.x, -flat.z), -1.15, 1.15), clampf(atan2(flat.y, Vector2(flat.x, flat.z).length()), -0.9, 0.7))
	if act == Do.DEAD:
		aim = Vector2(0.5 * _lean, -0.9)
	if act == Do.HOLD:
		aim.x += sin(act_t * 19.0) * 0.55 * exp(-act_t * 1.1)
	_look = _look.lerp(aim, blend * 0.35)
	var rise: float = lerpf({BeastForge.Kind.HOUND: 0.45, BeastForge.Kind.DRAKE: 0.8, BeastForge.Kind.CREEPER: 0.0, BeastForge.Kind.STAG: 1.05}.get(_g.kind, 0.0), 0.05, maxf(angry * 0.7, float(act in [Do.SPRING, Do.HOLD, Do.DEAD])))
	var link := _g.neck * _s / necks
	var p := top
	for k in necks:
		var t := float(k + 1) / necks
		var b := Basis(Vector3.UP, yaw + _look.x * t * 0.75) * Basis(Vector3.RIGHT, lerpf(rise, _look.y * 0.8, t * 0.5))
		p += b * Vector3.FORWARD * link
		want.append(p + _whip * 0.3 * t)
	if _spine.size() != want.size() or blend >= 1.0:
		_spine = want
	else:
		for k in want.size():
			_spine[k] = _spine[k].lerp(want[k], blend if k > parts else minf(blend * 2.0, 1.0))
	if _tail.size() > from:
		_tail[from] = _spine[0]


## The tail, from the hips outward. Index 0 is the tip, as in the mesh.
func _swish(dt: float) -> void:
	var from := forge.pelvis
	var back := (_spine[0] - _spine[1]).normalized()
	var way := back
	for k in range(from - 1, -1, -1):
		var out := float(from - k) / from
		var link := forge.trunk[k].distance_to(forge.trunk[k + 1])
		var sway := _right() * sin(Senses.now * (1.1 + 1.6 * angry) - out * 2.6 + cfg.rng_seed) * (0.10 + 0.14 * angry) * float(act != Do.DEAD)
		way = (way + sway * 0.5 + Vector3.DOWN * lerpf(0.10, 0.02, out) * (3.0 if act == Do.DEAD else 1.0)).normalized()
		var want := _tail[k + 1] + way * link
		var p := _tail[k].lerp(want, 1.0 - exp(-lerpf(14.0, 5.0, out) * dt))
		var d := (p - _tail[k + 1])
		p = _tail[k + 1] + (d.normalized() if d.length_squared() > 1e-6 else way) * link
		if (_tick + k) % 2 == 0:
			var s := cave.probe(p)
			var r := forge.girths[k].y + 0.03
			if s.w < r:
				p += Vector3(s.x, s.y, s.z) * (r - s.w)
		_tail[k] = p
		way = (p - _tail[k + 1]).normalized()


# --- Feet ---------------------------------------------------------------------------------

## Where a foot would stand if nobody were going anywhere.
func _home(i: int) -> Vector3:
	var q: Array = forge.legs[i]
	var j: PackedVector3Array = q[1]
	var along: float = q[4]
	var mid := _rear.lerp(pos, along)
	var out: float = j[3].x
	var ahead := j[3].z - j[0].z
	return _ground(mid + _right() * out - _forward() * ahead)


func _hip(i: int) -> Vector3:
	var q: Array = forge.legs[i]
	var j: PackedVector3Array = q[1]
	var k: int = q[2] - forge.pelvis
	return _spine[clampi(k, 0, _spine.size() - 1)] + _side_of(k) * j[0].x + Vector3.UP * (j[0].y - forge.trunk[q[2]].y)


func _side_of(k: int) -> Vector3:
	var a := _spine[clampi(k, 0, _spine.size() - 2)]
	var b := _spine[clampi(k, 0, _spine.size() - 2) + 1]
	return (b - a).cross(Vector3.UP).normalized().rotated((b - a).normalized(), _roll)


func _step(dt: float) -> void:
	var speed := vel.length()
	var many := limbs.size()
	var stride := _g.leg * _s * lerpf(0.55, 1.0, clampf(speed / 5.0, 0.0, 1.0))
	_phase = fposmod(_phase + dt * speed / maxf(stride * 2.0, 0.2), 1.0)
	var time := clampf(0.30 - speed * 0.028, 0.12, 0.3)
	var up := 0
	for l in limbs:
		up += int(l.state == Limb.SWING)
	for i in many:
		var l := limbs[i]
		l.root = _hip(i)
		if act == Do.DEAD:
			l.state = Limb.REACH
			var lie := l.root + _side_of(0) * l.side * l.length * 0.35 + Vector3.DOWN * 0.15 + _forward() * 0.3 * (1.0 if i % 4 > 1 else -1.0)
			l.tip = l.tip.lerp(_ground(lie) + Vector3.UP * 0.05, 1.0 - exp(-3.0 * dt))
			l.target = l.tip
		elif act == Do.SPRING and act_t > 0.32:
			# Forefeet out in front, the others trailing.
			l.state = Limb.REACH
			var fore: float = forge.legs[i][4]
			var to := l.root + _forward() * lerpf(-0.7, 0.75, fore) * _g.leg * _s + Vector3.DOWN * 0.35 * _g.leg * _s
			l.tip = l.tip.lerp(to, 1.0 - exp(-16.0 * dt))
			l.target = l.tip
		elif l.state == Limb.SWING:
			if l.advance_swing(dt, Vector3.UP):
				stepped.emit(l.target, 0.5)
			l.tip = l.target
		else:
			var home := _home(i)
			if l.state != Limb.PLANTED:
				l.swing(home, Vector3.UP, 0.14, 0.05)
			var off := l.target - home
			off.y = 0.0
			# Opposite corners together.
			var pair := (i / 2 + i) % 2
			var mine := fposmod(_phase + pair * 0.5, 1.0) < 0.5
			var far := off.length()
			var over := far > stride * 1.15 or l.root.distance_to(l.target) > l.length * 1.02
			if (over or far > 0.10 + 0.30 * stride * float(speed > 0.4) and mine) and (up < many / 2 or over):
				var to := _ground(home + vel * (time + stride / maxf(speed, 1.0) * 0.42))
				l.swing(to, Vector3.UP, time, (0.09 + 0.05 * minf(speed, 5.0) * 0.6) * _s)
				up += 1
			l.tip = l.target
		_solve(i, l)


## Hip, knee, hock, foot, toe.
func _solve(i: int, l: Limb) -> void:
	var rest_j: PackedVector3Array = forge.legs[i][1]
	var foot := l.tip + Vector3.UP * rest_j[3].y
	var shin := rest_j[2].distance_to(rest_j[3])
	var pole: Vector3
	var hock: Vector3
	var fwd := _forward()
	if _g.kind == BeastForge.Kind.CREEPER:
		var out := foot - l.root
		out.y = 0.0
		out = out.normalized()
		hock = foot + (Vector3.UP * 0.86 - out * 0.32).normalized() * shin
		pole = Vector3.UP + out * 0.2
	else:
		var lift := clampf(l.swing_t * (1.0 - l.swing_t) * 4.0, 0.0, 1.0) if l.state == Limb.SWING else 0.0
		hock = foot + (Vector3.UP * 0.9 - fwd * lerpf(0.42, 0.95, lift)).normalized() * shin
		pole = fwd * (1.0 if forge.legs[i][4] < 0.5 else -1.0) + _right() * l.side * 0.15
	var knee := Sanctum.bend(l.root, hock, pole, l.bones[0], l.bones[1])
	# If the leg is too short for it, the foot gives way and not the bone.
	hock = knee + knee.direction_to(hock) * l.bones[1]
	l.joints[0] = l.root
	l.joints[1] = knee
	l.joints[2] = l.tip
	_hocks[i] = hock


# --- Drawing ------------------------------------------------------------------------------

func _dress() -> void:
	_skin = Tissue.material("hide")
	for q: Array in [["dark", _g.dark], ["pale", _g.pale], ["horn", _g.horn], ["gleam", _g.glow], ["scales", _g.scale], ["plates", _g.plates], ["bands", _g.bands], ["wet", _g.wet]]:
		_skin.set_shader_parameter(q[0], q[1])
	_view = MeshInstance3D.new()
	_view.mesh = forge.mesh
	_view.material_override = _skin
	_view.top_level = true
	add_child(_view)


func recolour() -> void:
	pass


func _set_bone(b: int, now: Transform3D) -> void:
	var m := now * _undo[b]
	_pose[b * 3] = Vector4(m.basis.x.x, m.basis.y.x, m.basis.z.x, m.origin.x)
	_pose[b * 3 + 1] = Vector4(m.basis.x.y, m.basis.y.y, m.basis.z.y, m.origin.y)
	_pose[b * 3 + 2] = Vector4(m.basis.x.z, m.basis.y.z, m.basis.z.z, m.origin.z)


func _draw_body() -> void:
	var from := forge.pelvis
	var up := Vector3.UP
	for b in forge.trunk.size() - 1:
		var a := _tail[b] if b < from else _spine[b - from]
		var c := _tail[b + 1] if b + 1 < from else _spine[b + 1 - from]
		var along := (c - a).normalized()
		_set_bone(b, BeastForge.frame(a, c, up.rotated(along, _roll) if _roll != 0.0 else up))
	var at := _spine[_spine.size() - 1]
	var b := Basis(Vector3.UP, yaw + _look.x) * Basis(Vector3.RIGHT, _look.y - 0.10)
	if act == Do.HOLD:
		b = b * Basis(Vector3.BACK, sin(act_t * 19.0 + 0.6) * 0.5 * exp(-act_t * 1.1))
	b = b * Basis(Vector3.BACK, _roll * 0.8)
	var skull := BeastForge.frame(at, at + b * Vector3.FORWARD, b * Vector3.UP)
	_set_bone(forge.head, skull)
	var hinge := forge.rest[forge.head].affine_inverse() * forge.rest[forge.jaw]
	_set_bone(forge.jaw, skull * Transform3D(Basis(Vector3.RIGHT, -gape * 0.85), Vector3.ZERO) * hinge)
	var fwd := _forward()
	for i in limbs.size():
		var l := limbs[i]
		var q: Array = forge.legs[i]
		var first: int = q[0]
		var j: PackedVector3Array = q[1]
		var creeps := _g.kind == BeastForge.Kind.CREEPER
		var aim := Vector3.UP if creeps else (Vector3.UP * 0.2 + fwd)
		var foot := l.tip + Vector3.UP * j[3].y
		var hock: Vector3 = _hocks.get(i, Vector3.ZERO)
		_set_bone(first, BeastForge.frame(l.joints[0], l.joints[1], aim))
		_set_bone(first + 1, BeastForge.frame(l.joints[1], hock, aim))
		_set_bone(first + 2, BeastForge.frame(hock, foot, aim))
		var toe := (foot - l.root) * Vector3(1, 0, 1) if creeps else fwd
		toe = toe.normalized() - Vector3.UP * (0.18 + 0.7 * (4.0 * l.swing_t * (1.0 - l.swing_t) if l.state == Limb.SWING else 0.0))
		_set_bone(first + 3, BeastForge.frame(foot, foot + toe, aim))
	_skin.set_shader_parameter("bones", _pose)
	_skin.set_shader_parameter("gore", gore)
	_skin.set_shader_parameter("eyes", clampf(health * 4.0, 0.0, 1.0) * float(_blink <= 0.0))
	_view.custom_aabb = extent()
	status = Do.keys()[act].to_lower()
