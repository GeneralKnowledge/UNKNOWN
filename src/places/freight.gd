class_name Freight
extends Node3D
## What the Long One is for. It does not know what it is carrying, and what it is
## carrying has stopped minding. It is only ever late or on time.

const YOURS := 3               ## which of them is wearing your coat
const EVERY := 3               ## segments from one of them to the next

var stage: Descent
var _them := MultiMesh.new()
var _node := MultiMeshInstance3D.new()
var _slots: Array[int] = []
var _you := MeshInstance3D.new()
var _known := 0
var _skins: Array[ShaderMaterial] = []
var _meshes: Array[Mesh] = []


func setup(p_stage: Descent) -> void:
	stage = p_stage


## Not until there is something to load it on to.
func _load() -> void:
	var c: SpinePlan = stage.director.cast[Director.Part.LONG]
	var i := 3
	while i < c.n - 4:
		_slots.append(i)
		i += EVERY
	var body := BodyForge.who("towed")
	_them.transform_format = MultiMesh.TRANSFORM_3D
	_them.mesh = MeshForge.far(body, 0.05) if Quality.lite() else body
	_them.instance_count = _slots.size()
	var skin := Flock.body("alike")
	skin.set_shader_parameter("gore", 0.8)
	_node.multimesh = _them
	_node.material_override = skin
	_node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_node)
	_skins = [skin, Flock.body("alike")]
	_skins[1].set_shader_parameter("clothed", 1.0)
	_skins[1].set_shader_parameter("cloth", Expected.CLOTH)
	_skins[1].set_shader_parameter("gore", 0.0)
	_meshes = [_them.mesh, MeshForge.far(BodyForge.who("standing"), 0.05)]
	_you.mesh = BodyForge.who("standing")
	_you.material_override = _skins[1]
	add_child(_you)
	expect(_known)


## 0: it is nobody you know. Then it is one of them, and in the end it is all of them.
func expect(d: int) -> void:
	_known = d
	if _slots.is_empty():
		return
	_you.visible = d > 0
	_them.mesh = _meshes[int(d >= 3)]
	_node.material_override = _skins[int(d >= 3)]


func tick(_dt: float) -> void:
	if stage.director == null:
		return
	if _slots.is_empty():
		_load()
	var c: SpinePlan = stage.director.cast[Director.Part.LONG]
	_node.visible = c.visible
	_you.visible = c.visible and _known > 0
	if not c.visible:
		return
	for k in _slots.size():
		var i := _slots[k]
		var up := c.ups[i]
		var along := (c.p[i - 1] - c.p[i + 1]).normalized()
		up = (up - along * up.dot(along)).normalized()
		if along.length_squared() < 0.5 or up.length_squared() < 0.5:
			continue
		# Head to the front or head to the back, whichever way they were picked up.
		var y := along if k % 3 else -along
		var face := up.rotated(along, 0.5 * sin(k * 2.4))
		if k % 4 == 2:
			face = -face
		var side := 0.07 * sin(k * 5.1)
		var at := c.p[i] + up * (c.radius[i] + 0.13) + up.cross(along) * side
		var lie := Transform3D(Basis(y.cross(face), y, face).orthonormalized(), at)
		if _known >= 3 or _known > 0 and k == YOURS:
			lie.origin -= lie.basis.y * 0.9       # these are measured from the feet
		if _known > 0 and k == YOURS:
			_you.transform = lie
			lie = lie.scaled_local(Vector3.ONE * 0.001)
		_them.set_instance_transform(k, lie)
	_node.custom_aabb = c.extent()
