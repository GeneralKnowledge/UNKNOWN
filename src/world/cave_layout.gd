class_name CaveLayout
extends RefCounted
## The cave as a graph: rooms and bends are nodes, tunnels are edges.
##
## The same graph is carved into the CaveField and used for route planning, so
## a creature plans with the real widths and angles of the rock around it.

class Room:
	var name: String
	var pos: Vector3      ## centre of the carved volume
	var stand: Vector3    ## a point just above the floor, for routes and goals
	var radius: float
	var flat: float       ## vertical squash, < 1 gives low ceilings
	var high := false     ## only climbers can get here
	# What it is like to be there. Atmosphere, Acoustics and Dressing read these.
	var fog := 0.35       ## how thick the air is, 0..1
	var mist := 0.3       ## how much of that lies on the floor
	var damp := 0.4       ## standing water, dripping, shine
	var growth := 0.0     ## how far the living things have got

class Tunnel:
	var a: int
	var b: int
	var from: Vector3     ## axis ends; the floor runs level with both rooms
	var to: Vector3
	var radius: float
	var flat: float
	var length: float
	var climb := false    ## a shaft, or opens high above a floor

## Where a point sits in the graph.
class Place:
	var tunnel: int = -1
	var room: int = -1    ## set when the point is inside a room's radius

class Route:
	var points: PackedVector3Array = []
	var rooms: PackedInt32Array = []   ## room index per point, -1 for the goal itself
	var from_room: int = -1            ## the room behind the traveller
	var cost: float = INF

var rooms: Array[Room] = []
var tunnels: Array[Tunnel] = []
var links: Array[PackedInt32Array] = []
## Solid lumps left standing: [a, b, radius].
var rocks: Array = []
## Hollows in a floor, for water to lie in: [centre, radius, flat].
var pits: Array = []
var water_level := -INF
var bounds := AABB(Vector3(-62, -6, -60), Vector3(124, 34, 116))


func room(p_name: String, x: float, floor_y: float, z: float, radius: float, flat := 1.0) -> int:
	var r := Room.new()
	r.name = p_name
	r.pos = Vector3(x, floor_y + radius * flat * 0.55, z)
	r.stand = Vector3(x, floor_y + minf(1.6, radius * flat * 0.55), z)
	r.radius = radius
	r.flat = flat
	rooms.append(r)
	links.append(PackedInt32Array())
	return rooms.size() - 1


func tunnel(a: int, b: int, radius: float, flat := 1.0) -> int:
	var t := Tunnel.new()
	t.a = a
	t.b = b
	t.radius = radius
	t.flat = flat
	var rise := Vector3.UP * radius * flat * 0.55
	t.from = _floor(a) + rise
	t.to = _floor(b) + rise
	t.length = t.from.distance_to(t.to)
	tunnels.append(t)
	links[a].append(tunnels.size() - 1)
	links[b].append(tunnels.size() - 1)
	return tunnels.size() - 1


func mood(id: int, fog: float, mist: float, damp: float, growth := 0.0) -> void:
	rooms[id].fog = fog
	rooms[id].mist = mist
	rooms[id].damp = damp
	rooms[id].growth = growth


func _floor(i: int) -> Vector3:
	return rooms[i].pos - Vector3.UP * rooms[i].radius * rooms[i].flat * 0.55


func find(p_name: String) -> int:
	for i in rooms.size():
		if rooms[i].name == p_name:
			return i
	return -1


func at(p_name: String) -> Vector3:
	return rooms[find(p_name)].stand


## How alive the walls are around p, 0..1.
func growth_at(p: Vector3) -> float:
	var here := locate(p)
	if here.room >= 0:
		return rooms[here.room].growth
	var t := tunnels[here.tunnel]
	return lerpf(rooms[t.a].growth, rooms[t.b].growth, clampf((p - t.from).dot(t.to - t.from) / maxf(t.length * t.length, 0.01), 0.0, 1.0))


## The test cave. Every region exists to stress one physical limitation.
static func laboratory() -> CaveLayout:
	var l := CaveLayout.new()
	# A cathedral with pillars, for watching things cross open ground and ceilings.
	var nave := l.room("nave", 0, 0, 0, 15.0)
	# The highway: a loop of wide bends that 40 m of body can actually drive round.
	var gate := l.room("east gate", 25, 0, 0, 5.0)
	var bend := l.room("east bend", 41, 0, -12, 6.5)
	var sump := l.room("sump", 35, -1, -36, 7.0)
	var south := l.room("south gallery", 8, 0, -43, 7.0)
	var fork := l.room("fork", -12, 0, -27, 6.0)
	l.tunnel(nave, gate, 4.6)
	l.tunnel(gate, bend, 4.4)
	l.tunnel(bend, sump, 4.4)
	l.tunnel(sump, south, 4.2)
	l.tunnel(south, fork, 4.4)
	l.tunnel(fork, nave, 4.6)
	# The crook: narrow, with corners sharper than a long spine can bend.
	var crook := l.room("crook", 28, 0, 21, 2.3)
	var elbow := l.room("elbow", 48, 0, 20, 2.3)
	var cellar := l.room("cellar", 42, 0, 42, 8.0)
	l.tunnel(gate, crook, 2.6)
	l.tunnel(crook, elbow, 2.2)
	l.tunnel(elbow, cellar, 2.2)
	l.tunnel(elbow, bend, 2.4)
	# The squeeze: tighter than the Amalgamation is wide.
	var throat := l.room("throat", 20, 0, 40, 2.0)
	var north := l.room("north hall", 0, 0, 38, 8.5)
	l.tunnel(cellar, throat, 2.4)
	l.tunnel(throat, north, 2.4)
	l.tunnel(north, nave, 3.6)
	# The crawl: broad and low.
	var crawl := l.room("crawl", -27, 0, 3, 7.0, 0.5)
	var hall := l.room("pillar hall", -46, 0, -10, 10.0)
	l.tunnel(nave, crawl, 5.0, 0.55)
	l.tunnel(crawl, hall, 5.0, 0.55)
	var west := l.room("west bend", -40, 0, -35, 5.0)
	l.tunnel(hall, west, 3.8)
	l.tunnel(west, fork, 3.8)
	# The chimney: a climb to a gallery that opens high in the nave wall.
	var chimney := l.room("chimney", -48, 9, 12, 4.0)
	var gallery := l.room("gallery", -28, 12, 22, 4.5)
	for id in [l.tunnel(hall, chimney, 3.4), l.tunnel(chimney, gallery, 3.2),
			l.tunnel(gallery, nave, 3.0), l.tunnel(gallery, north, 2.8)]:
		l.tunnels[id].climb = true
	# These two open partway up a wall instead of at the floor.
	l.tunnels[l.links[gallery][1]].to.y = 11.0
	l.tunnels[l.links[gallery][2]].to.y = 6.5
	l.rooms[chimney].high = true
	l.rooms[gallery].high = true

	l.rocks = [
		[Vector3(-5, -1, 9), Vector3(-5.5, 22, 10), 1.5],
		[Vector3(7, -1, -7), Vector3(6, 22, -8), 1.9],
		[Vector3(-9.5, -1, -5), Vector3(-9, 5, -4), 1.1],
		[Vector3(6, -0.6, 6), Vector3(8.5, 0.2, 7), 1.7],
		[Vector3(0, -0.9, 9), Vector3(1.5, -0.6, 9.5), 1.6],
		[Vector3(11, -0.5, 1), Vector3(11, -0.4, 2), 0.9],
		[Vector3(-43, -1, -13), Vector3(-43.5, 14, -13), 1.2],
		[Vector3(-49, -1, -7), Vector3(-48, 14, -6), 1.4],
		[Vector3(-47, -1, -15), Vector3(-47, 3, -15), 1.0],
		[Vector3(37.5, -2, -39), Vector3(38, 8, -40), 0.8],
		[Vector3(47, -0.7, 43), Vector3(45, -0.4, 47), 1.2],
		[Vector3(-4, -1, 40), Vector3(-4, 9, 41), 0.9],
		[Vector3(8, -0.8, -42), Vector3(9, -0.5, -40), 1.1],
	]
	return l


## The Hollow: one place, meant to be walked through in the dark.
## A camp in the rock, a squeeze, a cavern too big for a torch, a survey station
## that should not still have power. The further in, the less of it is stone, and
## at the end of it there is a hall, and somebody singing.
static func hollow() -> CaveLayout:
	var l := CaveLayout.new()
	l.bounds = AABB(Vector3(-62, -7, -128), Vector3(124, 48, 184))
	var camp := l.room("camp", -50, 1.5, 45, 5.0, 0.75)
	l.mood(camp, 0.22, 0.25, 0.3)
	var kink := l.room("kink", -52, 1, 24, 2.2)
	l.mood(kink, 0.4, 0.5, 0.6, 0.30)
	var cathedral := l.room("cathedral", -12, 0, 6, 21.0, 0.74)
	l.mood(cathedral, 0.55, 0.9, 0.8, 0.47)
	var station := l.room("station", 32, 1, 25, 7.5, 0.66)
	l.mood(station, 0.30, 0.3, 0.35, 0.50)
	var nest := l.room("nest", 40, 0, -18, 9.5, 0.62)
	l.mood(nest, 0.75, 0.8, 0.7, 1.0)
	var maw := l.room("maw", 16, 0, -47, 7.0, 0.8)
	l.mood(maw, 0.6, 0.7, 0.6, 1.0)
	var gut := l.room("gut", -20, 0, -46, 6.5, 0.8)
	l.mood(gut, 0.5, 0.6, 0.5, 0.9)
	var shaft := l.room("shaft", -46, 0, -20, 5.5, 1.3)
	l.mood(shaft, 0.35, 0.5, 0.7, 0.45)
	var loft := l.room("loft", -44, 15, -10, 4.5, 0.8)
	l.mood(loft, 0.3, 0.1, 0.3, 0.6)
	# Behind the doors.
	var hall := l.room("hall", 16, 0, -98, 27.0, 0.94)
	l.mood(hall, 0.16, 0.35, 0.3, 1.0)
	l.tunnel(camp, kink, 2.1)
	l.tunnel(kink, cathedral, 2.3)
	# The loop. Wide enough for forty metres of anything.
	l.tunnel(cathedral, station, 3.0, 0.9)
	l.tunnel(station, nest, 3.4)
	l.tunnel(nest, cathedral, 4.4)
	l.tunnel(nest, maw, 4.4)
	l.tunnel(maw, gut, 4.3)
	l.tunnel(maw, hall, 4.6)
	l.tunnel(gut, cathedral, 4.5)
	l.tunnel(gut, shaft, 3.6)
	l.tunnel(shaft, cathedral, 3.0)
	for id in [l.tunnel(shaft, loft, 3.4), l.tunnel(loft, cathedral, 3.2)]:
		l.tunnels[id].climb = true
	l.tunnels[l.links[loft][1]].to.y = 15.0
	l.rooms[loft].high = true
	l.pits = [[Vector3(-3, 0.2, -1), 11.0, 0.32], [Vector3(-11, 0.1, -9), 7.0, 0.36]]
	l.water_level = -0.42
	l.rocks = [
		[Vector3(-23, -1, -11), Vector3(-22, 26, -12), 2.1],
		[Vector3(-19, -1, 19), Vector3(-17.5, 26, 20), 1.7],
		[Vector3(2, -3, 21), Vector3(1, 26, 22), 1.8],
		[Vector3(-9, -3, -8), Vector3(-9.6, 7, -8.4), 1.3],
		[Vector3(-14, -1, 10), Vector3(-13.7, 3.2, 10), 1.0],
		[Vector3(-28, -1, 11), Vector3(-28, 2.4, 11), 1.1],
		[Vector3(-16, -2, -1), Vector3(-15.8, 2.6, -1), 0.8],
		[Vector3(2, -3, -4), Vector3(2.2, 1.7, -4), 0.8],
		[Vector3(-6, -1, 21), Vector3(-5, 0.6, 22), 1.6],
		[Vector3(45, -2, -24), Vector3(44, 9, -25), 1.3],
		[Vector3(46, -2, -14), Vector3(47, 8, -13), 1.1],
		[Vector3(14, -2, -50), Vector3(14, 8, -51), 0.9],
		[Vector3(-22, -1, -49), Vector3(-22, 7, -50), 0.9],
	]
	return l


func _closest_on_tunnel(p: Vector3, t: Tunnel) -> Vector3:
	return Geometry3D.get_closest_point_to_segment(p, t.from, t.to)


func locate(p: Vector3) -> Place:
	var out := Place.new()
	var best := INF
	for i in rooms.size():
		var d := p.distance_to(rooms[i].pos) / rooms[i].radius
		if d < 1.0 and d < best:
			best = d
			out.room = i
	best = INF
	for i in tunnels.size():
		var t := tunnels[i]
		var d := p.distance_to(_closest_on_tunnel(p, t)) / t.radius
		if d < best:
			best = d
			out.tunnel = i
	return out


static func turn_key(a: int, b: int, c: int) -> int:
	return a * 10000 + b * 100 + c


## Shortest route for a body with a heading and a minimum turning circle.
## `refused` maps turn_key -> true for turns that this creature has learned it
## cannot make. The search is over directed tunnels, because for a long body
## arriving at a junction from one side is not the same as from the other.
func route(from: Vector3, to: Vector3, heading := Vector3.ZERO, turn_radius := 0.0,
		min_width := 0.0, refused := {}, climbs := true) -> Route:
	var out := Route.new()
	var start := locate(from)
	var goal := locate(to)
	if (start.room >= 0 and start.room == goal.room) \
			or (start.room < 0 and goal.room < 0 and start.tunnel == goal.tunnel):
		if heading == Vector3.ZERO or turn_radius <= 0.0 \
				or heading.dot((to - from).normalized()) > -0.2 \
				or (start.room >= 0 and rooms[start.room].radius > turn_radius * 1.3):
			out.points = PackedVector3Array([to])
			out.rooms = PackedInt32Array([-1])
			out.cost = from.distance_to(to)
			return out

	# State = tunnel * 2 + direction (0: a->b).
	var n := tunnels.size() * 2
	var cost := PackedFloat32Array()
	var prev := PackedInt32Array()
	var done := PackedByteArray()
	cost.resize(n)
	cost.fill(INF)
	prev.resize(n)
	prev.fill(-1)
	done.resize(n)

	var starts := PackedInt32Array()
	if start.room >= 0:
		starts = links[start.room]
	else:
		starts.append(start.tunnel)
	for ti in starts:
		var t := tunnels[ti]
		for dir in 2:
			var far := t.b if dir == 0 else t.a
			if start.room >= 0 and far == start.room:
				continue
			if t.radius < min_width or (t.climb and not climbs):
				continue
			var step := rooms[far].stand - from
			var c := step.length()
			if heading != Vector3.ZERO and turn_radius > 0.0:
				var space := rooms[start.room].radius if start.room >= 0 else t.radius
				var align := heading.dot(step.normalized())
				if align < 0.1 and space < turn_radius * 1.3:
					c += 400.0
			cost[ti * 2 + dir] = c

	var goal_state := -1
	var total := INF
	while true:
		var s := -1
		var best := INF
		for i in n:
			if done[i] == 0 and cost[i] < best:
				best = cost[i]
				s = i
		if s < 0 or best >= total:
			break
		done[s] = 1
		var t := tunnels[s >> 1]
		var a := t.a if (s & 1) == 0 else t.b
		var b := t.b if (s & 1) == 0 else t.a
		var reached := (goal.room == b) if goal.room >= 0 \
				else (tunnels[goal.tunnel].a == b or tunnels[goal.tunnel].b == b)
		if reached:
			var c := best + rooms[b].stand.distance_to(to)
			if goal.room < 0:
				var gt := tunnels[goal.tunnel]
				var beyond := gt.b if gt.a == b else gt.a
				c += _turn_cost(a, b, beyond, turn_radius, refused)
			if c < total:
				total = c
				goal_state = s
		for ti in links[b]:
			var nt := tunnels[ti]
			if nt.radius < min_width or (nt.climb and not climbs):
				continue
			var c := nt.b if nt.a == b else nt.a
			var ns := ti * 2 + (0 if nt.a == b else 1)
			var nc := best + nt.length + _turn_cost(a, b, c, turn_radius, refused)
			if nc < cost[ns]:
				cost[ns] = nc
				prev[ns] = s
	if goal_state < 0:
		return out
	var pts := PackedVector3Array([to])
	var ids := PackedInt32Array([-1])
	var s2 := goal_state
	while s2 >= 0:
		var t := tunnels[s2 >> 1]
		var b := t.b if (s2 & 1) == 0 else t.a
		out.from_room = t.a if (s2 & 1) == 0 else t.b
		pts.append(rooms[b].stand)
		ids.append(b)
		s2 = prev[s2]
	pts.reverse()
	ids.reverse()
	out.points = pts
	out.rooms = ids
	out.cost = total
	return out


func _turn_cost(a: int, b: int, c: int, turn_radius: float, refused: Dictionary) -> float:
	if turn_radius <= 0.0:
		return 0.0
	var extra := 0.0
	if refused.has(turn_key(a, b, c)):
		extra += 300.0
	var u := (rooms[b].stand - rooms[a].stand).normalized()
	var v := (rooms[c].stand - rooms[b].stand).normalized()
	var angle := u.angle_to(v)
	if angle > 1.0 and rooms[b].radius < turn_radius:
		extra += 12.0 * angle
	if c == a:
		extra += 20.0 if rooms[b].radius > turn_radius * 1.3 else 500.0
	return extra
