class_name Pile
## Things put down one at a time, each of them resting on what was there before.
## Nothing in a pile is ever touching nothing.


## Round things about r across the middle, dropped on a mound. Returns where the
## middle of each one comes to rest, over the floor. mound: how high the heap
## underneath is, by how far out it is.
static func round_things(rng: RandomNumberGenerator, many: int, r: float, out: float, mound: Callable, half_circle := false) -> PackedVector3Array:
	var at := PackedVector3Array()
	var grid := {}
	var wide := r * 2.0
	for i in many:
		var best := Vector3.INF
		# It finds the lowest of a few places, as things do that roll.
		for _k in 7:
			var a := rng.randf_range(-1.5, 1.5) if half_circle else rng.randf() * TAU
			var d := out * sqrt(rng.randf())
			var p := Vector3(sin(a) * d, float(mound.call(d)) + r * 0.86, cos(a) * d)
			var cell := Vector2i(int(floorf(p.x / wide)), int(floorf(p.z / wide)))
			for x in range(-1, 2):
				for z in range(-1, 2):
					for q: Vector3 in grid.get(cell + Vector2i(x, z), []):
						var gap := wide * wide - Vector2(p.x - q.x, p.z - q.z).length_squared()
						if gap > 0.0:
							p.y = maxf(p.y, q.y + sqrt(gap) * 0.88)
			if p.y - mound.call(d) < best.y - (0.0 if best == Vector3.INF else float(mound.call(Vector2(best.x, best.z).length()))):
				best = p
		var c := Vector2i(int(floorf(best.x / wide)), int(floorf(best.z / wide)))
		if not grid.has(c):
			grid[c] = []
		grid[c].append(best)
		at.append(best)
	return at


## What is underneath: a low heap of the same, too far down to make out.
static func mound(out: float, height: Callable, sides := 22, rings := 7) -> ArrayMesh:
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	var point := func(i: int, k: int) -> Vector3:
		var d := out * i / rings
		var a := TAU * k / sides
		var lump := 1.0 + 0.10 * sin(a * 5.0 + i * 2.1) * sin(i * 1.7 + a * 3.0)
		return Vector3(sin(a) * d * lump, float(height.call(d)) * lump - (0.10 if i == rings else 0.0), cos(a) * d * lump)
	for i in rings:
		for k in sides:
			var a: Vector3 = point.call(i, k)
			var b: Vector3 = point.call(i, k + 1)
			var c: Vector3 = point.call(i + 1, k)
			var d: Vector3 = point.call(i + 1, k + 1)
			for v: Vector3 in ([a, d, c] if i == 0 else [a, d, c, a, b, d]):
				s.add_vertex(v)
	s.generate_normals()
	return s.commit()


## Long things in a box, in courses, every other one the other way round. size is
## the inside of the box, which is long in Z. Returns places for things that lie
## along Z from one end; long is how long they are.
static func laid(rng: RandomNumberGenerator, size: Vector3, long: float, thick: float, level: float, courses := 2) -> Array[Transform3D]:
	var all: Array[Transform3D] = []
	var across := maxi(int(size.x / thick), 2)
	for c in courses:
		for k in across - c % 2:
			var x := (k - (across - 1 - c % 2) * 0.5) * size.x / across + rng.randfn() * thick * 0.08
			var turned := (k + c) % 2 == 1
			var y := level + thick * (0.42 + 0.80 * c) + absf(rng.randfn()) * 0.008
			var spin := Basis(Vector3.UP, (PI if turned else 0.0) + rng.randf_range(-0.05, 0.05))
			var slack := maxf(size.z - long, 0.0) * 0.5
			var from := Vector3(x, y, (long * 0.5 if turned else -long * 0.5) + rng.randf_range(-slack, slack))
			all.append(Transform3D(spin * Basis(Vector3.RIGHT, PI / 2) * Basis(Vector3.UP, rng.randf_range(-0.7, 0.7)), from))
	return all


## Flat things, thrown in and lying as they fell, three deep.
static func thrown(rng: RandomNumberGenerator, size: Vector3, wide: float, thick: float, level: float, deep := 3) -> Array[Transform3D]:
	var all: Array[Transform3D] = []
	var nx := maxi(int(size.x / wide), 1)
	var nz := maxi(int(size.z / wide), 1)
	for c in deep:
		for i in nx:
			for k in nz:
				var p := Vector3((i + 0.5 + rng.randf_range(-0.3, 0.3)) / nx - 0.5, 0, (k + 0.5 + rng.randf_range(-0.3, 0.3)) / nz - 0.5) * size
				p.y = level + thick * (0.4 + 0.7 * c)
				all.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU) * Basis(Vector3.RIGHT, rng.randf_range(-0.22, 0.22)) * Basis(Vector3.BACK, rng.randf_range(-0.22, 0.22) + (PI if rng.randf() < 0.45 else 0.0)), p))
	return all
