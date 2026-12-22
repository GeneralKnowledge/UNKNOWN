class_name Foothold
## Searches the rock for somewhere to put a foot. Each call tries several
## candidates around the ideal spot and scores what it finds.

static var point: Vector3
static var normal: Vector3


## Returns true and fills `point` / `normal` when a usable hold exists.
static func find(cave: CaveField, root: Vector3, ideal: Vector3, up: Vector3, reach: float,
		rng: RandomNumberGenerator, tries := 3, spread := 0.25) -> bool:
	var best := INF
	for i in tries:
		var c := ideal
		if i > 0:
			c += Vector3(rng.randf_range(-1, 1), rng.randf_range(-1, 1), rng.randf_range(-1, 1)) * reach * spread
		var s := Vector4.ZERO
		for _k in 4:
			s = cave.probe(c)
			c -= Vector3(s.x, s.y, s.z) * s.w
			if absf(s.w) < 0.03:
				break
		if absf(s.w) > 0.12:
			continue
		var from_root := c.distance_to(root)
		if from_root > reach * 0.96:
			continue
		# A leg may not pass through rock.
		if cave.dist(root.lerp(c, 0.5)) < 0.02 or cave.dist(root.lerp(c, 0.75)) < -0.02:
			continue
		var n := Vector3(s.x, s.y, s.z)
		var score := c.distance_to(ideal) / reach + 0.35 * from_root / reach + 0.35 * (1.0 - n.dot(up))
		if score < best:
			best = score
			point = c
			normal = n
	return best < INF
