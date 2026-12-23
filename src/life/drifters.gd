class_name Drifters
extends Node3D
## They hang in the moving air. Something between a lung and a jellyfish:
## pleated bags that fill and empty, each trailing what was once a windpipe.
##
## They have no opinions about the player, only about light, wind and sudden
## movement, all of which they go away from. Handled roughly they cough spores.

class One:
	var pos: Vector3
	var vel := Vector3.ZERO
	var home: Vector3
	var lean := Vector3.UP
	var size := 0.3
	var seed := 0.0
	var phase := 0.0
	var fill := 0.5
	var alarm := 0.0
	var room := 0

var cave: CaveField
var out: Acoustics
var all: Array[One] = []
var _view: PartRenderer
var _puffs: Array[CPUParticles3D] = []
var _next := 0
var _rng := RandomNumberGenerator.new()
var _turn := 0
var _was := Vector3.ZERO


## rooms: name -> how many
func setup(p_cave: CaveField, p_out: Acoustics, rooms: Dictionary) -> void:
	cave = p_cave
	out = p_out
	_rng.seed = 77
	for name: String in rooms:
		var k := cave.layout.find(name)
		if k < 0:
			continue
		var r := cave.layout.rooms[k]
		for _i in rooms[name]:
			var o := One.new()
			o.room = k
			for _try in 12:
				var a := _rng.randf() * TAU
				o.home = r.stand + Vector3(cos(a) * r.radius * _rng.randf_range(0.1, 0.65), _rng.randf_range(0.8, r.radius * r.flat * 1.1), sin(a) * r.radius * _rng.randf_range(0.1, 0.65))
				if cave.dist(o.home) > 0.7:
					break
			o.pos = o.home
			o.size = _rng.randf_range(0.20, 0.44)
			o.seed = _rng.randf() * 60.0
			o.phase = _rng.randf()
			all.append(o)
	_view = PartRenderer.new()
	_view.setup(MeshForge.drifter(), "drifter", maxi(all.size(), 1), 61)
	_view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_view)
	for _i in 4:
		_puffs.append(_spores())


## For looking at: a few of them moved here.
func summon(at: Vector3) -> void:
	for i in mini(5, all.size()):
		var o := all[i]
		for _try in 10:
			o.home = at + Vector3(_rng.randf_range(-3, 3), _rng.randf_range(0.2, 2.2), _rng.randf_range(-3, 3))
			if cave.dist(o.home) > 0.6:
				break
		o.pos = o.home


func _spores() -> CPUParticles3D:
	var c := CPUParticles3D.new()
	c.emitting = false
	c.one_shot = true
	c.explosiveness = 0.7
	c.amount = 40
	c.lifetime = 7.0
	c.spread = 180.0
	c.gravity = Vector3(0, -0.04, 0)
	c.initial_velocity_min = 0.1
	c.initial_velocity_max = 0.7
	c.damping_min = 0.25
	c.damping_max = 0.5
	c.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	c.emission_sphere_radius = 0.12
	var q := QuadMesh.new()
	q.size = Vector2(0.018, 0.018)
	c.mesh = q
	var m := StandardMaterial3D.new()
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.vertex_color_use_as_albedo = true
	m.albedo_color = Color(0.75, 0.70, 0.45)
	c.material_override = m
	var fade := Gradient.new()
	fade.colors = PackedColorArray([Color(1, 1, 1, 0.9), Color(1, 1, 1, 0.7), Color(1, 1, 1, 0)])
	fade.offsets = PackedFloat32Array([0.0, 0.6, 1.0])
	c.color_ramp = fade
	add_child(c)
	return c


## The air is never quite still. It goes in and out through the passages.
func _wind(p: Vector3) -> Vector3:
	var t := Senses.now
	return Vector3(sin(t * 0.13 + p.z * 0.2), 0.35 * sin(t * 0.21 + p.x * 0.3), cos(t * 0.11 + p.x * 0.2)) * 0.16


func tick(dt: float, eye: Vector3, torch: SpotLight3D) -> void:
	_turn += 1
	var moved := (eye - _was) / maxf(dt, 0.001)
	_was = eye
	var shown := 0
	for i in all.size():
		var o := all[i]
		var d := o.pos.distance_to(eye)
		if d > 42.0:
			continue
		var step := dt
		if d <= 20.0:
			_live(o, step, eye, d, moved, torch)
		elif (i + _turn) % 3 == 0:
			# Too far to follow closely.
			_live(o, step * 3.0, eye, d, moved, torch)
		var x := o.lean.cross(Vector3(0.2, 0.1, 0.95)).normalized()
		_view.put(shown, Basis(x, o.lean, x.cross(o.lean)).rotated(o.lean, o.seed + Senses.now * 0.05) * Basis.from_scale(Vector3.ONE * o.size),
				o.pos, o.fill, o.alarm, o.seed, o.vel.length())
		shown += 1
	_view.upload(cave.layout.bounds, shown)


func _live(o: One, dt: float, eye: Vector3, d: float, moved: Vector3, torch: SpotLight3D) -> void:
	var to := eye.direction_to(o.pos)
	var push := _wind(o.pos) + (o.home - o.pos).limit_length(1.0) * 0.05
	var bother := 0.0
	if torch.visible and d < 12.0:
		var lit := smoothstep(0.90, 0.985, (-torch.global_basis.z).dot(to)) * (1.0 - d / 12.0)
		push += (to + Vector3.UP * 0.3) * lit * 0.8
		bother = lit * 0.55
	if d < 3.5:
		# Whoever is walking brings the air with them.
		push += moved * 0.22 * (1.0 - d / 3.5) + to * 0.5 * (1.0 - d / 3.5)
		bother = maxf(bother, clampf(moved.length() / 4.0, 0.0, 1.0) * (1.3 - d / 3.5))
	var other := Life.bigger(o.pos, 3.0, 0.5)
	if other:
		push += other.pos.direction_to(o.pos) * 0.5
		bother = maxf(bother, 0.4)
	var was := o.alarm
	o.alarm = lerpf(o.alarm, clampf(bother, 0.0, 1.0), 1.0 - exp(-(5.0 if bother > o.alarm else 0.4) * dt))
	if o.alarm > 0.72 and was <= 0.72:
		var c := _puffs[_next]
		_next = (_next + 1) % _puffs.size()
		c.global_position = o.pos - o.lean * o.size * 0.5
		c.restart()
		out.play("exhale", o.pos, -20.0, _rng.randf_range(1.5, 1.9))
	# Fill slowly, empty quickly, and rise a little each time.
	var rate := lerpf(0.13, 0.75, o.alarm)
	var before := o.phase
	o.phase = fposmod(o.phase + dt * rate, 1.0)
	o.fill = smoothstep(0.0, 0.72, o.phase) * (1.0 - smoothstep(0.72, 0.95, o.phase))
	if o.phase > 0.72 and before <= 0.72:
		o.vel += (o.lean + push * 1.5) * (0.10 + 0.5 * o.alarm)
		if d < 9.0:
			out.play("exhale", o.pos, -33.0, _rng.randf_range(2.0, 2.4))
	# When the singing rises they lean to it, like weed in a current.
	push += o.pos.direction_to(Life.singing) * 0.22 * Life.swell
	o.vel += (push - o.vel) * minf(0.7 * dt, 1.0)
	o.vel.y -= 0.03 * dt
	var s := cave.probe(o.pos)
	if s.w < o.size * 1.6:
		o.vel += Vector3(s.x, s.y, s.z) * (o.size * 1.6 - s.w) * 2.0 * dt * 4.0
	if s.w > 0.12 or o.vel.dot(Vector3(s.x, s.y, s.z)) > 0.0:
		o.pos += o.vel * dt
	o.lean = o.lean.lerp((Vector3.UP + o.vel * 0.9).normalized(), 1.0 - exp(-1.2 * dt)).normalized()
