class_name Heap
extends Node3D
## Sorting. Heads with heads, arms with arms, by size and by side. They are brought
## one at a time and put down with care, and they have all got the same face. It is
## not a face you can see from inside.

var stage: Descent
var line := Procession.new()
var _dark: ShaderMaterial          ## what there is further down in a heap

func setup(p_stage: Descent, rite: Litany) -> void:
	stage = p_stage
	var cave := stage.cave
	var mid := cave.layout.at("heap") + Vector3(1.2, 0, 0.6)
	mid += Vector3.DOWN * cave.trace(mid, Vector3.DOWN, 5.0)
	var r := RandomNumberGenerator.new()
	r.seed = 14
	var height := func(d: float) -> float: return 1.22 * pow(maxf(1.0 - d / 1.5, 0.0), 0.85)
	var heads: Array[Transform3D] = []
	for p in Pile.round_things(r, 230, 0.108, 1.52, height):
		# Most of them have been turned so that they can see the way in.
		var to := (p * Vector3(1, 0, 1)).normalized().lerp(Vector3(0, 0, -1), 0.3)
		var b := Basis(Vector3.UP, atan2(to.x, to.z) + r.randfn() * 0.5) * Basis(Vector3.RIGHT, r.randfn() * 0.35) * Basis(Vector3.BACK, r.randfn() * 0.45)
		heads.append(Transform3D(b, mid + p - b * Vector3(0, 0.115, 0)))
	var under := MeshInstance3D.new()
	under.mesh = Pile.mound(1.38, height)
	under.position = mid
	under.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(under)
	stage.sight.watch(under, AABB(mid - Vector3(2.5, 0.2, 2.5), Vector3(5, 2, 5)))
	var one := Flock.body("alike")
	Flock.of(stage, self, BodyForge.head(), one, heads, 8.0, 40.0, 0.05)
	_bins(one, r)
	under.material_override = _dark
	var lamp := Lamp.make(Lamp.Kind.STEADY, Color(1.0, 0.82, 0.58), 4.2, 13.0)
	lamp.position = mid + Vector3(-0.5, 4.2, -2.0)
	add_child(lamp)
	add_child(Shaft.make(lamp.position + Vector3(0, stage.cave.trace(lamp.position, Vector3.UP, 9.0), 0), mid + Vector3(0.2, 0, 0.2), 0.4, 2.7, Color.WHITE, 0.4, lamp, 0.9, 0.7))
	stage.gore.spill(mid, 1.9)
	# There and back again.
	var o := Procession.Order.new()
	var c := mid + Vector3.UP * 1.3
	o.corners = PackedVector3Array([Vector3(35.0, 2.3, 115.5), Vector3(34.9, 2.3, 105.6), Vector3(36.6, 2.3, 103.6), c + Vector3(3.6, 0, 3.4), c + Vector3(3.5, 0, -1.2), c + Vector3(0.8, 0, -3.5), c + Vector3(-2.9, 0, -2.4), c + Vector3(-3.7, 0, 1.4), Vector3(32.4, 2.3, 107), Vector3(32.3, 2.3, 115.5)])
	o.gate = c + Vector3(3.6, 0, 1.5)
	o.stop = c + Vector3(0.6, 0, -3.3)
	o.end = Procession.End.HEAP
	o.cloth = Color(0.028, 0.048, 0.125)
	o.worn = Color(0.065, 0.090, 0.150)
	o.burden = BodyForge.carried(false)
	o.other = BodyForge.carried(true)
	o.paint = one
	line = Procession.new()
	add_child(line)
	line.setup(cave, stage.acoustics, rite, stage.observer, o)
	line.sight = stage.sight
	line.gone.connect(func() -> void:
		rite.hush()
		stage.finish("heads", Color.BLACK, 2.5))


## One for everything there are two of, and then by length. Nothing is put in the wrong one.
func _bins(one: Material, r: RandomNumberGenerator) -> void:
	var w := Works.open(stage, self)
	_dark = w.paint(Color(0.050, 0.010, 0.008), 0.0, Works.PRINT)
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
			# No two of them are as full as each other.
			var level := 0.46 + 0.09 * ((k * 2 + int(side > 0.0)) % 4)
			w.box(w.bench, Vector3(1.20, 0.03, 1.50), _dark, at + Vector3.UP * level)
			var inside := Vector3(1.12, 0, 1.42)
			var lies: Array[Transform3D] = []
			match int(all[k][1]):
				0: lies = Pile.laid(r, inside, 0.74, 0.105, level, 3)
				1: lies = Pile.laid(r, inside, 1.05, 0.150, level, 3)
				2:
					for t in Pile.thrown(r, inside, 0.17, 0.034, level):
						lies.append(Transform3D(t.basis * Basis(Vector3.RIGHT, PI / 2) * Basis.from_scale(Vector3.ONE * 0.19), t.origin - t.basis.z * 0.09))
			for t in lies:
				what.append(Transform3D(t.basis, at + t.origin))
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
