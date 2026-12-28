class_name Further
extends Node3D
## What has been built: the other department, all of it, and whatever is fitted on
## both sides. The pens, the hoist, sorting, the press, the store, assembly,
## inspection, dispatch, and the ones nobody has signed for.
##
## It also knows about the ones who are nailed up, what gets written on the wall
## for you, and what happens if you only stand there with the light off.

const DARK := 25.0            ## seconds without a light

## What the wall past the door says about how it went last time.
const REMARKS := {
	"kneel": "YOU KNELT", "leave": "YOU DID NOT LEAVE", "queue": "YOU WAITED YOUR TURN", "ledge": "THE LOAD ARRIVED", "fire": "WARM ENOUGH",
	"heart": "KEEP BEATING", "measured": "WITHIN TOLERANCE", "tent": "WHICH ONE GOT UP",
	"mill": "MIND THE STEP", "cage": "IT WAS NOT LOCKED", "held": "THEY REMEMBER YOUR HANDS", "heads": "THERE IS ANOTHER ON TOP",
	"niche": "SOMEBODY IS IN YOUR PLACE", "ritual": "TWELVE", "pattern": "PATTERN PATTERN PATTERN", "small": "MIND YOUR HEAD",
	"up": "LOOK DOWN", "copy": "HOW IS THE OTHER ONE", "original": "THE OTHER ONE SAYS HELLO", "dark": "LEAVE IT ON", "last": "AGAIN",
	"shift": "SAME TIME TOMORROW", "tool": "GOOD WORK LAST NIGHT", "stoppage": "NO STOPPAGES TODAY", "dispatch": "RETURNED TO SENDER",
}

var stage: Descent
var cells := Cells.new()
var heap := Heap.new()
var mill := Mill.new()
var ossuary := Ossuary.new()
var rites := Rites.new()
var well := Well.new()
var taper := Taper.new()
var twin := Twin.new()
var bleeding := Bleeding.new()
var engine := EngineRoom.new()
var dispatch := Dispatch.new()
var rejects := Rejects.new()
var fittings := Fittings.new()
var hatches := Hatches.new()
var freight := Freight.new()
var expected := Expected.new()
var sorters := Sorters.new()
var organs := Organs.new()
var _walls: Array[Props] = [null, null]    ## past the left door, and past the right
var _last := ""
var _took := -1               ## which door it was the time before
var _taking := -1
var _dark := 0.0
var _gone := false


func setup(p_stage: Descent, rite: Litany) -> void:
	stage = p_stage
	for n: Node3D in [cells, heap, mill, ossuary, rites, well, taper, twin]:
		add_child(n)
	cells.setup(stage)
	heap.setup(stage, rite)
	for n: Node3D in [mill, ossuary, rites, well, taper, twin]:
		n.setup(stage)
	for n: Node3D in [bleeding, engine, dispatch, rejects, fittings, hatches, freight, sorters, organs]:
		add_child(n)
		n.setup(stage)
	add_child(expected)
	expected.setup(stage, self)
	_nail_them_up()
	remark("")


## You are somewhere out here, and it has its own ideas about how you feel.
func within() -> bool:
	var p := stage.observer.feet()
	return p.z > 28.5 and p.x > -44.0 and p.x < 47.0 or dispatch.here(p) or bleeding.here(p)


func busy() -> bool:
	return cells._hold >= 0.0 or cells._in > 0.6 or mill.on or rites.busy() or well.busy() or taper.busy() or twin.busy() or ossuary._stood > 1.0 or bleeding.busy() or engine.busy()


func tick(dt: float) -> void:
	var far := stage.observer.feet().z > 26.5
	if within():
		stage.observer.fear = move_toward(stage.observer.fear, 0.0, dt * 0.6)
	for n: Node3D in [cells, heap, mill, ossuary, rites, well, taper, twin]:
		if n != cells and n != heap:
			n.visible = far or n == well
		if far or n == mill or n == well or n == cells or n == rites and rites.ride.on:
			n.tick(dt)
	for n: Node3D in [bleeding, engine, dispatch, hatches, freight, sorters, organs]:
		n.tick(dt)
	expected.tick(dt)
	stage.observer.fear = maxf(stage.observer.fear, maxf(maxf(rites.fear, well.fear), maxf(maxf(taper.fear, twin.fear), dispatch.fear))) if far else stage.observer.fear
	_sit_in_the_dark(dt)
	for side in 2:
		if stage.observer.feet().distance_to(stage.cave.layout.at(["left", "right"][side])) < 3.0:
			_taking = side


## Nothing comes. That is the worst of it.
func _sit_in_the_dark(dt: float) -> void:
	var o := stage.observer
	if o.torch.visible or stage.hollow.busy() or stage.finale or stage.hollow.wrong > 0 or _gone or o.camera.global_position.distance_to(stage.cave.layout.at("camp")) < 8.0:
		if _dark > 6.0 and not _gone:
			stage.hud.dim(0.0)
		_dark = 0.0
		return
	var before := _dark
	_dark += dt
	stage.hollow.dark = maxf(stage.hollow.dark, smoothstep(6.0, DARK, _dark))
	for k: float in [9.0, 13.0, 16.0, 18.5, 20.5, 22.0, 23.0, 24.0]:
		if before < k and _dark >= k:
			# It is keeping time with you.
			var a := k * 2.4
			stage.acoustics.play("boot", o.feet() + Vector3(sin(a), 0.1, cos(a)) * lerpf(9.0, 0.7, (k - 9.0) / 15.0), lerpf(-20.0, -13.0, (k - 9.0) / 15.0), 0.7)
	if _dark > DARK:
		_gone = true
		stage.finish("dark", Color.BLACK, 0.5)


func forget() -> void:
	_took = _taking if _taking >= 0 else _took
	_taking = -1
	_dark = 0.0
	_gone = false
	for n: Node3D in [cells, heap, mill, ossuary, rites, well, taper, twin, bleeding, engine, dispatch, expected]:
		n.forget()


## For the next time round.
func remark(last: String) -> void:
	_last = last
	for side in 2:
		_write(side)


## Whichever door it was, somebody had time to write it up.
func _write(side: int) -> void:
	if _walls[side]:
		_walls[side].free()
	var p := Props.new()
	add_child(p)
	_walls[side] = p
	p.setup(stage.cave, stage.acoustics)
	var way: String = ["LEFT", "RIGHT"][side]
	var line := "YOU WENT " + way
	if _took == side:
		line = way + " AGAIN"
	elif _took >= 0:
		line = way + " THIS TIME"
	var office := stage.camp as FirstRoom
	if _took >= 0 and office and office.minded != 0:
		line += "\n" + ("THANK YOU" if office.minded > 0 else "WE DID SUGGEST THE OTHER ONE")
	if _last != "":
		line += "\n" + str(REMARKS[_last])
	p.writing(stage.cave.layout.at(["left", "right"][side]) + Vector3.UP * [1.25, 0.45][side], [Vector3(0.80, 0, -0.60), Vector3(-0.2, 0, -0.98)][side], line, 0.30, Color(0.42, 0.02, 0.012))
	_stand_out(p)


## The wall is not flat, and every word of it is wanted.
func _stand_out(p: Props) -> void:
	var l := p.get_child(-1) as Label3D
	var lines := l.text.split("\n")
	var longest := 0
	for t in lines:
		longest = maxi(longest, t.length())
	var half := Vector2(longest * 0.105, lines.size() * 0.20)
	for _again in 2:
		# Along the wall first, and then clear of whatever sticks out of it.
		var out := l.basis.z.normalized()
		var from := l.position + out * 0.9
		var ends: Array[float] = []
		for side: float in [-1.0, 1.0]:
			var end := from + l.basis.x.normalized() * half.x * 0.85 * side
			ends.append(stage.cave.trace(end, -out, 2.5))
		l.rotate_y(clampf(atan2(ends[1] - ends[0], half.x * 1.7), -0.5, 0.5))
	var away := l.basis.z.normalized()
	var least := 1.0
	for x in range(-6, 7):
		for y in range(-3, 4):
			least = minf(least, stage.cave.trace(l.position + away * 1.0 + l.basis * Vector3(half.x * x / 6.0, half.y * y / 3.0, 0), -away, 1.6))
	l.position += away * (1.0 - least + 0.12)


## All along the way, at about the height they would be if they were standing.
func _nail_them_up() -> void:
	var cave := stage.cave
	var l := cave.layout
	var r := RandomNumberGenerator.new()
	r.seed = 4
	var who := {"nail_a": [] as Array[Transform3D], "nail_b": [] as Array[Transform3D], "nail_c": [] as Array[Transform3D]}
	var spots: Array[Vector3] = []
	var most := 18 if Quality.lite() else 30
	var tries := 0
	while spots.size() < most and tries < 900:
		tries += 1
		var from: Vector3
		if r.randf() < 0.55:
			var t: CaveLayout.Tunnel = l.tunnels[r.randi() % l.tunnels.size()]
			from = t.from.lerp(t.to, r.randf_range(0.15, 0.85))
		else:
			var room: CaveLayout.Room = l.rooms[r.randi() % l.rooms.size()]
			from = room.stand
		if from.distance_to(l.at("camp")) < 13.0 or from.distance_to(l.at("left")) < 4.0 or from.distance_to(l.at("right")) < 4.0 or Ossuary.AT - 5.0 < from.z and from.x > -28.0 and from.x < 30.0 or cells.here(from) or taper.here(from) or twin.here(from) or cave.layout.indoors(from):
			continue
		if cave.dist(from) < 0.4:
			continue
		var a := r.randf() * TAU
		var dir := Vector3(sin(a), 0, cos(a))
		var down := cave.trace(from, Vector3.DOWN, 6.0)
		from.y += r.randf_range(1.45, 1.9) - down
		var d := cave.trace(from, dir, 16.0)
		if d > 15.0 or d < 0.5:
			continue
		var p := from + dir * d
		var s := cave.probe(p - dir * 0.2)
		var n := Vector3(s.x, s.y, s.z)
		var flat := Vector3(n.x, 0, n.z).normalized()
		if absf(n.y) > 0.32 or n.dot(-dir) < 0.6 or spots.any(func(q: Vector3) -> bool: return q.distance_to(p) < 5.0):
			continue
		# The wall has to be there from the hands to the feet.
		var side := Vector3.UP.cross(flat)
		var ok := true
		for q: Vector2 in [Vector2(0.5, 0.3), Vector2(-0.5, 0.3), Vector2(0, -0.8), Vector2(0, 0.5)]:
			var at := p + side * q.x + Vector3.UP * q.y + flat * 0.6
			var there := cave.trace(at, -flat, 2.0)
			ok = ok and there > 0.35 and there < 0.95
		if not ok:
			continue
		spots.append(p)
		who[["nail_a", "nail_a", "nail_b", "nail_c"][r.randi() % 4]].append(Transform3D(Basis(side, Vector3.UP, flat), p + flat * 0.10))
	var skin := Flock.body()
	skin.set_shader_parameter("gore", 1.0)
	for pose: String in who:
		if not who[pose].is_empty():
			Flock.of(stage, self, BodyForge.who(pose), skin, who[pose], 7.0, 34.0, 0.07, 6.0)
