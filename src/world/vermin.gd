class_name Vermin
extends Node3D
## Hands that got away. Nobody is attached.
##
## They walk on their fingertips on whatever surface they are on, and they
## behave like cockroaches: they bolt from a light or a footstep, stop dead,
## and once your back is turned they come after you in short runs and gather.
## Left alone they do things together that have no explanation.

enum { STILL, RUN, RITE }

const NEAR := 22.0            ## further from the player than this they are moved

class One:
	var pos: Vector3
	var n := Vector3.UP
	var dir := Vector3.FORWARD
	var way: Vector3          ## where it is trying to go
	var state := STILL
	var speed := 0.0
	var wait := 0.0           ## until it changes its mind
	var nerve := 0.0          ## until it reacts
	var walked := 0.0
	var size := 0.19
	var seed := 0.0
	var side := 1.0
	var rite := -1            ## which gathering it belongs to
	var slot := 0.0
	var scared := false
	var out := false          ## in use

class Rite:
	var at := Vector3.INF
	var n: Vector3
	var x: Vector3
	var radius := 0.3
	var beat := 0.0
	var members := 0

var cave: CaveField
var sight: Sightlines
var out: Acoustics
var _all: Array[One] = []
var _rites: Array[Rite] = []
var _view: PartRenderer
var _small: PartRenderer      ## those a few steps away or more
var _drawn := 0
var _drawn_small := 0
var _rng := RandomNumberGenerator.new()
var _rustle: Acoustics.Voice
var _tap_in := 0.0
var _turn := 0
var _was := Vector3.ZERO
var _loud := 0.0


func setup(p_cave: CaveField, p_out: Acoustics) -> void:
	cave = p_cave
	out = p_out
	_rng.seed = 66
	for i in Quality.current().hands:
		var o := One.new()
		o.size = _rng.randf_range(0.165, 0.215)
		o.seed = _rng.randf() * 60.0
		o.side = 1.0 if i % 2 else -1.0
		o.pos = Vector3(0, -900, 0)
		o.wait = _rng.randf() * 2.0
		_all.append(o)
	for _i in 4:
		_rites.append(Rite.new())
	_view = _hands(MeshForge.hand())
	_small = _hands(MeshForge.far(MeshForge.hand(), 0.07))
	_rustle = out.voice("rustle", -29.0)


func _hands(mesh: ArrayMesh) -> PartRenderer:
	var v := PartRenderer.new()
	v.setup(mesh, "hand", _all.size(), 23)
	(v.material_override as ShaderMaterial).set_shader_parameter("clings", 1.0)
	if Quality.lite():
		v.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(v)
	return v


func tick(each_dt: float, eye: Vector3, look: Vector3, torch: SpotLight3D) -> void:
	_turn += 1
	var pace := eye.distance_to(_was) / maxf(each_dt, 0.001)
	_was = eye
	_loud = lerpf(_loud, clampf(pace / 4.0, 0.0, 1.0), 1.0 - exp(-4.0 * each_dt))
	var alive := cave.layout.growth_at(eye)
	var wanted := int(_all.size() * clampf(0.06 + alive * 1.1, 0.0, 1.0))
	var moving := 0
	_drawn = 0
	_drawn_small = 0
	var heard := Vector3.ZERO
	for r in _rites:
		r.beat += each_dt
	for i in _all.size():
		var o := _all[i]
		var away := o.pos.distance_to(eye)
		if away > NEAR:
			o.out = false
			if i < wanted and (i + _turn) % 20 == 0:
				_appear(o, eye, look)
			if not o.out:
				continue
		var dt := each_dt
		if away > 9.0:
			# At that distance every other picture is often enough.
			if (i + _turn) % 2:
				_draw(o, away)
				moving += int(o.state == RUN)
				heard += o.pos if o.state == RUN else Vector3.ZERO
				continue
			dt *= 2.0
		var to := eye.direction_to(o.pos)
		var seen := look.dot(to) > 0.45
		if (i + _turn) % 4 == 0:
			_notice(o, away, to, seen, torch, eye)
		if o.nerve > 0.0:
			o.nerve -= dt
			if o.nerve <= 0.0:
				_bolt(o, eye, to, look)
		o.wait -= dt
		if o.wait <= 0.0:
			_decide(o, eye, look, away, seen)
		if o.state == RUN:
			_move(o, dt)
			moving += 1
			heard += o.pos
		_draw(o, away)
	_view.upload(AABB(eye - Vector3.ONE * 40, Vector3.ONE * 80), _drawn)
	_small.upload(AABB(eye - Vector3.ONE * 40, Vector3.ONE * 80), _drawn_small)
	_rustle.level = clampf(moving / 26.0, 0.0, 1.0)
	_rustle.pitch = 0.9
	_tap_in -= each_dt
	if moving > 0:
		_rustle.pos = heard / moving
		if _tap_in <= 0.0:
			_tap_in = _rng.randf_range(0.03, 0.12) * (1.0 + 6.0 / moving)
			var o := _all[_rng.randi() % _all.size()]
			if o.out and o.state == RUN:
				out.play("tap", o.pos, -23.0, _rng.randf_range(0.8, 1.3))


## Somewhere near that is not being looked at.
func _appear(o: One, eye: Vector3, look: Vector3) -> void:
	var d := Vector3(_rng.randfn(), _rng.randfn() * 0.8, _rng.randfn()).normalized()
	if d.dot(look) > 0.3:
		# In front, only if far enough that the dark covers it.
		d = d.bounce(look) if _rng.randf() < 0.6 else d
	var s := cave.trace(eye, d, NEAR - 2.0)
	if s > NEAR - 3.0 or s < 2.0:
		return
	var at := eye + d * s
	if d.dot(look) > 0.3 and s < 15.0:
		# Then from round a corner: somewhere that place can see and you can't.
		var on := (Vector3(_rng.randfn(), _rng.randfn(), _rng.randfn()) - d * 0.3).normalized()
		at += on * maxf(cave.trace(at - d * 0.4, on, 9.0) - 0.2, 0.0) - d * 0.4
		var way := at - eye
		if way.length() > NEAR - 3.0 or cave.trace(eye, way.normalized(), way.length()) > way.length() - 0.6:
			return
	o.pos = cave.to_surface(at)
	if o.pos.y < cave.layout.water_at(o.pos) or cave.layout.growth_at(o.pos) < 0.12 and _rng.randf() < 0.7:
		o.pos = Vector3(0, -900, 0)
		return
	_stand(o, 1.0)
	o.dir = o.n.cross(Vector3(_rng.randfn(), _rng.randfn(), _rng.randfn())).normalized()
	o.out = true
	o.state = STILL
	o.rite = -1
	o.wait = _rng.randf_range(0.2, 2.0)


## Light, or somebody coming. Each takes its own moment to believe it.
func _notice(o: One, away: float, to: Vector3, seen: bool, torch: SpotLight3D, _eye: Vector3) -> void:
	if o.nerve > 0.0 or (o.state == RUN and o.scared):
		return
	var lit := torch.visible and away < 9.0 and (-torch.basis.z).dot(to) > 0.90
	var close := away < 1.6 + 2.2 * _loud
	if close or (lit and (seen or away < 4.0)):
		o.nerve = _rng.randf_range(0.04, 0.45) * (1.0 if close else 1.8)


## Away from whoever it is, and out of the light by the shortest way.
func _bolt(o: One, eye: Vector3, to: Vector3, look: Vector3) -> void:
	_leave(o)
	var aside := (o.pos - eye - look * (o.pos - eye).dot(look))
	aside = aside.normalized() if aside.length() > 0.05 else o.dir
	var run := to * 0.5 + aside + Vector3(_rng.randfn(), _rng.randfn(), _rng.randfn()) * 0.35
	o.way = o.pos + (run - o.n * run.dot(o.n)).normalized() * _rng.randf_range(2.5, 6.0)
	o.state = RUN
	o.scared = true
	o.speed = _rng.randf_range(2.2, 3.6)
	o.wait = _rng.randf_range(0.6, 1.7)


func _decide(o: One, eye: Vector3, look: Vector3, away: float, seen: bool) -> void:
	o.scared = false
	if o.state == RUN and o.rite < 0:
		# Roaches run and stop, run and stop.
		o.state = STILL
		o.wait = _rng.randf_range(0.15, 1.6)
		return
	if o.rite >= 0:
		var r := _rites[o.rite]
		if o.state == RUN:
			o.state = RITE
			o.wait = _rng.randf_range(8.0, 22.0)
			o.pos = cave.to_surface(o.pos)
			o.dir = _flat(r.at - o.pos, o.n)
			return
		_leave(o)
	if not seen and away > 2.6 and _rng.randf() < 0.75:
		# Your back is turned.
		var behind := eye - look * _rng.randf_range(1.6, 3.6) + Vector3(_rng.randfn(), _rng.randfn(), _rng.randfn()) * 1.3
		o.way = behind
		o.speed = _rng.randf_range(0.8, 2.0)
		o.wait = _rng.randf_range(0.3, 1.1)
		o.state = RUN
	elif away > 5.0 and _rng.randf() < 0.45 and _join(o):
		pass
	elif _rng.randf() < 0.5:
		o.way = o.pos + o.n.cross(Vector3(_rng.randfn(), _rng.randfn(), _rng.randfn())) * 2.0
		o.speed = _rng.randf_range(0.10, 0.7)
		o.wait = _rng.randf_range(0.3, 1.6)
		o.state = RUN
	else:
		o.wait = _rng.randf_range(0.5, 4.0)


## Rings of them, fingertips inwards, all tapping together.
func _join(o: One) -> bool:
	for k in _rites.size():
		var r := _rites[k]
		if r.members == 0:
			r.at = o.pos
			r.n = o.n
			r.x = _flat(Vector3(0.3, 0.9, 0.2), o.n)
			r.radius = _rng.randf_range(0.24, 0.5)
		if r.at.distance_to(o.pos) < 5.0 and r.members < int(r.radius * 26.0):
			o.rite = k
			o.slot = r.members * TAU / int(r.radius * 26.0)
			r.members += 1
			o.way = r.at + r.x.rotated(r.n, o.slot) * r.radius
			o.state = RUN
			o.speed = _rng.randf_range(0.5, 1.2)
			o.wait = o.pos.distance_to(o.way) / o.speed + 0.3
			return true
	return false


func _leave(o: One) -> void:
	if o.rite >= 0:
		_rites[o.rite].members -= 1
		o.rite = -1


static func _flat(d: Vector3, n: Vector3) -> Vector3:
	d -= n * d.dot(n)
	return d.normalized() if d.length_squared() > 0.0001 else n.cross(Vector3(0.31, 0.2, 0.93)).normalized()


func _move(o: One, dt: float) -> void:
	var left := o.way - o.pos
	left -= o.n * left.dot(o.n)
	if left.length() < 0.03:
		return
	# Never quite straight.
	var want := _flat(left, o.n).rotated(o.n, sin(o.walked * 3.0 + o.seed) * 0.45 * float(o.rite < 0))
	o.dir = _flat(o.dir.lerp(want, 1.0 - exp(-14.0 * dt)), o.n)
	var step := minf(o.speed * dt, left.length())
	o.pos += o.dir * step
	o.walked += step
	_stand(o, 1.0 - exp(-16.0 * dt))


func _stand(o: One, blend: float) -> void:
	var s := cave.probe(o.pos + o.n * 0.12)
	var n := Vector3(s.x, s.y, s.z)
	o.pos -= n * (s.w - 0.12) if absf(s.w) < 1.0 else Vector3.ZERO
	o.n = o.n.lerp(n, blend).normalized()
	o.dir = _flat(o.dir, o.n)


func _draw(o: One, away: float) -> void:
	if sight and not sight.shows(o.pos, 0.4 + away * 0.15):
		return
	var curl := 0.52
	var phase := 0.0001 + o.walked * 34.0
	if o.state == RITE:
		var beat := _rites[o.rite].beat if o.rite >= 0 else 0.0
		curl = 0.46 + 0.16 * pow(maxf(sin(beat * 2.6), 0.0), 8.0)
		phase = 0.0
	elif o.state == STILL:
		# One finger, now and then.
		curl = 0.52 + 0.03 * sin(Senses.now * 0.7 + o.seed)
	var b := Basis(o.dir.cross(o.n), o.dir, o.n) * Basis(Vector3.RIGHT, 0.42)
	var far := away > 6.0
	(_small if far else _view).put(_drawn_small if far else _drawn, b * Basis.from_scale(Vector3(o.side, 1, 1) * o.size), o.pos + o.n * o.size * 0.36 - o.dir * o.size * 0.4, curl, 0.9, o.seed, phase)
	_drawn_small += int(far)
	_drawn += int(not far)
