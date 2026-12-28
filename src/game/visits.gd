class_name Visits
extends Node
## For whoever is testing it. Goes straight to any part of the cave, a little
## before the thing that happens there, and can walk through the main ones by
## itself while it writes down how well the machine keeps up.
##
## Nobody meets this by accident: it gives every ending away. It is offered on
## the private page, at index.html?test=1, and to `-- visits=all` on a desktop.
## Endings reached this way are not counted as found.

signal ended(key: String)

const ALONG := 0.9            ## how near is there
const FORGIVEN := 7.0         ## seconds of getting no nearer before it gives up on a point
const CELL := Vector2i(400, 188)

class Stop:
	var key: String
	var name: String
	var room: String
	var from: Vector3
	var way: Array            ## Vector3s, or something to call
	var most := 40.0          ## seconds, when it is walked for you
	var walked := false       ## is part of the test
	var odd := false
	var before := Callable()

static var asked := false     ## show the list as soon as the short way is built

var stage: Descent
var stops: Array[Stop] = []
var here: Stop                ## where you were last put
var testing := false
var _page: Object             ## what the browser's side of it can do
var _step := 0
var _best := INF
var _stuck := 0.0
var _t := 0.0
var _over := -1.0             ## seconds since it ended
var _how := ""
var _going := false
var _last := 0
var _times := PackedFloat32Array()
var _each := []               ## frames in every second
var _in_second := 0
var _second := 0.0
var _run := {}
var _pictures: Array[Image] = []
var _shot := 0


static func allowed() -> bool:
	if OS.has_feature("web"):
		return bool(JavaScriptBridge.eval("!!window.unknownTest && unknownTest.allowed()", true))
	return "visits" in " ".join(OS.get_cmdline_user_args())


func setup(p_stage: Descent) -> void:
	stage = p_stage
	process_priority = 90     # after the fingers
	if OS.has_feature("web"):
		_page = JavaScriptBridge.get_interface("unknownTest")
	_list()


func _list() -> void:
	var l := stage.cave.layout
	var h := stage.hollow
	var f := h.further
	var doors := stage.sanctum.threshold()
	var bed := l.at("camp") + Vector3(-4.6, 0, -0.5)
	var hole := stage.camp.hole()
	# The large ones first, in the order the test walks them.
	_stop("room", "The office", "camp", l.at("camp") + FirstRoom.STAND, [], 9.0, true)
	_stop("queue", "The hopper, and the queue for it", "vigil", h._landing("vigil")[0], [l.at("vigil")] + _line(h.lines[0]), 80.0, true)
	_stop("womb", "What they crawl out of", "shaft", l.at("shaft") + Vector3(-0.4, 0, -0.1), [h.lines[0].womb.global_position + h.lines[0].womb.global_basis.z * 2.6], 14.0, true)
	_stop("river", "The blood main", "ford", l.at("ford") + Vector3(1.5, 0, 1.0), [l.at("ford") + Vector3(-1.2, 0, 2.6)], 14.0, true)
	_stop("doors", "The engine", "maw", Vector3(doors.x, doors.y, doors.z + 13.0), [doors + Vector3(0, 0, 2.5), _until_open, doors, doors + Vector3(0, 0, -20), _kneel], 95.0, true)
	_stop("arena", "The measuring hall", "arena", Vector3(-21, 1, -112), [l.at("arena"), l.at("arena") + Vector3(4, 0, -1)], 62.0, true)
	_stop("mill", "The press", "heap", Vector3(32.5, 2, 106), [Vector3(34, 1, 119)], 45.0, true)
	_stop("bleeding", "The bleeding hall", "kink", Vector3(-53.2, 2, 24.6), [Vector3(-53.4, 1, 16), Vector3(-53.0, 1, 5)], 16.0, true)
	_stop("works", "The bottom end of the engine", "cathedral", Vector3(-31, 1.5, 4), [Vector3(-26.5, 1, 2.0)], 14.0, true)
	_stop("cells", "The holding pens", "cells", Vector3(Cells.MID, 2, 32), [Vector3(Cells.MID, 1, 46)], 18.0, true)
	_stop("heads", "Sorting", "heap", Vector3(33.5, 2, 90.6), [Vector3(31, 1, 93), f.heap.line.at(f.heap.line.gate + 1.0), f.heap.line.at(f.heap.line.gate + 4.0)], 45.0, true)
	_stop("niche", "The bones", "ossuary", Vector3(24, 2, 98), [Vector3(14.7, 1, 98), Vector3(14.7, 1, 95.9)], 26.0, true)
	_stop("ritual", "Assembly", "rites", h._landing("rites")[0], [Vector3(-30.6, 1, 94.4), Vector3(-34.4, 1, 92.9), f.rites._place], 40.0, true)
	_stop("up", "The hoist", "well", h._landing("well")[0], [Vector3(-4, 1, 66), _look_up], 75.0, true)
	_stop("fire", "The boiler", "pyre", h._landing("pyre")[0], _line(h.lines[2]), 120.0, true)
	_stop("haul", "The Long One going by", "cathedral", l.at("cathedral") + Vector3(-1, 1, -8), [], 30.0, true)
	stops[-1].before = func() -> void: stage.director.send(Director.Part.LONG, ["cathedral", "gut", "maw"])
	# And the rest of them.
	_stop("rejects", "Rejects", "nest", h._landing("nest")[0], [l.at("nest")], 14.0, true)
	_stop("dispatch", "Inspection, passed", "twin", h._landing("twin")[0], [Vector3(-7.5, 1, 121.6), Vector3(-14, 1, 122), Vector3(-30, 1, 122), Vector3(-45, 1, 122), Vector3(-59.6, 1, 122)], 60.0, true)
	_stop("shift", "A place in the row", "kink", Vector3(-53.4, 2, 13.5), [Bleeding.PLACE], 65.0)
	_stop("stoppage", "The place at the wheel", "cathedral", Vector3(-28, 1.5, 2.0), [_to_the_gap], 60.0)
	_stop("tool", "The table with your number", "rites", h._landing("rites")[0], [Vector3(-31.8, 1, 103.6), Rites.AT + Rites.NEXT], 60.0)
	for q: Array in [["silent", "The shift stops: bleeding", "kink", Vector3(-53.0, 2, 18.0), Vector3(-53.6, 1, 8)], ["silent2", "The shift stops: assembly", "rites", Vector3(-28.4, 2, 98.4), Vector3(-29.8, 1, 98.2)],
			["silent3", "The shift stops: the hopper", "vigil", h._landing("vigil")[0], l.at("vigil") + Vector3(3.0, 0, 1.6)], ["silent4", "The shift stops: sorting", "heap", Vector3(33.5, 2, 90.6), Vector3(33.0, 1, 92.0)]]:
		_stop(q[0], q[1], q[2], q[3], [q[4]], 24.0)
		stops[-1].before = func() -> void:
			f.expected.always = true
			f.expected._among = 2.0
	_stop("ledge", "The counterweight", "well", h._landing("well")[0], _line(h.lines[1]))
	_stop("under", "Taken by the river", "narrows", Vector3(-22.5, 0.5, -90), [River.middle(-94.0), River.middle(-102.0), River.middle(-112.0)], 45.0)
	_stop("heart", "The heart", "heart", h._landing("heart")[0], [], 60.0)
	_stop("mending", "The heart, stopped to be seen to", "heart", h._landing("heart")[0], [], 40.0)
	stops[-1].before = func() -> void: h.round_number = maxi(h.round_number, 2)
	_stop("cage", "The open cage", "cells", Vector3(Cells.MID, 2, 44), [Vector3(Cells.MID, 1, Cells.FIRST + Cells.OPEN * Cells.EACH), Vector3(Cells.MID - 2.3, 1, Cells.FIRST + Cells.OPEN * Cells.EACH)])
	_stop("held", "The hands in the cages", "cells", Vector3(Cells.MID, 2, 35), [Vector3(Cells.MID, 1, 38), Vector3(Cells.MID + 2.5, 1, 40)])
	_stop("pattern", "The pattern", "rites", h._landing("rites")[0], [Vector3(-30.2, 1, 98), Vector3(-34, 1, 98)], 60.0)
	_stop("small", "The passage that shrinks", "rites", Vector3(-31, 2, 93), [Vector3(-36, 1, 92.6), Vector3(-36, 1, 82), Vector3(-36, 1, 70.5)])
	_stop("copy", "The copy", "twin", h._landing("twin")[0], [Vector3(-2.0, 1, 121.6), Twin.YOURS + Vector3(0.55, 0, -0.6)], 60.0)
	_stop("original", "The other copy", "twin", h._landing("twin")[0], [Vector3(-2, 1, 121)], 60.0)
	_stop("tent", "The wrong room, and the bed", "camp", l.at("camp") + Vector3(-2.0, 1, 2.4), [bed], 30.0, false, true)
	stops[-1].before = func() -> void:
		h.wrong = 2
		for k in 20:
			if stage.camp.sleeper == Vector3.INF:
				stage.camp.wrong(2, h.rng)
	_stop("dark", "Without the torch", "cathedral", l.at("cathedral") + Vector3(-2, 1, 3), [], 45.0)
	stops[-1].before = func() -> void: stage.observer.torch.visible = false
	_stop("hole", "The hole in the floor", "camp", hole + Vector3(0, 1, 2.6), [hole], 20.0)


func _stop(key: String, name: String, room: String, from: Vector3, way: Array, most := 45.0, walked := false, odd := false) -> void:
	var s := Stop.new()
	s.key = key
	s.name = name
	s.room = room
	s.from = from
	s.way = way
	s.most = most
	s.walked = walked
	s.odd = odd
	stops.append(s)


func _line(p: Procession) -> Array:
	return [p.at(p.gate + 3.0), p.at(p.gate + 6.0)]


## How long the whole test takes, in minutes, more or less.
func minutes() -> int:
	return 12


# --- Going there ----------------------------------------------------------------------------

func go(s: Stop) -> void:
	if _going:
		return
	_going = true
	Endings.counting = false    # until the page is opened again
	if not stage.playing:
		stage._begin()
		while not stage.playing:
			await get_tree().process_frame
	var hud := stage.hud
	var o := stage.observer
	stage.turn += 1           # whatever was ending has stopped mattering
	stage._ending = true
	o.held = true
	hud.hint("")
	hud.put_down()
	await hud.darken(1.0, 0.35).finished
	hud.say(s.name, 5.0)
	while stage.hollow.moving:
		await get_tree().process_frame
	await get_tree().create_timer(0.6).timeout
	if stage.hollow.further:
		stage.hollow.further.expected.always = false
	stage.start_over(s.odd)
	here = s
	_step = 0
	_best = INF
	_stuck = 0.0
	var at := s.from + Vector3.DOWN * (stage.cave.trace(s.from, Vector3.DOWN, 9.0) - 1.65)
	var to: Vector3 = s.way[0] if not s.way.is_empty() and s.way[0] is Vector3 else stage.cave.layout.at(s.room)
	if s.room == "camp" and s.key != "tent" and s.key != "hole":
		stage.camp.arrive()
	else:
		o.stand_at(at, atan2(at.x - to.x, at.z - to.z))
	o.sunk = 0.0
	stage.arrived(s.room)
	if s.before.is_valid():
		s.before.call()
	o.held = false
	hud.darken(0.0, 1.2)
	_t = 0.0
	_over = -1.0
	_how = ""
	_going = false


## It has ended, one way or another.
func over(key: String) -> void:
	_how = key
	_over = 0.0
	ended.emit(key)


# --- Walking by itself ------------------------------------------------------------------------

func _until_open(_dt: float) -> bool:
	stage.observer.yaw = lerp_angle(stage.observer.yaw, 0.0, 0.05)
	return stage.sanctum.open > 0.6


func _kneel(_dt: float) -> bool:
	stage.observer.crouching = stage.chant.over
	return false


func _look_up(dt: float) -> bool:
	var o := stage.observer
	if not o.held:
		o.pitch = move_toward(o.pitch, 1.2, dt * 0.5)
	return false


## It goes round, and so there is no saying beforehand where it is.
func _to_the_gap(dt: float) -> bool:
	var o := stage.observer
	var to := (stage.hollow.further.engine.gap() - o.feet()) * Vector3(1, 0, 1)
	o.yaw = lerp_angle(o.yaw, atan2(-to.x, -to.z), 1.0 - exp(-3.0 * dt))
	o.stick = Vector2(0, -0.9 if to.length() > 0.5 else 0.0)
	return false


func _physics_process(dt: float) -> void:
	if not testing or here == null or _going or not stage.playing:
		return
	_t += dt
	if _over >= 0.0:
		_over += dt
		return
	var o := stage.observer
	if _step >= here.way.size():
		o.stick = Vector2.ZERO
		# Nothing more to walk to: look round.
		o.yaw += dt * 0.22 * cos(_t * 0.45)
		return
	var what: Variant = here.way[_step]
	if what is Callable:
		o.stick = Vector2.ZERO
		if what.call(dt) and _over < 0.0:
			_next()
		return
	var eye := o.camera.global_position
	var to: Vector3 = (what - eye) * Vector3(1, 0, 1)
	if to.length() < (0.45 if _step == here.way.size() - 1 else ALONG):
		_next()
		return
	var cave := stage.cave
	var dir := to.normalized()
	var chest := eye - Vector3(0, 0.6, 0)
	if _way(chest, dir) < minf(1.2, to.length() - 0.4):
		for k in range(1, 9):
			var a := 0.2 * k * (1 if _way(chest, dir.rotated(Vector3.UP, 0.2 * k)) >= 1.2 else -1)
			if _way(chest, dir.rotated(Vector3.UP, a)) >= 1.2:
				dir = dir.rotated(Vector3.UP, a)
				break
	o.yaw = lerp_angle(o.yaw, atan2(-dir.x, -dir.z), 1.0 - exp(-3.0 * dt))
	o.stick = Vector2(0, -0.9)
	if to.length() < _best - 0.3:
		_best = to.length()
		_stuck = 0.0
	_stuck += dt
	if _stuck > FORGIVEN and not o.held and stage.hollow.in_line() == null:
		_next()


## How far it is that way to rock, or to anything standing about.
func _way(from: Vector3, dir: Vector3) -> float:
	var far := stage.cave.trace(from, dir, 1.4, 0.3)
	var feet := stage.observer.feet()
	for k in range(1, 7):
		var p := feet + dir * 0.2 * k
		if 0.2 * k > far:
			break
		if stage.observer.footing and stage.observer.footing.keep_off(p).distance_to(p) > 0.03:
			return 0.2 * (k - 1)
	return far


func _next() -> void:
	_step += 1
	_best = INF
	_stuck = 0.0


# --- The test ---------------------------------------------------------------------------------

## All of the main ones, one after another, and nobody has to touch anything.
func run(only := PackedStringArray()) -> void:
	if testing:
		return
	testing = true
	if OS.has_feature("web") and only.is_empty():
		# index.html?test=1&only=queue,doors
		var asked := str(JavaScriptBridge.eval("new URLSearchParams(location.search).get('only') || ''", true))
		only = asked.split(",", false)
	for p in stage.hollow.lines:
		p.own_time = DisplayServer.get_name() == "headless"
	_pictures.clear()
	_run = {
		kind = "phone test", version = str(ProjectSettings.get_setting("application/config/version", "")), started = Time.get_datetime_string_from_system(true),
		gpu = RenderingServer.get_video_adapter_name(), quality = Quality.NAMES[Quality.level], size = str(get_viewport().get_visible_rect().size),
		places = {}, done = false, doing = "",
	}
	if _page:
		_page.begin()
	# What is still being made ready would be counted against the first place.
	if OS.has_feature("web"):
		stage.hud.say("Making everything ready first", 60.0)
		for k in 60:
			if stage._rehearsal == null or stage._rehearsal.done and Rehearsal.waiting() == 0:
				break
			await get_tree().create_timer(1.0).timeout
	var began := Time.get_ticks_msec()
	for s in stops:
		if (not s.walked and only.is_empty()) or (not only.is_empty() and not s.key in only and only[0] != "all" and only[0] != "main") or (not only.is_empty() and only[0] == "main" and not s.walked):
			continue
		_run.doing = s.name
		_send(false)
		await go(s)
		await _watch(s)
		if not testing or not is_inside_tree():
			break
	if testing and (only.is_empty() or only[0] == "why"):
		_run.why = {}
		for s in stops:
			if s.key in ["works", "river", "doors"] and testing:
				_run.doing = "What costs the most: " + s.name
				_send(false)
				await go(s)
				_run.why[s.key] = await _ask_why()
	var whole := testing
	testing = false
	stage.observer.stick = Vector2.ZERO
	_run.done = whole
	_run.stopped = not whole
	_run.doing = ""
	_run.minutes = snappedf((Time.get_ticks_msec() - began) / 60000.0, 0.1)
	_send(true)
	if _page == null and DisplayServer.get_name() == "headless":
		get_tree().quit()
		return
	go(stops[0])


func stop() -> void:
	testing = false


## Stands still and goes without one thing at a time. Milliseconds a picture
## takes, and how many of them each thing was costing.
func _ask_why() -> Dictionary:
	here = null       # nobody walks
	var w := stage.get_window()
	var scale := w.scaling_3d_scale
	var smooth := stage.get_viewport().msaa_3d
	var without := {
		"everything standing still": func(off: bool) -> void: stage.set_physics_process(not off),
		"creatures": _unseen.bind(stage.creatures),
		"rock": _unseen.bind(stage.find_children("*", "MeshInstance3D", false, false)),
		"what hangs from it": _unseen.bind([stage.dressing]),
		"people and machines": _unseen.bind([stage.hollow, stage.sanctum, stage.people, stage.vermin, stage.props]),
		"half the pixels": func(off: bool) -> void: w.scaling_3d_scale = scale * (0.707 if off else 1.0),
		"smooth edges": func(off: bool) -> void: stage.get_viewport().msaa_3d = Viewport.MSAA_DISABLED if off else smooth,
	}
	var out := {}
	for f in stage.find_children("*", "WebFit", true, false):
		f.set_process(false)
	await get_tree().create_timer(1.5).timeout
	var plain := await _pace()
	out["as it is"] = snappedf(plain, 0.1)
	for what: String in without:
		without[what].call(true)
		var ms := await _pace()
		without[what].call(false)
		var again := await _pace()
		out[what] = snappedf((plain + again) * 0.5 - ms, 0.1)
		plain = again
	for f in stage.find_children("*", "WebFit", true, false):
		f.set_process(true)
	print("why ", out)
	return out


func _unseen(off: bool, what: Array) -> void:
	for top: Node in what:
		if top:
			for g: Node in [top] + top.find_children("*", "GeometryInstance3D", true, false):
				if g is GeometryInstance3D:
					g.layers = 0 if off else 1


## The middle one of a second's worth.
func _pace() -> float:
	for k in 4:
		await get_tree().process_frame
	var times := PackedFloat32Array()
	var began := Time.get_ticks_usec()
	var was := began
	while times.size() < 8 or Time.get_ticks_usec() - began < 900000:
		await get_tree().process_frame
		var now := Time.get_ticks_usec()
		times.append((now - was) / 1000.0)
		was = now
	times.sort()
	return times[times.size() / 2]


func _watch(s: Stop) -> void:
	_times.clear()
	_each = []
	_in_second = 0
	_second = 0.0
	_last = 0
	_shot = 0
	var shots := [0.45, 0.85]
	var slowest := []
	while testing and _t < s.most and _over < 2.0:
		await get_tree().process_frame
		if not is_inside_tree():
			return
		var now := Time.get_ticks_usec()
		var ms := (now - _last) / 1000.0
		if _last > 0 and _t > 1.2 and ms < 1500.0:
			_times.append(ms)
			_second += ms
			_in_second += 1
			if _second >= 1000.0:
				_each.append(roundi(_in_second * 1000.0 / _second))
				_second = 0.0
				_in_second = 0
			if ms > 120.0 and slowest.size() < 12:
				slowest.append([snappedf(_t, 0.1), roundi(ms)])
		_last = now
		if _shot < 2 and _t > s.most * shots[_shot] * (0.6 if s.most > 40.0 else 1.0) and _over < 0.0:
			_shot += 1
			_picture()
			_last = 0          # taking it is not the game's fault
	if _times.is_empty():
		return
	var sorted := _times.duplicate()
	sorted.sort()
	var total := 0.0
	for x in sorted:
		total += x
	_run.places[s.key] = {
		name = s.name, fps = snappedf(1000.0 * sorted.size() / total, 0.1), low = snappedf(1000.0 / sorted[int((sorted.size() - 1) * 0.99)], 0.1),
		each = _each, stalls = slowest, seconds = snappedf(_t, 0.1), ended = _how, scale = snappedf(get_window().scaling_3d_scale, 0.01),
		draws = int(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)), k_triangles = int(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME) / 1000.0),
		sounds = _sounding(), memory_mb = roundi(Performance.get_monitor(Performance.MEMORY_STATIC) / 1e6),
	}
	print("%-8s %5.1f fps, low %5.1f, %5.1f s, %s" % [s.key, _run.places[s.key].fps, _run.places[s.key].low, _t, _how if _how != "" else "step %d of %d" % [_step, s.way.size()]])


## How many things can be heard at once, and the loudest of them.
func _sounding() -> Array:
	var n := 0
	var most := -80.0
	var who := ""
	for part: Node in [stage.chant, stage.rite, stage.ambience, stage.acoustics]:
		for a: Node in part.get_children():
			if (a is AudioStreamPlayer or a is AudioStreamPlayer3D) and a.playing and a.volume_db > -50.0:
				n += 1
				if a.volume_db > most:
					most = a.volume_db
					who = a.stream.resource_path.get_file().get_basename()
	return [n, who, snappedf(most, 0.1)]


func _picture() -> void:
	if DisplayServer.get_name() == "headless":
		return
	var i := get_viewport().get_texture().get_image()
	if i == null:
		return
	i.convert(Image.FORMAT_RGB8)
	var k := minf(float(CELL.x) / i.get_width(), float(CELL.y) / i.get_height())
	i.resize(maxi(int(i.get_width() * k), 1), maxi(int(i.get_height() * k), 1), Image.INTERPOLATE_BILINEAR)
	_pictures.append(i)


func _send(finished: bool) -> void:
	if not finished:
		if _page:
			_page.save(JSON.stringify(_run))
		return
	var sheet := ""
	if not _pictures.is_empty():
		var across := 4
		var all := Image.create_empty(CELL.x * across, CELL.y * ceili(_pictures.size() / float(across)), false, Image.FORMAT_RGB8)
		for i in _pictures.size():
			all.blit_rect(_pictures[i], Rect2i(Vector2i.ZERO, _pictures[i].get_size()), Vector2i(i % across, i / across) * CELL)
		sheet = Marshalls.raw_to_base64(all.save_jpg_to_buffer(0.8))
	if _page:
		_page.finish(JSON.stringify(_run), sheet)
	else:
		print("TEST ", JSON.stringify(_run))
