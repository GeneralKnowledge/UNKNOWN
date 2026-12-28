class_name Flock
extends Node3D
## A great many of one thing, standing where it was put. In blocks, so that what
## is behind you or a long way off costs little or nothing.

var stage: Stage
var _blocks: Array = []       ## [node, middle]
var _near: Mesh
var _far: Mesh
var _close := 10.0
var _gone := 40.0
var _in := 0.0
var _heed := 0.0


static func of(p_stage: Stage, to: Node3D, mesh: Mesh, material: Material, places: Array[Transform3D], close := 10.0, gone := 40.0, cell := 0.09, block := 8.0) -> Flock:
	var f := Flock.new()
	f.stage = p_stage
	f._near = mesh
	f._far = MeshForge.far(mesh, cell) if cell > 0.0 else mesh
	f._close = close
	f._gone = gone
	to.add_child(f)
	var by := {}
	for t in places:
		var key := Vector3i((t.origin / block).floor())
		if not by.has(key):
			by[key] = [] as Array[Transform3D]
		by[key].append(t)
	for key: Vector3i in by:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = f._far
		mm.instance_count = by[key].size()
		for i in mm.instance_count:
			mm.set_instance_transform(i, by[key][i])
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.material_override = material
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.extra_cull_margin = 1.0
		mi.visibility_range_end = gone + block
		f.add_child(mi)
		f._blocks.append([mi, (Vector3(key) + Vector3.ONE * 0.5) * block, by[key]])
		p_stage.sight.watch(mi, AABB(Vector3(key) * block, Vector3.ONE * block))
	return f


## All of them turn to look at somebody, or go back to what they were doing.
## much: 0 to 1. They do not quite do it together.
func regard(who: Vector3, much: float) -> void:
	if much <= 0.0 and _heed <= 0.0:
		return
	_heed = much
	for b: Array in _blocks:
		var mm: MultiMesh = b[0].multimesh
		for i in mm.instance_count:
			var home: Transform3D = b[2][i]
			var to := who - home.origin
			var turn := wrapf(atan2(to.x, to.z) - atan2(home.basis.z.x, home.basis.z.z), -PI, PI)
			var on := smoothstep(0.0, 1.0, clampf(much * 1.5 - 0.5 * fposmod(home.origin.z * 0.618 + i * 0.38, 1.0), 0.0, 1.0))
			mm.set_instance_transform(i, Transform3D(Basis(Vector3.UP, turn * on) * home.basis, home.origin))


func _process(dt: float) -> void:
	_in -= dt
	if _in > 0.0:
		return
	_in = 0.25
	var eye := stage.observer.camera.global_position
	for b: Array in _blocks:
		var d := eye.distance_to(b[1]) - 5.0
		var want := _near if d < _close else _far
		var mm: MultiMesh = b[0].multimesh
		if mm.mesh != want:
			mm.mesh = want


static func cloth(side: float) -> ShaderMaterial:
	var m := Tissue.material("robe")
	m.set_shader_parameter("dark", Color(0.028, 0.048, 0.125) if side < 0.0 else Color(0.150, 0.026, 0.020))
	m.set_shader_parameter("worn", Color(0.065, 0.090, 0.150) if side < 0.0 else Color(0.185, 0.070, 0.045))
	return m


static func fire(side: float) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = load("res://shaders/flame.gdshader")
	if side != 0.0:
		m.set_shader_parameter("core", Color(0.55, 0.75, 1.0) if side < 0.0 else Color(1.0, 0.45, 0.25))
		m.set_shader_parameter("halo_colour", Arena.BLUE if side < 0.0 else Arena.RED)
	return m


static func card(size := 0.24) -> QuadMesh:
	var q := QuadMesh.new()
	q.size = Vector2(size, size)
	q.center_offset = Vector3(0, size * 0.46, 0)
	return q


static func body(what: String = "") -> ShaderMaterial:
	var m := Tissue.material("body")
	m.set_shader_parameter("pale", Color(0.50, 0.42, 0.36))
	if what != "":
		m.set_shader_parameter(what, 1.0)
	return m


## Boxes, all in one mesh: [middle, size, turn].
static func boxes(all: Array) -> ArrayMesh:
	var one := Props.points(BoxMesh.new())
	var corners: PackedVector3Array = one[Mesh.ARRAY_VERTEX]
	var facing: PackedVector3Array = one[Mesh.ARRAY_NORMAL]
	var round_it: PackedInt32Array = one[Mesh.ARRAY_INDEX]
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()
	var idx := PackedInt32Array()
	idx.resize(all.size() * round_it.size())
	var k := 0
	for b: Array in all:
		var turned := Basis.from_euler(b[2]) if b.size() > 2 else Basis.IDENTITY
		var first := v.size()
		v.append_array(Transform3D(turned * Basis.from_scale(b[1]), b[0]) * corners)
		n.append_array(Transform3D(turned, Vector3.ZERO) * facing)
		uv.append_array(one[Mesh.ARRAY_TEX_UV])
		for i in round_it:
			idx[k] = first + i
			k += 1
	return MeshForge._commit(v, n, idx, {Mesh.ARRAY_TEX_UV: uv})


static func label(text: String, size: float, at: Transform3D, colour := Color(0.30, 0.015, 0.01)) -> Label3D:
	var l := Label3D.new()
	l.text = text
	l.font_size = 64
	l.pixel_size = size / 64.0
	l.line_spacing = -10.0
	l.modulate = colour
	l.outline_size = 0
	l.shaded = true
	l.alpha_cut = Label3D.ALPHA_CUT_DISCARD
	l.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	l.transform = at
	l.visibility_range_end = 16.0
	return l
