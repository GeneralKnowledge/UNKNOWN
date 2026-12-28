class_name Props
extends Node3D
## What the survey left behind. Built from boxes, tubes and folded sheets.

var cave: CaveField
var out: Acoustics
var sight: Sightlines
var _mats := {}


func setup(p_cave: CaveField, p_out: Acoustics) -> void:
	cave = p_cave
	out = p_out


func paint(colour: Color, metal := 0.0, decay := 0.6) -> ShaderMaterial:
	var key := [colour, metal, decay]
	if not _mats.has(key):
		var m := Tissue.material("prop")
		m.set_shader_parameter("paint", colour)
		m.set_shader_parameter("metal", metal)
		m.set_shader_parameter("decay", decay)
		_mats[key] = m
	return _mats[key]


## A frame of reference standing on the floor below p.
func ground(p: Vector3, turn := 0.0, sink := 0.0) -> Node3D:
	var n := Node3D.new()
	var down := cave.trace(p, Vector3.DOWN, 30.0)
	n.position = p + Vector3.DOWN * (down + sink)
	n.rotation.y = turn
	add_child(n)
	if sight:
		sight.watch(n, AABB(n.position - Vector3(1.2, 0.5, 1.2), Vector3(2.4, 3.2, 2.4)))
	return n


func add(to: Node3D, mesh: Mesh, m: Material, at: Vector3, turn := Vector3.ZERO) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = m
	mi.position = at
	mi.rotation = turn
	# Nobody misses a tin at thirty metres, and there are hundreds of them.
	mi.visibility_range_end = clampf(mesh.get_aabb().size.length() * 26.0, 12.0, 70.0)
	to.add_child(mi)
	return mi


static func _ink(m: ShaderMaterial, what: String) -> Color:
	var c: Variant = m.get_shader_parameter(what)
	if not c is Color:
		return Color.BLACK
	# Only the desktop renderer works in linear light.
	return c if Quality.lite() else c.srgb_to_linear()


## Each thing here is made of ten or twenty pieces, and every piece is a separate
## order to the graphics card. Once everything stands where it will stay, the
## pieces of a thing become one mesh that carries its own paint. A lamp's glass
## is left alone, because it changes.
func combine() -> void:
	var glass := {}
	for l: Lamp in find_children("*", "Lamp", true, false):
		glass[l.bulb] = true
	var one := Tissue.material("prop").duplicate() as ShaderMaterial
	one.set_shader_parameter("painted", 1.0)
	var looks := {}               ## material -> what it comes to, asked once
	for n in get_children():
		if n is MeshInstance3D or n is Label3D or n.is_queued_for_deletion():
			continue
		var pieces := n.get_children().filter(func(c: Node) -> bool:
			return c.get_class() == "MeshInstance3D" and c.get_child_count() == 0 and c.material_override is ShaderMaterial \
					and c.material_override.shader == one.shader and not glass.has(c.material_override))
		if pieces.size() < 2:
			continue
		var at := PackedVector3Array()
		var normals := PackedVector3Array()
		var red_green := PackedVector2Array()
		var blue_decay := PackedVector2Array()
		var shine := PackedColorArray()
		var grain := PackedFloat32Array()
		var index := PackedInt32Array()
		for c: MeshInstance3D in pieces:
			var m: ShaderMaterial = c.material_override
			if not looks.has(m):
				var power: Variant = m.get_shader_parameter("shine_power")
				var shining := _ink(m, "shine") * (0.0 if power == null else float(power))
				shining.a = m.get_shader_parameter("metal")
				looks[m] = [_ink(m, "paint"), shining, m.get_shader_parameter("decay")]
			var paint_of: Color = looks[m][0]
			var glow: Color = looks[m][1]
			var turned := c.transform.basis.inverse().transposed()
			for s in c.mesh.get_surface_count():
				var a := points(c.mesh, s)
				var first := at.size()
				# Wear follows each piece, not the whole, as the shader would have it.
				var was_at: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
				var was_facing: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
				var many := was_at.size()
				at.append_array(c.transform * was_at)
				normals.append_array(Transform3D(turned, Vector3.ZERO) * was_facing)
				red_green.append_array(_all_of(Vector2(paint_of.r, paint_of.g), many))
				blue_decay.append_array(_all_of(Vector2(paint_of.b, looks[m][2]), many))
				var gleam := PackedColorArray()
				gleam.resize(many)
				gleam.fill(glow)
				shine.append_array(gleam)
				var o := grain.size()
				grain.resize(o + many * 2)
				for k in many:
					var p := was_at[k]
					var w := was_facing[k].abs()
					var side := w.x > w.y and w.x > w.z
					grain[o] = p.z if side else p.x
					grain[o + 1] = p.z if not side and w.y > w.z else p.y
					o += 2
				if a[Mesh.ARRAY_INDEX] == null:
					index.append_array(PackedInt32Array(range(first, at.size())))
				else:
					var was: PackedInt32Array = a[Mesh.ARRAY_INDEX]
					var e := index.size()
					index.resize(e + was.size())
					for i in was:
						index[e] = first + i
						e += 1
			c.free()
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = at
		arrays[Mesh.ARRAY_NORMAL] = normals
		arrays[Mesh.ARRAY_TEX_UV] = red_green
		arrays[Mesh.ARRAY_TEX_UV2] = blue_decay
		arrays[Mesh.ARRAY_COLOR] = shine
		arrays[Mesh.ARRAY_CUSTOM0] = grain
		arrays[Mesh.ARRAY_INDEX] = index
		var whole := ArrayMesh.new()
		whole.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], {},
				Mesh.ARRAY_CUSTOM_RG_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
		add(n, whole, one, Vector3.ZERO)


static var _read := {}


## The arrays of a mesh. They have to be read back from the graphics card, and a
## browser stops and waits for each one, so every kind of shape is read once and
## boxes and rods of all sizes are the same one stretched.
static func points(mesh: Mesh, surface := 0) -> Array:
	var stretch := Vector3.ONE
	var key: Array = [mesh, surface]
	if mesh is BoxMesh and mesh.subdivide_width + mesh.subdivide_height + mesh.subdivide_depth == 0:
		stretch = mesh.size
		key = ["box"]
	elif mesh is CylinderMesh and mesh.top_radius == mesh.bottom_radius:
		stretch = Vector3(mesh.top_radius, mesh.height, mesh.top_radius)
		key = ["rod", mesh.radial_segments, mesh.rings, mesh.cap_top, mesh.cap_bottom]
	if not _read.has(key):
		var plain := mesh
		if key[0] is String:
			plain = mesh.duplicate()
			if plain is BoxMesh:
				plain.size = Vector3.ONE
			else:
				plain.top_radius = 1.0
				plain.bottom_radius = 1.0
				plain.height = 1.0
		_read[key] = plain.surface_get_arrays(surface)
	if stretch == Vector3.ONE:
		return _read[key]
	var out: Array = _read[key].duplicate()
	out[Mesh.ARRAY_VERTEX] = Transform3D(Basis.from_scale(stretch), Vector3.ZERO) * (out[Mesh.ARRAY_VERTEX] as PackedVector3Array)
	return out


static func _all_of(v: Vector2, many: int) -> PackedVector2Array:
	var out := PackedVector2Array()
	out.resize(many)
	out.fill(v)
	return out


func box(to: Node3D, size: Vector3, m: Material, at: Vector3, turn := Vector3.ZERO) -> MeshInstance3D:
	var b := BoxMesh.new()
	b.size = size
	return add(to, b, m, at, turn)


func rod(to: Node3D, a: Vector3, b: Vector3, r: float, m: Material) -> void:
	if a.distance_to(b) < 0.002:
		return
	var c := CylinderMesh.new()
	c.top_radius = r
	c.bottom_radius = r
	c.height = a.distance_to(b)
	c.radial_segments = 8
	c.rings = 1
	var mi := add(to, c, m, (a + b) * 0.5)
	var y := (b - a).normalized()
	var x := y.cross(Vector3(0.3, 0.1, 0.9)).normalized()
	mi.basis = Basis(x, y, x.cross(y))


func crate(p: Vector3, turn: float, size := 0.6) -> void:
	var n := ground(p, turn, 0.03)
	var wood := paint(Color(0.17, 0.15, 0.10), 0.0, 0.7)
	box(n, Vector3(size * 1.4, size * 0.8, size), wood, Vector3(0, size * 0.4, 0))
	for s in [-1.0, 1.0]:
		box(n, Vector3(0.05, size * 0.84, size * 1.05), paint(Color(0.10, 0.11, 0.11), 1.0, 0.8), Vector3(s * size * 0.5, size * 0.4, 0))


## A tent that something leaned on.
func tent(p: Vector3, turn: float, collapse: float) -> void:
	var n := ground(p, turn)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var w := 14
	var h := 10
	var pt := func(i: int, j: int) -> Vector3:
		var u := float(i) / w
		var v := float(j) / h
		var ridge := 1.45 * (1.0 - collapse * smoothstep(0.25, 0.9, u))
		var side := v * 2.0 - 1.0
		var y := ridge * (1.0 - pow(absf(side), 1.15))
		y -= 0.16 * sin(u * PI * 3.0) * sin(v * PI) * (0.4 + collapse)
		return Vector3((u - 0.5) * 2.7, maxf(y, 0.02 + 0.05 * sin(u * 20.0) * collapse), side * 1.15)
	for i in w:
		for j in h:
			var a: Vector3 = pt.call(i, j)
			var b: Vector3 = pt.call(i + 1, j)
			var c: Vector3 = pt.call(i + 1, j + 1)
			var d: Vector3 = pt.call(i, j + 1)
			for q: Vector3 in [a, c, b, a, d, c]:
				st.add_vertex(q)
	st.index()
	st.generate_normals()
	add(n, st.commit(), paint(Color(0.24, 0.19, 0.08), 0.0, 0.75), Vector3.ZERO)
	rod(n, Vector3(-1.3, 0, 0), Vector3(-1.3, 1.5, 0), 0.02, paint(Color(0.3, 0.3, 0.3), 1.0, 0.4))


func bedroll(p: Vector3, turn: float) -> void:
	var n := ground(p, turn)
	var c := CapsuleMesh.new()
	c.radius = 0.28
	c.height = 1.9
	var mi := add(n, c, paint(Color(0.09, 0.11, 0.12), 0.0, 0.5), Vector3(0, 0.07, 0), Vector3(PI / 2, 0, 0))
	mi.scale.z = 0.45


## `up`: how high whatever it stands on is.
func lantern(p: Vector3, lamp: Lamp, up := 0.0) -> void:
	var n := ground(p, 0.0, -up)
	var iron := paint(Color(0.12, 0.12, 0.11), 1.0, 0.7)
	var glass := paint(Color(0.5, 0.45, 0.3), 0.0, 0.2).duplicate()
	var c := CylinderMesh.new()
	c.top_radius = 0.07
	c.bottom_radius = 0.07
	c.height = 0.16
	add(n, c, glass, Vector3(0, 0.17, 0))
	for y in [0.05, 0.28]:
		var r := CylinderMesh.new()
		r.top_radius = 0.09
		r.bottom_radius = 0.10
		r.height = 0.06
		add(n, r, iron, Vector3(0, y, 0))
	lamp.bulb = glass
	lamp.position = Vector3(0, 0.35, 0)
	n.add_child(lamp)
	lamp.wire(out)


## Tripod work light. Returns the node so that a beam can be hung on it.
func work_light(p: Vector3, turn: float, lamp: Lamp) -> Node3D:
	var n := ground(p, turn)
	var iron := paint(Color(0.30, 0.24, 0.05), 1.0, 0.6)
	for k in 3:
		var a := TAU * k / 3.0
		rod(n, Vector3(0, 1.5, 0), Vector3(cos(a) * 0.6, 0, sin(a) * 0.6), 0.018, iron)
	rod(n, Vector3(0, 1.4, 0), Vector3(0, 2.1, 0), 0.02, iron)
	var glass := paint(Color(0.4, 0.4, 0.36), 0.0, 0.2).duplicate()
	for s in [-1.0, 1.0]:
		box(n, Vector3(0.40, 0.28, 0.14), iron, Vector3(s * 0.26, 2.1, 0.05))
		box(n, Vector3(0.34, 0.22, 0.02), glass, Vector3(s * 0.26, 2.1, -0.03))
	lamp.bulb = glass
	lamp.position = Vector3(0, 2.1, -0.35)
	n.add_child(lamp)
	lamp.wire(out)
	for s in [-1.0, 1.0]:
		n.add_child(Shaft.make(Vector3(s * 0.26, 2.1, -0.05), Vector3(s * 1.7, 1.5, -11.0), 0.15, 2.4, Color.WHITE, 0.45, lamp))
	return n


## A strip light hanging by what is left of its chain.
func strip_light(p: Vector3, turn: float, lamp: Lamp) -> void:
	var up := cave.trace(p, Vector3.UP, 30.0)
	var n := Node3D.new()
	n.position = p
	n.rotation = Vector3(0, turn, 0.16)
	add_child(n)
	var iron := paint(Color(0.22, 0.24, 0.23), 1.0, 0.7)
	var glass := paint(Color(0.4, 0.42, 0.4), 0.0, 0.3).duplicate()
	box(n, Vector3(1.5, 0.07, 0.24), iron, Vector3.ZERO)
	var c := CylinderMesh.new()
	c.top_radius = 0.025
	c.bottom_radius = 0.025
	c.height = 1.35
	add(n, c, glass, Vector3(0, -0.06, 0), Vector3(0, 0, PI / 2))
	for s in [-0.6, 0.6]:
		rod(n, Vector3(s, 0, 0), Vector3(s * 0.9, minf(up, 6.0), 0), 0.008, iron)
	lamp.bulb = glass
	lamp.position = Vector3(0, -0.25, 0)
	n.add_child(lamp)
	lamp.wire(out)


func beacon(p: Vector3, lamp: Lamp) -> void:
	var n := Node3D.new()
	n.position = p
	add_child(n)
	var glass := paint(Color(0.25, 0.03, 0.02), 0.0, 0.2).duplicate()
	var s := SphereMesh.new()
	s.radius = 0.09
	s.height = 0.18
	add(n, s, glass, Vector3.ZERO)
	lamp.bulb = glass
	lamp.position = Vector3(0, 0.0, 0)
	n.add_child(lamp)
	lamp.wire(out)


func generator(p: Vector3, turn: float) -> Node3D:
	var n := ground(p, turn)
	var body := paint(Color(0.20, 0.17, 0.05), 1.0, 0.65)
	var dark := paint(Color(0.06, 0.06, 0.06), 1.0, 0.5)
	box(n, Vector3(1.5, 0.8, 0.75), body, Vector3(0, 0.55, 0))
	box(n, Vector3(1.6, 0.08, 0.85), dark, Vector3(0, 0.12, 0))
	var c := CylinderMesh.new()
	c.top_radius = 0.24
	c.bottom_radius = 0.24
	c.height = 0.7
	add(n, c, dark, Vector3(0.35, 1.05, 0), Vector3(0, 0, PI / 2))
	rod(n, Vector3(-0.55, 0.9, 0.2), Vector3(-0.55, 1.7, 0.2), 0.05, dark)
	for k in 5:
		box(n, Vector3(0.9, 0.03, 0.02), dark, Vector3(-0.15, 0.35 + k * 0.09, 0.385))
	return n


## Racks of equipment, some lights still answering.
func rack(p: Vector3, turn: float, lean := 0.0) -> void:
	var n := ground(p, turn)
	n.rotation.z = lean
	var steel := paint(Color(0.13, 0.15, 0.15), 1.0, 0.55)
	box(n, Vector3(0.7, 1.9, 0.6), steel, Vector3(0, 0.95, 0))
	for k in 7:
		var led := paint(Color(0.02, 0.02, 0.02), 0.0, 0.0).duplicate()
		led.set_shader_parameter("shine", Color(0.6, 0.05, 0.02) if (k * 7) % 3 else Color(0.35, 0.4, 0.05))
		led.set_shader_parameter("shine_power", 1.4 if (k * 5) % 4 else 0.0)
		box(n, Vector3(0.6, 0.16, 0.02), paint(Color(0.07, 0.08, 0.08), 1.0, 0.4), Vector3(0, 0.35 + k * 0.22, 0.31))
		box(n, Vector3(0.02, 0.02, 0.02), led, Vector3(-0.22 + 0.06 * (k % 4), 0.35 + k * 0.22, 0.325))


func table(p: Vector3, turn: float) -> Node3D:
	var n := ground(p, turn)
	var steel := paint(Color(0.18, 0.18, 0.16), 1.0, 0.7)
	box(n, Vector3(1.7, 0.05, 0.8), steel, Vector3(0, 0.78, 0))
	for x in [-0.78, 0.78]:
		for z in [-0.34, 0.34]:
			rod(n, Vector3(x, 0, z), Vector3(x, 0.78, z), 0.025, steel)
	return n


func hoist(p: Vector3) -> Node3D:
	var n := ground(p)
	var steel := paint(Color(0.26, 0.20, 0.05), 1.0, 0.7)
	box(n, Vector3(2.0, 0.08, 2.0), steel, Vector3(0, 0.06, 0))
	for x in [-0.95, 0.95]:
		for z in [-0.95, 0.95]:
			rod(n, Vector3(x, 0, z), Vector3(x, 2.5, z), 0.045, steel)
		for y in [0.5, 1.0]:
			rod(n, Vector3(x, y, -0.95), Vector3(x, y, 0.95), 0.025, steel)
	box(n, Vector3(2.0, 0.06, 2.0), steel, Vector3(0, 2.5, 0))
	var up := cave.trace(n.position + Vector3.UP * 3.0, Vector3.UP, 30.0)
	rod(n, Vector3(0, 2.5, 0), Vector3(0, 3.0 + up, 0), 0.03, paint(Color(0.08, 0.08, 0.08), 1.0, 0.4))
	return n


## A cable laid along the floor by someone who wanted to find the way back.
func cable(way: PackedVector3Array) -> void:
	var pts := PackedVector3Array()
	for i in way.size() - 1:
		var n := maxi(int(way[i].distance_to(way[i + 1]) / 0.9), 1)
		for k in n:
			var p := way[i].lerp(way[i + 1], float(k) / n)
			p += Vector3(sin(pts.size() * 0.6) * 0.5, 0, cos(pts.size() * 0.43) * 0.5)
			p.y += 0.5
			if cave.dist(p) > 0.05:
				pts.append(p + Vector3.DOWN * (cave.trace(p, Vector3.DOWN, 12.0) - 0.02))
	if pts.size() < 3:
		return
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in pts.size():
		var d := (pts[mini(i + 1, pts.size() - 1)] - pts[maxi(i - 1, 0)]).normalized()
		var x := d.cross(Vector3.UP).normalized()
		var y := x.cross(d)
		for k in 6:
			var a := TAU * k / 5.0
			var o := x * cos(a) + y * sin(a)
			st.set_normal(o)
			st.add_vertex(pts[i] + o * 0.022)
	for i in pts.size() - 1:
		for k in 5:
			var o := i * 6 + k
			for q in [o, o + 1, o + 6, o + 1, o + 7, o + 6]:
				st.add_index(q)
	add(self, st.commit(), paint(Color(0.30, 0.06, 0.02), 0.0, 0.35), Vector3.ZERO)


## Paper. Pale enough to catch a torch.
func paper(p: Vector3, turn: float) -> Vector3:
	var n := ground(p, turn)
	var q := BoxMesh.new()
	q.size = Vector3(0.24, 0.006, 0.32)
	add(n, q, paint(Color(0.62, 0.58, 0.46), 0.0, 0.25), Vector3(0, 0.03, 0), Vector3(0.05, 0, 0.04))
	return n.position


## Marks cut into a wall: a tally somebody kept, that stops making sense.
func tally(from: Vector3, dir: Vector3, count: int) -> void:
	var p := from + dir * cave.trace(from, dir, 20.0)
	var s := cave.probe(p + (from - p).normalized() * 0.2)
	var n := Vector3(s.x, s.y, s.z)
	var x := Vector3.UP.cross(n).normalized()
	var y := n.cross(x)
	var chalk := paint(Color(0.55, 0.54, 0.48), 0.0, 0.3)
	var wall := Node3D.new()
	wall.position = p
	add_child(wall)
	for i in count:
		var col := i % 20
		var row := i / 20
		var at := p + x * (col * 0.075 + (col / 5) * 0.06 - 0.9) + y * (0.35 - row * 0.24)
		at = cave.to_surface(at)
		var b := BoxMesh.new()
		b.size = Vector3(0.012, 0.17 + 0.03 * sin(i * 3.0), 0.05)
		var mi := add(wall, b, chalk, at - p)
		mi.basis = Basis(x, y, n).rotated(n, 1.05 if i % 5 == 4 else 0.08 * sin(i * 5.0))


# --- The older expeditions -------------------------------------------------------------

func _tube(to: Node3D, at: PackedVector3Array, r: Callable, m: Material, sides := 8) -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var x := Vector3.RIGHT
	for i in at.size():
		var d := (at[mini(i + 1, at.size() - 1)] - at[maxi(i - 1, 0)]).normalized()
		x = (x - d * x.dot(d)).normalized() if absf(x.dot(d)) < 0.95 else d.cross(Vector3.UP).normalized()
		var y := d.cross(x)
		for k in sides + 1:
			var a := TAU * k / sides
			var o := x * cos(a) + y * sin(a)
			st.set_normal(o)
			st.set_uv(Vector2(float(k) / sides, i * 0.1))
			st.add_vertex(at[i] + o * float(r.call(float(i) / (at.size() - 1))))
	for i in at.size() - 1:
		for k in sides:
			var o := i * (sides + 1) + k
			for q in [o, o + sides + 1, o + 1, o + 1, o + sides + 1, o + sides + 2]:
				st.add_index(q)
	add(to, st.commit(), m, Vector3.ZERO)


## A surveyor's pole, banded so that it can be found again. Returns its foot.
func pole(p: Vector3) -> Vector3:
	var n := ground(p, 0.0, 0.05)
	n.rotation.z = 0.05
	for k in 7:
		rod(n, Vector3(0, k * 0.24, 0), Vector3(0, (k + 1) * 0.24, 0), 0.017,
				paint(Color(0.50, 0.06, 0.04) if k % 2 else Color(0.62, 0.60, 0.54), 0.0, 0.3))
	return n.position


func coil(p: Vector3) -> Node3D:
	var n := ground(p)
	var hemp := paint(Color(0.40, 0.33, 0.20), 0.0, 0.5)
	for k in 5:
		var pts := PackedVector3Array()
		for i in 25:
			var a := TAU * i / 24.0
			var r := 0.20 + 0.02 * sin(k * 2.0)
			pts.append(Vector3(cos(a) * r + 0.012 * sin(k * 3.0), 0.02 + k * 0.026 + 0.008 * sin(a * 3.0 + k), sin(a) * r))
		_tube(n, pts, func(_t: float) -> float: return 0.014, hemp, 6)
	return n


## Down from an anchor at the lip to whatever is underneath.
func rope(d: CaveLayout.Pitch) -> Node3D:
	var n := Node3D.new()
	add_child(n)
	var line := paint(Color(0.55, 0.50, 0.36), 0.0, 0.35)
	var end := d.line + Vector3.DOWN * (cave.trace(d.line, Vector3.DOWN, 60.0) - 0.1)
	var from := d.top + (d.line - d.top).normalized() * 0.6
	from += Vector3.DOWN * (cave.trace(from, Vector3.DOWN, 5.0) - 0.05)
	var lip := d.line + (d.top - d.line).normalized() * minf(d.hole * 0.8, d.line.distance_to(d.top))
	rod(n, from, lip + Vector3.UP * 0.1, 0.012, line)
	rod(n, lip + Vector3.UP * 0.1, d.line, 0.012, line)
	rod(n, d.line, end, 0.012, line)
	rod(n, from + Vector3.UP * 0.12, from - Vector3.UP * 0.2, 0.02, paint(Color(0.3, 0.3, 0.3), 1.0, 0.4))
	return n


func helmet(p: Vector3, turn: float) -> void:
	var n := ground(p, turn)
	var shell := SphereMesh.new()
	shell.radius = 0.15
	shell.height = 0.17
	shell.is_hemisphere = true
	add(n, shell, paint(Color(0.45, 0.30, 0.06), 0.0, 0.55), Vector3(0, 0.02, 0), Vector3(0.25, 0, 0.1))
	box(n, Vector3(0.05, 0.05, 0.04), paint(Color(0.1, 0.1, 0.1), 1.0, 0.4), Vector3(0, 0.10, -0.14))


func chair(p: Vector3, turn: float) -> void:
	var n := ground(p, turn)
	var wood := paint(Color(0.16, 0.10, 0.05), 0.0, 0.6)
	box(n, Vector3(0.42, 0.04, 0.42), wood, Vector3(0, 0.45, 0))
	box(n, Vector3(0.40, 0.14, 0.03), wood, Vector3(0, 0.86, 0.20))
	for x in [-0.18, 0.18]:
		rod(n, Vector3(x, 0, -0.18), Vector3(x, 0.45, -0.18), 0.018, wood)
		rod(n, Vector3(x, 0, 0.18), Vector3(x, 0.95, 0.20), 0.018, wood)


func ledger(p: Vector3, turn: float) -> void:
	var n := ground(p, turn)
	box(n, Vector3(0.42, 0.012, 0.28), paint(Color(0.10, 0.05, 0.03), 0.0, 0.6), Vector3(0, 0.01, 0))
	for s in [-1.0, 1.0]:
		box(n, Vector3(0.19, 0.03, 0.26), paint(Color(0.60, 0.54, 0.40), 0.0, 0.4), Vector3(s * 0.1, 0.03, 0), Vector3(0, 0, s * 0.10))


func boots(p: Vector3, turn: float, pairs := 1) -> void:
	var leather := paint(Color(0.09, 0.06, 0.04), 0.0, 0.7)
	for k in pairs:
		var n := ground(p + Vector3(k * 0.36, 0, 0.05 * sin(k * 2.0)).rotated(Vector3.UP, turn), turn)
		for s in [-0.07, 0.07]:
			box(n, Vector3(0.09, 0.07, 0.27), leather, Vector3(s, 0.035, 0))
			box(n, Vector3(0.09, 0.20, 0.11), leather, Vector3(s, 0.15, 0.08))


## Writing on rock. It was there before the rock closed over the end of it.
func writing(from: Vector3, dir: Vector3, text: String, size := 0.09, colour := Color(0.62, 0.60, 0.52)) -> void:
	var p := from + dir * cave.trace(from, dir, 24.0)
	var s := cave.probe(p + (from - p).normalized() * 0.4)
	var n := Vector3(s.x, s.y * 0.4, s.z).normalized()
	var l := Label3D.new()
	l.text = text
	l.font_size = 64
	l.pixel_size = size / 64.0
	l.line_spacing = -10.0
	l.modulate = colour
	l.outline_size = 0
	l.shaded = true
	l.alpha_cut = Label3D.ALPHA_CUT_DISCARD
	l.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	var x := Vector3.UP.cross(n).normalized()
	l.basis = Basis(x, n.cross(x), n).rotated(n, 0.22 * sin(p.x * 13.0 + p.y * 9.0)) * Basis(Vector3.RIGHT, Vector3(0.25 * sin(p.z * 17.0), 1, 0), Vector3.BACK)
	l.position = p + n * 0.07
	l.visibility_range_end = 14.0
	add_child(l)


## Hexagonal, and all of them leaning one way.
func crystals(centre: Vector3, radius: float, lean: Vector3, count: int) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 8
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(-1)
	for k in 6:
		var a := Vector3(cos(k * TAU / 6), 0, sin(k * TAU / 6))
		var b := Vector3(cos((k + 1) * TAU / 6), 0, sin((k + 1) * TAU / 6))
		var up := Vector3.UP * 0.82
		for q: Vector3 in [a, b + up, b, a, a + up, b + up, a + up, Vector3(0.15, 1, 0.1), b + up]:
			st.add_vertex(q)
	st.generate_normals()
	var where: Array[Transform3D] = []
	for _i in count:
		var dir := Vector3(rng.randfn(), rng.randfn() * 0.7, rng.randfn()).normalized()
		var at := centre + dir * cave.trace(centre, dir, radius * 2.0)
		if at.distance_to(centre) > radius * 1.7:
			continue
		var long := 0.3 + 2.3 * pow(rng.randf(), 2.6)
		if dir.y < -0.5 and at.distance_to(centre) < radius * 0.45:
			long = minf(long, 0.2)
		var y := (lean + Vector3(rng.randfn(), rng.randfn(), rng.randfn()) * 0.10).normalized()
		var x := y.cross(Vector3(0.3, 0.2, 0.9)).normalized()
		var w := long * rng.randf_range(0.06, 0.11) + 0.02
		where.append(Transform3D(Basis(x * w, y * long, x.cross(y) * w), at - y * long * 0.25))
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = st.commit()
	mm.instance_count = where.size()
	for i in where.size():
		mm.set_instance_transform(i, where[i])
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = paint(Color(0.42, 0.50, 0.54), 0.35, 0.0)
	mi.visibility_range_end = 50.0
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)


## Pairs of ribs down a chamber, each as tall as the roof lets it be.
func ribs(a: Vector3, b: Vector3, pairs: int, m: Material) -> void:
	var along := (b - a).normalized()
	var side := along.cross(Vector3.UP).normalized()
	for k in pairs:
		var c := a.lerp(b, (k + 0.5) / pairs)
		var foot := c + Vector3.DOWN * cave.trace(c, Vector3.DOWN, 12.0)
		var tall := minf(cave.trace(c, Vector3.UP, 20.0) + c.y - foot.y, 8.0) * lerpf(0.72, 0.9, sin(PI * (k + 0.5) / pairs))
		var wide := minf(minf(cave.trace(c, side, 12.0), cave.trace(c, -side, 12.0)) * 0.72, 4.2)
		for s in [-1.0, 1.0]:
			var pts := PackedVector3Array()
			for i in 15:
				var t := i / 14.0
				var arc := t * 2.35
				pts.append(foot + side * s * wide * (sin(arc) * 0.95 + 0.12) + Vector3.UP * (tall * 0.5 * (1.0 - cos(arc)) * 1.12 - 0.3) + along * (0.35 * t * t + 0.1 * sin(k * 2.0)))
			_tube(self, pts, func(t: float) -> float: return (0.17 - 0.10 * t) * (1.0 + 0.08 * sin(t * 30.0)), m, 9)
