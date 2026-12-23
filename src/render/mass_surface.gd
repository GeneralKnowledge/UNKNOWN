class_name MassSurface
extends MeshInstance3D
## A flesh surface skinned to a cage of 162 simulated points.
## Used by the soft Amalgamation and, with a stiff cage, by hub bodies.

const CAGE := 162
const DETAIL := 3     ## extra subdivisions between cage and skin

static var cage_points: PackedVector3Array
static var cage_faces: PackedInt32Array
static var cage_edges: PackedInt32Array

var _mat: ShaderMaterial


static func prepare_cage() -> void:
	if not cage_points.is_empty():
		return
	var ico := MeshForge.icosphere(2)
	cage_points = ico.points
	cage_faces = ico.faces
	var seen := {}
	for f in range(0, cage_faces.size(), 3):
		for e in 3:
			var a := cage_faces[f + e]
			var b := cage_faces[f + (e + 1) % 3]
			var key := mini(a, b) * 1000 + maxi(a, b)
			if not seen.has(key):
				seen[key] = true
				cage_edges.append(mini(a, b))
				cage_edges.append(maxi(a, b))


## Buried anatomy as a list of capsules [a, b, radius, height] near the unit
## sphere: folded limbs, curved spines with vertebrae, ranks of ribs.
static func sculpt_anatomy(rng: RandomNumberGenerator, count: int) -> Array:
	var caps := []
	for _i in count:
		var u := Vector3(rng.randfn(), rng.randfn(), rng.randfn()).normalized()
		var t := u.cross(Vector3(rng.randfn(), rng.randfn(), rng.randfn())).normalized()
		var kind := rng.randf()
		if kind < 0.40:
			# A folded limb.
			var a := u
			for k in 3:
				var b := (a + t * rng.randf_range(0.28, 0.42)).normalized()
				caps.append([a, b, lerpf(0.095, 0.06, k / 2.0), 0.10])
				a = b
				t = t.rotated(a, rng.randf_range(0.6, 2.2) * (1.0 if k == 0 else -1.0))
		elif kind < 0.75:
			# A back: spine with ribs falling away from it.
			var a := u
			var bend := rng.randf_range(-0.12, 0.12)
			for k in 7:
				var b := (a + t * 0.095).normalized()
				caps.append([b, b, 0.036, 0.080])
				caps.append([a, b, 0.05, 0.03])
				var side := b.cross(t).normalized()
				for s in [-1.0, 1.0]:
					var m: Vector3 = (b + side * s * 0.17 - t * 0.05).normalized()
					var e: Vector3 = (m + side * s * 0.12 - t * 0.09).normalized()
					caps.append([b, m, 0.026, 0.052])
					caps.append([m, e, 0.024, 0.042])
				a = b
				t = (t.rotated(a, bend) - a * t.dot(a)).normalized()
		else:
			# A swollen lobe: shoulder, belly, skull under skin.
			caps.append([u, u, rng.randf_range(0.16, 0.30), rng.randf_range(0.08, 0.17)])
	return caps


static func _height(p: Vector3, caps: Array, near: PackedInt32Array) -> float:
	var h := 0.0
	for i in near:
		var c: Array = caps[i]
		var d := p.distance_to(Geometry3D.get_closest_point_to_segment(p, c[0], c[1]))
		var r: float = c[2] * 1.7
		if d < r:
			var k := 1.0 - (d * d) / (r * r)
			h = maxf(h, c[3] * k * k) if h > c[3] * 0.5 else h * 0.6 + c[3] * k * k
	return h


## The part of a skin that is the same for every mass: which cage points each
## vertex hangs from and by how much.
static var _n: PackedVector3Array
static var _uv: PackedVector2Array
static var _c0: PackedFloat32Array
static var _c1: PackedFloat32Array
static var _idx: PackedInt32Array


static func _prepare_skin() -> void:
	prepare_cage()
	if not _idx.is_empty():
		return
	var steps := 1 << DETAIL
	for f in range(0, cage_faces.size(), 3):
		var ia := cage_faces[f]
		var ib := cage_faces[f + 1]
		var ic := cage_faces[f + 2]
		var first := _n.size()
		for i in steps + 1:
			for j in steps + 1 - i:
				var wb := float(i) / steps
				var wc := float(j) / steps
				var wa := 1.0 - wb - wc
				var p := (cage_points[ia] * wa + cage_points[ib] * wb + cage_points[ic] * wc).normalized()
				_n.append(p)
				# Octahedral-ish unwrap in metres; seams hide in the mottling.
				_uv.append(Vector2(atan2(p.z, p.x) * 1.0, p.y * 1.6))
				_c0.append_array(PackedFloat32Array([ia, ib, ic]))
				_c1.append_array(PackedFloat32Array([wa, wb, wc]))
		var row := 0
		for i in steps:
			var len_i := steps + 1 - i
			for j in len_i - 1:
				var p0 := first + row + j
				var p1 := first + row + len_i + j
				_idx.append_array(PackedInt32Array([p0, p1, p0 + 1]))
				if j < len_i - 2:
					_idx.append_array(PackedInt32Array([p1, p1 + 1, p0 + 1]))
			row += len_i


## Height, its slope two ways and how deep in a crease: four half floats a vertex.
static func _relief(caps: Array, scale_m: float) -> PackedByteArray:
	var out := PackedByteArray()
	out.resize(_n.size() * 8)
	var per := _n.size() / (cage_faces.size() / 3)
	for f in range(0, cage_faces.size(), 3):
		var a := cage_points[cage_faces[f]]
		var b := cage_points[cage_faces[f + 1]]
		var c := cage_points[cage_faces[f + 2]]
		var mid := ((a + b + c) / 3.0).normalized()
		var near := PackedInt32Array()
		for i in caps.size():
			var cap: Array = caps[i]
			if mid.distance_to(Geometry3D.get_closest_point_to_segment(mid, cap[0], cap[1])) < cap[2] * 1.7 + 0.24:
				near.append(i)
		for q in range(f / 3 * per, (f / 3 + 1) * per):
			var p := _n[q]
			var h := _height(p, caps, near)
			var e := 0.08
			out.encode_half(q * 8, h * scale_m)
			out.encode_half(q * 8 + 2, (_height((p + (b - a) * e).normalized(), caps, near) - h) / e * scale_m)
			out.encode_half(q * 8 + 4, (_height((p + (c - a) * e).normalized(), caps, near) - h) / e * scale_m)
			out.encode_half(q * 8 + 6, clampf(0.75 - h * 13.0, 0.0, 0.75))
	return out


func setup(rng: RandomNumberGenerator, rest: PackedVector3Array, scale_m: float, anatomy: int) -> void:
	_prepare_skin()
	var name := "mass_%s" % ("%d %d %d %.4f" % [rng.seed, rng.state, anatomy, scale_m]).md5_text().left(12)
	var caps := sculpt_anatomy(rng, anatomy)
	var v := PackedVector3Array()
	v.resize(_n.size())
	for i in _n.size():
		v[i] = rest[int(_c0[i * 3])] * _c1[i * 3] + rest[int(_c0[i * 3 + 1])] * _c1[i * 3 + 1] + rest[int(_c0[i * 3 + 2])] * _c1[i * 3 + 2]
	var flags := (Mesh.ARRAY_CUSTOM_RGB_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT) \
			| (Mesh.ARRAY_CUSTOM_RGB_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM1_SHIFT) \
			| (Mesh.ARRAY_CUSTOM_RGBA_HALF << Mesh.ARRAY_FORMAT_CUSTOM2_SHIFT)
	mesh = MeshForge._commit(v, _n, _idx, {Mesh.ARRAY_TEX_UV: Transform2D.IDENTITY.scaled(Vector2.ONE * scale_m) * _uv,
			Mesh.ARRAY_CUSTOM0: _c0, Mesh.ARRAY_CUSTOM1: _c1,
			Mesh.ARRAY_CUSTOM2: Forms.numbers(name, _relief.bind(caps, scale_m))}, flags)
	_mat = Tissue.material("mass")
	Tissue.complexion(_mat, rng.seed)
	material_override = _mat
	top_level = true


func upload(pos: PackedVector3Array, normals: PackedVector3Array, strain: PackedFloat32Array, box: AABB) -> void:
	var a := PackedVector4Array()
	var b := PackedVector4Array()
	a.resize(CAGE)
	b.resize(CAGE)
	for i in CAGE:
		var p := pos[i]
		var m := normals[i]
		a[i] = Vector4(p.x, p.y, p.z, strain[i])
		b[i] = Vector4(m.x, m.y, m.z, 0.0)
	_mat.set_shader_parameter("cage_pos", a)
	_mat.set_shader_parameter("cage_nrm", b)
	custom_aabb = box


func held() -> Variant:
	return [_mat.get_shader_parameter("cage_pos"), _mat.get_shader_parameter("cage_nrm")]


func show_held(v: Variant) -> void:
	_mat.set_shader_parameter("cage_pos", v[0])
	_mat.set_shader_parameter("cage_nrm", v[1])
