class_name Descent
extends Stage
## The game. Somebody comes down a rope into a cave where a survey team was,
## hears singing, and walks towards it.

const NOTES := {
	"camp": "Day 9\n\nInes came back up from the lower passage at six. Ines was already here, making tea.\n\nNeither of them would say anything about it.",
	"camp2": "You can hear it at night. Tom says it is wind in the tubes.\n\nWind does not breathe between the lines.",
	"station": "HEADCOUNT\n\nMorning  5\nEvening  8\nMorning  11\n\nWe have stopped doing this. They are all very polite.",
	"nest": "It has got my hands right. It has got my mother's hands right, and I never told it about her.\n\nIt isn't hunting us. It is practising.",
	"maw": "Please do not think it is God.\n\nPlease do not think that knowing better will help you when you see it.",
}
const AGAIN := [
	"You wake up. You are almost the same.",
	"You wake up. It is getting better at you.",
	"You wake up. Your boots are further on, still walking.",
	"You wake up. This time it remembered the scar.",
]

var hud := Hud.new()
var chant := Chant.new()
var sanctum := Sanctum.new()
var director := Director.new()
var census := Census.new()
var props := Props.new()
var playing := false
var finale := false           ## past the point where anything hunts

var _papers: Array = []       ## [position, text]
var _grip := 0.0
var _deaths := 0
var _room := "camp"
var _safe := "camp"
var _silence := 0.0
var _ending := false
var _warmth := 0.0


func _ready() -> void:
	add_child(hud)
	hud.begun.connect(_begin)
	hud.quality_picked.connect(func(i: int) -> void:
		Quality.choose(i)
		if cave:
			air.apply_quality())
	hud.lab_wanted.connect(func() -> void: get_tree().change_scene_to_file("res://scenes/laboratory.tscn"))
	await get_tree().process_frame
	await get_tree().process_frame
	build(CaveLayout.hollow())
	add_child(chant)
	add_child(sanctum)
	chant.setup(acoustics, cave.layout.at("hall"))
	sanctum.setup(cave, acoustics, chant)
	observer.barrier = sanctum.blocks
	add_child(props)
	props.setup(cave, acoustics)
	_furnish()
	add_child(director)
	director.setup(self)
	add_child(census)
	census.setup(self)
	for c: Creature in director.cast.values():
		census.watch(c)
	var at := cave.layout.at("camp")
	observer.camera.position = at + Vector3(1.5, 0, 1.5)
	observer.camera.look_at(at + Vector3(-1, -0.6, -4))
	observer.held = true
	hud.ready_to_begin()
	hud.darken(0.45, 3.0)
	_built()


func _built() -> void:
	pass


func _begin() -> void:
	hud.hide_title()
	hud.darken(0.0, 4.0)
	observer.held = false
	observer.stand_at(cave.layout.at("camp") + Vector3(1.0, 0.0, 1.5), 0.15)
	playing = true
	if touch:
		var t := TouchControls.new()
		t.observer = observer
		t.in_game = true
		add_child(t)
		t.pressed.connect(_on_touch)
		hud.hint("Left thumb walks, right thumb looks")
	else:
		hud.hint("WASD walk    Shift run    Z crouch    F torch    G flare    E read")
	get_tree().create_timer(9.0).timeout.connect(func() -> void: hud.hint(""))


# --- What was left behind ------------------------------------------------------------------

func _furnish() -> void:
	var l := cave.layout
	var camp := l.at("camp")
	props.tent(camp + Vector3(-2.4, 0, 1.2), 0.5, 0.75)
	props.bedroll(camp + Vector3(-0.6, 0, 2.6), 1.2)
	props.bedroll(camp + Vector3(0.6, 0, 3.0), 1.5)
	props.crate(camp + Vector3(2.6, 0, 1.6), 0.4)
	props.crate(camp + Vector3(2.9, 0, 0.5), 1.1, 0.45)
	props.lantern(camp + Vector3(0.7, 0, 0.6), Lamp.make(Lamp.Kind.FAILING, Color(1.0, 0.78, 0.36), 1.5, 9.0))
	props.tally(camp, Vector3(1, 0.05, -0.2).normalized(), 87)
	_paper(camp + Vector3(0.2, 0, -0.3), 0.4, "camp")
	_paper(camp + Vector3(2.1, 0, 2.3), 2.0, "camp2")
	# Somebody ran a line, to find the way back.
	var way := PackedVector3Array()
	for r in ["camp", "kink", "cathedral", "station"]:
		way.append(l.at(r))
	props.cable(way)
	var c := l.at("cathedral")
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
	for q: Array in [["nest", Vector3(-3, 1.5, -4), 1.7], ["maw", Vector3(3, 2, 2), 1.4], ["gut", Vector3(0, 1.5, 0), 1.4], ["shaft", Vector3(0, 2, 0), 1.2]]:
		var glow := Lamp.make(Lamp.Kind.LIVING, Color(0.80, 0.34, 0.16), q[2], 13.0)
		glow.position = l.at(q[0]) + q[1]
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
		if _room in ["camp", "cathedral", "station", "nest", "maw"]:
			_safe = _room
	observer.fear = director.dread
	ambience.dread = maxf(director.dread, chant.nearness * 0.6)
	_mix(dt)
	hud.feel(maxf(director.dread * 0.6, _grip))
	_check_caught(dt)
	_check_paper(eye)
	_finish(dt, eye)


## The nearer the singing, the more the cave holds its breath for it. When it
## stops there is almost nothing: water, somewhere, and you.
func _mix(dt: float) -> void:
	var back := 5.0 * smoothstep(0.55, 0.9, chant.nearness)
	if chant.climbing >= 0.0:
		back = 14.0 if not chant.over else 20.0
	acoustics.trim = move_toward(acoustics.trim, -9.0 - back, dt * (3.0 if not chant.over else 40.0))
	ambience.hold = move_toward(ambience.hold, -back * 0.8, dt * (3.0 if not chant.over else 40.0))


func _process(dt: float) -> void:
	super(dt)
	if cave:
		sanctum.tick(dt)


func _check_caught(dt: float) -> void:
	var near := INF
	for c in creatures:
		if c.visible and c != director.cast[Director.Part.ATTEMPT]:
			near = minf(near, c.distance_to(observer.camera.position))
	_grip = clampf(_grip + (dt * 1.1 if near < 0.55 and not finale else -dt * 0.5), 0.0, 1.0)
	if _grip < 1.0 or _ending:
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
	observer.stand_at(cave.layout.at(_safe if _safe != "maw" else "nest"), observer.yaw)
	observer.held = false
	playing = true
	hud.darken(0.0, 4.0)


func _check_paper(eye: Vector3) -> void:
	if hud.reading():
		return
	var close: bool = _papers.any(func(p: Array) -> bool: return p[0].distance_to(eye) < 2.3)
	if close and (hud._hint.text.is_empty() or hud._hint.text.ends_with("read")):
		hud.hint("Tap Use to read" if touch else "E  read")
	elif hud._hint.text.ends_with("read") and not hud._hint.text.begins_with("WASD"):
		hud.hint("")


func use() -> void:
	if hud.reading():
		hud.put_down()
		return
	for p: Array in _papers:
		if p[0].distance_to(observer.camera.global_position) < 2.3:
			hud.hint("")
			hud.read(p[1])
			acoustics.play("scrape", p[0], -20.0, 1.8)
			return


# --- The end -------------------------------------------------------------------------------

func _finish(dt: float, eye: Vector3) -> void:
	if not finale:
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
		_end("It gets you right the first time.", Color(1.0, 0.86, 0.6), 7.0)
	elif eye.z > sanctum.threshold().z - 5.0:
		_end("At the top of the rope, somebody with your face is already climbing out.", Color.BLACK, 5.0)


func _end(words: String, colour: Color, time: float) -> void:
	_ending = true
	observer.held = true
	hud.darken(1.0, time, colour)
	await get_tree().create_timer(time + 0.5).timeout
	if colour != Color.BLACK:
		hud.veil.color = colour
		create_tween().tween_property(hud.veil, "color", Color.BLACK, 3.0)
	hud.say(words, 9.0)
	await get_tree().create_timer(10.0).timeout
	get_tree().reload_current_scene()


# --- Hands ---------------------------------------------------------------------------------

func _on_touch(action: String) -> void:
	match action:
		"Torch": observer.switch_torch()
		"Flare": throw_flare()
		"Crouch": observer.crouching = not observer.crouching
		"Use": use()


func _unhandled_key_input(e: InputEvent) -> void:
	if not e.pressed or e.is_echo() or not playing:
		return
	match e.physical_keycode:
		KEY_F: observer.switch_torch()
		KEY_G: throw_flare()
		KEY_E: use()
		KEY_ESCAPE: Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
