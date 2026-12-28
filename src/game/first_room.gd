class_name FirstRoom
extends Camp
## Where you wake, whichever way it went the last time. Two beds, two robes, two
## doors, and between the doors a hole.
##
## It is square and plain and always laid out the same, so that anybody who has
## seen it twice knows it. Then one thing is different. Take a door out of a room
## that is not yours and you come round to another that is less so. The way out
## of it is down.

const SIDE := 4.82            ## metres from the middle to the walls
const BACK := 5.32
const FRONT := -5.30
const STAND := Vector3(0.0, 0, 3.4)        ## where you stand, from the middle of the room
const LOOK := -0.02
const DOOR := 3.1                          ## each side of the middle
const COT := Vector3(-4.2, 0, -0.5)
const COT2 := Vector3(4.2, 0, -0.5)
const TABLE := Vector3(4.3, 0, -3.3)
const SEAT := Vector3(3.55, 0, -3.1)
const PAIR := Vector3(-2.75, 0, -0.2)       ## of boots
const PENDANT := Vector3(0, 0, 1.5)
const SHAFT := Vector3(0, 0, -3.3)
const RULE := "If this is your room,\nchoose a door.\n\nIf anything is different it is not your room.\nDo not choose a door.\n\nGo down."
const ON_THE_WALL := "IF THIS IS YOUR ROOM\nCHOOSE A DOOR\nIF IT IS NOT\nGO DOWN"
## By how much: hardly, plainly, altogether.
const ODD := [
	["third bed", "one bed", "tally short", "tally across", "chair turned", "boots turned", "no boots", "lamp moved", "lamp green", "wrong time", "doors changed", "robes changed", "one robe", "rule turned"],
	["every boot", "third door", "come back", "somebody ahead", "tally all round", "both beds", "every robe"],
	["overhead", "sitting with it", "nothing", "stay in bed"],
]
const TALL := 3.4

var _seen := {}
var _glow: Array[Lamp] = []    ## over the left door, and the right
var _tick := 0.0


func setup(p_stage: Descent) -> void:
	super(p_stage)
	rule[1] = RULE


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
	_tick -= dt
	if _tick <= 0.0:
		_tick = 1.0 if now == "" else 0.82
		var at := _at(0, 3.0, -5.2)
		if stage.observer.camera.global_position.distance_to(at) < 14.0:
			stage.acoustics.play("switch", at, -31.0, 1.7)


# --- What it is made of ------------------------------------------------------------------

func _lay_out() -> void:
	lamp = Lamp.make(Lamp.Kind.STEADY, Color(1.0, 0.84, 0.60), 4.2, 13.0)
	_put("shell", _wall_in)
	_things.erase("shell")
	_put("bed", func(p: Props) -> void: _cot(p, COT))
	_put("bed2", func(p: Props) -> void: _cot(p, COT2))
	_put("table", func(p: Props) -> void:
		p.table(centre + TABLE, PI / 2)
		rule[0] = _sheet(p, _at(TABLE.x - 0.05, 0.815, TABLE.z - 0.35), 0.2)
		other[0] = _sheet(p, _at(TABLE.x + 0.05, 0.815, TABLE.z + 0.40), 1.9))
	_put("chair", func(p: Props) -> void: p.chair(centre + SEAT, -PI / 2))
	_put("boots", func(p: Props) -> void: p.boots(centre + PAIR, 0.2))
	_put("lamp", func(p: Props) -> void: _hang(p, PENDANT))
	_put("tally", func(p: Props) -> void: _chalk(p, 1, 87))
	_put("clock", func(p: Props) -> void: _clock(p, 3.0, 40.0))
	_put("robe left", func(p: Props) -> void: _robe_on(p, -1.0, Arena.BLUE))
	_put("robe right", func(p: Props) -> void: _robe_on(p, 1.0, Arena.RED))
	_put("rule", func(p: Props) -> void: _say(p, ON_THE_WALL))
	_put("rope", _hang_rope)
	for side: float in [-1.0, 1.0]:
		var l := Lamp.make(Lamp.Kind.STEADY, Color.WHITE, 3.6, 8.5)
		l.plain = true
		l.position = _at(DOOR * side, 2.15, -7.1)
		add_child(l)
		_glow.append(l)
	_light_doors(1.0)


## Plaster over green boards, and a floor somebody was proud of.
func _wall_in(p: Props) -> void:
	var green := p.paint(Color(0.115, 0.165, 0.135), 0.0, -0.05)
	var plaster := p.paint(Color(0.47, 0.44, 0.35), 0.0, -0.28)
	var above := p.paint(Color(0.34, 0.32, 0.25), 0.0, -0.28)
	var wood := p.paint(Color(0.115, 0.062, 0.035), 0.0, 0.40)
	var pale := p.paint(Color(0.44, 0.41, 0.33), 0.0, -0.15)
	var dark := p.paint(Color(0.045, 0.042, 0.045), 0.0, -0.2)
	var n := Node3D.new()
	p.add_child(n)
	# One stretch of wall: from a to b on the floor, as thick as a board.
	var wall := func(a: Vector2, b: Vector2, low: float, high: float) -> void:
		var long := a.distance_to(b)
		var turn := -(b - a).angle()
		var bays := maxi(roundi(long / 1.0), 1)
		for k in bays:
			var m := a.lerp(b, (k + 0.5) / bays)
			var w := long / bays
			if low < 1.0:
				p.box(n, Vector3(w - 0.02, 1.02, 0.06), green, _at(m.x, 0.61, m.y), Vector3(0, turn, 0))
				p.box(n, Vector3(w, 0.16, 0.10), wood, _at(m.x, 0.08, m.y), Vector3(0, turn, 0))
				p.box(n, Vector3(w, 0.07, 0.11), wood, _at(m.x, 1.15, m.y), Vector3(0, turn, 0))
			var from := maxf(low, 1.18)
			if high > from:
				p.box(n, Vector3(w + 0.01, high - from, 0.05), plaster, _at(m.x, (high + from) * 0.5, m.y), Vector3(0, turn, 0))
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
			p.box(n, Vector3(0.16, 2.5, 0.24), wood, _at(d + 0.88 * hand, 1.25, front + 0.02))
			# The passage behind it is lined for as long as it is straight.
			wall.call(Vector2(d + 0.90 * hand, front), Vector2(d + 0.90 * hand, front - 6.0), 0.0, 2.45)
		p.box(n, Vector3(2.06, 0.20, 0.26), wood, _at(d, 2.52, front + 0.02))
		p.box(n, Vector3(2.30, 0.07, 0.34), wood, _at(d, 2.65, front + 0.04))
		for k in 6:
			p.box(n, Vector3(1.9, 0.06, 0.98), wood, _at(d, 2.46, front - 0.5 - k))
			for i in 2:
				p.box(n, Vector3(0.93, 0.03, 0.98), dark if (i + k) % 2 else pale, _at(d - 0.47 + 0.94 * i, 0.012, front - 0.5 - k))
	# Black and white, but not where the floor went.
	var step := 0.88
	for i in 11:
		for j in 12:
			var at := Vector2(-4.4 + i * step, 4.9 - j * step)
			var gone := at.distance_to(Vector2(SHAFT.x, SHAFT.z))
			if gone < 1.75 or at.y < front + 0.3:
				continue
			var tilt := Vector3.ZERO if gone > 2.3 else Vector3(sin(i * 5.0), 0, sin(j * 7.0)) * 0.05
			p.box(n, Vector3(step - 0.015, 0.03, step - 0.015), dark if (i + j) % 2 else pale, _at(at.x, 0.012, at.y), tilt)
	# Boards overhead. Some of them have given way.
	for k in 6:
		p.box(n, Vector3(9.8, 0.24, 0.20), wood, _at(0, TALL - 0.14, 4.6 - k * 1.9))
	for i in 10:
		for j in 11:
			if sin(i * 12.9 + j * 78.2) < 0.72:
				p.box(n, Vector3(0.96, 0.03, 0.99), above, _at(-4.5 + i, TALL - 0.01, 4.9 - j), Vector3(0.0, 0, 0.03 * sin(i * 3.0 + j)))


## Iron, and a mattress with somebody's shape in it.
func _cot(p: Props, where: Vector3) -> void:
	var n := p.ground(centre + where)
	var iron := p.paint(Color(0.16, 0.16, 0.15), 1.0, 0.55)
	var tick := p.paint(Color(0.38, 0.35, 0.28), 0.0, 0.1)
	var wool := p.paint(Color(0.12, 0.13, 0.13), 0.0, 0.0)
	for z: float in [-0.98, 0.98]:
		var top := 1.05 if z > 0.0 else 0.78
		for x: float in [-0.42, 0.42]:
			p.rod(n, Vector3(x, 0, z), Vector3(x, top, z), 0.022, iron)
		p.rod(n, Vector3(-0.42, top, z), Vector3(0.42, top, z), 0.022, iron)
		for x: float in [-0.21, 0.0, 0.21]:
			p.rod(n, Vector3(x, 0.40, z), Vector3(x, top, z), 0.011, iron)
	for x: float in [-0.42, 0.42]:
		p.rod(n, Vector3(x, 0.40, -0.98), Vector3(x, 0.40, 0.98), 0.02, iron)
	p.box(n, Vector3(0.82, 0.13, 1.90), tick, Vector3(0, 0.48, 0))
	p.box(n, Vector3(0.88, 0.05, 1.15), wool, Vector3(0.0, 0.565, -0.34), Vector3(0, 0.02, 0))
	p.box(n, Vector3(0.90, 0.30, 0.03), wool, Vector3(0.0, 0.43, -0.93))
	p.box(n, Vector3(0.52, 0.10, 0.34), tick, Vector3(0.02, 0.59, 0.72), Vector3(0.10, 0.08, 0))


func _sheet(p: Props, at: Vector3, turn: float) -> Vector3:
	p.box(p, Vector3(0.24, 0.006, 0.32), p.paint(Color(0.62, 0.58, 0.46), 0.0, 0.25), at, Vector3(0, turn, 0))
	return at


## On its flex, from the middle of the ceiling.
func _hang(p: Props, where: Vector3) -> void:
	var n := Node3D.new()
	n.position = _at(where.x, 2.72, where.z)
	p.add_child(n)
	p.rod(n, Vector3.ZERO, Vector3(0, TALL - 2.72, 0), 0.012, p.paint(Color(0.05, 0.05, 0.05), 0.0, 0.3))
	var shade := CylinderMesh.new()
	shade.top_radius = 0.06
	shade.bottom_radius = 0.27
	shade.height = 0.16
	shade.cap_bottom = false
	p.add(n, shade, p.paint(Color(0.14, 0.17, 0.15), 0.6, 0.4), Vector3(0, 0.02, 0))
	var glass := p.paint(Color(0.5, 0.45, 0.3), 0.0, 0.2).duplicate()
	var bulb := SphereMesh.new()
	bulb.radius = 0.055
	bulb.height = 0.12
	bulb.radial_segments = 12
	bulb.rings = 6
	p.add(n, bulb, glass, Vector3(0, -0.07, 0))
	lamp.bulb = glass
	lamp.position = Vector3(0, -0.20, 0)
	n.add_child(lamp)
	lamp.wire(stage.acoustics)
	n.add_child(Shaft.make(Vector3(0, 0.0, 0), Vector3(0, -2.7, 0), 0.24, 1.55, Color.WHITE, 0.16, lamp, 0.35, 0.8))


## Days, on one of the walls: 0 left, 1 right, 2 behind you.
func _chalk(p: Props, wall: int, count: int, along := 0.0) -> void:
	var out: Vector3 = [Vector3.RIGHT, Vector3.LEFT, Vector3.FORWARD][wall]
	var side := Vector3.UP.cross(out)
	var from: Vector3 = [_at(-4.79, 1.95, -0.6), _at(4.79, 1.95, -0.6), _at(0, 1.95, 5.29)][wall] + side * along
	var chalk := p.paint(Color(0.05, 0.045, 0.045), 0.0, 0.2)
	var n := Node3D.new()
	p.add_child(n)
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
	p.add(n, rim, p.paint(Color(0.08, 0.05, 0.03), 0.0, 0.3), Vector3.ZERO, Vector3(PI / 2, 0, 0))
	p.add(n, face, p.paint(Color(0.66, 0.63, 0.52), 0.0, 0.15), Vector3(0, 0, 0.012), Vector3(PI / 2, 0, 0))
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
		_glow[k].light_color = Arena.BLUE if (k == 0) == (way > 0.0) else Arena.RED


## An iron ladder, and somebody has left a light on at the bottom of it.
func _hang_rope(p: Props) -> void:
	var iron := p.paint(Color(0.30, 0.27, 0.22), 1.0, 0.25)
	var n := Node3D.new()
	n.position = Vector3(hole().x, 1.0, hole().z - 1.22)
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
	lamp.light_color = Color(1.0, 0.84, 0.60)
	lamp.power = 1.0
	_light_doors(1.0)
	rule[1] = RULE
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
		"chair turned": _instead("chair", func(p: Props) -> void: p.chair(centre + Vector3(1.9, 0, -0.4), 0.0))
		"boots turned": _instead("boots", func(p: Props) -> void: p.boots(centre + Vector3(-DOOR, 0, -4.6), PI))
		"lamp moved":
			lamp.get_parent().remove_child(lamp)
			_instead("lamp", func(p: Props) -> void: _hang(p, Vector3(-2.6, 0, -1.6)))
		"lamp green": lamp.light_color = Color(0.55, 0.95, 0.62)
		"wrong time": _instead("clock", func(p: Props) -> void: _clock(p, 9.0, 5.0))
		"doors changed": _light_doors(-1.0)
		"robes changed":
			_things["robe left"].visible = false
			_instead("robe right", func(p: Props) -> void:
				_robe_on(p, -1.0, Arena.RED)
				_robe_on(p, 1.0, Arena.BLUE))
		"one robe": _things["robe left"].visible = false
		"rule turned":
			rule[1] = "If this is your room, go down.\n\nIf anything is different it is not your room.\n\nChoose a door."
			_instead("rule", func(p: Props) -> void: _say(p, "IF THIS IS YOUR ROOM\nGO DOWN\nIF IT IS NOT\nCHOOSE A DOOR"))
		"every boot": _instead("boots", func(p: Props) -> void:
			for i in 14:
				var a := TAU * i / 14.0
				p.boots(centre + Vector3(sin(a) * 2.6, 0, 0.6 + cos(a) * 1.9), a + PI))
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
			_instead("robe right", func(p: Props) -> void:
				for side: float in [-1.0, 1.0]:
					for k in 6:
						_robe_on(p, side, Arena.RED if (k % 2 == 0) == (side > 0.0) else Arena.BLUE, _at(side * 4.62, 0.42, -4.6 + k * 1.05 if k < 5 else 4.4), PI + side * PI / 2))
		"overhead":
			# Everything where it was, only not on the floor.
			for what: String in ["bed", "bed2", "table", "chair", "boots"]:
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
				_say(p, "STAY\nIN BED", 0.66)
				for k in 3:
					_say(p, "STAY IN BED", 0.36, Color(0.36, 0.02, 0.012), _at(4.77, 1.5 + 0.55 * k, 0.3), -PI / 2)
					_say(p, "STAY IN BED", 0.36, Color(0.36, 0.02, 0.012), _at(-4.77, 1.5 + 0.55 * k, -0.6), PI / 2))
	if how >= 2 and now != "overhead" and now != "nothing":
		sleeper = centre + COT
		_lie_on(COT)


func _instead(what: String, how: Callable) -> void:
	_things[what].visible = false
	_put("", how)


## Not one of the two, and not a way anywhere.
func _false_door(p: Props) -> void:
	var wood := p.paint(Color(0.115, 0.062, 0.035), 0.0, 0.40)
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
