class_name Sides
extends Node3D
## Whose cave it is from here on. At every turning that matters there is an arch
## of bone, candles, and one or two who have not gone any further. Blue goes
## one way and red the other.
##
## And in the walls between, whatever was growing has started to move.

const TURNINGS := [["gut", "vigil", -1.0], ["cathedral", "shaft", -1.0], ["gut", "ford", 1.0], ["cathedral", "nest", 1.0],
		["left", "kink", -1.0], ["right", "elbow", 1.0], ["kink", "west", -1.0], ["kink", "east", 1.0], ["heap", "ossuary", -1.0], ["heap", "mill", 1.0], ["well", "rites", -1.0], ["well", "yard", 1.0]]
const CREPT := [["shaft", "gut"], ["gut", "vigil"], ["gut", "ford"], ["ford", "narrows"], ["narrows", "arena"], ["east", "cathedral"], ["west", "shaft"], ["nest", "maw"]]

var cave: CaveField
var _grows: Array[Vector3] = []
var _marks: Array = []        ## [lamp, flame, cloth, side]
var _rng := RandomNumberGenerator.new()


func setup(stage: Stage) -> void:
	cave = stage.cave
	_rng.seed = 41
	for q: Array in TURNINGS:
		if cave.layout.find(q[0]) < 0 or cave.layout.find(q[1]) < 0:
			continue
		_mark(stage, cave.layout.at(q[0]), cave.layout.at(q[1]), q[2])
	_creep(stage)


func _mark(stage: Stage, from: Vector3, to: Vector3, side: float) -> void:
	var l := cave.layout
	var way := l.route(from, to).points
	way.insert(0, from)
	way.append(to)
	# The mouth: where it first gets narrow.
	var at := from
	var on := (to - from).normalized()
	var gone := 0.0
	for i in way.size() - 1:
		var steps := maxi(int(way[i].distance_to(way[i + 1])), 1)
		for k in steps:
			var p := way[i].lerp(way[i + 1], float(k) / steps)
			gone += way[i].distance_to(way[i + 1]) / steps
			var d := ((way[i + 1] - way[i]) * Vector3(1, 0, 1)).normalized()
			var across := d.cross(Vector3.UP)
			if gone > 4.0 and cave.trace(p, across, 9.0) + cave.trace(p, -across, 9.0) < 9.5 and cave.trace(p, Vector3.DOWN, 5.0) < 3.0:
				at = p
				on = d
				break
		if at != from:
			break
	if at == from or cave.layout.indoors(at):
		return
	var here := Node3D.new()
	add_child(here)
	var p := Props.new()
	here.add_child(p)
	p.setup(cave, stage.acoustics)
	var bone := Tissue.material("prop")
	bone.set_shader_parameter("paint", Color(0.40, 0.35, 0.26))
	bone.set_shader_parameter("decay", 0.4)
	p.ribs(at - on * 0.4, at + on * 0.4, 1, bone)
	var lamp := Lamp.make(Lamp.Kind.LIVING, Color.WHITE, 3.0, 11.0)
	lamp.position = at + Vector3.UP * 0.9 + on * 0.6
	here.add_child(lamp)
	var flame := ShaderMaterial.new()
	flame.shader = load("res://shaders/flame.gdshader")
	var cloth := Tissue.material("robe")
	var across := on.cross(Vector3.UP)
	var lit: Array[Transform3D] = []
	var sat: Array[Transform3D] = []
	for k in 16:
		var hand := -1.0 if k % 2 else 1.0
		var wide := cave.trace(at, across * hand, 6.0)
		var q := at + across * hand * (wide - _rng.randf_range(0.35, 1.0)) - on * _rng.randf_range(-0.8, 2.2)
		if cave.dist(q) < 0.2:
			continue
		q += Vector3.DOWN * cave.trace(q, Vector3.DOWN, 5.0)
		if q.y < l.water_at(q) + 0.05:
			continue
		if k < 2:
			sat.append(Transform3D(Basis(Vector3.UP, atan2(on.x, on.z)), q))
			lit.append(Transform3D(Basis.IDENTITY, sat[-1] * Vector3(0.0, 0.62, 0.52)))
		else:
			lit.append(Transform3D(Basis.IDENTITY, q + Vector3.UP * 0.12))
	var card := QuadMesh.new()
	card.size = Vector2(0.26, 0.26)
	card.center_offset = Vector3(0, 0.12, 0)
	for m: Array in [[MeshForge.pilgrim(false), cloth, sat], [card, flame, lit]]:
		if m[2].is_empty():
			continue
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = m[0]
		mm.instance_count = m[2].size()
		for i in mm.instance_count:
			mm.set_instance_transform(i, m[2][i])
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.material_override = m[1]
		mi.visibility_range_end = 45.0
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		here.add_child(mi)
	stage.sight.watch(here, AABB(at - Vector3.ONE * 5.0, Vector3.ONE * 10.0))
	_marks.append([lamp, flame, cloth, side])
	_paint(_marks[-1], side)


func _paint(m: Array, side: float) -> void:
	(m[0] as Lamp).light_color = Arena.BLUE if side < 0.0 else Arena.RED
	m[1].set_shader_parameter("core", Color(0.55, 0.75, 1.0) if side < 0.0 else Color(1.0, 0.45, 0.25))
	m[1].set_shader_parameter("halo_colour", Arena.BLUE if side < 0.0 else Arena.RED)
	m[2].set_shader_parameter("dark", Color(0.028, 0.048, 0.125) if side < 0.0 else Color(0.150, 0.026, 0.020))
	m[2].set_shader_parameter("worn", Color(0.065, 0.090, 0.150) if side < 0.0 else Color(0.185, 0.070, 0.045))


## Once in a while they have changed places in the night.
func deal(rng: RandomNumberGenerator, first: bool) -> void:
	var turned := not first and rng.randf() < 0.25
	for m: Array in _marks:
		_paint(m, m[3] * (-1.0 if turned else 1.0))


func somewhere_it_grows() -> Vector3:
	return _grows[randi() % _grows.size()]


## Out of the walls, never out of the floor where you walk.
func _creep(stage: Stage) -> void:
	var where := [[], []]
	var each := 13 if Quality.lite() else 22
	for q: Array in CREPT:
		var a := cave.layout.at(q[0])
		var b := cave.layout.at(q[1])
		var way := cave.layout.route(a, b).points
		way.insert(0, a)
		way.append(b)
		for i in each:
			var k := _rng.randi() % (way.size() - 1)
			var p := way[k].lerp(way[k + 1], _rng.randf())
			# In knots, so that there are places to hurry past.
			if sin(p.x * 0.33 + p.z * 0.41) < -0.2:
				continue
			var knot := Vector3(_rng.randfn(), _rng.randf_range(-0.5, 1.4), _rng.randfn()).normalized()
			for _k in 7:
				var dir := (knot + Vector3(_rng.randfn(), _rng.randfn(), _rng.randfn()) * 0.13).normalized()
				var far := cave.trace(p, dir, 14.0)
				if far > 13.0 or far < 0.6:
					continue
				var at := p + dir * far
				var s := cave.probe(at - dir * 0.15)
				var n := Vector3(s.x, s.y, s.z)
				if n.y > 0.35 or at.y < cave.layout.water_at(at) + 0.2:
					continue
				_grows.append(at + n * 0.4)
				var tall := minf(_rng.randf_range(0.5, 1.7), far * 0.45)
				var wide := _rng.randf_range(0.035, 0.075)
				var up := (n + Vector3(_rng.randfn(), _rng.randfn(), _rng.randfn()) * 0.35).normalized()
				var x := up.cross(Vector3(0.31, 0.2, 0.93)).normalized()
				where[_rng.randi() % 2].append(Transform3D(Basis(x, up, x.cross(up)) * Basis.from_scale(Vector3(wide, tall, wide)), at - n * 0.06))
	for k in 2:
		var m := Tissue.material("growth")
		m.set_shader_parameter("writhe", 1.0)
		m.set_shader_parameter("tint", [Color(0.80, 0.16, 0.14), Color(0.34, 0.24, 0.16)][k])
		stage.dressing._scatter(_tendril(k), m, Dressing.sorted(where[k]))


## Unit height along Y, like the others.
func _tendril(k: int) -> ArrayMesh:
	var d := Dressing.new()
	var mesh := d._lathe(11 if Quality.lite() else 16, 5 if Quality.lite() else 7, func(t: float) -> float:
		return maxf(pow(1.0 - t, 0.7) * (1.0 + 0.18 * sin(t * (17.0 + k * 11.0))), 0.02), 2.2, k + 3)
	d.free()
	return mesh
