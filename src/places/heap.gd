class_name Heap
extends Node3D
## Sorting. Heads with heads, arms with arms, by size and by side. They are brought
## one at a time and put down with care, and they have all got the same face. It is
## not a face you can see from inside.

var stage: Descent
var line := Procession.new()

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
	_bins(one, r)
	var lamp := Lamp.make(Lamp.Kind.STEADY, Color(1.0, 0.82, 0.58), 4.2, 13.0)
	lamp.position = mid + Vector3(-0.5, 4.2, -2.0)
	add_child(lamp)
	add_child(Shaft.make(lamp.position + Vector3(0, stage.cave.trace(lamp.position, Vector3.UP, 9.0), 0), mid + Vector3(0.2, 0, 0.2), 0.4, 2.7, Color.WHITE, 0.4, lamp, 0.9, 0.7))
	stage.gore.spill(mid, 5.0)
	# There and back again.
	var o := Procession.Order.new()
	var c := mid + Vector3.UP * 1.3
	o.corners = PackedVector3Array([Vector3(35.0, 2.3, 115.5), Vector3(34.9, 2.3, 105.6), Vector3(36.6, 2.3, 103.6), c + Vector3(3.6, 0, 3.4), c + Vector3(3.5, 0, -1.2), c + Vector3(0.8, 0, -3.5), c + Vector3(-2.9, 0, -2.4), c + Vector3(-3.7, 0, 1.4), Vector3(32.4, 2.3, 107), Vector3(32.3, 2.3, 115.5)])
	o.gate = c + Vector3(3.6, 0, 1.5)
	o.stop = c + Vector3(0.6, 0, -3.3)
	o.end = Procession.End.HEAP
	o.cloth = Color(0.028, 0.048, 0.125)
	o.worn = Color(0.065, 0.090, 0.150)
	o.burden = BodyForge.head()
	o.other = BodyForge.limb(false)
	o.paint = one
	line = Procession.new()
	add_child(line)
	line.setup(cave, stage.acoustics, rite, stage.observer, o)
	line.gone.connect(func() -> void:
		rite.hush()
		stage.finish("heads", Color.BLACK, 2.5))


## One for everything there are two of, and then by length. Nothing is put in the wrong one.
func _bins(one: Material, r: RandomNumberGenerator) -> void:
	var w := Works.open(stage, self)
	var arms: Array[Transform3D] = []
	var legs: Array[Transform3D] = []
	var hands: Array[Transform3D] = []
	var all := [["ARMS  L", 0], ["ARMS  R", 0], ["HANDS", 2], ["LEGS  L", 1], ["LEGS  R", 1]]
	for side: float in [-1.0, 1.0]:
		var x := 41.8 if side > 0.0 else 28.0
		for k in all.size():
			var z := 91.4 + k * 1.72 if side < 0.0 else 91.4 + k * 1.72 + (4.0 if k > 2 else 0.0)
			if side < 0.0 and k > 2:
				continue          # that is where the bones begin
			var at := Vector3(x, 1.0, z)
			w.next()
			w.bin(at, -side * PI / 2, Vector3(1.55, 0.95, 1.25), all[k][0])
			w.letter("%d" % (Fittings.HEADS - (3 if side > 0.0 and k == 0 else 0)), at + Vector3(-side * 0.70, 0.20, 0), -side * PI / 2, 0.11, Works.INK)
			var what: Array[Transform3D] = [arms, legs, hands][all[k][1]]
			for i in (26 if int(all[k][1]) < 2 else 40):
				var up := 0.25 + 0.85 * float(i) / (26.0 if int(all[k][1]) < 2 else 40.0)
				var lie := Basis(Vector3.UP, r.randfn() * 0.10 + (PI if i % 2 else 0.0)) * Basis(Vector3.RIGHT, PI / 2 + r.randfn() * 0.10)
				if int(all[k][1]) == 2:
					lie = Basis(Vector3.UP, r.randf() * TAU) * Basis(Vector3.RIGHT, r.randf_range(0.8, 2.2)) * Basis.from_scale(Vector3.ONE * 0.19)
					what.append(Transform3D(lie, at + Vector3(r.randf_range(-0.45, 0.45), up, r.randf_range(-0.6, 0.6))))
				else:
					what.append(Transform3D(lie, at + Vector3(r.randf_range(-0.48, 0.48), up, -0.42 if i % 2 == 0 else 0.42)))
	Flock.of(stage, self, BodyForge.limb(true), one, arms, 4.0, 30.0, 0.05)
	Flock.of(stage, self, BodyForge.limb(false), one, legs, 4.0, 30.0, 0.05)
	Flock.of(stage, self, MeshForge.hand(), Tissue.material("hand"), hands, 2.0, 24.0, 0.05)
	w.next()
	w.plate("PARTS\nSORTING", Vector3(34.0, 5.4, 105.88), PI, 0.28, Works.PARTS)
	w.plate("HEADS HERE.  ONE AT A TIME.  FACE THE WAY OUT", Vector3(34.0, 4.3, 105.88), PI, 0.14)
	w.board("HEADS", Fittings.HEADS % 80, Vector3(37.6, 3.6, 105.86), PI, "over 160.  of %d" % Fittings.HEADS)
	w.plate("PRESS", Vector3(30.3, 4.3, 105.88), PI, 0.2, Works.PARTS)
	w.plate("BONES", Vector3(27.42, 4.7, 98.0), PI / 2, 0.2, Works.PARTS)
	w.plate("IF IT IS STILL WARM\nPUT IT BACK", Vector3(42.38, 3.4, 97.4), -PI / 2, 0.14)
	# Rails overhead, and hooks that have been unloaded.
	for x: float in [30.0, 38.0]:
		w.next()
		w.rod(w.bench, Vector3(x, 6.4, 89.8), Vector3(x, 6.4, 105.8), 0.06, w.steel)
		for k in 9:
			var p := Vector3(x, 6.4, 90.8 + k * 1.75)
			w.rod(w.bench, p, p + Vector3(0, -1.0, 0), 0.016, w.steel)
			w.box(w.bench, Vector3(0.03, 0.05, 0.20), w.steel, p + Vector3(0, -1.02, 0.08))
	w.close(AABB(Vector3(25, 0, 89), Vector3(18, 8, 18)))


func tick(_dt: float) -> void:
	pass


func forget() -> void:
	line.forget()
