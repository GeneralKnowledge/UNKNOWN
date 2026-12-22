class_name Navigator
extends RefCounted
## Follows a Route through the cave graph and answers "which way now?".

var layout: CaveLayout
var cave: CaveField
var route: CaveLayout.Route
var index := 0
var goal := Vector3.INF
var min_width := 0.0
var climbs := true           ## can use shafts and ledges
var _age := 0.0
var _side := 0.0


func _init(p_cave: CaveField) -> void:
	cave = p_cave
	layout = p_cave.layout


func invalidate() -> void:
	goal = Vector3.INF


func plan(from: Vector3, to: Vector3) -> void:
	goal = to
	index = 0
	_age = 0.0
	route = layout.route(from, to, Vector3.ZERO, 0.0, min_width, {}, climbs)


func adopt(p_route: CaveLayout.Route, to: Vector3) -> void:
	route = p_route
	goal = to
	index = 0
	_age = 0.0


func waypoint() -> Vector3:
	if route == null or route.points.is_empty():
		return goal
	return route.points[mini(index, route.points.size() - 1)]


## A point a little way ahead on the line of the current tunnel. Chasing this
## rather than the far end brings a creature back to the mouth of a passage
## instead of pressing it against the wall beside it.
func carrot(p: Vector3, lookahead := 5.0) -> Vector3:
	var to := waypoint()
	if route == null or route.points.is_empty():
		return to
	var behind := route.rooms[index - 1] if index > 0 else route.from_room
	if behind < 0:
		return to
	var a := layout.rooms[behind].stand
	var along := to - a
	var span := along.length()
	if span < 0.1:
		return to
	along /= span
	return a + along * clampf((p - a).dot(along) + lookahead, 0.0, span)


## Unit direction to travel from p. Replans when the goal moves.
func steer(p: Vector3, to: Vector3, dt: float, reached := 2.5, girth := 0.0) -> Vector3:
	_age += dt
	if goal == Vector3.INF or (goal.distance_to(to) > 2.0 and _age > 0.5) or _age > 12.0:
		plan(p, to)
	advance(p, reached)
	var d := carrot(p) - p
	if d.length() < 0.3:
		return Vector3.ZERO
	var d_len := d.length()
	d /= d_len
	return _skirt(p, d, girth, d_len) if girth > 0.0 else d


## Look for a way round something in the path that is too big to roll over.
func _skirt(p: Vector3, d: Vector3, girth: float, reach: float) -> Vector3:
	reach = minf(reach, girth * 3.5)
	var from := p + Vector3.UP * girth * 0.35
	var best := d
	var score := -INF
	var turn := 0.0
	for k in 7:
		var a := [0.0, 0.4, -0.4, 0.8, -0.8, 1.25, -1.25][k] as float
		var c := d.rotated(Vector3.UP, a)
		var s := cave.trace(from, c, reach, girth) / maxf(reach, 0.1) - absf(a) * 0.28
		if a * _side < 0.0:
			s -= 0.15
		if s > score:
			score = s
			best = c
			turn = a
	# Having started round one side of a rock, keep to that side.
	_side = signf(turn)
	return best


func advance(p: Vector3, reached: float) -> void:
	while route and index < route.points.size() - 1:
		var w := route.points[index]
		var id := route.rooms[index]
		var near := maxf(reached, layout.rooms[id].radius * 0.55) if id >= 0 else reached
		# Skip ahead when the next point is already in clear view.
		if p.distance_to(w) < near or (index + 1 < route.points.size() \
				and p.distance_to(w) < near * 2.5 and cave.trace(p, p.direction_to(route.points[index + 1]),
				p.distance_to(route.points[index + 1]), 1.0) >= p.distance_to(route.points[index + 1]) - 0.2):
			index += 1
		else:
			break
