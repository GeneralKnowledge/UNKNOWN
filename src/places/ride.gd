class_name Ride
extends Node3D
## They have finished you. It is a good job: a great many arms, all of them yours,
## and a load on your back that has to be somewhere by morning.

const LONG := 24.0             ## seconds of it

var stage: Descent
var on := false
var _t := 0.0
var _eye := Camera3D.new()
var _look := Vector3.FORWARD
var _step := 0.0


func setup(p_stage: Descent) -> void:
	stage = p_stage
	_eye.fov = 78.0
	_eye.near = 0.04
	add_child(_eye)


## In the dark, and then you are on your way to work.
func begin() -> void:
	if on:
		return
	on = true
	_t = 0.0
	stage.hollow.moving = true
	stage.observer.held = true
	stage.hud.darken(1.0, 1.6)
	stage.acoustics.play("creak", stage.observer.feet(), -8.0, 0.7)
	await get_tree().create_timer(2.6).timeout
	if not is_inside_tree() or not on:
		return
	stage.acoustics.play("squelch", stage.observer.feet(), -8.0, 0.6)
	await get_tree().create_timer(2.4).timeout
	if not is_inside_tree() or not on:
		return
	var c: SpinePlan = stage.director.cast[Director.Part.LONG]
	stage.observer.stand_at(c.p[0] + Vector3.UP, 0.0)
	stage.arrived("gut")
	stage.director.send(Director.Part.LONG, ["cathedral", "gut", "maw", "gut", "cathedral"])
	_look = (c.p[0] - c.p[1]).normalized()
	_eye.make_current()
	_t = 0.001
	stage.hud.darken(0.0, 4.0)


func tick(dt: float) -> void:
	if not on or _t <= 0.0:
		return
	_t += dt
	var c: SpinePlan = stage.director.cast[Director.Part.LONG]
	c.visible = true
	var a := c.p[0]
	var b := c.p[1]
	var way := (a - c.p[mini(3, c.p.size() - 1)]).normalized()
	_look = _look.slerp(way, 1.0 - exp(-1.6 * dt)).normalized()
	var up := Vector3.UP
	# Low enough to see whose hands they are.
	var at := b - _look * 1.5 + up * 1.15
	at = at if stage.cave.dist(at) > 0.3 else b + up * 0.5
	_eye.global_position = _eye.global_position.lerp(at, 1.0 - exp(-5.0 * dt)) if _t > dt * 3.0 else at
	_eye.look_at(a + _look * 1.2 - up * (0.45 + 0.15 * sin(_t * 0.7)), up)
	_eye.rotate_object_local(Vector3.BACK, sin(_t * 1.4) * 0.03)
	stage.observer.stand_at(at - Vector3.UP * 0.1, atan2(-_look.x, -_look.z))
	_step -= dt
	if _step <= 0.0:
		_step = 0.34
		stage.acoustics.play("palm", a + Vector3(randf_range(-0.6, 0.6), -0.7, randf_range(-0.6, 0.6)), -16.0, randf_range(0.7, 1.0))
	if _t > LONG:
		_t = -1.0
		stage.finish("tool", Color.BLACK, 4.0)


func forget() -> void:
	if on:
		stage.observer.camera.make_current()
		stage.hollow.moving = false
	on = false
	_t = 0.0
