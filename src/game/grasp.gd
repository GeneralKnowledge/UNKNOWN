class_name Grasp
extends Node3D
## Stand too near an edge for too long, and something takes you by the ankle.
##
## It is not quick and it does not hurt. It draws you along the floor, a hand's
## breadth at a time, for as long as you are frightened of it. When it is quite
## dark it lets go, and you are somewhere else.

signal let_go                 ## you may be put down now

enum { NOBODY, WAITING, DRAWING, DARK }

const PATIENCE := 6.5         ## seconds of standing there
const HANDS := 5

var stage: Stage
var state := NOBODY
var dark := 0.0
var struggle := 0.0           ## how hard you are pulling against it
var _edge := Vector3.ZERO     ## where they reach from
var _wait := 0.0
var _t := 0.0
var _look_in := 0.0
var _was := Vector3.ZERO
var _still := 0.0
var _scrape_in := 0.0
var _arms := ChainRenderer.new()
var _palms := PartRenderer.new()
var _way := Vector3.FORWARD    ## and which way it takes you, along the edge


func setup(p_stage: Stage) -> void:
	stage = p_stage
	_arms.setup(HANDS, 3, 30, 12, 21)
	_palms.setup(MeshForge.hand(), "hand", HANDS, 21)
	add_child(_arms)
	add_child(_palms)
	# They have been in the water a long time.
	for key: Array in [["pale", Color(0.30, 0.33, 0.31)], ["raw", Color(0.17, 0.07, 0.07)], ["wetness", 0.95]]:
		_arms.style(key[0], key[1])
		(_palms.material_override as ShaderMaterial).set_shader_parameter(key[0], key[1])
	visible = false


func holds() -> bool:
	return state == DRAWING or state == DARK


func tick(dt: float, allowed: bool) -> void:
	var o := stage.observer
	var feet := o.feet()
	match state:
		NOBODY, WAITING:
			var pace := feet.distance_to(_was) / maxf(dt, 0.001)
			_was = feet
			_still = _still + dt if pace < 0.45 else 0.0
			_look_in -= dt
			if _look_in <= 0.0:
				_look_in = 0.4
				var e := edge_near(feet) if allowed and o.depth < 0.9 else Vector3.INF
				if e == Vector3.INF or _still < 1.0:
					state = NOBODY
					_wait = maxf(_wait - 0.8, 0.0)
				else:
					state = WAITING
					_edge = e
					if randf() < 0.25:
						stage.acoustics.play("drip" if stage.cave.layout.water_at(e) > e.y else "pebbles", e, -14.0, 0.7)
						o.waded.emit(e, 0.25)
			if state == WAITING:
				_wait += dt
				if _wait > PATIENCE:
					take(_edge)
		DRAWING:
			_draw_in(dt)
		DARK:
			dark = 1.0
	visible = holds()


## From where, and it begins.
func take(from: Vector3) -> void:
	_edge = from
	_t = 0.0
	_wait = 0.0
	var to := Vector3(from.x, 0, from.z) - Vector3(stage.observer.feet().x, 0, stage.observer.feet().z)
	var best := -1.0
	for k in 12:
		var dir := Vector3.FORWARD.rotated(Vector3.UP, TAU * k / 12.0)
		var room := minf(stage.cave.trace(stage.observer.feet() + Vector3.UP * 0.9, dir, 9.0, 0.35), 9.0) - 5.0 * absf(dir.dot(to.normalized()))
		if room > best:
			best = room
			_way = dir
	state = DRAWING
	visible = true
	stage.acoustics.play("squelch", from, -10.0, 0.6)


func _draw_in(dt: float) -> void:
	_t += dt
	var o := stage.observer
	var feet := o.feet()
	var to := _edge - feet
	to.y = 0.0
	var dir := to.normalized() if to.length() > 0.05 else _way
	# To the edge, and then along it.
	dir = dir.slerp(_way, smoothstep(5.0, 7.5, _t)).normalized() if dir.dot(_way) > -0.95 else _way
	# First only a hand, and time to look at it. Then you are on the floor.
	var pull := smoothstep(2.2, 4.5, _t)
	o.held = true
	o.sunk = lerpf(0.0, 1.22, smoothstep(2.6, 5.2, _t))
	o.fear = minf(0.35 + _t * 0.12, 1.0)
	o.gasping = _t > 1.5
	struggle = lerpf(struggle, clampf(o.stick.length() + float(Input.is_physical_key_pressed(KEY_W) or Input.is_physical_key_pressed(KEY_S)
			or Input.is_physical_key_pressed(KEY_A) or Input.is_physical_key_pressed(KEY_D)), 0.0, 1.0), minf(dt * 4.0, 1.0))
	# It draws, and rests, and draws. Pulling away only makes it wait.
	var heave := maxf(sin(_t * 1.9), 0.0)
	var by := dir * pull * heave * 0.75 * (1.0 - 0.55 * struggle) * dt
	o.carry(by)
	o.yaw += (sin(_t * 7.0) * 0.012 * struggle + sin(_t * 1.9) * 0.0016) * pull
	_scrape_in -= dt
	if pull > 0.2 and heave > 0.5 and _scrape_in <= 0.0:
		_scrape_in = 0.8
		stage.acoustics.play("scrape", feet, -13.0, randf_range(0.6, 0.8))
		if randf() < 0.4 + struggle:
			stage.acoustics.play("pebbles", feet, -18.0, 0.9)
	dark = smoothstep(7.5, 13.0, _t)
	_pose(feet, dir, dt)
	if _t > 14.5:
		state = DARK
		let_go.emit()


## One by the ankle, and then the others, because there is room.
func _pose(feet: Vector3, dir: Vector3, _dt: float) -> void:
	var side := dir.cross(Vector3.UP)
	for i in HANDS:
		var due: float = [0.0, 3.4, 5.6, 7.2, 8.4][i]
		var come := smoothstep(0.0, 1.0, (_t - due) / 1.6)
		var off: float = [0.09, -0.10, 0.17, -0.20, 0.02][i]
		var up: float = [0.10, 0.12, 0.34, 0.30, 0.52][i]
		var ahead: float = [0.05, 0.05, 0.10, 0.12, 0.16][i]
		var grip := feet + side * off + Vector3.UP * up + dir * ahead
		var root := feet + dir * (0.46 + 0.03 * i) + side * off * 2.6 + Vector3.DOWN * lerpf(0.75, 0.02, come)
		var end := (root + Vector3.UP * 0.30).lerp(grip, come)
		var pole := (Vector3.UP + side * signf(off) * 0.8).normalized()
		var elbow := Sanctum.bend(root, end, pole, Limb.ARM[0], Limb.ARM[1])
		var wrist := elbow + elbow.direction_to(end) * Limb.ARM[1]
		_arms.set_limb(i, PackedVector3Array([root, elbow, wrist]), PackedFloat32Array([0.050, 0.038, 0.026]), pole, i * 0.61)
		var fingers := (-dir + side * -signf(off) * 0.9).normalized()
		_palms.put(i, Creature._frame(fingers, Vector3.UP) * Basis.from_scale(Vector3(signf(off), 1, 1) * 0.19), wrist, lerpf(0.1, 0.85, come), 0.2, i * 0.6, 0)
	var box := AABB(feet - Vector3.ONE * 3.0, Vector3.ONE * 6.0)
	_arms.upload(box)
	_palms.upload(box)


## Put down. Whatever it was has gone back.
func forget() -> void:
	if holds():
		stage.observer.held = false
	state = NOBODY
	dark = 0.0
	_wait = 0.0
	_still = 0.0
	struggle = 0.0
	visible = false


## Somewhere within a stride there is deep water, or nothing. INF if not.
func edge_near(feet: Vector3) -> Vector3:
	var cave := stage.cave
	for k in 8:
		var dir := Vector3.FORWARD.rotated(Vector3.UP, TAU * k / 8.0)
		var p := feet + dir * 1.5 + Vector3.UP * 0.9
		if cave.dist(p) < 0.2:
			continue
		var floor_y := p.y - cave.trace(p, Vector3.DOWN, 6.0)
		var water := cave.layout.water_at(p)
		if water > floor_y + 1.0 and water > feet.y - 1.2:
			return Vector3(p.x, water, p.z)
		if floor_y < feet.y - 2.2:
			return Vector3(p.x, feet.y, p.z)
	return Vector3.INF
