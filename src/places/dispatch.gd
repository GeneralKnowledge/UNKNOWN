class_name Dispatch
extends Node3D
## You passed. This is the way out, and everybody who passed is on it: an office,
## and an office, and an office, and in every one of them somebody is reading the
## form. There is no address on it.

const FLOOR := 1.0
const EAST := -22.0
const WEST := -60.6
const MID := 122.0             ## z
const WIDE := 1.25             ## half of the passage
const BAY := 3.5
const MANY := 10

var stage: Descent
var fear := 0.0
var _done := false
var _heads: ShaderMaterial
var _sat := 0.0


func setup(p_stage: Descent) -> void:
	stage = p_stage
	var w := Works.open(stage, self)
	var wall := w.paint(Color(0.60, 0.62, 0.59), 0.0, Works.CLEAN)
	var low := w.paint(Color(0.34, 0.42, 0.40), 0.0, Works.CLEAN)
	var wood := w.paint(Color(0.50, 0.44, 0.35), 0.0, Works.CLEAN)
	var desk := w.paint(Color(0.30, 0.33, 0.33), 0.4, Works.CLEAN)
	var sat: Array[Transform3D] = []
	for k in MANY:
		var x := EAST - 1.6 - (k + 0.5) * BAY
		for side: float in [-1.0, 1.0]:
			var turn := PI if side < 0.0 else 0.0      # which way the passage is from in there
			var z := MID + side * WIDE
			w.next()
			# A door, and a window you can see in by.
			w.box(w.bench, Vector3(BAY, 0.95, 0.08), low, Vector3(x, FLOOR + 0.475, z))
			w.box(w.bench, Vector3(BAY, 0.75, 0.08), wall, Vector3(x, FLOOR + 2.60, z))
			w.box(w.bench, Vector3(0.24, 1.4, 0.08), wall, Vector3(x - BAY * 0.5 + 0.12, FLOOR + 1.6, z))
			w.box(w.bench, Vector3(1.24, 1.4, 0.08), wall, Vector3(x + BAY * 0.5 - 0.62, FLOOR + 1.6, z))
			w.box(w.bench, Vector3(0.90, 2.1, 0.05), desk, Vector3(x + BAY * 0.5 - 0.66, FLOOR + 1.05, z - side * 0.045))
			w.box(w.bench, Vector3(0.05, 0.02, 0.10), w.steel, Vector3(x + BAY * 0.5 - 1.02, FLOOR + 1.02, z - side * 0.10))
			w.plate("INTAKE  %d" % (2 * k + (1 if side < 0.0 else 2)), Vector3(x - 0.55, FLOOR + 2.42, z - side * 0.055), turn if side > 0.0 else 0.0, 0.11, Works.INK)
			(w.get_child(-1) as Label3D).rotation.y = PI if side > 0.0 else 0.0
			(w.get_child(-1) as Label3D).position.z = z - side * 0.08
			# The next one along is the other side of this.
			w.box(w.bench, Vector3(0.08, 2.95, 3.7), wall, Vector3(x - BAY * 0.5, FLOOR + 1.475, z + side * 1.9))
			w.box(w.bench, Vector3(1.4, 0.04, 0.7), wood, Vector3(x - 0.45, FLOOR + 0.76, z + side * 1.5))
			w.box(w.bench, Vector3(1.3, 0.70, 0.03), desk, Vector3(x - 0.45, FLOOR + 0.38, z + side * 1.2))
			w.box(w.bench, Vector3(0.22, 0.005, 0.31), w.white, Vector3(x - 0.45, FLOOR + 0.785, z + side * 1.50))
			w.box(w.bench, Vector3(0.44, 0.06, 0.42), w.black, Vector3(x - 0.45, FLOOR + 0.44, z + side * 2.2))
			w.box(w.bench, Vector3(0.44, 0.44, 0.05), w.black, Vector3(x - 0.45, FLOOR + 0.80, z + side * 2.44))
			if k < MANY - 1 or side > 0.0:
				sat.append(Transform3D(Basis(Vector3.UP, 0.0 if side < 0.0 else PI), Vector3(x - 0.45, FLOOR, z + side * 2.12)))
		if k % 2 == 0:
			w.strip(Vector3(x, FLOOR + 2.92, MID), PI / 2, Color(0.90, 0.97, 0.94), 3.0, 9.0)
	w.next()
	w.plate("DISPATCH", Vector3(EAST - 1.7, FLOOR + 2.66, MID), PI / 2, 0.20, Works.INK)
	w.plate("ADDRESS:", Vector3(WEST - 0.70, FLOOR + 1.9, MID), PI / 2, 0.22, Works.PLATE, Works.INK)
	w.close(AABB(Vector3(-62, 0, 116), Vector3(42, 5, 12)))
	_heads = Flock.body("alike")
	_heads.set_shader_parameter("clothed", 1.0)
	_heads.set_shader_parameter("cloth", Color(0.30, 0.17, 0.06))
	_heads.set_shader_parameter("gore", 0.0)
	Flock.of(stage, self, BodyForge.who("sits"), _heads, sat, 5.0, 45.0, 0.05, 6.0)


func here(p: Vector3) -> bool:
	return p.x < EAST + 2.0 and p.x > -62.5 and p.z > 116.0 and p.z < 128.0 and p.y > 0.0


func tick(dt: float) -> void:
	var o := stage.observer
	var feet := o.feet()
	if not here(feet):
		fear = 0.0
		_sat = 0.0
		return
	var off := feet.z - MID
	if absf(off) > WIDE - 0.36:
		o.carry(Vector3(0, 0, signf(off) * (WIDE - 0.36) - off))
	var on := clampf(inverse_lerp(EAST, WEST, feet.x), 0.0, 1.0)
	fear = on * 0.35
	# The last on the left is open, and nobody is in it.
	if feet.x < WEST + 2.6 and not _done:
		_sat += dt
		if _sat > 2.5:
			_done = true
			stage.finish("dispatch", Color(0.72, 0.76, 0.73), 5.0)


func forget() -> void:
	_done = false
	_sat = 0.0
	fear = 0.0
