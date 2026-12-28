class_name Rites
extends Node3D
## Twelve places in a ring, and eleven people. What they are kneeling round is
## not very deep.

const AT := Vector3(-34, 1, 98)
const RING := 3.5
const PLACES := 12
const GAP := 7                ## which place is nobody's
const MIDDLE := 1.45

var stage: Descent
var fear := 0.0
var _floor := 0.0
var _place := Vector3.ZERO
var _knelt := 0.0
var _seen := -1.0             ## seconds you have been in the middle of it
var _glass := ColorRect.new()
var _pattern := ShaderMaterial.new()
var _blood: MeshInstance3D
var _robes: Array[ShaderMaterial] = []
var _done := false


func setup(p_stage: Descent) -> void:
	stage = p_stage
	_floor = AT.y - stage.cave.trace(AT, Vector3.DOWN, 9.0)
	var mid := Vector3(AT.x, _floor, AT.z)
	var sides := [[] as Array[Transform3D], [] as Array[Transform3D]]
	var flames: Array[Transform3D] = []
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
		sides[i % 2].append(Transform3D(Basis(Vector3.UP, a + PI), p))
		flames.append(Transform3D(Basis.IDENTITY, _down(mid + out * (RING - 0.75)) + Vector3.UP * 0.12))
	# And everybody who could not get a place.
	for i in 46:
		var a := r.randf() * TAU
		var p := mid + Vector3(sin(a), 0, cos(a)) * r.randf_range(6.0, 8.6)
		if stage.cave.dist(p + Vector3.UP) < 0.55 or (p - mid).normalized().dot(Vector3(1, 0, 0)) > 0.90 or absf(p.x + 36.0) < 1.6 and p.z < 95.0 or (p - mid).normalized().dot(Vector3(0.68, 0, -0.73)) > 0.92:
			continue
		sides[i % 2].append(Transform3D(Basis(Vector3.UP, a + PI + r.randfn() * 0.15), _down(p)))
	for side in 2:
		var m := Flock.cloth(-1.0 if side == 0 else 1.0)
		m.set_shader_parameter("fervour", 1.3)
		_robes.append(m)
		Flock.of(stage, self, MeshForge.pilgrim(false), m, sides[side], 7.0, 34.0, 0.06)
	Flock.of(stage, self, Flock.card(0.34), Flock.fire(0.0), flames, 99.0, 30.0, 0.0)
	# What it is full of.
	var pool := CylinderMesh.new()
	pool.top_radius = 2.35
	pool.bottom_radius = 2.35
	pool.height = 0.02
	pool.radial_segments = 40
	pool.rings = 1
	var wet := Tissue.material("prop")
	wet.set_shader_parameter("paint", Color(0.17, 0.004, 0.004))
	wet.set_shader_parameter("metal", 0.55)
	wet.set_shader_parameter("decay", 0.0)
	_blood = MeshInstance3D.new()
	_blood.mesh = pool
	_blood.material_override = wet
	_blood.position = mid + Vector3.UP * 0.10
	add_child(_blood)
	var rim := []
	for i in 28:
		var a := TAU * i / 28.0
		rim.append([Vector3(sin(a) * 2.42, 0.07, cos(a) * 2.42), Vector3(0.56, 0.17 + 0.05 * sin(i * 5.0), 0.26), Vector3(0, a, 0)])
	var stone := Tissue.material("prop")
	stone.set_shader_parameter("paint", Color(0.17, 0.15, 0.13))
	stone.set_shader_parameter("decay", 0.4)
	Flock.of(stage, self, Flock.boxes(rim), stone, [Transform3D(Basis.IDENTITY, mid)] as Array[Transform3D], 99.0, 40.0, 0.0)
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
	stage.gore.spill(mid, 7.5)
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


func _down(p: Vector3) -> Vector3:
	var q := Vector3(p.x, _floor + 1.2, p.z)
	return q + Vector3.DOWN * stage.cave.trace(q, Vector3.DOWN, 4.0)


func here(p: Vector3) -> bool:
	return Vector2(p.x - AT.x, p.z - AT.z).length() < 9.0 and p.y > -1.0 and p.y < 8.0


func busy() -> bool:
	return _seen >= 0.0 or _done


func tick(dt: float) -> void:
	var o := stage.observer
	var feet := o.feet()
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
	for m in _robes:
		m.set_shader_parameter("fervour", 1.3)
