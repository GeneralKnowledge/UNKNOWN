extends Descent
## Somebody plays the whole thing. They follow the singing, as intended, and
## this prints what met them.
##   godot --headless --fixed-fps 60 --path . res://tools/walk.tscn -- end=kneel
## deep=1 plays the long way: every station, a rope, two climbs. from=<room>
## starts part of the way through it.
## end=kneel|leave, or one of TURNS below, notorch=1, run=1, seconds=<give up after>.
## still=<seconds> stops walking then, until something comes. With out=/tmp/x
## and a renderer it also saves a picture every `every` seconds.

## The long way. "!" is a drop to be climbed, from the end it is reached at.
const LONG_WAY := ["mouth", "names", "bellows", "ribs", "balcony", "ribs", "names", "office", "crystal", "office", "brink", "!brink", "wade", "sump", "old camp",
		"sump", "drain", "!drain", "pasture", "diggings", "lair", "chasm", "fossil", "roost", "fossil", "chasm", "lair", "cathedral", "nest", "maw"]
## The other ends, and how to come by them: from which place, and what way on.
const TURNS := {
	"queue": ["", ["left", "kink", "west", "shaft", "gut", "vigil"]],
	"heart": ["", ["left", "kink", "west", "shaft", "gut", "ford"]],
	"fire": ["pyre", []],
	"ledge": ["well", []],
	"company": ["", []],
	"tent": ["", ["left"]],
	"hole": ["", []],
	"red": ["", ["left", "kink", "west", "shaft", "gut", "ford"]],
	"blue": ["", ["left", "kink", "west", "shaft", "gut", "ford"]],
	"hand": ["", ["left", "kink", "east", "cathedral"]],
	"mill": ["", ["right", "elbow", "well", "yard", "gate", "cells"]],
	"cage": ["cells", []], "held": ["cells", []], "heads": ["cells", []], "nails": ["cells", []],
	"niche": ["ossuary", []], "round": ["ossuary", []], "tour": ["ossuary", []],
	"ritual": ["rites", []], "pattern": ["rites", []], "small": ["rites", []],
	"up": ["well", []], "copy": ["twin", []], "original": ["twin", []],
	"dark": ["", ["left", "kink", "east", "cathedral"]], "last": ["", []], "twice": ["", []],
}
const WAY := ["left", "kink", "east", "cathedral", "station", "nest", "maw"]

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
var _do := {}                 ## step -> what to do on getting there
var _planned := []
var _met := {}


func _init() -> void:
	deep = "deep=1" in OS.get_cmdline_user_args()


func _built() -> void:
	for a in OS.get_cmdline_user_args():
		if "=" in a:
			_args[a.get_slice("=", 0)] = a.substr(a.find("=") + 1)
	seed(int(_args.get("seed", "1")))
	process_priority = 100    # after everything that sets a volume
	for p in hollow.lines:
		p.own_time = true
	_begin.call_deferred()


func _begin() -> void:
	super()
	if _args.has("notorch"):
		observer.torch.visible = false
	var from := cave.layout.at("camp")
	if deep:
		from = _plan_long_way()
	if not deep:
		# Round the hole, not through it.
		var ways: Array = TURNS[_args.end][1] if TURNS.has(_args.get("end")) else WAY
		if not ways.is_empty():
			var door := camp.centre + Vector3(-FirstRoom.DOOR if ways[0] == "left" else FirstRoom.DOOR, 0, -2.6)
			_path.append(door)
			from = door
	for r: String in (TURNS[_args.end][1] if TURNS.has(_args.get("end")) else WAY) if not deep else []:
		_leg(from, cave.layout.at(r))
		from = cave.layout.at(r)
	if _args.has("path"):
		print(_path)
	if TURNS.has(_args.get("end")):
		_take_a_turn()
		return
	_path.append(sanctum.threshold())
	_path.append(sanctum.threshold() + Vector3(0, 0, -24))


func _take_a_turn() -> void:
	for p in hollow.lines:
		p.joined.connect(func() -> void: note("in the line, %.0f m to go" % (p.edge - p.nearest(observer.camera.global_position))))
		p.released.connect(func() -> void: note("out of the line"))
	hollow.river.swept.connect(func() -> void: note("under the rock"))
	hollow.grasp.let_go.connect(func() -> void: note("let go"))
	match _args.end:
		"queue": _path.append(hollow.lines[0].at(hollow.lines[0].gate + 3.0))
		"heart":
			for z in range(-70, -112, -6):
				_path.append(River.middle(z))
		"tent":
			hollow.begin_again(true)
			_path = PackedVector3Array([camp.centre + Vector3(-FirstRoom.DOOR, 0, -2.6), cave.layout.at("left")])
			_path.append(cave.layout.at("camp") + Vector3(-4.6, 0, -0.5))
		"red", "blue": _path.append_array([Vector3(-21.5, 1, -90), Vector3(-21, 1, -100), Vector3(-21, 1, -110), cave.layout.at("arena"), cave.layout.at("arena") + Vector3(4.0 if _args.end == "red" else -4.0, 0, -1)])
		"hole":
			_path = PackedVector3Array([camp.hole(), camp.hole()])
		"mill": _on([[34, 88], [31, 92], [30.5, 100], [32.5, 106], [34, 119]])
		"dark": observer.torch.visible = false
		"last":
			Endings.found()
			for key: String in Endings.ALL:
				if key != "last":
					Endings._found[key] = true
			Endings._found.erase("last")
			_path = PackedVector3Array([camp.hole(), camp.hole()])
		"twice":
			hollow._drops = 1
			_path = PackedVector3Array([camp.hole(), camp.hole()])
		"company": _path.append(cave.layout.at("camp"))
		"hand": _path.append(cave.layout.at("cathedral") + Vector3(float(_args.get("x", "4")), 0, float(_args.get("z", "3"))))
	var from: String = TURNS[_args.end][0]
	if from != "":
		while not playing:
			await get_tree().process_frame
		await hollow.move(from, 0.5)
		note("put down in " + from)
		if _after():
			return
		var line := hollow.lines[1 if from == "loft" else 2]
		_path.append(line.at(line.gate + 3.0))
		_path.append(line.at(line.gate + 6.0))


func _on(all: Array) -> void:
	for q: Array in all:
		_path.append(Vector3(q[0], 1.0, q[1]))


## What to do in each of the further places. False: it is one of the others.
func _after() -> bool:
	_near_enough = 0.45
	var f := hollow.further
	match _args.end:
		"cage": _on([[34, 60], [34, 80.32], [31.7, 80.32]])
		"held": _on([[34, 50], [36.5, 52]])
		"heads":
			_on([[34, 88], [31, 92]])
			for k in [1.0, 4.0]:
				_path.append(f.heap.line.at(f.heap.line.gate + k))
		"nails": _path.append_array([Vector3(34, 1, 88), Vector3(31, 1, 92), f.heap._nails_at])
		"niche": _on([[14.7, 98], [14.7, 95.9]])
		"round", "tour": _on([[-24, 98]])
		"ritual": _path.append_array([Vector3(-30.5, 1, 92.6), Vector3(-35.4, 1, 92.4), f.rites._place])
		"pattern": _on([[-34, 98]])
		"small": _on([[-31, 93], [-36, 92.6], [-36, 82], [-36, 70.5]])
		"up": _on([[-4, 66]])
		"copy": _on([[-1.0, 122], [5.5, 122]])
		"original": _on([[-2, 121]])
		_: return false
	return true


var _near_enough := 1.8


func arrived(place: String) -> void:
	super(place)
	note("woke in " + place)
	_path.resize(_step)


func _plan_long_way() -> Vector3:
	var start: String = _args.get("from", "mouth")
	var from := cave.layout.at(start)
	if start != "mouth":
		observer.stand_at(from, 0.0)
	for r: String in LONG_WAY.slice(LONG_WAY.find(start)):
		if r[0] == "!":
			for d in cave.layout.pitches:
				if d.name == r.substr(1):
					_leg(from, d.top)
					_do[_path.size() - 1] = _use_rope.bind(d)
					from = d.bottom
			continue
		var at := cave.layout.at(r)
		_leg(from, at)
		from = at
		if r in _planned or not Expedition.STATIONS.has(r):
			continue
		_planned.append(r)
		_path.append(trip._poles[r])
		_do[_path.size() - 1] = _work_here.bind(r)
		for f: Array in trip._finds:
			if Expedition.FINDS[f[1]][0] == r:
				_path.append(f[0])
				_do[_path.size() - 1] = use
		if trip._coils.get(r):
			_path.append(trip._coils[r].position)
			_do[_path.size() - 1] = use
		_path.append(at)
	return from


func _work_here(r: String) -> void:
	if not r in trip.done:
		use()
	if not r in trip.done:
		note("could not survey " + r)
	var about := {}
	for h: Habit in (director as Ecology).habits:
		if h.on:
			about[h.kind] = about.get(h.kind, 0) + 1
	note("%d stations, %d finds, %d ways on, about: %s" % [trip.done.size(), trip.found.size(), trip.leads(), about])


func _use_rope(d: CaveLayout.Pitch) -> void:
	if not d.rigged:
		use()
	use()
	note("on the rope: %s" % (observer.rope != null))


func _leg(from: Vector3, to: Vector3) -> void:
	_path.append_array(cave.layout.route(from, to).points)
	_path.append(to)


## log=<file> writes down every sound that is playing, twenty times a second, as
## a browser would play it. tools/mixdown.py makes a recording out of that.
var _log: FileAccess
var _log_in := 0.0
var _began := {}              ## player -> [file, where it had got to]

func _write_down(dt: float) -> void:
	_log_in -= dt
	if _log_in > 0.0:
		return
	_log_in += 0.05
	if _log == null:
		_log = FileAccess.open(_args.log, FileAccess.WRITE)
	for part: Array in [["chant", chant], ["chant", rite], ["bed", ambience], ["place", acoustics]]:
		for a: Node in part[1].get_children():
			if not (a is AudioStreamPlayer or a is AudioStreamPlayer3D) or not a.playing:
				_began.erase(a)
				continue
			var db: float = a.volume_db
			var far := 0.0
			if a is AudioStreamPlayer3D:
				far = observer.camera.global_position.distance_to(a.global_position)
				if a.attenuation_model != AudioStreamPlayer3D.ATTENUATION_DISABLED:
					db -= 20.0 * log(maxf(far / a.unit_size, 0.001)) / log(10.0)
				db = minf(db, a.max_db)
			var file: String = a.stream.resource_path.get_file().get_basename()
			var at: float = a.get_playback_position()
			var again: bool = not _began.has(a) or _began[a][0] != file or at < _began[a][1] - 0.02
			_began[a] = [file, at]
			_log.store_line("%.2f %d %s %s %.1f %.3f %.2f %.1f %d" % [_t, a.get_instance_id(), part[0], file, db, a.pitch_scale, at, far, int(again)])


## Hear one part alone: solo=chant, solo=near (feet, breath, the bed of the
## cave) or solo=rest (all that has a place). blind=1 draws nothing, which makes
## a recording with --write-movie quick.
func _process(dt: float) -> void:
	super(dt)
	if _args.has("log") and cave:
		_write_down(dt)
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
	for h: Habit in (director as Ecology).habits if deep else []:
		if not h.on:
			_met.erase(h)
			continue
		var d := h.body.distance_to(eye)
		var what := "%s %s" % [Habit.Act.keys()[h.act], "near" if d < 8.0 else "far"]
		if _met.get(h, "") != what and d < 24.0:
			if cave.sees(eye, h.body.eye()):
				note("%s at %.0f m: %s" % [h.kind, d, Habit.Act.keys()[h.act]])
			_met[h] = what
	if fmod(_t, 15.0) < dt:
		var hands := 0
		for o in vermin._all:
			hands += int(o.out)
		note("%.0f m from the singing, dread %.2f, %d hands, y %.1f" % [chant.away, director.dread, hands, eye.y])
	if _args.has("out") and fmod(_t, float(_args.get("every", "8"))) < dt:
		get_viewport().get_texture().get_image().save_jpg("%s_%02d.jpg" % [_args.out, _shots])
		_shots += 1
	_walk_on(dt, eye)
	if _t > float(_args.get("seconds", "1500" if deep else "420")):
		note("gave up at %v, step %d of %d" % [eye, _step, _path.size()])
		get_tree().quit(1)


func _walk_on(dt: float, eye: Vector3) -> void:
	observer.stick = Vector2.ZERO
	if not playing or _ending:
		return
	if _args.get("end") == "up" and _step >= _path.size():
		observer.pitch = 1.2
	if _args.get("end") == "tour" and hollow.further.ossuary.times == 1 and _path.size() == 1:
		note("round once, and turns back")
		_path.clear()
		_near_enough = 1.4
		_on([[8, 98], [-24, 98], [-33, 92.5], [-20, 82], [-4, 66]])
		_leg(cave.layout.at("well"), cave.layout.at("elbow"))
		_leg(cave.layout.at("elbow"), cave.layout.at("right"))
		_step = 0
		_best = INF
	if _args.get("end") == "company":
		observer.yaw += dt * 0.3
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
	if observer.rope:
		observer.stick = Vector2(0, -1)
		return
	var to := _path[_step] - eye
	to.y = 0.0
	if to.length() < (1.5 if _do.has(_step) else _near_enough):
		if _do.has(_step):
			_do[_step].call()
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
	if _stuck > 6.0 and _args.get("end") != "round":
		note("no nearer: at %v on the way to %v (step %d of %d)" % [eye, _path[_step], _step, _path.size()])
		_times += 1
		_next()
		if _times > 5:
			get_tree().quit(1)


func _next() -> void:
	_step += 1
	_best = INF
	_stuck = 0.0


func finish(key: String, _colour: Color, _time: float, _passed := false) -> void:
	if _ending:
		return
	_ending = true
	note("THE END: " + Endings.ALL[key])
	get_tree().quit()
