class_name Gore
extends Node3D
## What is left of the ones before. It hangs from the roof in loops, it lies in
## heaps where the floor is lowest, and it drips.
##
## The blood on the rock itself is the rock's own affair: see rock.gdshader. This
## says where most of it was spilt, and puts there what it came out of.

const WHERE := 4              ## how many worst places the rock can be told about

var stage: Stage
var _drips: Array = []        ## [from, to, seconds to the next]
var _worst: Array[Vector4] = []
var _rng := RandomNumberGenerator.new()


func setup(p_stage: Stage) -> void:
	stage = p_stage
	_rng.seed = 73
	var lie := Forms.places("gore", stage.cave, _strew)
	_drips = lie[6]
	var wet := Tissue.material("viscera")
	for k in 2:
		stage.dressing._scatter(_loop(k), wet, lie[k])
	stage.dressing._scatter(_heap(), wet, lie[2])
	var rock := Tissue.material("rock")
	rock.set_shader_parameter("dressing", 1.0)
	for k in 3:
		stage.dressing._scatter(_shard(k), rock, lie[3 + k])


func _strew() -> Array:
	var cave := stage.cave
	var lots: float = Quality.current().clutter
	var loops := [[], []]
	var heaps := []
	var teeth := [[], [], []]
	for r in cave.layout.rooms:
		var much := 0.35 + 0.65 * r.growth
		for _i in int(r.radius * r.radius * 0.55 * lots * much):
			_hang(r, loops)
		for _i in int(r.radius * r.radius * 0.10 * lots * much):
			var p := stage.dressing._somewhere(r)
			p += Vector3.DOWN * cave.trace(p, Vector3.DOWN, 30.0)
			var n := _normal(p)
			if n.y < 0.7 or p.distance_to(r.stand) < r.radius * 0.35 or p.y < cave.layout.water_at(p) + 0.02:
				continue
			heaps.append(stage.dressing._stand(p - n * 0.04, n, _rng.randf_range(0.35, 0.8), _rng.randf_range(0.3, 0.6)))
		for _i in int(r.radius * r.radius * 3.0 * lots * (1.0 - r.growth * 0.6)):
			var dir := Vector3(_rng.randfn(), _rng.randfn() * 0.5, _rng.randfn()).normalized()
			_break(r.pos, dir, teeth, r.radius)
	for t in cave.layout.tunnels:
		for _i in int(t.length * 3.2 * lots):
			_break(t.from.lerp(t.to, _rng.randf()), Vector3(_rng.randfn(), _rng.randfn() * 0.6, _rng.randfn()).normalized(), teeth, t.radius)
	return (loops + [heaps] + teeth).map(Dressing.sorted) + [_drips]


func _normal(p: Vector3) -> Vector3:
	var s := stage.cave.probe(p)
	return Vector3(s.x, s.y, s.z)


## From one place on the roof to another, with some to spare.
func _hang(r: CaveLayout.Room, loops: Array) -> void:
	var cave := stage.cave
	var p := stage.dressing._somewhere(r)
	var up := cave.trace(p, Vector3.UP, 30.0)
	if up >= 30.0:
		return
	var a := p + Vector3.UP * up
	if stage.cave.layout.indoors(p):
		return      # that one has a ceiling
	# In places, not everywhere.
	if sin(a.x * 0.37 + 1.0) * cos(a.z * 0.31 + 0.5) < 0.1:
		return
	var q := p + Vector3(_rng.randfn(), 0, _rng.randfn()).normalized() * _rng.randf_range(0.9, 2.8)
	if cave.dist(q) < 0.3:
		return
	var b := q + Vector3.UP * cave.trace(q, Vector3.UP, 30.0)
	if absf(a.y - b.y) > 2.0 or a.distance_to(b) < 0.5:
		return
	var clear := (a.y + b.y) * 0.5 - (p.y - cave.trace(p, Vector3.DOWN, 30.0)) - 2.3
	var sag := minf(_rng.randf_range(0.5, 2.6), clear)
	if sag < 0.3:
		return
	var x := b - a
	var z := x.cross(Vector3.UP).normalized() * _rng.randf_range(0.8, 1.7)
	loops[_rng.randi() % 2].append(Transform3D(Basis(x, Vector3.UP * sag, z), a))
	if _drips.size() < 60:
		var low := a.lerp(b, 0.5) + Vector3.DOWN * sag
		_drips.append([low, low + Vector3.DOWN * cave.trace(low, Vector3.DOWN, 30.0), _rng.randf() * 4.0])


## Where the wall came away and left an edge.
func _break(from: Vector3, dir: Vector3, teeth: Array, size: float) -> void:
	var cave := stage.cave
	if cave.dist(from) < 0.3:
		return
	var far := cave.trace(from, dir, 34.0)
	if far > 33.0 or far < 0.8:
		return
	var p := from + dir * far
	if sin(p.x * 0.7 + 2.0) + sin(p.z * 0.6 + p.y * 0.8) < 0.15:
		return
	var n := _normal(p)
	if n.y > 0.55:
		return
	var tall := minf(_rng.randf_range(0.18, 0.75) * (1.5 if _rng.randf() < 0.15 else 1.0), size * 0.22)
	# They all lean the way the bed was broken.
	var lean := (n + Vector3(0.5, 0.45, -0.3) * 0.8 + Vector3(_rng.randfn(), _rng.randfn(), _rng.randfn()) * 0.16).normalized()
	if lean.dot(n) < 0.2:
		return
	teeth[_rng.randi() % 3].append(stage.dressing._stand(p - n * 0.10, lean, tall * _rng.randf_range(0.35, 0.7), tall))


## Somebody was opened here: the rock for `radius` metres round has it.
func spill(at: Vector3, radius: float) -> void:
	_worst.append(Vector4(at.x, at.y, at.z, radius))


func _process(dt: float) -> void:
	var eye := stage.observer.camera.global_position
	for d in _drips:
		d[2] -= dt
		if d[2] <= 0.0:
			d[2] = _rng.randf_range(0.7, 3.5)
			if eye.distance_to(d[1]) < 16.0:
				stage.drips.drop(d[0], d[1], true)
				if eye.distance_to(d[1]) < 9.0 and _rng.randf() < 0.4:
					stage.acoustics.play_in(sqrt(2.0 * maxf(d[0].y - d[1].y, 0.1) / 9.8), "drip", d[1], -14.0, 0.7)
	_worst.sort_custom(func(a: Vector4, b: Vector4) -> bool: return eye.distance_to(Vector3(a.x, a.y, a.z)) - a.w < eye.distance_to(Vector3(b.x, b.y, b.z)) - b.w)
	for i in WHERE:
		RenderingServer.global_shader_parameter_set("spilt_%d" % i, _worst[i] if i < _worst.size() else Vector4(0, -900, 0, 0.1))


# --- The shapes --------------------------------------------------------------------------

## A tube through `way`, as thick at t as `girth` says.
static func pipe(way: Callable, girth: Callable, rings: int, sides: int) -> ArrayMesh:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	var idx := PackedInt32Array()
	var side := Vector3.ZERO
	for i in rings + 1:
		var t := float(i) / rings
		var p: Vector3 = way.call(t)
		var on: Vector3 = (way.call(minf(t + 0.01, 1.0)) - way.call(maxf(t - 0.01, 0.0))).normalized()
		if side == Vector3.ZERO:
			side = on.cross(Vector3(0.13, 0.2, 0.97)).normalized()
		side = (side - on * side.dot(on)).normalized()
		var other := on.cross(side)
		var r: float = girth.call(t)
		for k in sides + 1:
			var a := TAU * k / sides
			var out := side * cos(a) + other * sin(a)
			v.append(p + out * r)
			n.append(out)
			uv.append(Vector2(float(k) / sides, t))
			uv2.append(Vector2(sin(PI * t), 0))
	var w := sides + 1
	for i in rings:
		for k in sides:
			var o := i * w + k
			idx.append_array(PackedInt32Array([o, o + w, o + 1, o + 1, o + w, o + w + 1]))
	return MeshForge._commit(v, n, idx, {Mesh.ARRAY_TEX_UV: uv, Mesh.ARRAY_TEX_UV2: uv2})


## Hung by both ends. One across, one down.
func _loop(k: int) -> ArrayMesh:
	var lite := Quality.lite()
	return pipe(func(t: float) -> Vector3:
		var sag := 1.0 - pow(absf(t * 2.0 - 1.0), 2.2 + k)
		return Vector3(t + 0.05 * sin(t * 19.0 + k), -sag + 0.05 * sin(t * 27.0), 0.10 * sin(t * 13.0 + k * 2.0)),
	func(t: float) -> float: return 0.062 + 0.013 * sin(t * 90.0) + 0.009 * sin(t * 41.0 + k),
	26 if lite else 44, 6 if lite else 9)


func _heap() -> ArrayMesh:
	var lite := Quality.lite()
	return pipe(func(t: float) -> Vector3:
		# Folded back on itself, over and over, and slumped.
		var a := t * 21.0
		var x := 0.62 * sin(a * 1.31 + 0.6) * (1.0 - 0.35 * t) + 0.16 * sin(a * 3.7)
		var z := 0.55 * cos(a * 0.83) * (1.0 - 0.35 * t) + 0.18 * cos(a * 2.9 + 1.0)
		return Vector3(x, 0.10 + 0.75 * t * (1.0 - 0.75 * Vector2(x, z).length()) + 0.05 * sin(a * 4.3), z),
	func(t: float) -> float: return 0.155 + 0.03 * sin(t * 120.0) + 0.02 * sin(t * 47.0),
	64 if lite else 110, 6 if lite else 9)


## Split, not worn: every face of it is flat.
func _shard(k: int) -> ArrayMesh:
	var r := RandomNumberGenerator.new()
	r.seed = 200 + k
	var rings: Array = []
	for i in 3:
		var ring := PackedVector3Array()
		var y: float = [0.0, r.randf_range(0.35, 0.55), r.randf_range(0.72, 0.85)][i]
		var wide: float = [1.0, 0.72, 0.36][i]
		for s in 5:
			var a := TAU * (s + r.randf_range(-0.28, 0.28)) / 5.0
			ring.append(Vector3(cos(a) * wide * r.randf_range(0.6, 1.2) + y * 0.25, y + r.randf_range(-0.07, 0.07) * i, sin(a) * wide * r.randf_range(0.45, 1.0)))
		rings.append(ring)
	var tip := Vector3(r.randf_range(0.2, 0.5), 1.0, r.randf_range(-0.2, 0.2))
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var idx := PackedInt32Array()
	var face := func(a: Vector3, b: Vector3, c: Vector3) -> void:
		var m := (c - a).cross(b - a).normalized()
		if m.dot((a + b + c) / 3.0 - Vector3(0.15, (a.y + b.y + c.y) / 3.0 - 0.1, 0)) < 0.0:
			m = -m
			var d := b
			b = c
			c = d
		for q: Vector3 in [a, b, c]:
			idx.append(v.size())
			v.append(q)
			n.append(m)
	for i in 2:
		for s in 5:
			var e := (s + 1) % 5
			face.call(rings[i][s], rings[i + 1][s], rings[i][e])
			face.call(rings[i][e], rings[i + 1][s], rings[i + 1][e])
	for s in 5:
		face.call(rings[2][s], tip, rings[2][(s + 1) % 5])
	return MeshForge._commit(v, n, idx)
