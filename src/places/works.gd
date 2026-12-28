class_name Works
extends Props
## What the building is fitted with: pipes, plates, boards, lights, hatches. All
## of it straight, all of it labelled, and all of it in working order.

const CLEAN := -1.0
const PRINT := -2.0             ## clean, and it does not shine
const PLATE := Color(0.74, 0.75, 0.71)
const INK := Color(0.045, 0.05, 0.055)
const FLUIDS := Color(0.24, 0.028, 0.022)
const PARTS := Color(0.040, 0.070, 0.21)

var stage: Stage
var bench: Node3D             ## where the next piece goes; one mesh when it is finished
var steel: ShaderMaterial
var iron: ShaderMaterial
var white: ShaderMaterial
var bone: ShaderMaterial
var skin: ShaderMaterial
var black: ShaderMaterial
var wet: ShaderMaterial


static func open(p_stage: Stage, to: Node3D) -> Works:
	var w := Works.new()
	to.add_child(w)
	w.stage = p_stage
	w.setup(p_stage.cave, p_stage.acoustics)
	w.steel = w.paint(Color(0.36, 0.38, 0.38), 0.7, 0.08)
	w.iron = w.paint(Color(0.12, 0.115, 0.11), 0.55, 0.35)
	w.white = w.paint(PLATE, 0.0, CLEAN)
	w.bone = w.paint(Color(0.52, 0.46, 0.34), 0.0, 0.10)
	w.skin = w.paint(Color(0.46, 0.33, 0.25), 0.0, 0.25)
	w.black = w.paint(Color(0.035, 0.037, 0.04), 0.0, CLEAN)
	w.wet = w.paint(Color(0.15, 0.004, 0.004), 0.5, 0.0)
	w.next()
	return w


## Another piece, that can be out of sight by itself.
func next(at := Vector3.ZERO, turn := 0.0) -> Node3D:
	bench = Node3D.new()
	bench.position = at
	bench.rotation.y = turn
	add_child(bench)
	return bench


## Everything stands where it will stay.
func close(room: AABB) -> void:
	combine()
	for m: Node in find_children("*", "MeshInstance3D", true, false):
		(m as MeshInstance3D).visibility_range_end = 60.0
		if Quality.lite():
			(m as MeshInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	stage.sight.watch(self, room)


## The floor under p.
func floor_at(p: Vector3) -> float:
	return p.y - cave.trace(p, Vector3.DOWN, 30.0)


## A plate with something on it. turn: which way it looks.
func plate(text: String, at: Vector3, turn: float, tall := 0.16, ground_ := INK, ink := PLATE) -> void:
	var lines := text.split("\n")
	var longest := 0
	for l in lines:
		longest = maxi(longest, l.length())
	var size := Vector2(longest * tall * 0.66 + tall * 1.1, tall * (1.25 * lines.size() + 0.55))
	var b := Basis(Vector3.UP, turn)
	var m := box(bench, Vector3(size.x, size.y, 0.03), paint(ground_, 0.0, PRINT), at)
	m.basis = b
	letter(text, at + b.z * 0.022, turn, tall, ink)


func letter(text: String, at: Vector3, turn: float, tall := 0.16, ink := INK, lie := 0.0) -> Label3D:
	var l := Flock.label(text, tall, Transform3D(Basis(Vector3.UP, turn) * Basis(Vector3.RIGHT, lie), at), ink)
	l.line_spacing = 0.0
	l.visibility_range_end = clampf(tall * 130.0, 12.0, 34.0)
	add_child(l)
	return l


## Marks in fives, on a white board. The number under it is the same number.
func board(title: String, count: int, at: Vector3, turn: float, note := "") -> void:
	var b := Basis(Vector3.UP, turn)
	var wide := 1.7
	var board := box(bench, Vector3(wide, 1.18, 0.03), white, at)
	board.basis = b
	letter(title, at + b * Vector3(0, 0.455 if "\n" in title else 0.47, 0.02), turn, 0.072 if "\n" in title else 0.115)
	for i in mini(count, 80):
		var col := i % 20
		var mark := box(bench, Vector3(0.014, 0.15, 0.01), paint(Color(0.05, 0.05, 0.10), 0.0, CLEAN), at + b * Vector3(-0.72 + col * 0.066 + (col / 5) * 0.045, 0.27 - (i / 20) * 0.19, 0.02))
		mark.basis = b * Basis(Vector3.BACK, 0.06 * sin(i * 4.0) if i % 5 < 4 else 1.1)
	letter("%d%s" % [count, "" if note == "" else "   " + note], at + b * Vector3(0, -0.45, 0.02), turn, 0.085)


## From place to place, with a flange at every bend and every so often between.
func pipe(way: Array, r := 0.09, m: ShaderMaterial = null) -> void:
	m = m if m else iron
	for i in way.size() - 1:
		var a: Vector3 = way[i]
		var b: Vector3 = way[i + 1]
		rod(bench, a, b, r, m)
		if a.distance_to(b) < 0.05:
			continue
		var on := (b - a).normalized()
		var many := maxi(int(a.distance_to(b) / 3.0), 1)
		for k in many + 1:
			var p := a.lerp(b, float(k) / many)
			rod(bench, p - on * 0.03, p + on * 0.03, r * 1.38, m)


## A wheel on a stem, for whoever is allowed to turn it.
func valve(at: Vector3, out_: Vector3, r := 0.17, whose := FLUIDS) -> void:
	rod(bench, at, at + out_ * 0.24, 0.025, iron)
	var x := out_.cross(Vector3(0.31, 0.9, 0.2)).normalized()
	var y := out_.cross(x)
	var hub := at + out_ * 0.24
	var m := paint(whose * 1.5, 0.2, 0.2)
	for k in 10:
		var a := TAU * k / 10.0
		var c := TAU * (k + 1) / 10.0
		rod(bench, hub + (x * cos(a) + y * sin(a)) * r, hub + (x * cos(c) + y * sin(c)) * r, 0.017, m)
		if k % 3 == 0:
			rod(bench, hub, hub + (x * cos(a) + y * sin(a)) * r, 0.012, m)


## What it says is what it ought to say.
func gauge(at: Vector3, turn: float, reads := 0.6, r := 0.16) -> void:
	var b := Basis(Vector3.UP, turn)
	for q: Array in [[r * 1.14, 0.06, black, 0.0], [r, 0.07, white, 0.008]]:
		var c := CylinderMesh.new()
		c.top_radius = q[0]
		c.bottom_radius = q[0]
		c.height = q[1]
		c.radial_segments = 14
		c.rings = 1
		add(bench, c, q[2], at + b.z * float(q[3])).basis = b * Basis(Vector3.RIGHT, PI / 2)
	var a := lerpf(2.3, -2.3, reads)
	var hand := box(bench, Vector3(r * 0.08, r * 0.8, 0.008), paint(Color(0.4, 0.02, 0.01), 0.0, CLEAN), at + b * Vector3(-sin(a) * r * 0.36, cos(a) * r * 0.36, 0.05))
	hand.basis = b * Basis(Vector3.BACK, a)


## Bars laid across something that runs.
func grating(from: Vector3, size: Vector2) -> void:
	var many := int(size.y / 0.11)
	for k in many:
		box(bench, Vector3(size.x, 0.03, 0.035), iron, from + Vector3(size.x * 0.5, 0, (k + 0.5) * size.y / many))
	for s: float in [0.04, size.x - 0.04]:
		box(bench, Vector3(0.06, 0.045, size.y), iron, from + Vector3(s, 0, size.y * 0.5))


## A long lamp in a cage, off the ceiling.
func strip(at: Vector3, along: float, colour: Color, strength: float, metres: float, kind := Lamp.Kind.STEADY) -> Lamp:
	var n := Node3D.new()
	n.position = at
	n.rotation.y = along
	add_child(n)
	box(n, Vector3(0.16, 0.06, 1.3), steel, Vector3(0, 0.05, 0))
	var l := Lamp.make(kind, colour, strength, metres)
	l.plain = true
	l.position = Vector3(0, -0.15, 0)
	var glass := paint(colour * 0.5, 0.0, CLEAN).duplicate() as ShaderMaterial
	box(n, Vector3(0.09, 0.05, 1.2), glass, Vector3.ZERO)
	l.bulb = glass
	n.add_child(l)
	return l


## A trough with something in it.
func trough(from: Vector3, long: float, wide := 0.8, full := true) -> void:
	for side: float in [-1.0, 1.0]:
		box(bench, Vector3(0.07, 0.24, long), steel, from + Vector3(side * wide * 0.5, 0.12, long * 0.5))
	for z: float in [0.0, long]:
		box(bench, Vector3(wide, 0.24, 0.07), steel, from + Vector3(0, 0.12, z))
	if full:
		box(bench, Vector3(wide, 0.02, long), wet, from + Vector3(0, 0.15, long * 0.5))


## A box without a lid, with what is in it written on the front.
func bin(at: Vector3, turn: float, size: Vector3, text := "") -> void:
	var b := Basis(Vector3.UP, turn)
	for q: Array in [[Vector3(-size.x * 0.5, size.y * 0.5, 0), Vector3(0.05, size.y, size.z)], [Vector3(size.x * 0.5, size.y * 0.5, 0), Vector3(0.05, size.y, size.z)],
			[Vector3(0, size.y * 0.5, -size.z * 0.5), Vector3(size.x, size.y, 0.05)], [Vector3(0, size.y * 0.5, size.z * 0.5), Vector3(size.x, size.y, 0.05)],
			[Vector3(0, 0.04, 0), Vector3(size.x, 0.05, size.z)]]:
		box(bench, q[1], steel, at + b * (q[0] as Vector3)).basis = b
	if text != "":
		plate(text, at + b * Vector3(0, size.y * 0.62, size.z * 0.5 + 0.045), turn, 0.12)


## Vertebrae, one after another, with an iron core.
static func spine() -> ArrayMesh:
	return Forms.mesh("vertebra", func() -> ArrayMesh:
		var all := [[Vector3.ZERO, Vector3(0.125, 0.095, 0.125)], [Vector3(0, 0.0, 0), Vector3(0.095, 0.125, 0.125)], [Vector3(0, 0.12, 0.02), Vector3(0.035, 0.16, 0.06), Vector3(0.5, 0, 0)]]
		for side: float in [-1.0, 1.0]:
			all.append([Vector3(side * 0.12, 0.05, 0), Vector3(0.15, 0.035, 0.05), Vector3(0, 0, side * 0.35)])
		return Flock.boxes(all))


## The long one out of a leg, one metre of it, standing on its knee.
static func femur() -> ArrayMesh:
	return Forms.mesh("femur", func() -> ArrayMesh:
		const RINGS := 22
		const SIDES := 12
		var v := PackedVector3Array()
		var n := PackedVector3Array()
		var idx := PackedInt32Array()
		var shape := func(t: float, a: float) -> Vector3:
			var knee := exp(-pow((t - 0.05) / 0.07, 2.0))
			var hip := exp(-pow((t - 0.93) / 0.065, 2.0))
			var r := 0.046 + 0.012 * absf(t - 0.5) + knee * (0.055 + 0.030 * absf(cos(a))) + hip * 0.050
			r *= sqrt(clampf(minf(t, 1.0 - t) / 0.035, 0.0, 1.0))
			var bow := Vector3(0.0, 0, 0.022 * sin(PI * t)) + Vector3(0.075, 0, 0) * smoothstep(0.80, 0.97, t)
			return bow + Vector3(cos(a) * r, t, sin(a) * r * (1.0 - 0.18 * knee))
		for i in RINGS + 1:
			var t := float(i) / RINGS
			for k in SIDES + 1:
				var a := TAU * k / SIDES
				var p: Vector3 = shape.call(t, a)
				var da: Vector3 = (shape.call(t, a + 0.02) as Vector3) - p
				var dt: Vector3 = (shape.call(minf(t + 0.01, 1.0), a) as Vector3) - (shape.call(maxf(t - 0.01, 0.0), a) as Vector3)
				v.append(p)
				var out_ := dt.cross(da)
				n.append(out_.normalized() if out_.length() > 0.0000001 else Vector3(0, signf(t - 0.5), 0))
		for i in RINGS:
			for k in SIDES:
				var o := i * (SIDES + 1) + k
				idx.append_array(PackedInt32Array([o, o + SIDES + 1, o + 1, o + 1, o + SIDES + 1, o + SIDES + 2]))
		return MeshForge._commit(v, n, idx))
