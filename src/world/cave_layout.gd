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

## A drop that takes a rope. Nobody walks into one by accident.
class Pitch:
	var name: String
	var top: Vector3      ## where you stand to take hold of it, just above the floor
	var bottom: Vector3
	var line: Vector3     ## where the rope hangs, at the height of the top
	var rigged := false
	var hole := 2.2       ## metres round the line that cannot be walked on, at the top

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
## Openings that lead nowhere, and are on nobody's way: [a, b, radius, flat].
var hollows: Array = []
## Cut by somebody with a square: floors are level and walls are straight.
## [corner, size], or [a, b, radius at a, radius at b] with one floor for all of it.
var built: Array = []
## Where somebody has covered the rock: [from, size, TILE or CONCRETE, whose stripe is on it].
var lined: Array = []
## Holes in a level floor: [centre at the top, radius, height of the bottom].
var bored: Array = []
## Where the roof is left out, because there is more above: [centre, radius, from what height].
var skylights: Array = []
var water_level := -INF
## A place that is not made of rooms: p -> metres of open air. Optional.
var sculpt := Callable()
var name := "laboratory"
var pitches: Array[Pitch] = []

const TILE := 1.0
const CONCRETE := 0.0
const FLUIDS := 0.0           ## red
const NOBODY := 0.5
const PARTS := 1.0            ## blue
## Water above the lowest level: [centre at the surface, radius].
var waters: Array = []
var bounds := AABB(Vector3(-62, -6, -60), Vector3(124, 34, 116))


## Somewhere with walls and a ceiling that somebody put there.
## What the rock is covered with at p, as the colour of the mesh there. White is
## rock, and so is everything that has no colour.
func lining(p: Vector3) -> Color:
	for a: Array in lined:
		if AABB(a[0], a[1]).has_point(p):
			return Color(0.0, a[2], a[3])
	return Color.WHITE


func indoors(p: Vector3) -> bool:
	for b: Array in built:
		if AABB(b[0], b[1]).abs().grow(0.6).has_point(p):
			return true
	return false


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


## Height of the water at p, whether p is in it or over it. -INF if none.
func water_at(p: Vector3) -> float:
	var y := water_level if p.y < water_level + 12.0 else -INF
	for w: Array in waters:
		var c: Vector3 = w[0]
		if absf(p.y - c.y) < 8.0 and Vector2(p.x - c.x, p.z - c.z).length() < w[1]:
			y = maxf(y, c.y)
	return y


func pitch(p_name: String, top: Vector3, line: Vector3, bottom: Vector3, hole: float) -> Pitch:
	var d := Pitch.new()
	d.name = p_name
	d.top = top
	d.line = line
	d.bottom = bottom
	d.hole = hole
	pitches.append(d)
	return d


## Changes whenever the rock would. A baked cave is only good for one of these.
func key() -> String:
	var s := "4;%v;%v" % [bounds.position, bounds.size]
	for r in rooms:
		s += ";%v %.3f %.3f %.3f %.3f %.3f %.3f" % [r.pos, r.radius, r.flat, r.fog, r.mist, r.damp, r.growth]
	for t in tunnels:
		s += ";%v %v %.3f %.3f" % [t.from, t.to, t.radius, t.flat]
	if not built.is_empty():
		s += str(built) + str(skylights)
	if not bored.is_empty():
		s += str(bored)
	if not lined.is_empty():
		s += str(lined)
	return (s + str(rocks) + str(hollows) + str(pits) + str(waters) + str(water_level)).md5_text()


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
	l.name = "hollow"
	l.bounds = AABB(Vector3(-62, -7, -156), Vector3(124, 48, 292))
	l._hollow(true)
	l._further()
	return l


## Everything above it as well. A dry upper cave, a flooded way and a void in the
## middle, and under those the wide passages the large things use. The Hollow is
## the bottom of it, unchanged. There are three ways down into that.
static func deep() -> CaveLayout:
	var l := CaveLayout.new()
	l.name = "deep"
	l.bounds = AABB(Vector3(-62, -7, -156), Vector3(127, 59, 288))
	l._hollow()
	# The dry galleries.
	var mouth := l.room("mouth", 0, 40, 121, 4.5, 1.1)
	l.mood(mouth, 0.10, 0.10, 0.45)
	var names := l.room("names", -15, 38.5, 108, 4.2, 0.8)
	l.mood(names, 0.12, 0.05, 0.15)
	var bellows := l.room("bellows", -37, 37, 118, 3.4, 0.9)
	l.mood(bellows, 0.20, 0.35, 0.2)
	var ribs := l.room("ribs", -45, 33, 99, 8.0, 0.8)
	l.mood(ribs, 0.28, 0.45, 0.6, 0.06)
	var balcony := l.room("balcony", -25, 25, 87, 3.6, 0.85)
	l.mood(balcony, 0.35, 0.3, 0.4, 0.10)
	var office := l.room("office", 17, 38, 107, 6.5, 0.62)
	l.mood(office, 0.12, 0.08, 0.2)
	var crystal := l.room("crystal", 41, 41, 119, 6.5, 0.85)
	l.mood(crystal, 0.06, 0.05, 0.5)
	var brink := l.room("brink", 32, 35, 92, 4.8, 0.8)
	l.mood(brink, 0.2, 0.2, 0.4)
	# The wet way.
	var wade := l.room("wade", 32, 17.5, 92, 7.0, 0.75)
	l.mood(wade, 0.35, 0.7, 1.0, 0.04)
	var sump := l.room("sump", 49, 17.2, 77, 4.2, 0.8)
	l.mood(sump, 0.4, 0.8, 1.0, 0.08)
	var old := l.room("old camp", 54, 20.5, 101, 5.6, 0.7)
	l.mood(old, 0.18, 0.15, 0.3, 0.05)
	var drain := l.room("drain", 40, 18.6, 56, 4.6, 0.85)
	l.mood(drain, 0.35, 0.4, 0.7, 0.12)
	# The void, and what is round the foot of it.
	var chasm := l.room("chasm", 4, 7, 82, 17.0, 1.05)
	l.mood(chasm, 0.22, 0.45, 0.6, 0.22)
	var fossil := l.room("fossil", -35, 9, 72, 6.0, 0.72)
	l.mood(fossil, 0.22, 0.3, 0.3, 0.18)
	var roost := l.room("roost", -43, 6, 57, 7.0, 0.95)
	l.mood(roost, 0.35, 0.4, 0.5, 0.35)
	var pasture := l.room("pasture", 39, 4.5, 53, 9.0, 0.6)
	l.mood(pasture, 0.55, 0.9, 0.8, 0.62)
	var diggings := l.room("diggings", 16, 3, 47, 6.5, 0.6)
	l.mood(diggings, 0.40, 0.4, 0.2, 0.28)
	var lair := l.room("lair", -8, 2, 45, 7.0, 0.7)
	l.mood(lair, 0.45, 0.6, 0.4, 0.45)

	l.tunnel(mouth, names, 2.0)
	l.tunnel(mouth, office, 2.1)
	l.tunnel(names, office, 2.1)
	l.tunnel(names, bellows, 2.1)
	l.tunnel(names, ribs, 2.0)
	l.tunnel(bellows, ribs, 2.0)
	l.tunnel(ribs, balcony, 2.7)
	l.tunnel(office, crystal, 2.0)
	l.tunnel(office, brink, 2.2)
	l.tunnel(wade, sump, 2.6, 0.9)
	l.tunnel(sump, old, 2.1)
	l.tunnel(sump, drain, 2.3)
	# Wide enough, from here on, for anything.
	l.tunnel(chasm, fossil, 3.8)
	l.tunnel(fossil, roost, 3.6)
	l.tunnel(roost, l.find("camp"), 2.6)
	l.tunnel(chasm, lair, 4.4)
	l.tunnel(lair, l.find("cathedral"), 4.4)
	l.tunnel(chasm, pasture, 4.0)
	l.tunnel(pasture, diggings, 4.0)
	l.tunnel(diggings, lair, 4.0)
	l.tunnel(pasture, l.find("station"), 3.6)
	# Straight down.
	var gap := l.tunnel(balcony, chasm, 2.6)
	l.tunnels[gap].to = Vector3(-9.5, l.tunnels[gap].from.y, 86)
	var drop := l.tunnel(brink, wade, 2.0)
	var drop2 := l.tunnel(drain, pasture, 2.0)
	l.tunnels[drop2].to = Vector3(40, 9.0, 56)
	for id in [gap, drop, drop2]:
		l.tunnels[id].climb = true
	for r in [mouth, names, bellows, ribs, balcony, office, crystal, brink, wade, sump, old, drain]:
		l.rooms[r].high = true
	l.pitch("brink", Vector3(32, 35.6, 95.2), Vector3(32, 35, 92), Vector3(32, 18, 92), 1.9).rigged = true
	l.pitch("balcony", Vector3(-15.5, 25.6, 86.2), Vector3(-8.6, 25, 86), Vector3(-7.6, 7.6, 86), 3.4)
	l.pitch("drain", Vector3(40, 19.2, 59.4), Vector3(40, 18.6, 56), Vector3(40, 5.1, 56), 1.9)
	# Both of these rooms have the hole in the middle: go round, not through.
	l.rooms[brink].stand = Vector3(32, 36.4, 95.2)
	l.rooms[drain].stand = Vector3(40, 20.0, 59.4)
	# Standing water, up to the chest in the middle of the passage.
	l.waters = [[Vector3(41, 17.6, 84), 21.0]]
	l.rocks.append_array([
		[Vector3(9, 5, 92), Vector3(8, 36, 93), 1.9],
		[Vector3(-3, 5, 74), Vector3(-4, 15, 73), 1.6],
		[Vector3(12, 6, 78), Vector3(15, 7.4, 80), 1.7],
		[Vector3(-47, 31, 103), Vector3(-47, 45, 104), 1.1],
		[Vector3(-41, 31, 95), Vector3(-41, 45, 94), 0.9],
		[Vector3(-46, 4, 60), Vector3(-46, 18, 61), 1.2],
		[Vector3(43, 3, 48), Vector3(44, 13, 47), 1.2],
		[Vector3(34, 3.5, 57), Vector3(33.5, 5.2, 58), 1.1],
		[Vector3(44, 40, 122), Vector3(44.5, 51, 122), 0.9],
	])
	return l


## forked: there is a choice to make before anything else.
func _hollow(forked := false) -> void:
	var l := self
	var camp := l.room("camp", -50, 1, 45.5, 3.0) if forked else l.room("camp", -50, 1.5, 45, 5.0, 0.75)
	l.mood(camp, 0.10 if forked else 0.22, 0.10 if forked else 0.25, 0.15 if forked else 0.3)
	var kink := l.room("kink", -53.5, 1, 12, 3.0, 0.9) if forked else l.room("kink", -52, 1, 24, 2.2)
	l.mood(kink, 0.4, 0.5, 0.6, 0.30)
	# The other way on from the camp: a hole, with a rope down it.
	if forked:
		l.bored = [[Vector3(-50, 1.0, 42.2), 1.3, -5.0]]
	else:
		l.hollows = [[Vector3(-47.3, 1.0, 43.3), Vector3(-47.3, -4.4, 43.3), 1.15, 1.0]]
	var cathedral := l.room("cathedral", -12, 0, 6, 21.0, 0.74)
	l.mood(cathedral, 0.28 if forked else 0.55, 0.45 if forked else 0.9, 0.8, 0.47)
	var station := -1
	if not forked:
		station = l.room("station", 32, 1, 25, 7.5, 0.66)
		l.mood(station, 0.30, 0.3, 0.35, 0.50)
	var nest := l.room("nest", 40, 0, -18, 9.5, 0.62)
	l.mood(nest, 0.75, 0.8, 0.7, 1.0)
	var maw := l.room("maw", 16, 0, -47, 7.0, 0.8)
	l.mood(maw, 0.6, 0.7, 0.6, 1.0)
	var gut := l.room("gut", -20, 0, -46, 6.5, 0.8)
	l.mood(gut, 0.5, 0.6, 0.5, 0.9)
	var shaft := l.room("shaft", -46, 0, -20, 5.5, 1.3)
	l.mood(shaft, 0.35, 0.5, 0.7, 0.45)
	var loft := -1
	if not forked:
		loft = l.room("loft", -44, 15, -10, 4.5, 0.8)
		l.mood(loft, 0.3, 0.1, 0.3, 0.6)
	# Behind the doors.
	var hall := l.room("hall", 16, 0, -98, 27.0, 0.94)
	l.mood(hall, 0.16, 0.35, 0.3, 1.0)
	if forked:
		# Left is the old cave, and whoever sings in it. Right is the other one.
		for q: Array in [["left", -53.1, 0.45], ["right", -46.9, 0.25]]:
			var door := l.room(q[0], q[1], 1, 30.5, 2.3, 0.95)
			l.mood(door, 0.22, 0.3, 0.4, q[2])
			var way := l.tunnels[l.tunnel(camp, door, 0.9)]
			way.from = Vector3(q[1], way.from.y + 0.15, 39.0)
			way.to.y += 0.15
			way.length = way.from.distance_to(way.to)
		l.tunnel(l.find("left"), kink, 2.2)
	else:
		l.tunnel(camp, kink, 2.1)
	if forked:
		# And again, from either end of the hall: along the wall, or into the open.
		var west := l.room("west", -57, 1, -5, 2.3)
		l.mood(west, 0.35, 0.5, 0.6, 0.35)
		var east := l.room("east", -44, 1, 4, 2.4)
		l.mood(east, 0.4, 0.5, 0.6, 0.30)
		l.tunnel(kink, west, 2.2)
		l.tunnel(kink, east, 2.3)
		l.tunnel(east, cathedral, 2.4)
	else:
		l.tunnel(kink, cathedral, 2.3)
	# The loop. Wide enough for forty metres of anything.
	if not forked:
		l.tunnel(cathedral, station, 3.0, 0.9)
		l.tunnel(station, nest, 3.4)
	l.tunnel(nest, cathedral, 4.4)
	l.tunnel(nest, maw, 4.4)
	l.tunnel(maw, gut, 4.3)
	l.tunnel(maw, hall, 4.6)
	l.tunnel(gut, cathedral, 4.5)
	l.tunnel(gut, shaft, 3.6)
	l.tunnel(shaft, cathedral, 3.0)
	if forked:
		l.tunnel(l.find("west"), shaft, 2.5)
	else:
		for id in [l.tunnel(shaft, loft, 3.4), l.tunnel(loft, cathedral, 3.2)]:
			l.tunnels[id].climb = true
		l.tunnels[l.links[loft][1]].to.y = 15.0
	# The blue side. A room where they wait, then a passage only wide enough for
	# one, dead straight and a little downhill, and at the end of it nothing.
	var vigil := l.room("vigil", -46, 2.4, -62, 8.0, 0.8)
	l.mood(vigil, 0.45, 0.8, 0.5, 0.05)
	var niche := l.room("niche", -38.5, 1.6, -90, 2.0, 1.0)
	l.mood(niche, 0.2, 0.2, 0.3)
	var abyss := l.room("abyss", -46, -5, -114, 9.0, 1.0)
	l.mood(abyss, 0.1, 0.1, 0.2)
	l.tunnel(gut, vigil, 2.8)
	var single := l.tunnels[l.tunnel(vigil, abyss, 2.1)]
	single.to = Vector3(-46, 2.2, -112)
	single.length = single.from.distance_to(single.to)
	var aside := l.tunnel(niche, vigil, 1.7)
	l.tunnels[aside].to = Vector3(-46, 2.9, -89)
	var crawl := l.room("crawl", -36.5, 1.8, -77, 1.7, 1.0)
	l.mood(crawl, 0.1, 0.1, 0.2)
	l.tunnel(niche, crawl, 1.6)
	for i in [aside, aside + 1]:
		l.tunnels[i].climb = true      # too tight for anything but people
	# Between the two sides, what has run down from both. There is a bank to
	# walk along, and beside it a channel that something can swim in.
	var ford := l.room("ford", -23, -0.8, -67, 5.6, 0.8)
	l.mood(ford, 0.35, 0.7, 1.0, 1.0)
	var narrows := l.room("narrows", -23.5, -0.8, -101, 5.6, 0.8)
	l.mood(narrows, 0.4, 0.7, 1.0, 1.0)
	l.tunnel(gut, ford, 3.6)
	l.tunnel(ford, narrows, 4.6)
	l.hollows.append([Vector3(-28, -1.5, -62), Vector3(-28.5, -1.5, -105), 3.2, 1.0])
	l.hollows.append([Vector3(-28.5, -1.2, -105), Vector3(-30, -1.3, -117), 2.0, 1.0])
	# Where they are all going to stand round and look.
	var arena := l.room("arena", -20, 0.4, -135, 16.0, 0.75)
	l.mood(arena, 0.18, 0.35, 0.3, 0.75)
	l.tunnel(narrows, arena, 2.5)
	for side: float in [-1.0, 1.0]:
		l.hollows.append([Vector3(-20 + side * 15.0, 4.6, -146), Vector3(-20 + side * 15.0, 4.6, -125), 4.0, 0.8])
	# Two more that no way leads to. You are brought.
	var heart := l.room("heart", 32, 0, -141, 10.0, 0.95)
	l.mood(heart, 0.3, 0.6, 0.9, 1.0)
	var pyre := l.room("pyre", -52, 0, -142, 7.6, 1.0)
	l.mood(pyre, 0.35, 0.5, 0.1, 0.1)
	if not forked:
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


## The right-hand half, only in The Hollow. It never meets the other one. From
## the hoist there is a left and a right again, and they come round to each
## other, so nobody has to go back the way they came.
##
## And whatever has been built, on both sides. It is straight, and it is lined.
func _further() -> void:
	var l := self
	var cells := l.room("cells", -29, 1, 44, 4.0, 1.0)
	l.mood(cells, 0.22, 0.2, 0.3, 0.0)
	var heap := l.room("heap", 34, 1, 98, 4.0, 0.9)
	l.mood(heap, 0.20, 0.4, 0.6, 0.0)
	var mill := l.room("mill", 34, 1, 117, 4.0, 1.0)
	l.mood(mill, 0.16, 0.4, 0.5, 0.0)
	var ossuary := l.room("ossuary", 1, 1, 98, 2.0, 1.0)
	l.mood(ossuary, 0.62, 0.3, 0.2)
	var rite_room := l.room("rites", -34, 1, 98, 9.5, 0.8)
	l.mood(rite_room, 0.12, 0.4, 0.6, 0.3)
	var well := l.room("well", -4, 0, 66, 10.5, 1.0)
	l.mood(well, 0.10, 0.5, 0.7, 0.1)
	var twin := l.room("twin", -4, 1, 122, 2.0, 1.0)
	l.mood(twin, 0.15, 0.1, 0.1)
	var dispatch := l.room("dispatch", -42, 1, 122, 1.2, 1.0)
	l.mood(dispatch, 0.05, 0.05, 0.1)
	l.tunnels[l.tunnel(twin, dispatch, 1.2)].climb = true
	var elbow := l.room("elbow", -38, 1, 25, 2.6)
	l.mood(elbow, 0.3, 0.4, 0.5, 0.1)
	var gate := l.room("gate", -29, 1, 27.2, 2.4)
	l.mood(gate, 0.3, 0.3, 0.4, 0.0)
	var yard := l.room("yard", -27, 1, 62.5, 2.6)
	l.mood(yard, 0.25, 0.4, 0.5, 0.1)
	var lift := l.room("lift", 20, 1, 73, 3.0)
	l.mood(lift, 0.25, 0.4, 0.5, 0.2)
	for q: Array in [["right", elbow, 2.2], ["elbow", gate, 2.3], ["gate", cells, 2.4], ["cells", yard, 2.4], ["yard", well, 2.6], ["well", lift, 2.6], ["lift", heap, 2.6], ["heap", mill, 2.6], ["heap", ossuary, 1.5], ["ossuary", rite_room, 1.5], ["rites", well, 2.7]]:
		l.tunnels[l.tunnel(l.find(q[0]), q[1], q[2])].climb = true      # only people come here
	# As far up as this is drawn, and then further.
	l.hollows.append([Vector3(-4, 6, 66), Vector3(-4, 44, 66), 8.6, 1.0])
	l.skylights = [[Vector3(-4, 0, 66), 12.0, 35.0]]
	# What comes up it comes from somewhere.
	l.bored.append([PIT, 1.9, -6.0])
	# Where they are kept who did not pass there is not much left of the cave.
	var nest := l.find("nest")
	l.mood(nest, 0.30, 0.15, 0.2, 0.0)
	l.rooms[nest].radius = 4.0
	l.rocks = l.rocks.filter(func(r: Array) -> bool: return not (r[0].x > 40.0 and r[0].z < -8.0))
	l.built = [
		[Vector3(-55.4, 0.9, 39.6), Vector3(10.8, 4.0, 11.8)],           # the office
		[Vector3(-54.4, 0.95, 32), Vector3(2.6, 3.0, 8.5)],      # left
		[Vector3(-48.2, 0.95, 32), Vector3(2.6, 3.0, 8.5)],      # right
		[Vector3(-59.2, 1, -1), Vector3(11.4, 5.4, 27)],       # bleeding hall
		[Vector3(29, -0.3, -28), Vector3(22, 6.6, 19)],        # rejects
		[Vector3(-40.6, 1, 30.4), Vector3(23.2, 5.6, 27)],     # pens
		[Vector3(27.3, 1, 89.6), Vector3(15.2, 6.0, 16.4)],      # sorting
		[Vector3(22, 1, 111), Vector3(24, 11, 21)],            # press
		[Vector3(-26, 1, 95.8), Vector3(53, 4.3, 4.4)],        # bones
		[Vector3(-10, 1, 116), Vector3(12, 4.2, 12)],          # inspection
		[Vector3(-22, 1, 120.8), Vector3(29, 2.9, 2.4)],       # and its two doors
		[Vector3(-61.4, 1, 117), Vector3(40, 3.0, 10)],        # dispatch
		[Vector3(-36, 1, 91), Vector3(-36, 1, 70), 2.5, 0.75], # the way that is not as long as it looks
	]
	l.lined = [
		[Vector3(-56, 0, 28), Vector3(5, 5, 11), TILE, FLUIDS],
		[Vector3(-49, 0, 28), Vector3(5, 5, 11), TILE, PARTS],
		[Vector3(-60.2, 0, -2), Vector3(13.4, 7.4, 29), TILE, FLUIDS],
		[Vector3(28, -1.3, -29), Vector3(24, 8.6, 21), CONCRETE, NOBODY],
		[Vector3(-41.6, 0, 29.4), Vector3(25.2, 7.6, 29), CONCRETE, PARTS],
		[Vector3(26.4, 0, 88.6), Vector3(17.1, 8.0, 18.4), CONCRETE, PARTS],
		[Vector3(21, 0, 110), Vector3(26, 13, 23), CONCRETE, PARTS],
		[Vector3(-11, 0, 115), Vector3(14, 6.2, 14), TILE, NOBODY],
		[Vector3(-23, 0, 119.8), Vector3(31, 4.9, 4.4), TILE, NOBODY],
		[Vector3(-62.4, 0, 116), Vector3(42, 5, 12), TILE, NOBODY],
		[Vector3(-26.2, -3, -109), Vector3(9, 3.9, 51), CONCRETE, FLUIDS],     # the bank of the main
		[Vector3(20, -7, -153), Vector3(24, 9.6, 24), TILE, FLUIDS],           # pumps, as high as anybody could reach
		[Vector3(-61, -4, -151), Vector3(18, 6.2, 18), CONCRETE, FLUIDS],      # boiler
	]


const PIT := Vector3(-4, 1.0, 58.6)     ## in the floor of the hoist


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
	return a * 1000000 + b * 1000 + c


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
