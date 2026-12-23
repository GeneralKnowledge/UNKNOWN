class_name WallPeople
extends Node3D
## Faces and hands in the living parts of the wall. They are not creatures.
## They are what the wall has learned so far. Most are asleep. Light wakes them,
## and once awake they look at whoever is holding it.

const FACES := 64
const HANDS := 90
const WAKE := 9.0

var cave: CaveField
var out: Acoustics
var _faces: Array[Face] = []
var _face_at: Array[Transform3D] = []
var _awake: PackedFloat32Array = []
var _hand_at: Array[Transform3D] = []
var _hand_seed: PackedFloat32Array = []
var _view: PartRenderer
var _hands: PartRenderer
var _rng := RandomNumberGenerator.new()
var _turn := 0
var _mutter_in := 6.0


func setup(p_cave: CaveField, p_out: Acoustics) -> void:
	cave = p_cave
	out = p_out
	_rng.seed = 31
	var spots := []
	for r in cave.layout.rooms:
		if r.growth > 0.25:
			spots.append([r.pos, r.pos, r.radius, r.growth])
	for t in cave.layout.tunnels:
		var g := minf(cave.layout.rooms[t.a].growth, cave.layout.rooms[t.b].growth)
		if g > 0.4:
			spots.append([t.from, t.to, t.radius, g])
	var share: float = Quality.current().clutter
	for i in int(FACES * share):
		var xf := _in_the_wall(spots, _rng.randf_range(0.95, 1.2))
		var f := Face.new(_rng, i)
		f.lid = 0.95
		_faces.append(f)
		_face_at.append(xf)
		_awake.append(0.0)
	for i in int(HANDS * share):
		_hand_at.append(_in_the_wall(spots, _rng.randf_range(0.18, 0.21)))
		_hand_seed.append(_rng.randf() * 40.0)
	_view = PartRenderer.new()
	_view.setup(MeshForge.head(Quality.current().crowd), "head", _faces.size(), 5)
	add_child(_view)
	if Quality.lite():
		_view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_hands = PartRenderer.new()
	_hands.setup(MeshForge.hand(), "hand", _hand_at.size(), 5)
	add_child(_hands)
	if Quality.lite():
		_hands.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	(_hands.material_override as ShaderMaterial).set_shader_parameter("clings", 1.0)
	(_view.material_override as ShaderMaterial).set_shader_parameter("clings", 1.0)
	for i in _faces.size():
		_faces[i].put(_view, i, _face_at[i])


func _in_the_wall(spots: Array, size: float) -> Transform3D:
	var p := Vector3.ZERO
	var n := Vector3.UP
	for _try in 40:
		var s: Array = spots[_rng.randi() % spots.size()]
		if _rng.randf() > s[3]:
			continue
		var from: Vector3 = s[0].lerp(s[1], _rng.randf_range(0.1, 0.9))
		if cave.dist(from) < 0.3:
			continue
		var d := Vector3(_rng.randfn(), _rng.randfn() * 0.35, _rng.randfn()).normalized()
		p = cave.to_surface(from + d * cave.trace(from, d, 30.0))
		var g := cave.probe(p + (from - p).normalized() * 0.2)
		n = Vector3(g.x, g.y, g.z)
		# At a height where they can be met, and never underfoot.
		var up := cave.trace(p + n * 0.3, Vector3.DOWN, 30.0)
		if n.y < 0.5 and up > 0.4 and up < 4.5 and p.y > cave.layout.water_at(p) + 0.2:
			break
	var y := (Vector3.UP - n * n.y).normalized().rotated(n, _rng.randfn() * 0.8)
	return Transform3D(Basis(y.cross(n), y, n) * Basis.from_scale(Vector3.ONE * size), p - n * 0.035 * size)


func tick(dt: float, torch: SpotLight3D) -> void:
	_turn += 1
	var eye := torch.global_position
	var dir := -torch.global_basis.z
	var nearest := INF
	var who := -1
	var shown := 0
	for i in _faces.size():
		var xf := _face_at[i]
		var d := eye.distance_to(xf.origin)
		if d > WAKE * 3.6:
			continue
		var lit := torch.visible and d < WAKE and dir.dot(eye.direction_to(xf.origin)) > 0.9
		_awake[i] = clampf(_awake[i] + (dt * 0.9 if lit else -dt * 0.12), 0.0, 1.0)
		var f := _faces[i]
		f.tick(dt, xf, eye, _awake[i] * 0.5)
		if _awake[i] < 0.25:
			f.lid = lerpf(f.lid, 0.97, minf(dt * 4.0, 1.0))
			f.mouth = lerpf(f.mouth, 0.08 + 0.05 * sin(Senses.now * 0.9 + i), minf(dt * 2.0, 1.0))
		# Breathing, in the wall, on and off the beat.
		var swell := 1.0 + 0.02 * sin(Senses.now * 1.3 + i)
		f.put(_view, shown, xf.scaled_local(Vector3(swell, 1.0, swell)))
		if _awake[i] > 0.4 and d < nearest:
			nearest = d
			who = i
		shown += 1
	_view.upload(cave.layout.bounds, shown)
	shown = 0
	for i in _hand_at.size():
		var xf := _hand_at[i]
		if eye.distance_to(xf.origin) > WAKE * 3.0:
			continue
		var s := _hand_seed[i]
		var close := clampf(1.0 - eye.distance_to(xf.origin) / 5.0, 0.0, 1.0)
		var reach := xf.translated_local(Vector3(0, 0, 0.02 + 0.03 * close))
		reach.basis = reach.basis.rotated(xf.basis.x.normalized(), -0.35 - 0.5 * close + 0.12 * sin(Senses.now * 1.7 + s))
		_hands.put(shown, reach.basis, reach.origin, 0.35 + 0.35 * sin(Senses.now * (0.8 + close * 3.0) + s), 0.3 + close * 0.4, s, 0.0)
		shown += 1
	_hands.upload(cave.layout.bounds, shown)
	_mutter_in -= dt
	if _mutter_in <= 0.0 and who >= 0:
		_mutter_in = _rng.randf_range(2.5, 7.0)
		out.play("exhale" if _rng.randf() < 0.6 else "voice", _face_at[who].origin, -15.0, _rng.randf_range(0.85, 1.3))
