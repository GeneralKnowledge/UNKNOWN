class_name Sightlines
extends RefCounted
## What can be seen from where. Most of a cave is behind rock, and a camera's
## frustum does not know that. For every room and passage this holds the set of
## eight-metre blocks that a straight line from somewhere inside it can reach.
## Worked out by tools/bake.gd; without a bake everything counts as in sight.

const CELL := 8.0
const RAYS := 1100
const REACH := 95.0

var cave: CaveField
var n := Vector3i.ONE
var sets: Array = []          ## a PackedByteArray per room, then per tunnel
var _now: PackedByteArray = []
var _room := -2
var _tunnel := -2
var _watched: Array = []      ## [node, cells it is in]
var hidden := 0
var _view: Array[Plane] = []    ## the sides of the picture, where nothing outside it matters


func _init(p_cave: CaveField) -> void:
	cave = p_cave
	n = Vector3i((cave.layout.bounds.size / CELL).ceil())


func adopt(packed: PackedByteArray) -> void:
	var one := n.x * n.y * n.z
	var count := cave.layout.rooms.size() + cave.layout.tunnels.size()
	if packed.is_empty():
		return
	var all := packed.decompress(one * count, FileAccess.COMPRESSION_ZSTD)
	for k in count:
		sets.append(all.slice(k * one, (k + 1) * one))


## Offline. Returns every set, packed.
func survey() -> PackedByteArray:
	var l := cave.layout
	sets.resize(l.rooms.size() + l.tunnels.size())
	var id := WorkerThreadPool.add_group_task(_look_from, sets.size())
	WorkerThreadPool.wait_for_group_task_completion(id)
	var all := PackedByteArray()
	for s: PackedByteArray in sets:
		all.append_array(s)
	return all.compress(FileAccess.COMPRESSION_ZSTD)


func _look_from(k: int) -> void:
	var l := cave.layout
	var from := PackedVector3Array()
	if k < l.rooms.size():
		var r := l.rooms[k]
		from.append(r.stand)
		for i in 16:
			var a := i * 2.4
			from.append(r.pos + Vector3(cos(a) * r.radius * 0.85, r.radius * r.flat * lerpf(-0.45, 0.7, fposmod(i * 0.618, 1.0)), sin(a) * r.radius * 0.85) * (0.6 if i % 2 else 1.0))
	else:
		var t := l.tunnels[k - l.rooms.size()]
		for i in 11:
			from.append(t.from.lerp(t.to, i / 10.0) + Vector3(0.5 * cos(i * 2.0), 0.3, 0.5 * sin(i * 2.0)))
	var raw := PackedByteArray()
	raw.resize(n.x * n.y * n.z)
	for p in from:
		if cave.dist(p) < 0.15:
			continue
		for i in RAYS:
			var y := 1.0 - 2.0 * (i + 0.5) / RAYS
			var a := i * 2.399963
			var dir := Vector3(cos(a) * sqrt(1.0 - y * y), y, sin(a) * sqrt(1.0 - y * y))
			var at := 0.0
			while at < REACH:
				var q := p + dir * at
				var c := _cell(q)
				raw[c.x + n.x * (c.y + n.y * c.z)] = 1
				var s := cave.dist(q)
				if s < 0.06:
					break
				at += clampf(s, 0.12, CELL * 0.9)
	# A block's width of doubt all round, for the places not tried.
	var wide := PackedByteArray()
	wide.resize(raw.size())
	for z in n.z:
		for y in n.y:
			for x in n.x:
				if raw[x + n.x * (y + n.y * z)] == 0:
					continue
				for d in 27:
					var c := Vector3i(x + d % 3 - 1, y + (d / 3) % 3 - 1, z + d / 9 - 1)
					if c.x >= 0 and c.y >= 0 and c.z >= 0 and c.x < n.x and c.y < n.y and c.z < n.z:
						wide[c.x + n.x * (c.y + n.y * c.z)] = 1
	sets[k] = wide


func _cell(p: Vector3) -> Vector3i:
	return Vector3i(((p - cave.layout.bounds.position) / CELL).floor()).clamp(Vector3i.ZERO, n - Vector3i.ONE)


func _cells(box: AABB) -> PackedInt32Array:
	var lo := _cell(box.position)
	var hi := _cell(box.end)
	var out := PackedInt32Array()
	for z in range(lo.z, hi.z + 1):
		for y in range(lo.y, hi.y + 1):
			for x in range(lo.x, hi.x + 1):
				out.append(x + n.x * (y + n.y * z))
	return out


## From now on, only draw this when some of `box` could be in sight.
func watch(node: Node3D, box: AABB) -> void:
	if sets.is_empty():
		return
	_watched.append([node, _cells(box)])
	_room = -2


## Everything is in sight again. For measuring what this saves.
func forget() -> void:
	for w: Array in _watched:
		if is_instance_valid(w[0]):
			w[0].set("in_sight" if w[0] is Lamp else "visible", true)
	sets.clear()
	_now = PackedByteArray()


func sees(box: AABB) -> bool:
	return _now.is_empty() or _any(_cells(box))


## Whether something this large at p could be in the picture. For whatever is
## placed one by one, many at a time.
func shows(p: Vector3, reach: float) -> bool:
	if not _now.is_empty():
		var c := _cell(p)
		if not _now[c.x + n.x * (c.y + n.y * c.z)]:
			return false
	for side in _view:
		if side.distance_to(p) > reach:
			return false
	return true


## A little wider than the picture is: whoever is looking may be turning.
func frame(camera: Camera3D) -> void:
	# With lamps that cast shadows, what is behind you is not out of the picture.
	_view = camera.get_frustum().slice(2) if Quality.lite() else ([] as Array[Plane])


func _any(cells: PackedInt32Array) -> bool:
	for c in cells:
		if _now[c]:
			return true
	return false


func look(eye: Vector3) -> void:
	if sets.is_empty():
		return
	var here := cave.layout.locate(eye)
	if here.room == _room and here.tunnel == _tunnel:
		return
	_room = here.room
	_tunnel = here.tunnel
	_now = sets[cave.layout.rooms.size() + _tunnel].duplicate()
	if _room >= 0:
		var also: PackedByteArray = sets[_room]
		for i in _now.size():
			_now[i] |= also[i]
	hidden = 0
	for w: Array in _watched:
		if is_instance_valid(w[0]):
			var on := _any(w[1])
			w[0].set("in_sight" if w[0] is Lamp else "visible", on)
			hidden += int(not on)
