class_name Skitters
extends Node3D
## Rat-sized, all fingers. They eat what is lying about, together but not in
## step, and are gone into a crack before anyone is sure of them.
##
## Every group has a place where it feeds and cracks it knows the way to. They
## run from light, from feet and from anything larger than themselves, and stop
## dead if whoever it is stops too.

enum { FEED, RUN, FREEZE, HID, FALL }
const AWAKE := 25.0           ## metres from the player at which a group matters
const ASLEEP := 33.0

class One:
	var pos: Vector3
	var n := Vector3.UP
	var dir := Vector3.FORWARD
	var way := Vector3.ZERO
	var state := HID
	var speed := 0.0
	var wait := 0.0
	var walked := 0.0
	var size := 0.15
	var seed := 0.0
	var crack := 0
	var ran := 0.0
	var vel := Vector3.ZERO
	var homing := false       ## running to a crack, not to the food
	var nerve := 0.0

class Site:
	var room: int
	var food: Vector3
	var n: Vector3
	var cracks: Array = []    ## [position, normal]
	var count := 6
	var live := false
	var ones: Array[One] = []
	var alarm := 0.0

var cave: CaveField
var out: Acoustics
var sites: Array[Site] = []
var running := 0
var awake := true
var _views: Array[PartRenderer] = []
var _slots: Array[int] = [0, 0, 0]
var _spare: Array[One] = []
var _rng := RandomNumberGenerator.new()
var _rustle: Acoustics.Voice
var _turn := 0
var _was := Vector3.ZERO
var _loud := 0.0
var _still := 0.0
var _tap_in := 0.0


func setup(p_cave: CaveField, p_out: Acoustics, rooms: Array) -> void:
	cave = p_cave
	out = p_out
	_rng.seed = 404
	for r: String in rooms:
		if cave.layout.find(r) >= 0:
			_settle(cave.layout.find(r))
	var most: int = Quality.current().hands / 5 + 8
	for i in most:
		var o := One.new()
		o.size = _rng.randf_range(0.10, 0.17)
		o.seed = _rng.randf() * 50.0
		_spare.append(o)
	for k in 3:
		var v := PartRenderer.new()
		v.setup(MeshForge.skitter([8, 11, 15][k]), "hand", most / 3 + 1, 90 + k)
		(v.material_override as ShaderMaterial).set_shader_parameter("clings", 1.0)
		if Quality.lite():
			v.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(v)
		_views.append(v)
	_dress()
	_rustle = out.voice("rustle", -15.0)


func _settle(room: int) -> void:
	var r := cave.layout.rooms[room]
	var s := Site.new()
	s.room = room
	s.count = _rng.randi_range(5, 8)
	# Something to eat, off to one side.
	for _i in 30:
		var a := _rng.randf() * TAU
		var p := r.stand + Vector3(cos(a), 0.3, sin(a)) * r.radius * _rng.randf_range(0.45, 0.75)
		if cave.dist(p) < 0.4:
			continue
		p += Vector3.DOWN * cave.trace(p, Vector3.DOWN, 12.0)
		var g := cave.probe(p + Vector3.UP * 0.1)
		var flat := [Vector3(0.35, 0.12, 0), Vector3(-0.35, 0.12, 0), Vector3(0, 0.12, 0.35), Vector3(0, 0.12, -0.35)].all(
				func(o: Vector3) -> bool: return absf(cave.dist(p + o) - 0.12) < 0.07)
		if g.y > 0.8 and flat and p.y > cave.layout.water_at(p):
			s.food = p
			s.n = Vector3(g.x, g.y, g.z)
			break
	if s.n == Vector3.ZERO:
		return
	for _i in 60:
		var d := Vector3(_rng.randfn(), _rng.randf_range(0.0, 0.7), _rng.randfn()).normalized()
		var from := s.food + Vector3.UP * 0.6
		var far := cave.trace(from, d, 9.0)
		if far < 1.2 or far >= 9.0:
			continue
		var p := cave.to_surface(from + d * far)
		var g := cave.probe(p + (from - p).normalized() * 0.15)
		if g.y < 0.6 and p.y > cave.layout.water_at(p) + 0.1:
			s.cracks.append([p, Vector3(g.x, g.y, g.z)])
			if s.cracks.size() >= 5:
				break
	if not s.cracks.is_empty():
		sites.append(s)


## The cracks themselves, and what is left of the food.
func _dress() -> void:
	var slit := SphereMesh.new()
	slit.radius = 1.0
	slit.height = 2.0
	slit.radial_segments = 10
	slit.rings = 5
	var dark := StandardMaterial3D.new()
	dark.albedo_color = Color.BLACK
	dark.roughness = 1.0
	dark.metallic_specular = 0.0
	var at: Array[Transform3D] = []
	for s in sites:
		for c: Array in s.cracks:
			var n: Vector3 = c[1]
			var y := (Vector3.UP - n * n.y).normalized().rotated(n, _rng.randfn() * 0.5)
			at.append(Transform3D(Basis(y.cross(n) * _rng.randf_range(0.05, 0.10), y * _rng.randf_range(0.25, 0.5), n * 0.045), c[0]))
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = slit
	mm.instance_count = at.size()
	for i in at.size():
		mm.set_instance_transform(i, at[i])
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = dark
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	var meat := PartRenderer.new()
	meat.setup(MeshForge.torso(false), "hand", maxi(sites.size(), 1), 13)
	for i in sites.size():
		var s := sites[i]
		var y := s.n.cross(Vector3(_rng.randfn(), 0.1, _rng.randfn())).normalized()
		meat.put(i, Basis(y.cross(s.n), y, s.n) * Basis.from_scale(Vector3(1.0, 0.9, 0.7)), s.food - s.n * 0.05, 0, 0, i * 1.7 + 30.0, 0)
	meat.coarse(true)
	meat.upload(cave.layout.bounds)
	add_child(meat)


func tick(dt: float, eye: Vector3, look: Vector3, torch: SpotLight3D) -> void:
	_turn += 1
	var pace := eye.distance_to(_was) / maxf(dt, 0.001)
	_was = eye
	_loud = lerpf(_loud, clampf(pace / 4.0, 0.0, 1.0), 1.0 - exp(-4.0 * dt))
	_still = _still + dt if pace < 0.15 else 0.0
	running = 0
	var heard := Vector3.ZERO
	_slots.fill(0)
	for s in sites:
		var d := s.food.distance_to(eye)
		if s.live and d > ASLEEP:
			_put_away(s)
		elif awake and not s.live and d < AWAKE and (_turn + s.room) % 15 == 0 and s.alarm <= 0.0:
			_wake(s, d < 14.0 or cave.sees(eye, s.food + Vector3.UP * 0.3) and d < 16.0)
		s.alarm = maxf(s.alarm - dt, 0.0)
		if not s.live:
			continue
		for i in s.ones.size():
			var o := s.ones[i]
			if (i + _turn) % 4 == 0:
				_notice(s, o, eye, look, torch)
			_live(s, o, dt)
			if o.state == RUN:
				running += 1
				heard += o.pos
			if o.state != HID:
				_draw(o)
	for k in 3:
		_views[k].upload(AABB(eye - Vector3.ONE * 40, Vector3.ONE * 80), _slots[k])
	_rustle.level = clampf(running / 9.0, 0.0, 1.0)
	_rustle.pitch = 2.0
	_tap_in -= dt
	if running > 0:
		_rustle.pos = heard / running
		if _tap_in <= 0.0:
			_tap_in = _rng.randf_range(0.04, 0.12)
			out.play("tap", heard / running, -19.0, _rng.randf_range(1.8, 2.6))


func _wake(s: Site, hidden: bool) -> void:
	for i in s.count:
		if _spare.is_empty():
			break
		var o: One = _spare.pop_back()
		o.crack = i % s.cracks.size()
		o.nerve = 0.0
		o.homing = false
		if hidden:
			_hide(s, o)
		else:
			var a := i * TAU / s.count + _rng.randf() * 0.5
			o.pos = cave.to_surface(s.food + Vector3(cos(a), 0.1, sin(a)) * _rng.randf_range(0.28, 0.7))
			o.n = s.n
			_stand(o, 1.0)
			o.dir = Vermin._flat(s.food - o.pos, o.n)
			o.state = FEED
			o.wait = _rng.randf_range(0.5, 3.0)
		s.ones.append(o)
	s.live = not s.ones.is_empty()


## For looking at: a group where it can be seen, at once.
func summon(at: Vector3) -> Vector3:
	var best: Site = null
	for s in sites:
		if best == null or s.food.distance_to(at) < best.food.distance_to(at):
			best = s
	_put_away(best)
	_wake(best, false)
	return best.food


func _put_away(s: Site) -> void:
	_spare.append_array(s.ones)
	s.ones.clear()
	s.live = false


func _notice(s: Site, o: One, eye: Vector3, look: Vector3, torch: SpotLight3D) -> void:
	if o.state == HID or o.state == FALL or (o.state == RUN and o.homing):
		return
	var away := o.pos.distance_to(eye)
	var lit := torch.visible and away < 13.0 and (-torch.basis.z).dot(eye.direction_to(o.pos)) > 0.93 and look.dot(eye.direction_to(o.pos)) > 0.5
	var close := away < 2.6 + 4.0 * _loud
	var other := Life.bigger(o.pos, 4.5, 0.5)
	var shook := Life.shaken(o.pos)
	if Life.swell > 0.6 and o.state == FEED:
		# Even these.
		o.wait = maxf(o.wait, 0.6)
		o.dir = Vermin._flat(Life.singing - o.pos, o.n)
	if o.nerve > 0.0:
		o.nerve -= 4.0 / 60.0
		if o.nerve > 0.0:
			return
		_bolt(s, o, other.pos if other else eye)
	elif lit or close or other or shook or (s.alarm > 0.0 and _rng.randf() < 0.3):
		# Nobody waits for anybody, but one going sets off the rest.
		o.nerve = _rng.randf_range(0.02, 0.35) * (1.0 if close or other else 1.6)
		s.alarm = 0.8


func _bolt(s: Site, o: One, from: Vector3) -> void:
	var best := INF
	for i in s.cracks.size():
		var c: Vector3 = s.cracks[i][0]
		var d := o.pos.distance_to(c) - 0.8 * from.distance_to(c) + _rng.randf() * 1.5
		if d < best:
			best = d
			o.crack = i
	o.way = s.cracks[o.crack][0]
	o.homing = true
	o.state = RUN
	o.ran = 0.0
	o.speed = _rng.randf_range(2.8, 5.0)


func _hide(s: Site, o: One) -> void:
	o.state = HID
	o.homing = false
	o.pos = s.cracks[o.crack][0]
	o.n = s.cracks[o.crack][1]
	o.wait = _rng.randf_range(9.0, 28.0)


func _live(s: Site, o: One, dt: float) -> void:
	o.wait -= dt
	match o.state:
		FEED:
			if o.wait <= 0.0:
				o.wait = _rng.randf_range(0.4, 3.5)
				if _rng.randf() < 0.45:
					# Round to another part of it.
					var a := _rng.randf() * TAU
					o.way = s.food + Vector3(cos(a), 0.0, sin(a)) * _rng.randf_range(0.25, 0.7)
					o.speed = _rng.randf_range(0.4, 1.6)
					o.state = RUN
					o.ran = 0.0
				elif _rng.randf() < 0.3:
					out.play("squelch", o.pos, -27.0, _rng.randf_range(1.8, 2.4))
		RUN:
			o.ran += dt
			_move(o, dt)
			if o.pos.distance_to(o.way) < (0.12 if o.homing else 0.2):
				if o.homing:
					_hide(s, o)
					if _rng.randf() < 0.3:
						out.play("pebbles", o.pos, -26.0, 1.7)
				else:
					o.state = FEED
					o.dir = Vermin._flat(s.food - o.pos, o.n)
					o.wait = _rng.randf_range(0.5, 3.0)
			elif o.ran > (4.5 if o.homing else 9.0):
				if o.homing and o.ran < 9.0:
					o.way = s.cracks[_rng.randi() % s.cracks.size()][0]
					o.ran = 4.6 if o.ran > 7.0 else o.ran + 2.0
				else:
					_hide(s, o)
			elif o.homing and _still > 0.7 and _rng.randf() < dt * 1.6:
				# You stopped. So does it.
				o.state = FREEZE
				o.wait = _rng.randf_range(0.6, 3.0)
			elif o.n.y < -0.25 and _rng.randf() < dt * 0.35:
				o.state = FALL
				o.vel = o.n * 0.6 + o.dir * o.speed * 0.4
		FREEZE:
			if o.wait <= 0.0 or _loud > 0.35:
				o.state = RUN
		FALL:
			o.vel.y -= 9.8 * dt
			o.pos += o.vel * dt
			o.dir = o.dir.rotated(Vector3.UP, dt * 9.0)
			if cave.dist(o.pos) < 0.05:
				out.play("palm", o.pos, -20.0, 1.9)
				o.pos = cave.to_surface(o.pos)
				o.n = Vector3.UP
				_stand(o, 1.0)
				o.state = FREEZE
				o.wait = 0.28
		HID:
			if o.wait <= 0.0:
				if _was.distance_to(s.food) < 9.0 or s.alarm > 0.0 or Life.bigger(s.food, 6.0, 0.5):
					o.wait = _rng.randf_range(3.0, 9.0)
				else:
					var a := _rng.randf() * TAU
					o.way = s.food + Vector3(cos(a), 0.0, sin(a)) * _rng.randf_range(0.25, 0.7)
					o.state = RUN
					o.homing = false
					o.ran = 0.0
					o.speed = _rng.randf_range(0.7, 1.5)


func _move(o: One, dt: float) -> void:
	var left := o.way - o.pos
	var flat := left - o.n * left.dot(o.n)
	if flat.length() < 0.05:
		# Straight up or down from here: go round.
		flat = o.dir
	var want := Vermin._flat(flat, o.n).rotated(o.n, sin(o.walked * 4.0 + o.seed) * 0.3)
	o.dir = Vermin._flat(o.dir.lerp(want, 1.0 - exp(-12.0 * dt)), o.n)
	var step := minf(o.speed * dt, left.length())
	o.pos += o.dir * step
	o.walked += step
	_stand(o, 1.0 - exp(-18.0 * dt))


func _stand(o: One, blend: float) -> void:
	var s := cave.probe(o.pos + o.n * 0.10 + o.dir * 0.05)
	var n := Vector3(s.x, s.y, s.z)
	if absf(s.w) < 1.0:
		o.pos -= n * (s.w - 0.10)
	o.n = o.n.lerp(n, blend).normalized()
	o.dir = Vermin._flat(o.dir, o.n)


func _draw(o: One) -> void:
	var k := int(o.seed) % 3
	if _slots[k] >= _views[k].count:
		k = (k + 1) % 3
		if _slots[k] >= _views[k].count:
			return
	var bob := 0.0
	if o.state == FEED:
		bob = 0.10 * maxf(sin(Senses.now * (5.0 + o.seed * 0.1) + o.seed), 0.0)
	var b := Basis(o.dir.cross(o.n), o.dir, o.n) * Basis(Vector3.RIGHT, -bob * 2.0)
	_views[k].put(_slots[k], b * Basis.from_scale(Vector3.ONE * o.size), o.pos + o.n * o.size * 0.42, 0.66 if o.state != FALL else 0.9, 0.9, o.seed, 0.0001 + o.walked * 46.0)
	_slots[k] += 1
