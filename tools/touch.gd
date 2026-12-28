extends Descent
## Writes down everything that stands about in the game, for checks/touch.py to go
## round and see what can be walked through, and what is touching nothing.
##   xvfb-run -a godot --rendering-method gl_compatibility --path . res://tools/touch.tscn -- out=/tmp/touch

var _tris := {}


func _init() -> void:
	deep = "deep=1" in OS.get_cmdline_user_args()


func _built() -> void:
	observer.set_physics_process(false)
	var out := "/tmp/touch"
	for a in OS.get_cmdline_user_args():
		if a.begins_with("out="):
			out = a.trim_prefix("out=")
		if a.begins_with("keep="):
			var n := Footing.new()
			n.cells = FileAccess.get_file_as_bytes(a.trim_prefix("keep=")).to_int32_array()
			ResourceSaver.save(n, "res://assets/caves/%s_footing.res" % cave.layout.name, ResourceSaver.FLAG_COMPRESS)
			print("%d squares taken up" % (n.cells.size() / 4))
			get_tree().quit()
			return
	DirAccess.make_dir_recursive_absolute(out)
	var f := FileAccess.open(out + "/field.bin", FileAccess.WRITE)
	f.store_buffer(cave.data.to_byte_array())
	f = FileAccess.open(out + "/things.jsonl", FileAccess.WRITE)
	var o := cave.origin
	f.store_line(JSON.stringify({field = [o.x, o.y, o.z, cave.nx, cave.ny, cave.nz, CaveField.CELL], starts = _starts()}))
	for n: Node in hollow.find_children("*", "", true, false) + sanctum.find_children("*", "", true, false):
		var mesh: Mesh = null
		var places: Array[Transform3D] = []
		if n is MultiMeshInstance3D:
			var mm: MultiMesh = n.multimesh
			if mm == null:
				continue
			mesh = mm.mesh
			for i in mm.instance_count if mm.visible_instance_count < 0 else mm.visible_instance_count:
				places.append(n.global_transform * mm.get_instance_transform(i))
		elif n is MeshInstance3D:
			mesh = n.mesh
			places.append(n.global_transform)
		if mesh == null or not (n as Node3D).visible:
			continue
		var who := n
		var name := ""
		while who and who != self:
			var s: Script = who.get_script()
			name = (s.get_global_name() if s and s.get_global_name() != "" else who.name) + "/" + name
			who = who.get_parent()
		var flat := []
		for t in places:
			flat.append([t.basis.x.x, t.basis.y.x, t.basis.z.x, t.origin.x, t.basis.x.y, t.basis.y.y, t.basis.z.y, t.origin.y, t.basis.x.z, t.basis.y.z, t.basis.z.z, t.origin.z])
		var mat := (n as GeometryInstance3D).material_override as ShaderMaterial
		f.store_line(JSON.stringify({name = name, mesh = _keep(mesh, out), places = flat, paint = mat.shader.resource_path.get_file() if mat and mat.shader else ""}))
	f.close()
	print("written, %d meshes" % _tris.size())
	get_tree().quit()


func _starts() -> Array:
	var all := []
	for place: String in ["heart", "pyre", "vigil", "nest", "ford", "shaft", "camp", "cells", "rites", "well", "ossuary", "twin"]:
		var at: Vector3 = hollow._landing(place)[0]
		all.append([at.x, at.y, at.z, place])
	return all


func _keep(mesh: Mesh, out: String) -> int:
	if _tris.has(mesh):
		return _tris[mesh]
	var id := _tris.size()
	_tris[mesh] = id
	var f := FileAccess.open("%s/m%d.bin" % [out, id], FileAccess.WRITE)
	f.store_buffer(mesh.get_faces().to_byte_array())
	return id
