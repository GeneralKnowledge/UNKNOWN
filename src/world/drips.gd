class_name Drips
extends Node3D
## Every drip that is heard can be seen: water from stone, blood from flesh.
## Blood leaves a mark.

const STAINS := 90

var cave: CaveField
var _falling: Array = []      ## [from, to, time, blood]
var _drops := MultiMesh.new()
var _stains := MultiMesh.new()
var _next := 0


func setup(p_cave: CaveField) -> void:
	cave = p_cave
	var bead := SphereMesh.new()
	bead.radius = 0.011
	bead.height = 0.06
	bead.radial_segments = 6
	bead.rings = 4
	_make(_drops, bead, 48, 0.10, 0.9)
	var splat := PlaneMesh.new()
	splat.size = Vector2(1, 1)
	var m := ShaderMaterial.new()
	m.shader = load("res://shaders/stain.gdshader")
	_make(_stains, splat, STAINS, 0.0, 1.0).material_override = m


func _make(mm: MultiMesh, mesh: Mesh, count: int, rough: float, alpha: float) -> MultiMeshInstance3D:
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = mesh
	mm.instance_count = count
	for i in count:
		mm.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3.ONE * 0.0001), Vector3(0, -900, 0)))
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.custom_aabb = cave.layout.bounds
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.roughness = rough
	m.metallic_specular = alpha
	mi.material_override = m
	add_child(mi)
	return mi


func drop(from: Vector3, to: Vector3, blood := false) -> void:
	if _falling.size() < _drops.instance_count:
		_falling.append([from, to, 0.0, blood or cave.layout.growth_at(to + Vector3.UP) > 0.4])


func _process(dt: float) -> void:
	for i in _drops.instance_count:
		if i >= _falling.size():
			_drops.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3.ONE * 0.0001), Vector3(0, -900, 0)))
			continue
		var f: Array = _falling[i]
		f[2] += dt
		var fell: float = 4.9 * f[2] * f[2]
		_drops.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3(1, 1 + f[2] * 2.0, 1)), f[0] - Vector3.UP * fell))
		_drops.set_instance_color(i, Color(0.20, 0.004, 0.004) if f[3] else Color(0.30, 0.36, 0.38))
	for i in range(_falling.size() - 1, -1, -1):
		var f: Array = _falling[i]
		if 4.9 * f[2] * f[2] >= f[0].y - f[1].y:
			if f[3] and f[1].y > cave.layout.water_at(f[1]) + 0.05:
				_mark(f[1])
			_falling.remove_at(i)


func _mark(p: Vector3) -> void:
	var s := cave.probe(p + Vector3.UP * 0.1)
	var n := Vector3(s.x, s.y, s.z)
	if n.y < 0.5:
		return
	var x := n.cross(Vector3(0.2, 0.1, 0.9)).normalized()
	_stains.set_instance_transform(_next, Transform3D(Basis(x, n, x.cross(n)) * Basis.from_scale(Vector3.ONE * randf_range(0.25, 0.7)), p + n * 0.02))
	_stains.set_instance_color(_next, Color(randf(), 0, 0))
	_next = (_next + 1) % STAINS
