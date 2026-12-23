class_name Eyepiece
extends Node
## Turns the camera round a specimen: any angle, underneath included, from the
## whole of it down to a fingernail.
##
## Drag to turn, right drag (or two fingers) to shift, wheel or pinch to come
## closer, click to choose a limb.

signal tapped(at: Vector2)

var camera: Camera3D
var focus := Vector3.ZERO          ## what is looked at, set from outside
var reach := 2.0                   ## half the size of it
var yaw := 0.65
var pitch := -0.26
var near := 1.0                    ## 1 = all of it in view
var shift := Vector3.ZERO
var turntable := false
var room := Vector4.ZERO           ## pixels covered by the interface: left, top, right, bottom

var _at := Vector3.INF
var _size := 2.0
var _fingers := {}
var _down := Vector2.INF
var _moved := false


func look(p_yaw: float, p_pitch: float) -> void:
	yaw = p_yaw
	pitch = p_pitch


func settle() -> void:
	shift = Vector3.ZERO
	near = 1.0


func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed:
			_fingers[e.index] = e.position
		else:
			_fingers.erase(e.index)
		if _fingers.size() > 1:
			_moved = true
	elif e is InputEventScreenDrag and _fingers.has(e.index):
		var before: Vector2 = _fingers[e.index]
		_fingers[e.index] = e.position
		if _fingers.size() == 2:
			for i: int in _fingers:
				if i != e.index:
					var other: Vector2 = _fingers[i]
					zoom(maxf(before.distance_to(other), 1.0) / maxf(e.position.distance_to(other), 1.0))
			_slide((e.position - before) * 0.5)
	elif e is InputEventMouseButton:
		if e.button_index == MOUSE_BUTTON_WHEEL_UP and e.pressed:
			zoom(0.88)
		elif e.button_index == MOUSE_BUTTON_WHEEL_DOWN and e.pressed:
			zoom(1.14)
		elif e.button_index == MOUSE_BUTTON_LEFT:
			if e.pressed:
				_down = e.position
				_moved = false
			else:
				if not _moved and _down != Vector2.INF:
					tapped.emit(e.position)
				_down = Vector2.INF
	elif e is InputEventMouseMotion and _fingers.size() < 2:
		if e.button_mask & MOUSE_BUTTON_MASK_LEFT and _down != Vector2.INF:
			if e.position.distance_to(_down) > 6.0:
				_moved = true
			if _moved:
				yaw -= e.relative.x * 0.006
				pitch = clampf(pitch - e.relative.y * 0.006, -1.55, 1.55)
		elif e.button_mask & (MOUSE_BUTTON_MASK_RIGHT | MOUSE_BUTTON_MASK_MIDDLE):
			_slide(e.relative)
	elif e is InputEventMagnifyGesture:
		zoom(1.0 / e.factor)


func zoom(by: float) -> void:
	near = clampf(near * by, 0.025, 3.5)


func _slide(by: Vector2) -> void:
	var tall := camera.get_viewport().get_visible_rect().size.y
	var metres := 2.0 * _distance() * tan(deg_to_rad(camera.fov * 0.5)) / tall
	shift += (camera.basis.x * -by.x + camera.basis.y * by.y) * metres
	shift = shift.limit_length(_size * 1.5)


func _distance() -> float:
	return maxf(_size * near / sin(deg_to_rad(camera.fov * 0.5)), 0.16)


func _process(dt: float) -> void:
	if camera == null:
		return
	camera.fov = 38.0
	if turntable:
		yaw += dt * 0.35
	if _at == Vector3.INF or _at.distance_to(focus) > 14.0:
		_at = focus
		_size = reach
	_at = _at.lerp(focus, 1.0 - exp(-7.0 * dt))
	_size = lerpf(_size, reach, 1.0 - exp(-4.0 * dt))
	var turn := Basis(Vector3.UP, yaw) * Basis(Vector3.RIGHT, pitch)
	var view := camera.get_viewport().get_visible_rect().size
	# Fit what is left of the screen once the panels have had their share.
	var free := Vector2(view.x - room.x - room.z, view.y - room.y - room.w).max(Vector2(80, 80))
	var fit := view.y / minf(free.y, free.x)
	var away := _distance() * fit
	var metres := 2.0 * away * tan(deg_to_rad(camera.fov * 0.5)) / view.y
	var off := Vector2(room.z - room.x, room.y - room.w) * 0.5 * metres
	camera.basis = turn
	camera.position = _at + shift + turn * Vector3(off.x, off.y, away)
	camera.near = clampf(away * 0.05, 0.01, 0.1)
