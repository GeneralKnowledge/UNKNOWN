class_name Habit
extends RefCounted
## One individual, and what it is doing with its day.
##
## It has a place it belongs, others it goes to, and things it would rather
## avoid. The body is only awake when somebody could see or hear it. The rest of
## the time this keeps track of where it has got to, so that it is found where it
## would have been.

enum Act { REST, GO, WATCH, FOLLOW, HIDE, FLEE, LISTEN, DIG, WARN, CHARGE, UNDER }

var kind: String
var body: Creature
var eco: Ecology
var cave: CaveField
var room := 0
var range_rooms: Array[int] = []
var on := false
var act := Act.REST
var left := 0.0               ## seconds until it thinks of something else
var hole: Burrows.Hole
var held := false             ## put here to be looked at; does not wander off

var _wall := Vector3.INF      ## the rock it is facing
var _to := -1                 ## the room it is on its way to
var _spot := Vector3.ZERO
var _lit := 0.0
var _bored := 0.0
var _unseen := 0.0
var _sees := false
var _tick := 0
var _pace := 1.0
var _rng := RandomNumberGenerator.new()


func setup(p_eco: Ecology, p_kind: String, p_body: Creature, rooms: Array, p_seed: int) -> void:
	eco = p_eco
	cave = eco.stage.cave
	kind = p_kind
	body = p_body
	_rng.seed = p_seed
	_tick = p_seed
	_pace = body.cfg.speed
	for r: String in rooms:
		range_rooms.append(cave.layout.find(r))
	room = range_rooms[_rng.randi() % range_rooms.size()]
	left = _rng.randf_range(10.0, 60.0)
	body.visible = false
	if body is HubPlan:
		(body as HubPlan).hangs = true
	if body is UprightPlan:
		(body as UprightPlan).close_enough = 0.4
	if body is BurrowPlan:
		act = Act.UNDER
		(body as BurrowPlan).dug.connect(eco.throw_soil)


func where() -> Vector3:
	return body.centre() if on else cave.layout.rooms[room].stand


func tick(dt: float, eye: Vector3, look: Vector3) -> void:
	_tick += 1
	left -= dt
	if not on:
		_drift()
		if _tick % 20 == 0 and eco.allowed(self):
			_consider_entering(eye, look)
		return
	var d := body.distance_to(eye)
	if _tick % 15 == 0:
		_sees = cave.sees(body.eye(), eye)
		_unseen = 0.0 if _sees else _unseen + dt * 15.0
		if not held and (d > 46.0 or d > 26.0 and _unseen > 8.0):
			_leave()
			return
	match kind:
		"upright": _upright(dt, d, eye, look)
		"walker": _walker(dt, d, eye, look)
		"burrower": _burrower(dt, d, eye, look)


# --- While nobody is there --------------------------------------------------------------

func _drift() -> void:
	if left > 0.0:
		return
	left = _rng.randf_range(25.0, 110.0)
	# One room along, sometimes. They do not cover ground for the sake of it.
	var next: Array[int] = []
	for ti in cave.layout.links[room]:
		var t := cave.layout.tunnels[ti]
		var r := t.b if t.a == room else t.a
		if r in range_rooms and (not t.climb or kind == "walker"):
			next.append(r)
	if not next.is_empty() and _rng.randf() < 0.6:
		room = next[_rng.randi() % next.size()]
	elif _rng.randf() < 0.1:
		room = range_rooms[_rng.randi() % range_rooms.size()]


func _consider_entering(eye: Vector3, look: Vector3) -> void:
	var d := cave.layout.rooms[room].stand.distance_to(eye)
	if d > 34.0:
		return
	if kind == "burrower":
		if left < 0.5 or _rng.randf() < 0.08:
			hole = eco.burrows.nearest(cave.layout.rooms[room].stand, 12.0)
			if hole and hole.pos.distance_to(eye) > 4.0:
				come_up(hole)
				eco.arrived()
		return
	var p := _perch(room) if kind == "walker" else _wall_spot(room)
	if p == Vector3.INF or not hidden(p, eye, look):
		return
	enter(p)
	eco.arrived()


## Could it be there already without having been seen to arrive?
func hidden(p: Vector3, eye: Vector3, look: Vector3) -> bool:
	var to := p - eye
	if to.length() < 6.0:
		return false
	return not cave.sees(eye, p + Vector3.UP * 0.9) or to.length() > 24.0 and look.dot(to.normalized()) < 0.4


func enter(p: Vector3) -> void:
	on = true
	_unseen = 0.0
	body.visible = true
	body.place(p)
	_spot = p
	_rest()


func _leave() -> void:
	on = false
	body.visible = false
	var here := cave.layout.locate(body.centre())
	if here.room >= 0 and here.room in range_rooms:
		room = here.room
	left = _rng.randf_range(20.0, 60.0)
	body.cfg.speed = _pace
	if body is BurrowPlan:
		act = Act.UNDER


# --- Upright ----------------------------------------------------------------------------

## A place to stand and look at the rock.
func _wall_spot(r: int) -> Vector3:
	var at := cave.layout.rooms[r].stand
	var near := eco.friend_of(self, r) if body.cfg.social > 0.45 else Vector3.INF
	for _i in 10:
		var dir := Vector3.FORWARD.rotated(Vector3.UP, _rng.randf() * TAU)
		var from := at
		if near != Vector3.INF:
			from = near + Vector3(_rng.randf_range(-1.2, 1.2), 0, _rng.randf_range(-1.2, 1.2))
			if cave.dist(from) < 0.3:
				continue
		var s := cave.trace(from, dir, 24.0)
		if s > 23.0 or s < 0.7:
			continue
		# As close as there is still a floor to stand on.
		var p := from + dir * (s - 0.48)
		for _k in 6:
			var g := cave.probe(p + Vector3.DOWN * (cave.trace(p, Vector3.DOWN, 4.0) - 0.15))
			if g.y > 0.86:
				break
			p -= dir * 0.3
		var down := cave.trace(p, Vector3.DOWN, 4.0)
		var floor_y := p.y - down
		if down > 3.0 or floor_y < cave.layout.water_at(p) - 0.7 or eco.stage.over_a_drop(p):
			continue
		_wall = from + dir * (s + 1.0)
		return p
	return Vector3.INF


func _rest() -> void:
	act = Act.REST
	body.cfg.speed = _pace
	left = _rng.randf_range(20.0, 80.0)
	if body is UprightPlan:
		var b := body as UprightPlan
		b.want_low = 0.0
		b.want_crouch = 0.0
		b.copying = 0.0
		b.at_wall = true
		b.face_to = _wall
		_stay(_wall)
	else:
		_stay(body.centre() + Vector3.DOWN * 3.0)


func _stay(look_at: Vector3) -> void:
	_go(_spot, look_at)


func _go(p: Vector3, look_at: Vector3) -> void:
	body.mind.command(p)
	body.mind.attention = look_at


func _travel(to_room: int, eye: Vector3) -> void:
	var p := _perch(to_room) if kind == "walker" else _wall_spot(to_room)
	if p == Vector3.INF:
		return
	_to = to_room
	_spot = p
	act = Act.GO
	left = 60.0
	if body is UprightPlan:
		(body as UprightPlan).at_wall = false
		(body as UprightPlan).face_to = Vector3.INF
	_go(p, p if kind == "upright" else eye)
	body.nav.invalidate()


func _somewhere_else(eye: Vector3, away: bool) -> int:
	var best := room
	var score := -INF
	var here := body.centre()
	for r in range_rooms:
		var at := cave.layout.rooms[r].stand
		var d := at.distance_to(here)
		if d < 5.0 or d > 45.0 or kind != "walker" and absf(at.y - here.y) > 9.0:
			continue
		var s := _rng.randf() * (0.4 if away else 1.0) - d * 0.01
		if away:
			s += (at - here).normalized().dot((here - eye).normalized())
		if s > score:
			score = s
			best = r
	return best


func _upright(dt: float, d: float, eye: Vector3, look: Vector3) -> void:
	var b := body as UprightPlan
	var cfg := body.cfg
	var watched := _sees and look.dot(eye.direction_to(b.eye())) > 0.86 and d < 22.0
	var lit := watched and eco.stage.observer.torch.visible
	_lit = move_toward(_lit, 1.0 if lit else 0.0, dt * (0.5 if lit else 0.2))
	# Something so large that the only sensible thing is not to be there.
	if _tick % 6 == 0 and act != Act.HIDE:
		var big := Life.bigger(b.pos, 15.0, 2.0)
		var shook := Life.shaken(b.pos, 1.5)
		if big or shook:
			act = Act.HIDE
			left = _rng.randf_range(4.0, 8.0) * (0.6 + cfg.fear)
			b.want_low = 1.0
			b.want_crouch = 1.0
			b.copying = 0.0
			b.at_wall = false
			_spot = b.pos
			_go(b.pos, big.pos if big else shook.pos)
	if act != Act.HIDE and act != Act.FLEE and _sees and d < 1.3 + 2.4 * cfg.fear:
		act = Act.FLEE
		left = _rng.randf_range(4.0, 9.0)
		b.want_low = 1.0
		b.want_crouch = 0.0
		b.copying = 0.0
		b.at_wall = false
		b.face_to = Vector3.INF
		var r := _somewhere_else(eye, true)
		_spot = cave.layout.rooms[r].stand
		_go(_spot, _spot)
		eco.stage.acoustics.play("inhale", b.eye(), -12.0, 0.8)
	match act:
		Act.REST:
			if Life.swell > 0.4 and act != Act.LISTEN:
				_listen(b)
			elif _sees and (d < 13.0 or _lit > 0.3) or _heard(b.eye()):
				# Only the head.
				act = Act.WATCH
				left = _rng.randf_range(5.0, 14.0)
				_bored = 0.0
			elif left <= 0.0 and not held:
				_travel(_somewhere_else(eye, false), eye)
		Act.GO:
			if _sees and d < 9.0 + 5.0 * _lit:
				# Caught walking about. It stops the way you would.
				act = Act.WATCH
				left = _rng.randf_range(4.0, 9.0)
				_spot = b.pos
				b.face_to = eye
				_go(b.pos, eye)
			elif b.pos.distance_to(_spot) < 1.0 or left <= 0.0:
				room = _to if _to >= 0 else room
				if left <= 0.0:
					_spot = b.pos
				_rest()
		Act.WATCH:
			body.mind.attention = eye
			var nosy := cfg.nosiness > 0.42
			var held_up := nosy and left < 9.0 and eco.stage.observer.torch.visible and d < 11.0
			b.copying = move_toward(b.copying, 1.0 if held_up else 0.0, dt * 0.45)
			b.want_crouch = 1.0 if nosy and eco.stage.observer.is_crouched() else 0.0
			if b.want_crouch > 0.0 or b.copying > 0.3:
				b.at_wall = false
				b.face_to = eye
			if left <= 0.0:
				if nosy and d < 18.0 and not held:
					act = Act.FOLLOW
					left = _rng.randf_range(25.0, 55.0) * cfg.nosiness
					b.at_wall = false
				elif _sees:
					left = 6.0
				else:
					_rest()
		Act.FOLLOW:
			b.copying = move_toward(b.copying, 0.0, dt * 0.5)
			body.mind.attention = eye
			if watched or d < 5.5:
				# It was not doing anything.
				_spot = b.pos
				b.face_to = eye
				_go(b.pos, eye)
			else:
				_go(eye + Vector3.DOWN, eye)
			if left <= 0.0 or d > 24.0:
				_travel(_somewhere_else(eye, false), eye)
		Act.HIDE:
			if left <= 0.0 and Life.bigger(b.pos, 15.0, 2.0) == null:
				_spot = b.pos
				_rest()
				b.at_wall = false
				b.face_to = Vector3.INF
				left = 3.0
		Act.FLEE:
			if b.pos.distance_to(_spot) < 1.4 or left <= 0.0:
				b.want_low = 0.0
				_spot = b.pos
				act = Act.WATCH
				left = 5.0
				b.face_to = eye
				_go(b.pos, eye)
		Act.LISTEN:
			b.face_to = Life.singing
			body.mind.attention = Life.singing
			if Life.swell < 0.15 and left <= 0.0:
				# They go to it. Not quickly.
				if _rng.randf() < 0.5 and not held:
					_travel(_somewhere_else(b.pos * 2.0 - Life.singing, true), eye)
				else:
					_rest()


## Everything on two legs turns round.
func _listen(b: UprightPlan) -> void:
	act = Act.LISTEN
	left = _rng.randf_range(4.0, 12.0)
	b.at_wall = false
	b.copying = 0.0
	b.want_low = 0.0
	_spot = b.pos
	_go(b.pos, Life.singing)


func _heard(at: Vector3) -> bool:
	for n in Senses.noises:
		if n.loudness * body.cfg.hearing > n.pos.distance_to(at) and Senses.now - n.time < 0.3 and n.loudness > 8.0:
			return true
	return false


# --- Wall Walker ------------------------------------------------------------------------

## Overhead, in a passage by preference.
func _perch(r: int) -> Vector3:
	var links := cave.layout.links[r]
	for _i in 8:
		var p := cave.layout.rooms[r].stand
		if _rng.randf() < 0.65:
			var t := cave.layout.tunnels[links[_rng.randi() % links.size()]]
			p = t.from.lerp(t.to, _rng.randf_range(0.12, 0.5) if t.a == r else _rng.randf_range(0.5, 0.88))
		else:
			p += Vector3.FORWARD.rotated(Vector3.UP, _rng.randf() * TAU) * cave.layout.rooms[r].radius * 0.5
		if cave.dist(p) < 0.3:
			continue
		var up := cave.trace(p, Vector3.UP, 30.0)
		if up + cave.trace(p, Vector3.DOWN, 30.0) > 3.2 and up < 29.0:
			return p + Vector3.UP * (up - 0.05)
	return Vector3.INF


func _walker(dt: float, d: float, eye: Vector3, look: Vector3) -> void:
	var lit := Senses.light_at(body.centre(), cave) if _tick % 10 == 0 else -1.0
	if lit >= 0.0:
		_lit = clampf(_lit + (lit * 0.5 if lit > 0.1 else -0.05), 0.0, 1.0)
	if Life.swell > 0.5 and act == Act.GO:
		# Even this one stops for it.
		_spot = body.centre()
		_go(body.centre(), Life.singing)
		act = Act.LISTEN
		left = 6.0
	match act:
		Act.REST:
			body.mind.attention = eye if d < 12.0 else body.centre() + Vector3.DOWN * 4.0
			if _lit > 0.75 or d < 1.6:
				_retreat(eye)
			elif _lit < 0.1 and d < 13.0 and d > 4.0 and body.cfg.nosiness > 0.35 and eco.may_cross() and look.dot(eye.direction_to(body.centre())) < 0.5:
				# Over your head and on, without hurrying.
				act = Act.CHARGE
				left = 26.0
				var beyond := eye * 2.0 - body.centre()
				beyond.y = eye.y
				var over := beyond if cave.dist(beyond) > 0.0 else eye
				_spot = over + Vector3.UP * maxf(cave.trace(over, Vector3.UP, 20.0) - 0.05, 0.0)
				_go(_spot, eye)
				body.nav.invalidate()
			elif left <= 0.0 and not held:
				_travel(_somewhere_else(eye, false), eye)
		Act.GO, Act.CHARGE:
			body.mind.attention = eye if d < 14.0 else _spot
			if _lit > 0.9:
				_retreat(eye)
			elif body.mind.drive == 0.0 or left <= 0.0:
				_spot = body.centre()
				if _to >= 0:
					room = _to
				_rest()
		Act.LISTEN, Act.FLEE:
			if body.mind.drive == 0.0 and left < 20.0 or left <= 0.0:
				_spot = body.centre()
				_rest()


func _retreat(eye: Vector3) -> void:
	_lit = 0.4
	var r := _somewhere_else(eye, true)
	_travel(r, eye)
	act = Act.FLEE
	left = 24.0
	body.cfg.speed = _pace * 2.4


# --- Burrower ---------------------------------------------------------------------------

## Out of the ground, head first.
func come_up(h: Burrows.Hole) -> void:
	var b := body as BurrowPlan
	hole = h
	on = true
	_unseen = 0.0
	b.visible = true
	b.enter_at(h.pos - h.n * 2.6, h.n)
	var out := _open_way(h)
	_spot = h.pos + out * _rng.randf_range(1.6, 2.6)
	b.way = [[h.pos - h.n * 0.4, true], [h.pos + h.n * 0.15 + out * 0.5, false], [_spot, false]]
	b.pace = 0.8
	b.want_rear = 0.0
	b.digging = 0.0
	b.mind.command(b.pos)
	act = Act.GO
	left = 14.0
	eco.throw_soil(h.pos)
	eco.stage.acoustics.play("pebbles", h.pos, -10.0, 0.8)


func _open_way(h: Burrows.Hole) -> Vector3:
	var best := Vector3.FORWARD
	var far := -1.0
	for _i in 6:
		var a := _rng.randf() * TAU
		var dir := (Vector3(cos(a), 0, sin(a)) - h.n * h.n.dot(Vector3(cos(a), 0, sin(a)))).normalized()
		var s := cave.trace(h.pos + h.n * 0.6, dir, 6.0, 0.4)
		if s > far:
			far = s
			best = dir
	return best


func _go_down(quick: bool) -> void:
	var b := body as BurrowPlan
	b.digging = 0.0
	b.want_rear = 0.0
	b.pace = 2.2 if quick else 0.8
	b.way = [[hole.pos + hole.n * 0.1, false], [hole.pos - hole.n * 0.6, true], [hole.pos - hole.n * 3.4, true]]
	act = Act.FLEE
	left = 12.0


func _burrower(_dt: float, d: float, eye: Vector3, _look: Vector3) -> void:
	var b := body as BurrowPlan
	var cfg := body.cfg
	b.mind.attention = eye
	var ground := eye + Vector3.DOWN * 1.4
	var loud := _heard(b.pos)
	var big := Life.bigger(b.pos, 9.0, 2.0) != null or Life.shaken(b.pos) != null
	if big and act != Act.FLEE and act != Act.UNDER:
		_go_down(true)
	match act:
		Act.GO:
			if b.way.is_empty() or left <= 0.0:
				act = Act.DIG
				left = _rng.randf_range(6.0, 16.0)
				b.digging = 1.0
		Act.DIG:
			# Digging and listening, by turns.
			b.digging = 1.0 if fposmod(left, 5.0) > 1.6 else 0.0
			if d < 5.5 and (loud or d < 3.0):
				if hole.nest and cfg.territorial > 0.4:
					_warn(eye)
				else:
					_go_down(true)
			elif left <= 0.0 and not held:
				_go_down(false)
		Act.WARN:
			b.digging = 0.0
			b.want_rear = 1.0
			if d < 2.0 and cfg.territorial > cfg.fear * 0.7:
				act = Act.CHARGE
				left = 2.5
				b.want_rear = 0.0
				b.pace = 3.2
				b.way = [[ground, false]]
				b.voiced.emit(b.pos, 1.0)
			elif left <= 0.0:
				if d < 5.0:
					left = 4.0
				else:
					_go_down(false)
		Act.CHARGE:
			if d < 0.7:
				# It wants you out. That is all it wants.
				var push := eye - b.centre()
				push.y = 0.0
				eco.stage.observer.shove(push.normalized() * 6.5)
				eco.stage.acoustics.play("thud", b.pos, -2.0, 0.9)
				_go_down(false)
			elif left <= 0.0:
				_go_down(false)
		Act.FLEE:
			if b.way.is_empty() or left <= 0.0:
				_leave()
				if held:
					left = 0.0


func _warn(eye: Vector3) -> void:
	var b := body as BurrowPlan
	act = Act.WARN
	left = 5.0
	b.digging = 0.0
	b.pace = 0.9
	b.way = [[b.pos + (eye - b.pos).normalized() * 0.7, false]]
	b.want_rear = 1.0
	b.voiced.emit(b.pos, 0.9)
