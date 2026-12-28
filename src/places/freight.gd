class_name Freight
extends Node3D
## What the Long One is for. It does not know what it is carrying, and what it is
## carrying has stopped minding. It is only ever late or on time.

const EVERY := 3               ## segments from one of them to the next

var stage: Descent
var _them := MultiMesh.new()
var _node := MultiMeshInstance3D.new()
var _slots: Array[int] = []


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


func tick(_dt: float) -> void:
	if stage.director == null:
		return
	if _slots.is_empty():
		_load()
	var c: SpinePlan = stage.director.cast[Director.Part.LONG]
	_node.visible = c.visible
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
		_them.set_instance_transform(k, Transform3D(Basis(y.cross(face), y, face).orthonormalized(), at))
	_node.custom_aabb = c.extent()
