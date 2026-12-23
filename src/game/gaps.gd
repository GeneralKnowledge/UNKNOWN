extends Descent
## Finds blocks of rock that ought to be in the picture and are not.
##
##   godot --path . --rendering-method gl_compatibility res://scenes/gaps.tscn
##
## In a browser: index.html?gaps=1. From every room it looks six ways, works out
## which block each part of the view lands on, takes that block away and sees
## whether the picture changes. If not, it was never there: it says so, and tries
## a few things on it to see which brings it back.
##   only=names,mouth   some of the rooms
##   short=1            the original cave
##   lose=names         leaves out the block under that room, to test the test

const GRID := 26
const SAME := 0.012            ## less change than this is noise

var _args := {}
var _rock: Array[MeshInstance3D] = []
var _boxes: Array[AABB] = []
var _bad := {}


func _init() -> void:
	for a in OS.get_cmdline_user_args():
		if "=" in a:
			_args[a.get_slice("=", 0)] = a.substr(a.find("=") + 1)
	if OS.has_feature("web"):
		for a in str(JavaScriptBridge.eval("location.search.substring(1)", true)).split("&"):
			if "=" in a:
				_args[a.get_slice("=", 0)] = a.get_slice("=", 1).uri_decode()
	Quality.level = int(_args.get("quality", str(Quality.MEDIUM)))
	short_way = _args.has("short")


func _built() -> void:
	hud._title.visible = false
	hud.darken(0.0, 0.01)
	for w in find_children("*", "WebFit", true, false):
		w.set_process(false)
	observer.set_physics_process(false)
	# Light enough everywhere to tell rock from no rock.
	air.environment.background_color = Color.MAGENTA
	air.environment.ambient_light_color = Color.WHITE
	air.environment.ambient_light_energy = 6.0
	for m in find_children("*", "MeshInstance3D", false, false):
		var paint := (m as MeshInstance3D).material_override as ShaderMaterial
		if paint and paint.shader.resource_path.ends_with("/rock.gdshader"):
			_rock.append(m)
			_boxes.append((m as MeshInstance3D).mesh.get_aabb().grow(0.02))
	# Nothing else may stand in the way of it.
	for g: GeometryInstance3D in find_children("*", "GeometryInstance3D", true, false):
		if not (g is MeshInstance3D and _rock.has(g)):
			g.layers = 0
	if _args.has("lose"):
		var under := cave.layout.at(_args.lose) + Vector3.UP * 0.5
		under += Vector3.DOWN * cave.trace(under, Vector3.DOWN, 20.0)
		for i in _boxes.size():
			if _boxes[i].has_point(under):
				_rock[i].layers = 0
	if _rehearsal and OS.has_feature("web"):
		await _rehearsal.finished
	elif _rehearsal:
		_rehearsal.queue_free()
	print("GAPS %d blocks of rock, %s, %s" % [_rock.size(), RenderingServer.get_video_adapter_name(), get_viewport().get_visible_rect().size])
	observer.camera.fov = 90.0
	var looked := 0
	for r in cave.layout.rooms:
		if _args.has("only") and not r.name in _args.only.split(","):
			continue
		for d in 6:
			await _look(r.name, r.stand + Vector3.UP * 1.2, d)
			looked += 1
	print("GAPS done: %d views, %d blocks not drawn" % [looked, _bad.size()])
	hud.say("%d views, %d blocks not drawn" % [looked, _bad.size()], 600.0)
	if not OS.has_feature("web"):
		get_tree().quit()


func _look(room: String, from: Vector3, way: int) -> void:
	var cam := observer.camera
	cam.position = from
	cam.basis = Basis(Vector3.UP, way * PI / 2.0) if way < 4 else Basis(Vector3.RIGHT, (way * 2 - 9) * PI / 2.0)
	observer.torch.transform = cam.transform
	# Which part of the picture lands on which block.
	var size := get_viewport().get_visible_rect().size
	var on := {}
	for y in GRID:
		for x in GRID:
			var at := Vector2((x + 0.5) / GRID, (y + 0.5) / GRID)
			var dir := cam.project_ray_normal(at * size)
			var far := cave.trace(from, dir, 60.0)
			if far >= 59.0:
				continue
			var p := from + dir * far
			var which := -1
			for i in _boxes.size():
				if _boxes[i].has_point(p):
					which = i if which < 0 else -2
			if which >= 0:
				if not on.has(which):
					on[which] = []
				on[which].append(at)
	var whole := await _picture()
	for i: int in on:
		if on[i].size() < 5 or _bad.has(i):
			continue
		if await _shows(i, on[i], whole):
			continue
		# In a browser it may only be that its program is still being built.
		for _k in 90:
			await get_tree().process_frame
		whole = await _picture()
		if await _shows(i, on[i], whole):
			continue
		_bad[i] = true
		var said := "GAP block %d from %s way %d, %d points, %s, visible %s, %d triangles" % [i, room, way, on[i].size(), _boxes[i], _rock[i].is_visible_in_tree(), _rock[i].mesh.surface_get_array_index_len(0) / 3]
		for t: Array in _remedies(i):
			t[1].call()
			for _k in 40:
				await get_tree().process_frame
			said += "; %s: %s" % [t[0], "back" if await _shows(i, on[i], await _picture()) else "no"]
			t[2].call()
			for _k in 4:
				await get_tree().process_frame
		print(said)


## Does the picture change where this block should be, when it is taken away?
func _shows(i: int, at: Array, whole: Image) -> bool:
	var layers := _rock[i].layers
	_rock[i].layers = 0
	var without := await _picture()
	_rock[i].layers = layers
	# Points near a seam may belong to the next block, so what counts is whether
	# anything at all goes: taking away what was never drawn changes nothing.
	var changed := 0
	for y in GRID * 2:
		for x in GRID * 2:
			var p := Vector2(x + 0.5, y + 0.5) / (GRID * 2)
			changed += int(_far(_around(whole, p), _around(without, p)) > SAME * 3.0)
	return changed > at.size() * 0.25


func _far(a: Color, b: Color) -> float:
	return absf(a.r - b.r) + absf(a.g - b.g) + absf(a.b - b.b)


func _around(img: Image, at: Vector2) -> Color:
	var c := Color(0, 0, 0)
	var o := Vector2i(at * Vector2(img.get_size()))
	for y in range(-2, 3):
		for x in range(-2, 3):
			c += img.get_pixelv((o + Vector2i(x, y)).clamp(Vector2i.ZERO, img.get_size() - Vector2i.ONE))
	return c / 25.0


func _picture() -> Image:
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	return get_viewport().get_texture().get_image()


## [what, do it, undo it]
func _remedies(i: int) -> Array:
	var m := _rock[i]
	var mesh := m.mesh
	var rock := m.material_override
	var plain := StandardMaterial3D.new()
	plain.albedo_color = Color.GREEN
	var a := mesh.surface_get_arrays(0)
	var loose := ArrayMesh.new()
	loose.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	var again := ArrayMesh.new()
	again.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, Mesh.ARRAY_FLAG_COMPRESS_ATTRIBUTES)
	var lamps := get_tree().get_nodes_in_group("lamps")
	var lit := lamps.map(func(l: Node) -> int: return l.light_cull_mask)
	return [
		["plain material", func() -> void: m.material_override = plain, func() -> void: m.material_override = rock],
		["uncompressed mesh", func() -> void: m.mesh = loose, func() -> void: m.mesh = mesh],
		["same mesh made again", func() -> void: m.mesh = again, func() -> void: m.mesh = mesh],
		["no torch", func() -> void: observer.torch.light_cull_mask = 0, func() -> void: observer.torch.light_cull_mask = 0xFFFFF],
		["no lamps", func() -> void: lamps.map(func(l: Node) -> void: l.light_cull_mask = 0), func() -> void: for k in lamps.size(): lamps[k].light_cull_mask = lit[k]],
		["never culled", func() -> void: m.extra_cull_margin = 500.0, func() -> void: m.extra_cull_margin = 0.0],
		["sightlines off", func() -> void: sight.forget(), func() -> void: pass],
	]
