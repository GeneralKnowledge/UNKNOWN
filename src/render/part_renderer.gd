class_name PartRenderer
extends MultiMeshInstance3D
## Rigid-ish parts (hands, heads) as one multimesh with per-instance custom data.

var count: int
var kind := ""                ## which shader: hand, or head
var _buf: PackedFloat32Array
var _near: ArrayMesh


func setup(mesh: Mesh, shader_name: String, p_count: int, rng_seed: int) -> void:
	count = p_count
	kind = shader_name
	multimesh = MultiMesh.new()
	multimesh.transform_format = MultiMesh.TRANSFORM_3D
	multimesh.use_custom_data = true
	multimesh.mesh = mesh
	_near = mesh
	# Made now, not the first time one is seen a long way off.
	if not "_far" in mesh.resource_name:
		MeshForge.far(mesh)
		if Quality.lite():
			MeshForge.some(mesh)
	multimesh.instance_count = count
	var m := Tissue.material(shader_name)
	Tissue.complexion(m, rng_seed)
	material_override = m
	_buf.resize(count * 16)
	_buf.fill(0.0)
	top_level = true


func put(i: int, b: Basis, p: Vector3, c0: float, c1: float, c2: float, c3: float) -> void:
	var o := i * 16
	_buf[o] = b.x.x
	_buf[o + 1] = b.y.x
	_buf[o + 2] = b.z.x
	_buf[o + 3] = p.x
	_buf[o + 4] = b.x.y
	_buf[o + 5] = b.y.y
	_buf[o + 6] = b.z.y
	_buf[o + 7] = p.y
	_buf[o + 8] = b.x.z
	_buf[o + 9] = b.y.z
	_buf[o + 10] = b.z.z
	_buf[o + 11] = p.z
	_buf[o + 12] = c0
	_buf[o + 13] = c1
	_buf[o + 14] = c2
	_buf[o + 15] = c3


## Fewer triangles while it is far off: 0 all of them, 1 a few steps away, 2 too
## far to count its fingers, 3 no more than a shape.
func coarse(how: int) -> void:
	multimesh.mesh = _near if how == 0 else MeshForge.some(_near) if how == 1 else MeshForge.far(_near, 0.055 if how == 2 else 0.09)


## drawn: how many were put this time, if not all.
func upload(box: AABB, drawn := -1) -> void:
	if count > 0:
		multimesh.visible_instance_count = drawn
		visible = drawn != 0
		multimesh.buffer = _buf
		custom_aabb = box


func held() -> Variant:
	return _buf.duplicate()


func show_held(v: Variant) -> void:
	_buf = v.duplicate()
	upload(custom_aabb)
