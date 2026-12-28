class_name Grove
extends Node3D
## The way out. There is a wood, and the sun is shining in it.
##
## It is built once, a long way over the cave, and is only ever drawn while
## somebody is standing in it.

const HERE := Vector3(0, 500, 0)       ## the shaders know this too
const MIDDLE := Vector3(0, 0, -24)     ## of the clearing
const FROM := 1.5
const TO := -22.6
const SUN := Vector3(0.22, 0.60, -0.77)
const WARM := Color(1.0, 0.86, 0.60)
const WHITE := 2.8                     ## seconds until there is nothing but light
const HELD := 37.0                     ## seconds on your knees
## Seconds on your knees, and how much there is but light: never quicker than this.
const VEIL := [[0.0, 0.0], [6.0, 0.0], [7.1, 1.0], [8.3, 0.0], [10.2, 0.0], [11.3, 1.0], [12.6, 0.0],
		[17.0, 0.0], [18.1, 1.0], [19.3, 0.0], [22.6, 0.0], [23.7, 1.0], [25.0, 0.0], [29.4, 0.0], [30.6, 1.0], [32.0, 0.0], [99.0, 0.0]]
## From when on it is the one, and from when on the other.
const TURNS := [[0.0, false], [7.1, true], [11.3, false], [18.1, true], [23.7, false], [30.6, true]]
const TRUTH := [[0.0, 0.0], [4.0, 0.0], [7.0, 0.14], [11.3, 0.30], [17.0, 0.48], [23.7, 0.72], [30.6, 1.0], [99.0, 1.0]]

var stage: Descent
var on := false
var knelt := -1.0            ## seconds since your legs went
var seen := false            ## you are looking at what is there
var _t := 0.0
var _line: Procession
var _z := 0.0
var _pace := 0.0
var _stride := 0.0
var _eye := Camera3D.new()
var _paints: Array[ShaderMaterial] = []
var _rays: Array[Shaft] = []
var _flames: MultiMesh
var _places: Array[Transform3D] = []
var _dust := CPUParticles3D.new()
var _ash := CPUParticles3D.new()
var _birds := AudioStreamPlayer.new()
var _foot := AudioStreamPlayer.new()
var _loud := {}
var _torch := true
var _turn := 0


func setup(p_stage: Descent) -> void:
	stage = p_stage
	position = HERE
	_eye.fov = stage.observer.camera.fov
	_eye.near = 0.06
	_eye.far = 160.0
	add_child(_eye)
	var r := RandomNumberGenerator.new()
	r.seed = 44
	_lay_ground(r)
	_plant(r)
	_let_light_in()
	_birds.stream = SoundBank.loop("birds")
	add_child(_birds)
	add_child(_foot)
	visible = false
	set_process(false)


# --- What is there --------------------------------------------------------------------------

func _paint(shader: String, set := {}) -> ShaderMaterial:
	var m := Tissue.material(shader)
	for k: String in set:
		m.set_shader_parameter(k, set[k])
	_paints.append(m)
	return m


func _many(mesh: Mesh, m: Material, places: Array[Transform3D]) -> MultiMesh:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = places.size()
	for i in places.size():
		mm.set_instance_transform(i, places[i])
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	return mm


static func path(z: float) -> float:
	return 0.9 * sin(z * 0.21)


static func ground(x: float, z: float) -> float:
	var off := maxf(absf(x - path(z)) - 1.4, 0.0)
	return 0.22 * sin(x * 0.31 + 1.0) * sin(z * 0.27) * minf(off, 1.0) + minf(off * off * 0.006, 2.5)


func _lay_ground(_r: RandomNumberGenerator) -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	const N := 48
	for i in N + 1:
		for k in N + 1:
			var x := (float(i) / N - 0.5) * 120.0
			var z := (float(k) / N - 0.5) * 120.0 - 20.0
			# Finer where you walk.
			x *= 0.25 + 0.75 * absf(x) / 60.0
			st.add_vertex(Vector3(x, ground(x, z), z))
	for i in N:
		for k in N:
			var a := i * (N + 1) + k
			for j: int in [a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2]:
				st.add_index(j)
	st.generate_normals()
	var floor_ := MeshInstance3D.new()
	floor_.mesh = st.commit()
	floor_.material_override = _paint("grove", {"what": 0})
	add_child(floor_)
	var sky := MeshInstance3D.new()
	var ball := SphereMesh.new()
	ball.radius = 120.0
	ball.height = 240.0
	ball.radial_segments = 24
	ball.rings = 12
	sky.mesh = ball
	sky.material_override = _paint("grove_sky")
	add_child(sky)
	# The hole you came out of.
	var mouth := MeshInstance3D.new()
	var tube := CylinderMesh.new()
	tube.top_radius = 1.7
	tube.bottom_radius = 1.45
	tube.height = 7.0
	tube.radial_segments = 14
	tube.rings = 5
	tube.cap_top = false
	tube.flip_faces = true
	mouth.mesh = tube
	mouth.material_override = _paint("grove", {"what": 2})
	mouth.transform = Transform3D(Basis(Vector3.RIGHT, PI / 2), Vector3(path(5.0), 1.0, 5.2))
	add_child(mouth)


func _plant(r: RandomNumberGenerator) -> void:
	var trunks: Array[Transform3D] = []
	var leaves: Array[Transform3D] = []
	var ferns: Array[Transform3D] = []
	var grass: Array[Transform3D] = []
	var people: Array[Transform3D] = []
	var few := 0.6 if Quality.touch() else 1.0
	var spots: Array[Vector3] = []
	for i in 13:
		# One place in the ring is left open. You came in by it.
		var a := TAU * (i + 0.5) / 13.0
		var p := MIDDLE + Vector3(sin(a), 0, cos(a)) * (7.4 + 0.5 * sin(i * 5.0))
		if absf(p.x - path(p.z)) > 1.6 or p.z < MIDDLE.z:
			spots.append(p)
		var q := MIDDLE + Vector3(sin(a + 0.24), 0, cos(a + 0.24)) * (4.6 + 0.4 * sin(i * 3.0))
		people.append(Transform3D(Basis(Vector3.UP, a + 0.24 + PI) * Basis.from_scale(Vector3.ONE * (1.0 + 0.08 * sin(i * 7.0))), q + Vector3.UP * (ground(q.x, q.z) - 0.02)))
	for i in 900:
		if spots.size() > 125:
			break
		var p := Vector3(r.randf_range(-36, 36), 0, r.randf_range(-62, 14))
		if absf(p.x - path(p.z)) < 2.0 and p.z > -26.0 or p.distance_to(MIDDLE) < 8.6 or Vector2(p.x, p.z - 5.0).length() < 3.6:
			continue
		if spots.any(func(o: Vector3) -> bool: return o.distance_to(p) < 2.6):
			continue
		spots.append(p)
	for p in spots:
		var thick := r.randf_range(0.6, 1.35)
		p.y = ground(p.x, p.z) - 0.15
		var lean := Basis(Vector3.UP, r.randf() * TAU) * Basis(Vector3.RIGHT, r.randfn() * 0.035)
		trunks.append(Transform3D(lean * Basis.from_scale(Vector3(thick, 1.0, thick)), p))
		var open := p.distance_to(MIDDLE) < 9.0
		for k in int((10 if p.distance_to(Vector3(0, 0, -10)) < 26.0 else 5) * few + 0.5):
			var a := r.randf() * TAU
			var out := r.randf_range(0.6, 3.4)
			var q := p + Vector3(sin(a) * out, r.randf_range(5.0, 12.5), cos(a) * out)
			if open and Vector2(q.x - MIDDLE.x, q.z - MIDDLE.z).length() < 6.4:
				continue
			leaves.append(Transform3D(Basis.from_euler(Vector3(r.randf_range(-0.9, 0.9), r.randf() * TAU, r.randf() * TAU)) * Basis.from_scale(Vector3.ONE * r.randf_range(2.6, 4.4)), q))
	for i in int(1500 * few):
		var p := Vector3(r.randfn() * 9.0, 0, r.randf_range(-44, 8))
		var off := absf(p.x - path(p.z))
		var out := Vector2(p.x, p.z - MIDDLE.z).length()
		if off < 0.9 and p.z > -21.0 or Vector2(p.x, p.z - 5.0).length() < 2.6:
			continue
		p.y = ground(p.x, p.z) - 0.03
		var way := Basis(Vector3.UP, r.randf() * TAU)
		if i % 3 == 0 and off > 1.5 and out > 4.8:
			ferns.append(Transform3D(way * Basis.from_scale(Vector3.ONE * r.randf_range(0.7, 1.5)), p))
		elif i % 3 > 0:
			grass.append(Transform3D(way * Basis.from_scale(Vector3(1.0, r.randf_range(0.6, 1.3), 1.0) * r.randf_range(0.35, 0.7)), p))
	var stem := CylinderMesh.new()
	stem.top_radius = 0.13
	stem.bottom_radius = 0.24
	stem.height = 15.0
	stem.radial_segments = 9
	stem.rings = 3
	stem.cap_top = false
	stem.cap_bottom = false
	var trunk := ArrayMesh.new()
	var part := stem.get_mesh_arrays()
	var v: PackedVector3Array = part[Mesh.ARRAY_VERTEX]
	for i in v.size():
		v[i].y += 7.5
		# Roots.
		var flare := 1.0 + 0.8 * exp(-v[i].y * 1.9)
		v[i] = Vector3(v[i].x * flare + 0.12 * sin(v[i].y * 0.5), v[i].y, v[i].z * flare + 0.10 * cos(v[i].y * 0.4))
	part[Mesh.ARRAY_VERTEX] = v
	trunk.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, part)
	_many(trunk, _paint("grove", {"what": 1}), trunks)
	_many(MeshForge.pilgrim(true, true), _paint("grove", {"what": 3}), people)
	_many(_cards(1), _paint("leaves", {"sprig": Forms.picture("sprig", _sprig)}), leaves)
	_many(_cards(3), _paint("leaves", {"sprig": Forms.picture("frond", _frond), "stands": 1.0, "fresh": Color(0.125, 0.195, 0.040), "old": Color(0.050, 0.100, 0.026)}), ferns)
	_many(_cards(2), _paint("leaves", {"sprig": Forms.picture("blades", _blades), "stands": 1.0, "fresh": Color(0.165, 0.200, 0.055), "old": Color(0.070, 0.105, 0.030)}), grass)
	for i in 26:
		var a := i * 2.4
		var out := 1.3 + 3.4 * sqrt((i + 0.5) / 26.0)
		var p := MIDDLE + Vector3(cos(a) * out, 0, sin(a) * out)
		_places.append(Transform3D(Basis.IDENTITY.scaled(Vector3.ONE * r.randf_range(0.5, 1.1)), p + Vector3.UP * (ground(p.x, p.z) - 0.1)))
	_flames = _many(stage.hollow.pyre.tongue(), stage.hollow.pyre.burning(), _places)


## Square cards, crossed, standing on y = 0 if there are more than one.
static func _cards(many: int) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in many:
		var side := Vector3(cos(PI * i / many), 0, sin(PI * i / many)) * 0.5
		var low := -0.5 if many == 1 else 0.0
		for q: Vector2 in [Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 0), Vector2(1, 1), Vector2(0, 1)]:
			st.set_uv(Vector2(q.x, 1.0 - q.y))
			st.set_normal(Vector3.UP)
			st.add_vertex(side * (q.x * 2.0 - 1.0) + Vector3.UP * (q.y + low))
	return st.commit()


# --- Cut out of paper: red the shading, green how young, blue how soon it burns ---------------

const PAPER := 192


static func _leaf(img: Image, at: Vector2, way: float, long: float, wide: float, young: float) -> void:
	var on := Vector2.from_angle(way)
	var reach := int(long * 0.5 + 1.0)
	var mid := at + on * long * 0.5
	for y in range(maxi(int(mid.y) - reach, 0), mini(int(mid.y) + reach + 1, PAPER)):
		for x in range(maxi(int(mid.x) - reach, 0), mini(int(mid.x) + reach + 1, PAPER)):
			var d := Vector2(x, y) - at
			var k := d.dot(on) / long
			var off := d.cross(on) / wide
			if k > 0.0 and k < 1.0 and absf(off) < sin(PI * pow(k, 0.8)) * 0.5:
				var from := Vector2(x, y).distance_to(Vector2.ONE * PAPER * 0.5) / (PAPER * 0.5)
				img.set_pixel(x, y, Color(0.55 + 0.45 * absf(off) * 2.0 if off > 0.0 else 0.45, young, clampf(0.75 - from * 0.35 + 0.45 * sin(at.x * 12.9 + at.y * 78.2), 0.0, 1.0), 1.0))


static func _sheet() -> Image:
	var img := Image.create(PAPER, PAPER, false, Image.FORMAT_RGBA8)
	img.fill(Color(0.6, 0.5, 0.5, 0.0))
	return img


static func _done(img: Image) -> Image:
	img.fix_alpha_edges()
	return img


static func _sprig() -> Image:
	var img := _sheet()
	var r := RandomNumberGenerator.new()
	r.seed = 45
	for i in 210:
		var a := i * 2.4
		var out := sqrt(i / 210.0) * PAPER * (0.43 + 0.04 * sin(a * 5.0))
		_leaf(img, Vector2.ONE * PAPER * 0.5 + Vector2.from_angle(a) * out, a + r.randfn() * 0.9, r.randf_range(12, 21), r.randf_range(6, 9), r.randf())
	return _done(img)


static func _frond() -> Image:
	var img := _sheet()
	for f in 5:
		var lean := (f - 2) * 0.42
		for k in 17:
			var s := k / 17.0
			var at := Vector2(PAPER * 0.5 + sin(lean) * s * 110.0 + signf(lean) * s * s * 18.0, PAPER - 3 - cos(lean) * s * 165.0 + s * s * absf(lean) * 40.0)
			for side: float in [-1.0, 1.0]:
				_leaf(img, at, -PI / 2 + lean * (1.0 + s * 0.6) + side * 1.15, (1.0 - s * 0.85) * 33.0 * smoothstep(0.0, 0.25, s) + 4.0, 8.0, 0.3 + 0.6 * s)
	return _done(img)


static func _blades() -> Image:
	var img := _sheet()
	var r := RandomNumberGenerator.new()
	r.seed = 46
	for i in 34:
		_leaf(img, Vector2(PAPER * (0.5 + 0.30 * (r.randf() - 0.5) * 2.0), PAPER), -PI / 2 + r.randfn() * 0.24, r.randf_range(90, 184), 6.0, r.randf())
	return _done(img)


func _let_light_in() -> void:
	var sun := SUN.normalized()
	for q: Array in [[Vector3(-0.6, 0, -23.0), 2.6, 0.69], [Vector3(2.2, 0, -25.5), 1.7, 0.78], [Vector3(-3.0, 0, -26.5), 1.4, 0.78], [Vector3(-2.4, 0, -9.0), 1.1, 0.97], [Vector3(1.6, 0, -13.5), 1.3, 0.92],
			[Vector3(-4.8, 0, -15.0), 1.5, 0.78], [Vector3(4.6, 0, -7.0), 1.0, 0.83], [Vector3(5.8, 0, -19.0), 1.4, 0.78], [Vector3(0.4, 0, -3.5), 0.9, 0.83], [Vector3(-7.5, 0, -24.0), 1.6, 0.69], [Vector3(8.5, 0, -28.0), 1.8, 0.69]]:
		var ray := Shaft.make(q[0] + sun * 17.0, q[0] - sun * 1.0, float(q[1]) * 0.55, q[1], Color(1.0, 0.86, 0.52), q[2], null, 0.75, 0.45)
		add_child(ray)
		_rays.append(ray)
	for d: CPUParticles3D in [_dust, _ash]:
		var speck := QuadMesh.new()
		speck.size = Vector2.ONE * (0.022 if d == _dust else 0.035)
		var m := StandardMaterial3D.new()
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
		m.disable_fog = true
		m.albedo_color = Color(1.0, 0.95, 0.70) if d == _dust else Color(1.0, 0.42, 0.08)
		d.mesh = speck
		d.material_override = m
		d.amount = 70 if d == _dust else 110
		d.lifetime = 9.0 if d == _dust else 5.0
		d.preprocess = 8.0 if d == _dust else 0.0
		d.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
		d.emission_box_extents = Vector3(7, 2.2, 7) if d == _dust else Vector3(6, 0.3, 6)
		d.spread = 180.0 if d == _dust else 25.0
		d.direction = Vector3.UP
		d.gravity = Vector3(0.02, 0.0, 0.01) if d == _dust else Vector3(0.0, 0.5, 0.0)
		d.initial_velocity_min = 0.03 if d == _dust else 0.5
		d.initial_velocity_max = 0.14 if d == _dust else 1.6
		d.emitting = false
		add_child(d)
	_ash.position = MIDDLE


# --- Walking out ------------------------------------------------------------------------------

## The last of the line is you. It is not hot.
func take(line: Procession) -> void:
	if on:
		return
	on = true
	_line = line
	_turn = stage.turn
	_t = 0.0
	_z = FROM
	_pace = 0.0
	knelt = -1.0
	seen = false
	_torch = stage.observer.torch.visible
	stage.observer.held = true
	stage.hud.hint("")
	stage.hud.darken(1.0, WHITE - 0.2, WARM)
	set_process(true)


## Back to whatever it was, wherever they have been put.
func forget() -> void:
	if not on:
		return
	on = false
	set_process(false)
	_show(true)
	visible = false
	_birds.stop()
	_mute(0.0)
	_dust.emitting = false
	_ash.emitting = false
	_line.watching = 0.0
	if stage.fingers:
		stage.fingers.bare = false
	stage.observer.torch.visible = _torch
	stage.observer.sunk = 0.0


func _show(cave: bool) -> void:
	seen = cave
	visible = not cave
	(stage.observer.camera if cave else _eye).make_current()


## Everything that has a place in the cave, this many decibels down.
func _mute(by: float) -> void:
	for bus: String in ["Cave", "Deep", "Chant"]:
		AudioServer.set_bus_volume_db(AudioServer.get_bus_index(bus), by)


static func _along(keys: Array, t: float) -> float:
	for i in range(1, keys.size()):
		if t < keys[i][0]:
			return lerpf(keys[i - 1][1], keys[i][1], smoothstep(0.0, 1.0, inverse_lerp(keys[i - 1][0], keys[i][0], t)))
	return keys[-1][1]


func _process(dt: float) -> void:
	if stage.turn != _turn:
		set_process(false)
		return
	var before := _t
	_t += dt
	var o := stage.observer
	if before < WHITE and _t < WHITE:
		_mute(-50.0 * _t / WHITE)
		return
	if before < WHITE:
		# You are in the fire, and nobody has moved.
		stage.rite.hush()
		_mute(-80.0)
		o.torch.visible = false
		o.stand_at(stage.hollow.pyre.at + Vector3(0, 1.6, 0), 0.0)
		o.sunk = 0.75
		_line.watching = 1.0
		_be(0.0)
		_show(false)
		if stage.fingers:
			stage.fingers.bare = true
		_dust.emitting = true
		_birds.volume_db = -40.0
		_birds.play()
		stage.hud.darken(0.0, 4.5, WARM)
	if knelt < 0.0:
		_walk(dt)
	else:
		_kneel(dt)


func _walk(dt: float) -> void:
	var o := stage.observer
	_birds.volume_db = lerpf(-40.0, -11.0, smoothstep(WHITE, WHITE + 5.0, _t))
	var on_ := -(o.stick.y + float(Input.is_physical_key_pressed(KEY_S)) - float(Input.is_physical_key_pressed(KEY_W)))
	# You would go anyway.
	_pace = lerpf(_pace, 1.15 + 0.55 * clampf(on_, -1.0, 1.0), 1.0 - exp(-1.6 * dt))
	_z -= _pace * dt
	_stride += _pace * dt
	if _stride > 0.8:
		_stride = 0.0
		_foot.stream = SoundBank.shot("boot")
		_foot.volume_db = -27.0
		_foot.pitch_scale = randf_range(0.70, 0.80)
		_foot.play()
	_stand(Observer.EYE_HEIGHT + 0.03 * sin(_stride / 0.8 * PI))
	_dust.position = _eye.position + Vector3(0, 0.4, -3.5)
	if _z <= TO:
		knelt = 0.0
		_foot.stream = SoundBank.shot("thud")
		_foot.volume_db = -20.0
		_foot.pitch_scale = 0.9
		stage.hud.say("You got out.", 5.0)


func _stand(high: float) -> void:
	var o := stage.observer
	var x := path(_z) * smoothstep(-24.0, -17.0, _z)
	_eye.position = Vector3(x, ground(x, _z) + high, _z)
	_eye.basis = Basis(Vector3.UP, o.yaw) * Basis(Vector3.RIGHT, o.pitch)


func _kneel(dt: float) -> void:
	var o := stage.observer
	var hud := stage.hud
	var was := knelt
	knelt += dt
	if was < 0.62 and knelt >= 0.62:
		_foot.play()
	# One knee, and then the other.
	var down := 0.42 * smoothstep(0.0, 0.45, knelt) + 0.36 * smoothstep(0.42, 0.72, knelt)
	down -= 0.05 * sin(PI * smoothstep(0.72, 1.3, knelt))
	_stand(Observer.EYE_HEIGHT - down + 0.012 * sin(knelt * 1.3))
	if knelt < 6.0:
		# The sun is in your face, and you let it be.
		var to := 1.0 - exp(-0.9 * dt)
		o.yaw = lerp_angle(o.yaw, atan2(-SUN.x, -SUN.z), to)
		o.pitch = lerpf(o.pitch, 0.42, to)
	elif knelt < 7.1:
		o.pitch = lerpf(o.pitch, 0.10, 1.0 - exp(-0.9 * dt))
	_be(_along(TRUTH, knelt))
	var light := _along(VEIL, knelt)
	if hud._fade == null or not hud._fade.is_running():
		hud.veil.color = Color(WARM.lerp(Color(1.0, 0.62, 0.26), minf(knelt / 24.0, 1.0)), light)
	var cave := false
	for q: Array in TURNS:
		if knelt >= q[0]:
			cave = q[1]
	if cave != seen:
		_show(cave)
		if cave:
			stage.rite.relent()
		_ash.emitting = not cave
		_dust.emitting = not cave and knelt < 15.0
	# It was never birds.
	var there := _along([[0.0, 0.0], [6.2, 0.0], [7.6, 0.8], [10.4, 0.8], [11.8, 0.28], [17.0, 0.40], [18.4, 0.9], [22.8, 0.9], [24.2, 0.6], [30.0, 0.8], [31.5, 1.0], [99.0, 1.0]], knelt)
	_mute(lerpf(-46.0, 0.0, there) if there > 0.0 else -80.0)
	_birds.volume_db = lerpf(-11.0, -60.0, smoothstep(0.35, 1.0, maxf(there, _along(TRUTH, knelt))))
	o.fear = 0.35 * _along(TRUTH, knelt)
	if knelt >= HELD:
		_give_in()


## It is all light again, and this time it stays.
func _give_in() -> void:
	set_process(false)
	stage.rite.hush()
	create_tween().tween_method(_mute, 0.0, -60.0, 4.0)
	stage.finish("fire", Color(1.0, 0.72, 0.38), 3.5)


## How much of it is what it is.
func _be(truth: float) -> void:
	for m in _paints:
		m.set_shader_parameter("truth", truth)
	for s in _rays:
		s.tint(Color(1.0, 0.86, 0.52).lerp(Color(1.0, 0.34, 0.07), truth))
	var up := smoothstep(0.35, 0.95, truth)
	for i in _places.size():
		_flames.set_instance_transform(i, _places[i].scaled_local(Vector3.ONE * maxf(up * (0.6 + 0.4 * sin(i * 3.0)), 0.001)))
