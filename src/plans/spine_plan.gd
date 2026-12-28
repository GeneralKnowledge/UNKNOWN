class_name SpinePlan
extends Creature
## A long chain of segments, each carried by its own legs.
##
## The leading end picks a direction. Every other segment only knows where its
## neighbour is, how far the joint between them can bend, and where the rock
## is. Whether the animal gets round a corner is decided by those constraints,
## not by a rule. When it cannot, it notices, remembers the corner, and backs
## out the way it came: either end can lead.

const G := 9.8
const ITERATIONS := 7

var n := 0
var seg_len := 1.0
var p: PackedVector3Array = []
var v: PackedVector3Array = []
var ups: PackedVector3Array = []
var tangents: PackedVector3Array = []
var held: PackedFloat32Array = []     ## share of a segment's legs that are planted
var radius: PackedFloat32Array = []
var travel := 1                       ## +1 head leads, -1 tail leads
var progress := 1.0                   ## how much of the intended speed it achieves
var jams := 0
var refused := {}                     ## turns it has learned it cannot make
var touching := 0                     ## segments scraping rock

var _q: PackedVector3Array = []
var _gait := GaitClock.new()
var _host: PackedInt32Array = []
var _side: PackedFloat32Array = []
var _count_on: PackedInt32Array = []
var _jam := 0.0
var _was := PackedVector3Array([Vector3.INF, Vector3.INF, Vector3.INF])
var _backing := false
var _back_to := Vector3.ZERO
var _back_time := 0.0
var _cooldown := 0.0
var _replan := 0.0
var _rethink := false
var _turning_for := 0.0
var _turning := 0.0          ## side chosen for turning right round
var _goal := Vector3.INF
var _roam := 0.0
var _tick := 0
var _palps := 0
var _wish := Vector3.FORWARD
var _trunk: ChainRenderer


func jolt(at: Vector3, push: Vector3) -> void:
	for i in p.size():
		v[i] += push * clampf(1.0 - p[i].distance_to(at) * 0.4, 0.0, 1.0)


func centre() -> Vector3:
	return p[n / 2]


func eye() -> Vector3:
	return p[0]


func distance_to(q: Vector3) -> float:
	var d := INF
	for i in n:
		d = minf(d, p[i].distance_to(q) - radius[i])
	return maxf(d, 0.0)


func lead() -> int:
	return 0 if travel > 0 else n - 1


## Tightest circle the spine can physically follow.
func turning_radius() -> float:
	return seg_len / (2.0 * sin(max_bend() * 0.5))


func max_bend() -> float:
	return deg_to_rad(lerpf(4.0, 48.0, cfg.flexibility))


func extent() -> AABB:
	var b := AABB(p[0], Vector3.ZERO)
	for q in p:
		b = b.expand(q)
	return b.grow(cfg.limb_length + cfg.body_size)


func _grow(at: Vector3) -> void:
	n = maxi(cfg.segments, 4)
	seg_len = cfg.body_length / (n - 1)
	# Lay the body along a wide loop of tunnels, starting at `at`.
	var trail := _trail(at)
	for i in n:
		var q := trail[mini(i, trail.size() - 1)]
		var s := cave.probe(q)
		p.append(q)
		v.append(Vector3.ZERO)
		ups.append(Vector3(s.x, s.y, s.z))
		held.append(1.0)
		_count_on.append(0)
		tangents.append(Vector3.FORWARD)
		var t := float(i) / (n - 1)
		radius.append(cfg.body_size * (0.82 + 0.18 * sin(PI * pow(t, 0.6)) + 0.30 * exp(-t * 28.0)) * lerpf(1.0, 0.45, smoothstep(0.75, 1.0, t))
				* (1.0 + rng.randf_range(-0.2, 0.2) * cfg.asymmetry))
	_q = p.duplicate()
	# The tunnels may turn more sharply than it can. Settle before it wakes.
	for _i in 80:
		_satisfy(1.0)
	v.fill(Vector3.ZERO)
	_frames(1.0)
	var pairs := maxi(cfg.limb_count / 2, 1)
	for i in cfg.limb_count:
		var l := Limb.new()
		l.build(i, _edit(i).get("joints", cfg.limb_joints), cfg.limb_length, cfg.limb_thickness, _dice("limb", i), cfg.limb_variation, _edit(i).get("arm", _is_arm(i / 2)))
		l.edit(_edit(i), cfg.joint_range)
		var pair := i / 2
		var host := clampi(int((pair + 0.5) * n / pairs + rng.randf_range(-0.6, 0.6) * cfg.asymmetry), 0, n - 1)
		_host.append(host)
		_side.append(1.0 if i % 2 == 0 else -1.0)
		_count_on[host] += 1
		l.group = pair + (i % 2) * 4
		l.side = _side[i]
		l.primary = i < cfg.full_ik_limbs
		l.root = p[host]
		l.tip = p[host]
		l.target = l.tip
		l.state = Limb.REACH
		limbs.append(l)
	# Around the head, arms that never walk. They taste the way ahead.
	_palps = roundi(cfg.curiosity * 14.0)
	for i in _palps:
		var l := Limb.new()
		l.build(cfg.limb_count + i, cfg.limb_joints, cfg.limb_length, cfg.limb_thickness * 0.85, rng, cfg.limb_variation, true)
		_host.append(0)
		_side.append(TAU * (i + rng.randf() * 0.6) / _palps)
		l.root = p[0]
		l.tip = p[0]
		l.target = p[0]
		l.state = Limb.REACH
		limbs.append(l)
	_gait.setup(cfg.gait, cfg.limb_count)
	_gait.groups = maxi(_gait.groups, 2)
	for i in faces.size():
		var f := faces[i]
		if i < 5:
			# A cluster where a head should be.
			f.host = 0
			f.offset = [Vector3(0, -0.15, 1.0), Vector3(0.62, 0.35, 0.7), Vector3(-0.58, 0.15, 0.75), Vector3(0.1, 0.85, 0.5), Vector3(0.35, -0.7, 0.6)][i]
			f.scale = [1.2, 1.0, 1.05, 0.95, 1.0][i]
		else:
			f.host = rng.randi_range(2, n - 2)
			f.offset = Vector3(rng.randf_range(-1, 1), rng.randf_range(-0.2, 0.8), 0.0)
			f.scale = rng.randf_range(0.9, 1.1)
		f.roll = rng.randfn() * 0.5


func _trail(at: Vector3) -> PackedVector3Array:
	var here := cave.layout.locate(at)
	var room := here.room
	if room < 0:
		room = cave.layout.tunnels[here.tunnel].a
	# Walk outwards through the widest unused tunnels to get a spine's length.
	var way := PackedVector3Array([at, cave.layout.rooms[room].stand])
	var used := {}
	var total := way[0].distance_to(way[1])
	while total < cfg.body_length * 1.3:
		var best := -1
		for ti in cave.layout.links[room]:
			if not used.has(ti) and (best < 0 or cave.layout.tunnels[ti].radius * cave.layout.tunnels[ti].flat
					> cave.layout.tunnels[best].radius * cave.layout.tunnels[best].flat):
				best = ti
		if best < 0:
			break
		used[best] = true
		var t := cave.layout.tunnels[best]
		room = t.b if t.a == room else t.a
		total += t.length
		way.append(cave.layout.rooms[room].stand)
	var out := PackedVector3Array()
	var q := way[0]
	var k := 1
	while out.size() < n:
		out.append(q)
		var left := seg_len
		while k < way.size() and q.distance_to(way[k]) < left:
			left -= q.distance_to(way[k])
			q = way[k]
			k += 1
		q += (q.direction_to(way[k]) if k < way.size() else Vector3.FORWARD) * left
	# Settle onto the floor.
	for i in out.size():
		var drop := cave.trace(out[i], Vector3.DOWN, 20.0)
		out[i] += Vector3.DOWN * maxf(drop - cfg.ride_height, 0.0)
	return out


func _live(dt: float) -> void:
	_tick += 1
	var head := p[lead()]
	mind.tick(dt, eye(), head.distance_to(mind.goal) < 4.0)
	_navigate(dt)
	_drive_segments(dt)
	_satisfy(dt)
	_frames(1.0 - exp(-7.0 * dt))
	_judge_progress(dt)
	_walk_legs(dt)
	var strain := clampf(1.0 - progress, 0.0, 1.0) * mind.drive
	distress = move_toward(distress, maxf(strain, mind.alert * 0.4), dt * 0.8)


# --- Intent --------------------------------------------------------------------

func _navigate(dt: float) -> void:
	_replan -= dt
	_cooldown -= dt
	if _backing:
		_back_time -= dt
		var clear := p[0].distance_to(_back_to) < seg_len * 1.5
		if clear or _back_time <= 0.0:
			_backing = false
			travel = 1
			_plan(clear)
	elif _goal.distance_to(mind.goal) > 3.0 or _rethink:
		_rethink = false
		_plan(true)
	elif _turning_for > 4.5:
		# Swinging round is not working. Do anything else.
		_plan(true, true)
	elif _replan <= 0.0:
		_plan(false)
	var l := lead()
	nav.advance(p[l], 3.0)
	var dir := p[l].direction_to(nav.carrot(p[l]))
	# Corkscrew round the passage. Where "down" is wanders.
	_roam += dt * cfg.climbing * 0.35 * mind.drive
	var lean := sin(_roam) * PI * cfg.climbing
	var axis := tangents[l] * travel
	var favoured := Vector3.UP.rotated(axis.normalized(), lean) if axis.length() > 0.5 else Vector3.UP
	var up := ups[l]
	dir += (-favoured - up * -favoured.dot(up)) * 0.55 * cfg.climbing
	dir = dir - up * dir.dot(up) * 0.8
	_wish = _wish.lerp(dir.normalized(), 1.0 - exp(-3.5 * dt)).normalized()


## Three ways to get anywhere: carry on, lead with the tail, or back up until
## the head is somewhere it has room to choose differently. `must_change` is
## set after a jam, when carrying on is known not to work.
func _plan(may_swap: bool, must_change := false) -> void:
	_replan = 6.0
	_goal = mind.goal
	_turning = 0.0
	_turning_for = 0.0
	var r := turning_radius()
	var width := cfg.body_size * 1.3
	var end := lead()
	var best := cave.layout.route(p[end], _goal, tangents[end] * travel, r, width, refused)
	if not may_swap:
		nav.adopt(best, _goal)
		return
	var least := best.cost + (250.0 if must_change else 0.0)
	var choice := -1
	var other := n - 1 - end
	var swapped := cave.layout.route(p[other], _goal, tangents[other] * -travel, r, width, refused)
	if swapped.cost + 25.0 < least:
		least = swapped.cost + 25.0
		best = swapped
		choice = -2
	for k in range(4, n - 3, 3):
		var again := cave.layout.route(p[k], _goal, tangents[k], r, width, refused)
		var c := again.cost + 2.0 * k * seg_len + 6.0
		if c < least:
			least = c
			choice = k
	if choice >= 0:
		_back_to = p[choice]
		_back_time = choice * seg_len / maxf(cfg.speed * 0.5, 0.1) + 2.0
		_backing = true
		travel = -1
		_retreat()
		return
	if choice == -2:
		travel = -travel
	nav.adopt(best, _goal)


## Follow the tail out along whichever passage it is pointing down.
func _retreat() -> void:
	var tail := p[n - 1]
	var out := -tangents[n - 1]
	var place := cave.layout.locate(tail)
	var ends := PackedInt32Array()
	if place.room >= 0:
		for ti in cave.layout.links[place.room]:
			var t := cave.layout.tunnels[ti]
			ends.append(t.b if t.a == place.room else t.a)
	else:
		ends = PackedInt32Array([cave.layout.tunnels[place.tunnel].a, cave.layout.tunnels[place.tunnel].b])
	var best := -INF
	var to := tail + out * 8.0
	for e in ends:
		var s := cave.layout.rooms[e].stand
		var score := out.dot(tail.direction_to(s))
		if score > best:
			best = score
			to = s
	var r := CaveLayout.Route.new()
	r.points = PackedVector3Array([to])
	r.rooms = PackedInt32Array([-1])
	r.from_room = place.room
	nav.adopt(r, to)


func _judge_progress(dt: float) -> void:
	if mind.drive < 0.15:
		_jam = 0.0
		progress = 1.0
		return
	var mean := 0.0
	for i in n:
		mean += v[i].dot(tangents[i]) * travel
	mean /= n
	var ratio := clampf(mean / (cfg.speed * mind.drive), 0.0, 1.0)
	progress = lerpf(progress, ratio, 1.0 - exp(-2.0 * dt))
	# Judge by ground covered: a wedged body still twitches.
	_jam += dt
	if _jam > 2.0:
		var moved := (p[0].distance_to(_was[0]) + p[n / 2].distance_to(_was[1]) + p[n - 1].distance_to(_was[2])) / 3.0
		_was = PackedVector3Array([p[0], p[n / 2], p[n - 1]])
		_jam = 0.0
		if moved < cfg.speed * mind.drive * 2.0 * 0.16:
			_give_up_on_turn()


## Wedged. Remember where, and back out.
func _give_up_on_turn() -> void:
	_jam = 0.0
	progress = 0.6
	jams += 1
	struck.emit(p[lead()], 3.0)
	var r := nav.route
	if r and not _backing:
		var best := INF
		var turn := []
		for j in r.rooms.size() - 1:
			var a := r.rooms[j - 1] if j > 0 else r.from_room
			var b := r.rooms[j]
			var c := r.rooms[j + 1]
			if c < 0:
				var place := cave.layout.locate(r.points[j + 1])
				if place.room >= 0 or place.tunnel < 0:
					continue
				var t := cave.layout.tunnels[place.tunnel]
				c = t.b if t.a == b else t.a
			var d := p[lead()].distance_to(cave.layout.rooms[b].stand)
			if a >= 0 and d < best:
				best = d
				turn = [a, b, c]
		if best < 14.0:
			refused[CaveLayout.turn_key(turn[0], turn[1], turn[2])] = true
			refused[CaveLayout.turn_key(turn[2], turn[1], turn[0])] = true
	_backing = false
	_plan(true, true)


# --- Body ------------------------------------------------------------------------

func _drive_segments(dt: float) -> void:
	var l := lead()
	var effort := cfg.speed * mind.drive * (0.75 if travel < 0 else 1.0)
	var bend := max_bend()
	for i in n:
		var dir: Vector3
		var pace := 1.0
		if i == l:
			# The neck obeys the same bend limit as every other joint.
			var spine := tangents[i] * travel
			var a := spine.angle_to(_wish)
			if a > 2.2 and _turning == 0.0:
				# It has to come right about. Pick the roomier side and commit.
				var s := tangents[i].cross(ups[i]) * travel
				if i == 0 and _cooldown <= 0.0 and maxf(cave.trace(p[i], s, 12.0), cave.trace(p[i], -s, 12.0)) < turning_radius() * 2.0:
					# Not enough room to swing round. Think again.
					_cooldown = 4.0
					_rethink = true
				_turning = -1.0 if cave.trace(p[i], s, 12.0) > cave.trace(p[i], -s, 12.0) else 1.0
			elif a < 1.6:
				_turning = 0.0
			_turning_for = _turning_for + dt if _turning != 0.0 else 0.0
			if _turning != 0.0:
				dir = spine.rotated(ups[i], _turning * bend)
			else:
				dir = spine.slerp(_wish, minf(1.0, bend / a)) if a > 0.01 else spine
		else:
			dir = p[i].direction_to(p[i - travel])
			# Followers walk a shade slower, so the chain is drawn along
			# behind the leader and never shoved into it.
			pace = 0.9
		var s := cave.probe(p[i] - ups[i] * cfg.ride_height * 0.4)
		var gap := s.w + cfg.ride_height * 0.4 * Vector3(s.x, s.y, s.z).dot(ups[i])
		# Neighbours share the load through the spine.
		var hold := held[i] * 0.5 + (held[maxi(i - 1, 0)] + held[mini(i + 1, n - 1)]) * 0.4
		var grip := clampf(hold * 1.6 * cfg.grip, 0.0, 1.0)
		var want := dir * effort * pace
		var normal := Vector3(s.x, s.y, s.z)
		want += normal * clampf((cfg.ride_height - gap) * 4.0, -2.5, 2.5)
		v[i] += (want - v[i]).limit_length(4.0) * minf(10.0 * dt, 1.0) * grip
		v[i] += Vector3.DOWN * G * (1.0 - grip) * dt
		_q[i] = p[i] + v[i] * dt


func _satisfy(dt: float) -> void:
	# Two joints apart, a chain bent by angle a spans 2 L cos(a / 2).
	var min_span := 2.0 * seg_len * cos(max_bend() * 0.5)
	touching = 0
	# Room to spare only shrinks as fast as something moves, so whoever had
	# plenty a moment ago need not ask the rock again.
	var asked := _q.duplicate()
	var spare := PackedFloat32Array()
	spare.resize(n)
	for it in ITERATIONS:
		for k in n - 1:
			var i := k if travel > 0 else n - 2 - k
			var d := _q[i + 1] - _q[i]
			var len := maxf(d.length(), 0.001)
			var c := d * ((len - seg_len) / len)
			# The one in front has the say.
			_q[i] += c * (0.35 if travel > 0 else 0.65)
			_q[i + 1] -= c * (0.65 if travel > 0 else 0.35)
		for i in n - 2:
			var d := _q[i + 2] - _q[i]
			var len := maxf(d.length(), 0.001)
			if len < min_span:
				var c := d * (0.3 * (min_span - len) / len)
				_q[i] -= c
				_q[i + 2] += c
				_q[i + 1] += (( _q[i] + _q[i + 2]) * 0.5 - _q[i + 1]) * 0.12
		for i in n:
			if spare[i] > 0.0 and _q[i].distance_squared_to(asked[i]) < spare[i] * spare[i]:
				continue
			var s := cave.probe(_q[i])
			var r := radius[i]
			asked[i] = _q[i]
			spare[i] = (s.w - r) * 0.8
			if s.w < r:
				_q[i] += Vector3(s.x, s.y, s.z) * (r - s.w)
				if it == ITERATIONS - 1:
					touching += 1
	# It can lie across itself but not pass through itself. Spread over frames.
	for i in range(_tick % 3, n, 3):
		var j := i + 4
		while j < n:
			var d := _q[j] - _q[i]
			var r := radius[i] + radius[j]
			var len := maxf(d.length(), 0.01)
			if len < r:
				var c := d * (0.4 * (r - len) / len)
				_q[i] -= c
				_q[j] += c
			# The next ones along cannot be nearer than the spine lets them.
			j += maxi(int((len - r * 1.5) / (seg_len * 1.1)), 1)
	for i in n:
		v[i] = ((_q[i] - p[i]) / dt).limit_length(cfg.speed * 3.0 + 12.0)
		p[i] = _q[i]


func _frames(blend: float) -> void:
	for i in n:
		var t := (p[maxi(i - 1, 0)] - p[mini(i + 1, n - 1)]).normalized()
		tangents[i] = t
		var s := cave.probe(p[i] - ups[i] * cfg.ride_height * 0.4)
		var want := Vector3(s.x, s.y, s.z)
		# A segment cannot be twisted far from its neighbours.
		want += (ups[maxi(i - 1, 0)] + ups[mini(i + 1, n - 1)]) * 0.8
		var u := ups[i].lerp(want.normalized(), blend)
		u -= t * u.dot(t)
		if u.length_squared() > 0.001:
			ups[i] = u.normalized()


# --- Legs --------------------------------------------------------------------------

func _walk_legs(dt: float) -> void:
	_gait.tick(dt, cfg.speed * mind.drive, cfg.limb_length * 0.45)
	for i in n:
		held[i] = 0.0
	var feeling := mind.state == Mind.LISTEN or mind.state == Mind.INVESTIGATE
	_grope(dt)
	for i in cfg.limb_count:
		var l := limbs[i]
		var h := _host[i]
		var up := ups[h]
		var t := tangents[h]
		var side := t.cross(up) * _side[i]
		# Shoulders are near the neck, hips near the next neck.
		var q := p[h].lerp(p[mini(h + 1, n - 1)], 0.25 if l.has_hand else 0.85)
		l.root = q + side * (0.17 if l.has_hand else 0.10) * cfg.body_size / 0.26 - up * radius[h] * 0.1
		l.pole = (up + side * 0.5).normalized()
		var splay := l.length * 0.5
		var ideal := q + side * (radius[h] * 0.6 + splay) - up * cfg.ride_height + t * l.length * 0.12 * sin(i * 2.4) * cfg.asymmetry
		if h <= 1 and travel > 0 and feeling and rng.randf() < cfg.curiosity * 0.05 and l.state == Limb.PLANTED:
			# One of the front pair is put out towards it, and held there.
			l.timer = rng.randf_range(1.5, 3.5)
			l.reach(l.root + (l.root.direction_to(mind.attention) + side * 0.6 + up * 0.2).normalized() * l.length * 0.85, up, 0.9, cfg.step_height * 0.4)
		match l.state:
			Limb.PLANTED:
				held[h] += 1.0
				if l.primary or (_tick + i) % 3 == 0:
					var err := l.target.distance_to(ideal)
					var over := l.root.distance_to(l.target) > l.length * 0.97
					var stride := l.length * 0.28
					if over or (err > stride and _gait.open(l.group)) or err > stride * 2.2:
						if Foothold.find(cave, l.root, ideal + v[h] * cfg.step_time + (v[h] * 0.3).limit_length(stride * 0.75), up, l.length, rng,
								3 if l.primary else 1, 0.25):
							l.swing(Foothold.point, Foothold.normal, cfg.step_time, cfg.step_height * rng.randf_range(0.8, 1.2))
						elif over:
							l.state = Limb.REACH
							l.timer = 0.1
			Limb.SWING:
				if l.advance_swing(dt, up):
					stepped.emit(l.target, 0.7)
			_:
				l.timer -= dt
				if h <= 1 and feeling and l.timer > 0.0:
					l.follow_through(dt, up)
				else:
					# Carried, ready to be put down.
					l.ease_towards(l.root + (side * 0.6 - up * 0.45) * l.length * 0.75, 4.0, dt)
				if l.timer <= 0.0:
					l.timer = 0.12
					if Foothold.find(cave, l.root, ideal, up, l.length, rng, 2, 0.3):
						l.swing(Foothold.point, Foothold.normal, cfg.step_time, cfg.step_height * 0.5)
		l.solve()
		l.curl = lerpf(l.curl, 0.12 if l.state == Limb.PLANTED else 0.6, minf(dt * 10.0, 1.0))
	# Legless segments are carried by whoever is next to them.
	for i in n:
		if _count_on[i] > 0:
			held[i] /= _count_on[i]
	for i in n:
		if _count_on[i] == 0:
			held[i] = maxf(held[maxi(i - 1, 0)], held[mini(i + 1, n - 1)]) * 0.9
	if draw_debug:
		for i in n - 1:
			var bend := tangents[i].angle_to(tangents[i + 1]) / max_bend()
			_line(p[i], p[i + 1], Color.GREEN.lerp(Color.RED, clampf(bend, 0.0, 1.0)))
		_line(p[lead()], p[lead()] + _wish * 4.0, Color.YELLOW)
		if nav.route:
			var a := p[lead()]
			for k in range(nav.index, nav.route.points.size()):
				_line(a, nav.route.points[k], Color.DODGER_BLUE)
				a = nav.route.points[k]


## Small limbs around the front end test what is ahead, a few at a time. Each
## picks one spot, touches it, waits, and draws back until its next turn.
func _grope(dt: float) -> void:
	var t := tangents[0]
	var side := t.cross(ups[0])
	var out_now := 0
	for k in _palps:
		out_now += int(limbs[cfg.limb_count + k].state == Limb.REACH)
	var most := maxi(roundi(_palps * (0.2 if mind.state == Mind.WANDER else 0.45)), 1)
	for k in _palps:
		var l := limbs[cfg.limb_count + k]
		var a := _side[cfg.limb_count + k]
		var out := side * cos(a) + ups[0] * sin(a)
		l.root = p[0] + (t * 0.55 + out * 0.75) * radius[0]
		l.pole = (out + t * 0.3).normalized()
		l.timer -= dt
		if l.state == Limb.REACH:
			l.follow_through(dt, out)
			l.curl = lerpf(0.8, 0.15, smoothstep(0.4, 1.0, l.swing_t))
			if l.timer <= 0.0 or l.root.distance_to(l.swing_to) > l.length:
				l.state = Limb.FOLDED
				l.timer = rng.randf_range(0.6, 2.5)
		else:
			# Tucked back against the head.
			l.ease_towards(l.root + (out * 0.55 - t * 0.35) * l.length * 0.7, 3.0, dt)
			l.curl = lerpf(l.curl, 0.8, minf(dt * 3.0, 1.0))
			if l.timer <= 0.0:
				l.timer = 0.3
				if out_now < most:
					# Where the head will be when the hand arrives.
					var time := rng.randf_range(0.45, 0.8) / (0.6 + mind.drive)
					var later := v[0] * time
					var dir := (t * 0.9 + out * 0.8 + p[0].direction_to(mind.attention) * 0.5).normalized()
					var to := l.root + later + dir * l.length * 0.8
					var n := out
					if Foothold.find(cave, l.root + later, to, out, l.length * 0.95, rng, 2, 0.3):
						to = Foothold.point
						n = Foothold.normal
					l.reach(to, n, time, 0.1)
					l.timer = time + rng.randf_range(0.3, 1.8)
					out_now += 1
		l.solve()


func _dress() -> void:
	# One person after another, each chest down, neck into pelvis.
	for i in n - 1:
		var t := Torso.new()
		t.size = seg_len / 0.72 if seg_len < 1.0 else 1.1
		torsos.append(t)
	super()
	_trunk = ChainRenderer.new()
	_trunk.setup(1, n, n * 9, 22, cfg.rng_seed, true)
	_trunk.style("corner", 0.5)
	_trunk.style("flatten", 0.22)
	add_child(_trunk)


func _draw_body() -> void:
	for i in n:
		_trunk.set_trunk_joint(i, p[i], radius[i] * 0.6 * (1.0 + 0.03 * sin(Senses.now * 2.0 - i * 0.7)), ups[i])
	_trunk.upload(extent())
	for i in n - 1:
		var y := p[i + 1].direction_to(p[i])
		var chest := -(ups[i] + ups[i + 1])
		chest = (chest - y * chest.dot(y)).normalized()
		_put_torso(i, Transform3D(Basis(y.cross(chest), y, chest), (p[i] + p[i + 1]) * 0.5), null, 1.0 / 60.0)
	for i in faces.size():
		var f := faces[i]
		var h := f.host
		var t := tangents[h]
		var up := ups[h]
		var side := t.cross(up)
		var out := (side * f.offset.x + up * f.offset.y + t * f.offset.z).normalized()
		var at := p[h] + out * radius[h] * (0.78 if h > 0 else 0.55)
		var xf := HubPlan._face_transform(at, out, up, f)
		f.tick(1.0 / 60.0, xf, mind.attention, distress)
		f.put(head_view, i, xf)
	var doing: String = Mind.NAMES[mind.state]
	if _backing:
		doing = "backing up to try again"
	elif travel < 0:
		doing += ", tail first"
	status = "%s, %d%% of intended speed, turning circle %.1f m, %d corners refused" % [
			doing, roundi(progress * 100.0), turning_radius(), refused.size() / 2]


func _head_mount() -> Transform3D:
	return Transform3D(HubPlan._basis_from_up(ups[0], tangents[0]), p[0] + tangents[0] * radius[0] * 0.5)


func _tail_mount() -> Transform3D:
	return Transform3D(HubPlan._basis_from_up(ups[n - 1], -tangents[n - 1]), p[n - 1])


func _eye_seat(k: int) -> Transform3D:
	# Thickest at the front, thinning out along the back.
	var h := clampi(int(pow(fposmod(k * 0.618, 1.0), 2.0) * n), 0, n - 1)
	var out := (ups[h] + tangents[h].cross(ups[h]) * sin(k * 2.4) * 1.2 + tangents[h] * (0.7 if h == 0 else 0.0)).normalized()
	return Transform3D(_frame(tangents[h], out), p[h] + out * radius[h] * 0.62)
