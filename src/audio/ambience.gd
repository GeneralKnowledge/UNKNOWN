class_name Ambience
extends Node
## The cave with nobody in it.
##
## Everything has a place. Drips fall from particular points of the roof and
## are heard when the drop has had time to fall. A little wind blows in the
## nearest tunnel. The hill cracks. And now and then there is something else.
##
## All of it is kept thin on purpose. The singing is what leads the way, and
## anything that goes on and on in the same range as a voice turns it to noise.
## Above all nothing here breathes.

signal dripped(from: Vector3, to: Vector3)
signal cracked(at: Vector3)

const DRIPS := 46
const DRIP_CARRIES := 20.0     ## metres; further off they only blur
const RUMBLE := -23.0

var out: Acoustics
var cave: CaveField
var hold := 0.0               ## dB taken off the bed of the cave
var dread := 0.0              ## 0..1, set by whoever is telling the story

var _drips: Array = []        ## [roof point, where it lands, seconds between, next]
var _rumble := AudioStreamPlayer.new()
var _hollow := AudioStreamPlayer.new()
var _winds: Array[Acoustics.Voice] = []
var _mouths: Array = []       ## [position, radius]
var _hives: Array = []
var _lap: Acoustics.Voice
var _heart := Vector3.INF     ## where the beat comes from
var _beat_in := 3.0
var _pulse := 0.0
var _stir_in := 4.0
var _crack_in := 25.0
var _strange_in := 40.0
var _strange := 0
var _turn := 0.0
var _rng := RandomNumberGenerator.new()


func setup(p_cave: CaveField, p_out: Acoustics) -> void:
	cave = p_cave
	out = p_out
	_rng.seed = 6
	for a: AudioStreamPlayer in [_rumble, _hollow]:
		add_child(a)
	_rumble.stream = SoundBank.loop("rumble")
	_rumble.volume_db = RUMBLE
	_rumble.play()
	_hollow.stream = SoundBank.loop("hollow")
	_hollow.volume_db = -40.0
	_hollow.play()
	var l := cave.layout
	for r in l.rooms:
		for _i in int(r.damp * DRIPS / 6.0) + 1:
			var a := _rng.randf() * TAU
			var p := r.pos + Vector3(cos(a), 0, sin(a)) * r.radius * sqrt(_rng.randf()) * 0.85
			if cave.dist(p) > 0.4:
				var up := cave.trace(p, Vector3.UP, 40.0)
				var down := cave.trace(p, Vector3.DOWN, 40.0)
				var floor_p := p + Vector3.DOWN * down
				floor_p.y = maxf(floor_p.y, l.water_at(floor_p))
				_drips.append([p + Vector3.UP * up, floor_p, _rng.randf_range(1.2, 9.0) / (0.4 + r.damp), _rng.randf() * 6.0])
		if r.growth > 0.3:
			var h := out.voice("hive", -14.0)
			h.pos = r.pos
			h.level = r.growth
			_hives.append(h)
			if r.growth >= 1.0 and _heart == Vector3.INF:
				_heart = r.pos
	if l.find("heart") >= 0:
		_heart = l.at("heart")
	for t in l.tunnels:
		for e: Vector3 in [t.from.lerp(t.to, 0.25), t.from.lerp(t.to, 0.75)]:
			_mouths.append([e, t.radius])
	_winds.append(out.voice("moan", -20.0))
	if not l.pits.is_empty():
		_lap = out.voice("lap", -12.0)
		_lap.level = 1.0


func _process(dt: float) -> void:
	if cave == null:
		return
	for d in _drips:
		d[3] -= dt
		if d[3] <= 0.0:
			d[3] = d[2] * _rng.randf_range(0.75, 1.3)
			var off := out.ear.distance_to(d[1])
			if off < 45.0:
				var fall := sqrt(2.0 * maxf(d[0].y - d[1].y, 0.1) / 9.8)
				if off < DRIP_CARRIES:
					out.play_in(fall, "drip", d[1], -9.0, _rng.randf_range(0.85, 1.2) * (0.75 if d[1].y <= cave.layout.water_at(d[1]) + 0.01 else 1.0))
				dripped.emit(d[0], d[1])
	if _heart != Vector3.INF:
		_beat(dt)
	_stir_in -= dt
	if _stir_in <= 0.0:
		_stir_in = _rng.randf_range(9.0, 20.0)
		_stir()
	_turn -= dt
	if _turn <= 0.0:
		_turn = 0.5
		_place_wind()
	_rumble.volume_db = RUMBLE + hold
	_hollow.volume_db = lerpf(_hollow.volume_db, lerpf(-42.0, -23.0, dread) + hold, 1.0 - exp(-0.7 * dt))
	_crack_in -= dt
	if _crack_in <= 0.0:
		_crack_in = _rng.randf_range(45.0, 110.0)
		crack()
	_strange_in -= dt * (1.0 + dread)
	if _strange_in <= 0.0:
		_strange_in = _rng.randf_range(80.0, 180.0)
		something()


## One heart, somewhere further in. Its pace is how much it has noticed.
func _beat(dt: float) -> void:
	_beat_in -= dt
	_pulse *= exp(-2.6 * dt)
	if _beat_in <= 0.0:
		_beat_in = lerpf(3.4, 1.15, dread) * _rng.randf_range(0.97, 1.03)
		_pulse = 1.0
		if out.ear.distance_to(_heart) > 25.0:
			out.play("heart", _heart_near(), 6.0, _rng.randf_range(0.95, 1.02))
	RenderingServer.global_shader_parameter_set("pulse", _pulse)


## Nothing leads to it, so it is heard through whichever wall is nearest to it.
func _heart_near() -> Vector3:
	return _heart if cave.layout.find("heart") < 0 else cave.layout.at("maw")


## Where the tunnels are alive, now and then one can be heard to shift.
func _stir() -> void:
	var alive := cave.layout.growth_at(out.ear)
	if alive < 0.6 or _mouths.is_empty():
		return
	var m: Vector3 = _mouths[_rng.randi() % mini(3, _mouths.size())][0]
	out.play("squelch", m, -12.0, _rng.randf_range(0.35, 0.5))


func _place_wind() -> void:
	_mouths.sort_custom(func(a: Array, b: Array) -> bool:
		return a[0].distance_squared_to(out.ear) < b[0].distance_squared_to(out.ear))
	for i in mini(_winds.size(), _mouths.size()):
		var m: Array = _mouths[i]
		_winds[i].pos = m[0]
		_winds[i].level = clampf(1.3 - out.ear.distance_to(m[0]) / 26.0, 0.0, 1.0)
	if _lap:
		var best: Vector3 = cave.layout.pits[0][0]
		for pit in cave.layout.pits:
			if pit[0].distance_to(out.ear) < best.distance_to(out.ear):
				best = pit[0]
		_lap.pos = best


## Somewhere out of sight, the hill settles.
func crack() -> void:
	var p := unseen(14.0, 60.0)
	p += Vector3.UP * cave.trace(p, Vector3.UP, 30.0)
	out.play("rock", p, 5.0, _rng.randf_range(0.7, 1.1))
	cracked.emit(p)


func something() -> void:
	out.play("unknown", unseen(18.0, 80.0), 5.0, _rng.randf_range(0.8, 1.0))


## A place in the open that the listener cannot see, preferably behind them.
func unseen(near: float, far: float) -> Vector3:
	var cam := get_viewport().get_camera_3d()
	var ahead := -cam.global_basis.z if cam else Vector3.FORWARD
	var best := cave.layout.rooms[0].stand
	var score := -INF
	for r in cave.layout.rooms:
		for _k in 3:
			var p := r.pos + Vector3(_rng.randfn(), 0, _rng.randfn()) * r.radius * 0.4
			var d := p.distance_to(out.ear)
			if d < near or d > far or cave.dist(p) < 0.5:
				continue
			var s := _rng.randf() - ahead.dot(out.ear.direction_to(p)) * 0.6 - float(cave.sees(out.ear, p)) * 2.0
			if s > score:
				score = s
				best = p
	return best
