class_name ChainRenderer
extends MultiMeshInstance3D
## Draws any number of jointed tubes (limbs, tentacles, trunks) in one call.
## Joint positions go into a float texture and chain.gdshader does the skinning,
## so the CPU cost per limb is a few float writes.

var columns: int
var chains: int
var trunk: bool
var _buf: PackedFloat32Array
var _image: Image
var _texture: ImageTexture
var _mat: ShaderMaterial
var _rings: int
var _sides: int


func setup(p_chains: int, max_joints: int, rings: int, sides: int, rng_seed: int, p_trunk := false) -> void:
	chains = maxi(p_chains, 1)
	columns = maxi(max_joints, 3)
	trunk = p_trunk
	_rings = rings
	_sides = sides
	_buf.resize(columns * chains * 2 * 4)
	_buf.fill(0.0)
	_image = Image.create_from_data(columns, chains * 2, false, Image.FORMAT_RGBAF, _buf.to_byte_array())
	_texture = ImageTexture.create_from_image(_image)
	_mat = Tissue.material("chain")
	Tissue.complexion(_mat, rng_seed)
	_mat.set_shader_parameter("joints", _texture)
	_mat.set_shader_parameter("trunk", trunk)
	_mat.set_shader_parameter("trunk_count", max_joints)
	material_override = _mat
	multimesh = MultiMesh.new()
	multimesh.transform_format = MultiMesh.TRANSFORM_3D
	multimesh.mesh = MeshForge.tube(rings, sides)
	multimesh.instance_count = chains
	for i in chains:
		multimesh.set_instance_transform(i, Transform3D.IDENTITY)
	top_level = true


func coarse(how: int) -> void:
	multimesh.mesh = MeshForge.tube(maxi(_rings / 3, 8), mini(_sides, 6)) if how >= 2 else MeshForge.tube(maxi(_rings * 2 / 3, 8), mini(_sides, 8)) if how == 1 else MeshForge.tube(_rings, _sides)


func style(param: String, value: Variant) -> void:
	_mat.set_shader_parameter(param, value)


func set_limb(i: int, joints: PackedVector3Array, radii: PackedFloat32Array, pole: Vector3, seed_value: float, leg := false) -> void:
	var o := i * 2 * columns * 4
	var n := joints.size()
	for j in n:
		var p := joints[j]
		_buf[o] = p.x
		_buf[o + 1] = p.y
		_buf[o + 2] = p.z
		_buf[o + 3] = radii[j]
		o += 4
	o = (i * 2 + 1) * columns * 4
	_buf[o] = pole.x
	_buf[o + 1] = pole.y
	_buf[o + 2] = pole.z
	_buf[o + 3] = seed_value
	_buf[o + 4] = 0.0
	_buf[o + 7] = n
	_buf[o + 8] = 1.0 if leg else 0.0


## Secondary limb: the vertex shader finds the knee.
func set_limb_ends(i: int, root: Vector3, tip: Vector3, r0: float, r1: float, pole: Vector3,
		upper: float, lower: float, seed_value: float, leg := false) -> void:
	var o := i * 2 * columns * 4
	_buf[o] = root.x
	_buf[o + 1] = root.y
	_buf[o + 2] = root.z
	_buf[o + 3] = r0
	_buf[o + 4] = tip.x
	_buf[o + 5] = tip.y
	_buf[o + 6] = tip.z
	_buf[o + 7] = r1
	o += columns * 4
	_buf[o] = pole.x
	_buf[o + 1] = pole.y
	_buf[o + 2] = pole.z
	_buf[o + 3] = seed_value
	_buf[o + 4] = 1.0
	_buf[o + 5] = upper
	_buf[o + 6] = lower
	_buf[o + 7] = 3.0
	_buf[o + 8] = 1.0 if leg else 0.0


func set_trunk_joint(j: int, p: Vector3, radius: float, up: Vector3) -> void:
	var o := j * 4
	_buf[o] = p.x
	_buf[o + 1] = p.y
	_buf[o + 2] = p.z
	_buf[o + 3] = radius
	o += columns * 4
	_buf[o] = up.x
	_buf[o + 1] = up.y
	_buf[o + 2] = up.z
	if j > 0:
		_buf[o + 3] = 0.0


func upload(box: AABB) -> void:
	_image.set_data(columns, chains * 2, false, Image.FORMAT_RGBAF, _buf.to_byte_array())
	_texture.update(_image)
	custom_aabb = box


## The pose as it stands, to be put back later. See Reel.
func held() -> Variant:
	return _buf.duplicate()


func show_held(v: Variant) -> void:
	_buf = v.duplicate()
	upload(custom_aabb)
