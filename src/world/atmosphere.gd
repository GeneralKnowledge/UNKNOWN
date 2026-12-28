class_name Atmosphere
extends Node3D
## Air, light and everything adrift in them.
##
## Bakes one coarse 3D map of the cave (see haze.gdshaderinc) and shares it with
## the fog, the rock, the water and the dust, so they agree about where it is
## thick, where it lies on the floor and where the growths have got to.

const STEP := 2.6

var cave: CaveField
var environment := Environment.new()
var _motes := MultiMeshInstance3D.new()
var _water: ShaderMaterial
var rivers: Array[ShaderMaterial] = []   ## other water that rings can cross
var _rings: PackedVector4Array = []
var _ring := 0
var _atlas: ShaderMaterial
var _clock := 0.0
var _lamps: Array[Node] = []     ## nearest first, as of a moment ago
var _sort_in := 0


func setup(p_cave: CaveField) -> void:
	cave = p_cave
	_bake()
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color.BLACK
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color(0.36, 0.47, 0.52)
	environment.tonemap_mode = Environment.TONE_MAPPER_LINEAR if Quality.lite() else Environment.TONE_MAPPER_ACES
	environment.tonemap_exposure = 1.15
	environment.glow_enabled = true
	environment.glow_intensity = 0.9
	environment.glow_bloom = 0.06
	environment.adjustment_enabled = true
	environment.adjustment_brightness = 1.12
	environment.adjustment_saturation = 0.95
	environment.adjustment_contrast = 1.08
	environment.volumetric_fog_density = 0.0
	environment.volumetric_fog_ambient_inject = 0.0
	environment.volumetric_fog_anisotropy = 0.45
	environment.volumetric_fog_detail_spread = 2.4
	var we := WorldEnvironment.new()
	we.environment = environment
	add_child(we)
	if Quality.lite():
		_build_atlas()
	else:
		var fog := FogVolume.new()
		fog.shape = RenderingServer.FOG_VOLUME_SHAPE_WORLD
		var m := ShaderMaterial.new()
		m.shader = load("res://shaders/fog.gdshader")
		fog.material = m
		add_child(fog)
	_motes.multimesh = MultiMesh.new()
	_motes.multimesh.transform_format = MultiMesh.TRANSFORM_3D
	var quad := QuadMesh.new()
	quad.size = Vector2(2, 2)
	_motes.multimesh.mesh = quad
	var mm := ShaderMaterial.new()
	mm.shader = load("res://shaders/motes.gdshader")
	_motes.material_override = mm
	_motes.custom_aabb = cave.layout.bounds
	_motes.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_motes)
	_rings.resize(8)
	if not cave.layout.pits.is_empty() or not cave.layout.waters.is_empty():
		_fill_pools()
	apply_quality()


func apply_quality() -> void:
	var q := Quality.current()
	var lite := Quality.lite()
	environment.ambient_light_energy = 0.30 if lite else 0.07
	environment.ssao_enabled = q.ssao and not lite
	environment.ssao_radius = 0.8
	environment.ssao_intensity = 2.5
	environment.ssr_enabled = q.ssr and not lite
	environment.ssr_max_steps = 48
	environment.volumetric_fog_enabled = q.fog > 0 and not lite
	environment.volumetric_fog_length = q.reach
	if q.fog > 0 and not lite:
		RenderingServer.environment_set_volumetric_fog_volume_size(q.fog, q.fog * 3 / 4)
	RenderingServer.global_shader_parameter_set("haze_steps", q.steps)
	_motes.multimesh.instance_count = 0
	_motes.multimesh.instance_count = q.motes
	for i: int in q.motes:
		_motes.multimesh.set_instance_transform(i, Transform3D.IDENTITY)
	get_viewport().positional_shadow_atlas_size = q.atlas
	get_viewport().msaa_3d = q.smooth


## The laboratory's work lights: see everything, feel nothing.
func clear(on: bool) -> void:
	apply_quality()
	if on:
		environment.ambient_light_energy = 0.8 if Quality.lite() else 0.35
		environment.volumetric_fog_enabled = false
		RenderingServer.global_shader_parameter_set("haze_steps", 0)


static func grid(b: AABB) -> Vector3i:
	return Vector3i(b.size / STEP)


## What the air is like everywhere, four bytes a cell: fog, floor, mist, growth.
static func chart(cave: CaveField) -> PackedByteArray:
	var l := cave.layout
	var b := l.bounds
	var nx := grid(b).x
	var ny := grid(b).y
	var nz := grid(b).z
	var out := PackedByteArray()
	# What each column of each room or tunnel is like, blended by nearness.
	var spots := []
	for r in l.rooms:
		spots.append([r.pos, r.pos, r.radius, r.fog, r.mist, r.growth])
	for t in l.tunnels:
		var u := l.rooms[t.a]
		var v := l.rooms[t.b]
		# Passages are clearer than the chambers they join.
		spots.append([t.from, t.to, t.radius, (u.fog + v.fog) * 0.30, (u.mist + v.mist) * 0.4, minf(u.growth, v.growth) + (u.growth + v.growth) * 0.12])
	for k in nz:
		var bytes := PackedByteArray()
		bytes.resize(nx * ny * 4)
		for i in nx:
			var x := b.position.x + (i + 0.5) * b.size.x / nx
			var z := b.position.z + (k + 0.5) * b.size.z / nz
			var floor_y := b.position.y
			for j in ny:
				var y := b.position.y + (j + 0.5) * b.size.y / ny
				var p := Vector3(x, y, z)
				var d := cave.dist(p)
				# Carry the floor upwards as the column is climbed.
				if d <= 0.0:
					floor_y = y + STEP * 0.5
				elif j == 0 or cave.dist(p - Vector3.UP * STEP) <= 0.0:
					floor_y = y - cave.trace(p, Vector3.DOWN, STEP * 1.5)
				if d > 0.0:
					floor_y = maxf(floor_y, minf(l.water_at(p), y + STEP))
				var fog := 0.0
				var mist := 0.0
				var growth := 0.0
				var sum := 0.0001
				if d > -STEP * 1.8:
					for s in spots:
						var near: float = p.distance_to(Geometry3D.get_closest_point_to_segment(p, s[0], s[1])) / s[2]
						if near < 1.8:
							var w := pow(1.8 - near, 3.0)
							sum += w
							fog += s[3] * w
							mist += s[4] * w
							growth += s[5] * w
				var o := (i + j * nx) * 4
				bytes[o] = int(clampf(fog / sum, 0.0, 1.0) * 255.0)
				bytes[o + 1] = int(clampf((floor_y - b.position.y) / b.size.y, 0.0, 1.0) * 255.0)
				bytes[o + 2] = int(clampf(mist / sum, 0.0, 1.0) * 255.0)
				bytes[o + 3] = int(clampf(growth / sum, 0.0, 1.0) * 255.0)
		out.append_array(bytes)
	return out


func _bake() -> void:
	var b := cave.layout.bounds
	var g := grid(b)
	var slab := g.x * g.y * 4
	var all := cave.baked.air.decompress(slab * g.z, FileAccess.COMPRESSION_ZSTD) if cave.baked else chart(cave)
	var slices: Array[Image] = []
	for k in g.z:
		slices.append(Image.create_from_data(g.x, g.y, false, Image.FORMAT_RGBA8, all.slice(k * slab, (k + 1) * slab)))
	var map := ImageTexture3D.new()
	map.create(Image.FORMAT_RGBA8, g.x, g.y, g.z, false, slices)
	var n := FastNoiseLite.new()
	n.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	n.frequency = 0.07
	n.fractal_octaves = 3
	var swirl := ImageTexture3D.new()
	var layers := n.get_seamless_image_3d(32, 32, 32)
	swirl.create(layers[0].get_format(), 32, 32, 32, false, layers)
	_keep = [map, swirl]
	RenderingServer.global_shader_parameter_set("haze_map", map)
	RenderingServer.global_shader_parameter_set("haze_noise", swirl)
	RenderingServer.global_shader_parameter_set("haze_origin", b.position)
	RenderingServer.global_shader_parameter_set("haze_extent", b.size)

var _keep := []


## The browser renderer's air: see haze_atlas.gdshader.
func _build_atlas() -> void:
	var view := SubViewport.new()
	view.size = Vector2i(272, 152)
	view.disable_3d = true
	view.transparent_bg = true
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	_atlas = ShaderMaterial.new()
	_atlas.shader = load("res://shaders/haze_atlas.gdshader")
	var r := ColorRect.new()
	r.size = view.size
	r.material = _atlas
	view.add_child(r)
	add_child(view)
	RenderingServer.global_shader_parameter_set("haze_atlas", view.get_texture())


## Where the camera is as this frame is drawn.
func _process(_dt: float) -> void:
	var camera := get_viewport().get_camera_3d()
	if _atlas == null or camera == null:
		return
	var s := get_viewport().get_visible_rect().size
	var tall := tan(deg_to_rad(camera.fov) * 0.5)
	_atlas.set_shader_parameter("view_to_world", Projection(camera.global_transform))
	_atlas.set_shader_parameter("half_view", Vector2(tall * s.x / s.y, tall))


func _fill_pools() -> void:
	_water = Tissue.material("water")
	var low := AABB(Vector3.INF, Vector3.ZERO)
	for pit in cave.layout.pits:
		if pit[0].y - pit[1] * pit[2] * 0.55 > cave.layout.water_level or pit[0].y > cave.layout.water_level + 3.0:
			continue
		if low.position == Vector3.INF:
			low.position = pit[0]
		low = low.expand(pit[0] + Vector3(pit[1], 0, pit[1])).expand(pit[0] - Vector3(pit[1], 0, pit[1]))
	if low.position != Vector3.INF:
		_flood(Vector3(low.get_center().x, cave.layout.water_level, low.get_center().z), Vector2(low.size.x, low.size.z))
	for w: Array in cave.layout.waters:
		_flood(w[0], Vector2.ONE * w[1] * 2.0)


func _flood(at: Vector3, size: Vector2) -> void:
	var plane := PlaneMesh.new()
	plane.size = size
	var mi := MeshInstance3D.new()
	mi.mesh = plane
	mi.material_override = _water
	mi.position = at
	add_child(mi)


## Something touched the water.
func ripple(p: Vector3, strength: float) -> void:
	if _water == null:
		return
	_rings[_ring] = Vector4(p.x, p.z, _clock, clampf(strength, 0.05, 1.0))
	_ring = (_ring + 1) % _rings.size()


## Tell the shaders where the light is.
func follow(torch: SpotLight3D, dt: float) -> void:
	_clock += dt
	if _water:
		# TIME in shaders and this clock start together and tick alike; send ages.
		var now := PackedVector4Array()
		for r in _rings:
			now.append(Vector4(r.x, r.y, Time.get_ticks_msec() / 1000.0 - (_clock - r.z), r.w))
		_water.set_shader_parameter("rings", now)
		for r in rivers:
			r.set_shader_parameter("rings", now)
	RenderingServer.global_shader_parameter_set("torch_at", torch.global_position)
	RenderingServer.global_shader_parameter_set("torch_to", -torch.global_basis.z)
	RenderingServer.global_shader_parameter_set("torch_power", torch.light_energy * (0.18 if torch.shadow_enabled else 0.18 / Quality.UNSHADOWED) if torch.visible else 0.0)
	var eye := torch.global_position
	_sort_in -= 1
	if _sort_in <= 0 or _lamps.any(func(l: Variant) -> bool: return not is_instance_valid(l)):
		_sort_in = 10
		_lamps = get_tree().get_nodes_in_group("lamps")
		_lamps.sort_custom(func(a: Lamp, b: Lamp) -> bool:
			return a.global_position.distance_to(eye) - a.reach < b.global_position.distance_to(eye) - b.reach)
	var lamps := _lamps
	var shadows: int = Quality.current().shadows
	for i in lamps.size():
		var l: Lamp = lamps[i]
		l.shadow_enabled = i < shadows and l.kind != Lamp.Kind.LIVING and not l.plain
		if i < 4:
			var c := l.light_color * l.light_energy * 0.16 * float(l.visible)
			RenderingServer.global_shader_parameter_set("glow_at_%d" % i, Vector4(l.global_position.x, l.global_position.y, l.global_position.z, l.reach))
			RenderingServer.global_shader_parameter_set("glow_color_%d" % i, Vector4(c.r, c.g, c.b, 0.0))
	for i in range(lamps.size(), 4):
		RenderingServer.global_shader_parameter_set("glow_color_%d" % i, Vector4.ZERO)
