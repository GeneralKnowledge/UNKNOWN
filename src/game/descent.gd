class_name Descent
extends Stage
## The game. Somebody comes down a rope into a cave where a survey team was,
## hears singing, and walks towards it.
##
## There are two ways to do that. The long way is the whole cave: a survey to
## finish, things that live there, and The Hollow at the bottom of it. The short
## way is The Hollow alone, in about three minutes.

const NOTES := {
	"camp": "Day 9\n\nInes came back up from the lower passage at six. Ines was already here, making tea.\n\nNeither of them would say anything about it.",
	"camp2": "You can hear it at night. Tom says it is wind in the tubes.\n\nWind does not breathe between the lines.",
	"station": "HEADCOUNT\n\nMorning  5\nEvening  8\nMorning  11\n\nWe have stopped doing this. They are all very polite.",
	"nest": "It has got my hands right. It has got my mother's hands right, and I never told it about her.\n\nIt isn't hunting us. It is practising.",
	"maw": "Please do not think it is God.\n\nPlease do not think that knowing better will help you when you see it.",
}
## The same, for the short way, where it is somebody's place of work.
const MEMOS := {
	"nest": "TO: ALL DEPARTMENTS\n\nWe still have not heard who signs for the ones in here.\n\nUntil we do, please go on dusting them. Please stop giving them names.",
	"maw": "TO: ENGINE\n\nSomebody has asked again what it is for.\n\nPlease remind staff that it is for keeping going. It was going when we came.",
	"gut": "TO: FLUIDS\n\nYou were 1 short on Thursday. Parts have offered to make it up out of their own people.\n\nPlease thank them, and count again.",
}
const AGAIN := [
	"You wake up. You are almost the same.",
	"You wake up. It is getting better at you.",
	"You wake up. Your boots are further on, still walking.",
	"You wake up. This time it remembered the scar.",
]

static var short_way := false
static var carry_on := false
static var _arrived := false
static var at_once := false    ## a way was chosen; do not show the title again

@export var front_door := false    ## the game as people start it: title, addresses, a way out
var deep := true
var trip: Expedition          ## only on the long way
var book := SurveyBook.new()
var hud := Hud.new()
var chant := Chant.new()
var sanctum := Sanctum.new()
var rite := Litany.new()        ## the other singing
var hollow := Hollow.new()    ## the ways it can go
var census := Census.new()
var director: Director
var props := Props.new()
var camp: Camp
var playing := false
var finale := false           ## past the point where anything hunts

var _papers: Array = []       ## [position, text]
var _grip := 0.0
var _deaths := 0
var _room := "camp"
var _safe := "camp"
var _silence := 0.0
var _ending := false
var fingers: TouchControls     ## if that is how they are holding it
var visits: Visits            ## only for whoever is testing it
var turn := 0                 ## goes up when what was going on has been left behind
var _warmth := 0.0
var _odd_last := false        ## the first beginning is always the real one, and never two wrong ones together
var _start := "camp"
var _offered := ""
var _rehearsal: Rehearsal     ## only where drawing something new is slow


func _ready() -> void:
	add_child(hud)
	if front_door and _arrive():
		return
	deep = deep and not short_way
	hud.begun.connect(_choose)
	hud.quality_picked.connect(func(i: int) -> void:
		Quality.choose(i)
		if cave:
			air.apply_quality())
	hud.lab_wanted.connect(_go_to_lab)
	hud.leave_wanted.connect(func() -> void: get_tree().reload_current_scene())
	if at_once:
		hud.wait_for("Carving rock")
	await get_tree().process_frame
	await get_tree().process_frame
	build(CaveLayout.deep() if deep else CaveLayout.hollow())
	add_child(chant)
	add_child(sanctum)
	chant.setup(acoustics, cave.layout.at("hall"))
	chant.shy = 0.0 if deep else 13.0
	if deep:
		chant.carries = 1.35
		chant.tides = true
	sanctum.setup(cave, acoustics, chant)
	add_child(rite)
	rite.setup(acoustics, chant)
	observer.barrier = _blocks
	observer.fence = func(p: Vector3) -> Vector3: return camp.fence(p)
	observer.footing = Footing.find(cave.layout.name)
	add_child(props)
	props.sight = sight
	props.setup(cave, acoustics)
	_furnish()
	add_child(hollow)
	hollow.setup(self, rite)
	director = Ecology.new() if deep else Director.new()
	add_child(director)
	director.setup(self)
	add_child(census)
	census.setup(self)
	if deep:
		_start = "mouth"
		_go_exploring()
	props.combine()
	for l: Lamp in get_tree().get_nodes_in_group("lamps"):
		if not sanctum.is_ancestor_of(l):
			# A lamp can be out of sight and what it lights not be.
			var at_most := Vector3.ONE * l.omni_range
			sight.watch(l.get_parent() if props.is_ancestor_of(l) else l, AABB(l.global_position - at_most * 0.8, at_most * 1.6))
	_safe = _start
	_room = _start
	var at := cave.layout.at(_start)
	observer.camera.position = at + Vector3(1.5, 0, 1.5)
	observer.camera.look_at(at + Vector3(-1, -0.6, -4))
	if not deep:
		(camp as FirstRoom).pose()
	observer.held = true
	if Quality.lite():
		_rehearsal = Rehearsal.new()
		add_child(_rehearsal)
		_rehearsal.setup(self)
	if at_once:
		at_once = false
		_begin.call_deferred()
	else:
		hud.ready_to_begin(Expedition.saved())
		hud.darken(0.45 if deep else 0.30, 2.5)
	_built()
	_sing()


## The title does not wait for the choir to find its place.
func _sing() -> void:
	await get_tree().process_frame
	await get_tree().process_frame
	await chant.start()
	rite.start()


func _built() -> void:
	if front_door and deep and Visits.allowed():
		hud.offer_test(func() -> void:
			Visits.asked = true
			_choose("short"))
	elif front_door and Visits.allowed():
		visits = Visits.new()
		add_child(visits)
		visits.setup(self)
		hud.show_places(visits)
		if Visits.asked:
			Visits.asked = false
			hud._places.visible = true
		for a in OS.get_cmdline_user_args():
			if a.begins_with("visits="):
				visits.run.call_deferred(a.get_slice("=", 1).split(","))
	if OS.has_feature("web"):
		print("title after %d ms" % int(JavaScriptBridge.eval("performance.now()", true)))
	# index.html?bench=1 goes straight to the measuring.
	if OS.has_feature("web") and "bench=1" in str(JavaScriptBridge.eval("location.search", true)):
		_choose.call_deferred("measure")
	# And gaps=1 to looking for rock that is not drawn.
	elif OS.has_feature("web") and "gaps=1" in str(JavaScriptBridge.eval("location.search", true)):
		get_tree().change_scene_to_file.call_deferred("res://scenes/gaps.tscn")


## Behind the title is The Hollow, which is quick to make, unless there is a
## survey to carry on with. An address can ask for something in particular:
## index.html?go=lab, ?go=cave. True if this scene is being left at once.
func _arrive() -> bool:
	if at_once:
		return false
	short_way = not Expedition.saved() or not OS.has_feature("web") and Visits.allowed()
	if OS.has_feature("web") and not _arrived:
		_arrived = true
		var asked := str(JavaScriptBridge.eval("new URLSearchParams(location.search).get('go') || ''", true))
		if asked == "lab":
			_go_to_lab()
			return true
		if asked == "cave":
			short_way = false
	return false


func _go_to_lab() -> void:
	hud.wait_for("Opening the laboratory")
	await get_tree().process_frame
	await get_tree().process_frame
	get_tree().change_scene_to_file("res://scenes/laboratory.tscn")


## Which way down. The cave is built already for one of them.
func _choose(way: String) -> void:
	carry_on = way == "carry on"
	if way == "measure":
		get_tree().change_scene_to_file("res://scenes/bench.tscn")
	elif (way == "short") == deep:
		short_way = way == "short"
		at_once = true
		if not DisplayServer.is_touchscreen_available():
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED    # too long after the press, a browser refuses
		hud.wait_for("Carving rock")
		await get_tree().process_frame
		await get_tree().process_frame
		get_tree().reload_current_scene()
	else:
		_begin()


func _begin() -> void:
	hud.hide_title()
	hud.say("", 0.0)
	if not DisplayServer.is_touchscreen_available():
		# A browser only gives up the mouse just after a press.
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	observer.stand_at(cave.layout.at(_start) + Vector3(1.0, 0.0, 1.5), 0.15)
	if not deep:
		camp.arrive()
	if deep and carry_on:
		_start = trip.restore()
		_safe = _start
		_room = _start
		observer.stand_at(trip.landing(_start), 0.0)
	elif deep:
		Expedition.forget()
	if _rehearsal and not _rehearsal.seen():
		# Until all of what is in front of you can be drawn. The rest is made
		# ready on the way.
		await hud.darken(1.0, 0.2).finished
		var dots := 0
		while not _rehearsal.seen():
			dots += 1
			if dots % 20 == 1:
				hud.say("Let your eyes adjust" + ".".repeat(1 + dots / 20 % 3), 60.0)
			await get_tree().process_frame
			if not is_inside_tree():
				return
		hud.say("", 0.1)
	hud.darken(0.0, 4.0)
	observer.held = false
	playing = true
	if touch:
		var t := TouchControls.new()
		t.observer = observer
		t.in_game = true
		t.has_book = deep
		t.has_tools = deep
		add_child(t)
		fingers = t
		t.pressed.connect(_on_touch)
		hud.hint("Left thumb walks, right thumb looks")
	else:
		hud.hint("WASD walk    Shift run    Z crouch    F torch" + ("    G flare    E use    B book" if deep else ""))
	get_tree().create_timer(9.0).timeout.connect(func() -> void: hud.hint(""))


## Rock is not the only thing in the way.
func _blocks(p: Vector3) -> bool:
	return sanctum.blocks(p) or hollow.blocks(p) or over_a_drop(p, 0.0)


## Would somebody at p be stepping off an edge?
func over_a_drop(p: Vector3, margin := 0.6) -> bool:
	for d in cave.layout.pitches:
		if p.y > d.top.y - 2.0 and p.y < d.top.y + 4.0 and Vector2(p.x - d.line.x, p.z - d.line.z).length() < d.hole + margin:
			return true
	return false


# --- What was left behind ------------------------------------------------------------------

func _furnish() -> void:
	var l := cave.layout
	camp = Camp.new() if deep else FirstRoom.new()
	add_child(camp)
	camp.setup(self)
	_papers.append(camp.rule)
	_papers.append(camp.other)
	# Somebody ran a line, to find the way back.
	var way := PackedVector3Array()
	var c := l.at("cathedral")
	for q: Array in [["nest", Vector3(-3, 1.5, -4), 1.7], ["maw", Vector3(3, 2, 2), 1.4], ["gut", Vector3(0, 1.5, 0), 1.4], ["shaft", Vector3(0, 2, 0), 1.2]] if deep else [["maw", Vector3(3, 2, 2), 1.4], ["gut", Vector3(0, 1.5, 0), 1.4], ["shaft", Vector3(0, 2, 0), 1.2]]:
		var glow := Lamp.make(Lamp.Kind.LIVING, Color(0.80, 0.34, 0.16), q[2], 13.0)
		glow.position = l.at(q[0]) + q[1]
		add_child(glow)
	if not deep:
		_papers.append([props.paper(l.at("nest") + Vector3(-8.0, 0.4, 3.6), 0.2), MEMOS.nest])
		_papers.append([props.paper(l.at("maw") + Vector3(1.5, 0, 1.0), 2.6), MEMOS.maw])
		_papers.append([props.paper(l.at("gut") + Vector3(-1.5, 0, 1.0), 0.6), MEMOS.gut])
		for q: Array in [[Vector3(6, 3, -13), 3.0, 20.0], [Vector3(-11, 5, -14), 2.4, 18.0]]:
			var far := Lamp.make(Lamp.Kind.LIVING, Color(0.72, 0.56, 0.34), q[1], q[2])
			far.position = c + q[0]
			add_child(far)
		return
	for r in ["camp", "kink", "cathedral", "station"]:
		way.append(l.at(r))
	props.cable(way)
	props.lantern(l.at("kink").lerp(c, 0.45), Lamp.make(Lamp.Kind.FAILING, Color(0.86, 0.80, 0.34), 1.0, 7.0))
	props.work_light(c + Vector3(-11, 0, 5), 2.3, Lamp.make(Lamp.Kind.FAILING, Color(0.62, 0.78, 0.86), 3.0, 18.0))
	var dead := Lamp.make(Lamp.Kind.STEADY, Color.WHITE, 1.0, 5.0)
	dead.power = 0.0
	props.work_light(c + Vector3(5, 0, 8), 0.7, dead)
	props.crate(c + Vector3(-9, 0, 7), 0.9)
	# Out in the fog, to see things against.
	for q: Array in [[Vector3(6, 3, -13), 3.4, 20.0], [Vector3(-11, 5, -14), 2.6, 18.0], [Vector3(14, 6, 2), 2.0, 15.0]]:
		var glow := Lamp.make(Lamp.Kind.LIVING, Color(0.52, 0.72, 0.34), q[1], q[2])
		glow.position = c + q[0]
		add_child(glow)
	var s := l.at("station")
	props.table(s + Vector3(1.5, 0, 2.5), 0.2)
	props.rack(s + Vector3(-2.5, 0, 4.2), 2.9)
	props.rack(s + Vector3(-1.6, 0, 4.5), 3.0, 0.12)
	props.generator(s + Vector3(4.0, 0, 1.0), 1.7)
	props.crate(s + Vector3(3.2, 0, 3.8), 0.3)
	props.strip_light(s + Vector3(0, 1.6, 1.0), 0.6, Lamp.make(Lamp.Kind.FAILING, Color(0.72, 0.86, 0.80), 2.4, 12.0))
	props.beacon(s + Vector3(2, 1.4, -4.5), Lamp.make(Lamp.Kind.BEACON, Color(1.0, 0.10, 0.05), 3.0, 13.0))
	_paper(s + Vector3(0.4, 0, 1.5), 1.0, "station")
	var radio := acoustics.voice("radio", -17.0)
	radio.pos = s + Vector3(1.5, -0.4, 2.5)
	radio.level = 1.0
	_paper(l.at("nest") + Vector3(-2.5, 0, 1.5), 0.2, "nest")
	_paper(l.at("maw") + Vector3(1.5, 0, 1.0), 2.6, "maw")


## Everything above The Hollow.
func _go_exploring() -> void:
	trip = Expedition.new()
	add_child(trip)
	trip.setup(self)
	trip.changed.connect(func() -> void: (director as Ecology).explored = trip.done.size())
	hud.add_child(book)
	var l := cave.layout
	for q: Array in [["mouth", Vector3(1.2, 0, -1.6)], ["names", Vector3(-1.4, 0, 1.6)], ["office", Vector3(1.8, 0, 1.5)], ["ribs", Vector3(-3.2, 0, 2.0)],
			["balcony", Vector3(0.8, 0, 1.2)], ["old camp", Vector3(0.6, 0, -0.9)], ["drain", Vector3(-1.6, 0, 0.8)], ["fossil", Vector3(1.4, 0, 1.8)],
			["pasture", Vector3(3.0, 0, 2.2)], ["lair", Vector3(-1.8, 0, -1.6)]]:
		_papers.append([props.paper(l.at(q[0]) + q[1], q[1].x), Expedition.NOTES[q[0] if q[0] != "old camp" else "old"]])
	# Light of a kind, for the large shapes to pass in front of.
	for q: Array in [["chasm", Vector3(11, 2.5, -8), 13.0, 21.0], ["chasm", Vector3(-5, 3.6, 4), 13.0, 18.0], ["chasm", Vector3(-6, 2.5, -11), 12.0, 20.0], ["pasture", Vector3(3, 1.5, -3), 1.8, 14.0], ["roost", Vector3(-2, 3, 2), 1.2, 11.0]]:
		var glow := Lamp.make(Lamp.Kind.LIVING, Color(0.46, 0.70, 0.40), q[2], q[3])
		glow.position = l.at(q[0]) + q[1]
		if q[0] == "chasm":
			# These do not mind. What they light would be missed otherwise.
			glow.nerve = 0.0
			glow.reach *= 0.45
		add_child(glow)


func _paper(p: Vector3, turn: float, note: String) -> void:
	_papers.append([props.paper(p, turn), NOTES[note]])


# --- Loop ----------------------------------------------------------------------------------

func _physics_process(dt: float) -> void:
	if cave == null or not playing:
		return
	director.tick(dt)
	census.allowed = not finale
	census.tick(dt)
	advance(dt)
	var eye := observer.camera.global_position
	var here := cave.layout.locate(eye)
	if here.room >= 0 and cave.layout.rooms[here.room].name != _room:
		_room = cave.layout.rooms[here.room].name
		director.enter_room(_room)
		if _room in ["camp", "cathedral", "station", "nest", "maw"] or trip and Expedition.STATIONS.has(_room):
			_safe = _room
	hollow.tick(dt)
	if not hollow.grasp.holds() and not hollow.moving and not hollow.arena.on and not (hollow.further and hollow.further.within()):
		observer.fear = maxf(director.dread, clampf(hollow.heart.along * 1.2 - 0.2, 0.0, 1.0) if hollow.heart.awake else 0.0)
	ambience.dread = maxf(director.dread, chant.nearness * 0.6)
	_mix(dt)
	hud.feel(maxf(director.dread * 0.6, _grip))
	if (hollow.dark > 0.0 or hud.dimmed > 0.0) and not hollow.grove.on:
		hud.dim(hollow.dark)
	_check_caught(dt)
	_check_paper(eye)
	_finish(dt, eye)


## The nearer the singing, the more the cave holds its breath for it. When it
## stops there is almost nothing: water, somewhere, and you.
func _mix(dt: float) -> void:
	var back := 3.0 * smoothstep(0.05, 0.3, chant.nearness) + 4.0 * smoothstep(0.55, 0.9, chant.nearness)
	if hollow.in_line() or hollow.arena.on:
		back = 6.0 + 6.0 * rite.along
	if rite.over:
		back = 40.0
	elif chant.climbing >= 0.0:
		back = 14.0 if not chant.over else 20.0
	acoustics.trim = move_toward(acoustics.trim, -9.0 - back, dt * (3.0 if not chant.over else 40.0))
	ambience.hold = move_toward(ambience.hold, -back * 0.8, dt * (3.0 if not chant.over else 40.0))


func _process(dt: float) -> void:
	super(dt)
	hud.offer_places(visits != null and playing and (touch or Input.mouse_mode != Input.MOUSE_MODE_CAPTURED), visits != null and visits.testing)
	hud.offer_leaving(front_door and playing and not (visits and visits.testing) and not _ending and (touch or Input.mouse_mode != Input.MOUSE_MODE_CAPTURED))
	if cave:
		# There is a hill between him and them.
		sanctum.visible = not hollow.arena.on
		sanctum.tick(dt)


func _check_caught(dt: float) -> void:
	var near := INF
	# This close to the doors they have not come for you.
	var spared := hollow.busy() or not deep and observer.camera.position.distance_to(sanctum.threshold()) < 24.0
	for c in creatures if not spared else ([] as Array[Creature]):
		if c.visible and director.takes(c):
			near = minf(near, c.distance_to(observer.camera.position))
	_grip = clampf(_grip + (dt * 1.1 if near < 0.55 and not finale else -dt * 0.5), 0.0, 1.0)
	if _grip < 1.0 or _ending:
		return
	if not deep:
		# It does not want to hurt you. It wants to show you something.
		_grip = 0.0
		director.calm()
		hollow.grasp.take(observer.feet() + observer.camera.global_basis.z * 1.2)
		return
	# Taken, and made again.
	_grip = 0.0
	playing = false
	observer.held = true
	hud.darken(1.0, 0.25)
	acoustics.play("crack", observer.camera.position, 2.0)
	acoustics.play("squelch", observer.camera.position, 0.0, 0.6)
	director.calm()
	await get_tree().create_timer(2.6).timeout
	hud.say(AGAIN[mini(_deaths, AGAIN.size() - 1)], 6.0)
	_deaths += 1
	_safe = _safe if _safe != "maw" else "nest"
	observer.stand_at(trip.landing(_safe) if trip else cave.layout.at(_safe), observer.yaw)
	observer.held = false
	playing = true
	hud.darken(0.0, 4.0)


## What there is to do here, in as few words as possible.
func _check_paper(eye: Vector3) -> void:
	if not deep:
		_glance(eye)
		return
	if hud.reading() or book.visible or observer.rope:
		return
	var text := ""
	var o := trip.offer(eye) if trip else []
	if not o.is_empty():
		text = ("Use  " if touch else "E  ") + o[0]
	elif _papers.any(func(p: Array) -> bool: return p[0].distance_to(eye) < 2.3):
		text = ("Use  " if touch else "E  ") + "read"
	elif trip:
		text = trip.warning(eye)
	if text != _offered and (text != "" or hud._hint.text == _offered):
		hud.hint(text)
		_offered = text


## In The Hollow nothing is operated. A page is read by standing over it
## and looking down.
func _glance(eye: Vector3) -> void:
	var best := []
	var least := 1.95
	for p: Array in _papers:
		var d := eye.distance_to(p[0])
		var seen := (p[0] as Vector3 - eye).normalized().dot(-observer.camera.global_basis.z) > 0.62
		if d < least and seen and (camp.papers() or p != camp.rule and p != camp.other):
			least = d
			best = p
	if best.is_empty() or hollow.busy() or _ending:
		if hud.reading():
			hud.put_down()
	elif not hud.reading() or hud._paper_text.text != best[1]:
		hud.read(best[1])
		acoustics.play("scrape", best[0], -20.0, 1.8)


func use() -> void:
	if not deep:
		return
	if book.visible:
		book.visible = false
		return
	if hud.reading():
		hud.put_down()
		return
	if observer.rope:
		return
	hud.hint("")
	_offered = ""
	# A note stays where it is, so anything else there is to do comes first.
	var o := trip.offer(observer.camera.global_position) if trip else []
	if not o.is_empty():
		o[1].call()
		return
	for p: Array in _papers:
		if p[0].distance_to(observer.camera.global_position) < 2.3:
			hud.read(p[1])
			acoustics.play("scrape", p[0], -20.0, 1.8)
			return


func open_book() -> void:
	if trip == null:
		return
	if book.visible:
		book.visible = false
	else:
		hud.put_down()
		book.open(trip)
		acoustics.play("scrape", observer.camera.position, -22.0, 1.9)


# --- The end -------------------------------------------------------------------------------

func _finish(dt: float, eye: Vector3) -> void:
	if not finale:
		if not deep:
			(camp as FirstRoom).shade(dt)
		if eye.distance_to(sanctum.threshold()) < 7.0:
			finale = true
			chant.climb()
			hud.hint("")
		return
	# A torch means nothing in there.
	_warmth = maxf(_warmth, sanctum.glory)
	observer.torch.light_energy = lerpf(5.5, 0.6, _warmth) * (1.6 * Quality.UNSHADOWED if lite else 1.0)
	if not chant.over or _ending:
		return
	_silence += dt
	if _silence > 5.0:
		sanctum.watched = true
	if _silence > 11.0 and _silence < 11.0 + dt * 1.5:
		hud.say("Kneel, or leave.", 9.0)
	if _silence < 11.0:
		return
	if observer.is_crouched() and eye.z < sanctum.threshold().z - 12.0:
		_end("kneel", Color(1.0, 0.86, 0.6), 7.0)
	elif eye.z > sanctum.threshold().z - 5.0:
		_end("leave", Color.BLACK, 5.0)


func _end(key: String, colour: Color, time: float) -> void:
	finish(key, colour, time)


## One of the ways it can end. Then it is remembered, and begins again.
## passed: whoever was behind you can be heard to go on.
func finish(key: String, colour: Color, time: float, passed := false) -> void:
	if _ending:
		return
	_ending = true
	hollow.last = key
	var mine := turn
	if visits:
		visits.over(key)
	observer.held = true
	hud.hint("")
	hud.darken(1.0, time, colour)
	await get_tree().create_timer(time + 0.5).timeout
	if not is_inside_tree() or turn != mine:
		return
	if colour != Color.BLACK:
		hud.veil.color = colour
		create_tween().tween_property(hud.veil, "color", Color.BLACK, 3.0)
		await get_tree().create_timer(2.0).timeout
	elif passed:
		await get_tree().create_timer(4.0).timeout
		for k in 5:
			if not is_inside_tree() or turn != mine:
				return
			acoustics.play("boot", observer.camera.position + Vector3(0, -1.6, 4.5 - k), -14.0, 0.75)
			await get_tree().create_timer(Litany.BEAT).timeout
	else:
		await get_tree().create_timer(1.5).timeout
	if not is_inside_tree() or turn != mine:
		return
	var fresh := Endings.reach(key)
	hud.say(Endings.ALL[key], 8.0)
	await get_tree().create_timer(2.5).timeout
	if not is_inside_tree() or turn != mine:
		return
	hud.hint(Endings.tally() + ("" if fresh else ", and you have been here before"))
	await get_tree().create_timer(6.5).timeout
	if not is_inside_tree() or turn != mine:
		return
	hud.hint("")
	if deep:
		Expedition.forget()
		get_tree().reload_current_scene()
	else:
		_wake()


## At the camp. As far as you can tell.
func _wake() -> void:
	var odd := not _odd_last and hollow.rng.randf() < (0.7 if hollow.round_number == 0 else 0.35)
	_odd_last = odd
	var mine := turn
	start_over(odd)
	_ending = true
	camp.arrive()
	observer.sunk = 1.25
	create_tween().tween_property(observer, "sunk", 0.0, 3.0).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT).set_delay(2.0)
	hud.darken(0.0, 5.0)
	hud.say(AGAIN[(hollow.round_number - 1) % AGAIN.size()], 6.0)
	await get_tree().create_timer(4.0).timeout
	if is_inside_tree() and turn == mine:
		observer.held = false
		_ending = false


## Everything back as it was, and nothing shown of it.
func start_over(odd: bool) -> void:
	hollow.begin_again(odd)
	director.start_over()
	_silence = 0.0
	_warmth = 0.0
	_grip = 0.0
	finale = false
	_ending = false
	_room = _start
	_safe = _start


## You have been put down in another part of it.
func arrived(place: String) -> void:
	_grip = 0.0
	director.calm()
	_room = place


## The room you are in, or were last in.
func where() -> String:
	return _room


# --- Hands ---------------------------------------------------------------------------------

func _on_touch(action: String) -> void:
	match action:
		"Torch": observer.switch_torch()
		"Flare": throw_flare()
		"Crouch": observer.crouching = not observer.crouching
		"Use": use()
		"Book": open_book()


func _unhandled_key_input(e: InputEvent) -> void:
	if not e.pressed or e.is_echo() or not playing:
		return
	match e.physical_keycode:
		KEY_F: observer.switch_torch()
		KEY_G when deep: throw_flare()
		KEY_E: use()
		KEY_B, KEY_TAB: open_book()
		KEY_ESCAPE: Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
