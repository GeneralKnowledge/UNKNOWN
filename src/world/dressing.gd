class_name Dressing
extends Node3D
## What time has done to the cave: stalactites, rubble, and what grows there.

var growth_material: ShaderMaterial
var scattered: Array = []       ## [node, box]
var _cave: CaveField
var _rng := RandomNumberGenerator.new()


func setup(cave: CaveField) -> void:
	_cave = cave
	_rng.seed = 17
	var rock := Tissue.material("rock")
	rock.set_shader_parameter("dressing", 1.0)
	growth_material = Tissue.material("growth")
	var lie := Forms.places("dressing", cave, _strew)
	for k in 3:
		_scatter(_spike(k), rock, lie[k], _spike(k, true))
	_scatter(_spike(3), rock, lie[3], _spike(3, true))
	_scatter(_lump(), rock, lie[4])
	for k in 2:
		_scatter(_polyp(k), growth_material, lie[5 + k], _polyp(k, true))


## Where all of it goes. The same every time, and slow: see Forms.places.
func _strew() -> Array:
	var cave := _cave
	var lots: float = Quality.current().clutter
	var hanging := [[], [], []]
	var standing := []
	var rubble := []
	var polyps := [[], []]
	for r in cave.layout.rooms:
		var area := r.radius * r.radius
		for _i in int(area * 1.6 * lots):
			var p := _somewhere(r)
			if cave.layout.indoors(p):
				continue
			var up := cave.trace(p, Vector3.UP, 40.0)
			if up >= 40.0:
				continue
			var at := p + Vector3.UP * up
			var n := _normal(at)
			if n.y > -0.55:
				continue
			# They come in families, over the wettest places.
			var clump := 0.5 + 0.5 * sin(at.x * 0.9 + 3.0 * sin(at.z * 0.5)) * cos(at.z * 0.8)
			if _rng.randf() > clump * (0.35 + r.damp):
				continue
			var long := (0.25 + pow(_rng.randf(), 4.0) * 3.4 * clampf(r.radius / 10.0, 0.4, 1.5)) * (0.6 + clump * 0.7)
			# Never low enough to walk into.
			long = minf(long, (up + cave.trace(p, Vector3.DOWN, 40.0)) - 2.8)
			if long < 0.2:
				continue
			var wide := long * _rng.randf_range(0.09, 0.17) + 0.05
			hanging[_rng.randi() % 3].append(_stand(at - n * 0.18, Vector3.DOWN, wide, long))
		for _i in int(area * 0.9 * lots):
			var p := _somewhere(r)
			if cave.layout.indoors(p):
				continue
			var at := p + Vector3.DOWN * cave.trace(p, Vector3.DOWN, 40.0)
			var n := _normal(at)
			if n.y < 0.6:
				continue
			var s := pow(_rng.randf(), 3.0) * 0.45 + 0.05
			rubble.append(Transform3D(Basis(Vector3(_rng.randfn(), _rng.randfn(), _rng.randfn()).normalized(), _rng.randf() * TAU).scaled(Vector3(s, s * _rng.randf_range(0.4, 0.9), s * _rng.randf_range(0.6, 1.3))), at))
			if _rng.randf() < 0.05 * r.damp and at.distance_to(r.stand) > r.radius * 0.45:
				standing.append(_stand(at - n * 0.1, Vector3.UP, _rng.randf_range(0.10, 0.22), _rng.randf_range(0.3, 1.1)))
		if r.growth > 0.05 and r.name != "hall":
			for _i in int(area * 5.0 * r.growth * lots):
				var dir := Vector3(_rng.randfn(), _rng.randfn() * 0.8, _rng.randfn()).normalized()
				var at := r.pos + dir * cave.trace(r.pos, dir, 40.0)
				var n := _normal(at)
				var clump := sin(at.x * 1.3 + sin(at.z)) * sin(at.z * 1.1 + at.y)
				if clump < 0.15 or (n.y > 0.7 and at.distance_to(r.stand) < r.radius * 0.5):
					continue
				var s := _rng.randf_range(0.10, 0.42) * (0.5 + clump)
				var one := _stand(at - n * 0.05, (n + Vector3.UP * 0.15).normalized(), s * _rng.randf_range(0.6, 1.1), s * _rng.randf_range(1.0, 3.2))
				var which := _rng.randi() % 2
				# Nothing has taken hold where the walls are washed.
				if not cave.layout.indoors(at):
					polyps[which].append(one)
	return (hanging + [standing, rubble] + polyps).map(sorted)


func _somewhere(r: CaveLayout.Room) -> Vector3:
	var a := _rng.randf() * TAU
	return r.pos + Vector3(cos(a), 0, sin(a)) * r.radius * sqrt(_rng.randf()) * 0.96


func _normal(p: Vector3) -> Vector3:
	var s := _cave.probe(p)
	return Vector3(s.x, s.y, s.z)


func _stand(at: Vector3, up: Vector3, wide: float, tall: float) -> Transform3D:
	var x := up.cross(Vector3(0.31, 0.2, 0.93)).normalized()
	var b := Basis(x, up, x.cross(up)).rotated(up, _rng.randf() * TAU)
	return Transform3D(b * Basis.from_scale(Vector3(wide, tall, wide)), at)


static func _block() -> float:
	return 12.0 if Quality.lite() else 16.0


## In blocks, so that only what is near the view is drawn: block -> the numbers
## a MultiMesh wants.
static func sorted(where: Array) -> Dictionary:
	var blocks := {}
	for t: Transform3D in where:
		var key := Vector3i((t.origin / _block()).floor())
		if not blocks.has(key):
			blocks[key] = PackedFloat32Array()
		var b := t.basis
		blocks[key].append_array(PackedFloat32Array([b.x.x, b.y.x, b.z.x, t.origin.x, b.x.y, b.y.y, b.z.y, t.origin.y, b.x.z, b.y.z, b.z.z, t.origin.z]))
	return blocks


## `less`: the same shape, for blocks that are some way off.
func _scatter(mesh: Mesh, material: Material, blocks: Dictionary, less: Mesh = null) -> void:
	var wide := _block()
	for key: Vector3i in blocks:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = mesh
		mm.instance_count = blocks[key].size() / 12
		mm.buffer = blocks[key]
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.material_override = material
		mi.visibility_range_end = 60.0
		if Quality.lite():
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			mi.visibility_range_end = 34.0
		var box := AABB(Vector3(key) * wide - Vector3.ONE, Vector3.ONE * (wide + 2.0))
		add_child(mi)
		scattered.append([mi, box])
		if less and Quality.lite():
			var far: MultiMeshInstance3D = mi.duplicate()
			far.multimesh = MultiMesh.new()
			far.multimesh.transform_format = MultiMesh.TRANSFORM_3D
			far.multimesh.mesh = less
			far.multimesh.instance_count = mm.instance_count
			far.multimesh.buffer = blocks[key]
			mi.visibility_range_end = 16.0
			far.visibility_range_begin = 16.0
			add_child(far)
			scattered.append([far, box])


## Turned on a lathe that wobbled. Unit height along Y, tip at 1.
func _lathe(rings: int, sides: int, profile: Callable, wobble: float, s: int) -> ArrayMesh:
	var v := PackedVector3Array()
	var uv := PackedVector2Array()
	var idx := PackedInt32Array()
	for i in rings + 1:
		var t := float(i) / rings
		var c := Vector3(sin(t * 5.0 + s), 0, cos(t * 4.0 + s * 2.0)) * wobble * t
		for k in sides + 1:
			var a := TAU * k / sides
			var r: float = profile.call(t) * (1.0 + 0.16 * sin(a * 3.0 + s + t * 4.0) + 0.08 * sin(a * 5.0 - t * 9.0))
			v.append(c + Vector3(cos(a) * r, t, sin(a) * r))
			uv.append(Vector2(float(k) / sides, t))
	var w := sides + 1
	for i in rings:
		for k in sides:
			var o := i * w + k
			idx.append_array(PackedInt32Array([o, o + 1, o + w, o + 1, o + w + 1, o + w]))
	var n := PackedVector3Array()
	n.resize(v.size())
	for f in range(0, idx.size(), 3):
		var m := (v[idx[f + 2]] - v[idx[f]]).cross(v[idx[f + 1]] - v[idx[f]])
		for e in 3:
			n[idx[f + e]] += m
	for i in rings + 1:
		n[i * w] = (n[i * w] + n[i * w + sides]).normalized()
		n[i * w + sides] = n[i * w]
		for k in range(1, sides):
			n[i * w + k] = n[i * w + k].normalized()
	return MeshForge._commit(v, n, idx, {Mesh.ARRAY_TEX_UV: uv})


func _spike(k: int, few := false) -> ArrayMesh:
	return _lathe(7 if few else 14, 5 if few else 9, func(t: float) -> float:
		var r := pow(1.0 - t, 0.8 if k == 1 else 1.25) + 0.35 * exp(-t * 14.0)
		r *= 1.0 + 0.13 * sin(t * (23.0 + k * 9.0))
		return maxf(r, 0.004), 0.25 if k == 2 else 0.1, k)


func _lump() -> ArrayMesh:
	var ico := MeshForge.icosphere(1 if Quality.lite() else 2)
	var v := PackedVector3Array()
	for p: Vector3 in ico.points:
		# Broken along a few planes, then worn.
		var r := 1.0 + 0.10 * sin(p.x * 7.0 + p.y * 5.0) * cos(p.z * 6.0)
		for c: Vector3 in [Vector3(0.8, 0.5, 0.3), Vector3(-0.6, 0.7, -0.4), Vector3(0.1, -0.5, 0.86), Vector3(-0.3, 0.4, 0.86), Vector3(0.5, 0.2, -0.84), Vector3(-0.9, -0.2, 0.3)]:
			r = minf(r, 0.72 / maxf(p.dot(c.normalized()), 0.01))
		v.append(p * r)
	var n := PackedVector3Array()
	n.resize(v.size())
	for f in range(0, ico.faces.size(), 3):
		var m := (v[ico.faces[f + 2]] - v[ico.faces[f]]).cross(v[ico.faces[f + 1]] - v[ico.faces[f]])
		m = m if m.dot(v[ico.faces[f]]) > 0.0 else -m
		for e in 3:
			n[ico.faces[f + e]] += m
	for i in n.size():
		n[i] = n[i].normalized()
	return MeshForge._commit(v, n, ico.faces)


## A stalk with a swollen, open end, or a sealed pod.
func _polyp(k: int, few := false) -> ArrayMesh:
	return _lathe(8 if few else 12, 6 if few else 9, func(t: float) -> float:
		if k == 0:
			return 0.30 + 0.45 * exp(-t * 7.0) + 0.75 * exp(-pow((t - 0.86) / 0.13, 2.0)) - 0.7 * smoothstep(0.93, 1.0, t)
		return maxf(sin(PI * pow(t, 0.75)), 0.02) * 1.1 + 0.3 * exp(-t * 9.0), 0.35, k)
