class_name MeshForge
## Every mesh in the project is made here, from code.

static var _hand: ArrayMesh
static var _heads := {}
static var _foot: ArrayMesh
static var _torsos := {}
static var _pilgrims := {}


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
	if _hand == null:
		_hand = Forms.mesh("hand", _make_hand)
	return _hand


static func _make_hand() -> ArrayMesh:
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
	return _commit(v, n, idx, {Mesh.ARRAY_TEX_UV: uv, Mesh.ARRAY_TEX_UV2: uv2, Mesh.ARRAY_CUSTOM0: c0},
			Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)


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


## detail 5 is for one face filling the screen, 3 for one among many.
static func head(detail := 5) -> ArrayMesh:
	if not _heads.has(detail):
		_heads[detail] = Forms.mesh("head_%d" % detail, _make_head.bind(detail))
	return _heads[detail]


static func _make_head(detail: int) -> ArrayMesh:
	var ico := icosphere(detail)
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
	var ball := icosphere(clampi(detail - 2, 1, 3))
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
	return _commit(v, n, idx, {Mesh.ARRAY_CUSTOM0: c0, Mesh.ARRAY_CUSTOM1: col.to_byte_array().to_float32_array()},
			(Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
			| (Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM1_SHIFT))


# --- Feet and torsos: wrapped round an axis instead of a point ------------------

## Shrink-wraps `shape` onto rings stacked along Y. `axis_z` gives the depth of
## the axis at each height.
static func _wrap_rings(shape: Callable, from: float, to: float, axis_z: Callable, wide: float,
		rings: int, sides: int, v: PackedVector3Array, n: PackedVector3Array, uv: PackedVector2Array, idx: PackedInt32Array, uv_scale: float) -> void:
	var first := v.size()
	var e := wide * 0.004
	for r in rings + 1:
		var t := float(r) / rings
		# Crowd the ends, where the surface turns over.
		var y := lerpf(from, to, t - sin(TAU * t) * 0.09)
		var o := Vector3(0, y, axis_z.call(y))
		for s in sides + 1:
			var a := TAU * s / sides
			var dir := Vector3(sin(a), 0, cos(a))
			var far := wide
			for _k in 40:
				var d: float = shape.call(o + dir * far)
				if d < wide * 0.002:
					break
				far -= d * 0.8
				if far <= 0.0:
					far = 0.0
					break
			var p := o + dir * far
			v.append(p)
			n.append(Vector3(
				shape.call(p + Vector3(e, 0, 0)) - shape.call(p - Vector3(e, 0, 0)),
				shape.call(p + Vector3(0, e, 0)) - shape.call(p - Vector3(0, e, 0)),
				shape.call(p + Vector3(0, 0, e)) - shape.call(p - Vector3(0, 0, e))).normalized())
			uv.append(Vector2(a * wide * 0.6, y) * uv_scale)
	var w := sides + 1
	for r in rings:
		for s in sides:
			var i := first + r * w + s
			idx.append_array(PackedInt32Array([i, i + w, i + 1, i + 1, i + w, i + w + 1]))


static func foot_sdf(q: Vector3) -> float:
	var d := _cap(q, Vector3(0, -0.01, 0.10), Vector3(0, -0.03, -0.12), 0.135)
	d = _smin(d, _ell(q, Vector3(0, -0.11, -0.19), Vector3(0.115, 0.135, 0.125)), 0.08)
	d = _smin(d, _cap(q, Vector3(-0.01, 0.06, -0.09), Vector3(-0.03, 0.42, -0.215), 0.085), 0.10)
	d = _smin(d, _ell(q, Vector3(0.0, 0.47, -0.235), Vector3(0.185, 0.14, 0.068)), 0.10)
	d = _smin(d, _ell(q, Vector3(0.10, 0.22, -0.25), Vector3(0.07, 0.25, 0.05)), 0.06)
	# Ankle bones, unequal, as they are.
	d = _smin(d, q.distance_to(Vector3(0.125, -0.03, -0.03)) - 0.045, 0.04)
	d = _smin(d, q.distance_to(Vector3(-0.125, 0.0, 0.0)) - 0.045, 0.04)
	return maxf(d, -0.30 - q.z)


## Ankle at the origin, toes along +Y, sole facing -Z, one unit from heel to toe.
static func foot() -> ArrayMesh:
	if _foot == null:
		_foot = Forms.mesh("foot", _make_foot)
	return _foot


static func _make_foot() -> ArrayMesh:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()
	var idx := PackedInt32Array()
	_wrap_rings(foot_sdf, -0.25, 0.60, func(y: float) -> float: return lerpf(-0.13, -0.245, smoothstep(-0.05, 0.4, y)), 0.45, 22, 16, v, n, uv, idx, 0.5)
	var uv2 := PackedVector2Array()
	uv2.resize(v.size())
	var c0 := PackedFloat32Array()
	c0.resize(v.size() * 4)
	# base x, base y, length, radius
	for d: Array in [[-0.115, 0.55, 0.225, 0.058], [-0.030, 0.575, 0.195, 0.038], [0.040, 0.56, 0.175, 0.036], [0.102, 0.535, 0.155, 0.034], [0.155, 0.50, 0.135, 0.032]]:
		var base := Vector3(d[0], d[1], -0.30 + d[3] * 1.05)
		var first := v.size()
		for r in 9:
			var t := r / 8.0
			for s in 9:
				var a := TAU * s / 8
				var k: float = d[3] * (1.0 - 0.12 * t + 0.22 * exp(-pow((t - 0.75) / 0.2, 2.0))) * sqrt(clampf((1.0 - t) / 0.16, 0.0, 1.0))
				v.append(base + Vector3(sin(a) * k, t * d[2], cos(a) * k + 0.02 * sin(PI * t)))
				n.append(Vector3(sin(a), 0.0 if t < 0.9 else 0.9, cos(a)).normalized())
				uv.append(Vector2(a * 0.06, t * 0.3 + d[0] * 9.0))
				uv2.append(Vector2(t * d[2], d[2]))
				c0.append_array(PackedFloat32Array([base.x, base.y, base.z, (d[0] - 0.02) * 0.5]))
		for r in 8:
			for s in 8:
				var i := first + r * 9 + s
				idx.append_array(PackedInt32Array([i, i + 9, i + 1, i + 1, i + 9, i + 10]))
	return _commit(v, n, idx, {Mesh.ARRAY_TEX_UV: uv, Mesh.ARRAY_TEX_UV2: uv2, Mesh.ARRAY_CUSTOM0: c0},
			Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)


## A trunk with nothing on it, in metres. Starved: the ribs count themselves.
static func torso_sdf(q: Vector3) -> float:
	var p := Vector3(absf(q.x), q.y, q.z)
	var d := _ell(p, Vector3(0, 0.09, -0.005), Vector3(0.152, 0.205, 0.108))
	d = _smin(d, _ell(p, Vector3(0, -0.12, -0.012), Vector3(0.112, 0.15, 0.072)), 0.07)
	d = _smin(d, _ell(p, Vector3(0, -0.245, -0.005), Vector3(0.150, 0.085, 0.092)), 0.07)
	d = _smin(d, _ell(p, Vector3(0.095, -0.275, -0.005), Vector3(0.075, 0.07, 0.078)), 0.05)
	d = _smin(d, p.distance_to(Vector3(0.172, 0.205, -0.012)) - 0.056, 0.07)
	d = _smin(d, _ell(p, Vector3(0.070, 0.150, 0.080), Vector3(0.074, 0.050, 0.026)), 0.03)
	d = _smin(d, _cap(p, Vector3(0.022, 0.243, 0.068), Vector3(0.160, 0.254, 0.018), 0.0105), 0.014)
	d = _smin(d, _ell(p, Vector3(0.082, 0.140, -0.098), Vector3(0.052, 0.078, 0.020)), 0.025)
	d = _smin(d, _cap(p, Vector3(0, 0.24, -0.015), Vector3(0, 0.36, 0.012), 0.050), 0.06)
	# Hip bones.
	d = _smin(d, _cap(p, Vector3(0.080, -0.215, 0.070), Vector3(0.140, -0.175, 0.018), 0.012), 0.022)
	# The belly has fallen in under the ribs.
	d = -_smin(-d, _ell(p, Vector3(0, -0.105, 0.105), Vector3(0.075, 0.095, 0.050)), 0.05)
	# A furrow down the back, and the spine standing in it.
	d = -_smin(-d, _cap(p, Vector3(0, -0.24, -0.118), Vector3(0, 0.24, -0.128), 0.016), 0.03)
	d = _smin(d, _cap(p, Vector3(0, -0.25, -0.088), Vector3(0, 0.27, -0.098), 0.007 + 0.006 * sin(q.y * 190.0)), 0.012)
	var cage := smoothstep(-0.09, -0.02, q.y) * smoothstep(0.24, 0.12, q.y) * smoothstep(0.02, 0.06, p.x)
	return d - 0.0042 * cage * sin((q.y + p.x * 0.55 - absf(q.z) * 0.25) * 178.0)


## Pelvis at -Y, neck at +Y, chest facing +Z.
static func torso(fine := true) -> ArrayMesh:
	if not _torsos.has(fine):
		_torsos[fine] = Forms.mesh("torso_fine" if fine else "torso", _make_torso.bind(fine))
	return _torsos[fine]


static func _make_torso(fine: bool) -> ArrayMesh:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()
	var idx := PackedInt32Array()
	_wrap_rings(torso_sdf, -0.342, 0.405, func(y: float) -> float: return lerpf(-0.008, 0.008, y), 0.30, 72 if fine else 34, 40 if fine else 20, v, n, uv, idx, 1.6)
	var uv2 := PackedVector2Array()
	uv2.resize(v.size())
	return _commit(v, n, idx, {Mesh.ARRAY_TEX_UV: uv, Mesh.ARRAY_TEX_UV2: uv2})


## Someone in a robe, on their knees or on their feet, hands together, facing +Z.
static func pilgrim_sdf(q: Vector3, standing: bool) -> float:
	var p := Vector3(absf(q.x), q.y, q.z)
	var lift := 0.42 if standing else 0.0
	var d: float
	if standing:
		d = _cap(p, Vector3(0, 0.12, -0.02), Vector3(0, 1.0, -0.02), 0.19) + 0.05 * (q.y - 0.5)
	else:
		d = _ell(p, Vector3(0, 0.26, 0.0), Vector3(0.27, 0.34, 0.30))
		d = _smin(d, _ell(p, Vector3(0, 0.10, -0.28), Vector3(0.24, 0.15, 0.36)), 0.12)
	d = _smin(d, _cap(p, Vector3(0, 0.45 + lift, -0.05), Vector3(0, 0.86 + lift, 0.02), 0.165), 0.12)
	d = _smin(d, _ell(p, Vector3(0.11, 0.88 + lift, 0.0), Vector3(0.14, 0.085, 0.10)), 0.08)
	# Sleeves, and what little shows of the hands.
	d = _smin(d, _cap(p, Vector3(0.21, 0.84 + lift, 0.03), Vector3(0.17, 0.62 + lift, 0.14), 0.062), 0.05)
	d = _smin(d, _cap(p, Vector3(0.17, 0.62 + lift, 0.14), Vector3(0.025, 0.80 + lift, 0.27), 0.052), 0.05)
	d = _smin(d, _cap(p, Vector3(0.022, 0.80 + lift, 0.28), Vector3(0.012, 0.93 + lift, 0.31), 0.026), 0.02)
	# Hood, bowed, with nobody evident in it.
	d = _smin(d, _ell(p, Vector3(0, 1.08 + lift, 0.08), Vector3(0.125, 0.165, 0.155)), 0.07)
	d = -_smin(-d, _ell(p, Vector3(0, 1.03 + lift, 0.22), Vector3(0.078, 0.110, 0.10)), 0.02)
	var hang := smoothstep(0.95 + lift, 0.45 + lift, q.y)
	return d - 0.013 * hang * sin(atan2(q.x, q.z + 0.03) * 13.0 + q.y * 5.0) - 0.006 * sin(q.y * 34.0 + q.x * 9.0) * (1.0 - hang)


## `close`: for whoever is near enough to touch, wherever it is drawn.
static func pilgrim(standing: bool, close := false) -> ArrayMesh:
	var few := Quality.lite() and not close
	var key := [standing, few]
	if not _pilgrims.has(key):
		var name := ("pilgrim_up" if standing else "pilgrim_down") + ("_lite" if few else "")
		_pilgrims[key] = Forms.mesh(name, _make_pilgrim.bind(standing, few))
	return _pilgrims[key]


## One of hundreds. Still round, only not very.
static func one_of_many(standing := true) -> ArrayMesh:
	return Forms.mesh("pilgrim_many" if standing else "pilgrim_down_many", _make_pilgrim.bind(standing, true, 16, 12) if standing else _make_pilgrim.bind(standing, true, 18, 16))


static func _make_pilgrim(standing: bool, few: bool, rings := 0, sides := 0) -> ArrayMesh:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()
	var idx := PackedInt32Array()
	var top := 1.27 + (0.42 if standing else 0.0)
	_wrap_rings(pilgrim_sdf.bind(standing), 0.0, top, func(y: float) -> float: return lerpf(-0.12, 0.07, smoothstep(0.1, 0.9, y)) if not standing else lerpf(-0.02, 0.07, smoothstep(1.0, 1.4, y)), 0.72, rings if rings else (34 if few else 46), sides if sides else (26 if few else 34), v, n, uv, idx, 1.0)
	return _commit(v, n, idx, {Mesh.ARRAY_TEX_UV: uv})


## A heart, point down, about two units from end to end. It leans, as they do.
static func heart_sdf(q: Vector3) -> float:
	var d := _ell(q, Vector3(0.10, -0.10, 0.02), Vector3(0.62, 0.86, 0.56))
	d = _smin(d, _ell(q, Vector3(0.26, -0.55, 0.10), Vector3(0.34, 0.50, 0.34)), 0.18)
	d = _smin(d, _ell(q, Vector3(-0.34, 0.14, 0.14), Vector3(0.42, 0.56, 0.44)), 0.10)
	# The two that fill first sit on top, like ears.
	d = _smin(d, _ell(q, Vector3(-0.44, 0.58, 0.05), Vector3(0.32, 0.26, 0.36)), 0.07)
	d = _smin(d, _ell(q, Vector3(0.46, 0.52, -0.08), Vector3(0.30, 0.24, 0.32)), 0.07)
	d = _smin(d, _cap(q, Vector3(0.02, 0.45, 0.10), Vector3(0.10, 1.02, -0.04), 0.20), 0.08)
	d = _smin(d, _cap(q, Vector3(-0.14, 0.45, -0.04), Vector3(-0.30, 0.98, -0.10), 0.15), 0.08)
	return d + 0.018 * sin(q.x * 9.0 + q.y * 14.0) * sin(q.z * 11.0 - q.y * 6.0)


static func great_heart() -> ArrayMesh:
	return Forms.mesh("heart", _make_heart)


static func _make_heart() -> ArrayMesh:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()
	var idx := PackedInt32Array()
	_wrap_rings(heart_sdf, -1.06, 1.16, func(_y: float) -> float: return 0.02, 1.3, 44, 40, v, n, uv, idx, 1.0)
	return _commit(v, n, idx, {Mesh.ARRAY_TEX_UV: uv})


static var _eyeball: ArrayMesh


## A ball of radius 1, to be scaled. Its front is +Z.
static func eyeball() -> ArrayMesh:
	if _eyeball == null:
		var ball := icosphere(2)
		_eyeball = _commit(ball.points, ball.points, ball.faces, {})
	return _eyeball


static var _far := {}


## The same thing with a fraction of the triangles, for when it is a long way
## off. Points that share a cell become one of them, so whatever a shader
## expects to find in the vertices is still there.
static func far(mesh: ArrayMesh, cell := 0.055) -> ArrayMesh:
	var key := [mesh, cell]
	if not _far.has(key):
		var make := _make_far.bind(mesh, cell)
		var name := mesh.resource_name + "_far" + ("" if is_equal_approx(cell, 0.055) else "_%d" % roundi(cell * 1000.0))
		_far[key] = Forms.mesh(name, make) if mesh.resource_name else make.call()
	return _far[key]


## Half of them, for a few steps away.
static func some(mesh: ArrayMesh) -> ArrayMesh:
	return far(mesh, snappedf(mesh.get_aabb().get_longest_axis_size() * 0.053, 0.001))


static func _make_far(mesh: ArrayMesh, cell: float) -> ArrayMesh:
	var a := mesh.surface_get_arrays(0)
	var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var part: PackedFloat32Array = a[Mesh.ARRAY_CUSTOM0] if a[Mesh.ARRAY_CUSTOM0] else PackedFloat32Array()
	var wide := part.size() / maxi(v.size(), 1)
	var first := {}
	var stands_for := PackedInt32Array()
	for i in v.size():
		# Never across from one finger to the next.
		var key := [Vector3i((v[i] / cell).round()), Vector3i((Vector3(part[i * wide], part[i * wide + 1], part[i * wide + 2]) * 60.0).round()) if wide >= 3 else Vector3i.ZERO]
		stands_for.append(first.get_or_add(key, i))
	var idx: PackedInt32Array = a[Mesh.ARRAY_INDEX]
	var less := PackedInt32Array()
	for f in range(0, idx.size(), 3):
		var p := stands_for[idx[f]]
		var q := stands_for[idx[f + 1]]
		var r := stands_for[idx[f + 2]]
		if p != q and q != r and r != p:
			less.append_array(PackedInt32Array([p, q, r]))
	a[Mesh.ARRAY_INDEX] = less
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, mesh.surface_get_format(0) & ~0x1fff)
	return out


# --- Small lives ------------------------------------------------------------------

static var _skitters := {}
static var _drifter: ArrayMesh


## The heel of a hand with fingers all the way round. Drawn by hand.gdshader,
## in the same units as a hand: +Y is the way it runs, +Z is its back.
static func skitter(fingers: int) -> ArrayMesh:
	if not _skitters.has(fingers):
		_skitters[fingers] = Forms.mesh("skitter_%d" % fingers, _make_skitter.bind(fingers))
	return _skitters[fingers]


static func _make_skitter(fingers: int) -> ArrayMesh:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	var c0 := PackedFloat32Array()
	var idx := PackedInt32Array()
	var ico := icosphere(3)
	for p: Vector3 in ico.points:
		# Two heels of the hand grown together, and a knuckle ridge.
		var ridge := 1.0 + 0.16 * exp(-pow(p.x / 0.25, 2.0)) * maxf(p.z, 0.0) * (0.7 + 0.5 * sin(p.y * 13.0))
		var waist := 1.0 - 0.22 * exp(-pow((p.y + 0.1) / 0.22, 2.0))
		v.append(Vector3(p.x * 0.21 * waist, p.y * 0.36, p.z * 0.135) * ridge)
		n.append(Vector3(p.x / 0.21, p.y / 0.36, p.z / 0.135).normalized())
		uv.append(Vector2(p.x * 0.3 + p.z * 0.2, p.y * 0.35))
		uv2.append(Vector2.ZERO)
		c0.append_array(PackedFloat32Array([0, 0, 0, 0]))
	idx.append_array(ico.faces)
	for f in fingers:
		var side := -1.0 if f % 2 else 1.0
		var t := (f / 2 + 0.5) / (fingers * 0.5)
		var a := side * lerpf(0.35, 2.75, t)
		var base := Vector3(sin(a) * 0.16, cos(a) * 0.29, -0.02)
		var length := 0.62 + 0.20 * sin(f * 2.3) + 0.12 * absf(cos(a))
		var radius := 0.034
		var first := v.size()
		var rings := 9
		var sides := 5
		for r in rings + 1:
			var s := float(r) / rings
			var k := radius * (1.0 - 0.35 * s) * (1.0 + 0.35 * exp(-pow((s - 0.38) / 0.08, 2)) + 0.25 * exp(-pow((s - 0.70) / 0.07, 2)))
			k *= sqrt(clampf((1.0 - s) / 0.08, 0.0, 1.0))
			for q in sides + 1:
				var b := TAU * q / sides
				v.append(base + Vector3(sin(b) * k, s * length, cos(b) * k))
				n.append(Vector3(sin(b), 0.0, cos(b)))
				uv.append(Vector2(b * 0.1, s * 0.5 + f))
				uv2.append(Vector2(s * length, length))
				# The shader opens the fan by 1.68 at the spread these are given.
				c0.append_array(PackedFloat32Array([base.x, base.y, base.z, a / 1.68]))
		for r in rings:
			for q in sides:
				var i := first + r * (sides + 1) + q
				idx.append_array(PackedInt32Array([i, i + sides + 1, i + 1, i + 1, i + sides + 1, i + sides + 2]))
	return _commit(v, n, idx, {Mesh.ARRAY_TEX_UV: uv, Mesh.ARRAY_TEX_UV2: uv2, Mesh.ARRAY_CUSTOM0: c0},
			Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)


## A pleated bag, open below, with windpipes hanging out of it. One unit across.
static func drifter() -> ArrayMesh:
	if _drifter == null:
		_drifter = Forms.mesh("drifter", _make_drifter)
	return _drifter


static func _make_drifter() -> ArrayMesh:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	var idx := PackedInt32Array()
	var rings := 14
	var sides := 28
	var shape := func(i: float, a: float) -> Vector3:
		var t := i / rings
		var r := sin(PI * pow(t, 0.62) * 0.80) * 0.52 + 0.01
		# Two lobes, and pleats that deepen towards the rim.
		r *= 1.0 + 0.24 * cos(a * 2.0) * smoothstep(0.1, 0.5, t) + 0.09 * cos(a * 9.0) * t + 0.03 * sin(t * 40.0) * sin(a * 7.0)
		return Vector3(cos(a) * r, 0.52 - 1.05 * t + 0.05 * cos(a * 9.0) * t * t, sin(a) * r)
	for i in rings + 1:
		for k in sides + 1:
			var a := TAU * k / sides
			var p: Vector3 = shape.call(float(i), a)
			var across: Vector3 = shape.call(float(i), a + 0.05) - shape.call(float(i), a - 0.05)
			var down: Vector3 = shape.call(minf(i + 0.5, rings), a) - shape.call(maxf(i - 0.5, 0.0), a)
			v.append(p)
			n.append(across.cross(down).normalized() if i > 0 else Vector3.UP)
			uv.append(Vector2(a * 0.18, i * 0.05))
			uv2.append(Vector2.ZERO)
	for i in rings:
		for k in sides:
			var o := i * (sides + 1) + k
			idx.append_array(PackedInt32Array([o, o + 1, o + sides + 1, o + 1, o + sides + 2, o + sides + 1]))
	for f in 11:
		var a := f * 2.39996
		var from := Vector3(cos(a), 0, sin(a)) * (0.10 + 0.30 * fposmod(f * 0.618, 1.0)) + Vector3(0, -0.10 if f < 3 else -0.45, 0)
		var length := (2.6 if f < 3 else 1.1 + 0.8 * fposmod(f * 0.37, 1.0))
		var radius := 0.050 if f < 3 else 0.014
		var first := v.size()
		for r in 17:
			var t := r / 16.0
			# A windpipe has rings.
			var k := radius * (1.0 - 0.65 * t) * (1.0 + (0.22 * sin(t * 110.0) if f < 3 else 0.0))
			for q in 6:
				var b := TAU * q / 5.0
				v.append(from + Vector3(cos(b) * k, -t * length, sin(b) * k))
				n.append(Vector3(cos(b), 0, sin(b)))
				uv.append(Vector2(b * 0.05, t * 0.6 + f))
				uv2.append(Vector2(maxf(t * length, 0.001), a))
		for r in 16:
			for q in 5:
				var i := first + r * 6 + q
				idx.append_array(PackedInt32Array([i, i + 6, i + 1, i + 1, i + 6, i + 7]))
	return _commit(v, n, idx, {Mesh.ARRAY_TEX_UV: uv, Mesh.ARRAY_TEX_UV2: uv2})
