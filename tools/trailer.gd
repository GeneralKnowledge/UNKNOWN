extends Descent
## Films the trailer, shot by shot, inside the game itself.
##   godot --path . --fixed-fps 30 --resolution 1920x1080 --audio-driver Dummy
##         res://tools/trailer.tscn -- out=/tmp/film [only=cages,doors] [look=5]
## Every shot is written as out/<shot>_0000.jpg and so on, thirty to a second.
## look=<n> saves only n frames spread along each shot, for checking it.
## tools/cut_trailer.py makes the score and puts it all together; how long each
## shot lasts is read by both from tools/trailer.json.
##
## Nothing here can end the game or take hold of the camera, and the faces in
## the arena are never flashed up.

const FPS := 30.0

## One way of moving: where the eye is and what it looks at, at each time (0..1).
class Move:
	var keys := []            ## [when, eye, looks at]
	var steps := 0.0          ## how much of a walk it is
	var pace := 1.25          ## steps a second

	func _init(p_keys: Array, p_steps := 0.0) -> void:
		keys = p_keys
		steps = p_steps

	func at(u: float, which: int) -> Vector3:
		var i := 0
		while i < keys.size() - 2 and u > keys[i + 1][0]:
			i += 1
		var a: Array = keys[i]
		var b: Array = keys[i + 1]
		var span: float = b[0] - a[0]
		var before: Array = keys[maxi(i - 1, 0)]
		var after: Array = keys[mini(i + 2, keys.size() - 1)]
		return (a[which] as Vector3).cubic_interpolate_in_time(b[which], before[which], after[which], clampf((u - a[0]) / span, 0.0, 1.0),
				1.0, (before[0] - a[0]) / span if before != a else -1.0, (after[0] - a[0]) / span if after != b else 2.0)


var _args := {}
var _t := 0.0                 ## seconds into the shot
var _long := 1.0              ## how long it is
var _each := Callable()       ## what else happens, given seconds into it
var _lag := Basis.IDENTITY
var _torch_power := 5.5
var _film_light := OmniLight3D.new()     ## where the game's own light is not enough for a picture


func _init() -> void:
	deep = false
	for a in OS.get_cmdline_user_args():
		if "=" in a:
			_args[a.get_slice("=", 0)] = a.substr(a.find("=") + 1)
	Quality.level = int(_args.get("quality", str(Quality.HIGH)))


func _built() -> void:
	seed(7)
	hud._title.visible = false
	hud.darken(0.0, 0.01)
	observer.set_physics_process(false)
	hollow.arena.shows_faces_now = false
	add_child(_film_light)
	for p in hollow.lines:
		p.own_time = true
	_torch_power = observer.torch.light_energy
	RenderingServer.frame_pre_draw.connect(_rings_on_time)
	var shots: Array = JSON.parse_string(FileAccess.get_file_as_string("res://tools/trailer.json")).shots
	var only: PackedStringArray = _args.get("only", "").split(",", false)
	var done := {}
	for s: Dictionary in shots:
		if not s.has("film") or done.has(s.film) or not only.is_empty() and not s.film in only:
			continue
		done[s.film] = true
		await _film(s.film, float(s.for))
	get_tree().quit()


## None of that, while it is being filmed.
func finish(_key: String, _colour: Color, _time: float, _passed := false) -> void:
	pass


func _film(shot: String, seconds: float) -> void:
	var began := Time.get_ticks_msec()
	_long = seconds
	_t = 0.0
	_each = Callable()
	_lag = Basis.IDENTITY
	observer.torch.visible = true
	observer.torch.light_energy = _torch_power
	observer.camera.fov = 62.0
	_light(Vector3.ZERO, Color.WHITE, 0.0)
	camp.right()
	var move: Move = call("_" + shot)
	_stand(move, 0.0)
	_lag = observer.camera.basis
	var warm := 24
	var frames := int(round(seconds * FPS))
	var keep := int(_args.get("look", "0"))
	for f in range(-warm, frames):
		_t = f / FPS
		if keep > 0 and f > 0 and f % maxi((frames - 1) / maxi(keep - 1, 1), 1) >= 1 and f % maxi((frames - 1) / maxi(keep - 1, 1), 1) < maxi((frames - 1) / maxi(keep - 1, 1), 1) - 5:
			# Nobody will see this one.
			_live()
			_stand(move, _t)
			continue
		_live()
		_stand(move, _t)
		await RenderingServer.frame_post_draw
		if f >= 0 and (keep == 0 or f % maxi((frames - 1) / maxi(keep - 1, 1), 1) == 0):
			get_viewport().get_texture().get_image().save_jpg("%s/%s_%04d.jpg" % [_args.out, shot, f], 0.96)
	print("%s: %d frames, %.0f s" % [shot, frames, (Time.get_ticks_msec() - began) / 1000.0])


## Two steps of everything, which is one picture.
func _live() -> void:
	for k in 2:
		director.tick(1.0 / 60.0)
		advance(1.0 / 60.0)
		hollow.tick(1.0 / 60.0)
	hud.feel(0.0)
	if _each.is_valid():
		_each.call(_t)


## Rings on water are dated by the clock on the wall. Filmed a frame a second,
## that runs far ahead of the shaders' own time, and the water adds up to black.
## Done last of all before the picture is drawn, because the game sets them too.
func _rings_on_time() -> void:
	var air := hollow.stage.air
	var shown := Engine.get_frames_drawn() / 30.0
	var now := PackedVector4Array()
	for r in air._rings:
		now.append(Vector4(r.x, r.y, shown - (air._clock - r.z), r.w))
	for skin: ShaderMaterial in [air._water] + air.rivers:
		if skin:
			skin.set_shader_parameter("rings", now)


func _light(at: Vector3, colour: Color, power: float, reach := 9.0) -> void:
	_film_light.position = at
	_film_light.light_color = colour
	_film_light.light_energy = power
	_film_light.omni_range = reach
	_film_light.visible = power > 0.0
	_film_light.light_volumetric_fog_energy = 0.4


func _wait(seconds: float) -> void:
	for k in int(seconds * 60.0):
		director.tick(1.0 / 60.0)
		advance(1.0 / 60.0)
		hollow.tick(1.0 / 60.0)


func _stand(m: Move, t: float) -> void:
	var u := clampf(t / _long, -0.05, 1.0)
	var eye := m.at(maxf(u, 0.0), 1)
	var to := m.at(maxf(u, 0.0), 2)
	var cam := observer.camera
	var b := Basis.looking_at(to - eye)
	# Somebody is holding it, and they are walking.
	var w := t * TAU * m.pace
	b = b * Basis.from_euler(Vector3(0.0035 * sin(t * 1.7) + 0.004 * m.steps * sin(w), 0.004 * sin(t * 1.1 + 1.0) + 0.005 * m.steps * sin(w * 0.5), 0.003 * sin(t * 0.9) + 0.005 * m.steps * sin(w * 0.5 + 0.6)))
	cam.position = eye + Vector3.UP * 0.028 * m.steps * sin(w) + b.x * 0.018 * m.steps * sin(w * 0.5)
	cam.basis = b
	_lag = _lag.slerp(b, 1.0 - exp(-9.0 / FPS)).orthonormalized()
	observer.torch.basis = _lag
	observer.torch.position = cam.position + b * Vector3(0.18, -0.16, 0.0)
	observer.spill.visible = observer.torch.visible
	observer.spill.position = cam.position + b * Vector3(0, 0.1, -minf(cave.trace(cam.position, -b.z, 5.0) * 0.5, 2.0))
	observer._feet = cam.position + Vector3.DOWN * cave.trace(cam.position, Vector3.DOWN, 6.0)
	acoustics.ear = cam.position


## Eye height above the floor there.
func _over(x: float, z: float, up := 1.6, from := 2.0) -> Vector3:
	var p := Vector3(x, from, z)
	return p + Vector3.DOWN * (cave.trace(p, Vector3.DOWN, 9.0) - up)


## Along the way from one room to another, from this far to that (0..1), looking
## a few metres on.
func _along(a: String, b: String, from: float, to: float, up := 1.6) -> Array:
	var way := cave.layout.route(cave.layout.at(a), cave.layout.at(b)).points as PackedVector3Array
	way.insert(0, cave.layout.at(a))
	way.append(cave.layout.at(b))
	var curve := Curve3D.new()
	for p in way:
		if curve.point_count == 0 or curve.get_point_position(curve.point_count - 1).distance_to(p) > 0.3:
			curve.add_point(p)
	var keys := []
	var whole := curve.get_baked_length()
	for k in 7:
		var u := k / 6.0
		var s := lerpf(from, to, u) * whole
		var p := Vector3.ZERO
		var q := Vector3.ZERO
		for j in 5:      # corners rounded
			p += curve.sample_baked(clampf(s + (j - 2) * 0.7, 0.0, whole)) / 5.0
			q += curve.sample_baked(clampf(s + 5.0 + (j - 2) * 0.7, 0.0, whole)) / 5.0
		p += Vector3.DOWN * (cave.trace(p, Vector3.DOWN, 6.0) - up)
		q += Vector3.DOWN * (cave.trace(q, Vector3.DOWN, 6.0) - up + 0.25)
		keys.append([u, p, q])
	return keys


# --- The shots -----------------------------------------------------------------------------

## Where it always starts. The first time and the last are the same picture.
func _camp() -> Move:
	var room := camp as FirstRoom
	var eye := _over(room.centre.x, room.centre.z + FirstRoom.STAND.z + 0.6, 1.62)
	var look := eye + Vector3(0, -0.35, -6.0)
	return Move.new([[0.0, eye, look], [1.0, eye + Vector3(0, 0, -0.45), look + Vector3(0, 0, -0.45)]])


func _camp_first() -> Move:
	var m := _camp()
	var room := camp as FirstRoom
	_each = func(t: float) -> void:
		# It catches at the second try. Then there turns out to be a room, and then two doors.
		observer.torch.visible = t >= 0.0 and t < 0.10 or t >= 0.40
		room.lamp.power = smoothstep(1.2, 2.6, t)
		for l in room._glow:
			l.power = smoothstep(2.8, 4.6, t)
	return m


func _camp_last() -> Move:
	var m := _camp()
	camp.wrong(1, RandomNumberGenerator.new(), _args.get("odd", "somebody ahead"))
	m.keys[1][1] += Vector3(0, 0, -0.9)
	m.keys[1][2] += Vector3(0, 0, -0.9)
	for l in [camp.lamp] + (camp as FirstRoom)._glow:
		l.power = 1.0
	return m


func _walk_in() -> Move:
	var x := cave.layout.at("left").x
	return Move.new([[0.0, _over(x, 39.6), Vector3(x, 2.4, 32)], [1.0, _over(x, 33.8), Vector3(x + 0.2, 2.3, 25)]], 1.0)


func _walk_red() -> Move:
	return Move.new(_along("east", "cathedral", 0.20, 0.42), 1.0)


func _river() -> Move:
	var snake := hollow.serpent
	snake._s = 8.0
	_wait(0.2)
	var from := snake.head
	_wait(1.0)
	var on := snake.head - from
	snake._s = 8.0
	var side := Vector3(3.3, 0, 0)
	var m := Move.new([[0.0, from + side + on * 1.9 + Vector3.UP * 0.75, from + Vector3.UP * 0.6], [1.0, from + side + on * 3.1 + Vector3.UP * 0.75, from + Vector3.UP * 0.6]], 0.3)
	_each = func(_x: float) -> void:
		_light(snake.head + Vector3(1.2, 2.0, -1.0), Color(1.0, 0.45, 0.32), 1.8, 9.0)
		for k: Array in m.keys:       # it is watched as it goes by
			k[2] = (k[2] as Vector3).lerp(snake.head + Vector3.UP * 0.6, 0.12)
	return m


func _cages() -> Move:
	return Move.new([[0.0, _over(34, 45.5, 1.65), Vector3(34, 1.9, 56)], [1.0, _over(34, 51.8, 1.65), Vector3(34, 1.9, 62)]], 1.0)


func _hands() -> Move:
	observer.torch.light_energy = _torch_power * 0.6
	return Move.new([[0.0, _over(33.85, 61.0, 1.55), Vector3(33.15, 1.9, 63.6)], [1.0, _over(33.75, 63.2, 1.5), Vector3(33.0, 1.9, 65.8)]], 0.5)


func _doors() -> Move:
	var k := cave.layout.at("kink")
	var blue := k.lerp(cave.layout.at("west"), 0.45) + Vector3.UP * 0.5
	var red := k.lerp(cave.layout.at("east"), 0.45) + Vector3.UP * 0.5
	var mid := (blue + red) * 0.5 + Vector3.UP * 0.6
	var a := _over(k.x + 0.6, k.z + 4.6)
	var b := _over(k.x + 0.5, k.z + 2.4)
	var c := _over(k.x, k.z + 1.4)
	return Move.new([[0.0, a, mid], [0.28, b, mid], [0.45, b + Vector3(0.1, 0, -0.3), red], [0.60, b + Vector3(0.1, 0, -0.4), red], [0.80, c, blue], [1.0, _over(lerpf(k.x, blue.x, 0.35), lerpf(k.z, blue.z, 0.35)), blue]], 0.7)


## The other end of the queue.
func _womb() -> Move:
	var p := hollow.lines[0]
	var on := p.ahead(1.5)
	var side := on.cross(Vector3.UP)
	var eye := p.at(2.0) + on * 2.5 + side * float(_args.get("side", "1.5")) + Vector3.UP * 1.45
	var to := p.at(0.8) + Vector3.UP * 0.75
	observer.torch.light_energy = _torch_power * 0.6
	_light(p.at(1.8) + side * 1.2 + Vector3.UP * 2.1, Color(1.0, 0.46, 0.38), 2.2, 7.0)
	return Move.new([[0.0, eye + on * 0.4, to], [1.0, eye, to]], 0.2)


func _fall() -> Move:
	var at := cave.layout.at("ford") + Vector3(1.0, 1.6, 0.4)
	var to := Vector3(-27.6, 1.2, -58.5)
	_light(Vector3(-26.0, 2.4, -62.5), Color(1.0, 0.34, 0.26), 4.0, 9.0)
	return Move.new([[0.0, at, to], [1.0, at.lerp(to, 0.12), to]], 0.3)


## Where they all come in from.
func _mill_doors() -> Move:
	_each = _nobody_there
	var at := cave.layout.at("mill") + Vector3(4.0, 1.5, 0)
	return Move.new([[0.0, at, at + Vector3(1.0, -0.2, -5)], [1.0, at + Vector3(0, 0, 0.3), at + Vector3(1.0, -0.2, -5)]])


func _queue() -> Move:
	var p := hollow.lines[0]
	observer.torch.light_energy = _torch_power * 0.35
	var a := p.at(p.gate - 6.5) + p.ahead(p.gate - 6.5).cross(Vector3.UP) * 1.5 + Vector3.UP * 1.75
	var b := p.at(p.gate - 3.5) + p.ahead(p.gate - 3.5).cross(Vector3.UP) * 0.9 + Vector3.UP * 1.75
	var to := p.at(p.gate + 7.0) + Vector3.UP * 1.3
	_light(p.at(p.gate + 1.0) + Vector3.UP * 2.4, Color(0.30, 0.48, 1.0), 2.2, 11.0)
	return Move.new([[0.0, a, to], [1.0, b, to]], 0.3)


func _snuffed() -> Move:
	var p := hollow.lines[0]
	observer.torch.visible = false
	var s := p.edge - Procession.SNUFF + 1.2
	_light(p.at(s - 4.0) + Vector3.UP * 2.0, Color(0.25, 0.42, 1.0), 1.6, 6.0)
	return Move.new([[0.0, p.at(s) + Vector3(0.75, 1.55, 0), p.at(s - 6.0) + Vector3.UP * 1.25], [1.0, p.at(s + 0.5) + Vector3(0.75, 1.55, 0), p.at(s - 6.0) + Vector3.UP * 1.25]])


func _crush() -> Move:
	_each = _nobody_there
	return Move.new([[0.0, Vector3(34, 4.0, 112.0), Vector3(34, 1.6, 127)], [1.0, Vector3(34, 3.5, 115.5), Vector3(34, 1.6, 129)]])


## They do not make room for a camera.
func _nobody_there(_x: float) -> void:
	for m: ShaderMaterial in [hollow.further.mill._mob, hollow.further.mill._touch]:
		m.set_shader_parameter("you", Vector3(0, -99, 0))


func _in_the_crush() -> Move:
	_each = _nobody_there
	return Move.new([[0.0, Vector3(30.5, 3.7, 121.0), Vector3(37, 1.2, 129.5)], [1.0, Vector3(31.4, 3.5, 122.2), Vector3(37, 1.2, 129.5)]], 0.6)


func _bones() -> Move:
	return Move.new([[0.0, _over(18, 98, 1.55), Vector3(6, 2.4, 98)], [1.0, _over(12.5, 98, 1.55), Vector3(0, 2.4, 98)]], 1.2)


func _skulls() -> Move:
	var bones := hollow.further.ossuary
	bones.times = 5
	bones._turned = 1.0
	observer.torch.light_energy = _torch_power * 0.3
	return Move.new([[0.0, _over(10.6, 97.75, 1.6), Vector3(8.9, 2.45, 96.4)], [1.0, _over(9.7, 97.75, 1.6), Vector3(8.0, 2.45, 96.4)]])


func _arena() -> Move:
	hollow.arena._seat()
	observer.torch.visible = false
	var f := hollow.arena._floor
	_light(f + Vector3(0, 5.5, 6.5), Color(0.92, 0.88, 0.82), 4.0, 10.0)
	_each = func(_x: float) -> void:
		for i in hollow.arena._lamps.size():
			hollow.arena._lamps[i].power = 0.7
	return Move.new([[0.0, _over(-20.0, -126.5, 1.9, 2.5), f + Vector3(0, 4.6, 0)], [1.0, _over(-20.0, -130.0, 1.9, 2.5), f + Vector3(0, 4.9, 0)]], 0.4)


func _giant() -> Move:
	var m := _arena()
	var f := hollow.arena._floor
	m.keys = [[0.0, f + Vector3(1.4, 1.5, 9.0), f + Vector3(0, 6.6, 0)], [1.0, f + Vector3(0.7, 1.7, 6.8), f + Vector3(0, 7.4, 0)]]
	return m


func _heads() -> Move:
	return Move.new([[0.0, _over(31.4, 94.4, 2.3), Vector3(35.2, 1.4, 98.6)], [1.0, _over(32.4, 94.0, 2.3), Vector3(35.2, 1.4, 98.6)]], 0.4)


func _ring() -> Move:
	observer.torch.visible = false
	return Move.new([[0.0, _over(-28.0, 98.6, 1.5), Vector3(-34, 2.3, 98)], [1.0, _over(-29.0, 98.4, 1.45), Vector3(-34, 2.3, 98)]])


func _well() -> Move:
	var eye := _over(-1.5, 69.0, 1.5)
	_each = func(_x: float) -> void: hollow.further.well._him.visible = false     # that is for whoever goes there
	return Move.new([[0.0, eye, Vector3(-5, 16, 61)], [1.0, eye, Vector3(-4.4, 34, 64)]])


func _mass() -> Move:
	director.feud.part_them()
	director.feud.start_over()
	var c: Creature = director.cast[Director.Part.MASS]
	var n := cave.layout.at("nest")
	c.place(n + Vector3(-1, 1.5, -4))
	observer.camera.position = n + Vector3(0, 1.5, 4.5)
	c.mind.command(n + Vector3(-1, 0, 6))
	c.nav.invalidate()
	_wait(2.0)
	var at := c.centre()
	var eye := _over(n.x + 0.5, n.z + 4.0, 1.5)
	var m := Move.new([[0.0, eye, at], [1.0, eye + Vector3(0.2, 0, 0.6), at]], 0.4)
	_each = func(_x: float) -> void:
		_light(eye + Vector3(1.5, 1.6, 0), Color(1.0, 0.70, 0.55), 3.0, 12.0)
		for k: Array in m.keys:
			k[2] = (k[2] as Vector3).lerp(c.centre(), 0.15)
	return m


## Nobody has stopped it, and neither of them has any interest in you.
func _feud() -> Move:
	var f := director.feud
	f._rng.seed = int(_args.get("seed", "3"))
	var at := cave.layout.at("nest")
	observer.camera.position = at + Vector3(2, 1.5, 7)
	director.calm()
	f.start_over()
	f.meet(Director.Part.MASS, at)
	var near := INF
	var who: BeastPlan
	for k in 320:
		_wait(0.25)
		near = INF
		for b in f.beasts:
			if b.act != BeastPlan.Do.DEAD and f.on() and f.foe.distance_to(b.eye()) < near:
				near = f.foe.distance_to(b.eye())
				who = b
		if near < 1.2:
			break
	var mid := (f.foe.centre() + who.eye()) * 0.5 if who else at
	print("feud: %.1f m apart, %v and %v" % [near, f.foe.centre() if f.foe else Vector3.ZERO, who.pos if who else Vector3.ZERO])
	var best := Vector3.BACK
	var room := 0.0
	for k in 16:      # from the side, where there is space to stand
		var d := Vector3(sin(TAU * k / 16.0), 0.12, cos(TAU * k / 16.0)).normalized()
		var across := 1.0 - absf(d.dot((who.eye() - f.foe.centre()).normalized())) if who else 1.0
		var r := minf(cave.trace(mid, d, 6.0, 0.3), 5.5) * (0.5 + across)
		if r > room:
			room = r
			best = d
	var eye := mid + best * minf(cave.trace(mid, best, 6.0, 0.3), 5.5)
	_light(eye + Vector3.UP * 1.0, Color(1.0, 0.62, 0.45), 7.0, 14.0)
	return Move.new([[0.0, eye, mid], [1.0, eye.lerp(mid, 0.1), mid]], 0.4)


## The name of it, on nothing.
func _title() -> Move:
	var over := CanvasLayer.new()
	over.layer = 50
	add_child(over)
	var black := ColorRect.new()
	black.color = Color.BLACK
	black.set_anchors_preset(Control.PRESET_FULL_RECT)
	over.add_child(black)
	var lines := []
	for q: Array in [["U N K N O W N", 92, -120.0, 0.8], ["The Hollow", 34, 10.0, 1.4], ["1 of 25 endings", 24, 130.0, 3.2]]:
		var l := Label.new()
		l.text = q[0]
		l.add_theme_font_size_override("font_size", q[1])
		l.add_theme_color_override("font_color", Hud.INK)
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.set_anchors_and_offsets_preset(Control.PRESET_HCENTER_WIDE)
		l.anchor_top = 0.5
		l.anchor_bottom = 0.5
		l.offset_top = q[2]
		l.modulate.a = 0.0
		over.add_child(l)
		lines.append([l, q[3]])
	_each = func(t: float) -> void:
		for q: Array in lines:
			q[0].modulate.a = smoothstep(q[1], q[1] + 1.2, t) * (1.0 - smoothstep(_long - 1.2, _long - 0.2, t))
	return _camp()
