class_name Mind
extends RefCounted
## Turns senses into intent. It never touches the body: it says where the
## creature would like to be and how urgently, and the body does what it can.

enum { WANDER, LISTEN, INVESTIGATE, PURSUE, RECOIL }
const NAMES := ["wandering", "listening", "investigating", "pursuing", "recoiling"]

var state := WANDER
var goal := Vector3.ZERO
var drive := 0.6              ## 0..1 effort
var attention := Vector3.ZERO ## what the faces look at
var alert := 0.0
var lit := 0.0
var climbs := true
var frozen_goal := false      ## lab override: ignore senses, hold this goal

var _cfg: CreatureConfig
var _cave: CaveField
var _rng: RandomNumberGenerator
var _timer := 0.0
var _think := 0.0
var _heard_at := -1.0
var _next_goal := Vector3.ZERO


func _init(cfg: CreatureConfig, cave: CaveField, rng: RandomNumberGenerator, at: Vector3) -> void:
	_cfg = cfg
	_cave = cave
	_rng = rng
	goal = at
	attention = at
	_timer = _rng.randf_range(0.5, 1.5)


func command(p: Vector3) -> void:
	frozen_goal = true
	goal = p
	attention = p
	state = INVESTIGATE
	drive = 1.0


func release() -> void:
	frozen_goal = false
	_wander()


func tick(dt: float, eye: Vector3, arrived: bool) -> void:
	if frozen_goal:
		drive = 0.0 if arrived else 1.0
		return
	_timer -= dt
	_think -= dt
	alert = move_toward(alert, 0.0, dt * 0.08)
	if _think <= 0.0:
		_think = 0.12
		_perceive(eye)
	match state:
		WANDER:
			if arrived or _timer <= 0.0:
				if _rng.randf() < 0.4:
					_pause(_rng.randf_range(1.0, 3.0), goal)
				else:
					_wander()
		LISTEN:
			drive = 0.0
			if _timer <= 0.0:
				if _next_goal != Vector3.ZERO:
					goal = _next_goal
					_next_goal = Vector3.ZERO
					state = INVESTIGATE
					drive = 0.65
					_timer = 25.0
				else:
					_wander()
		INVESTIGATE:
			if arrived or _timer <= 0.0:
				_pause(_rng.randf_range(1.5, 3.5), goal)
		PURSUE:
			if _timer <= 0.0:
				# Lost it. Go to where it was last perceived.
				state = INVESTIGATE
				drive = 0.7
				_timer = 15.0
		RECOIL:
			if _timer <= 0.0 or arrived:
				_pause(_rng.randf_range(0.6, 1.6), attention)


func _perceive(eye: Vector3) -> void:
	lit = Senses.light_at(eye, _cave)
	if lit > 0.12 and not Senses.beams.is_empty():
		attention = Senses.beams[0].pos
		if _cfg.light_response < -0.2 and state != RECOIL and _rng.randf() < -_cfg.light_response * lit * 1.5:
			_recoil(eye)
			return
		if _cfg.light_response > 0.2 and state != PURSUE and state != RECOIL:
			_hunt(Senses.beams[0].pos, 4.0)
			return
	if Senses.prey_present:
		var d := eye.distance_to(Senses.prey)
		var range_m := 22.0 * _cfg.sight
		if d < range_m and state != RECOIL and _cave.sees(eye, Senses.prey):
			_hunt(Senses.prey, 3.0)
			return
	for n in Senses.noises:
		if n.time <= _heard_at:
			continue
		var d := eye.distance_to(n.pos)
		var loud: float = n.loudness * _cfg.hearing
		if d > loud:
			continue
		# Rock swallows most of it.
		if d > loud * 0.4 and not _cave.sees(eye, n.pos):
			continue
		_heard_at = n.time
		alert = minf(alert + 0.35, 1.0)
		attention = n.pos
		if state == PURSUE:
			goal = n.pos
			_timer = 3.0
		elif state == WANDER or state == LISTEN or state == INVESTIGATE:
			if alert > 0.8 and _cfg.hearing > 1.0:
				_hunt(n.pos, 3.0)
			elif state != LISTEN:
				# Stop. Listen. Then go and see.
				_next_goal = n.pos
				state = LISTEN
				_timer = _rng.randf_range(0.7, 2.0)
			else:
				_next_goal = n.pos


func _hunt(p: Vector3, memory: float) -> void:
	state = PURSUE
	goal = p
	attention = p
	drive = 1.0
	_timer = memory


func _recoil(eye: Vector3) -> void:
	var away := (eye - Senses.beams[0].pos).normalized()
	var best := -INF
	for r in _cave.layout.rooms:
		var d := r.pos - eye
		if (r.high and not climbs) or d.length() < 6.0 or d.length() > 45.0:
			continue
		var s := away.dot(d.normalized()) + _rng.randf() * 0.5
		if s > best:
			best = s
			goal = r.stand
	state = RECOIL
	drive = 1.0
	_timer = _rng.randf_range(2.5, 5.0)


func _pause(time: float, look: Vector3) -> void:
	state = LISTEN
	attention = look
	_timer = time


func _wander() -> void:
	state = WANDER
	drive = _rng.randf_range(0.4, 0.7)
	_timer = _rng.randf_range(20.0, 40.0)
	goal = _cave.layout.rooms[0].stand
	for _i in 8:
		var r: CaveLayout.Room = _cave.layout.rooms[_rng.randi_range(0, _cave.layout.rooms.size() - 1)]
		if climbs or not r.high:
			goal = r.stand
			break
	attention = goal
