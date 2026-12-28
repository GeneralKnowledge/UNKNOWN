class_name Taper
extends Node3D
## From the end of it, it looks like a long way. All of it gets smaller by the
## same amount: the doors, the candles, whoever is standing by them.

const FROM := Vector3(-36, 1, 91)
const TO := Vector3(-36, 1, 70)
const EACH := 0.885           ## the size of each door beside the one before

var stage: Descent
var fear := 0.0
var _small := false
var _done := false


func setup(p_stage: Descent) -> void:
	stage = p_stage
	var doors: Array[Transform3D] = []
	var flames: Array[Transform3D] = []
	var sides := [[] as Array[Transform3D], [] as Array[Transform3D]]
	var z := FROM.z - 0.8
	var i := 0
	while z > TO.z + 0.4:
		var s := lerpf(2.5, 0.75, (FROM.z - z) / (FROM.z - TO.z)) / 2.5
		var b := Basis.from_scale(Vector3.ONE * s)
		doors.append(Transform3D(b, Vector3(FROM.x, 1, z)))
		for side: float in [-1.0, 1.0]:
			flames.append(Transform3D(b, Vector3(FROM.x + side * 1.62 * s, 1.0 + 1.15 * s, z + 0.12 * s)))
			if (i + int(side > 0.0)) % 2 == 0:
				sides[int(side > 0.0)].append(Transform3D(Basis(Vector3.UP, -side * PI / 2 + 0.0) * b, Vector3(FROM.x + side * 1.55 * s, 1, z - 0.85 * s)))
		z -= 2.6 * s
		i += 1
	var frame := []
	for side: float in [-1.0, 1.0]:
		frame.append([Vector3(side * 1.72, 1.45, 0), Vector3(0.22, 2.9, 0.26)])
		frame.append([Vector3(side * 1.60, 1.10, 0.12), Vector3(0.22, 0.05, 0.2)])
	frame.append([Vector3(0, 2.95, 0), Vector3(3.8, 0.24, 0.3)])
	var wood := Tissue.material("prop")
	wood.set_shader_parameter("paint", Color(0.17, 0.12, 0.075))
	wood.set_shader_parameter("decay", 0.4)
	Flock.of(stage, self, Flock.boxes(frame), wood, doors, 99.0, 45.0, 0.0)
	Flock.of(stage, self, Flock.card(0.30), Flock.fire(0.0), flames, 99.0, 45.0, 0.0)
	for side in 2:
		Flock.of(stage, self, MeshForge.pilgrim(true), Flock.cloth(-1.0 if side == 0 else 1.0), sides[side], 6.0, 45.0, 0.07)
	for q: Array in [[88.0, 3.0, 9.0], [81.0, 2.0, 7.0], [74.5, 1.3, 5.0]]:
		var l := Lamp.make(Lamp.Kind.LIVING, Color(1.0, 0.62, 0.30), q[1], q[2])
		l.position = Vector3(FROM.x, 1.9, q[0])
		add_child(l)


func here(p: Vector3) -> bool:
	return absf(p.x - FROM.x) < 2.2 and p.z < 89.5 and p.z > 68.0


func busy() -> bool:
	return _done


func tick(_dt: float) -> void:
	var o := stage.observer
	var feet := o.feet()
	if not here(feet):
		if _small:
			_small = false
			o.sunk = 0.0
		fear = 0.0
		return
	_small = true
	var along := (FROM.z - feet.z) / (FROM.z - TO.z)
	# As much as the roof leaves.
	o.sunk = clampf(along * 1.32, 0.0, 1.3)
	fear = clampf(along * 1.3 - 0.3, 0.0, 1.0)
	if feet.z < 73.2 and not _done:
		_done = true
		stage.finish("small", Color.BLACK, 4.0)


func forget() -> void:
	_done = false
	_small = false
	fear = 0.0
