class_name Vivarium
## The rooms creatures are looked at and tried out in. Each is a CaveLayout
## with its shape given as a formula, so the same field, meshes, footholds and
## routes serve here as in the cave.
##
## The hall is the same on both sides of z = 0. Two bodies set side by side
## have exactly the same ground in front of them.

const HALL := Vector3(27.0, 10.5, 15.0)     ## half length, height, half width
const LANE := 3.5
const START := -14.0
const FINISH := 20.0

static var _noise: FastNoiseLite


static func _rough(p: Vector3, scale: float) -> float:
	if _noise == null:
		_noise = FastNoiseLite.new()
		_noise.seed = 4
		_noise.frequency = 0.11
		_noise.fractal_octaves = 2
	return _noise.get_noise_3d(p.x * scale, p.y * scale, p.z * scale)


## Open air inside a box with rounded corners.
static func _box(p: Vector3, centre: Vector3, half: Vector3, corner: float) -> float:
	var q := (p - centre).abs() - half + Vector3.ONE * corner
	return corner - q.max(Vector3.ZERO).length() - minf(maxf(q.x, maxf(q.y, q.z)), 0.0)


## Leave a lump of rock standing.
static func _rock(d: float, solid: float, blend := 0.7) -> float:
	var h := clampf(0.5 + 0.5 * (d - solid) / blend, 0.0, 1.0)
	return lerpf(d, solid, h) - blend * h * (1.0 - h)


static func _capsule(p: Vector3, a: Vector3, b: Vector3, r: float) -> float:
	return p.distance_to(Geometry3D.get_closest_point_to_segment(p, a, b)) - r


## A plain floor to be looked at on, and a course: a ridge, boulders, a step up
## and down again, and a low arch.
static func hall_shape(p: Vector3) -> float:
	p.z = absf(p.z)
	var d := _box(p, Vector3(0, HALL.y * 0.5, 0), Vector3(HALL.x, HALL.y * 0.5, HALL.z), 3.6)
	d += _rough(p, 1.0) * (0.10 + 0.5 * smoothstep(1.0, 5.0, p.y))
	if p.x > 1.0:
		d = _rock(d, _capsule(p, Vector3(4, -0.35, 0), Vector3(4.6, -0.35, 14), 0.75))
		d = _rock(d, p.distance_to(Vector3(8.2, -0.2, LANE + 0.9)) - 1.0)
		d = _rock(d, p.distance_to(Vector3(9.6, -0.35, LANE - 1.3)) - 1.1)
		d = _rock(d, p.distance_to(Vector3(7.6, -0.3, 1.0)) - 1.0)
		var slab := (p - Vector3(14.6, 0.0, LANE)).abs() - Vector3(1.7, 0.75, 3.4)
		d = _rock(d, slab.max(Vector3.ZERO).length() + minf(maxf(slab.x, maxf(slab.y, slab.z)), 0.0) - 0.15, 0.4)
	return d


static func hall() -> CaveLayout:
	var l := CaveLayout.new()
	l.name = "vivarium"
	l.bounds = AABB(Vector3(-30.1, -2.8, -18.2), Vector3(60.2, 16.1, 36.4))
	l.sculpt = hall_shape
	# A ring of places along the floor, and the same overhead.
	var low := []
	var high := []
	for x: float in [-20.0, -7.0, 7.0, 20.0]:
		for z: float in [-LANE, LANE]:
			low.append(l.room("floor %d %d" % [x, z], x, 0.0, z, 7.6, 0.8))
	for i in low.size():
		var r: CaveLayout.Room = l.rooms[low[i]]
		var up := l.room("roof %d" % i, r.pos.x, HALL.y - 4.6, r.pos.z, 6.0, 0.8)
		l.rooms[up].stand = Vector3(r.pos.x, HALL.y - 0.8, r.pos.z)
		l.rooms[up].high = true
		high.append(up)
	for set: Array in [low, high]:
		for i in range(0, 8, 2):
			l.tunnel(set[i], set[i + 1], 5.0)
			if i < 6:
				l.tunnel(set[i], set[i + 2], 5.0)
				l.tunnel(set[i + 1], set[i + 3], 5.0)
	for i in [0, 1, 6, 7]:
		l.tunnels[l.tunnel(low[i], high[i], 5.0)].climb = true
	for i in l.rooms.size():
		l.mood(i, 0.42, 0.55, 0.45, 0.12)
	return l


# --- Trial grounds. Each runs along x, from 0. -----------------------------------------------

## The floor turns up into a wall and over into a roof, steadily.
static func bowl_shape(p: Vector3) -> float:
	var q := Vector2(p.x, p.y - 7.0)
	return minf(7.0 - q.length(), 5.0 - absf(p.z)) + _rough(p, 1.3) * 0.16


static func bowl() -> CaveLayout:
	var l := CaveLayout.new()
	l.name = "trial bowl"
	l.bounds = AABB(Vector3(-10.5, -3.5, -8.4), Vector3(21, 21, 16.8))
	l.sculpt = bowl_shape
	var a := l.room("foot", 0, 0, 0, 6.8)
	var b := l.room("crown", 0, 8, 0, 6.8)
	l.rooms[b].stand = Vector3(0, 13.2, 0)
	l.rooms[b].high = true
	l.tunnels[l.tunnel(a, b, 5.0)].climb = true
	return l


const GAPS := [1.5, 1.2, 1.0, 0.82, 0.68, 0.56, 0.46, 0.38]   ## half widths, metres

## Slots, each narrower than the last, with room to stand between them.
static func slots_shape(p: Vector3) -> float:
	var d := minf(minf(p.y, 3.4 - p.y), 2.6 - absf(p.z)) + _rough(p, 1.0) * 0.04
	for i in GAPS.size():
		var at := 6.0 + i * 4.2
		if absf(p.x - at) < 2.6:
			# Narrow both ways: it cannot simply stand on edge.
			var gap: float = GAPS[i]
			var open := minf(gap - absf(p.z), minf(p.y, gap * 2.0 - p.y))
			d = minf(d, maxf(open, absf(p.x - at) - 0.55))
	return minf(d, minf(p.x + 4.0, 42.0 - p.x))


static func slots() -> CaveLayout:
	var l := CaveLayout.new()
	l.name = "trial slots"
	l.bounds = AABB(Vector3(-7, -2.8, -5.6), Vector3(52.5, 9.1, 11.2))
	l.sculpt = slots_shape
	var last := l.room("start", 0, 0, 0, 3.0)
	for i in GAPS.size() + 1:
		var next := l.room("bay %d" % i, 8.1 + i * 4.2, 0, 0, 1.9)
		l.rooms[next].stand = Vector3(8.1 + i * 4.2, 0.5, 0)
		l.tunnel(last, next, 2.0)
		last = next
	return l


## Broken ground, getting worse.
static func rubble_shape(p: Vector3) -> float:
	var worse := clampf(p.x / 34.0, 0.05, 1.0)
	var ground := p.y - (_rough(p * Vector3(1, 0, 1), 2.6) * 1.7 + _rough(p * Vector3(1, 0, 1) + Vector3(40, 0, 9), 6.0) * 0.7) * worse
	# Cracks right across it.
	for i in 5:
		var at := 9.0 + i * 5.5
		var wide := 0.25 + i * 0.16
		if absf(p.x - at) < wide + 1.5:
			ground = maxf(ground, minf(wide - absf(p.x - at), p.y + 2.2))
	return minf(minf(ground, 5.5 - p.y), minf(4.6 - absf(p.z), minf(p.x + 4.5, 42.0 - p.x)))


static func rubble() -> CaveLayout:
	var l := CaveLayout.new()
	l.name = "trial rubble"
	l.bounds = AABB(Vector3(-7, -4.2, -7), Vector3(52.5, 11.9, 14))
	l.sculpt = rubble_shape
	var last := l.room("start", 0, 0, 0, 4.5)
	for i in 4:
		var next := l.room("on %d" % i, 10.0 + i * 9.5, 0, 0, 4.5)
		l.tunnel(last, next, 4.0)
		last = next
	return l
