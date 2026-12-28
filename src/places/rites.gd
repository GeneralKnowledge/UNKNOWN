class_name Rites
extends Node3D
## Assembly. Twelve places at a round table, and one of them is the way in. What
## has been sorted, measured and washed is put together here, in the order it says
## on the drawing. Then it is somebody, or it is whatever was asked for.

const AT := Vector3(-34, 1, 98)
const RING := 3.5
const PLACES := 12
const GAP := 7                ## which place is nobody's
const WAY_IN := 3             ## and which is left open
const NEXT := Vector3(-3.9, 0, 3.9)       ## a table on wheels, from the middle
const MIDDLE := 1.45

var stage: Descent
var fear := 0.0
var _floor := 0.0
var _place := Vector3.ZERO
var _knelt := 0.0
var _seen := -1.0             ## seconds you have been in the middle of it
var _glass := ColorRect.new()
var _pattern := ShaderMaterial.new()
var _robes: Array[ShaderMaterial] = []
var _done := false
var _lain := 0.0
var ride := Ride.new()
var staff: Array[Flock] = []


func setup(p_stage: Descent) -> void:
	stage = p_stage
	_floor = AT.y - stage.cave.trace(AT, Vector3.DOWN, 9.0)
	var mid := Vector3(AT.x, _floor, AT.z)
	var sides := [[] as Array[Transform3D], [] as Array[Transform3D]]
	var r := RandomNumberGenerator.new()
	r.seed = 12
	for i in PLACES:
		var a := TAU * i / PLACES
		var out := Vector3(sin(a), 0, cos(a))
		var p := _down(mid + out * RING)
		if i == GAP:
			_place = p
			var l := Flock.label("%d" % PLACES, 0.26, Transform3D(Basis(Vector3.UP, a) * Basis(Vector3.RIGHT, -PI / 2), _down(mid + out * (RING - 0.75)) + Vector3.UP * 0.03))
			add_child(l)
			continue
		if i != WAY_IN:
			sides[1].append(Transform3D(Basis(Vector3.UP, a + PI), p))
	# And everybody who could not get a place.
	for i in 46:
		var a := r.randf() * TAU
		var p := mid + Vector3(sin(a), 0, cos(a)) * r.randf_range(6.0, 8.6)
		if (p - mid - NEXT).length() < 2.2 or stage.cave.dist(p + Vector3.UP) < 0.55 or (p - mid).normalized().dot(Vector3(1, 0, 0)) > 0.90 or absf(p.x + 36.0) < 1.6 and p.z < 95.0 or (p - mid).normalized().dot(Vector3(0.68, 0, -0.73)) > 0.92:
			continue
		sides[i % 2].append(Transform3D(Basis(Vector3.UP, a + PI + r.randfn() * 0.15), _down(p)))
	for side in 2:
		var m := Flock.cloth(-1.0 if side == 0 else 1.0)
		m.set_shader_parameter("fervour", 1.3)
		_robes.append(m)
		staff.append(Flock.of(stage, self, MeshForge.pilgrim(side == 1), m, sides[side], 7.0, 34.0, 0.06))
	_table(mid)
	# It comes from above.
	var hung: Array[Transform3D] = []
	var ropes: Array[Transform3D] = []
	for i in 7:
		var a := TAU * i / 7.0 + 0.2
		var p := mid + Vector3(sin(a), 0, cos(a)) * 1.7 + Vector3.UP * (4.5 + 0.7 * sin(i * 2.4))
		hung.append(Transform3D(Basis(Vector3.UP, a + PI), p))
		ropes.append(Transform3D(Basis.IDENTITY, p))
		stage.gore._drips.append([p + Vector3.DOWN * 1.9, mid + Vector3(sin(a) * 1.7, 0.1, cos(a) * 1.7), r.randf()])
	Flock.of(stage, self, BodyForge.who("hung"), Flock.body("swings"), hung, 9.0, 34.0)
	var cord := Tissue.material("prop")
	cord.set_shader_parameter("paint", Color(0.16, 0.12, 0.08))
	Flock.of(stage, self, Flock.boxes([[Vector3(0, 3.0, 0), Vector3(0.03, 6.0, 0.03)]]), cord, ropes, 99.0, 34.0, 0.0)
	stage.gore.spill(mid, 5.0)
	for side: float in [-1.0, 1.0]:
		var l := Lamp.make(Lamp.Kind.LIVING, Arena.BLUE if side < 0.0 else Arena.RED, 2.2, 11.0)
		l.position = mid + Vector3(side * 5.5, 3.4, 1.0)
		add_child(l)
	var warm := Lamp.make(Lamp.Kind.LIVING, Color(1.0, 0.55, 0.25), 6.0, 11.0)
	warm.position = mid + Vector3(0, 1.7, 0)
	add_child(warm)
	var high := mid + Vector3.UP * (stage.cave.trace(mid + Vector3.UP, Vector3.UP, 20.0) + 0.8)
	add_child(Shaft.make(high, mid, 0.9, 3.4, Color(1.0, 0.66, 0.42), 0.34, null, 0.8, 0.5))
	var above := CanvasLayer.new()
	above.layer = 0
	add_child(above)
	_pattern.shader = load("res://shaders/pattern.gdshader")
	_glass.material = _pattern
	_glass.set_anchors_preset(Control.PRESET_FULL_RECT)
	_glass.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_glass.visible = false
	above.add_child(_glass)


## Steel, round, with a hole in the middle to stand in, and work in hand all the way round it.
func _table(mid: Vector3) -> void:
	var w := Works.open(stage, self)
	const IN := 1.75
	const OUT := 2.85
	const PIECES := 30
	for k in PIECES:
		var a := TAU * (k + 0.5) / PIECES
		if absf(wrapf(a - TAU * WAY_IN / PLACES, -PI, PI)) < 0.36:
			continue
		var out := Vector3(sin(a), 0, cos(a))
		var at := mid + out * (IN + OUT) * 0.5
		w.box(w.bench, Vector3(0.62, 0.05, OUT - IN), w.steel, at + Vector3.UP * 0.88, Vector3(0, a, 0))
		if k % 3 == 0:
			w.rod(w.bench, at, at + Vector3.UP * 0.88, 0.05, w.steel)
		w.box(w.bench, Vector3(0.62, 0.10, 0.03), w.steel, mid + out * OUT + Vector3.UP * 0.86, Vector3(0, a, 0))
	# In front of everybody, one more piece of the same thing, a little further on.
	var trunk: Array[Transform3D] = []
	var arms: Array[Transform3D] = []
	var legs: Array[Transform3D] = []
	for i in PLACES:
		if i == WAY_IN:
			continue
		var a := TAU * i / PLACES
		var out := Vector3(sin(a), 0, cos(a))
		var along := Vector3(cos(a), 0, -sin(a))
		var at := mid + out * 2.30 + Vector3.UP * 0.99
		if i % 3 == 0:
			trunk.append(Transform3D(Basis(Vector3.UP, a) * Basis(Vector3.RIGHT, -PI / 2) * Basis.from_scale(Vector3.ONE * 0.92), at + out * 0.10))
		for k in 1 + i % 4:
			var lie := Basis(along * 0.0 + Vector3.UP, (out * -1.0 + along * (k - 1.0) * 0.35).normalized(), Vector3.ZERO)
			var y := (out * -1.0 + along * (k - 1.0) * 0.45).normalized()
			lie = Basis(y.cross(Vector3.UP).normalized(), y, Vector3.UP)
			(arms if (i + k) % 3 else legs).append(Transform3D(lie, at + out * 0.38 + along * (k - 1.0) * 0.17 - Vector3.UP * 0.02))
		w.rod(w.bench, mid + out * 2.6 + along * 0.4 + Vector3.UP * 0.92, mid + out * 2.38 + along * 0.44 + Vector3.UP * 0.92, 0.008, w.iron)
		var l := w.letter("%d" % (i + 1 if i < WAY_IN else i), mid + out * (OUT + 0.02) + Vector3.UP * 0.86, a, 0.075)
		l.visibility_range_end = 9.0
	var skin := Flock.body("alike")
	stage.sanctum._carve_people(self, trunk, [], null, false)
	Flock.of(stage, self, BodyForge.limb(true), skin, arms, 6.0, 30.0, 0.05)
	Flock.of(stage, self, BodyForge.limb(false), skin, legs, 6.0, 30.0, 0.05)
	# The drawing, and whoever is next.
	w.next()
	w.plate("ASSEMBLY", mid + Vector3(-5.6, 3.6, -3.0), 1.1, 0.30, Works.PARTS)
	for side: float in [-0.7, 0.7]:
		var hook := mid + Vector3(-5.6, 0, -3.0) + Basis(Vector3.UP, 1.1).x * side
		w.rod(w.bench, hook + Vector3.UP * 2.6, hook + Vector3.UP * (3.7 + stage.cave.trace(hook + Vector3.UP * 3.7, Vector3.UP, 14.0)), 0.012, w.iron)
	w.plate("CHECK LEFT AND RIGHT\nBEFORE JOINING", mid + Vector3(-5.6, 2.7, -3.0), 1.1, 0.14)
	var bed := _down(mid + NEXT)
	w.next(bed, 0.35)
	for x: float in [-0.36, 0.36]:
		for z: float in [-0.85, 0.85]:
			w.rod(w.bench, Vector3(x, 0.08, z), Vector3(x, 0.74, z), 0.022, w.steel)
			w.rod(w.bench, Vector3(x - 0.02, 0.06, z), Vector3(x + 0.02, 0.06, z), 0.06, w.black)
	w.box(w.bench, Vector3(0.82, 0.05, 2.0), w.steel, Vector3(0, 0.76, 0))
	w.box(w.bench, Vector3(0.62, 0.012, 1.7), w.white, Vector3(0, 0.795, 0))
	w.box(w.bench, Vector3(0.20, 0.13, 0.012), w.white, Vector3(0, 0.62, 1.02), Vector3(-0.1, 0, 0))
	w.next()
	w.letter("NEXT", bed + Basis(Vector3.UP, 0.35) * Vector3(0, 0.62, 1.035), 0.35, 0.09)
	w.strip(bed + Vector3.UP * 3.0, 0.35, Color(0.9, 0.97, 0.95), 1.8, 5.0)
	w.close(AABB(mid - Vector3(8, 1, 8), Vector3(16, 9, 16)))
	add_child(ride)
	ride.setup(stage)


func _down(p: Vector3) -> Vector3:
	var q := Vector3(p.x, _floor + 1.2, p.z)
	return q + Vector3.DOWN * stage.cave.trace(q, Vector3.DOWN, 4.0)


func here(p: Vector3) -> bool:
	return Vector2(p.x - AT.x, p.z - AT.z).length() < 9.0 and p.y > -1.0 and p.y < 8.0


func busy() -> bool:
	return _seen >= 0.0 or _done or ride.on


func tick(dt: float) -> void:
	var o := stage.observer
	var feet := o.feet()
	if ride.on:
		ride.tick(dt)
		return
	if not here(feet) and _seen < 0.0:
		fear = 0.0
		_knelt = 0.0
		return
	var off := Vector2(feet.x - AT.x, feet.z - AT.z)
	if _seen >= 0.0:
		_look(dt, off)
		return
	if off.length() < MIDDLE and not _done:
		_seen = 0.0
		stage.rite.climb()
		stage.acoustics.play("splash", feet, -10.0, 0.6)
		return
	# The one on wheels has your number on it.
	if ((feet - AT - NEXT) * Vector3(1, 0, 1)).length() < 1.05 and not _done:
		_lain += dt
		fear = clampf(_lain / 4.0, 0.0, 0.7)
		if _lain > 3.2:
			_done = true
			ride.begin()
		return
	_lain = 0.0
	if _between(off) and not _done:
		return
	# Somebody has kept it free.
	if Vector2(feet.x - _place.x, feet.z - _place.z).length() < 0.75 and not _done:
		_knelt += dt
		for m in _robes:
			m.set_shader_parameter("fervour", 1.3 + _knelt * 0.35)
		o.sunk = minf(_knelt * 0.22, 0.85)
		if _knelt > 5.0:
			_done = true
			stage.finish("ritual", Color(0.03, 0.0, 0.0), 6.0)
	elif _knelt > 0.0 and not _done:
		_knelt = 0.0
		o.sunk = 0.0
		for m in _robes:
			m.set_shader_parameter("fervour", 1.3)
	fear = clampf(_knelt / 5.0, 0.0, 1.0)


## The table is in the way, except where it is not.
func _between(off: Vector2) -> bool:
	var d := off.length()
	if d < 1.45 or d > 3.15:
		return false
	var a := wrapf(atan2(off.x, off.y) - TAU * WAY_IN / PLACES, -PI, PI)
	var o := stage.observer
	if absf(a) * d < 0.62:
		var side := absf(a) * d - 0.30
		if side > 0.0:
			var along := Vector3(cos(TAU * WAY_IN / PLACES), 0, -sin(TAU * WAY_IN / PLACES))
			o.carry(-along * signf(a) * side)
		return true
	var out := Vector3(off.x, 0, off.y) / d
	if d > 2.3:
		o.carry(out * (3.16 - d))
	return false


## You are standing where it can be seen from.
func _look(dt: float, off: Vector2) -> void:
	_seen += dt
	var o := stage.observer
	var on := clampf(_seen / Litany.END, 0.0, 1.0)
	if off.length() > MIDDLE * 0.6:
		var back := -off.normalized() * minf(off.length() - MIDDLE * 0.6, 2.4 * dt)
		o.carry(Vector3(back.x, 0, back.y))
	stage.rite.at = o.feet() + Vector3(0, 2, -1)
	stage.rite.along = on
	fear = on
	_glass.visible = true
	var size := get_viewport().get_visible_rect().size
	_pattern.set_shader_parameter("shape", Vector2(size.x / maxf(size.y, 1.0), 1.0))
	_pattern.set_shader_parameter("amount", smoothstep(0.0, 0.85, on))
	_pattern.set_shader_parameter("turned", _seen * 0.055 + 0.5 * on * on)
	_pattern.set_shader_parameter("folds", 6.0)
	if _seen > Litany.END - 3.0 and not _done:
		_done = true
		stage.finish("pattern", Color.BLACK, 2.8)


func forget() -> void:
	_seen = -1.0
	_knelt = 0.0
	_done = false
	fear = 0.0
	_glass.visible = false
	_lain = 0.0
	ride.forget()
	for m in _robes:
		m.set_shader_parameter("fervour", 1.3)
