class_name Rehearsal
extends Node
## Draws everything once before anybody is watching.
##
## The browser renderer builds a separate program for each surface under each
## combination of lights, the first time the two meet, and the picture stops
## while it does. So while the title is up, one small copy of every surface is
## shown to every kind of light in a viewport nobody sees, a few at a time, and
## the short sounds are read in between.
##
## In a browser nothing waits for a program (see web/shell.html), so there all of
## it is asked for at once and built while the game goes on.

signal finished

const FAR := Vector3(0, 900, 0)
const AT_ONCE := 4                ## surfaces met in one picture
## Lights a surface can be in reach of: [lamp, torch, lamp with shadows].
const LIGHTS := [[true, true, false], [true, false, false], [false, true, false], [false, false, false],
		[true, true, true], [true, false, true], [false, true, true], [false, false, true]]

var done := false
var _view := SubViewport.new()
var _stage := Node3D.new()
var _lamp := OmniLight3D.new()
var _torch := SpotLight3D.new()
var _shadowed := OmniLight3D.new()
var _parts: Array[GeometryInstance3D] = []
var _met := {}
var _asked := false             ## everything has been asked for
var _whole := 0                 ## pictures in a row with nothing missing


func setup(of: Node) -> void:
	_view.size = Vector2i(64, 64)
	_view.positional_shadow_atlas_size = 512
	_view.msaa_3d = Viewport.MSAA_DISABLED
	add_child(_view)
	_view.add_child(_stage)
	_stage.position = FAR
	var eye := Camera3D.new()
	eye.position = Vector3(0, 0, 2)
	_stage.add_child(eye)
	eye.current = true
	for l: Light3D in [_lamp, _torch, _shadowed]:
		l.light_energy = 0.1
		l.position = Vector3(0, 0.5, 1.5)
		_stage.add_child(l)
	_shadowed.shadow_enabled = true
	_gather(of)
	_run()


func _gather(n: Node) -> void:
	for c in n.get_children():
		if c != self:
			_gather(c)
	if n is MeshInstance3D and n.mesh:
		for s in n.mesh.get_surface_count():
			_cast(n, n.mesh, n.get_active_material(s), null)
	elif n is MultiMeshInstance3D and n.multimesh and n.multimesh.mesh:
		_cast(n, n.multimesh.mesh, n.material_override if n.material_override else n.multimesh.mesh.surface_get_material(0), n.multimesh)
	elif n is CPUParticles3D and n.mesh:
		var like := MultiMesh.new()
		like.use_colors = true
		like.use_custom_data = true
		_cast(n, n.mesh, n.material_override if n.material_override else n.mesh.surface_get_material(0), like)


## One copy of a surface, unless there is one like it.
func _cast(from: GeometryInstance3D, mesh: Mesh, m: Material, many: MultiMesh) -> void:
	if m == null:
		return
	var key := [m.shader if m is ShaderMaterial else m, many != null, many != null and many.use_colors, many != null and many.use_custom_data]
	if _met.has(key):
		return
	_met[key] = true
	var copy: GeometryInstance3D
	if many:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = many.use_colors
		mm.use_custom_data = many.use_custom_data
		mm.mesh = mesh
		mm.instance_count = 1
		mm.set_instance_transform(0, Transform3D())
		copy = MultiMeshInstance3D.new()
		copy.multimesh = mm
	else:
		copy = MeshInstance3D.new()
		copy.mesh = mesh
	copy.material_override = m
	copy.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	# Whatever its size, it counts as being just in front of the camera.
	copy.scale = Vector3.ONE * 0.2 / maxf(mesh.get_aabb().size.length(), 0.01)
	copy.custom_aabb = AABB(-Vector3.ONE / copy.scale * 0.5, Vector3.ONE / copy.scale)
	copy.visible = false
	_stage.add_child(copy)
	_parts.append(copy)


## How many programs the browser has still to build.
static func waiting() -> int:
	return int(JavaScriptBridge.eval("unknownPrograms.waiting()", true)) if OS.has_feature("web") else 0


## True once everything in front of the camera has been drawn, with nothing left
## out for want of a program.
func seen() -> bool:
	if not OS.has_feature("web"):
		return done
	if not _asked:
		return false
	_whole = _whole + 1 if int(JavaScriptBridge.eval("unknownPrograms.missed()", true)) == 0 else 0
	return _whole > 3


func _run() -> void:
	var web := OS.has_feature("web")
	var at_once := _parts.size() if web else AT_ONCE
	# What the title is standing in front of comes first.
	for _i in 4:
		await RenderingServer.frame_post_draw
	for lit: Array in LIGHTS:
		if lit[2] and Quality.current().shadows == 0:
			continue
		_lamp.visible = lit[0]
		_torch.visible = lit[1]
		_shadowed.visible = lit[2]
		for i in range(0, _parts.size(), at_once):
			var now := _parts.slice(i, i + at_once)
			for p in now:
				p.visible = true
			_view.render_target_update_mode = SubViewport.UPDATE_ONCE
			SoundBank.get_one_ready()
			await RenderingServer.frame_post_draw
			if not is_inside_tree():
				return     # somebody left
			for p in now:
				p.visible = false
	_view.queue_free()
	_asked = true
	while SoundBank.get_one_ready():
		await get_tree().process_frame
		if not is_inside_tree():
			return
	while waiting() > 0:
		await get_tree().create_timer(0.1).timeout
		if not is_inside_tree():
			return
	done = true
	finished.emit()
