extends Node3D
## A row of BodyForge's people, to look at.
##   godot --path . res://tools/bodies.tscn -- out=/tmp/x.jpg who=beg_a,beg_b

func _ready() -> void:
	var args := {}
	for a in OS.get_cmdline_user_args():
		if "=" in a:
			args[a.get_slice("=", 0)] = a.substr(a.find("=") + 1)
	var cave := CaveField.create(CaveLayout.hollow())
	var air := Atmosphere.new()
	add_child(air)
	air.setup(cave)
	air.clear(true)
	air.get_children().map(func(n: Node) -> void: if n is WorldEnvironment: n.queue_free())
	var env := WorldEnvironment.new()
	env.environment = Environment.new()
	env.environment.background_mode = Environment.BG_COLOR
	env.environment.background_color = Color(0.16, 0.17, 0.19)
	env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.environment.ambient_light_color = Color(0.5, 0.55, 0.6)
	env.environment.ambient_light_energy = 0.7
	add_child(env)
	var sun := DirectionalLight3D.new()
	sun.rotation = Vector3(-0.7, 0.6, 0)
	sun.light_energy = 1.6
	add_child(sun)
	var all: PackedStringArray = str(args.get("who", "beg_a,beg_b,beg_c,nail_a,nail_b,nail_c,hung,lying,standing,half,arm,leg,head")).split(",")
	for i in all.size():
		var mi := MeshInstance3D.new()
		mi.mesh = BodyForge.head() if all[i] == "head" else (BodyForge.skull() if all[i] == "skull" else (BodyForge.limb(all[i] == "arm") if all[i] in ["arm", "leg"] else BodyForge.who(all[i])))
		mi.material_override = Tissue.material("skull" if all[i] == "skull" else "body")
		var box := mi.mesh.get_aabb()
		mi.position = Vector3((i % 7 - 3) * 1.35, -box.get_center().y - 2.2 * (i / 7), 0) + cave.layout.at("arena")
		mi.rotation.y = float(args.get("turn", "0.5"))
		add_child(mi)
		print(all[i], " ", mi.mesh.surface_get_array_index_len(0) / 3, " far ", MeshForge.far(mi.mesh, 0.09).surface_get_array_index_len(0) / 3, " ", box)
	var cam := Camera3D.new()
	add_child(cam)
	cam.position = cave.layout.at("arena") + Vector3(0, -1.0, float(args.get("far", "7.0")))
	cam.fov = 45
	for _k in 5:
		await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_jpg(args.out, 0.92)
	get_tree().quit()
