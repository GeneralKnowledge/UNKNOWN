class_name Cells
extends Node3D
## Where they wait. Every pen has a number and every pen is swept, and there is one
## way through, down the middle, only just wider than two arms are long.

const AISLE := 1.25
const FLOOR := 1.0
const MID := -29.0            ## x of it
const FIRST := 32.2
const EACH := 2.16
const MANY := 11
const OPEN := 8              ## the one nobody is in

var stage: Descent
var ending := ""
var _begging: ShaderMaterial
var _door: MeshInstance3D
var _in := 0.0                ## how long you have been in the empty one
var _by := 0.0                ## how long you have been letting them reach you
var _say := 0.0
var _moan: Acoustics.Voice
var _hold := -1.0


func setup(p_stage: Descent) -> void:
	stage = p_stage
	var r := RandomNumberGenerator.new()
	r.seed = 91
	var cages: Array[Transform3D] = []
	var who := {"beg_a": [] as Array[Transform3D], "beg_b": [] as Array[Transform3D], "beg_c": [] as Array[Transform3D]}
	for tier in 2:
		for k in MANY:
			for row in 4:
				for side: float in [-1.0, 1.0]:
					var at := Vector3(MID + side * (AISLE + 1.05 + row * 2.75), 1.0 + tier * 2.42, FIRST + k * EACH)
					if absf(at.x - MID) > 10.6:
						continue
					var turn := Basis(Vector3.UP, -side * PI / 2)
					if not (k == OPEN and row == 0 and side < 0.0 and tier == 0):
						cages.append(Transform3D(turn, at))
					else:
						continue
					for i in (3 if row == 0 and tier == 0 else (2 if row == 0 else 1)):
						var pose: String = ["beg_a", "beg_b", "beg_c"][r.randi() % 3]
						var p := Vector3((i - 1) * 0.58 + r.randf_range(-0.12, 0.12) if row == 0 else r.randf_range(-0.6, 0.6), 0.02, 0.60 - r.randf_range(0.0, 0.12))
						who[pose].append(Transform3D(turn * Basis(Vector3.UP, r.randf_range(-0.3, 0.3)) * Basis.from_scale(Vector3.ONE * r.randf_range(0.92, 1.04)), at + turn * p))
	var iron := Tissue.material("prop")
	iron.set_shader_parameter("paint", Color(0.10, 0.075, 0.06))
	iron.set_shader_parameter("metal", 0.6)
	iron.set_shader_parameter("decay", 0.8)
	Flock.of(stage, self, _cage(true), iron, cages, 60.0, 36.0, 0.0)
	_begging = Flock.body("begs")
	for pose: String in who:
		Flock.of(stage, self, BodyForge.who(pose), _begging, who[pose], 1.5, 26.0, 0.09, 5.0)
	# The empty one, and its door.
	var there := Transform3D(Basis(Vector3.UP, PI / 2), Vector3(MID - AISLE - 1.05, 1.0, FIRST + OPEN * EACH))
	var bare := MeshInstance3D.new()
	bare.mesh = _cage(false)
	bare.material_override = iron
	bare.transform = there
	add_child(bare)
	_door = MeshInstance3D.new()
	_door.name = "Door"
	var bars := []
	for i in 8:
		bars.append([Vector3(0.12 + i * 0.25, 1.1, 0), Vector3(0.035, 2.2, 0.035)])
	for y: float in [0.05, 1.1, 2.15]:
		bars.append([Vector3(1.0, y, 0), Vector3(2.0, 0.05, 0.05)])
	_door.mesh = Flock.boxes(bars)
	_door.material_override = iron
	_door.transform = there * Transform3D(Basis(Vector3.UP, -1.9), Vector3(-1.0, 0, 0.95))
	add_child(_door)
	for z: float in [35.0, 44.0, 53.0]:
		var lamp := Lamp.make(Lamp.Kind.STEADY, Color(0.80, 0.90, 0.92), 4.0, 12.0)
		lamp.position = Vector3(MID, 5.9, z)
		lamp.wire(stage.acoustics)
		add_child(lamp)
		add_child(Shaft.make(lamp.position + Vector3.UP * 0.1, Vector3(MID, 0.2, z), 0.12, 2.1, Color.WHITE, 0.42, lamp, 0.5))
	_label()
	_moan = stage.acoustics.voice("moan", -13.0)
	_moan.pitch = 1.25


## Straight, and in order, and the same height on every one.
func _label() -> void:
	var w := Works.open(stage, self)
	for k in MANY:
		w.next()
		for side: float in [-1.0, 1.0]:
			var number := k * 8 + (1 if side < 0.0 else 5)
			w.plate("%03d" % number, Vector3(MID + side * (AISLE + 0.07), 3.18, FIRST + k * EACH), -side * PI / 2, 0.15, Works.PLATE, Works.INK)
			if k == OPEN and side < 0.0:
				w.plate("RESERVED\n%d" % Expected.NUMBER, Vector3(MID - AISLE - 0.02, 2.80, FIRST + k * EACH), PI / 2, 0.09)
		# What the floor is washed with goes down here.
		w.grating(Vector3(MID - 0.16, FLOOR + 0.01, FIRST + (k - 0.5) * EACH), Vector2(0.32, EACH))
	w.next()
	w.plate("PARTS\nHOLDING", Vector3(MID, 5.0, 57.28), PI, 0.26, Works.PARTS)
	w.board("IN HOLDING", MANY * 8, Vector3(MID - 1.7, 4.4, 30.52), 0.0, "of 88")
	w.plate("PLEASE DO NOT\nMAKE PROMISES", Vector3(MID + 1.7, 4.5, 30.52), 0.0, 0.17)
	for side: float in [-1.0, 1.0]:
		w.pipe([Vector3(MID + side * 1.6, 6.35, 30.6), Vector3(MID + side * 1.6, 6.35, 57.2)], 0.07, w.steel)
	w.close(AABB(Vector3(MID - 12, 0, 30), Vector3(24, 7, 28)))


func here(p: Vector3) -> bool:
	return absf(p.x - MID) < 12.0 and p.z > 29.5 and p.z < 58.5 and p.y > 0.0


func tick(dt: float) -> void:
	var o := stage.observer
	var feet := o.feet()
	var on := here(feet)
	_moan.level = float(on and _hold < 0.0 and _in < 2.0)
	if not on:
		_by = 0.0
		return
	_moan.pos = Vector3(MID + 4.0 * sin(Senses.now * 0.3), 2.0, clampf(feet.z + 5.0, 33.0, 56.0))
	if _hold >= 0.0:
		_keep(dt, feet)
		return
	var off := feet.x - MID
	var door_z := FIRST + OPEN * EACH
	var in_door := absf(feet.z - door_z) < 0.72 and off < 0.0
	if off < -AISLE - 0.25 and in_door:
		_shut_in(dt)
		return
	# Iron does not give.
	if absf(off) > AISLE - 0.22 and not in_door:
		o.carry(Vector3(signf(off) * (AISLE - 0.22) - off, 0, 0))
	_say -= dt
	if _say <= 0.0:
		_say = randf_range(0.8, 2.4)
		var from := Vector3(MID + (AISLE + 0.4) * signf(randf() - 0.5), 2.2, feet.z + randf_range(-5.0, 7.0))
		stage.acoustics.play("voice", from, randf_range(-20.0, -13.0), randf_range(0.9, 1.35))
		if randf() < 0.3:
			stage.acoustics.play("palm", from, -14.0, 1.3)
	# Stay within reach, and they do.
	_by = _by + dt if absf(off) > AISLE - 0.42 and not in_door else maxf(_by - dt * 2.0, 0.0)
	o.fear = clampf(_by / 6.0, 0.15, 1.0)
	_begging.set_shader_parameter("begs", 1.0 + clampf(_by / 5.0, 0.0, 1.0) * 0.9)
	if _by > 5.5:
		_hold = 0.0
		o.held = true


## They have you by the sleeves. There is no harm in it.
func _keep(dt: float, feet: Vector3) -> void:
	_hold += dt
	var o := stage.observer
	var side := signf(feet.x - MID)
	o.carry(Vector3((MID + side * (AISLE + 0.10) - feet.x) * minf(dt * 0.8, 1.0), 0, 0))
	o.yaw = lerp_angle(o.yaw, -side * PI / 2, dt * 0.9)
	_say -= dt
	if _say <= 0.0:
		_say = 0.35
		stage.acoustics.play("palm", o.camera.global_position + Vector3(randf_range(-0.4, 0.4), -0.3, randf_range(-0.4, 0.4)), -15.0, randf_range(0.8, 1.2))
	if _hold > 5.0 and ending == "":
		ending = "held"
		stage.finish("held", Color.BLACK, 4.0)


func _shut_in(dt: float) -> void:
	var o := stage.observer
	var before := _in
	_in += dt
	# There is not much room.
	var feet := o.feet()
	var mid := Vector3(MID - AISLE - 1.05, 0, FIRST + OPEN * EACH)
	o.carry(Vector3(clampf(feet.x, mid.x - 0.55, mid.x + 0.45) - feet.x, 0, clampf(feet.z, mid.z - 0.6, mid.z + 0.6) - feet.z))
	if before < 0.6 and _in >= 0.6:
		stage.acoustics.play("creak", _door.global_position + Vector3.UP, -6.0, 0.6)
		create_tween().tween_property(_door, "rotation:y", PI / 2, 2.6).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	if _in > 0.6 and feet.x > mid.x + 0.45:
		o.carry(Vector3(mid.x + 0.45 - feet.x, 0, 0))
	if before < 3.2 and _in >= 3.2:
		# And all of them stop at once.
		stage.acoustics.play("thud", _door.global_position + Vector3.UP, -8.0, 1.4)
		_begging.set_shader_parameter("begs", 0.0)
	if _in > 9.0 and ending == "":
		ending = "cage"
		stage.finish("cage", Color.BLACK, 6.0)


func forget() -> void:
	ending = ""
	_in = 0.0
	_by = 0.0
	_hold = -1.0
	_begging.set_shader_parameter("begs", 1.0)
	_door.rotation.y = PI / 2 - 1.9


## Two metres by two, and not quite as high as somebody standing straight.
func _cage(shut: bool) -> ArrayMesh:
	var all := []
	for x: float in [-1.0, 1.0]:
		for z: float in [-0.95, 0.95]:
			all.append([Vector3(x, 1.12, z), Vector3(0.07, 2.24, 0.07)])
		for i in 5:
			all.append([Vector3(x, 1.1, -0.65 + i * 0.32), Vector3(0.03, 2.2, 0.03)])
	for z: float in ([-0.95, 0.95] if shut else [-0.95]):
		for i in 7:
			all.append([Vector3(-0.75 + i * 0.25, 1.1, z), Vector3(0.03, 2.2, 0.03)])
	for y: float in [0.03, 2.24]:
		for z: float in [-0.95, 0.95]:
			if z > 0.0 and not shut and y < 1.0:
				continue
			all.append([Vector3(0, y, z), Vector3(2.0, 0.06, 0.06)])
		for x: float in [-1.0, 1.0]:
			all.append([Vector3(x, y, 0), Vector3(0.06, 0.06, 1.9)])
	all.append([Vector3(0, 2.26, 0), Vector3(2.0, 0.02, 1.9)])
	return Flock.boxes(all)
