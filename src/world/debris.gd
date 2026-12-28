class_name Debris
extends Node3D
## The cave answers back. Feet on the roof bring down grit, blows bring down
## stones, each of which takes the proper time to fall and is heard to land.

var cave: CaveField
var out: Acoustics
var air: Atmosphere
var _clouds: Array[CPUParticles3D] = []
var _next := 0
var _blood: Array[CPUParticles3D] = []
var _allow := 4.0


func setup(p_cave: CaveField, p_out: Acoustics, p_air: Atmosphere) -> void:
	cave = p_cave
	out = p_out
	air = p_air
	for i in 10:
		var c := CPUParticles3D.new()
		c.emitting = false
		c.one_shot = true
		c.explosiveness = 0.55
		c.lifetime = 2.6
		c.spread = 60.0
		c.gravity = Vector3(0, -5.5, 0)
		c.damping_min = 0.4
		c.damping_max = 1.6
		c.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
		var m := StandardMaterial3D.new()
		if i % 2 == 0:
			# Grit
			var b := BoxMesh.new()
			b.size = Vector3.ONE * 0.035
			c.mesh = b
			c.scale_amount_min = 0.3
			c.scale_amount_max = 1.6
			m.albedo_color = Color(0.30, 0.28, 0.24)
			m.roughness = 0.9
		else:
			# Dust, which hangs in the light
			var q := QuadMesh.new()
			q.size = Vector2(0.9, 0.9)
			c.mesh = q
			c.gravity = Vector3(0, -0.9, 0)
			c.lifetime = 5.0
			c.scale_amount_min = 0.6
			c.scale_amount_max = 2.0
			m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			m.albedo_color = Color(0.42, 0.40, 0.35, 0.10)
			m.albedo_texture = _puff()
			m.vertex_color_use_as_albedo = true
			var fade := Gradient.new()
			fade.colors = PackedColorArray([Color(1, 1, 1, 0), Color(1, 1, 1, 1), Color(1, 1, 1, 0)])
			fade.offsets = PackedFloat32Array([0.0, 0.2, 1.0])
			c.color_ramp = fade
		c.material_override = m
		add_child(c)
		_clouds.append(c)
	for i in 3:
		var c := CPUParticles3D.new()
		c.emitting = false
		c.one_shot = true
		c.explosiveness = 0.85
		c.lifetime = 0.9
		c.spread = 75.0
		c.direction = Vector3.UP
		c.gravity = Vector3(0, -9.0, 0)
		var drop := SphereMesh.new()
		drop.radius = 0.022
		drop.height = 0.07
		drop.radial_segments = 6
		drop.rings = 3
		c.mesh = drop
		c.particle_flag_align_y = true
		c.scale_amount_min = 0.4
		c.scale_amount_max = 1.7
		var m := StandardMaterial3D.new()
		m.albedo_color = Color(0.20, 0.005, 0.004)
		m.roughness = 0.12
		c.material_override = m
		add_child(c)
		_blood.append(c)


static func _puff() -> GradientTexture2D:
	var t := GradientTexture2D.new()
	t.width = 64
	t.height = 64
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(0.5, 0.0)
	var g := Gradient.new()
	g.colors = PackedColorArray([Color(1, 1, 1, 1), Color(1, 1, 1, 0)])
	t.gradient = g
	return t


func watch(c: Creature) -> void:
	c.stepped.connect(_on_step.bind(c))
	c.struck.connect(_on_struck)


func _process(dt: float) -> void:
	_allow = minf(_allow + dt * 1.6, 4.0)


func _on_step(p: Vector3, weight: float, _c: Creature) -> void:
	if p.y < cave.layout.water_at(p) + 0.1:
		air.ripple(p, weight * 0.6)
		return
	if _allow < 1.0 or p.distance_to(out.ear) > 34.0:
		return
	var s := cave.probe(p)
	if s.y < -0.35 and randf() < 0.16:
		_allow -= 1.0
		fall(p, 0.35 + weight * 0.3)


## A blow is felt in the roof above it.
func _on_struck(p: Vector3, force: float) -> void:
	air.ripple(p, force * 0.2)
	if force < 1.8 or p.distance_to(out.ear) > 50.0:
		return
	puff(p, clampf(force / 5.0, 0.3, 1.0))
	for _i in clampi(int(force), 1, 4):
		var q := p + Vector3(randfn(0, 2.5), 0.5, randfn(0, 2.5))
		if cave.dist(q) > 0.2:
			fall(q + Vector3.UP * cave.trace(q, Vector3.UP, 30.0), clampf(force / 6.0, 0.2, 1.0))


## Loosen a little of the roof at p.
func fall(p: Vector3, size: float) -> void:
	_burst(0, p - Vector3.UP * 0.1, int(6 + 26 * size), 0.35)
	_burst(1, p - Vector3.UP * 0.2, int(3 + 8 * size), 0.4)
	var drop := cave.trace(p - Vector3.UP * 0.3, Vector3.DOWN, 40.0)
	var land := p + Vector3.DOWN * drop
	var wait := sqrt(2.0 * maxf(drop, 0.1) / 5.5)
	if land.y < cave.layout.water_at(land):
		out.play_in(wait, "splash", land, -14.0, randf_range(1.2, 1.7))
	else:
		out.play_in(wait, "pebbles", land, -13.0 + 8.0 * size, randf_range(0.85, 1.35))


## Somebody has been opened.
func bleed(p: Vector3, size: float) -> void:
	var c: CPUParticles3D = _blood.pop_front()
	_blood.append(c)
	c.global_position = p
	c.amount = int(10 + 22 * size)
	c.initial_velocity_min = 0.8
	c.initial_velocity_max = 2.6 + size
	c.restart()
	out.play_in(0.5, "drip", p + Vector3.DOWN * cave.trace(p, Vector3.DOWN, 5.0), -9.0, 0.7)


func puff(p: Vector3, size: float) -> void:
	_burst(1, p, int(6 + 14 * size), 1.6 * size)
	_burst(0, p, int(6 + 18 * size), 2.5 * size)


func _burst(kind: int, p: Vector3, amount: int, speed: float) -> void:
	_next = (_next + 2) % _clouds.size()
	var c := _clouds[_next + kind]
	c.global_position = p
	c.amount = maxi(amount, 1)
	c.emission_sphere_radius = 0.35
	c.initial_velocity_min = speed * 0.2
	c.initial_velocity_max = speed
	c.restart()
