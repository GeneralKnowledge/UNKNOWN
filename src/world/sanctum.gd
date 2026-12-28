class_name Sanctum
extends Node3D
## The engine, or the top end of it, and what sees to it.
##
## It is a person. It is made the way everything here is made, from arms and
## legs and trunks and one face, only this time whoever was making it got it
## right, at forty times the size. Its arms are the connecting rods. The wheels
## they turn are made of the others, and either side of it thigh bones go up and
## down in steel. The staff sing so that it keeps time.

const DOOR := 5.3
const HEAD := 46.0            ## how many times life size

var cave: CaveField
var out: Acoustics
var chant: Chant
var open := 0.0               ## doors, 0..1
var glory := 0.0              ## light, 0..1
var awake := 0.0              ## eyes, 0..1
var watched := false          ## the congregation has turned round

var _at: Vector3              ## floor under the figure
var _brow: Vector3            ## centre of the head
var _rough := -1               ## how coarsely those on the doors are drawn
var _doors: Array[Node3D] = []
var _wheels: Array = []       ## [node, radians per second]
var _face: Face
var _head: PartRenderer
var _arms := ChainRenderer.new()
var _palms: PartRenderer
var _sun: ShaderMaterial
var _robes: ShaderMaterial
var _blocks: Array = []         ## [node, all of the mesh, less of it, middle], of those in rows
var _seats: Array = []          ## [multimesh, which], for each of _where
var _where: Array[Transform3D] = []
var _on_the_way: Array = []     ## seen before the doors are
var _turned: PackedFloat32Array = []
var _lamps: Array[Lamp] = []
var _rng := RandomNumberGenerator.new()
var _look := Vector2.ZERO
var _crank := 0.0             ## how far round
var _strokes: Array[Node3D] = []


func setup(p_cave: CaveField, p_out: Acoustics, p_chant: Chant) -> void:
	cave = p_cave
	out = p_out
	chant = p_chant
	_rng.seed = 5
	var room := cave.layout.rooms[cave.layout.find("hall")]
	_at = Vector3(room.pos.x, 0.0, room.pos.z - 13.0)
	_brow = _at + Vector3(0, 18.5, 0)
	_hang_doors(room)
	_build_figure()
	_build_wheels()
	_build_rods()
	_gather(room)
	_light()


## Where the player has to be for the doors to begin.
func threshold() -> Vector3:
	return _doors[0].global_position.lerp(_doors[1].global_position, 0.5) + Vector3(0, -1.2, 8.0)


# --- Doors ----------------------------------------------------------------------------

func _hang_doors(room: CaveLayout.Room) -> void:
	var t := cave.layout.tunnels[cave.layout.links[cave.layout.find("hall")][0]]
	var z := room.pos.z + sqrt(room.radius * room.radius - 25.0) + 1.0
	var centre := t.from.lerp(t.to, inverse_lerp(t.from.z, t.to.z, z))
	var bronze := Tissue.material("hand")
	bronze.set_shader_parameter("pale", Color(0.30, 0.22, 0.11))
	bronze.set_shader_parameter("raw", Color(0.13, 0.065, 0.035))
	bronze.set_shader_parameter("bruise", Color(0.05, 0.075, 0.06))
	bronze.set_shader_parameter("wetness", 1.0)
	for side: float in [-1.0, 1.0]:
		var hinge := Node3D.new()
		hinge.name = "Door"
		hinge.position = centre + Vector3(side * DOOR, 0, 0)
		add_child(hinge)
		_doors.append(hinge)
		var slab := MeshInstance3D.new()
		slab.mesh = _half_disc(side)
		slab.material_override = bronze
		hinge.add_child(slab)
		# People, climbing over one another to get to the middle.
		var trunks: Array[Transform3D] = []
		var limbs := []
		for i in 26:
			var p := Vector2.ZERO
			for _k in 30:
				p = Vector2(-side * _rng.randf_range(0.7, DOOR - 0.5), _rng.randf_range(-3.6, 4.4))
				if Vector2(p.x + side * DOOR, p.y).length() < DOOR - 0.7:
					break
			var toward := Vector3(-side * 0.8, 0.6 + _rng.randf() * 0.5, 0.0).normalized()
			var x := toward.cross(Vector3.BACK)
			var scale_by := _rng.randf_range(1.25, 1.6)
			var xf := Transform3D(Basis(x, toward, Vector3.BACK) * Basis(Vector3.UP, _rng.randf_range(2.4, 3.9)) * Basis.from_scale(Vector3.ONE * scale_by), Vector3(p.x, p.y, 0.30))
			trunks.append(xf)
			for k in 4:
				var root := xf * Torso.socket(k)
				var arm := k % 2 == 0
				var reach := (toward if arm else -toward) + Vector3(_rng.randfn() * 0.35, _rng.randfn() * 0.35, 0.12)
				limbs.append([root, root + reach.normalized() * (0.52 if arm else 0.72) * scale_by, Vector3(_rng.randfn() * 0.4, _rng.randfn() * 0.4, 1.0).normalized(), arm, scale_by])
		_carve_people(hinge, trunks, limbs, bronze)


func _half_disc(side: float) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var ring := PackedVector2Array()
	for i in 25:
		var a := -PI / 2 + PI * i / 24.0
		ring.append(Vector2(side * cos(a) * DOOR - side * DOOR, sin(a) * DOOR))
	var mid := Vector2(-side * DOOR, 0)
	for z: float in [0.25, -0.25]:
		for i in 24:
			for q: Vector2 in ([mid, ring[i], ring[i + 1]] if z * side < 0.0 else [mid, ring[i + 1], ring[i]]):
				st.set_uv(q * 0.4)
				st.set_normal(Vector3(0, 0, signf(z)))
				st.add_vertex(Vector3(q.x, q.y, z))
	# The edge where they meet.
	for tri: Array in [[Vector3(0, -DOOR, 0.25), Vector3(0, DOOR, 0.25), Vector3(0, DOOR, -0.25)], [Vector3(0, -DOOR, 0.25), Vector3(0, DOOR, -0.25), Vector3(0, -DOOR, -0.25)]]:
		for q: Vector3 in tri:
			st.set_uv(Vector2(q.z, q.y) * 0.4)
			st.set_normal(Vector3(-side, 0, 0))
			st.add_vertex(q + Vector3(-side * DOOR, 0, 0))
	return st.commit()


## Trunks with heads, and limbs given as [root, end, pole, is_arm, scale], held
## still in the space of `to`.
func _carve_people(to: Node3D, trunks: Array[Transform3D], limbs: Array, m: Material = null, heads := true) -> void:
	# Only drawn when some of it could be in front of you.
	var box := AABB(trunks[0].origin, Vector3.ZERO)
	for t in trunks:
		box = box.merge(AABB(t.origin, Vector3.ZERO).grow(t.basis.get_scale().y))
	for l: Array in limbs:
		box = box.merge(AABB(l[0], Vector3.ZERO).expand(l[1]).grow(0.4 * l[4]))
	var tr := PartRenderer.new()
	tr.setup(MeshForge.torso(false), "hand", trunks.size(), 9)
	to.add_child(tr)
	for i in trunks.size():
		tr.put(i, trunks[i].basis, trunks[i].origin, 0, 0, i * 0.7, 0)
	if heads:
		var hd := PartRenderer.new()
		hd.setup(MeshForge.head(Quality.current().crowd), "head", trunks.size(), 9)
		to.add_child(hd)
		for i in trunks.size():
			var f := Face.new(_rng, i)
			f.lid = 0.95
			f.mouth = _rng.randf_range(0.3, 0.9)
			f.put(hd, i, trunks[i].translated_local(Torso.NECK + Vector3(0, 0.085, 0)))
		_still(hd, null, box)
		if m:
			for key in ["pale", "raw", "bruise", "wetness"]:
				(hd.material_override as ShaderMaterial).set_shader_parameter(key, (m as ShaderMaterial).get_shader_parameter(key))
	_still(tr, m, box)
	var ch := ChainRenderer.new()
	ch.setup(limbs.size(), 3, 24, 9, 9)
	to.add_child(ch)
	var arms := limbs.filter(func(l: Array) -> bool: return l[3])
	var hands := PartRenderer.new()
	hands.setup(MeshForge.hand(), "hand", arms.size(), 9)
	to.add_child(hands)
	var feet := PartRenderer.new()
	feet.setup(MeshForge.foot(), "hand", limbs.size() - arms.size(), 9)
	to.add_child(feet)
	var h := 0
	var g := 0
	for i in limbs.size():
		var l: Array = limbs[i]
		var arm: bool = l[3]
		var size: float = l[4]
		var bones := Limb.ARM if arm else Limb.LEG
		var girth := Limb.ARM_GIRTH if arm else Limb.LEG_GIRTH
		var elbow := bend(l[0], l[1], l[2], bones[0] * size, bones[1] * size)
		ch.set_limb(i, PackedVector3Array([l[0], elbow, l[1]]), PackedFloat32Array([girth[0] * 0.082 * size, girth[1] * 0.082 * size, girth[2] * 0.082 * size]), l[2], i * 0.37, not arm)
		var along: Vector3 = elbow.direction_to(l[1])
		if arm:
			hands.put(h, Creature._frame(along, l[2]) * Basis.from_scale(Vector3(1.0 if i % 2 else -1.0, 1, 1) * 0.19 * size), l[1], l[5] if l.size() > 5 else 0.3, 0.5, i * 0.6, 0)
			h += 1
		else:
			feet.put(g, Creature._frame(along * 0.8 + l[2] * 0.5, -along) * Basis.from_scale(Vector3.ONE * 0.25 * size), l[1], 0.1, 0.1, i * 0.6, 0)
			g += 1
	for r: MultiMeshInstance3D in [ch, hands, feet]:
		_still(r, m if r != ch else null, box)
	if m:
		for key in ["pale", "raw", "bruise", "wetness"]:
			ch.style(key, (m as ShaderMaterial).get_shader_parameter(key))


func _still(r: MultiMeshInstance3D, m: Material, box := AABB(-Vector3.ONE * 200, Vector3.ONE * 400)) -> void:
	r.top_level = false
	if Quality.lite():
		r.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	r.transform = Transform3D.IDENTITY
	if m:
		r.material_override = m
	if r is ChainRenderer or r is PartRenderer:
		r.upload(box)


static func bend(a: Vector3, b: Vector3, pole: Vector3, upper: float, lower: float) -> Vector3:
	var d := b - a
	var len := clampf(d.length(), 0.01, (upper + lower) * 0.999)
	d = d.normalized()
	var along := clampf((upper * upper - lower * lower + len * len) / (2.0 * len), -upper, upper)
	var side := (pole - d * pole.dot(d)).normalized()
	return a + d * along + side * sqrt(maxf(upper * upper - along * along, 0.0))


# --- The figure -------------------------------------------------------------------------

func _build_figure() -> void:
	var size := HEAD * 0.86
	var chest := PartRenderer.new()
	chest.setup(MeshForge.torso(), "hand", 1, 77)
	add_child(chest)
	var body := Transform3D(Basis.from_scale(Vector3.ONE * size), _brow - Vector3(0, 0.485 * size, 0))
	chest.put(0, body.basis, body.origin, 0, 0, 0.4, 0)
	_still(chest, null)
	_head = PartRenderer.new()
	_head.setup(MeshForge.head(), "head", 1, 77)
	add_child(_head)
	_face = Face.new(_rng, 0)
	_face.lid = 0.99
	_face.mouth = 0.0
	# Six arms, the way it was always painted.
	_arms.setup(6, 3, 70, 28, 77)
	add_child(_arms)
	_palms = PartRenderer.new()
	_palms.setup(MeshForge.hand(), "hand", 6, 77)
	add_child(_palms)
	for r: MultiMeshInstance3D in [chest, _head, _arms, _palms]:
		var m: ShaderMaterial = r.material_override
		m.set_shader_parameter("pale", Color(0.66, 0.56, 0.42))
		m.set_shader_parameter("raw", Color(0.42, 0.24, 0.14))
		m.set_shader_parameter("bruise", Color(0.34, 0.27, 0.22))
		m.set_shader_parameter("wetness", 0.35)
		m.set_shader_parameter("perfect", 1.0)
	_pose(0.0)


## The arms open as the light comes up.
func _pose(dt: float) -> void:
	var size := HEAD * 0.86
	var body := Transform3D(Basis.from_scale(Vector3.ONE * size), _brow - Vector3(0, 0.485 * size, 0))
	var ease := glory * glory * (3.0 - 2.0 * glory)
	for i in 6:
		var side := -1.0 if i % 2 else 1.0
		var tier := i / 2
		var shoulder := body * (Torso.SHOULDER * Vector3(side * 0.86, 1.0 - 0.22 * tier, 1.0) - Vector3(0, 0, 0.03 * tier))
		var shut: Vector3 = [Vector3(side * 0.05, -0.05, 0.34), Vector3(side * 0.12, -0.20, 0.30), Vector3(side * 0.18, -0.34, 0.28)][tier]
		var wide: Vector3 = [Vector3(side * 0.52, 0.34, 0.12), Vector3(side * 0.60, 0.02, 0.16), Vector3(side * 0.16, -0.18, 0.42)][tier]
		# Round, and round, whatever it was thinking of.
		var turn := _crank + tier * TAU / 3.0 + (0.0 if side > 0.0 else PI)
		wide += Vector3(cos(turn) * side, sin(turn), 0.0) * [0.10, 0.075, 0.05][tier]
		var reach := body * shut.lerp(wide, clampf(ease * 1.4 - tier * 0.12, 0.0, 1.0))
		var pole := Vector3(side * 0.7, -0.8, -0.3).normalized()
		var elbow := bend(shoulder, reach, pole, Limb.ARM[0] * size, Limb.ARM[1] * size)
		var end := elbow + elbow.direction_to(reach) * Limb.ARM[1] * size
		_arms.set_limb(i, PackedVector3Array([shoulder, elbow, end]), PackedFloat32Array([0.066 * size, 0.044 * size, 0.028 * size]), pole, i * 0.37)
		# Palms to whoever has come.
		var fingers := (elbow.direction_to(end) + Vector3(0, 0.9, 0)).normalized()
		_palms.put(i, Creature._frame(fingers, Vector3(0, 0.1, -1.0)) * Basis.from_scale(Vector3(-side, 1, 1) * 0.19 * size), end, 0.10 + 0.05 * sin(Senses.now * 0.4 + i), 0.45, i * 0.3, 0)
	var box := AABB(_at - Vector3(40, 10, 40), Vector3(80, 60, 80))
	_arms.upload(box)
	_palms.upload(box)
	# It has not moved its face in a very long time. It opens its eyes.
	_face.lid = lerpf(0.99, 0.24, smoothstep(0.0, 1.0, awake))
	# While it sings its mouth is open. Then it closes it.
	_face.mouth = 0.45 * ease * (1.0 - awake)
	var eye := out.ear - _brow
	var want := Vector2(clampf(atan2(eye.x, eye.z), -0.5, 0.5), clampf(atan2(eye.y, eye.z) + 0.3, -0.4, 0.4)) * awake
	_look = _look.lerp(want, 1.0 - exp(-0.8 * dt))
	_face.gaze = _look
	var bow := 0.10 + 0.20 * awake
	_head.put(0, Basis(Vector3.RIGHT, bow) * Basis.from_scale(Vector3.ONE * HEAD), _brow, _face.mouth, _look.x, -_look.y, floorf(_face.seed_value) + clampf(_face.lid, 0.0, 0.99) * 0.5)
	_head.upload(box)


## Wheels within wheels. Every spoke is somebody.
func _build_wheels() -> void:
	for w: Array in [[8.2, 40, 4.2, 0.030, false], [12.2, 22, 4.6, -0.019, true], [16.6, 60, 4.8, 0.011, false]]:
		var radius: float = w[0]
		var count: int = w[1]
		var size: float = w[2]
		var hub := Node3D.new()
		hub.position = _brow + Vector3(0, 0.5, -3.2 - 0.6 * _wheels.size())
		add_child(hub)
		_wheels.append([hub, w[3]])
		var trunks: Array[Transform3D] = []
		var limbs := []
		for i in count:
			var a := TAU * i / count
			var r := Vector3(cos(a), sin(a), 0)
			var along := Vector3(-sin(a), cos(a), 0)
			if w[4]:
				# Whole people, arms out, hand to hand.
				var xf := Transform3D(Basis(-along, r, Vector3.BACK) * Basis.from_scale(Vector3.ONE * size), r * radius)
				trunks.append(xf)
				for side: float in [-1.0, 1.0]:
					var root := xf * (Torso.SHOULDER * Vector3(side, 1, 1))
					limbs.append([root, root + (-along * side * 0.9 + r * 0.25).normalized() * 0.56 * size, r, true, size, 0.5])
					var hip := xf * (Torso.HIP * Vector3(side, 1, 1))
					limbs.append([hip, hip + (-r * 0.9 - along * side * 0.12).normalized() * 0.72 * size, Vector3.BACK, false, size])
			else:
				# Arms alone, all pointing away from it, hands open.
				limbs.append([r * radius, r * (radius + 0.565 * size), (along + Vector3.BACK * 0.5).normalized(), true, size, 0.05])
		if trunks.is_empty():
			trunks.append(Transform3D(Basis.from_scale(Vector3.ONE * 0.001), Vector3.ZERO))
		_carve_people(hub, trunks, limbs)
		if Quality.lite():
			# Nobody gets nearer to them than the height of a house.
			for r in hub.get_children():
				r.call("coarse", 1 if r is ChainRenderer or r.get("kind") == "head" else 3)


## Six thighs, in six sleeves, and a strap round whoever is in the middle.
func _build_rods() -> void:
	var w := Props.new()
	add_child(w)
	w.setup(cave, out)
	var steel := w.paint(Color(0.34, 0.31, 0.27), 0.75, 0.12)
	var iron := w.paint(Color(0.13, 0.11, 0.09), 0.6, 0.35)
	var bone := w.paint(Color(0.56, 0.48, 0.34), 0.0, 0.08)
	for k in 6:
		var side := -1.0 if k < 3 else 1.0
		var at := _at + Vector3(side * (8.4 + 3.6 * (k % 3)), 0, -0.5 + 2.1 * (k % 3))
		at.y = _floor(at + Vector3(0, 6, 0)).y
		var n := Node3D.new()
		w.add_child(n)
		for q: Array in [[1.25, -1.0, 6.0], [1.45, 5.6, 6.1], [1.50, -1.0, 0.5], [1.36, 2.6, 2.95], [1.36, 4.1, 4.45]]:
			w.rod(n, at + Vector3(0, q[1], 0), at + Vector3(0, q[2], 0), q[0], steel)
		for i in 10:
			var a := TAU * i / 10.0
			w.rod(n, at + Vector3(cos(a) * 1.35, 6.1, sin(a) * 1.35), at + Vector3(cos(a) * 1.35, 6.3, sin(a) * 1.35), 0.09, iron)
		var up := Node3D.new()
		add_child(up)
		up.position = at
		up.set_meta("low", at.y)
		var mi := MeshInstance3D.new()
		mi.mesh = Works.femur()
		mi.material_override = bone
		mi.scale = Vector3(8.0, 9.0, 8.0)
		mi.position.y = 1.2
		up.add_child(mi)
		_strokes.append(up)
	var strap := Node3D.new()
	w.add_child(strap)
	for y: float in [-0.10, 0.10]:
		var c := _brow + Vector3(0, (-0.485 + y - 0.02) * HEAD * 0.86, 0)
		for k in 20:
			var a := TAU * k / 20.0
			var b := TAU * (k + 1) / 20.0
			var p := c + Vector3(cos(a) * 7.4, 0, sin(a) * 5.0)
			var q := c + Vector3(cos(b) * 7.4, 0, sin(b) * 5.0)
			var mi := w.box(strap, Vector3(p.distance_to(q) + 0.1, 0.9, 0.12), iron, (p + q) * 0.5)
			mi.rotation.y = -atan2(q.z - p.z, q.x - p.x)
	w.combine()
	for m: Node in w.find_children("*", "MeshInstance3D", true, false):
		(m as MeshInstance3D).visibility_range_end = 0.0


# --- The faithful ------------------------------------------------------------------------

func _gather(room: CaveLayout.Room) -> void:
	_robes = Tissue.material("robe")
	var up: Array[Transform3D] = []
	var down: Array[Transform3D] = []
	var late: Array[Transform3D] = []
	var candles: Array[Transform3D] = []
	var share: float = Quality.current().clutter
	# Rows, facing it, with a way left open down the middle.
	for row in 11:
		var r := 13.0 + row * 2.1
		var seats := int(r * 1.3 * share)
		for i in seats:
			var a := lerpf(-1.05, 1.05, (i + 0.5) / seats) + _rng.randfn() * 0.012
			var p := _at + Vector3(sin(a) * r, 3.0, cos(a) * r + _rng.randfn() * 0.15)
			if absf(p.x - _at.x) < 2.2 or p.distance_to(room.pos) > room.radius - 2.0:
				continue
			var foot := _floor(p)
			var xf := Transform3D(Basis(Vector3.UP, atan2(_at.x - foot.x, _at.z - foot.z) + _rng.randfn() * 0.07) * Basis.from_scale(Vector3.ONE * _rng.randf_range(0.92, 1.1)), foot)
			(up if row > 8 else down).append(xf)
	for z in range(int(_at.z) + 12, -52, 2):
		for side: float in [-1.0, 1.0]:
			if z % 4 == 0 or _rng.randf() < 0.5:
				candles.append(Transform3D(Basis.IDENTITY, _floor(Vector3(_at.x + side * _rng.randf_range(1.9, 2.5), 0.0, z + _rng.randf()))))
	for i in int(70 * share):
		var a := _rng.randf_range(-1.9, 1.9)
		candles.append(Transform3D(Basis.IDENTITY, _floor(_at + Vector3(sin(a) * _rng.randf_range(7.5, 11.0), 3.0, cos(a) * _rng.randf_range(7.5, 11.0)))))
	# Some have not reached the doors yet.
	for q: Vector3 in [Vector3(13.4, 1, -52), Vector3(18.8, 1, -56), Vector3(13.6, 1, -61), Vector3(24, 1, -38), Vector3(36, 1, -13), Vector3(44.5, 1, -17), Vector3(-14, 1, -42), Vector3(-7, 1.5, -11)]:
		if cave.layout.indoors(q):
			continue
		var foot := _floor(q)
		late.append(Transform3D(Basis(Vector3.UP, atan2(room.pos.x - foot.x, room.pos.z - foot.z)), foot))
		candles.append(Transform3D(Basis.IDENTITY, _floor(q + Vector3(0.5, 0, -0.5))))
	_crowd(false, down)
	_crowd(true, up)
	_turned.resize(_where.size())
	_on_the_way = [_many(MeshForge.pilgrim(false), _robes, late)]
	_on_the_way += _light_candles(candles)


func _floor(p: Vector3) -> Vector3:
	return p + Vector3.DOWN * (cave.trace(p, Vector3.DOWN, 20.0) + 0.02)


## In blocks, so that only those in front of you are drawn, and those a long way
## off with less.
func _crowd(standing: bool, where: Array[Transform3D]) -> void:
	var blocks := {}
	for t in where:
		var key := Vector2i((Vector2(t.origin.x, t.origin.z) / 7.0).floor())
		if not blocks.has(key):
			blocks[key] = [] as Array[Transform3D]
		blocks[key].append(t)
	var full := MeshForge.pilgrim(standing)
	for key: Vector2i in blocks:
		var mi := _many(full, _robes, blocks[key])
		_blocks.append([mi, full, MeshForge.one_of_many(standing) if Quality.lite() else full, mi.get_aabb()])
		for i in blocks[key].size():
			_seats.append([mi.multimesh, i])
		_where.append_array(blocks[key])


func _many(mesh: Mesh, m: Material, where: Array[Transform3D]) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = where.size()
	for i in where.size():
		mm.set_instance_transform(i, where[i])
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = m
	if Quality.lite():
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	return mi


func _light_candles(where: Array[Transform3D]) -> Array:
	var stub := CylinderMesh.new()
	stub.top_radius = 0.028
	stub.bottom_radius = 0.05
	stub.height = 0.22
	stub.radial_segments = 7
	stub.rings = 1
	var wax := Tissue.material("prop")
	wax.set_shader_parameter("paint", Color(0.55, 0.47, 0.33))
	wax.set_shader_parameter("decay", 0.2)
	wax.set_shader_parameter("shine", Color(0.9, 0.5, 0.2))
	wax.set_shader_parameter("shine_power", 0.10)
	var stubs := _many(stub, wax, where)
	var quad := QuadMesh.new()
	quad.size = Vector2(0.34, 0.34)
	quad.center_offset = Vector3(0, 0.15, 0)
	var flame := ShaderMaterial.new()
	flame.shader = load("res://shaders/flame.gdshader")
	var up: Array[Transform3D] = []
	for t in where:
		up.append(t.translated(Vector3(0, 0.08, 0)))
	var flames := _many(quad, flame, up)
	flames.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return [stubs, flames]


func _light() -> void:
	var quad := QuadMesh.new()
	quad.size = Vector2(52, 52)
	_sun = Tissue.material("glory")
	var disc := MeshInstance3D.new()
	disc.mesh = quad
	disc.material_override = _sun
	disc.position = _brow + Vector3(0, 0.5, -5.6)
	add_child(disc)
	var gold := Color(1.0, 0.66, 0.30)
	# Behind the head, above the faithful, and what gets out through the doors.
	for l: Array in [[_brow + Vector3(0, 3, -6), 7.0, 34.0, 0.7], [_brow + Vector3(0, -3, 17), 7.5, 40.0, 0.15], [_at + Vector3(0, 5, 26), 2.2, 24.0, 0.5]]:
		var lamp := Lamp.make(Lamp.Kind.STEADY, gold, l[1], l[2])
		lamp.omni_attenuation = 0.8
		lamp.light_volumetric_fog_energy = l[3]
		lamp.reach = l[2] * l[3]
		lamp.position = l[0]
		lamp.power = 0.0
		add_child(lamp)
		_lamps.append(lamp)
	for z: float in [-54.0, -66.0]:
		var c := Lamp.make(Lamp.Kind.LIVING, Color(1.0, 0.55, 0.22), 1.6, 9.0)
		c.position = Vector3(_at.x, 0.2, z)
		add_child(c)


## The doors shut, and nobody has looked round yet.
func forget() -> void:
	open = 0.0
	glory = 0.0
	awake = 0.0
	watched = false
	for i in _where.size():
		_turned[i] = 0.0
		_seats[i][0].set_instance_transform(_seats[i][1], _where[i])


# --- Time --------------------------------------------------------------------------------

func tick(dt: float) -> void:
	var here := out.ear.distance_to(_at)
	# Nobody sees what is behind the doors until they move.
	for n in get_children():
		if n is Node3D:
			n.visible = n in _on_the_way or (here < 95.0 if n in _doors else (here < 110.0 and (open > 0.0 or n is Lamp)))
	var rough := 3 if out.ear.distance_to(threshold()) > 9.0 else 2 if here > 20.0 else 0
	if Quality.lite() and rough != _rough:
		# Those on the doors are small from a long way off.
		_rough = rough
		for d in _doors:
			for r in d.get_children():
				if r is ChainRenderer or r is PartRenderer:
					r.coarse(_rough)
	if here > 90.0 and glory <= 0.0:
		return
	if open > 0.0:
		for b: Array in _blocks:
			var box: AABB = b[3]
			var mesh: Mesh = b[2] if out.ear.distance_to(out.ear.clamp(box.position, box.end)) > 7.0 else b[1]
			if b[0].multimesh.mesh != mesh:
				b[0].multimesh.mesh = mesh
	if chant.climbing >= 0.0:
		# Doors that size take as long as the music does.
		var t := clampf((chant.climbing - 3.0) / 16.0, 0.0, 1.0)
		open = t * t * t * (10.0 - 15.0 * t + 6.0 * t * t)
		glory = clampf((chant.climbing - 6.0) / 24.0, 0.0, 1.0)
	else:
		glory = 0.0
	if chant.over:
		awake = minf(awake + dt / 5.0, 1.0)
	_doors[0].rotation.y = open * 1.75
	_doors[1].rotation.y = -open * 1.75
	for w: Array in _wheels:
		w[0].rotation.z += w[1] * dt * (0.25 + glory * 1.5) * (1.0 - awake * 0.9)
	_crank += dt * (0.15 + 0.45 * glory) * (1.0 - awake)
	for k in _strokes.size():
		_strokes[k].position.y = _strokes[k].get_meta("low") + 1.5 * sin(_crank * 2.0 + k * TAU / 6.0)
	var bright := 0.10 + 0.90 * glory * glory
	_sun.set_shader_parameter("power", bright * 1.5 * (1.0 - 0.45 * awake))
	for l in _lamps:
		l.power = bright * (1.0 - 0.5 * awake)
		l.trouble = 0.0
	_robes.set_shader_parameter("fervour", 0.0 if chant.over else 0.4 + chant.nearness)
	_pose(dt)
	if watched:
		_turn_round(dt)


## One after another, nearest first, without a sound.
func _turn_round(dt: float) -> void:
	for i in _where.size():
		var xf := _where[i]
		var d := xf.origin.distance_to(out.ear)
		_turned[i] = clampf(_turned[i] + dt * (0.35 if d < 4.0 + 6.0 * _turned[0] + awake * 30.0 else 0.0), 0.0, 1.0)
		if _turned[i] <= 0.0:
			continue
		var s := smoothstep(0.0, 1.0, _turned[i])
		var home := xf.basis.get_euler().y
		var to := atan2(out.ear.x - xf.origin.x, out.ear.z - xf.origin.z)
		var b := Basis(Vector3.UP, lerp_angle(home, to, s)) * Basis.from_scale(xf.basis.get_scale())
		_seats[i][0].set_instance_transform(_seats[i][1], Transform3D(b, xf.origin))


## Doors are in the way until they are not.
func blocks(p: Vector3) -> bool:
	return open < 0.35 and absf(p.z - _doors[0].position.z) < 1.0 and absf(p.x - _at.x) < DOOR + 2.0
