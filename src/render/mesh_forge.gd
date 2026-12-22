class_name MeshForge
## Every mesh in the project is made here, from code.

static var _hand: ArrayMesh
static var _head: ArrayMesh


static func _commit(verts: PackedVector3Array, normals: PackedVector3Array, idx: PackedInt32Array,
		extra := {}, flags := 0) -> ArrayMesh:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = verts
	a[Mesh.ARRAY_NORMAL] = normals
	a[Mesh.ARRAY_INDEX] = idx
	for k in extra:
		a[k] = extra[k]
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, flags)
	return m


## Placeholder tube: only the UVs matter, chain.gdshader places the vertices.
static func tube(rings: int, sides: int) -> ArrayMesh:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()
	var idx := PackedInt32Array()
	for r in rings + 1:
		for s in sides + 1:
			var a := TAU * s / sides
			v.append(Vector3(sin(a), float(r) / rings, cos(a)))
			n.append(Vector3(sin(a), 0, cos(a)))
			uv.append(Vector2(float(s) / sides, float(r) / rings))
	var w := sides + 1
	for r in rings:
		for s in sides:
			var i := r * w + s
			idx.append_array(PackedInt32Array([i, i + w, i + 1, i + 1, i + w, i + w + 1]))
	return _commit(v, n, idx, {Mesh.ARRAY_TEX_UV: uv})


## Returns {points, faces, parents}: a subdivided icosahedron.
static func icosphere(level: int) -> Dictionary:
	var t := (1.0 + sqrt(5.0)) / 2.0
	var pts := PackedVector3Array()
	for p in [Vector3(-1, t, 0), Vector3(1, t, 0), Vector3(-1, -t, 0), Vector3(1, -t, 0),
			Vector3(0, -1, t), Vector3(0, 1, t), Vector3(0, -1, -t), Vector3(0, 1, -t),
			Vector3(t, 0, -1), Vector3(t, 0, 1), Vector3(-t, 0, -1), Vector3(-t, 0, 1)]:
		pts.append(p.normalized())
	# Clockwise from outside, as Godot expects.
	var ccw := [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6,
			7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1]
	var faces := PackedInt32Array()
	for i in range(0, ccw.size(), 3):
		faces.append_array(PackedInt32Array([ccw[i], ccw[i + 2], ccw[i + 1]]))
	for _l in level:
		var mids := {}
		var next := PackedInt32Array()
		for f in range(0, faces.size(), 3):
			var c := [faces[f], faces[f + 1], faces[f + 2]]
			var m := []
			for e in 3:
				var a: int = c[e]
				var b: int = c[(e + 1) % 3]
				var key := mini(a, b) * 65536 + maxi(a, b)
				if not mids.has(key):
					mids[key] = pts.size()
					pts.append((pts[a] + pts[b]).normalized())
				m.append(mids[key])
			next.append_array(PackedInt32Array([c[0], m[0], m[2], m[0], c[1], m[1], m[2], m[1], c[2], m[0], m[1], m[2]]))
		faces = next
	return {points = pts, faces = faces}


## Wrist at the origin, fingers along +Y, palm facing -Z, about 1 unit long.
static func hand() -> ArrayMesh:
	if _hand:
		return _hand
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	var c0 := PackedFloat32Array()
	var idx := PackedInt32Array()
	# base, fan angle, length, radius
	var digits := [
		[Vector3(0.0, 0.0, 0.0), 0.0, 0.0, 0.0],
		[Vector3(-0.155, 0.40, 0.0), -0.16, 0.50, 0.046],
		[Vector3(-0.052, 0.44, 0.0), -0.04, 0.58, 0.049],
		[Vector3(0.052, 0.43, 0.0), 0.06, 0.53, 0.047],
		[Vector3(0.150, 0.38, 0.0), 0.20, 0.42, 0.041],
		[Vector3(-0.17, 0.12, -0.02), -0.80, 0.42, 0.055],
	]
	for d in digits.size():
		var base: Vector3 = digits[d][0]
		var fan: float = digits[d][1]
		var length: float = digits[d][2]
		var radius: float = digits[d][3]
		var palm := d == 0
		var rings := 7 if palm else 12
		var sides := 10 if palm else 7
		var first := v.size()
		for r in rings + 1:
			var t := float(r) / rings
			for s in sides + 1:
				var a := TAU * s / sides
				var p: Vector3
				if palm:
					var w := lerpf(0.095, 0.205, smoothstep(0.0, 0.75, t)) * (1.0 - smoothstep(0.82, 1.0, t) * 0.6)
					var h := lerpf(0.075, 0.06, t) * (1.0 - smoothstep(0.8, 1.0, t) * 0.7)
					p = Vector3(sin(a) * w, t * 0.47 - 0.02, cos(a) * h)
				else:
					var k := radius * (1.0 - 0.28 * t)
					# Knuckles.
					k *= 1.0 + 0.20 * exp(-pow((t - 0.42) / 0.07, 2)) + 0.16 * exp(-pow((t - 0.72) / 0.06, 2))
					k *= sqrt(clampf((1.0 - t) / 0.08, 0.0, 1.0))
					p = base + Vector3(sin(a) * k, t * length, cos(a) * k)
				v.append(p)
				n.append(Vector3(sin(a), 0.0 if t < 0.95 else 0.8, cos(a)).normalized())
				uv.append(Vector2(a * 0.1, t * 0.5 + d))
				uv2.append(Vector2(t * length, length))
				c0.append_array(PackedFloat32Array([base.x, base.y, base.z, fan]))
		var w2 := sides + 1
		for r in rings:
			for s in sides:
				var i := first + r * w2 + s
				idx.append_array(PackedInt32Array([i, i + w2, i + 1, i + 1, i + w2, i + w2 + 1]))
	_hand = _commit(v, n, idx, {Mesh.ARRAY_TEX_UV: uv, Mesh.ARRAY_TEX_UV2: uv2, Mesh.ARRAY_CUSTOM0: c0},
			Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	return _hand


# --- Head: a face sculpted as a distance field and shrink-wrapped --------------

const EYE := Vector3(0.031, 0.010, 0.074)
const EYE_R := 0.0165

static var _dirs: PackedVector3Array
static var _hits: PackedVector3Array
static var _norms: PackedVector3Array


static func _smin(a: float, b: float, k: float) -> float:
	var h := maxf(k - absf(a - b), 0.0) / k
	return minf(a, b) - h * h * k * 0.25


static func _ell(p: Vector3, c: Vector3, r: Vector3) -> float:
	var q := p - c
	var k := (q / r).length()
	return (k - 1.0) * minf(r.x, minf(r.y, r.z)) if k < 0.5 else k * (k - 1.0) / maxf((q / (r * r)).length(), 0.0001)


static func _cap(p: Vector3, a: Vector3, b: Vector3, r: float) -> float:
	return p.distance_to(Geometry3D.get_closest_point_to_segment(p, a, b)) - r


static func face_sdf(q: Vector3) -> float:
	var p := Vector3(absf(q.x), q.y, q.z)
	var d := _ell(p, Vector3(0, 0.045, -0.020), Vector3(0.076, 0.088, 0.096))
	d = _smin(d, _ell(p, Vector3(0, -0.040, 0.022), Vector3(0.052, 0.082, 0.062)), 0.04)
	d = _smin(d, _ell(p, Vector3(0, -0.108, 0.060), Vector3(0.022, 0.016, 0.018)), 0.03)
	d = _smin(d, _ell(p, Vector3(0.044, -0.018, 0.052), Vector3(0.020, 0.013, 0.022)), 0.022)
	d = _smin(d, _cap(p, Vector3(0.010, 0.034, 0.084), Vector3(0.046, 0.034, 0.066), 0.009), 0.018)
	# Hollow temples and cheeks: these have not eaten.
	d = -_smin(-d, _ell(p, Vector3(0.064, -0.055, 0.060), Vector3(0.020, 0.030, 0.026)), 0.03)
	d = -_smin(-d, p.distance_to(Vector3(0.032, 0.008, 0.092)) - 0.021, 0.014)
	d = _smin(d, _cap(p, Vector3(0, 0.020, 0.080), Vector3(0, -0.024, 0.104), 0.0075), 0.014)
	d = _smin(d, p.distance_to(Vector3(0, -0.027, 0.101)) - 0.0115, 0.010)
	d = _smin(d, p.distance_to(Vector3(0.011, -0.031, 0.092)) - 0.0075, 0.008)
	# Lips, then the mouth they surround.
	d = _smin(d, _ell(p, Vector3(0, -0.066, 0.074), Vector3(0.030, 0.021, 0.017)), 0.012)
	d = -_smin(-d, _ell(p, Vector3(0, -0.066, 0.092), Vector3(0.023, 0.0125, 0.045)), 0.006)
	# Ears.
	d = _smin(d, _ell(p, Vector3(0.078, 0.002, -0.012), Vector3(0.008, 0.028, 0.017)), 0.008)
	return d


static func _wrap(i: int) -> void:
	var dir := _dirs[i]
	var o := Vector3(0, -0.01, 0.0)
	var t := 0.17
	for _s in 60:
		var d := face_sdf(o + dir * t)
		if d < 0.0002:
			break
		t -= d * 0.7
		if t < 0.025:
			break
	var p := o + dir * t
	var e := 0.0012
	_hits[i] = p
	_norms[i] = Vector3(
		face_sdf(p + Vector3(e, 0, 0)) - face_sdf(p - Vector3(e, 0, 0)),
		face_sdf(p + Vector3(0, e, 0)) - face_sdf(p - Vector3(0, e, 0)),
		face_sdf(p + Vector3(0, 0, e)) - face_sdf(p - Vector3(0, 0, e))).normalized()


static func head() -> ArrayMesh:
	if _head:
		return _head
	var ico := icosphere(5)
	_dirs = ico.points
	# Crowd the vertices towards the face.
	for i in _dirs.size():
		var d := _dirs[i]
		d.z += 0.9
		_dirs[i] = (d.normalized() * 1.0 + _dirs[i] * 0.55).normalized()
	_hits.resize(_dirs.size())
	_norms.resize(_dirs.size())
	var id := WorkerThreadPool.add_group_task(_wrap, _dirs.size())
	WorkerThreadPool.wait_for_group_task_completion(id)
	var v := _hits.duplicate()
	var n := _norms.duplicate()
	var idx: PackedInt32Array = ico.faces
	var col := PackedColorArray()
	var c0 := PackedFloat32Array()
	for p in v:
		var front := smoothstep(-0.03, 0.04, p.z)
		var jaw := smoothstep(-0.062, -0.070, p.y) * front
		var mouth := _ell(p, Vector3(0, -0.066, 0.070), Vector3(0.025, 0.0145, 0.030))
		var lips := smoothstep(0.012, 0.002, absf(mouth)) * smoothstep(0.05, 0.07, p.z)
		var inside := smoothstep(0.082, 0.062, p.z) * smoothstep(0.004, -0.002, mouth)
		var socket := smoothstep(0.034, 0.018, Vector3(absf(p.x), p.y, p.z).distance_to(Vector3(0.032, 0.008, 0.080)))
		col.append(Color(jaw, maxf(inside, socket * 0.45), lips, 0.0))
		c0.append_array(PackedFloat32Array([0, 0, 0, 0]))
	var ball := icosphere(3)
	for side in [-1.0, 1.0]:
		var c := Vector3(EYE.x * side, EYE.y, EYE.z)
		var first := v.size()
		for p: Vector3 in ball.points:
			v.append(c + p * EYE_R)
			n.append(p)
			col.append(Color(0, 0, 0, 0.33))
			c0.append_array(PackedFloat32Array([c.x, c.y, c.z, 0]))
		for f: int in ball.faces:
			idx.append(first + f)
		# Lids: shells that hinge around the eye. Lower lid moves less.
		for upper in [1.0, -0.35]:
			first = v.size()
			for a in 7:
				for b in 13:
					var lat := lerpf(0.42, 1.75, a / 6.0) * signf(upper)
					var lon := lerpf(-1.5, 1.5, b / 12.0)
					var p := Vector3(sin(lon) * cos(lat), sin(lat), cos(lon) * cos(lat))
					v.append(c + p * EYE_R * 1.1)
					n.append(p)
					col.append(Color(0, 0.15, 0, 0.66))
					c0.append_array(PackedFloat32Array([c.x, c.y, c.z, upper]))
			for a in 6:
				for b in 12:
					var i := first + a * 13 + b
					idx.append_array(PackedInt32Array([i, i + 13, i + 1, i + 1, i + 13, i + 14]))
	_head = _commit(v, n, idx, {Mesh.ARRAY_CUSTOM0: c0, Mesh.ARRAY_CUSTOM1: col.to_byte_array().to_float32_array()},
			(Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
			| (Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM1_SHIFT))
	return _head
