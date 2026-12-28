class_name Heap
extends Node3D
## Where the heads go. They are brought one at a time and put down with care, and
## they have all got the same face. It is not a face you can see from inside.

var stage: Descent
var line := Procession.new()
var nails := 0.0
var _nails_at := Vector3.ZERO
var _done := false


func setup(p_stage: Descent, rite: Litany) -> void:
	stage = p_stage
	var cave := stage.cave
	var mid := cave.layout.at("heap") + Vector3(1.2, 0, 0.6)
	mid += Vector3.DOWN * cave.trace(mid, Vector3.DOWN, 5.0)
	var r := RandomNumberGenerator.new()
	r.seed = 14
	var heads: Array[Transform3D] = []
	for i in 230:
		var out := 2.5 * sqrt(r.randf())
		var a := r.randf() * TAU
		var p := mid + Vector3(cos(a) * out, 0, sin(a) * out)
		var top := 1.9 * pow(1.0 - out / 2.7, 0.8)
		var up := top * (0.72 + 0.28 * r.randf()) if r.randf() < 0.85 else top * r.randf()
		# Most of them have been turned so that they can see the way in.
		var to := Vector3(cos(a), 0, sin(a)).lerp(Vector3(0, 0, -1), 0.3)
		heads.append(Transform3D(Basis(Vector3.UP, atan2(to.x, to.z) + r.randfn() * 0.5) * Basis(Vector3.RIGHT, r.randfn() * 0.35) * Basis(Vector3.BACK, r.randfn() * 0.45), p + Vector3.UP * (up - 0.06)))
	var one := Flock.body("alike")
	Flock.of(stage, self, BodyForge.head(), one, heads, 8.0, 40.0, 0.05)
	# The rest of them is somewhere else in the room.
	for arm: bool in [true, false]:
		var pile: Array[Transform3D] = []
		for i in 46:
			var p := cave.layout.at("heap") + Vector3(-4.0 if arm else 5.2, 0, -2.6 if arm else -2.0) + Vector3(r.randfn(), 0, r.randfn()) * 0.75
			p += Vector3.DOWN * cave.trace(p, Vector3.DOWN, 5.0)
			pile.append(Transform3D(Basis(Vector3.UP, r.randf() * TAU) * Basis(Vector3.BACK, PI / 2 + r.randfn() * 0.25), p + Vector3.UP * (0.06 + 0.5 * r.randf() * exp(-Vector2(p.x - cave.layout.at("heap").x + (4.0 if arm else -5.2), p.z - cave.layout.at("heap").z + 2.3).length_squared()))))
		Flock.of(stage, self, BodyForge.limb(arm), one, pile, 8.0, 30.0, 0.05)
	var lamp := Lamp.make(Lamp.Kind.STEADY, Color(1.0, 0.42, 0.20), 4.2, 13.0)
	lamp.position = mid + Vector3(-0.5, 4.2, -2.0)
	add_child(lamp)
	add_child(Shaft.make(lamp.position + Vector3(0, stage.cave.trace(lamp.position, Vector3.UP, 9.0), 0), mid + Vector3(0.2, 0, 0.2), 0.4, 2.7, Color.WHITE, 0.4, lamp, 0.9, 0.7))
	stage.gore.spill(mid, 9.0)
	# There and back again.
	var o := Procession.Order.new()
	var c := mid + Vector3.UP * 1.3
	o.corners = PackedVector3Array([Vector3(35.0, 2.3, 115.5), Vector3(34.9, 2.3, 105.6), Vector3(36.6, 2.3, 103.6), c + Vector3(3.6, 0, 3.4), c + Vector3(3.5, 0, -1.2), c + Vector3(0.8, 0, -3.5), c + Vector3(-2.9, 0, -2.4), c + Vector3(-3.7, 0, 1.4), Vector3(32.4, 2.3, 107), Vector3(32.3, 2.3, 115.5)])
	o.gate = c + Vector3(3.6, 0, 1.5)
	o.stop = c + Vector3(0.6, 0, -3.3)
	o.end = Procession.End.HEAP
	o.cloth = Color(0.150, 0.026, 0.020)
	o.worn = Color(0.185, 0.070, 0.045)
	o.burden = BodyForge.head()
	o.other = BodyForge.limb(false)
	o.paint = one
	line = Procession.new()
	add_child(line)
	line.setup(cave, stage.acoustics, rite, stage.observer, o)
	line.gone.connect(func() -> void:
		rite.hush()
		stage.finish("heads", Color.BLACK, 2.5))
	_four_nails()


## A place on the wall, with nobody in it.
func _four_nails() -> void:
	var cave := stage.cave
	var from := cave.layout.at("heap") + Vector3(-1.0, 0.2, 0)
	var dir := Vector3(-0.72, 0.0, 0.69).normalized()
	var p := from + dir * cave.trace(from, dir, 14.0)
	var s := cave.probe(p - dir * 0.3)
	var n := (Vector3(s.x, 0, s.z)).normalized()
	_nails_at = p
	var here := Node3D.new()
	here.transform = Transform3D(Basis(Vector3.UP.cross(n), Vector3.UP, n), p + n * 0.12)
	add_child(here)
	var props := Props.new()
	props.setup(cave, stage.acoustics)
	here.add_child(props)
	var iron := props.paint(Color(0.16, 0.12, 0.10), 0.8, 0.3)
	for q: Vector2 in [Vector2(-0.72, 0.75), Vector2(0.72, 0.75), Vector2(-0.09, -1.15), Vector2(0.09, -1.15)]:
		props.rod(props, Vector3(q.x, q.y, -0.25), Vector3(q.x, q.y + 0.03, 0.16), 0.018, iron)
		here.add_child(Flock.label("|", 0.55, Transform3D(Basis.IDENTITY, Vector3(q.x, q.y - 0.42, 0.03))))
	here.add_child(Flock.label("YOURS", 0.20, Transform3D(Basis(Vector3.BACK, 0.06), Vector3(0, 1.15, 0.05))))
	var glow := Lamp.make(Lamp.Kind.LIVING, Color(1.0, 0.25, 0.12), 1.6, 5.0)
	glow.position = p + n * 1.6 + Vector3.UP * 0.8
	add_child(glow)


func tick(dt: float) -> void:
	var o := stage.observer
	var off := (o.feet() - _nails_at) * Vector3(1, 0, 1)
	if off.length() < 1.5 and not _done:
		nails += dt
		o.fear = clampf(nails / 5.0, 0.0, 1.0)
		if fmod(nails, 1.2) < dt:
			stage.acoustics.play("tap", _nails_at, -12.0, 0.5)
		if nails > 5.0:
			_done = true
			stage.finish("nails", Color.BLACK, 1.5)
	else:
		nails = 0.0


func forget() -> void:
	nails = 0.0
	_done = false
	line.forget()
