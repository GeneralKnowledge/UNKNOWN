class_name Fittings
extends Node3D
## What every room has on its walls, whatever is done in it: who it belongs to,
## how much of it there was today, and which way to the next one. The numbers are
## the same numbers everywhere. Nobody has ever caught them out.

## So many come in, and this is what becomes of them.
const TODAY := 214
const TURNED_AWAY := 9
const HEADS := TODAY - TURNED_AWAY

var stage: Descent


func setup(p_stage: Descent) -> void:
	stage = p_stage
	_main()
	_pumps()
	_hopper()
	_boiler()
	_ways()


## Pipes, along the roof of a passage, that go where it goes.
func _along(w: Works, from: String, to: String, side: float, r := 0.10, m: ShaderMaterial = null) -> void:
	var l := stage.cave.layout
	var way := l.route(l.at(from), l.at(to)).points
	way.insert(0, l.at(from))
	way.append(l.at(to))
	var pipe: Array = []
	for i in way.size() - 1:
		var on := ((way[i + 1] - way[i]) * Vector3(1, 0, 1)).normalized()
		var across := on.cross(Vector3.UP) * side
		var many := maxi(int(way[i].distance_to(way[i + 1]) / 3.2), 1)
		for k in many:
			var p := way[i].lerp(way[i + 1], (k + 0.5) / many)
			if stage.cave.dist(p) < 0.6:
				continue
			var dir := (Vector3.UP + across * 0.75).normalized()
			var far := stage.cave.trace(p, dir, 9.0)
			if far > 6.0:
				continue
			var q := p + dir * (far - r - 0.05)
			if pipe.is_empty() or q.distance_to(pipe[-1]) > 1.0:
				pipe.append(q)
	if pipe.size() < 2:
		return
	w.next()
	w.pipe(pipe, r, m)


# --- Fluids -----------------------------------------------------------------------------------

## Everything that has been let out of anybody comes down here, and is measured.
func _main() -> void:
	var w := Works.open(stage, self)
	var cave := stage.cave
	# Outfalls, one from each hall, and what they are giving.
	for q: Array in [[-70.0, "HALL 1"], [-79.0, "HALL 2"], [-88.0, "PRESS"], [-97.0, "SUNDRIES"]]:
		var from := Vector3(-28.4, 1.7, q[0])
		var wall := from + Vector3.LEFT * cave.trace(from, Vector3.LEFT, 9.0)
		w.next()
		w.rod(w.bench, wall + Vector3(-0.8, 0, 0), wall + Vector3(0.75, -0.06, 0), 0.34, w.iron)
		w.rod(w.bench, wall + Vector3(0.62, -0.05, 0), wall + Vector3(0.80, -0.065, 0), 0.41, w.iron)
		w.rod(w.bench, wall + Vector3(0.78, -0.06, 0), wall + Vector3(0.815, -0.065, 0), 0.29, w.wet)
		w.plate(q[1], wall + Vector3(0.30, 0.66, 0), PI / 2, 0.15, Works.FLUIDS)
		var fall := MeshInstance3D.new()
		fall.mesh = Gore.pipe(func(t: float) -> Vector3: return wall + Vector3(0.74 + 0.75 * sqrt(t) * 0.8, -0.16 - t * (wall.y - River.LEVEL), 0), func(t: float) -> float: return lerpf(0.23, 0.13, t), 10, 8)
		fall.material_override = Tissue.material("pour")
		fall.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(fall)
		stage.sight.watch(fall, AABB(wall - Vector3(0.5, 2.5, 1), Vector3(3, 3, 2)))
	# The edge of the walk, with a rail where there is one, and gates across.
	w.next()
	for k in 9:
		var z := -64.0 - k * 4.4
		var p := Vector3(-23.6, 1.0, z)
		if cave.dist(p) < 0.6:
			continue
		p.y = w.floor_at(p)
		if p.y < River.LEVEL:
			continue
		if k % 3 != 2:
			w.rod(w.bench, p, p + Vector3(0, 1.0, 0), 0.028, w.iron)
			w.rod(w.bench, p + Vector3(0, 0.98, 0), p + Vector3(0, 0.98, -3.2), 0.024, w.iron)
	for z: float in [-75.0, -93.0]:
		var p := Vector3(-22.0, 1.4, z)
		var far := cave.trace(p, Vector3.RIGHT, 9.0)
		w.next()
		w.pipe([p + Vector3(far - 0.2, 1.6, 6.0), p + Vector3(far - 0.35, 1.2, 0.0), p + Vector3(far - 0.2, 1.6, -6.0)], 0.13)
		w.valve(p + Vector3(far - 0.45, 1.2, 0), Vector3.LEFT, 0.24)
		w.gauge(p + Vector3(far - 0.30, 0.55, 1.1), -PI / 2, 0.7, 0.19)
		w.plate("TO PUMPS", p + Vector3(far - 0.32, 0.55, -0.9), -PI / 2, 0.15, Works.FLUIDS)
	w.close(AABB(Vector3(-34, -2, -112), Vector3(18, 7, 52)))
	var x := Works.open(stage, self)
	_along(x, "gut", "ford", 1.0, 0.14)
	_along(x, "west", "shaft", 1.0, 0.12)
	_along(x, "west", "shaft", -1.0, 0.08)
	_along(x, "shaft", "gut", 1.0, 0.14)
	_along(x, "east", "cathedral", 1.0, 0.12)
	_along(x, "ford", "narrows", -1.0, 0.12)
	x.close(AABB(Vector3(-60, 0, -105), Vector3(45, 8, 112)))


## The large one was here first. The others were got to match.
func _pumps() -> void:
	var w := Works.open(stage, self)
	var c := stage.cave.layout.at("heart")
	var at := c + Vector3(0, 1.9, -3.2)
	var low := w.floor_at(at + Vector3(0, -1.0, 4.0))
	# A cradle, and a strap round it.
	for side: float in [-1.0, 1.0]:
		w.next()
		w.box(w.bench, Vector3(0.34, 3.2, 0.34), w.steel, Vector3(at.x + side * 2.6, low + 1.4, at.z))
		w.box(w.bench, Vector3(0.7, 0.2, 1.4), w.steel, Vector3(at.x + side * 2.6, low + 0.1, at.z))
		w.rod(w.bench, Vector3(at.x + side * 2.6, low + 2.6, at.z), Vector3(at.x + side * 1.3, low + 1.5, at.z + 0.7), 0.07, w.steel)
		w.pipe([Vector3(at.x + side * 7.0, low + 0.55, at.z - 1.0), Vector3(at.x + side * 4.6, low + 0.55, at.z + 0.6), Vector3(at.x + side * 2.2, low + 0.75, at.z + 0.2)], 0.24, w.steel)
		w.valve(Vector3(at.x + side * 4.6, low + 0.8, at.z + 0.6), Vector3.UP, 0.32)
		w.gauge(Vector3(at.x + side * 2.6, low + 2.55, at.z + 0.22), 0.0, 0.64, 0.24)
		# Smaller ones, that somebody was using.
		var p := Vector3(at.x + side * 5.6, 0, at.z + 3.0)
		p.y = w.floor_at(p + Vector3(0, 2, 0))
		w.next()
		w.box(w.bench, Vector3(1.3, 0.8, 1.1), w.steel, p + Vector3(0, 0.4, 0))
		for k in 4:
			w.rod(w.bench, p + Vector3(-0.5 + (k % 2), 0.8, -0.42 + 0.84 * (k / 2)), p + Vector3(-0.5 + (k % 2), 1.9, -0.42 + 0.84 * (k / 2)), 0.03, w.steel)
		w.pipe([p + Vector3(0, 1.7, -0.1), p + Vector3(0, 2.7, -0.3), p + Vector3(-side * 2.6, 3.0, -2.2)], 0.09, w.steel)
		w.plate("PUMP %d" % (1 if side < 0.0 else 3), p + Vector3(0, 0.45, 0.58), 0.0, 0.17, Works.FLUIDS)
		w.letter("IN SERVICE", p + Vector3(0, 0.14, 0.575), 0.0, 0.10, Works.PLATE)
		var beat := MeshInstance3D.new()
		beat.mesh = MeshForge.great_heart()
		beat.material_override = stage.hollow.heart._skin
		beat.position = p + Vector3(0, 1.32, 0)
		beat.scale = Vector3.ONE * 0.62
		stage.hollow.heart.add_child(beat)
	w.next()
	w.plate("PUMP 2", Vector3(at.x, low + 0.55, at.z + 2.75), 0.0, 0.26, Works.FLUIDS)
	w.letter("DO NOT LET IT HEAR YOU STOP", Vector3(at.x, low + 0.22, at.z + 2.76), 0.0, 0.10, Works.PLATE)
	w.close(AABB(c - Vector3(10, 4, 10), Vector3(20, 14, 20)))


## They go in one at a time, so that they can be counted.
func _hopper() -> void:
	var w := Works.open(stage, self)
	var q := stage.hollow.lines[0]
	var mouth := q.at(q.gate)
	var on := q.ahead(q.gate)
	var across := on.cross(Vector3.UP)
	var turn := atan2(-on.x, -on.z)
	# A frame at the mouth of it, and a lip of steel at the end.
	for side: float in [-1.0, 1.0]:
		w.box(w.bench, Vector3(0.20, 3.0, 0.24), w.steel, mouth + across * side * 1.35 + Vector3.UP * 1.5).rotation.y = turn
	w.box(w.bench, Vector3(2.9, 0.22, 0.24), w.steel, mouth + Vector3.UP * 3.0).rotation.y = turn
	w.plate("FEED", mouth + Vector3.UP * 3.0 - on * 0.16, turn, 0.24, Works.FLUIDS)
	w.plate("ONE AT A TIME", mouth + across * 1.35 + Vector3.UP * 1.9 - on * 0.16, turn, 0.10)
	for k in 8:
		var s := lerpf(q.gate + 3.0, q.edge - Procession.SNUFF - 2.0, k / 7.0)
		var p := q.at(s)
		var way := q.ahead(s)
		var side := way.cross(Vector3.UP)
		w.next()
		# Rails, to keep it to one.
		for hand: float in [-1.0, 1.0]:
			if stage.cave.trace(p + Vector3.UP, side * hand, 3.0) > 1.0 and absf(s - q._aside) > 5.0:
				w.rod(w.bench, p + side * hand * 0.92, p + side * hand * 0.92 + Vector3.UP, 0.03, w.steel)
				w.rod(w.bench, p + side * hand * 0.92 + Vector3.UP - way * 1.9, p + side * hand * 0.92 + Vector3.UP + way * 1.9, 0.03, w.steel)
		var up := stage.cave.trace(p + Vector3.UP, Vector3.UP, 5.0)
		w.plate("%d" % (TODAY - 7 + k), p + Vector3.UP * minf(up + 0.6, 2.65), atan2(-way.x, -way.z), 0.15)
	w.close(AABB(Vector3(-50, 0, -116), Vector3(9, 8, 62)))


## It has to be kept in. Nobody remembers it being lit.
func _boiler() -> void:
	var w := Works.open(stage, self)
	var at := stage.hollow.pyre.at
	for k in 14:
		var a := TAU * k / 14.0
		var b := TAU * (k + 1) / 14.0
		var p := at + Vector3(cos(a), 0, sin(a)) * 1.75
		var q := at + Vector3(cos(b), 0, sin(b)) * 1.75
		if absf(wrapf(a - TAU * 0.75, -PI, PI)) < 0.35:
			continue
		w.box(w.bench, Vector3(0.12, 0.42, p.distance_to(q) + 0.05), w.iron, (p + q) * 0.5 + Vector3.UP * 0.16).rotation.y = -(a + b) * 0.5
	# What takes the heat away, and where it goes.
	var top := at + Vector3.UP * (stage.cave.trace(at + Vector3.UP, Vector3.UP, 16.0) + 1.0)
	for k in 12:
		var a := TAU * k / 12.0
		var b := TAU * (k + 1) / 12.0
		var rim := [at + Vector3(cos(a) * 2.5, 4.3, sin(a) * 2.5), at + Vector3(cos(b) * 2.5, 4.3, sin(b) * 2.5), Vector3(at.x + cos(b) * 0.9, 6.2, at.z + sin(b) * 0.9), Vector3(at.x + cos(a) * 0.9, 6.2, at.z + sin(a) * 0.9)]
		rim[2].y = at.y + 6.2
		rim[3].y = at.y + 6.2
		w.rod(w.bench, rim[0], rim[1], 0.07, w.iron)
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		for i: int in [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]:
			st.add_vertex(rim[i])
		st.generate_normals()
		w.add(w.bench, st.commit(), w.iron, Vector3.ZERO)
	w.rod(w.bench, at + Vector3.UP * 6.1, top, 0.9, w.iron)
	w.next()
	for k in 5:
		var a := 0.6 + k * 1.25
		var out_ := Vector3(cos(a), 0, sin(a))
		var p := at + out_ * 4.0 + Vector3.UP * 1.6
		var wall := at + out_ * (4.0 + stage.cave.trace(p, out_, 8.0) - 0.25)
		w.pipe([Vector3(wall.x, at.y + 0.2, wall.z), Vector3(wall.x, at.y + 4.6, wall.z), at + Vector3.UP * 5.3 + out_ * 1.7], 0.12)
		if k % 2 == 0:
			w.gauge(Vector3(wall.x, at.y + 2.0, wall.z) - out_ * 0.22, atan2(-out_.x, -out_.z), 0.9, 0.24)
	var sign_ := at + Vector3(-3.4, 2.3, -3.4)
	w.plate("BOILER\nKEEP WARM", sign_, PI / 4, 0.22, Works.FLUIDS)
	var facing := Basis(Vector3.UP, PI / 4)
	for s: float in [-0.32, 0.32]:
		var post := sign_ + facing * Vector3(s, 0, -0.045)
		w.rod(w.bench, Vector3(post.x, w.floor_at(post), post.z), post, 0.03, w.iron)
	w.close(AABB(at - Vector3(8, 1, 8), Vector3(16, 14, 16)))


# --- Which way -------------------------------------------------------------------------------

## At every turning, over the way to it, for people who already know.
func _ways() -> void:
	var w := Works.open(stage, self)
	var l := stage.cave.layout
	for q: Array in [["cathedral", "shaft", "MAIN", Works.FLUIDS], ["cathedral", "nest", "REJECTS", Works.INK], ["gut", "vigil", "HOPPER", Works.FLUIDS], ["gut", "ford", "BLOOD MAIN", Works.FLUIDS], ["narrows", "arena", "MEASURING HALL", Works.INK],
			["maw", "hall", "ENGINE", Works.FLUIDS], ["nest", "maw", "ENGINE", Works.FLUIDS], ["elbow", "gate", "HOLDING PENS", Works.PARTS], ["yard", "well", "HOIST", Works.PARTS], ["well", "rites", "ASSEMBLY", Works.PARTS], ["well", "lift", "SORTING", Works.PARTS]]:
		var way := l.route(l.at(q[0]), l.at(q[1])).points
		way.insert(0, l.at(q[0]))
		way.append(l.at(q[1]))
		_over(w, way, q[2], q[3])
	w.combine()


## Hung from the roof, where it first gets narrow.
func _over(w: Works, way: PackedVector3Array, text: String, whose: Color) -> void:
	var gone := 0.0
	for i in way.size() - 1:
		var on := ((way[i + 1] - way[i]) * Vector3(1, 0, 1)).normalized()
		var across := on.cross(Vector3.UP)
		var many := maxi(int(way[i].distance_to(way[i + 1])), 1)
		for k in many:
			var p := way[i].lerp(way[i + 1], float(k) / many)
			gone += way[i].distance_to(way[i + 1]) / many
			if gone < 3.0 or stage.cave.dist(p) < 0.5:
				continue
			var low := w.floor_at(p)
			var up := stage.cave.trace(p, Vector3.UP, 9.0)
			if stage.cave.trace(p, across, 9.0) + stage.cave.trace(p, -across, 9.0) > 11.0 and gone < 16.0 or up > 6.5:
				continue
			var high := minf(p.y + up - 0.25, low + 2.95)
			w.next()
			for s: float in [-0.5, 0.5]:
				w.rod(w.bench, Vector3(p.x, high, p.z) + across * s, Vector3(p.x, p.y + up + 0.3, p.z) + across * s, 0.012, w.iron)
			w.plate(text, Vector3(p.x, high, p.z), atan2(-on.x, -on.z), 0.21, whose)
			return
