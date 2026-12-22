extends Descent
## Somebody plays the whole thing. They follow the singing, as intended, and
## this prints what met them.
##   godot --headless --fixed-fps 60 --path . res://tools/walk.tscn -- end=kneel
## end=kneel|leave, notorch=1, run=1, seconds=<give up after>.
## still=<seconds> stops walking then, until something comes. With out=/tmp/x
## and a renderer it also saves a picture every `every` seconds.

const WAY := ["kink", "cathedral", "station", "nest", "maw"]

var _args := {}
var _step := 0
var _t := 0.0
var _said := ""
var _near := {}
var _stuck := 0.0
var _best := INF
var _taken := 0
var _times := 0
var _shots := 0
var _path := PackedVector3Array()


func _built() -> void:
	for a in OS.get_cmdline_user_args():
		if "=" in a:
			_args[a.get_slice("=", 0)] = a.substr(a.find("=") + 1)
	seed(int(_args.get("seed", "1")))
	process_priority = 100    # after everything that sets a volume
	_begin.call_deferred()


func _begin() -> void:
	super()
	if _args.has("notorch"):
		observer.torch.visible = false
	var from := cave.layout.at("camp")
	for r: String in WAY:
		_leg(from, cave.layout.at(r))
		from = cave.layout.at(r)
	_path.append(sanctum.threshold())
	_path.append(sanctum.threshold() + Vector3(0, 0, -24))


func _leg(from: Vector3, to: Vector3) -> void:
	_path.append_array(cave.layout.route(from, to).points)
	_path.append(to)


## Hear one part alone: solo=chant, solo=near (feet, breath, the bed of the
## cave) or solo=rest (all that has a place). blind=1 draws nothing, which makes
## a recording with --write-movie quick.
func _process(dt: float) -> void:
	super(dt)
	if _args.has("blind"):
		observer.camera.cull_mask = 0
	var solo: String = _args.get("solo", "")
	if solo.is_empty() or cave == null:
		return
	for part: Array in [["chant", chant], ["near", ambience], ["rest", acoustics]]:
		if part[0] != solo:
			for a in part[1].get_children():
				a.volume_db = -80.0


func note(what: String) -> void:
	print("%6.1f  %-10s %s" % [_t, _room, what])


func _physics_process(dt: float) -> void:
	super(dt)
	if cave == null or _path.is_empty():
		return
	_t += dt
	var eye := observer.camera.global_position
	if hud._line.text != _said:
		_said = hud._line.text
		note("says: " + _said)
	for part: int in director.cast:
		var c: Creature = director.cast[part]
		var d := c.distance_to(eye) if c.visible else 99.0
		var band := 0 if d > 25.0 else (1 if d > 10.0 else (2 if d > 3.0 else 3))
		if band != _near.get(part, 0):
			if band > _near.get(part, 0):
				note("%s at %.0f m%s" % [Director.Part.keys()[part], d, ", hunting" if director._angry[part] > 0 else ""])
			_near[part] = band
	if fmod(_t, 15.0) < dt:
		var hands := 0
		for o in vermin._all:
			hands += int(o.out)
		note("%.0f m from the singing, dread %.2f, %d hands, y %.1f" % [chant.away, director.dread, hands, eye.y])
	if _args.has("out") and fmod(_t, float(_args.get("every", "8"))) < dt:
		get_viewport().get_texture().get_image().save_jpg("%s_%02d.jpg" % [_args.out, _shots])
		_shots += 1
	_walk_on(dt, eye)
	if _t > float(_args.get("seconds", "420")):
		note("gave up at %v, step %d of %d" % [eye, _step, _path.size()])
		get_tree().quit(1)


func _walk_on(dt: float, eye: Vector3) -> void:
	observer.stick = Vector2.ZERO
	if not playing or _ending:
		return
	# Stand there and see what happens.
	if _args.has("still") and _deaths == 0 and _t > float(_args.still):
		return
	if finale and not chant.over and _step >= _path.size() - 1 and sanctum.open < 0.5:
		observer.yaw = lerp_angle(observer.yaw, 0.0, dt)
		return
	if chant.over and _silence > 11.0:
		if _args.get("end", "kneel") == "kneel":
			observer.crouching = true
			return
		if _step < _path.size():
			_best = INF
		_step = _path.size() - 2
		_path[_step] = sanctum.threshold() + Vector3(0, 0, 4)
	if _step >= _path.size():
		return
	var to := _path[_step] - eye
	to.y = 0.0
	if to.length() < 1.8:
		_next()
		return
	# After being taken, start again from the nearest place on the way.
	if _deaths != _taken:
		_taken = _deaths
		note("was taken, and is back")
		_best = INF
		for i in _path.size():
			if _path[i].distance_to(eye) < _path[_step].distance_to(eye):
				_step = i
				_best = INF
	# Round whatever is in the way.
	var dir := to.normalized()
	if cave.trace(eye - Vector3(0, 0.6, 0), dir, 1.4, 0.3) < minf(1.2, to.length() - 0.4):
		for k in range(1, 9):
			var a := 0.2 * k
			if cave.trace(eye - Vector3(0, 0.6, 0), dir.rotated(Vector3.UP, a), 1.4, 0.3) >= 1.2:
				dir = dir.rotated(Vector3.UP, a)
				break
			if cave.trace(eye - Vector3(0, 0.6, 0), dir.rotated(Vector3.UP, -a), 1.4, 0.3) >= 1.2:
				dir = dir.rotated(Vector3.UP, -a)
				break
	observer.yaw = lerp_angle(observer.yaw, atan2(-dir.x, -dir.z), 1.0 - exp(-4.0 * dt))
	observer.stick = Vector2(0, -1.0 if _args.has("run") else -0.9)
	if to.length() < _best - 0.3:
		_best = to.length()
		_stuck = 0.0
	_stuck += dt
	if _stuck > 6.0:
		note("no nearer: at %v on the way to %v (step %d of %d)" % [eye, _path[_step], _step, _path.size()])
		_times += 1
		_next()
		if _times > 5:
			get_tree().quit(1)


func _next() -> void:
	_step += 1
	_best = INF
	_stuck = 0.0


func _end(words: String, colour: Color, _time: float) -> void:
	if _ending:
		return
	_ending = true
	note("THE END: " + words)
	get_tree().quit()
