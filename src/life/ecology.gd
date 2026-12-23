class_name Ecology
extends Director
## The larger cave, and everybody who lives in it.
##
## Small things are common, middling things are met now and then, and the giants
## stay below unless there is a reason. Nobody here is sent at the player. They
## are where their own business has taken them, and this only decides when the
## player has seen enough of the cave to start meeting them.

## Who, how many, and the rooms that are theirs.
const RESIDENTS := [
	["upright", ["ribs", "names", "bellows"], 101],
	["upright", ["old camp", "sump", "drain"], 102],
	["upright", ["chasm", "fossil", "lair"], 103],
	["upright", ["chasm", "pasture", "diggings"], 104],
	["upright", ["roost", "fossil", "camp"], 105],
	["walker", ["ribs", "balcony", "bellows", "names"], 201],
	["walker", ["roost", "fossil", "chasm"], 202],
	["walker", ["station", "pasture", "lair"], 203],
	["burrower", ["diggings", "pasture"], 301],
	["burrower", ["lair", "diggings"], 302],
	["burrower", ["ribs"], 303],
]
const SKITTERS := ["names", "ribs", "office", "old camp", "drain", "fossil", "roost", "pasture", "diggings", "lair", "camp", "station", "chasm"]
const DRIFTERS := {"ribs": 3, "crystal": 2, "drain": 2, "chasm": 5, "roost": 3, "pasture": 6, "sump": 1}
const BURROWS := {"ribs": 1, "diggings": 4, "pasture": 2, "lair": 2, "roost": 1}
## Places surveyed before anything larger than a rat lets itself be seen.
const PATIENCE := {"upright": 5, "walker": 8, "burrower": 7}

var habits: Array[Habit] = []
var skitters := Skitters.new()
var drifters := Drifters.new()
var burrows := Burrows.new()
var explored := 0             ## set by the expedition
var seen_it := false          ## the first of the giants
var _quiet := 40.0            ## seconds until the giants may take an interest again
var _next_in := 0.0           ## seconds until anybody else may turn up
var _cross_in := 60.0
var _behind_in := 90.0
var _trace_in := 45.0
var _rumble_in := 0.0
var _count := 0
var _looked := Vector3.FORWARD
var _soil: CPUParticles3D
var _rng := RandomNumberGenerator.new()


func setup(p_stage: Descent) -> void:
	super(p_stage)
	_rng.seed = 5150
	Life.reset()
	var cave := stage.cave
	add_child(burrows)
	burrows.setup(cave, BURROWS)
	add_child(skitters)
	skitters.setup(cave, stage.acoustics, SKITTERS)
	add_child(drifters)
	drifters.setup(cave, stage.acoustics, DRIFTERS)
	for r: Array in RESIDENTS:
		var cfg := Census.identify(CreatureConfig.by_name(r[0]).sibling(r[2]), "%s %d" % [r[0], r[2]])
		var h := Habit.new()
		h.setup(self, r[0], stage.grow(cfg, cave.layout.at(r[1][0])), r[1], r[2])
		habits.append(h)
	_soil = CPUParticles3D.new()
	_soil.emitting = false
	_soil.one_shot = true
	_soil.explosiveness = 0.9
	_soil.amount = 14
	_soil.lifetime = 0.9
	_soil.direction = Vector3.UP
	_soil.spread = 50.0
	_soil.initial_velocity_min = 1.0
	_soil.initial_velocity_max = 3.0
	var clod := BoxMesh.new()
	clod.size = Vector3.ONE * 0.05
	_soil.mesh = clod
	_soil.scale_amount_min = 0.3
	var earth := StandardMaterial3D.new()
	earth.albedo_color = Color(0.13, 0.10, 0.07)
	_soil.material_override = earth
	add_child(_soil)


func allowed(h: Habit) -> bool:
	return not stage.finale and _next_in <= 0.0 and explored >= int(PATIENCE[h.kind])


## One of them has come within reach. Leave it at that for a while: the dry
## galleries are lonely, and the lower cave is not.
func arrived() -> void:
	_next_in = _rng.randf_range(70.0, 150.0) if stage.observer.camera.global_position.y > 24.0 else _rng.randf_range(15.0, 45.0)


## Only the giants are to be feared. Everybody else has other things to do.
func takes(c: Creature) -> bool:
	return cast.find_key(c) not in [null, Part.ATTEMPT]


func friend_of(h: Habit, room: int) -> Vector3:
	for o in habits:
		if o != h and o.on and o.kind == h.kind and stage.cave.layout.locate(o.body.centre()).room == room:
			return o.body.centre()
	return Vector3.INF


## Being walked over is worth it only if it is not a habit.
func may_cross() -> bool:
	if _cross_in > 0.0:
		return false
	_cross_in = _rng.randf_range(90.0, 180.0)
	return true


func throw_soil(at: Vector3) -> void:
	if at.distance_to(stage.acoustics.ear) > 26.0:
		return
	_soil.global_position = at
	_soil.restart()
	stage.acoustics.play("pebbles" if _rng.randf() < 0.4 else "scrape", at, -15.0, _rng.randf_range(0.6, 0.85))


func enter_room(room: String) -> void:
	match room:
		"balcony", "chasm", "pasture":
			if not seen_it and (explored >= 3 or room != "balcony"):
				_first_sight(room)
		_:
			super(room)


## The first of the large ones is seen from above, crossing the floor of the
## void on its way to the singing. It does not know anybody is there.
func _first_sight(from: String) -> void:
	seen_it = true
	_quiet = 150.0
	var start: String = {"balcony": "pasture", "chasm": "lair"}.get(from, "chasm")
	_fetch(Part.LONG, stage.cave.layout.at(start))
	send(Part.LONG, ([Vector3(-2.5, 8.6, 84.5)] if from == "balcony" else []) + ["lair", "cathedral", "nest", "maw"])
	stage.ambience.something()


func _fetch(part: Part, at: Vector3) -> void:
	var cfg: CreatureConfig = cast[part].cfg
	stage.ungrow(cast[part])
	cast[part] = stage.grow(cfg, at)


func tick(dt: float) -> void:
	super(dt)
	_count += 1
	var cam := stage.observer.camera
	var eye := cam.global_position
	_looked = -cam.global_basis.z
	_quiet -= dt
	_next_in -= dt
	_cross_in -= dt
	if _count % 6 == 0:
		_take_note()
	_giants_shake(dt)
	for h in habits:
		h.tick(dt, eye, _looked)
	skitters.visible = not stage.finale
	drifters.visible = not stage.finale
	if _count % 20 == 0:
		burrows.visible = not stage.finale and burrows.nearest(eye, 40.0) != null
	if not stage.finale:
		skitters.tick(dt, eye, _looked, stage.observer.torch)
		drifters.tick(dt, eye, stage.observer.torch)
	_come_up_behind(dt, eye)
	_leave_a_trace(dt, eye)


func _take_note() -> void:
	Life.beings.clear()
	for h in habits:
		if h.on and not (h.kind == "burrower" and (h.body as BurrowPlan).under):
			Life.note(h.kind, h.body.centre(), 1.0, h.body)
	for part: int in cast:
		var c: Creature = cast[part]
		if c.visible and part != Part.CHOIR:
			var at := c.centre()
			if c is SpinePlan:
				# Thirty metres of it. What matters is the part nearest you.
				for i in range(0, c.p.size(), 5):
					Life.note("giant", c.p[i], 3.0, c)
				continue
			Life.note("giant" if part == Part.MASS else "crawler", at, 3.0 if part == Part.MASS else 2.2, c)


## The ground knows about them before anyone sees them.
func _giants_shake(dt: float) -> void:
	_rumble_in -= dt
	if _rumble_in > 0.0:
		return
	_rumble_in = 1.4
	for part: int in [Part.LONG, Part.MASS]:
		var c: Creature = cast[part]
		if not c.visible or c.mind.drive < 0.2:
			continue
		var at: Vector3 = c.p[0] if c is SpinePlan else c.centre()
		Life.shake(at, 20.0 if part == Part.LONG else 24.0)
		var d := at.distance_to(stage.acoustics.ear)
		if d < 30.0 and _rng.randf() < 0.45:
			var over := stage.acoustics.ear + Vector3(_rng.randfn() * 3.0, 0, _rng.randfn() * 3.0)
			if stage.cave.dist(over) > 0.3:
				stage.debris.fall(over + Vector3.UP * stage.cave.trace(over, Vector3.UP, 30.0), 0.3)


## Rarely, the ground opens where you have just been.
func _come_up_behind(dt: float, eye: Vector3) -> void:
	var room := stage.cave.layout.locate(eye).room
	if room < 0 or stage.finale:
		return
	_behind_in -= dt
	if _behind_in > 0.0:
		return
	for h in habits:
		if h.kind != "burrower" or h.on or h.held or not room in h.range_rooms or not allowed(h):
			continue
		_behind_in = 8.0
		var at := eye - Vector3(_looked.x, 0, _looked.z).normalized() * _rng.randf_range(4.0, 6.5)
		if stage.cave.dist(at) < 0.8 or stage.over_a_drop(at) or not stage.cave.sees(eye, at):
			return
		var hole := burrows.open(at)
		if hole:
			_behind_in = _rng.randf_range(200.0, 400.0)
			h.come_up(hole)
		return


## Someone is always about, one passage along.
func _leave_a_trace(dt: float, eye: Vector3) -> void:
	_trace_in -= dt
	if _trace_in > 0.0 or stage.finale:
		return
	_trace_in = _rng.randf_range(30.0, 85.0)
	var best: Habit = null
	var near := 60.0
	for h in habits:
		var d := h.where().distance_to(eye)
		if not h.on and d < near and d > 12.0:
			near = d
			best = h
	if best == null:
		return
	var at := best.where()
	var a := stage.acoustics
	match best.kind:
		"upright":
			for k in _rng.randi_range(3, 7):
				a.play_in(k * 0.62, "palm", at + Vector3(k * 0.4, -1, 0), -6.0, 0.85)
		"walker":
			at += Vector3.UP * stage.cave.trace(at, Vector3.UP, 20.0)
			for k in 3:
				a.play_in(k * 1.3, "scrape", at, -5.0, 0.7)
			a.play_in(4.2, "pebbles", at, -8.0)
		_:
			for k in 5:
				a.play_in(k * 0.55, "scrape", at, -5.0, 0.55)


## The giants keep to the deep end, and lose interest for a long time.
func _provoked(part: int, c: Creature, d: float, eye: Vector3) -> bool:
	if part != Part.ATTEMPT and _quiet > 0.0:
		return false
	var yes := super(part, c, d, eye)
	if yes and part != Part.ATTEMPT:
		_quiet = _rng.randf_range(120.0, 240.0)
	return yes


func calm() -> void:
	super()
	_quiet = 120.0


## Bring one here to be looked at, or measured.
func summon(kind: String, at: Vector3) -> Vector3:
	match kind:
		"skitter":
			return skitters.summon(at)
		"drifter":
			drifters.summon(at)
			return at
	for h in habits:
		if h.kind != kind or h.held:
			continue
		h.held = true
		h.room = stage.cave.layout.locate(at).room
		if kind == "burrower":
			var hole := burrows.nearest(at, 14.0)
			h.come_up(hole if hole else burrows.open(at))
		else:
			h.enter(h._perch(h.room) if kind == "walker" else h._wall_spot(h.room))
		return h.body.centre()
	return at
