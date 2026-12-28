class_name FirstRoom
extends Camp
## Where you wake, whichever way it went the last time: an office. A desk, a form
## to fill in, two doors, and between the doors the stairs down.
##
## It is clean and plain and always laid out the same, so that anybody who has
## seen it twice knows it. Then one thing is different. Take a door out of an
## office that is not yours and you come round to another that is less so. The
## way out of it is down.
##
## The form asks a few things and answers them for you. Then it suggests a door.
## You may have either, and it is noted which.

const SIDE := 4.82            ## metres from the middle to the walls
const BACK := 5.32
const FRONT := -5.30
const STAND := Vector3(0.0, 0, 4.55)       ## where you stand, from the middle of the room
const LOOK := -0.09
const DOOR := 3.1                          ## each side of the middle
const COT := Vector3(-4.2, 0, -0.5)
const COT2 := Vector3(4.2, 0, -0.5)
const DESK := Vector3(0, 0, 1.25)
const SEAT := Vector3(0, 0, 0.35)
const FILES := Vector3(4.46, 0, -3.1)
const COOLER := Vector3(-4.45, 0, -3.2)
const GREEN := Vector3(-4.35, 0, 1.9)
const PAIR := Vector3(-3.35, 0, -0.4)       ## of shoes
const PEGS := Vector3(-4.70, 1.62, 4.05)     ## three of them, and only one has a coat on it
const PENDANT := Vector3(0, 0, 0.6)
const SHAFT := Vector3(0, 0, -3.3)
const NOTICE := "IF ANYTHING HERE HAS CHANGED\nTHIS IS NOT YOUR OFFICE\nPLEASE GO DOWN"
const TURNED := "IF THIS IS YOUR OFFICE\nPLEASE GO DOWN\nIF ANYTHING HAS CHANGED\nCHOOSE A DOOR"
const CLEAN := -1.0
const INK := Color(0.05, 0.06, 0.07)
const BLOOD := Color(0.36, 0.02, 0.012)
## What is asked, what can be said to it, and which of them has been said.
const ASKED := [
	["Do you tire easily?", "yes", "no", 1], ["Would anyone notice?", "yes", "no", 1], ["Which hand do you prefer?", "left", "right", 0],
	["Which hand could you spare?", "left", "right", 1], ["Have you worked here before?", "yes", "no", 0], ["Can you stand for long periods?", "yes", "no", 0],
	["Are you alone?", "yes", "no", 1], ["Do you know your blood group?", "yes", "we do", 1], ["Are you warm enough?", "yes", "not yet", 1],
	["Do you sing?", "yes", "you will", 1], ["Is all of this you?", "yes", "most", 1], ["Do you mind?", "yes", "no", 1],
	["Can you hear it from here?", "yes", "no", 0], ["Did you sleep?", "yes", "is that what it was", 1],
]
## What they were, each time, as far as the file is concerned.
const HELD := {
	"kneel": "WITNESS", "leave": "RETURNED", "queue": "NEXT", "ledge": "COUNTERWEIGHT", "fire": "FUEL", "heart": "PUMP", "measured": "STANDARD",
	"tent": "SPARE", "mill": "RAW MATERIAL", "cage": "STOCK", "held": "HANDLING", "heads": "SURPLUS",
	"niche": "MASONRY", "ritual": "SEAL", "pattern": "PATTERN", "small": "GASKET", "up": "BALLAST", "copy": "DUPLICATE",
	"original": "ORIGINAL", "dark": "STORAGE", "last": "MANAGEMENT",
	"shift": "STAFF", "tool": "TOOL", "stoppage": "PART", "dispatch": "RETURNED TO SENDER",
}
## By how much: hardly, plainly, altogether.
const ODD := [
	["third bed", "one bed", "tally short", "tally across", "chair turned", "boots turned", "no boots", "lamp moved", "lamp green", "wrong time", "cooler red", "plant grown", "doors changed", "robes changed", "one robe", "rule turned"],
	["every boot", "third door", "come back", "somebody ahead", "tally all round", "both beds", "every robe"],
	["overhead", "sitting with it", "nothing", "stay in bed"],
]
const TALL := 3.4

var _seen := {}
var _glow: Array[Lamp] = []    ## over the left door, and the right
var _tick := 0.0
var suggested := 0             ## 0: the left door. 1: the right one
var minded := 0                ## 1: you took the one they said. -1: the other one
var _asked: Array = []
var _answered := 0
var _pen := 0.0
var _hands: Array[MeshInstance3D] = []


func setup(p_stage: Descent) -> void:
	super(p_stage)
	stage.hollow.rng.randomize()
	_ask()


func hole() -> Vector3:
	return centre + SHAFT


## A light made for a cave is too much for a room.
func shade(dt: float) -> void:
	var q := stage.observer.camera.global_position - centre
	var here := q.y > -2.0 and absf(q.x) < SIDE + 0.5 and q.z < BACK + 0.5
	var full := stage.hollow._torch
	var t := stage.observer.torch
	var want := full
	if here:
		# How far off the boards are, the way you are looking.
		var look := -stage.observer.camera.global_basis.z
		var far := 4.0
		for k in 3:
			var room: Vector3 = [Vector3(SIDE, 0, 0), Vector3(0, TALL, 0), Vector3(0, 0, BACK)][k]
			if absf(look[k]) > 0.05 and not (k == 2 and look.z < 0.0 and q.z < FRONT):
				far = minf(far, ((room[k] if look[k] > 0.0 else (0.0 if k == 1 else -room[k])) - q[k]) / look[k])
		want *= lerpf(0.20 * pow(clampf(far / 3.0, 0.12, 1.0), 1.5), 1.0, smoothstep(FRONT, FRONT - 7.0, q.z))
	t.light_energy = move_toward(t.light_energy, want, dt * full * 1.5)


## The boards stand in front of the rock, so the rock cannot keep you off them.
func fence(p: Vector3) -> Vector3:
	const OFF := 0.36
	var q := p - centre
	if q.y < -2.5 or q.z > BACK + 1.0 or q.z < FRONT - 6.0 or absf(q.x) > SIDE + 1.5:
		return p
	var side := signf(q.x)
	if q.z < FRONT + OFF:
		var over := absf(q.x) - DOOR
		if q.z > FRONT - 0.25 and absf(over) > 0.90 - OFF + 0.12:
			q.z = FRONT + OFF       # that was the wall, not the door
		else:
			q.x = side * (DOOR + clampf(over, OFF - 0.90, 0.90 - OFF))
	q.x = clampf(q.x, OFF - SIDE, SIDE - OFF)
	q.z = minf(q.z, BACK - OFF)
	if _things.desk.visible and now != "overhead":
		var off := q - DESK
		var over := Vector2(0.80 + 0.26 - absf(off.x), 0.42 + 0.26 - absf(off.z))
		if over.x > 0.0 and over.y > 0.0:
			if over.x < over.y:
				q.x += over.x * signf(off.x + 0.001)
			else:
				q.z += over.y * signf(off.z + 0.001)
	return centre + q


func arrive() -> void:
	stage.observer.stand_at(centre + STAND, FACING)
	stage.observer.pitch = LOOK
	_things.rule.visible = now == "" or not now in ["nothing", "rule turned", "stay in bed"]


## Behind the title: a door each side of it, and nothing said yet.
func pose() -> void:
	stage.observer.camera.position = centre + Vector3(0, 0.05, 4.7)
	stage.observer.yaw = 0.0
	stage.observer.pitch = -0.04
	_things.rule.visible = false


func leaving(p: Vector3) -> bool:
	var q := p - centre
	return q.z < -7.6 and q.z > -14.0 and absf(absf(q.x) - DOOR) < 1.4


func papers() -> bool:
	return now != "nothing" and now != "overhead"


## The floor of it, which is level.
func _at(x: float, y: float, z: float) -> Vector3:
	return Vector3(centre.x + x, 1.0 + y, centre.z + z)


func _process(dt: float) -> void:
	if stage == null or not stage.playing or not _things.clock.visible:
		return
	# When it is not your room the clock is in more of a hurry.
	_write_for_you(dt)
	_see_which()
	_tick -= dt
	if _tick <= 0.0:
		_tick = 1.0 if now == "" else 0.82
		var at := _at(0, 3.0, -5.2)
		if stage.observer.camera.global_position.distance_to(at) < 14.0:
			stage.acoustics.play("switch", at, -31.0, 1.7)


# --- What it is made of ------------------------------------------------------------------

func _lay_out() -> void:
	lamp = Lamp.make(Lamp.Kind.STEADY, Color(0.92, 0.98, 1.0), 2.5, 14.0)
	_put("shell", _wall_in)
	_things.erase("shell")
	_put("bed", func(p: Props) -> void: _cot(p, COT))
	_put("bed2", func(p: Props) -> void: _cot(p, COT2))
	_put("desk", _desk)
	_put("table", _files)
	_put("chair", func(p: Props) -> void: _seat(p, SEAT, PI))
	_put("boots", func(p: Props) -> void: _shoes(p, PAIR, 0.2))
	_put("cooler", func(p: Props) -> void: _cooler(p, Color(0.30, 0.52, 0.62)))
	_put("plant", func(p: Props) -> void: _plant(p, 1.0))
	_put("waiting", func(p: Props) -> void:
		for k in 3:
			_seat(p, Vector3(4.35, 0, 1.6 + k * 0.62), -PI / 2, false))
	_put("lamp", func(p: Props) -> void: _hang(p, PENDANT))
	_put("tally", func(p: Props) -> void: _chalk(p, 1, 87))
	_put("clock", func(p: Props) -> void: _clock(p, 3.0, 40.0))
	_put("robe left", func(p: Props) -> void: _robe_on(p, -1.0, Arena.RED))
	_put("robe right", func(p: Props) -> void: _robe_on(p, 1.0, Arena.BLUE))
	_put("rule", func(p: Props) -> void: _notice(p, NOTICE))
	_put("pegs", _coats)
	_put("rope", _hang_rope)
	_put("suggest left", func(p: Props) -> void: _suggest(p, -1.0))
	_put("suggest right", func(p: Props) -> void: _suggest(p, 1.0))
	for side: float in [-1.0, 1.0]:
		var l := Lamp.make(Lamp.Kind.STEADY, Color.WHITE, 3.6, 8.5)
		l.plain = true
		l.position = _at(DOOR * side, 2.15, -7.1)
		add_child(l)
		_glow.append(l)
	_light_doors(1.0)


## Painted board, vinyl on the floor, and tiles overhead. It is wiped down daily.
func _wall_in(p: Props) -> void:
	var low_ := p.paint(Color(0.36, 0.44, 0.42), 0.0, CLEAN)
	var white := p.paint(Color(0.66, 0.68, 0.65), 0.0, CLEAN)
	var above := p.paint(Color(0.60, 0.62, 0.60), 0.0, CLEAN)
	var trim := p.paint(Color(0.20, 0.23, 0.23), 0.0, CLEAN)
	var steel := p.paint(Color(0.42, 0.45, 0.46), 0.6, CLEAN)
	var pale := p.paint(Color(0.55, 0.57, 0.54), 0.0, CLEAN)
	var grey := p.paint(Color(0.43, 0.47, 0.46), 0.0, CLEAN)
	var n := Node3D.new()
	p.add_child(n)
	# One stretch of wall: from a to b on the floor, as thick as a board.
	var wall := func(a: Vector2, b: Vector2, low: float, high: float) -> void:
		var long := a.distance_to(b)
		var turn := -(b - a).angle()
		var bays := maxi(roundi(long / 1.6), 1)
		for k in bays:
			var m := a.lerp(b, (k + 0.5) / bays)
			var w := long / bays
			if low < 1.0:
				p.box(n, Vector3(w + 0.01, 1.08, 0.06), low_, _at(m.x, 0.58, m.y), Vector3(0, turn, 0))
				p.box(n, Vector3(w + 0.02, 0.12, 0.09), trim, _at(m.x, 0.06, m.y), Vector3(0, turn, 0))
				p.box(n, Vector3(w + 0.02, 0.035, 0.08), trim, _at(m.x, 1.13, m.y), Vector3(0, turn, 0))
			var from := maxf(low, 1.14)
			if high > from:
				p.box(n, Vector3(w + 0.01, high - from, 0.05), white, _at(m.x, (high + from) * 0.5, m.y), Vector3(0, turn, 0))
	var x := SIDE
	var back := BACK
	var front := FRONT
	wall.call(Vector2(-x, back), Vector2(-x, front), 0.0, TALL)
	wall.call(Vector2(x, front), Vector2(x, back), 0.0, TALL)
	wall.call(Vector2(x, back), Vector2(-x, back), 0.0, TALL)
	wall.call(Vector2(-x, front), Vector2(-DOOR - 0.95, front), 0.0, TALL)
	wall.call(Vector2(-DOOR + 0.95, front), Vector2(DOOR - 0.95, front), 0.0, TALL)
	wall.call(Vector2(DOOR + 0.95, front), Vector2(x, front), 0.0, TALL)
	for side: float in [-1.0, 1.0]:
		var d := DOOR * side
		wall.call(Vector2(d - 0.95, front), Vector2(d + 0.95, front), 2.5, TALL)
		for hand: float in [-1.0, 1.0]:
			p.box(n, Vector3(0.12, 2.5, 0.20), steel, _at(d + 0.89 * hand, 1.25, front + 0.02))
			# The passage behind it is lined for as long as it is straight.
			wall.call(Vector2(d + 0.90 * hand, front), Vector2(d + 0.90 * hand, front - 6.0), 0.0, 2.45)
		p.box(n, Vector3(1.90, 0.10, 0.20), steel, _at(d, 2.50, front + 0.02))
		p.box(n, Vector3(1.30, 0.26, 0.03), p.paint(Color(0.045, 0.075, 0.20) if side > 0.0 else Color(0.22, 0.030, 0.025), 0.0, CLEAN), _at(d, 2.70, front + 0.05))
		_say(p, "FLUIDS" if side < 0.0 else "PARTS", 0.19, Color(0.75, 0.76, 0.72), _at(d, 2.70, front + 0.072))
		for k in 6:
			p.box(n, Vector3(1.9, 0.06, 0.98), above, _at(d, 2.46, front - 0.5 - k))
			for i in 2:
				p.box(n, Vector3(0.94, 0.03, 0.99), grey if (i + k) % 2 else pale, _at(d - 0.47 + 0.94 * i, 0.012, front - 0.5 - k))
	_allocate(p)
	# Squares, but not where the stairs are.
	var step := 0.88
	for i in 11:
		for j in 12:
			var at := Vector2(-4.4 + i * step, 4.9 - j * step)
			if at.y < front + 0.3 or absf(at.x - SHAFT.x) < 1.7 and absf(at.y - SHAFT.z) < 1.7:
				continue
			p.box(n, Vector3(step - 0.006, 0.03, step - 0.006), grey if (i + j) % 2 else pale, _at(at.x, 0.012, at.y))
	# Round them the squares are cut to fit, and there is a kerb.
	const WELL := 0.92
	for q: Array in [[-1.76, -WELL, -1.9, 1.9], [WELL, 1.76, -1.9, 1.9], [-WELL, WELL, WELL, 1.9], [-WELL, WELL, -1.9, -WELL]]:
		p.box(n, Vector3(q[1] - q[0], 0.035, q[3] - q[2]), pale, _at(SHAFT.x + (q[0] + q[1]) * 0.5, 0.012, SHAFT.z + (q[2] + q[3]) * 0.5))
	for side: float in [-1.0, 1.0]:
		p.box(n, Vector3(0.08, 0.10, WELL * 2.0 + 0.08), steel, _at(SHAFT.x + side * WELL, 0.05, SHAFT.z))
		p.box(n, Vector3(WELL * 2.0 + 0.08, 0.10, 0.08), steel, _at(SHAFT.x, 0.05, SHAFT.z + side * WELL))
		p.box(n, Vector3(0.05, 3.0, WELL * 2.0), low_, _at(SHAFT.x + side * WELL, -1.5, SHAFT.z))
		p.box(n, Vector3(WELL * 2.0, 3.0, 0.05), low_, _at(SHAFT.x, -1.5, SHAFT.z + side * WELL))
		# Rails on the sides nobody is meant to come from.
		for z: float in [-WELL, 0.0, WELL]:
			p.rod(n, _at(SHAFT.x + side * WELL, 0.05, SHAFT.z + z), _at(SHAFT.x + side * WELL, 0.95, SHAFT.z + z), 0.018, steel)
		for y: float in [0.50, 0.95]:
			p.rod(n, _at(SHAFT.x + side * WELL, y, SHAFT.z - WELL), _at(SHAFT.x + side * WELL, y, SHAFT.z + WELL), 0.018, steel)
	# Tiles in a grid. One of them has something above it.
	var stain := p.paint(Color(0.30, 0.20, 0.15), 0.0, -0.3)
	for i in 8:
		for j in 9:
			p.box(n, Vector3(1.19, 0.03, 1.19), stain if i == 5 and j == 5 else above, _at(-4.2 + i * 1.2, TALL + 0.01, 4.8 - j * 1.2))
	for i in 9:
		p.box(n, Vector3(0.03, 0.02, 10.8), white, _at(-4.8 + i * 1.2, TALL - 0.01, 0.0))
	for j in 10:
		p.box(n, Vector3(9.7, 0.02, 0.03), white, _at(0, TALL - 0.01, 5.4 - j * 1.2))


## A couch, and paper to lie on.
func _cot(p: Props, where: Vector3) -> void:
	var n := p.ground(centre + where)
	var steel := p.paint(Color(0.45, 0.47, 0.48), 0.7, CLEAN)
	var vinyl := p.paint(Color(0.12, 0.25, 0.24), 0.0, CLEAN)
	var paper := p.paint(Color(0.70, 0.71, 0.68), 0.0, CLEAN)
	for x: float in [-0.32, 0.32]:
		for z: float in [-0.80, 0.80]:
			p.rod(n, Vector3(x, 0, z), Vector3(x, 0.56, z), 0.02, steel)
		p.rod(n, Vector3(x, 0.20, -0.80), Vector3(x, 0.20, 0.80), 0.014, steel)
	p.box(n, Vector3(0.74, 0.06, 1.90), steel, Vector3(0, 0.55, 0))
	p.box(n, Vector3(0.78, 0.10, 1.34), vinyl, Vector3(0, 0.62, -0.29))
	p.box(n, Vector3(0.78, 0.10, 0.60), vinyl, Vector3(0, 0.70, 0.66), Vector3(-0.32, 0, 0))
	p.box(n, Vector3(0.52, 0.008, 1.36), paper, Vector3(0, 0.675, -0.29))
	p.box(n, Vector3(0.52, 0.008, 0.62), paper, Vector3(0, 0.757, 0.66), Vector3(-0.32, 0, 0))


func _sheet(p: Props, at: Vector3, turn: float) -> Vector3:
	p.box(p, Vector3(0.22, 0.004, 0.31), p.paint(Color(0.78, 0.78, 0.74), 0.0, CLEAN), at, Vector3(0, turn, 0))
	return at


## Nobody is behind it. There is a pen.
func _desk(p: Props) -> void:
	var n := Node3D.new()
	n.position = _at(DESK.x, 0, DESK.z)
	p.add_child(n)
	var top := p.paint(Color(0.50, 0.44, 0.35), 0.0, CLEAN)
	var steel := p.paint(Color(0.30, 0.33, 0.33), 0.4, CLEAN)
	var dark := p.paint(Color(0.05, 0.055, 0.06), 0.0, CLEAN)
	p.box(n, Vector3(1.60, 0.04, 0.80), top, Vector3(0, 0.76, 0))
	p.box(n, Vector3(1.50, 0.58, 0.03), steel, Vector3(0, 0.45, 0.30))
	for side: float in [-1.0, 1.0]:
		p.box(n, Vector3(0.40, 0.70, 0.62), steel, Vector3(0.56 * side, 0.39, -0.04))
	# A tray for in and a tray for out, and only one of them has anything in it.
	for k in 2:
		p.box(n, Vector3(0.26, 0.015, 0.34), dark, Vector3(0.60, 0.80 + k * 0.09, -0.12))
	for k in 9:
		p.box(n, Vector3(0.22, 0.006, 0.30), p.paint(Color(0.72, 0.72, 0.68), 0.0, CLEAN), Vector3(0.60 + 0.006 * sin(k * 3.0), 0.815 + k * 0.006, -0.12), Vector3(0, 0.04 * sin(k * 5.0), 0))
	# A bell.
	var bell := SphereMesh.new()
	bell.radius = 0.045
	bell.height = 0.045
	bell.is_hemisphere = true
	bell.radial_segments = 14
	bell.rings = 5
	p.add(n, bell, p.paint(Color(0.62, 0.62, 0.58), 0.9, CLEAN), Vector3(-0.58, 0.785, 0.20))
	p.box(n, Vector3(0.30, 0.012, 0.40), p.paint(Color(0.20, 0.13, 0.08), 0.0, CLEAN), Vector3(-0.20, 0.786, 0.12), Vector3(0, 0.06, 0))
	p.box(n, Vector3(0.10, 0.018, 0.03), p.paint(Color(0.6, 0.6, 0.6), 0.9, CLEAN), Vector3(-0.21, 0.798, -0.05), Vector3(0, 0.06, 0))
	p.rod(n, Vector3(0.03, 0.79, 0.24), Vector3(0.06, 0.79, 0.10), 0.005, dark)
	var sheet := p.box(n, Vector3(0.24, 0.004, 0.32), p.paint(Color(0.80, 0.80, 0.76), 0.0, CLEAN), Vector3(-0.20, 0.796, 0.13), Vector3(0, 0.06, 0))
	for k in 9:
		p.box(n, Vector3(0.10 + 0.06 * fposmod(k * 0.618, 1.0), 0.002, 0.005), dark, Vector3(-0.24, 0.7985, 0.02 + k * 0.026), Vector3(0, 0.06, 0))
	rule[0] = n.position + sheet.position
	p.box(n, Vector3(0.34, 0.09, 0.02), dark, Vector3(0.24, 0.83, 0.32), Vector3(-0.3, 0, 0))
	_say(p, "INTAKE", 0.075, Color(0.75, 0.76, 0.72), n.position + Vector3(0.24, 0.832, 0.333))
	(p.get_child(-1) as Label3D).rotation.x = -0.3


## Everybody who has been, in order. Yours is the one on top.
func _files(p: Props) -> void:
	var n := Node3D.new()
	n.position = _at(FILES.x, 0, FILES.z)
	p.add_child(n)
	var steel := p.paint(Color(0.34, 0.39, 0.38), 0.2, CLEAN)
	var dark := p.paint(Color(0.12, 0.14, 0.14), 0.4, CLEAN)
	for k in 3:
		var z := (k - 1) * 0.50
		p.box(n, Vector3(0.62, 1.10, 0.48), steel, Vector3(0, 0.55, z))
		for i in 3:
			p.box(n, Vector3(0.02, 0.33, 0.43), dark if k == 2 and i == 0 else steel, Vector3(-0.315, 0.20 + i * 0.355, z))
			p.box(n, Vector3(0.03, 0.02, 0.12), dark, Vector3(-0.335, 0.26 + i * 0.355, z))
	other[0] = _sheet(p, n.position + Vector3(-0.06, 1.106, 0.1), 1.45)


func _seat(p: Props, where: Vector3, turn: float, arms := true) -> void:
	var n := p.ground(centre + where, turn)
	var steel := p.paint(Color(0.40, 0.42, 0.43), 0.7, CLEAN)
	var cloth := p.paint(Color(0.09, 0.13, 0.16), 0.0, CLEAN)
	p.box(n, Vector3(0.46, 0.06, 0.44), cloth, Vector3(0, 0.46, 0))
	p.box(n, Vector3(0.44, 0.40, 0.05), cloth, Vector3(0, 0.80, 0.22), Vector3(0.12, 0, 0))
	for x: float in [-0.21, 0.21]:
		p.rod(n, Vector3(x, 0, -0.18), Vector3(x, 0.45, -0.16), 0.014, steel)
		p.rod(n, Vector3(x, 0, 0.20), Vector3(x, 0.70, 0.20), 0.014, steel)
		if arms:
			p.box(n, Vector3(0.05, 0.03, 0.34), cloth, Vector3(x * 1.25, 0.68, 0.02))


## Taken off, and put side by side.
func _shoes(p: Props, where: Vector3, turn: float) -> void:
	var n := p.ground(centre + where, turn)
	var black := p.paint(Color(0.030, 0.026, 0.024), 0.0, CLEAN)
	for s: float in [-0.07, 0.07]:
		p.box(n, Vector3(0.085, 0.055, 0.27), black, Vector3(s, 0.028, 0))
		p.box(n, Vector3(0.080, 0.05, 0.13), black, Vector3(s, 0.075, 0.06))


func _cooler(p: Props, what: Color) -> void:
	var n := Node3D.new()
	n.position = _at(COOLER.x, 0, COOLER.z)
	p.add_child(n)
	var white := p.paint(Color(0.62, 0.64, 0.62), 0.0, CLEAN)
	p.box(n, Vector3(0.34, 0.98, 0.34), white, Vector3(0, 0.49, 0))
	p.box(n, Vector3(0.02, 0.18, 0.22), p.paint(Color(0.08, 0.09, 0.10), 0.0, CLEAN), Vector3(0.17, 0.76, 0))
	for s: float in [-0.05, 0.05]:
		p.box(n, Vector3(0.05, 0.03, 0.03), p.paint(Color(0.10, 0.22, 0.45) if s < 0.0 else Color(0.45, 0.06, 0.05), 0.0, CLEAN), Vector3(0.19, 0.80, s))
	var bottle := CylinderMesh.new()
	bottle.top_radius = 0.135
	bottle.bottom_radius = 0.135
	bottle.height = 0.36
	bottle.radial_segments = 16
	var neck := CylinderMesh.new()
	neck.top_radius = 0.135
	neck.bottom_radius = 0.05
	neck.height = 0.10
	neck.radial_segments = 16
	var water := p.paint(what, 0.0, CLEAN)
	p.add(n, neck, water, Vector3(0, 1.03, 0))
	p.add(n, bottle, water, Vector3(0, 1.26, 0))


## It does well in here. There is something in the soil.
func _plant(p: Props, size: float) -> void:
	var n := Node3D.new()
	n.position = _at(GREEN.x, 0, GREEN.z)
	p.add_child(n)
	var pot := CylinderMesh.new()
	pot.top_radius = 0.20
	pot.bottom_radius = 0.15
	pot.height = 0.36
	pot.radial_segments = 14
	p.add(n, pot, p.paint(Color(0.62, 0.63, 0.60), 0.0, CLEAN), Vector3(0, 0.18, 0))
	p.box(n, Vector3(0.26, 0.02, 0.26), p.paint(Color(0.03, 0.02, 0.015), 0.0, CLEAN), Vector3(0, 0.35, 0))
	for k in int(13 * size):
		var a := k * 2.4
		var up := (0.45 + 0.35 * fposmod(k * 0.618, 1.0)) * size
		var out_ := Vector3(cos(a), 0, sin(a)) * (0.16 + 0.24 * fposmod(k * 0.38, 1.0)) * size
		var leaf := SphereMesh.new()
		leaf.radius = 0.5
		leaf.height = 1.0
		leaf.radial_segments = 6
		leaf.rings = 4
		var mi := p.add(n, leaf, p.paint(Color(0.035, 0.12 + 0.04 * (k % 3), 0.045), 0.0, CLEAN), Vector3(0, 0.36 + up * 0.5, 0) + out_ * 0.6)
		mi.basis = Basis(Vector3.UP.cross(out_).normalized(), (Vector3.UP * up + out_).normalized(), out_.normalized()) * Basis.from_scale(Vector3(0.10, up, 0.02))
		mi.visibility_range_end = 30.0


## A light with a cover, flush with the tiles.
func _hang(p: Props, where: Vector3) -> void:
	var n := Node3D.new()
	n.position = _at(where.x, TALL - 0.03, where.z)
	p.add_child(n)
	p.box(n, Vector3(0.70, 0.05, 1.90), p.paint(Color(0.55, 0.57, 0.56), 0.3, CLEAN), Vector3.ZERO)
	var glass := p.paint(Color(0.5, 0.5, 0.5), 0.0, CLEAN).duplicate()
	p.box(n, Vector3(0.58, 0.03, 1.78), glass, Vector3(0, -0.02, 0))
	lamp.bulb = glass
	lamp.position = Vector3(0, -1.15, 0)
	lamp.light_specular = 0.12
	n.add_child(lamp)
	lamp.wire(stage.acoustics)


## Black on white, in a frame.
func _notice(p: Props, text: String) -> void:
	var n := Node3D.new()
	n.position = _at(0, 2.02, -5.25)
	p.add_child(n)
	p.box(n, Vector3(2.50, 0.86, 0.02), p.paint(Color(0.12, 0.14, 0.14), 0.0, CLEAN), Vector3.ZERO)
	p.box(n, Vector3(2.44, 0.80, 0.02), p.paint(Color(0.78, 0.78, 0.74), 0.0, CLEAN), Vector3(0, 0, 0.008))
	_say(p, text, 0.155 if text.count("\n") < 3 else 0.135, INK, _at(0, 2.02, -5.225))
	(p.get_child(-1) as Label3D).line_spacing = 2.0


## Who goes this way today. There is one of these past each of the doors, and
## whichever you read was put up before you came in.
func _allocate(p: Props) -> void:
	for side: float in [-1.0, 1.0]:
		var n := Node3D.new()
		n.transform = Transform3D(Basis(Vector3.UP, -side * PI / 2), _at(side * (DOOR + 0.855), 1.56, FRONT - 1.75))
		p.add_child(n)
		p.box(n, Vector3(0.92, 0.94, 0.012), p.paint(Color(0.12, 0.14, 0.14), 0.0, CLEAN), Vector3.ZERO)
		p.box(n, Vector3(0.88, 0.90, 0.012), p.paint(Color(0.78, 0.78, 0.74), 0.0, CLEAN), Vector3(0, 0, 0.006))
		var way := "FLUIDS" if side < 0.0 else "PARTS"
		var mine := Expected.NUMBER
		var line := func(text: String, tall: float, x: float, y: float) -> void:
			_say(p, text, tall, INK, Vector3.ZERO)
			var l := p.get_child(-1) as Label3D
			l.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
			l.transform = n.transform * Transform3D(Basis.IDENTITY, Vector3(x, y, 0.016))
			l.offset.x = l.get_aabb().size.x * 0.5 / l.pixel_size
		line.call("ALLOCATION:  " + way, 0.082, -0.39, 0.34)
		for k in 4:
			var y := 0.17 - k * 0.125
			line.call(str(mine - 3 + k), 0.075, -0.39, y)
			line.call("arrived" if k < 3 else "on foot", 0.075, -0.13, y)
			line.call("used" if k < 3 else "due", 0.075, 0.18, y)
			p.box(n, Vector3(0.80, 0.003, 0.002), p.paint(INK, 0.0, CLEAN), Vector3(0, y - 0.062, 0.013))
		line.call("%d will choose this door." % mine, 0.062, -0.39, -0.355)


## One each, for the last three. Two have finished with theirs.
func _coats(p: Props) -> void:
	var steel := p.paint(Color(0.40, 0.42, 0.43), 0.7, CLEAN)
	p.box(p, Vector3(0.05, 0.12, 1.30), p.paint(Color(0.24, 0.17, 0.11), 0.0, CLEAN), _at(PEGS.x - 0.08, PEGS.y + 0.10, PEGS.z))
	for k in 3:
		var at := _at(PEGS.x, PEGS.y, PEGS.z + 0.42 * (1 - k))
		p.rod(p, at + Vector3(-0.07, 0.08, 0), at + Vector3(0.05, 0.11, 0), 0.010, steel)
		p.box(p, Vector3(0.012, 0.10, 0.20), p.paint(Color(0.78, 0.78, 0.74), 0.0, CLEAN), at + Vector3(-0.085, 0.30, 0))
		_say(p, str(Expected.NUMBER - 2 + k), 0.075, INK, at + Vector3(-0.075, 0.30, 0), PI / 2)
	# It is the one you have on.
	var cloth := p.paint(Expected.CLOTH * 0.62, 0.0, CLEAN)
	var n := Node3D.new()
	n.position = _at(PEGS.x, PEGS.y + 0.08, PEGS.z - 0.42)
	n.basis = Basis(Vector3.UP, PI / 2)
	p.add_child(n)
	var back := CylinderMesh.new()
	back.top_radius = 0.15
	back.bottom_radius = 0.25
	back.height = 0.86
	back.radial_segments = 14
	p.add(n, back, cloth, Vector3(0, -0.47, 0)).basis = Basis.from_scale(Vector3(1, 1, 0.36))
	var collar := SphereMesh.new()
	collar.radius = 0.155
	collar.height = 0.13
	collar.radial_segments = 14
	collar.rings = 6
	p.add(n, collar, cloth, Vector3(0, -0.04, 0)).basis = Basis.from_scale(Vector3(1, 1, 0.42))
	for s: float in [-1.0, 1.0]:
		var sleeve := CapsuleMesh.new()
		sleeve.radius = 0.052
		sleeve.height = 0.66
		sleeve.radial_segments = 10
		sleeve.rings = 3
		p.add(n, sleeve, cloth, Vector3(s * 0.205, -0.37, 0.02), Vector3(0, 0, s * 0.13))
	p.box(n, Vector3(0.006, 0.80, 0.004), p.paint(Expected.CLOTH * 0.25, 0.0, CLEAN), Vector3(0.02, -0.48, 0.083), Vector3(0.05, 0, 0))


## A lit sign over one of the doors. It is only a suggestion.
func _suggest(p: Props, side: float) -> void:
	var n := Node3D.new()
	n.position = _at(DOOR * side, 3.06, -5.22)
	p.add_child(n)
	var lit := p.paint(Color(0.05, 0.30, 0.14), 0.0, CLEAN).duplicate() as ShaderMaterial
	lit.set_shader_parameter("shine", Color(0.10, 0.62, 0.30))
	lit.set_shader_parameter("shine_power", 0.55)
	p.box(n, Vector3(1.44, 0.32, 0.05), p.paint(Color(0.10, 0.11, 0.11), 0.0, CLEAN), Vector3.ZERO)
	p.box(n, Vector3(1.36, 0.25, 0.05), lit, Vector3(0, 0, 0.01))
	_say(p, "SUGGESTED", 0.19, Color(0.90, 1.0, 0.92), n.position + Vector3(0, 0, 0.04))


# --- The other side of the desk -------------------------------------------------------------

var _sitting := 0.0


## Only one position is left, and the chair that goes with it is empty.
func vacant() -> bool:
	return Endings.found().size() == Endings.ALL.size() - 1 and not Endings.found().has("last")


## You have gone round behind the desk and stood there, as if you worked here.
func sat_down(dt: float) -> bool:
	var q := stage.observer.feet() - centre - SEAT
	if now != "" or not vacant() or Vector2(q.x, q.z + 0.25).length() > 0.9:
		_sitting = 0.0
		return false
	_sitting += dt
	var o := stage.observer
	o.sunk = minf(_sitting * 0.25, 0.45)
	o.yaw = lerp_angle(o.yaw, PI, dt * 1.5)
	return _sitting > 3.0


# --- The form --------------------------------------------------------------------------------

## A few questions out of all there are, for this time round.
func _ask() -> void:
	var rng := stage.hollow.rng
	_asked.clear()
	while _asked.size() < 4:
		var q: Array = ASKED[rng.randi() % ASKED.size()]
		if not _asked.has(q):
			_asked.append(q)
	_answered = stage.hollow.further.expected.answered() if stage.hollow.further else 0
	_pen = 0.0
	suggested = rng.randi() % 2
	minded = 0
	_show_suggestion()
	rule[1] = _form()
	other[1] = _file()


func _show_suggestion() -> void:
	_things["suggest left"].visible = suggested == 0
	_things["suggest right"].visible = suggested == 1


func _form() -> String:
	var t := "INTAKE FORM        No. %d\n\n" % Expected.NUMBER
	if stage.hollow.further and stage.hollow.further.expected.known() and not vacant() and now == "":
		return t + stage.hollow.further.expected.form() + "\n\nWe suggest the %s door. You may have either.\nIf anything has changed, this is not your office. Go down." % ["left", "right"][suggested]
	for i in _asked.size():
		var q: Array = _asked[i]
		t += "%d.  %s\n" % [i + 1, q[0]]
		for k in 2:
			t += "      [%s]  %s" % ["x" if i < _answered and int(q[3]) == k else "  ", q[1 + k]]
		t += "\n"
	if vacant():
		return t + "\n5.  There is one position left. Would you like to sit down?\n      It is on the other side of this desk."
	t += "\n5.  Which door would you like?\n      We suggest the %s. You may have either.\n" % ["left", "right"][suggested]
	if now == "rule turned":
		return t + "\nIf this is your office, go down.\nIf anything has changed, choose a door."
	return t + "\nOnly our suggestion changes. If anything else has, this is not your office. Go down."


func _file() -> String:
	var held := Endings.found()
	var last := stage.hollow.last
	var t := "PERSONNEL FILE\n\n"
	if last == "" and held.is_empty():
		return t + "Name:  the same\nPosition held:  none yet\nReturned:  0 times\n\nPlease keep this file. You will need it again."
	var others: Array[String] = []
	for key: String in held:
		if key != last:
			others.append(HELD[key])
	t += "Name:  the same\n"
	t += "Position last held:  %s\n" % (HELD[last] if last != "" else others.back())
	if not others.is_empty():
		t += "Before that:  %s\n" % ", ".join(others.slice(-6)).to_lower()
	return t + "\nPositions still open:  %d\nCondition on return:  %s" % [HELD.size() - held.size(), ["good", "as before", "complete", "one more than was sent"][stage.hollow.round_number % 4]]


## You only have to read it.
func _write_for_you(dt: float) -> void:
	if _answered >= _asked.size() or not stage.hud.reading() or stage.hud._paper_text.text != rule[1]:
		return
	_pen += dt
	if _pen > 1.5:
		_pen = 0.0
		_answered += 1
		rule[1] = _form()


## It is noted.
func _see_which() -> void:
	var q := stage.observer.camera.global_position - centre
	if minded != 0 or now != "" or q.z > -6.3 or q.z < -12.0 or absf(absf(q.x) - DOOR) > 1.4:
		return
	minded = 1 if (q.x > 0.0) == (suggested == 1) else -1
	if minded < 0:
		# Behind you somebody puts the light out.
		lamp.power = 0.0
		_things["suggest left"].visible = false
		_things["suggest right"].visible = false
		stage.acoustics.play("switch", centre + Vector3(0, 1, -4), -8.0, 0.7)


## Days, on one of the walls: 0 left, 1 right, 2 behind you.
func _chalk(p: Props, wall: int, count: int, along := 0.0) -> void:
	var out: Vector3 = [Vector3.RIGHT, Vector3.LEFT, Vector3.FORWARD][wall]
	var side := Vector3.UP.cross(out)
	var from: Vector3 = [_at(-4.79, 1.95, -0.6), _at(4.79, 1.95, -0.6), _at(0, 1.95, 5.29)][wall] + side * along
	var chalk := p.paint(Color(0.045, 0.05, 0.10), 0.0, CLEAN)
	var n := Node3D.new()
	p.add_child(n)
	var board := p.box(n, Vector3(2.06, 1.62, 0.02), p.paint(Color(0.74, 0.75, 0.72), 0.0, CLEAN), from + side * -0.02 - Vector3.UP * 0.02 - out * 0.012)
	board.basis = Basis(side, Vector3.UP, out)
	_say(p, "DAYS ATTENDED", 0.105, INK, from + Vector3.UP * 0.69 + out * 0.004, atan2(out.x, out.z))
	for i in count:
		var col := i % 20
		var mi := p.box(n, Vector3(0.016, 0.20 + 0.03 * sin(i * 3.0), 0.012), chalk, from + side * (col * 0.075 + (col / 5) * 0.07 - 0.9) + Vector3.UP * (0.45 - (i / 20) * 0.27))
		mi.basis = Basis(side, Vector3.UP, out).rotated(out, 1.05 if i % 5 == 4 else 0.08 * sin(i * 5.0))


func _clock(p: Props, hour: float, minute: float) -> void:
	var n := Node3D.new()
	n.position = _at(0, 3.10, -5.25)
	p.add_child(n)
	var face := CylinderMesh.new()
	face.top_radius = 0.23
	face.bottom_radius = 0.23
	face.height = 0.05
	var rim := face.duplicate() as CylinderMesh
	rim.top_radius = 0.26
	rim.bottom_radius = 0.27
	p.add(n, rim, p.paint(Color(0.05, 0.055, 0.06), 0.0, CLEAN), Vector3.ZERO, Vector3(PI / 2, 0, 0))
	p.add(n, face, p.paint(Color(0.76, 0.77, 0.74), 0.0, CLEAN), Vector3(0, 0, 0.012), Vector3(PI / 2, 0, 0))
	var ink := p.paint(Color(0.02, 0.02, 0.02), 0.0, 0.0)
	for k in 12:
		var a := TAU * k / 12.0
		p.box(n, Vector3(0.016, 0.045, 0.01), ink, Vector3(sin(a), cos(a), 0) * 0.185 + Vector3(0, 0, 0.038), Vector3(0, 0, -a))
	for q: Array in [[TAU * (hour + minute / 60.0) / 12.0, 0.11, 0.026], [TAU * minute / 60.0, 0.17, 0.016]]:
		var a: float = q[0]
		p.box(n, Vector3(q[2], q[1], 0.01), ink, Vector3(sin(a), cos(a), 0) * float(q[1]) * 0.45 + Vector3(0, 0, 0.044), Vector3(0, 0, -a))


## Nobody in it. It hangs beside the door it belongs to.
func _robe_on(p: Props, side: float, whose: Color, where := Vector3.INF, turn := PI) -> void:
	var cloth := Tissue.material("robe")
	cloth.set_shader_parameter("fervour", 0.0)
	cloth.set_shader_parameter("dark", Color(0.035, 0.060, 0.155) if whose == Arena.BLUE else Color(0.190, 0.032, 0.024))
	cloth.set_shader_parameter("worn", Color(0.075, 0.105, 0.180) if whose == Arena.BLUE else Color(0.230, 0.080, 0.050))
	var mi := MeshInstance3D.new()
	mi.mesh = MeshForge.pilgrim(true, true)
	mi.material_override = cloth
	mi.transform = Transform3D(Basis(Vector3.UP, turn).scaled(Vector3(0.80, 1.0, 0.42)), _at(side * 4.42, 0.42, -5.08) if where == Vector3.INF else where)
	p.add_child(mi)


func _say(p: Props, text: String, size := 0.36, colour := Color(0.36, 0.02, 0.012), at := Vector3.INF, turn := 0.0) -> void:
	var l := Flock.label(text, size, Transform3D(Basis(Vector3.UP, turn), _at(0, 2.05, -5.255) if at == Vector3.INF else at), colour)
	l.visibility_range_end = 24.0
	l.line_spacing = -6.0
	p.add_child(l)


## 1: blue on the left and red on the right. -1: not.
func _light_doors(way: float) -> void:
	for k in 2:
		_glow[k].light_color = Arena.RED if (k == 0) == (way > 0.0) else Arena.BLUE


## An iron ladder, and somebody has left a light on at the bottom of it.
func _hang_rope(p: Props) -> void:
	var iron := p.paint(Color(0.42, 0.45, 0.46), 0.7, CLEAN)
	var n := Node3D.new()
	n.position = Vector3(hole().x, 1.0, hole().z - 0.82)
	p.add_child(n)
	for x: float in [-0.27, 0.27]:
		p.rod(n, Vector3(x, -6.0, 0.12), Vector3(x, 0.92, 0.0), 0.026, iron)
		p.rod(n, Vector3(x, 0.92, 0.0), Vector3(x, 1.02, -0.16), 0.026, iron)
		p.rod(n, Vector3(x, 1.02, -0.16), Vector3(x, 0.0, -0.36), 0.026, iron)
	for k in 19:
		p.rod(n, Vector3(-0.27, 0.62 - k * 0.32, 0.01 + k * 0.006), Vector3(0.27, 0.62 - k * 0.32, 0.01 + k * 0.006), 0.017, iron)
	var below := Lamp.make(Lamp.Kind.STEADY, Color(1.0, 0.62, 0.22), 3.0, 7.0)
	below.plain = true
	below.position = hole() + Vector3(0, -3.6, 0)
	add_child(below)


# --- What can be wrong with it -------------------------------------------------------------

## This is your room.
func right() -> void:
	_strip()
	now = ""
	_ask()


func _strip() -> void:
	if now == "lamp moved":
		lamp.get_parent().remove_child(lamp)
	for n in _extra:
		n.queue_free()
	_extra.clear()
	if now == "lamp moved":
		_things.lamp.free()
		_put("lamp", func(p: Props) -> void: _hang(p, PENDANT))
	if now == "overhead":
		for q: Array in _turned:
			(q[0] as Node3D).transform = q[1]
		_turned.clear()
	for p: Props in _things.values():
		p.visible = true
	lamp.light_color = Color(0.92, 0.98, 1.0)
	lamp.power = 1.0
	_light_doors(1.0)
	_show_suggestion()
	rule[1] = _form()
	sleeper = Vector3.INF


var _turned: Array = []       ## [node, where it belongs]


## This is not. how: 1 to 3. What was wrong the last time is not what is wrong now.
func wrong(how: int, rng: RandomNumberGenerator, which := "") -> void:
	_strip()
	var ways: Array = ODD[how - 1].filter(func(w: String) -> bool: return not _seen.has(w))
	if ways.is_empty():
		for w: String in ODD[how - 1]:
			_seen.erase(w)
		ways = ODD[how - 1]
	now = which if which != "" else str(ways[rng.randi() % ways.size()])
	_seen[now] = true
	match now:
		"third bed": _put("", func(p: Props) -> void: _cot(p, Vector3(COT.x, 0, -3.4)))
		"one bed": _things.bed2.visible = false
		"no boots": _things.boots.visible = false
		"tally short": _instead("tally", func(p: Props) -> void: _chalk(p, 1, 43))
		"tally across": _instead("tally", func(p: Props) -> void: _chalk(p, 0, 87))
		"chair turned": _instead("chair", func(p: Props) -> void: _seat(p, Vector3(1.9, 0, -0.4), 0.0))
		"boots turned": _instead("boots", func(p: Props) -> void: _shoes(p, Vector3(-DOOR, 0, -4.6), PI))
		"lamp moved":
			lamp.get_parent().remove_child(lamp)
			_instead("lamp", func(p: Props) -> void: _hang(p, Vector3(-2.6, 0, -1.6)))
		"lamp green": lamp.light_color = Color(0.55, 0.95, 0.62)
		"wrong time": _instead("clock", func(p: Props) -> void: _clock(p, 9.0, 5.0))
		"cooler red": _instead("cooler", func(p: Props) -> void: _cooler(p, Color(0.34, 0.012, 0.010)))
		"plant grown": _instead("plant", func(p: Props) -> void: _plant(p, 2.6))
		"doors changed": _light_doors(-1.0)
		"robes changed":
			_things["robe left"].visible = false
			_instead("robe right", func(p: Props) -> void:
				_robe_on(p, -1.0, Arena.BLUE)
				_robe_on(p, 1.0, Arena.RED))
		"one robe": _things["robe left"].visible = false
		"rule turned":
			rule[1] = _form()
			_instead("rule", func(p: Props) -> void: _notice(p, TURNED))
		"every boot": _instead("boots", func(p: Props) -> void:
			for i in 14:
				var a := TAU * i / 14.0
				_shoes(p, Vector3(sin(a) * 2.6, 0, 0.6 + cos(a) * 1.9), a + PI))
		"third door": _put("", _false_door)
		"come back": _put("", func(p: Props) -> void: _say(p, "WE HAVE ALL\nCOME BACK", 0.42, Color(0.36, 0.02, 0.012), _at(-4.77, 2.05, -1.2), PI / 2))
		"somebody ahead":
			# In each way on, with their back to you.
			for side: float in [-1.0, 1.0]:
				_stand(Transform3D(Basis(Vector3.UP, PI), _at(DOOR * side, 0.0, -5.75)), MeshForge.pilgrim(true, true))
		"tally all round": _instead("tally", func(p: Props) -> void:
			for wall in 3:
				for k in (2 if wall == 2 else 4):
					_chalk(p, wall, 87, (k - 1.5) * 2.2 if wall < 2 else (k - 0.5) * 2.4))
		"both beds": _lie_on(COT2)
		"every robe":
			_things["robe left"].visible = false
			_things.pegs.visible = false
			_instead("robe right", func(p: Props) -> void:
				for side: float in [-1.0, 1.0]:
					for k in 6:
						_robe_on(p, side, Arena.BLUE if (k % 2 == 0) == (side > 0.0) else Arena.RED, _at(side * 4.62, 0.42, -4.6 + k * 1.05 if k < 5 else 4.4), PI + side * PI / 2))
		"overhead":
			# Everything where it was, only not on the floor.
			for what: String in ["bed", "bed2", "desk", "table", "chair", "boots", "cooler", "plant", "waiting"]:
				for n: Node3D in _things[what].get_children():
					_turned.append([n, n.transform])
					n.transform = Transform3D(Basis(Vector3.BACK, PI), Vector3(centre.x * 2.0, 2.0 + TALL - 0.28, 0)) * n.transform
		"sitting with it":
			for i in 10:
				var a := TAU * i / 10.0 + 0.3
				_stand(Transform3D(Basis(Vector3.UP, PI / 2 - a + PI), _at(cos(a) * 1.9, 0.0, 0.4 + sin(a) * 1.9)), MeshForge.pilgrim(false, true))
		"nothing":
			for k: String in _things:
				_things[k].visible = k in ["lamp", "rope"]
		"stay in bed":
			lamp.light_color = Color(1.0, 0.16, 0.08)
			_instead("rule", func(p: Props) -> void:
				_say(p, "PLEASE\nLIE DOWN", 0.66)
				for k in 3:
					_say(p, "PLEASE LIE DOWN", 0.36, Color(0.36, 0.02, 0.012), _at(4.77, 1.5 + 0.55 * k, 0.3), -PI / 2)
					_say(p, "PLEASE LIE DOWN", 0.36, Color(0.36, 0.02, 0.012), _at(-4.77, 1.5 + 0.55 * k, -0.6), PI / 2))
	if how >= 2 and now != "overhead" and now != "nothing":
		sleeper = centre + COT
		_lie_on(COT)


func _instead(what: String, how: Callable) -> void:
	_things[what].visible = false
	_put("", how)


## Not one of the two, and not a way anywhere.
func _false_door(p: Props) -> void:
	var wood := p.paint(Color(0.42, 0.45, 0.46), 0.6, CLEAN)
	var n := Node3D.new()
	n.transform = Transform3D(Basis(Vector3.UP, PI / 2), _at(-4.80, 0, -1.6))
	p.add_child(n)
	p.box(n, Vector3(1.7, 2.45, 0.05), p.paint(Color(0.004, 0.004, 0.005), 0.0, 0.0), Vector3(0, 1.22, 0.05))
	for hand: float in [-1.0, 1.0]:
		p.box(n, Vector3(0.16, 2.5, 0.20), wood, Vector3(0.88 * hand, 1.25, 0.08))
	p.box(n, Vector3(2.06, 0.20, 0.22), wood, Vector3(0, 2.52, 0.08))


## You, from behind, with the blanket up.
func _lie_on(cot: Vector3) -> void:
	_stand(Transform3D(Basis(Vector3.UP, PI / 2) * Basis(Vector3.BACK, PI / 2), _at(cot.x, 0.72, cot.z - 0.85)), MeshForge.pilgrim(true, true))
