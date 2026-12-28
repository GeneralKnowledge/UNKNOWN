class_name MassPlan
extends Creature
## A soft body that travels by moving its own weight.
##
## 162 points form a skin around a volume. Nothing pushes the body along: it
## swells ahead of its contact patch and shrinks behind, so that gravity tips
## it over, and it hauls and shoves with whichever limbs reach the rock. Every
## external force passes through skin contact or a planted limb. Internal
## forces are kept momentum-free (see _shape).

const N := 162
const G := 9.8
const SUBSTEPS := 2

enum Job { PULL, BRACE, FEEL }

var p: PackedVector3Array = []
var v: PackedVector3Array = []
var normals: PackedVector3Array = []
var com: Vector3
var com_v := Vector3.ZERO
var spin := Vector3.ZERO
var disorder := 0.0        ## 1 = no idea which way up it is
var braced := 0            ## limbs currently absorbing an impact
var braces := 0            ## impacts anticipated
var impacts := 0
var worst_jolt := 0.0      ## largest speed lost within 0.1 s
var buckled := 0
var tangle := 0.0          ## share of the skin that is inside out
var squeeze := 1.0         ## 1 = relaxed, lower = drawn out thin

var _q: PackedVector3Array = []
var _before: PackedVector3Array = []
var _rest_r: PackedFloat32Array = []
var _rest: PackedVector3Array = []
var _edge_len: PackedFloat32Array = []
var _strain: PackedFloat32Array = []
var _near: Array[PackedInt32Array] = []
var _contact: PackedByteArray = []
var _contact_n: PackedVector3Array = []
var _air: PackedFloat32Array = []        ## how far off the rock was, last time it was asked
var _air_at: PackedVector3Array = []     ## and from where
var _push: PackedVector3Array = []
var _job: PackedInt32Array = []
var _lie: Array[PackedInt32Array] = []       ## per limb, 3 skin points per joint
var _lie_w: Array[PackedFloat32Array] = []   ## and their weights
var _sunk: PackedFloat32Array = []           ## how far each is pressed into the flesh
var _lead := Vector3.FORWARD
var _err := Vector3.ZERO      ## horizontal velocity it wants minus what it has
var _impact_until := 0.0
var _wall_p := Vector3.ZERO
var _wall_n := Vector3.UP
var _bracing := 0
var _speed_log: Array[Vector3] = []
var _stall := 0.0
var _passage := false       ## the way ahead is open, if tight
var _surface: MassSurface
var _on_ground := 0
var _pose := Basis.IDENTITY  ## best rigid fit of the flesh to its rest shape


var _crowd: Crowd


func jolt(at: Vector3, push: Vector3) -> void:
	for i in p.size():
		v[i] += push * clampf(1.3 - p[i].distance_to(at) * 0.5, 0.15, 1.0)


func centre() -> Vector3:
	return com


func distance_to(q: Vector3) -> float:
	var d := INF
	for a in p:
		d = minf(d, a.distance_to(q))
	return d if com.distance_to(q) > cfg.body_size else 0.0


func extent() -> AABB:
	var r := cfg.body_size * 2.2 + cfg.limb_length
	return AABB(com - Vector3.ONE * r, Vector3.ONE * r * 2.0)


func _grow(at: Vector3) -> void:
	nav.climbs = false
	mind.climbs = false
	MassSurface.prepare_cage()
	var pts := MassSurface.cage_points
	var lobes := []
	for _k in 7:
		lobes.append([Vector3(rng.randfn(), rng.randfn(), rng.randfn()).normalized(), rng.randf_range(-0.22, 0.34) * (0.3 + cfg.asymmetry)])
	for i in N:
		var r := 1.0
		for l in lobes:
			r += l[1] * pow(maxf(pts[i].dot(l[0]), 0.0), 3.0)
		_rest_r.append(r * cfg.body_size)
		_rest.append(pts[i] * _rest_r[i])
	var drop := cave.trace(at, Vector3.DOWN, 20.0)
	com = at + Vector3.DOWN * maxf(drop - cfg.body_size * 1.15, 0.0)
	for i in N:
		p.append(com + _rest[i])
		v.append(Vector3.ZERO)
		normals.append(pts[i])
		_push.append(Vector3.ZERO)
		_strain.append(0.0)
		_near.append(PackedInt32Array())
	_contact.resize(N)
	_contact_n.resize(N)
	_air.resize(N)
	_air_at.resize(N)
	_q = p.duplicate()
	_before = p.duplicate()
	var e := MassSurface.cage_edges
	for k in range(0, e.size(), 2):
		_edge_len.append(_rest[e[k]].distance_to(_rest[e[k + 1]]))
		_near[e[k]].append(e[k + 1])
		_near[e[k + 1]].append(e[k])
	# Scatter limbs evenly over the skin, then disturb them.
	var taken := {}
	for i in cfg.limb_count:
		var y := 1.0 - 2.0 * (i + 0.5) / cfg.limb_count
		var a := i * 2.39996 + rng.randf_range(-1, 1) * cfg.asymmetry
		var u := Vector3(cos(a) * sqrt(1 - y * y), y, sin(a) * sqrt(1 - y * y))
		var l := Limb.new()
		l.build(i, _edit(i).get("joints", cfg.limb_joints), cfg.limb_length, cfg.limb_thickness, _dice("limb", i), cfg.limb_variation, _edit(i).get("arm", _is_arm(i)))
		l.edit(_edit(i), cfg.joint_range)
		l.group = _closest(u, taken)
		taken[l.group] = true
		l.tuck = 1.0
		l.root = p[l.group]
		l.tip = l.root
		l.target = l.root
		l.state = Limb.FOLDED
		l.timer = rng.randf() * 1.5
		limbs.append(l)
		_job.append(Job.PULL)
		_plan_fold(l)
	# Some of them are in there up to the back.
	for k in clampi(cfg.limb_count / 9, 0, faces.size() / 2):
		var t := Torso.new()
		t.host = _closest(Vector3(rng.randfn(), rng.randfn(), rng.randfn()).normalized(), taken)
		for q in N:
			if MassSurface.cage_points[q].dot(MassSurface.cage_points[t.host]) > cos(0.30 / cfg.body_size):
				taken[q] = true
		t.roll = rng.randf() * TAU
		t.size = rng.randf_range(0.94, 1.08)
		torsos.append(t)
	for i in range(torsos.size(), faces.size()):
		var f := faces[i]
		f.host = _closest(Vector3(rng.randfn(), rng.randfn(), rng.randfn()).normalized(), taken)
		taken[f.host] = true
		f.scale = rng.randf_range(0.95, 1.25)
		f.roll = rng.randf() * TAU


func place(at: Vector3) -> void:
	var to := at + Vector3.DOWN * maxf(cave.trace(at, Vector3.DOWN, 20.0) - cfg.body_size * 1.15, 0.0)
	com = to
	com_v = Vector3.ZERO
	spin = Vector3.ZERO
	for i in N:
		p[i] = to + _rest[i]
		v[i] = Vector3.ZERO
		_air[i] = 0.0
	_q = p.duplicate()
	_before = p.duplicate()
	_speed_log.clear()
	for l in limbs:
		l.state = Limb.FOLDED
		l.tuck = 1.0
		l.root = p[l.group]
		l.tip = l.root
		l.target = l.root
	nav.invalidate()


## Choose how a limb lies when it is folded away: along the skin from the
## shoulder, back on itself at the elbow, back again at the wrist.
func _plan_fold(l: Limb) -> void:
	var u := MassSurface.cage_points[l.group]
	var t := u.cross(Vector3(rng.randfn(), rng.randfn(), rng.randfn())).normalized()
	var turn := 1.0 if rng.randf() < 0.5 else -1.0
	var at := PackedInt32Array([l.group, l.group, l.group])
	var weights := PackedFloat32Array([1.0, 0.0, 0.0])
	for b in l.bones:
		var axis := u.cross(t).normalized()
		var angle := b / cfg.body_size
		u = u.rotated(axis, angle)
		t = t.rotated(axis, angle)
		# The three nearest skin points carry this joint.
		var near := []
		for i in N:
			near.append([MassSurface.cage_points[i].distance_squared_to(u), i])
		near.sort_custom(func(a: Array, c: Array) -> bool: return a[0] < c[0])
		var sum := 0.0
		for k in 3:
			sum += 1.0 / (near[k][0] + 0.002)
		for k in 3:
			at.append(near[k][1])
			weights.append(1.0 / (near[k][0] + 0.002) / sum)
		t = t.rotated(u, turn * rng.randf_range(2.35, 2.85))
		turn *= -1.0 if rng.randf() < 0.75 else 1.0
	_lie.append(at)
	_lie_w.append(weights)
	_sunk.append(0.0)
	l.folded.resize(l.joints.size())


## Lay the folded pose on the skin as it is now.
func _lay(i: int, l: Limb, dt: float) -> void:
	var at := _lie[i]
	var w := _lie_w[i]
	var pressed := 0.0
	for j in range(1, l.folded.size()):
		var a := at[j * 3]
		var b := at[j * 3 + 1]
		var c := at[j * 3 + 2]
		var n := normals[a] * w[j * 3] + normals[b] * w[j * 3 + 1] + normals[c] * w[j * 3 + 2]
		if _contact[a] == 1:
			pressed = 1.0
		# Each fold lies on top of the one before; under its own weight the
		# body presses them into itself.
		var lift := lerpf(0.055 * cfg.body_size + l.radii[j] * (0.5 + 0.8 * (j - 1)), -l.radii[j], _sunk[i])
		l.folded[j] = p[a] * w[j * 3] + p[b] * w[j * 3 + 1] + p[c] * w[j * 3 + 2] + n * lift
	l.folded[0] = l.root
	_sunk[i] = move_toward(_sunk[i], pressed, dt * 5.0)


func _closest(u: Vector3, taken: Dictionary) -> int:
	var best := 0
	var score := -INF
	for i in N:
		var s := MassSurface.cage_points[i].dot(u) - (10.0 if taken.has(i) and taken.size() < N else 0.0)
		if s > score:
			score = s
			best = i
	return best


func _dress() -> void:
	super()
	_surface = MassSurface.new()
	_surface.setup(rng, _rest, cfg.body_size, 46)
	add_child(_surface)
	_crowd = Crowd.new()
	_crowd.setup(_rest, roundi(cfg.body_size * cfg.body_size * 26.0 * 0.85 * Quality.current().clutter), rng, cfg.rng_seed)
	add_child(_crowd)


func _live(dt: float) -> void:
	mind.tick(dt, com, com.distance_to(mind.goal) < 3.0 + cfg.body_size)
	_choose_direction(dt)
	_anticipate()
	_push.fill(Vector3.ZERO)
	_work_limbs(dt)
	var h := dt / SUBSTEPS
	for _s in SUBSTEPS:
		_step(h)
	HubPlan._cage_normals(p, normals)
	_measure(dt)


# --- Intent ------------------------------------------------------------------------

func _choose_direction(dt: float) -> void:
	var dir := nav.steer(com, mind.goal, dt, cfg.body_size + 1.0, cfg.body_size * 0.75)
	dir.y *= 0.5
	if dir != Vector3.ZERO:
		_lead = _lead.slerp(dir.normalized(), 1.0 - exp(-2.5 * dt)).normalized() if _lead.dot(dir) > -0.98 else dir.normalized()
	_passage = cave.trace(com, _lead, cfg.body_size * 2.6) > cfg.body_size * 2.5 \
			or cave.trace(com - Vector3.UP * cfg.body_size * 0.4, _lead, cfg.body_size * 2.6) > cfg.body_size * 2.5
	var want := _lead * cfg.speed * lerpf(0.45, 1.0, clampf(squeeze * 2.5 - 1.5, 0.0, 1.0)) * mind.drive * (1.0 - disorder) - com_v
	want.y = 0.0
	_err = (want / maxf(cfg.speed, 0.5) * 1.8).limit_length(1.0)
	# How much room is there in the direction of travel?
	# Measured wall to wall: one wall close by is only a wall.
	var room := INF
	for reach in [0.0, 0.9, 1.7, 2.4]:
		room = minf(room, _gap(com + _lead * cfg.body_size * reach))
	var fits := clampf(room / (cfg.body_size * 2.4), 0.5, 1.0)
	squeeze = lerpf(squeeze, fits if mind.drive > 0.1 else 1.0, 1.0 - exp(-1.8 * dt))


## Narrowest span across the direction of travel at q.
func _gap(q: Vector3) -> float:
	var s := cave.probe(q)
	if s.w < 0.3:
		q += Vector3(s.x, s.y, s.z) * (0.3 - s.w)
	var side := _lead.cross(Vector3.UP).normalized()
	var most := cfg.body_size * 2.2
	return minf(cave.trace(q, side, most) + cave.trace(q, -side, most),
			cave.trace(q, Vector3.UP, most) + cave.trace(q, Vector3.DOWN, most))


## Is it about to hit something? Then limbs on that side get told, and each
## decides, late or not at all, to do something about it.
func _anticipate() -> void:
	var speed := com_v.length()
	if speed < 1.6 or Senses.now < _impact_until:
		return
	var dir := com_v / speed
	if squeeze < 0.85 or _passage and dir.dot(_lead) > 0.75:
		return      # That is not a wall, that is the way in.
	var clear := cave.trace(com, dir, 9.0) - cfg.body_size
	var left := clear / speed
	if left > 1.1:
		return
	var hit := com + dir * (clear + cfg.body_size)
	var s := cave.probe(hit)
	var wall := Vector3(s.x, s.y, s.z)
	if wall.dot(dir) > -0.45:
		return
	_impact_until = Senses.now + 1.4
	_wall_p = hit
	_wall_n = wall
	braces += 1
	var skill := cfg.brace_skill * (1.0 - disorder)
	for i in limbs.size():
		var l := limbs[i]
		if l.state == Limb.LIMP or rng.randf() > skill:
			continue
		# It is still rolling. Use the arms that will be in front by then.
		var root := _foresee(p[l.group], left * 0.8)
		var out := com.direction_to(root - com_v * left * 0.8)
		if out.dot(dir) < 0.15:
			continue
		var spread := out - dir * out.dot(dir)
		if Foothold.find(cave, root, hit + spread * cfg.body_size * 1.1, wall, l.length + 0.6, rng, 3, 0.2):
			var time := clampf(left * 0.8, 0.12, 0.55)
			_send(i, l, Job.BRACE, Foothold.point, Foothold.normal, maxf(left * 0.8 - time, 0.0) + rng.randf_range(0.0, 0.08), time)


## Where a point of the body will be in t seconds, if it goes on rolling.
func _foresee(q: Vector3, t: float) -> Vector3:
	var w := spin.length()
	var r := q - com
	if w > 0.05:
		r = r.rotated(spin / w, w * t)
	return com + com_v * t + r


# --- Limbs --------------------------------------------------------------------------

func _work_limbs(dt: float) -> void:
	_bracing = braced
	braced = 0
	var busy := 0
	var feeling := 0
	for l in limbs:
		busy += int(l.state == Limb.PLANTED or l.state == Limb.SWING)
		feeling += int(l.state == Limb.REACH)
	# Only as many arms as the work needs. The rest stay folded and still.
	var effort := clampf(_err.length() + (1.0 - squeeze) * 2.0 + _stall, 0.0, 1.0)
	var most := ceili(limbs.size() * lerpf(0.12, 0.45, effort)) if mind.drive > 0.05 else 0
	var curious := roundi(cfg.curiosity * (4.0 if mind.state == Mind.LISTEN else 1.0))
	for i in limbs.size():
		var l := limbs[i]
		var host := l.group
		var out := normals[host]
		l.root = p[host] - out * 0.06
		l.pole = (out + Vector3.UP * 0.6).normalized()
		l.timer -= dt
		if l.state == Limb.FOLDED and l.tuck >= 1.0 and l.timer > 0.0:
			# Most of them, most of the time: put away, with nothing to decide yet.
			l.target = l.root + out * l.length * 0.5
			l.curl = lerpf(l.curl, 0.75, minf(dt * 3.0, 1.0))
			_lay(i, l, dt)
			l.lie(dt, 9.0)
			continue
		match l.state:
			Limb.FOLDED:
				l.tuck = move_toward(l.tuck, 1.0, dt * 1.35)
				# Swing it in from outside; through the shoulder there is no way.
				var aside := l.root.direction_to(l.tip)
				l.target = l.root + aside.slerp(out, minf(dt * 3.0, 1.0)) * maxf(l.root.distance_to(l.tip), l.length * 0.5) if aside.dot(out) > -0.95 else l.root + out * l.length * 0.5
				l.curl = lerpf(l.curl, 0.75, minf(dt * 3.0, 1.0))
				if l.timer <= 0.0 and l.tuck > 0.98:
					l.timer = rng.randf_range(0.10, 0.25)
					if disorder < 0.35:
						if busy < most and _plan_hold(i, l, out):
							busy += 1
						elif feeling < curious and _plan_touch(i, l, out):
							feeling += 1
			Limb.SWING:
				if l.delay > 0.0:
					l.delay -= dt
				else:
					var there := l.follow_through(dt, out)
					l.tuck = minf(l.tuck, 1.0 - l.swing_t / 0.85)
					# The hand opens as it nears the rock.
					l.curl = lerpf(0.75, 0.05, smoothstep(0.35, 0.95, l.swing_t))
					var still := l.swing_time * (1.0 - l.swing_t)
					if there and l.hand().distance_to(l.swing_to) < 0.3 and l.root.distance_to(l.swing_to) < l.length * 1.02:
						l.state = Limb.PLANTED
						l.tuck = 0.0
						l.target = l.swing_to
						l.normal = l.swing_normal
						l.timer = 1.6
						stepped.emit(l.target, 1.0)
					elif (there and l.timer <= 0.0) or _foresee(l.root, still).distance_to(l.swing_to) > l.length * 1.25 + 0.3:
						_fold(l)     # It can tell already that it will not get there.
					if there:
						l.swing_t = 0.999
			Limb.PLANTED:
				l.tuck = 0.0
				_exert(i, l)
			Limb.REACH:
				# Out to one place, rest there, and back.
				l.follow_through(dt, out)
				l.tuck = minf(l.tuck, 1.0 - l.swing_t / 0.85)
				l.curl = lerpf(0.75, 0.22, smoothstep(0.4, 1.0, l.swing_t))
				if l.timer <= 0.0 or l.root.distance_to(l.swing_to) > l.length * 1.3:
					_fold(l)
			Limb.LIMP:
				# Hangs from the body, or trails behind it.
				l.tuck = move_toward(l.tuck, 0.0, dt * 2.0)
				var hang := l.root + (Vector3.DOWN + out * 0.5 - com_v * 0.15).normalized() * l.length * 0.7
				var s := cave.probe(hang)
				if s.w < 0.05:
					hang += Vector3(s.x, s.y, s.z) * (0.05 - s.w)
				l.ease_towards(hang, 4.0, dt)
				l.curl = lerpf(l.curl, 0.5, minf(dt * 3.0, 1.0))
				if l.timer <= 0.0:
					_fold(l)
		if l.state == Limb.FOLDED and l.tuck >= 1.0:
			# Wholly folded, so where the hand would have been does not come into it.
			_lay(i, l, dt)
			l.lie(dt, 9.0)
			continue
		l.solve()
		if l.tuck > 0.0:
			_lay(i, l, dt)
			l.unfold()
		l.limber(dt, 30.0 if l.state == Limb.PLANTED or _job[i] == Job.BRACE else 9.0)
		# Flesh does not let skin and rock share space with an elbow.
		if l.state != Limb.FOLDED:
			l.clear_of(cave)
		if draw_debug and l.state != Limb.FOLDED:
			var c := Color.GREEN
			if l.state == Limb.LIMP:
				c = Color.GRAY
			elif _job[i] == Job.BRACE:
				c = Color.RED
			elif l.state == Limb.REACH:
				c = Color.VIOLET
			_line(l.root, l.tip, c)
	if draw_debug:
		_line(com, com + com_v, Color.YELLOW)
		_line(com, com + _lead * 3.0, Color.DODGER_BLUE)


## Decide on a movement now that will finish later.
func _send(i: int, l: Limb, job: Job, to: Vector3, n: Vector3, delay: float, time: float) -> void:
	if l.tuck >= 1.0:
		l.tip = l.root + normals[l.group] * l.length * 0.5
	l.reach(to, n, time, 0.1)
	l.state = Limb.SWING
	l.delay = delay
	l.timer = delay + time + 0.25
	_job[i] = job


## Is there a moment coming when this arm will be low and in front? Then that
## is when its hand must already be on the rock, and it sets out in time.
func _plan_hold(i: int, l: Limb, out: Vector3) -> bool:
	var rolling := spin.length() > 0.5 and squeeze > 0.85
	for k in 7 if rolling else 1:
		var t := 0.75 + 0.2 * k
		var root := _foresee(l.root, t) if rolling else l.root + com_v * t
		var then := out.rotated(spin.normalized(), spin.length() * t) if rolling else out
		var ahead := then.dot(_lead)
		var ideal: Vector3
		if ahead > 0.1 and then.y < 0.35:
			ideal = root + (_lead * 0.75 + then * 0.5 + Vector3.DOWN * 0.55).normalized() * l.length * 0.8
		elif not rolling and ahead > -0.35 and then.y < 0.6:
			# Flank and rear limbs push off from where they are.
			ideal = root + (then * 0.6 - _lead * 0.4 + Vector3.DOWN * 0.7) * l.length * 0.6
		else:
			continue
		if not Foothold.find(cave, root, ideal, Vector3.UP, l.length * 0.97, rng, 3, 0.25):
			continue
		if _spoken_for(Foothold.point):
			continue
		var time := clampf(0.55 + 0.12 * l.length, 0.6, t)
		_send(i, l, Job.PULL, Foothold.point, Foothold.normal, t - time, time)
		return true
	return false


## No two hands want the same stone.
func _spoken_for(q: Vector3) -> bool:
	for l in limbs:
		if (l.state == Limb.SWING or l.state == Limb.PLANTED) and l.swing_to.distance_squared_to(q) < 0.12:
			return true
	return false


## Put a hand on something, to know what it is.
func _plan_touch(i: int, l: Limb, out: Vector3) -> bool:
	if out.y < -0.3 or com_v.length() > 1.2:
		return false
	var toward := (out + com.direction_to(mind.attention) * 0.7).normalized()
	if toward.dot(out) < 0.4:
		return false
	var to := l.root + toward * l.length * rng.randf_range(0.7, 0.92)
	var n := toward
	if Foothold.find(cave, l.root, to, -toward, l.length * 0.95, rng, 3, 0.2):
		to = Foothold.point
		n = Foothold.normal
	var time := rng.randf_range(1.1, 2.0)
	_send(i, l, Job.FEEL, to, n, 0.0, time)
	l.state = Limb.REACH
	l.timer = time + rng.randf_range(1.0, 3.5)
	return true


func _fold(l: Limb) -> void:
	l.state = Limb.FOLDED
	l.timer = rng.randf_range(0.1, 0.7)


## A planted limb transmits force between the rock and the skin it grows from.
func _exert(i: int, l: Limb) -> void:
	var d := l.target - l.root
	var len := maxf(d.length(), 0.01)
	var dir := d / len
	if len > l.length * 1.08 or l.timer < -0.4:
		_fold(l)
		return
	# Drawn thin, it rolls badly and has to haul.
	var full := N * G * 0.085 * (1.0 + 2.5 * (1.0 - squeeze)) * cfg.grip * pow(cfg.limb_thickness / 0.085, 2.0) * l.power * (0.75 if l.has_hand else 1.3)
	var force := Vector3.ZERO
	if _job[i] == Job.BRACE:
		braced += 1
		# Ease to a stop over the distance that is left, sharing the work.
		# Too few arms, or too fast, and each is asked for more than it has.
		var closing := maxf(-com_v.dot(_wall_n), 0.0)
		var left := maxf((com - _wall_p).dot(_wall_n) - cfg.body_size * 0.62, 0.15)
		var stop := closing * closing / (2.0 * left) * N / maxf(_bracing, 1.0)
		var recoil := full * cfg.collision_response * maxf(0.7 - len / l.length, 0.0)
		var f := stop / maxf(-dir.dot(_wall_n), 0.35) + recoil
		l.load = f / maxf(full, 0.01)
		if l.load > 5.0 and rng.randf() < 0.12:
			# The elbow gives way.
			buckled += 1
			l.state = Limb.LIMP
			l.timer = rng.randf_range(0.8, 2.2)
			return
		force = -dir * minf(f, full * 5.0)
	else:
		var ahead := d.dot(_lead)
		if ahead > 0.0:
			force = dir * full * clampf(dir.dot(_err) * 1.3, 0.0, 1.0)
		else:
			# It has rolled past its own hand: stop hauling, start shoving.
			force = -dir * full * clampf(-dir.dot(_err) * 1.3, 0.0, 1.0) * clampf(1.4 - len / l.length, 0.0, 1.0)
			if len < l.length * 0.22 or normals[l.group].y > 0.6:
				_fold(l)
				return
	# Spread through the shoulder, or the skin would tear.
	var ring := _near[l.group]
	var share := force / (ring.size() + 2.0)
	_push[l.group] += share * 2.0
	for k in ring:
		_push[k] += share


# --- Flesh ----------------------------------------------------------------------------

func _step(h: float) -> void:
	com = Vector3.ZERO
	for q in p:
		com += q
	com /= N
	# Viscera slide towards where it wants to go. Same mass, moved.
	# In a tight place it stops rolling and crawls: tumbling would jam it.
	var lean := _err * (1.0 - disorder) * clampf(squeeze * 3.3 - 2.0, 0.0, 1.0)
	var inv := 1.0 / cfg.body_size
	var damp := 1.0 - exp(-lerpf(7.0, 2.2, cfg.flexibility) * h)
	for i in N:
		var r := p[i] - com
		var w := clampf(1.0 + 1.25 * r.dot(lean) * inv, 0.0, 3.0)
		var a := _push[i]
		a.y -= G * w
		var u := v[i] + a * h
		u = u.lerp(com_v + spin.cross(r), damp)
		_q[i] = p[i] + u * h
	_shape(lean)
	# Wedged tight it sweats: slick enough for its arms to drag it through.
	var mu := 0.55 * clampf((squeeze - 0.55) * 2.5, 0.08, 1.0)
	for i in N:
		# With two metres of air round it, it cannot have touched anything until it
		# has moved that far. Half that, because the rock is rough.
		var free := _air[i] * 0.5 - 0.05
		if free > 0.0 and _q[i].distance_squared_to(_air_at[i]) < free * free:
			_contact[i] = 0
			continue
		var s := cave.probe(_q[i])
		_air[i] = s.w
		_air_at[i] = _q[i]
		if s.w < 0.05:
			var n := Vector3(s.x, s.y, s.z)
			var q := _q[i] + n * (0.05 - s.w)
			# Dry friction: skin in contact mostly stays where it is.
			var slide := q - p[i]
			slide -= n * slide.dot(n)
			_q[i] = q - slide * mu
			_contact[i] = 1
			_contact_n[i] = n
		else:
			_contact[i] = 0
	for i in N:
		var u := ((_q[i] - p[i]) / h).limit_length(25.0)
		if _contact[i] == 1:
			# Flesh lands, it does not ping: cap how fast skin leaves the rock.
			var away := u.dot(_contact_n[i])
			var most := lerpf(0.05, 1.2, cfg.collision_response)
			if away > most:
				u -= _contact_n[i] * (away - most)
		v[i] = u
		p[i] = _q[i]


## Internal elasticity. Each part moves pairs in opposite directions, or has its
## mean removed, so the flesh can change shape but cannot propel itself.
func _shape(lean: Vector3) -> void:
	var c := Vector3.ZERO
	for q in _q:
		c += q
	c /= N
	var limp := 1.0 - 0.65 * disorder
	var core := lerpf(0.22, 0.05, cfg.flexibility) * limp
	var thin := squeeze
	var long := minf(1.0 / (thin * thin), 1.7)
	var up_lean := lean * 0.8 + Vector3.UP * 0.5 * lean.length()
	_fit_pose(_q, c)
	var mean := Vector3.ZERO
	# Folded through itself, it has to remember its shape to find it again.
	var memory := lerpf(0.10, 0.02, cfg.flexibility) * limp + 0.30 * clampf(tangle * 5.0 - 0.3, 0.0, 1.0)
	for i in N:
		var r := _q[i] - c
		var len := maxf(r.length(), 0.01)
		var dir := r / len
		var axial := dir.dot(_lead)
		var size := lerpf(thin, long, axial * axial) if thin < 0.98 else 1.0
		size *= 1.0 + 0.20 * dir.dot(up_lean) - 0.16 * disorder * dir.y
		var goal := _rest_r[i] * size
		_strain[i] = len / _rest_r[i] - 1.0
		# Mostly hydrostatic, with a little memory of what it used to be.
		var move := dir * (goal - len) * core + (_pose * _rest[i] * size - r) * memory
		_q[i] += move
		_before[i] = r
	var e := MassSurface.cage_edges
	var k := 0
	var stiff := lerpf(0.42, 0.14, cfg.flexibility) * limp
	for m in range(0, e.size(), 2):
		var a := e[m]
		var b := e[m + 1]
		var d := _q[b] - _q[a]
		var len := maxf(d.length(), 0.001)
		var natural := _edge_len[k]
		if thin < 0.98:
			var along := d.dot(_lead) / len
			natural *= lerpf(thin, long, along * along)
		var move := d * (stiff * (len - natural) / len)
		_q[a] += move
		_q[b] -= move
		k += 1
	# Pressure: the body is mostly water.
	var fc := MassSurface.cage_faces
	var volume := 0.0
	for f in range(0, fc.size(), 3):
		volume += (_q[fc[f]] - c).dot((_q[fc[f + 2]] - c).cross(_q[fc[f + 1]] - c))
	volume = volume / 6.0
	# It breathes out to get through.
	var want := 4.05 * pow(cfg.body_size, 3.0) * lerpf(0.72, 1.0, clampf(squeeze * 2.5 - 1.5, 0.0, 1.0))
	var swell := clampf((want - volume) / want, -0.3, 0.3) * cfg.body_size * 0.22
	# Remove the net push and the net turn from everything above: it may not
	# lift itself by its own hair.
	for i in N:
		_q[i] += normals[i] * swell
		mean += _q[i] - c - _before[i]
	mean /= N
	var turn := Vector3.ZERO
	for i in N:
		turn += _before[i].cross(_q[i] - c - _before[i] - mean)
	turn = _spin_of(_before, Vector3.ZERO, turn)
	for i in N:
		_q[i] -= mean + turn.cross(_before[i])


## Angular velocity of these points, given their angular momentum. Uses the
## full inertia tensor: a long body spins differently about each axis.
func _spin_of(points: PackedVector3Array, c: Vector3, momentum: Vector3) -> Vector3:
	var xx := 0.001
	var yy := 0.001
	var zz := 0.001
	var xy := 0.0
	var xz := 0.0
	var yz := 0.0
	for q in points:
		var r := q - c
		xx += r.x * r.x
		yy += r.y * r.y
		zz += r.z * r.z
		xy += r.x * r.y
		xz += r.x * r.z
		yz += r.y * r.z
	return Basis(Vector3(yy + zz, -xy, -xz), Vector3(-xy, xx + zz, -yz), Vector3(-xz, -yz, xx + yy)).inverse() * momentum


func _measure(dt: float) -> void:
	com = Vector3.ZERO
	com_v = Vector3.ZERO
	_on_ground = 0
	for i in N:
		com += p[i]
		com_v += v[i]
		_on_ground += _contact[i]
	com /= N
	com_v /= N
	var folded := 0
	for i in N:
		folded += int(normals[i].dot(p[i] - com) < 0.0)
	tangle = lerpf(tangle, float(folded) / N, 1.0 - exp(-6.0 * dt))
	var angular := Vector3.ZERO
	for i in N:
		var r := p[i] - com
		angular += r.cross(v[i] - com_v)
	spin = _spin_of(p, com, angular)
	_speed_log.push_front(com_v)
	if _speed_log.size() > 6:
		_speed_log.pop_back()
	var before := _speed_log[_speed_log.size() - 1]
	var jolt := maxf(before.length() - com_v.length(), 0.0) if before.dot(com_v) > 0.0 else before.length()
	worst_jolt = maxf(worst_jolt, jolt)
	if jolt > (2.0 if squeeze > 0.8 else 3.0) and disorder < 0.5:
		impacts += 1
		struck.emit(com + before.normalized() * cfg.body_size, jolt)
		# A caught impact is a stumble. An uncaught one is a catastrophe.
		disorder = clampf(jolt * lerpf(0.42, 0.10, clampf(braced / 5.0, 0.0, 1.0)), 0.0, 1.0)
		if disorder > 0.4:
			for l in limbs:
				if l.state == Limb.PLANTED and rng.randf() < disorder:
					l.state = Limb.LIMP
					l.timer = rng.randf_range(0.5, 2.0)
	disorder = move_toward(disorder, 0.0, dt * 0.28)
	# Going nowhere for a while: thrash, lose the plot, try again.
	_stall = _stall + dt if mind.drive > 0.2 and com_v.length() < 0.25 else 0.0
	if _stall > 4.0:
		_stall = 0.0
		disorder = 0.6
		nav.invalidate()
	distress = move_toward(distress, maxf(disorder, mind.alert * 0.5), dt * 2.0)


## Rotation that best maps the rest shape onto the current one (Müller et al.,
## "A Robust Method to Extract the Rotational Part of Deformations").
func _fit_pose(points: PackedVector3Array, c: Vector3) -> void:
	var ax := Vector3.ZERO
	var ay := Vector3.ZERO
	var az := Vector3.ZERO
	for i in N:
		var r := points[i] - c
		var q := _rest[i]
		ax += r * q.x
		ay += r * q.y
		az += r * q.z
	for _it in 3:
		var w := _pose.x.cross(ax) + _pose.y.cross(ay) + _pose.z.cross(az)
		w /= absf(_pose.x.dot(ax) + _pose.y.dot(ay) + _pose.z.dot(az)) + 0.001
		var a := w.length()
		if a < 0.0001:
			break
		_pose = Basis(w / a, minf(a, 1.0)) * _pose
	_pose = _pose.orthonormalized()


func _draw_body() -> void:
	_surface.upload(p, normals, _strain, extent())
	_crowd.upload(p, normals, extent(), every_picture)
	for k in torsos.size():
		var t := torsos[k]
		var n := normals[t.host]
		t.sink = move_toward(t.sink, 1.0 if _contact[t.host] == 1 else 0.0, 0.06)
		var y := (p[_near[t.host][0]] - p[t.host])
		y = (y - n * y.dot(n)).normalized().rotated(n, t.roll)
		# Chest outwards, the back lost in the rest.
		_put_torso(k, Transform3D(Basis(y.cross(n), y, n), p[t.host] + n * lerpf(0.02, -0.07, t.sink)), faces[k], 1.0 / 60.0)
	for i in range(torsos.size(), faces.size()):
		var f := faces[i]
		var n := normals[f.host]
		# "Up" on this face is a direction in the skin, so it tumbles too.
		var along := p[_near[f.host][0]] - p[f.host]
		var xf := HubPlan._face_transform(p[f.host], n, along, f)
		f.tick(1.0 / 60.0, xf, mind.attention, distress)
		f.put(head_view, i, xf)
	var doing: String = Mind.NAMES[mind.state]
	if disorder > 0.3:
		doing = "disorganised"
	elif braced > 0:
		doing = "bracing with %d limbs" % braced
	elif squeeze < 0.8:
		doing = "squeezing through"
	status = "%s, rolling at %.1f m/s, %d impacts (%d foreseen)" % [doing, com_v.length(), impacts, braces]


func _eye_seat(k: int) -> Transform3D:
	var c := (k * 37 + 11) % p.size()
	return Transform3D(_frame(Vector3.UP, normals[c]), p[c] + normals[c] * 0.03)


func _tail_mount() -> Transform3D:
	return Transform3D(HubPlan._basis_from_up(Vector3.UP, -_lead), com - _lead * cfg.body_size * 0.8)


func _head_mount() -> Transform3D:
	return Transform3D(HubPlan._basis_from_up(Vector3.UP, _lead), com + _lead * cfg.body_size * 0.9)
