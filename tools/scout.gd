extends Descent
## Stills from the game, from chosen places. For looking at the set.
##   godot --path . res://tools/scout.tscn -- out=/tmp/x views="camp:0,0,2:3.1:0;hall:0,0,20:0:0.2"
## A view is room:offset:yaw:pitch. glory=<seconds into the climb>, awake=1,
## notorch=1, clear=1 (work lights), wait=<frames between views>,
## seconds=<simulated before each>, lamp=1 (a lamp by the camera).
## quality=<0 to 3>, noshadow=1, shadow=1 (the torch's), scale=<3D resolution>.
## deep=1 for the whole cave; there, a view may end in :kind+kind to bring some of
## upright, walker, burrower, skitter, drifter. @upright and so on looks at one.
## A room of @CHOIR, @MASS and so on is that creature, looked at from the
## offset; @WOOD:<z>,0,0 is on the way out, @WOOD:<seconds>,1,0 on your knees; @HAND is the nearest loose hand to the last place looked from.

var _args := {}


func _init() -> void:
	deep = "deep=1" in OS.get_cmdline_user_args()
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
	if _args.has("odd"):
		var rng := RandomNumberGenerator.new()
		for k in 3:
			if _args.odd in FirstRoom.ODD[k]:
				camp.wrong(k + 1, rng, _args.odd)
				print("%s: lamp at %v, camp %v, %v" % [camp.now, camp.lamp.global_position, camp.centre, camp.transform.origin])
	if _args.has("round"):
		# As it is after so many times; silent=<place> is the moment they stop.
		var e := hollow.further.expected
		hollow.round_number = int(_args.round)
		e._before = {door = 0, behind = 6, stood = 41.0, minded = -1}
		e._lay_out()
		camp.right()
		if _args.has("silent"):
			e.last_place = _args.silent
			e.silent = 4.0
	var i := 0
	for v: String in _args.views.split(";"):
		var f := v.split(":")
		var o := f[1].split_floats(",")
		var cam := observer.camera
		cam.position = (cave.layout.at(f[0]) if not f[0].begins_with("@") else cam.position) + Vector3(o[0], o[1], o[2])
		cam.basis = Basis(Vector3.UP, float(f[2])) * Basis(Vector3.RIGHT, float(f[3]))
		if f[0].begins_with("@") and f[0] != "@WOOD":
			_look_at(f[0].substr(1), Vector3(o[0], o[1], o[2]))
		if f[0] == "@WOOD":
			_go_out(o)
			observer.yaw = float(f[2])
			observer.pitch = float(f[3])
			hollow.grove._stand(1.62 if o[1] == 0.0 else 0.84)
		else:
			observer.stand_at(cam.position, float(f[2]))
		observer.torch.transform = cam.transform.translated_local(Vector3(0.18, -0.16, 0))
		observer.spill.position = cam.position - cam.basis.z
		observer.spill.visible = observer.torch.visible
		if f.size() > 4:
			(director as Ecology).explored = 20
			for kind in f[4].split("+"):
				print("%s at %v" % [kind, (director as Ecology).summon(kind, cam.position - cam.basis.z * 3.0)])
		if _args.has("explored"):
			(director as Ecology).explored = int(_args.explored)
		if not f[0].begins_with("@"):
			director.enter_room(f[0])
		for k in (0 if f[0].begins_with("@") else int(float(_args.get("seconds", "0")) * 60.0)):
			sight.look(cam.global_position)
			sight.frame(cam)
			director.tick(1.0 / 60.0)
			advance(1.0 / 60.0)
			if _args.has("arena"):
				hollow.arena.t = float(_args.arena)
				hollow.arena.on = true
				hollow.arena._front = observer.feet().z + 1.6
			hollow.tick(1.0 / 60.0)
			if not deep:
				(camp as FirstRoom).shade(1.0 / 60.0)
			hollow.heart.along = float(_args.get("heart", "0"))
			if k % 3 == 0:
				vermin.tick(0.05, cam.position, -cam.basis.z, observer.torch)
		if _args.has("paper"):
			hud.read(camp.rule[1] if _args.paper == "form" else camp.other[1])
		for c in creatures:
			c.visible = true
		if _args.has("silent"):
			hollow.further.expected._quiet(1.0)
		if _args.has("face"):
			hollow.arena._held = 0.0
			for k in 60:
				hollow.arena._next = 0.0
				hollow.arena.last_gap = 1.0
				hollow.arena._show(0.01)
				if hollow.arena._held > 0.0:
					break
		var frames := int(_args.get("wait", "6"))
		var began := 0
		for k in frames:
			await RenderingServer.frame_post_draw
			if k == 2:
				began = Time.get_ticks_usec()
		print("%s  %.0f ms a frame, %d draws, %d k triangles" % [f[0], (Time.get_ticks_usec() - began) / 1000.0 / maxf(frames - 3, 1),
				Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME) / 1000.0])
		if _args.has("top"):
			_weigh()
		get_viewport().get_texture().get_image().save_jpg("%s_%d.jpg" % [_args.out, i], 0.92)
		i += 1
	get_tree().quit()


func _go_out(o: PackedFloat64Array) -> void:
	var g := hollow.grove
	if not g.on:
		g.take(hollow.lines[2])
		g._process(Grove.WHITE + 0.01)
		g.set_process(false)
	if o[1] == 0.0:
		g._z = o[0]
	else:
		g._z = Grove.TO
		g.knelt = o[0]
		g._kneel(0.0001)
	hud._fade.kill()
	hud.veil.color.a = 0.0
	if g.seen:
		observer.camera.position = hollow.pyre.at + Vector3.UP * 0.87
		observer.camera.basis = Basis(Vector3.UP, 0.4)
		for k in 90:
			advance(1.0 / 60.0)
			hollow.tick(1.0 / 60.0)


## What the triangles are spent on, heaviest first.
func _weigh() -> void:
	var all := []
	var planes := observer.camera.get_frustum()
	for g: GeometryInstance3D in find_children("*", "GeometryInstance3D", true, false):
		if not g.is_visible_in_tree():
			continue
		var box: AABB = g.custom_aabb if g.custom_aabb.has_volume() else g.get_aabb()
		box = g.global_transform * box
		if planes.any(func(p: Plane) -> bool: return p.distance_to(box.get_center()) > box.size.length() * 0.5):
			continue
		var mesh: Mesh = g.get("mesh") if g is MeshInstance3D else null
		var times := 1
		if g is MultiMeshInstance3D:
			mesh = g.multimesh.mesh
			times = g.multimesh.instance_count if g.multimesh.visible_instance_count < 0 else g.multimesh.visible_instance_count
		if mesh:
			all.append([mesh.get_faces().size() / 3 * times / 1000.0, times, g.get_parent().get_script().get_global_name() if g.get_parent().get_script() else g.get_parent().name, box.get_center()])
	all.sort_custom(func(a: Array, b: Array) -> bool: return a[0] > b[0])
	var by := {}
	for q: Array in all:
		by[q[2]] = by.get(q[2], 0.0) + q[0]
	print("   ", by)
	for i in mini(12, all.size()):
		print("   %7.1f k  x%d  %s  %v" % all[i])


func _look_at(who: String, from: Vector3) -> void:
	var cam := observer.camera
	cam.position -= from
	var at := cam.position
	if who == "SNAKE":
		at = hollow.serpent.head
	elif who == "ROOT":
		at = hollow.sides.somewhere_it_grows() + Vector3.UP * 0.2
	elif who == "HAND":
		var best := INF
		for h in vermin._all:
			if h.out and h.pos.distance_to(cam.position) < best:
				best = h.pos.distance_to(cam.position)
				at = h.pos
	elif who == "skitter" or who == "drifter":
		var eco := director as Ecology
		var best := INF
		for s in eco.skitters.sites:
			for o in s.ones:
				if who == "skitter" and o.state != Skitters.HID and o.pos.distance_to(cam.position) < best:
					best = o.pos.distance_to(cam.position)
					at = o.pos + o.n * 0.05
		for o in eco.drifters.all:
			if who == "drifter" and o.pos.distance_to(cam.position) < best:
				best = o.pos.distance_to(cam.position)
				at = o.pos
	elif who == who.to_lower():
		var best := INF
		for h: Habit in (director as Ecology).habits:
			if h.kind == who and h.on and h.body.centre().distance_to(cam.position) < best:
				best = h.body.centre().distance_to(cam.position)
				at = h.body.centre()
	else:
		at = director.cast[Director.Part[who]].centre()
	var dir := from.normalized()
	cam.position = at + dir * minf(from.length(), maxf(cave.trace(at + dir * 0.4, dir, from.length()), 0.3))
	cam.look_at(at)
