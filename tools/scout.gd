extends Descent
## Stills from the game, from chosen places. For looking at the set.
##   godot --path . res://tools/scout.tscn -- out=/tmp/x views="camp:0,0,2:3.1:0;hall:0,0,20:0:0.2"
## A view is room:offset:yaw:pitch. glory=<seconds into the climb>, awake=1,
## notorch=1, clear=1 (work lights), wait=<frames between views>,
## seconds=<simulated before each>.

var _args := {}


func _built() -> void:
	for a in OS.get_cmdline_user_args():
		if "=" in a:
			_args[a.get_slice("=", 0)] = a.substr(a.find("=") + 1)
	hud._title.visible = false
	hud.darken(0.0, 0.01)
	observer.set_physics_process(false)
	observer.torch.visible = not _args.has("notorch")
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
	var i := 0
	for v: String in _args.views.split(";"):
		var f := v.split(":")
		var o := f[1].split_floats(",")
		var cam := observer.camera
		cam.position = cave.layout.at(f[0]) + Vector3(o[0], o[1], o[2])
		cam.basis = Basis(Vector3.UP, float(f[2])) * Basis(Vector3.RIGHT, float(f[3]))
		observer.torch.transform = cam.transform.translated_local(Vector3(0.18, -0.16, 0))
		director.enter_room(f[0])
		for k in int(float(_args.get("seconds", "0")) * 60.0):
			director.tick(1.0 / 60.0)
			advance(1.0 / 60.0)
			if k % 3 == 0:
				vermin.tick(0.05, cam.position, -cam.basis.z, observer.torch)
		for k in int(_args.get("wait", "6")):
			await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_jpg("%s_%d.jpg" % [_args.out, i], 0.92)
		i += 1
	get_tree().quit()
