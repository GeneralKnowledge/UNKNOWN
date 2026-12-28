class_name CaveField
extends RefCounted
## The cave as a signed distance field: positive in open air, negative in rock.
##
## Everything physical asks this one field. Mesh, body collision, footholds,
## line of sight and impact prediction all agree because they share it, and a
## query is a handful of array reads rather than a physics-server round trip.

const CELL := 0.7
const SOLID := -4.0

var layout: CaveLayout
var baked: CaveBake           ## if this one was worked out beforehand
var origin: Vector3
var nx: int
var ny: int
var nz: int
var data: PackedFloat32Array
var _slabs: Array[PackedFloat32Array] = []
var _sy: int
var _sz: int
var _broad: FastNoiseLite
var _fine: FastNoiseLite


static func create(p_layout: CaveLayout, fresh := false) -> CaveField:
	var f := CaveField.new()
	f.layout = p_layout
	f.origin = p_layout.bounds.position
	f.nx = int(p_layout.bounds.size.x / CELL) + 1
	f.ny = int(p_layout.bounds.size.y / CELL) + 1
	f.nz = int(p_layout.bounds.size.z / CELL) + 1
	f._sy = f.nx
	f._sz = f.nx * f.ny
	f.baked = null if fresh else CaveBake.find(p_layout)
	if f.baked:
		f.data = f.baked.unpack()
	else:
		f._carve()
	return f


func _carve() -> void:
	_broad = FastNoiseLite.new()
	_broad.seed = 11
	_broad.frequency = 0.09
	_broad.fractal_octaves = 2
	_fine = FastNoiseLite.new()
	_fine.seed = 5
	_fine.noise_type = FastNoiseLite.TYPE_CELLULAR
	_fine.frequency = 0.22
	_fine.fractal_octaves = 1
	_slabs.resize(nz)
	var id := WorkerThreadPool.add_group_task(_carve_slab, nz)
	WorkerThreadPool.wait_for_group_task_completion(id)
	data = PackedFloat32Array()
	for s in _slabs:
		data.append_array(s)
	_slabs.clear()


func _carve_slab(k: int) -> void:
	var out := PackedFloat32Array()
	out.resize(nx * ny)
	out.fill(SOLID)
	var z := origin.z + k * CELL
	if layout.sculpt.is_valid():
		for j in ny:
			for i in nx:
				var edge := i < 2 or j < 2 or k < 2 or i > nx - 3 or j > ny - 3 or k > nz - 3
				var d: float = layout.sculpt.call(Vector3(origin.x + i * CELL, origin.y + j * CELL, z))
				out[i + j * nx] = clampf(d, SOLID, -1.0 if edge else INF)
		_slabs[k] = out
		return
	for r in layout.rooms:
		_carve_capsule(out, z, r.pos, r.pos, r.radius, r.flat)
	for pit in layout.pits:
		_carve_capsule(out, z, pit[0], pit[0], pit[1], pit[2])
	for h in layout.hollows:
		_carve_capsule(out, z, h[0], h[1], h[2], h[3])
	for t in layout.tunnels:
		_carve_capsule(out, z, t.from, t.to, t.radius, t.flat)
	for j in ny:
		var y := origin.y + j * CELL
		for i in nx:
			var at := i + j * nx
			var d := out[at]
			if d <= SOLID:
				continue
			var p := Vector3(origin.x + i * CELL, y, z)
			d += _broad.get_noise_3dv(p) * 1.1 + (_fine.get_noise_3dv(p) + 0.6) * 0.45
			out[at] = d
	for rock in layout.rocks:
		var a: Vector3 = rock[0]
		var b: Vector3 = rock[1]
		var radius: float = rock[2]
		if z < minf(a.z, b.z) - radius - 5.0 or z > maxf(a.z, b.z) + radius + 5.0:
			continue
		for j in ny:
			for i in nx:
				var at := i + j * nx
				if out[at] <= SOLID:
					continue
				var p := Vector3(origin.x + i * CELL, origin.y + j * CELL, z)
				if p.x < minf(a.x, b.x) - radius - 5.0 or p.x > maxf(a.x, b.x) + radius + 5.0:
					continue
				var q := Geometry3D.get_closest_point_to_segment(p, a, b)
				var d := p.distance_to(q) - radius - _broad.get_noise_3dv(p * 2.3) * 0.7
				# Smooth minimum, so that pillars flare into floor and ceiling.
				var h := clampf(0.5 + 0.5 * (out[at] - d) / 0.8, 0.0, 1.0)
				out[at] = lerpf(out[at], d, h) - 0.8 * h * (1.0 - h)
	for b in layout.built:
		_build(out, z, b)
	for q in layout.bored:
		_bore(out, z, q[0], q[1], q[2])
	# Seal the border.
	for j in ny:
		for i in nx:
			if i < 2 or j < 2 or k < 2 or i > nx - 3 or j > ny - 3 or k > nz - 3:
				out[i + j * nx] = minf(out[i + j * nx], -1.0)
	_slabs[k] = out


## What somebody cut. Nothing wanders in it.
func _build(out: PackedFloat32Array, z: float, b: Array) -> void:
	var lo: Vector3 = b[0]
	var hi: Vector3 = b[0] + b[1] if b.size() == 2 else b[1]
	var wide := 0.0 if b.size() == 2 else maxf(b[2], b[3])
	var box := AABB(lo, Vector3.ZERO).expand(hi).grow(wide + 3.0)
	if z < box.position.z or z > box.end.z:
		return
	for j in ny:
		var y := origin.y + j * CELL
		if y < box.position.y or y > box.end.y:
			continue
		for i in nx:
			var p := Vector3(origin.x + i * CELL, y, z)
			if p.x < box.position.x or p.x > box.end.x:
				continue
			var d: float
			var above := y - lo.y
			var over: bool               # whether this is under or above its floor
			if b.size() == 2:
				d = minf(minf(minf(p.x - lo.x, hi.x - p.x), minf(p.z - lo.z, hi.z - p.z)), minf(above, hi.y - y))
				over = p.x > lo.x and p.x < hi.x and p.z > lo.z and p.z < hi.z
			else:
				var on := hi - lo
				var t := clampf((p - lo).dot(on) / on.length_squared(), 0.0, 1.0)
				var r := lerpf(b[2], b[3], t)
				var q := lo + on * t + Vector3.UP * r * 0.75
				d = minf(r - p.distance_to(q), above)
				over = Vector2(p.x - q.x, p.z - q.z).length() < r
			var at := i + j * nx
			out[at] = maxf(out[at], maxf(d, SOLID))
			if over:
				out[at] = minf(out[at], above) if above < 1.4 else out[at]


## Straight down, through whatever floor there is.
func _bore(out: PackedFloat32Array, z: float, top: Vector3, radius: float, bottom: float) -> void:
	if absf(z - top.z) > radius + 3.0:
		return
	for j in ny:
		var y := origin.y + j * CELL
		if y < bottom - 3.0 or y > top.y + 1.5:
			continue
		for i in nx:
			var x := origin.x + i * CELL
			if absf(x - top.x) > radius + 3.0:
				continue
			var at := i + j * nx
			var d := minf(radius - Vector2(x - top.x, z - top.z).length(), y - bottom)
			out[at] = maxf(out[at], maxf(d, SOLID))


func _carve_capsule(out: PackedFloat32Array, z: float, a: Vector3, b: Vector3,
		radius: float, flat: float) -> void:
	var pad := radius - SOLID
	if z < minf(a.z, b.z) - pad or z > maxf(a.z, b.z) + pad:
		return
	var i0 := maxi(0, int((minf(a.x, b.x) - pad - origin.x) / CELL))
	var i1 := mini(nx - 1, int((maxf(a.x, b.x) + pad - origin.x) / CELL) + 1)
	var j0 := maxi(0, int((minf(a.y, b.y) - pad - origin.y) / CELL))
	var j1 := mini(ny - 1, int((maxf(a.y, b.y) + pad - origin.y) / CELL) + 1)
	var ab := b - a
	var inv := 1.0 / maxf(ab.length_squared(), 0.0001)
	for j in range(j0, j1 + 1):
		var y := origin.y + j * CELL
		for i in range(i0, i1 + 1):
			var p := Vector3(origin.x + i * CELL, y, z)
			var t := clampf((p - a).dot(ab) * inv, 0.0, 1.0)
			var q := p - a - ab * t
			q.y /= flat
			var d := radius - q.length()
			# Cut a floor below the axis.
			d = minf(d, (q.y + radius * 0.55) * flat)
			if d <= SOLID:
				continue
			var at := i + j * nx
			var o := out[at]
			var h := maxf(1.2 - absf(o - d), 0.0) / 1.2
			out[at] = maxf(o, d) + h * h * 0.3


## Distance to rock at p.
func dist(p: Vector3) -> float:
	var x := (p.x - origin.x) / CELL
	var y := (p.y - origin.y) / CELL
	var z := (p.z - origin.z) / CELL
	var i := int(x)
	var j := int(y)
	var k := int(z)
	if x < 0.0 or y < 0.0 or z < 0.0 or i >= nx - 1 or j >= ny - 1 or k >= nz - 1:
		return SOLID
	x -= i
	y -= j
	z -= k
	var o := i + j * _sy + k * _sz
	var a := lerpf(lerpf(data[o], data[o + 1], x), lerpf(data[o + _sy], data[o + _sy + 1], x), y)
	o += _sz
	var b := lerpf(lerpf(data[o], data[o + 1], x), lerpf(data[o + _sy], data[o + _sy + 1], x), y)
	return lerpf(a, b, z)


## xyz = unit normal pointing out of the rock, w = distance.
func probe(p: Vector3) -> Vector4:
	var x := (p.x - origin.x) / CELL
	var y := (p.y - origin.y) / CELL
	var z := (p.z - origin.z) / CELL
	var i := int(x)
	var j := int(y)
	var k := int(z)
	if x < 0.0 or y < 0.0 or z < 0.0 or i >= nx - 1 or j >= ny - 1 or k >= nz - 1:
		var inward := (layout.bounds.get_center() - p).normalized()
		return Vector4(inward.x, inward.y, inward.z, SOLID)
	x -= i
	y -= j
	z -= k
	var o := i + j * _sy + k * _sz
	var c000 := data[o]
	var c100 := data[o + 1]
	var c010 := data[o + _sy]
	var c110 := data[o + _sy + 1]
	o += _sz
	var c001 := data[o]
	var c101 := data[o + 1]
	var c011 := data[o + _sy]
	var c111 := data[o + _sy + 1]
	var x00 := lerpf(c000, c100, x)
	var x10 := lerpf(c010, c110, x)
	var x01 := lerpf(c001, c101, x)
	var x11 := lerpf(c011, c111, x)
	var y0 := lerpf(x00, x10, y)
	var y1 := lerpf(x01, x11, y)
	var n := Vector3(
		lerpf(lerpf(c100 - c000, c110 - c010, y), lerpf(c101 - c001, c111 - c011, y), z),
		lerpf(x10 - x00, x11 - x01, z),
		y1 - y0).normalized()
	if n == Vector3.ZERO:
		n = Vector3.UP
	return Vector4(n.x, n.y, n.z, lerpf(y0, y1, z))


## Slide p along the gradient until it rests on the rock face.
func to_surface(p: Vector3) -> Vector3:
	for _i in 4:
		var s := probe(p)
		p -= Vector3(s.x, s.y, s.z) * s.w
		if absf(s.w) < 0.02:
			break
	return p


## Distance travelled along dir before a sphere of `radius` touches rock.
func trace(from: Vector3, dir: Vector3, reach: float, radius := 0.0) -> float:
	var t := 0.0
	for _i in 40:
		var d := dist(from + dir * t) - radius
		if d < 0.04:
			return t
		t += maxf(d * 0.85, 0.05)
		if t >= reach:
			return reach
	return t


func sees(a: Vector3, b: Vector3) -> bool:
	var d := a.distance_to(b)
	return d < 0.1 or trace(a, (b - a) / d, d) >= d - 0.15


# --- Meshing -----------------------------------------------------------------

const CHUNK := 24
var _chunks: Array[Vector3i] = []
var _meshes: Array = []


## Naive surface nets, one mesh per chunk, built on worker threads.
func build_meshes() -> Array[ArrayMesh]:
	if baked:
		return baked.meshes
	_chunks.clear()
	for k in range(1, nz - 1, CHUNK):
		for j in range(1, ny - 1, CHUNK):
			for i in range(1, nx - 1, CHUNK):
				_chunks.append(Vector3i(i, j, k))
	_meshes.clear()
	_meshes.resize(_chunks.size())
	var id := WorkerThreadPool.add_group_task(_mesh_chunk, _chunks.size())
	WorkerThreadPool.wait_for_group_task_completion(id)
	var out: Array[ArrayMesh] = []
	for arrays in _meshes:
		if arrays != null:
			var m := ArrayMesh.new()
			m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], {}, Mesh.ARRAY_FLAG_COMPRESS_ATTRIBUTES)
			out.append(m)
	_meshes.clear()
	return out


func _mesh_chunk(c: int) -> void:
	var lo := _chunks[c]
	var hi := Vector3i(mini(lo.x + CHUNK, nx - 1), mini(lo.y + CHUNK, ny - 1), mini(lo.z + CHUNK, nz - 1))
	var w := CHUNK + 1
	var ids := PackedInt32Array()
	ids.resize(w * w * w)
	ids.fill(-1)
	var verts := PackedVector3Array()
	var normals := PackedVector3Array()
	var offs := PackedInt32Array([0, 1, _sy, _sy + 1, _sz, _sz + 1, _sz + _sy, _sz + _sy + 1])
	var edges := PackedInt32Array([0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7])
	for k in range(lo.z - 1, hi.z):
		for j in range(lo.y - 1, hi.y):
			for i in range(lo.x - 1, hi.x):
				var o := i + j * _sy + k * _sz
				var mask := 0
				for v in 8:
					if data[o + offs[v]] > 0.0:
						mask |= 1 << v
				if mask == 0 or mask == 255:
					continue
				var sum := Vector3.ZERO
				var count := 0
				for e in 12:
					var a := edges[e * 2]
					var b := edges[e * 2 + 1]
					if ((mask >> a) & 1) == ((mask >> b) & 1):
						continue
					var da := data[o + offs[a]]
					var db := data[o + offs[b]]
					var t := da / (da - db)
					var pa := Vector3(a & 1, (a >> 1) & 1, a >> 2)
					var pb := Vector3(b & 1, (b >> 1) & 1, b >> 2)
					sum += pa.lerp(pb, t)
					count += 1
				var p := origin + (Vector3(i, j, k) + sum / count) * CELL
				ids[(i - lo.x + 1) + (j - lo.y + 1) * w + (k - lo.z + 1) * w * w] = verts.size()
				verts.append(p)
				var g := probe(p)
				normals.append(Vector3(g.x, g.y, g.z))
	if verts.is_empty():
		return
	var idx := PackedInt32Array()
	for k in range(lo.z, hi.z):
		for j in range(lo.y, hi.y):
			for i in range(lo.x, hi.x):
				var o := i + j * _sy + k * _sz
				var s := data[o] > 0.0
				var at := (i - lo.x + 1) + (j - lo.y + 1) * w + (k - lo.z + 1) * w * w
				if _open_above(origin + Vector3(i, j, k) * CELL):
					continue
				if s != (data[o + 1] > 0.0):
					_quad(idx, ids[at - w - w * w], ids[at - w * w], ids[at], ids[at - w], s)
				if s != (data[o + _sy] > 0.0):
					_quad(idx, ids[at - 1 - w * w], ids[at - 1], ids[at], ids[at - w * w], s)
				if s != (data[o + _sz] > 0.0):
					_quad(idx, ids[at - 1 - w], ids[at - w], ids[at], ids[at - 1], s)
	if idx.is_empty():
		return
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_INDEX] = idx
	if not layout.lined.is_empty():
		var over := PackedColorArray()
		for v in verts:
			over.append(layout.lining(v))
		if over.count(Color.WHITE) < over.size():
			arrays[Mesh.ARRAY_COLOR] = over
	_meshes[c] = arrays


func _open_above(p: Vector3) -> bool:
	for s in layout.skylights:
		if p.y > s[2] and Vector2(p.x - s[0].x, p.z - s[0].z).length() < s[1]:
			return true
	return false


func _quad(idx: PackedInt32Array, a: int, b: int, c: int, d: int, open_first: bool) -> void:
	if a < 0 or b < 0 or c < 0 or d < 0:
		return
	if open_first:
		idx.append_array(PackedInt32Array([a, b, c, a, c, d]))
	else:
		idx.append_array(PackedInt32Array([a, c, b, a, d, c]))
