class_name Bench
extends Descent
## Measures the real game in the same places every time.
##
##   godot --path . res://scenes/bench.tscn -- out=/tmp/x.json frames=120
##   against=docs/baseline.json   compares, and says what got slower
##   only=nest,hall               some of the places
##   quality=0..3                 instead of what this machine would choose
##   why=1                        in each place, does without one thing at a time and
##                                says how much time that gave back
##   scale=1.0                    the 3D resolution, held still throughout
##   short=1                      only the original cave, with what lived in it
##   cold=1                       does not wait for the rehearsal behind the title
##   nospill=1  nosight=1         without the bounced light; drawing what is hidden
## In a browser the same go in the address, as in index.html?why=1&only=mass
## There bench=1 skips the title screen.
##
## The title screen's "Measure this machine" runs it too, and shows the result.
## Each place is looked round in, slowly, with everything that belongs there
## awake. Frame times are what the player would feel; the rest is why.

## place: [room, offset, yaw, who is brought there (a Part, or a kind)]
const PLACES := {
	"camp": ["camp", Vector3(1, 0, 1.5), 0.2, []],
	"narrow": ["kink", Vector3(0, 0, -3), 0.0, []],
	"cavern": ["cathedral", Vector3(-13, 1, 9), -0.8, ["LONG"]],
	"station": ["station", Vector3(0, 0.3, 1), 2.6, ["CRAWLER"]],
	"nest": ["nest", Vector3(-5, 0.4, 2), -1.4, ["CHOIR", "ATTEMPT"]],
	"mass": ["maw", Vector3(3, 0.4, 3), 0.8, ["MASS"]],
	"hall": ["hall", Vector3(0, 1, 18), 0.0, []],
	"fight": ["cathedral", Vector3(-6, 1, 5), 0.6, []],
	"crowd": ["arena", Vector3(0, 0.8, 5), 0.0, []],
	"cages": ["cells", Vector3(0, 0.6, -18), PI, []],
	"heap": ["heap", Vector3(-1, 0.6, -5), PI, []],
	"crush": ["mill", Vector3(0, 0.6, 1), PI, []],
	"bones": ["ossuary", Vector3(12, 0.6, 0), PI / 2, []],
	"ring": ["rites", Vector3(6, 0.6, 1), 1.4, []],
	"well": ["well", Vector3(3, 1.6, 3), 0.7, []],
	"void": ["chasm", Vector3(-9, 0.5, 8), -0.9, ["LONG"]],
	"skitters": ["fossil", Vector3(2, 0.2, 2), 0.8, ["skitter"]],
	"uprights": ["ribs", Vector3(4, 0.2, -2), 1.2, ["upright", "upright", "upright"]],
	"everything": ["pasture", Vector3(-5, 0.4, 3), -1.0, ["MASS", "upright", "walker", "burrower", "skitter", "drifter"]],
}

var _args := {}
var _rows := {}
var _built_in := 0
var _started := Time.get_ticks_msec()
var _began := 0               ## when this frame's scripts started
var _drew := 0                ## and its drawing
var _msaa := Viewport.MSAA_DISABLED


func _init() -> void:
	for a in OS.get_cmdline_user_args():
		if "=" in a:
			_args[a.get_slice("=", 0)] = a.substr(a.find("=") + 1)
	if OS.has_feature("web"):
		for a in str(JavaScriptBridge.eval("location.search.substring(1)", true)).split("&"):
			if "=" in a:
				_args[a.get_slice("=", 0)] = a.get_slice("=", 1).uri_decode()
	if _args.has("quality"):
		Quality.level = int(_args.quality)
	short_way = _args.has("short")


func _built() -> void:
	_built_in = Time.get_ticks_msec() - _started
	hud._title.visible = false
	hud.darken(0.0, 0.01)
	if _rehearsal and not _rehearsal.done and not _args.has("cold"):
		await _rehearsal.finished
	print("rehearsed after %d ms" % (Time.get_ticks_msec() - _started))
	# In a browser the game gives up resolution when it is slow. Here that would
	# flatter whatever comes after the first slow place.
	for w in find_children("*", "WebFit", true, false):
		w.set_process(false)
	get_window().scaling_3d_scale = float(_args.get("scale", "1.0"))
	if _args.has("nospill"):
		observer.spill.light_energy = 0.0
		observer.spill.light_cull_mask = 0
	if _args.has("nosight"):
		sight.forget()
	get_tree().process_frame.connect(func() -> void: _began = Time.get_ticks_usec())
	RenderingServer.frame_pre_draw.connect(func() -> void: _drew = Time.get_ticks_usec())
	observer.set_physics_process(false)
	DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
	RenderingServer.viewport_set_measure_render_time(get_viewport().get_viewport_rid(), true)
	var only: PackedStringArray = _args.only.split(",") if _args.has("only") else PackedStringArray(PLACES.keys())
	for place in only:
		if cave.layout.find(PLACES[place][0]) >= 0:
			await _measure(place)
			if _args.has("why"):
				await _ask_why(place)
	_report()


func _bring(who: Array, at: Vector3) -> void:
	for w: String in who:
		if w in Director.Part:
			var c: Creature = director.cast[Director.Part[w]]
			c.visible = true
			if c is GraftPlan or c.distance_to(at) < 14.0:
				continue
			if c.has_method("bring"):
				c.call("bring", at)
			elif w == "LONG" or w == "MASS":
				_regrow(Director.Part[w], at)
			else:
				_regrow(Director.Part[w], at)
		elif director.has_method("summon"):
			director.call("summon", w, at)


func _regrow(part: int, at: Vector3) -> void:
	var c: Creature = director.cast[part]
	var cfg := c.cfg
	ungrow(c)
	director.cast[part] = grow(cfg, at)
	director.cast[part].mind.command(at + Vector3(4, 0, -4))


func _measure(place: String) -> void:
	var p: Array = PLACES[place]
	var at: Vector3 = cave.layout.at(p[0]) + p[1]
	observer.camera.position = at
	_bring(p[3], cave.layout.at(p[0]))
	if not deep and place == "fight":
		director.feud.meet(Director.Part.CRAWLER, cave.layout.at("cathedral") + Vector3(-12, 0, -4))
	if not deep and at.z > 40.0:
		observer.stand_at(at, PLACES[place][2])
		observer.camera.position = at
	if not deep and place == "crowd":
		observer.stand_at(at, 0.0)
		observer.camera.position = at
		hollow.arena.t = 9.0
	var frames := int(_args.get("frames", "120"))
	var times := PackedFloat32Array()
	var sums := {cpu_game = 0.0, cpu_draw = 0.0, gpu = 0.0, draws = 0.0, triangles = 0.0, script = 0.0, submit = 0.0}
	var was := 0
	var view := get_viewport().get_viewport_rid()
	for k in frames + 12:
		var t := Time.get_ticks_usec()
		_look_round(place, float(k) / frames)
		var sim := Time.get_ticks_usec() - t
		await RenderingServer.frame_post_draw
		var now := Time.get_ticks_usec()
		if k >= 12:
			times.append((now - was) / 1000.0)
			sums.cpu_game += sim / 1000.0
			sums.script += (_drew - _began) / 1000.0
			sums.submit += (now - _drew) / 1000.0
			sums.cpu_draw += RenderingServer.viewport_get_measured_render_time_cpu(view)
			sums.gpu += RenderingServer.viewport_get_measured_render_time_gpu(view)
			sums.draws += Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)
			sums.triangles += Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME)
		was = now
	times.sort()
	var total := 0.0
	for x in times:
		total += x
	var limbs := 0
	var awake := 0
	for c in creatures:
		if c.visible:
			awake += 1
			limbs += c.limbs.size()
	var shadows := 0
	var lights := 0
	for l: Light3D in get_tree().get_nodes_in_group("lamps") + [observer.torch]:
		if l.visible and l.global_position.distance_to(at) < 60.0:
			lights += 1
			shadows += int(l.shadow_enabled)
	_rows[place] = {
		fps = snappedf(1000.0 * times.size() / total, 0.1),
		low = snappedf(1000.0 / times[int((times.size() - 1) * 0.99)], 0.1),
		ms = snappedf(total / times.size(), 0.01),
		ms_95 = snappedf(times[int((times.size() - 1) * 0.95)], 0.01),
		game_ms = snappedf(sums.cpu_game / frames, 0.01),
		script_ms = snappedf(sums.script / frames, 0.01),
		submit_ms = snappedf(sums.submit / frames, 0.01),
		wait_ms = snappedf((total - sums.script - sums.submit - sums.cpu_game) / frames, 0.01),
		draw_ms = snappedf(sums.cpu_draw / frames, 0.01),
		gpu_ms = snappedf(sums.gpu / frames, 0.01),
		draws = int(sums.draws / frames),
		k_triangles = int(sums.triangles / frames / 1000.0),
		creatures = awake, limbs = limbs, lights = lights, shadows = shadows,
	}
	var r: Dictionary = _rows[place]
	print("            simulating %.1f  scripts %.1f  drawing %.1f  waiting %.1f" % [r.game_ms, r.script_ms, r.submit_ms, r.wait_ms])
	print("%-11s %6.1f fps  low %5.1f  %6.1f ms (95%%: %.1f)  game %5.2f  draw %5.2f  gpu %5.2f  %4d draws %5d k tri  %d creatures %d limbs  %d lights %d shadows" % [
			place, r.fps, r.low, r.ms, r.ms_95, r.game_ms, r.draw_ms, r.gpu_ms, r.draws, r.k_triangles, awake, limbs, lights, shadows])


## What is each part of the picture costing here? The untouched scene is timed
## again between them, because laptops get hot.
func _ask_why(place: String) -> void:
	var without := {
		"spill light": _hide.bind(func() -> Array: return [observer.get("spill")]),
		"torch": _hide.bind(func() -> Array: return [observer.torch]),
		"lamps": _hide.bind(func() -> Array: return get_tree().get_nodes_in_group("lamps")),
		"rock": _unlayer.bind(func() -> Array: return _rock()),
		"rock's shader": _plain_rock,
		"growths": _unlayer.bind(func() -> Array: return [dressing]),
		"props": _unlayer.bind(func() -> Array: return find_children("*", "Props", true, false)),
		"creatures": _unlayer.bind(func() -> Array: return creatures),
		"small life": _unlayer.bind(func() -> Array: return [director.get("skitters"), director.get("drifters"), director.get("burrows")]),
		"wall people, hands": _unlayer.bind(func() -> Array: return [people, vermin]),
		"dust, water": _unlayer.bind(func() -> Array: return [air, drips]),
		"haze": _no_haze,
		"screen effects": func(off: bool) -> void: hud.visible = not off,
		"smooth edges": _no_msaa,
		"half the pixels": func(off: bool) -> void: get_window().scaling_3d_scale = float(_args.get("scale", "1.0")) * (0.707 if off else 1.0),
	}
	var why := {}
	var plain := await _pace(place)
	for what: String in without:
		var set_aside: Callable = without[what]
		set_aside.call(true)
		var ms := await _pace(place)
		set_aside.call(false)
		var again := await _pace(place)
		why[what] = snappedf((plain + again) * 0.5 - ms, 0.01)
		print("    %-20s %+7.2f ms of %.2f" % [what, why[what], (plain + again) * 0.5])
		plain = again
	_rows[place].why = why


## Milliseconds a frame, the middle one of a slow look round.
func _pace(place: String) -> float:
	var frames := int(_args.get("frames", "40"))
	var times := PackedFloat32Array()
	var was := 0
	for k in frames + 6:
		_look_round(place, float(k) / frames)
		await RenderingServer.frame_post_draw
		var now := Time.get_ticks_usec()
		if k >= 6:
			times.append((now - was) / 1000.0)
		was = now
	times.sort()
	return times[times.size() / 2]


func _look_round(place: String, turn: float) -> void:
	var cam := observer.camera
	cam.basis = Basis(Vector3.UP, PLACES[place][2] + 0.5 * sin(turn * TAU)) * Basis(Vector3.RIGHT, -0.08)
	observer.torch.transform = cam.transform.translated_local(Vector3(0.18, -0.16, 0))
	director.tick(1.0 / 60.0)
	advance(1.0 / 60.0)
	if not deep and place == "crowd":
		hollow.arena.on = true
		hollow.arena.tick(1.0 / 60.0)
	elif not deep and cam.position.z > 40.0:
		# With whoever is walking there.
		for p in hollow.lines:
			p.tick(1.0 / 60.0, false)
		hollow.further.tick(1.0 / 60.0)


func _rock() -> Array:
	return find_children("*", "MeshInstance3D", false, false)


func _hide(off: bool, what: Callable) -> void:
	for l: Variant in what.call():
		if l:
			l.set_process(not off and l is Lamp)
			l.visible = not off


func _unlayer(off: bool, what: Callable) -> void:
	for top: Variant in what.call():
		if top:
			for g: Node in [top] + top.find_children("*", "VisualInstance3D", true, false):
				if g is GeometryInstance3D:
					g.layers = 0 if off else 1


func _plain_rock(off: bool) -> void:
	var plain := StandardMaterial3D.new()
	plain.albedo_color = Color(0.14, 0.135, 0.12)
	for m: MeshInstance3D in _rock():
		m.material_override = plain if off else Tissue.material("rock")


func _no_haze(off: bool) -> void:
	if off:
		RenderingServer.global_shader_parameter_set("haze_steps", 0)
	else:
		air.apply_quality()


func _no_msaa(off: bool) -> void:
	if off:
		_msaa = get_viewport().msaa_3d
	get_viewport().msaa_3d = Viewport.MSAA_DISABLED if off else _msaa


func _report() -> void:
	var all := {
		places = _rows, built_ms = _built_in,
		memory_mb = snappedf(Performance.get_monitor(Performance.MEMORY_STATIC) / 1e6, 0.1),
		video_mb = snappedf(Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED) / 1e6, 0.1),
		renderer = RenderingServer.get_current_rendering_method(), gpu = RenderingServer.get_video_adapter_name(),
		quality = Quality.NAMES[Quality.level], size = str(get_viewport().get_visible_rect().size), scale = get_window().scaling_3d_scale,
	}
	if OS.has_feature("web"):
		print("BENCH ", JSON.stringify(all))
	print("built in %d ms, %.0f MB, %.0f MB video, %s, %s, %s" % [all.built_ms, all.memory_mb, all.video_mb, all.renderer, all.gpu, all.quality])
	if _args.has("out"):
		FileAccess.open(_args.out, FileAccess.WRITE).store_string(JSON.stringify(all, "\t"))
	if _args.has("against"):
		_compare(JSON.parse_string(FileAccess.get_file_as_string(_args.against)))
	if OS.has_feature("web") or _args.has("show"):
		_show(all)
	else:
		get_tree().quit()


func _compare(old: Dictionary) -> void:
	print("\nagainst the baseline (%s, %s):" % [old.gpu, old.quality])
	for place: String in _rows:
		if not old.places.has(place):
			continue
		var a: Dictionary = old.places[place]
		var b: Dictionary = _rows[place]
		var line := "%-11s" % place
		for k: String in ["ms", "game_ms", "draws", "k_triangles"]:
			line += "  %s %s > %s (%+.0f%%)" % [k, a[k], b[k], 100.0 * (float(b[k]) / maxf(a[k], 0.001) - 1.0)]
		print(line, "   SLOWER" if b.ms > a.ms * 1.1 else "")
	print("built in %d > %d ms, memory %.0f > %.0f MB" % [old.built_ms, _built_in, old.memory_mb, Performance.get_monitor(Performance.MEMORY_STATIC) / 1e6])


func _show(all: Dictionary) -> void:
	var text := "%s, %s detail\nloaded in %.1f s\n\n" % [all.gpu, all.quality, _built_in / 1000.0]
	for place: String in _rows:
		text += "%s   %d fps, lowest %d\n" % [place, _rows[place].fps, _rows[place].low]
		var why: Dictionary = _rows[place].get("why", {})
		var by := why.keys()
		by.sort_custom(func(a: String, b: String) -> bool: return why[a] > why[b])
		for k: String in by.slice(0, 4):
			text += "      %s %.1f ms\n" % [k, why[k]]
	hud.read(text + "\nA picture of this page is all I need.")
