extends Node3D
## A row of beasts, to look at. Seeds from `seed=`, `kind=`, `act=`, out=/tmp/x.
##   godot --path . res://tools/beasts.tscn -- out=/tmp/x seed=1 act=ROAM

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
	var at := cave.layout.at("arena") + Vector3(0, 0, 6)
	var env := WorldEnvironment.new()
	env.environment = Environment.new()
	env.environment.background_mode = Environment.BG_COLOR
	env.environment.background_color = Color(0.16, 0.17, 0.19)
	env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.environment.ambient_light_color = Color(0.5, 0.55, 0.6)
	env.environment.ambient_light_energy = 2.5
	add_child(env)
	air.get_children().map(func(n: Node) -> void: if n is WorldEnvironment: n.queue_free())
	var sun := DirectionalLight3D.new()
	sun.rotation = Vector3(-0.8, 0.7, 0)
	sun.light_energy = 5.0
	add_child(sun)
	var all: Array[BeastPlan] = []
	for i in 6:
		var c: BeastPlan = Creature.spawn(CreatureConfig.beast(int(args.get("seed", "1")) + i, int(args.get("kind", str(i % 4)))), cave, at + Vector3((i % 3 - 1) * 4.6, 0, -4.5 * (i / 3)))
		add_child(c)
		c.yaw = 0.9
		c.place(at + Vector3((i % 3 - 1) * 4.6, 0, -4.5 * (i / 3)))
		c.mind.command(c.pos)
		all.append(c)
	var cam := Camera3D.new()
	add_child(cam)
	cam.position = at + Vector3(0, 1.2, 6.2)
	cam.look_at(at + Vector3(0, -0.6, -1.5))
	cam.fov = 60
	if args.has("near"):
		cam.position = at + Vector3((int(args.near) % 3 - 1) * 4.6, 0, -4.5 * (int(args.near) / 3)) + Vector3(-1.9, 0.1, -1.5) * float(args.get("far", "1"))
		cam.look_at(at + Vector3((int(args.near) % 3 - 1) * 4.6, -0.7, -4.5 * (int(args.near) / 3)))
	var walk: bool = args.get("act", "") == "ROAM"
	for i in all.size():
		var c := all[i]
		if walk:
			c.yaw = PI / 2
			c.pos += Vector3(1.5, 0, 0)
			c.place(c.pos + Vector3.UP)
			c.mind.command(c.pos + Vector3(-9, 1.6, 0))
		elif args.has("act"):
			c.set_act(BeastPlan.Do[args.act], c.pos + Vector3(-3, 1, -2.0))
	for k in int(args.get("frames", "90")):
		Senses.tick(1.0 / 60.0)
		for c in all:
			c.advance(1.0 / 60.0)
	print("bones ", all.map(func(c: BeastPlan) -> int: return c.forge.rest.size()), " triangles ", all.map(func(c: BeastPlan) -> int: return c.forge.mesh.surface_get_array_index_len(0) / 3), " us ", all.map(func(c: BeastPlan) -> int: return c.sim_usec + c.show_usec))
	for _k in 5:
		await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_jpg(args.out + ".jpg", 0.95)
	get_tree().quit()
