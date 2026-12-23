extends Descent
## Stills from the game, from chosen places. For looking at the set.
##   godot --path . res://tools/scout.tscn -- out=/tmp/x views="camp:0,0,2:3.1:0;hall:0,0,20:0:0.2"
## A view is room:offset:yaw:pitch. glory=<seconds into the climb>, awake=1,
## notorch=1, clear=1 (work lights), wait=<frames between views>,
## seconds=<simulated before each>, lamp=1 (a lamp by the camera).
## quality=<0 to 3>, noshadow=1, shadow=1 (the torch's), scale=<3D resolution>.
## A room of @CHOIR, @MASS and so on is that creature, looked at from the
## offset; @HAND is the nearest loose hand to the last place looked from.

var _args := {}


func _init() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("quality="):
			Quality.level = int(a.get_slice("=", 1))


func _built() -> void:
	for a in OS.get_cmdline_user_args():
		if "=" in a:
			_args[a.get_slice("=", 0)] = a.substr(a.find("=") + 1)
	hud._title.visible = false
	hud.darken(0.0, 0.01)
	observer.set_physics_process(false)
	observer.torch.visible = not _args.has("notorch")
	if _args.has("noshadow"):
		observer.torch.shadow_enabled = false
	if _args.has("shadow"):
		observer.torch.shadow_enabled = true
	if _args.has("scale"):
		get_window().scaling_3d_scale = float(_args.scale)
	if _args.has("clear"):
		air.clear(true)
	if _args.has("glory"):
		finale = true
		chant.climbing = float(_args.glory)
		observer.torch.light_energy = 0.6
	if _args.has("awake"):
		chant.over = true
		sanctum.awake = 1.0
		sanctum.watched = true
	if _args.has("lamp"):
		var lamp := OmniLight3D.new()
		lamp.light_energy = 1.6
		lamp.omni_range = 14.0
		lamp.position = Vector3(0.7, 0.8, 0)
		observer.camera.add_child(lamp)
	var i := 0
	for v: String in _args.views.split(";"):
		var f := v.split(":")
		var o := f[1].split_floats(",")
		var cam := observer.camera
		cam.position = (cave.layout.at(f[0]) if not f[0].begins_with("@") else cam.position) + Vector3(o[0], o[1], o[2])
		cam.basis = Basis(Vector3.UP, float(f[2])) * Basis(Vector3.RIGHT, float(f[3]))
		if f[0].begins_with("@"):
			_look_at(f[0].substr(1), Vector3(o[0], o[1], o[2]))
		observer.torch.transform = cam.transform.translated_local(Vector3(0.18, -0.16, 0))
		if not f[0].begins_with("@"):
			director.enter_room(f[0])
		for k in (0 if f[0].begins_with("@") else int(float(_args.get("seconds", "0")) * 60.0)):
			director.tick(1.0 / 60.0)
			advance(1.0 / 60.0)
			if k % 3 == 0:
				vermin.tick(0.05, cam.position, -cam.basis.z, observer.torch)
		var frames := int(_args.get("wait", "6"))
		var began := 0
		for k in frames:
			await RenderingServer.frame_post_draw
			if k == 2:
				began = Time.get_ticks_usec()
		print("%s  %.0f ms a frame, %d draws, %d k triangles" % [f[0], (Time.get_ticks_usec() - began) / 1000.0 / maxf(frames - 3, 1),
				Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME) / 1000.0])
		get_viewport().get_texture().get_image().save_jpg("%s_%d.jpg" % [_args.out, i], 0.92)
		i += 1
	get_tree().quit()


func _look_at(who: String, from: Vector3) -> void:
	var cam := observer.camera
	cam.position -= from
	var at := cam.position
	if who == "HAND":
		var best := INF
		for h in vermin._all:
			if h.out and h.pos.distance_to(cam.position) < best:
				best = h.pos.distance_to(cam.position)
				at = h.pos
	else:
		at = director.cast[Director.Part[who]].centre()
	var dir := from.normalized()
	cam.position = at + dir * minf(from.length(), maxf(cave.trace(at + dir * 0.4, dir, from.length()), 0.3))
	cam.look_at(at)
