class_name Observer
extends Node3D
## The camera. Three ways to be in the cave: fly, follow, or stand in it on foot.

signal called(point: Vector3)   ## clicked a place in fly or follow mode
signal mode_changed
signal waded(at: Vector3, strength: float)

enum Mode { FOLLOW, FLY, WALK }

const EYE_HEIGHT := 1.62
const CROUCH_HEIGHT := 0.75

var mode := Mode.FOLLOW
var cave: CaveField
var subject: Creature
var out: Acoustics
var camera := Camera3D.new()
var torch := SpotLight3D.new()
var spill := OmniLight3D.new()
var yaw := 0.6
var pitch := -0.25
var orbit := 11.0
var caught := 0.0
var fear := 0.0                 ## 0..1, closes in from the edges
var gasping := false            ## something has hold of you: say so every step
var stick := Vector2.ZERO        ## touch: x right, y back
var held := false              ## may look but not walk
var led := Vector3.INF         ## the pace somebody else is setting, for this step only
var barrier := Callable()       ## more things in the way: point -> bool
var footing: Footing            ## what stands about, and where its edges are
var fence := Callable()         ## walls that are not rock: point -> where it may be
var crouching := false          ## touch: crouch is held for you

var rope: CaveLayout.Pitch      ## what they are hanging from
var lowered := 0.0            ## metres down a rope
var sunk := 0.0                 ## metres nearer the floor than they would like
var swims := false             ## where deep water carries them instead of closing over
var depth := 0.0                ## metres of water they are standing in

var _feet := Vector3.ZERO
var _down := 1.0               ## which way on is, along the rope
var _hauled := 0.0
var _vel := Vector3.ZERO
var _grounded := false
var _height := EYE_HEIGHT
var _stride := 0.0
var _focus := Vector3.ZERO
var _beam := Senses.Beam.new()
var _torch_lag := Basis.IDENTITY
var _winded := 0.0
var _breath := 0.0


func _ready() -> void:
	camera.fov = 72.0
	camera.near = 0.06
	camera.far = 160.0
	add_child(camera)
	camera.make_current()
	torch.spot_range = 38.0
	torch.spot_angle = 40.0
	torch.spot_angle_attenuation = 2.2
	torch.spot_attenuation = 0.9
	torch.light_energy = 5.5
	torch.light_color = Color(0.93, 0.96, 1.0)
	torch.light_volumetric_fog_energy = 1.6
	torch.shadow_enabled = true
	torch.shadow_blur = 1.2
	add_child(torch)
	# What the lit rock gives back.
	spill.light_color = Color(0.86, 0.88, 0.90)
	spill.omni_range = 9.0
	spill.omni_attenuation = 0.9
	spill.light_energy = 0.55
	spill.light_specular = 0.0
	spill.light_volumetric_fog_energy = 0.0
	add_child(spill)
	_beam.cos_angle = cos(deg_to_rad(24.0))
	_beam.reach = 32.0


func set_mode(m: Mode) -> void:
	mode = m
	caught = 0.0
	if m == Mode.WALK:
		_feet = camera.global_position
		if cave.dist(_feet) < 0.5:
			_feet = cave.layout.at("nave")
		_feet += Vector3.DOWN * maxf(cave.trace(_feet, Vector3.DOWN, 30.0) - 0.1, 0.0)
		_vel = Vector3.ZERO
		_height = EYE_HEIGHT
		# A captured mouse takes a finger's presses away from the buttons. With a
		# touchscreen, wait for a click from a real mouse.
		if not DisplayServer.is_touchscreen_available():
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	else:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	mode_changed.emit()


func _unhandled_input(e: InputEvent) -> void:
	if e.device == InputEvent.DEVICE_ID_EMULATION:
		return  # a finger: TouchControls has it
	if e is InputEventMouseMotion:
		# Browsers may refuse to capture the mouse; on foot, dragging then looks.
		var dragging: int = e.button_mask & (MOUSE_BUTTON_MASK_RIGHT | (MOUSE_BUTTON_MASK_LEFT if mode == Mode.WALK else 0))
		if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED or dragging:
			turn(e.relative)
	elif e is InputEventMouseButton and e.pressed:
		if e.button_index == MOUSE_BUTTON_WHEEL_UP:
			zoom(0.9)
		elif e.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			zoom(1.1)
		elif e.button_index == MOUSE_BUTTON_LEFT:
			if mode == Mode.WALK:
				Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
			else:
				call_to(e.position)


func switch_torch() -> void:
	torch.visible = not torch.visible
	out.play("switch", camera.position + Vector3.DOWN * 0.3, -14.0)


## Stand at p, facing along yaw.
func stand_at(p: Vector3, facing: float) -> void:
	camera.position = p
	yaw = facing
	pitch = 0.0
	set_mode(Mode.WALK)


func turn(by: Vector2) -> void:
	yaw -= by.x * 0.003
	pitch = clampf(pitch - by.y * 0.003, -1.5, 1.5)


func zoom(by: float) -> void:
	orbit = clampf(orbit * by, 2.0, 45.0)


## Call the creature to the rock under a point on the screen.
func call_to(at: Vector2) -> void:
	var from := camera.project_ray_origin(at)
	var dir := camera.project_ray_normal(at)
	var s := cave.trace(from, dir, 90.0)
	if s < 90.0:
		called.emit(from + dir * s)


func _physics_process(dt: float) -> void:
	if cave == null:
		return
	var look := Basis(Vector3.UP, yaw) * Basis(Vector3.RIGHT, pitch)
	match mode:
		Mode.WALK: _walk(dt, look)
		Mode.FLY: _fly(dt, look)
		Mode.FOLLOW: _follow(dt, look)
	camera.basis = look
	_torch_lag = _torch_lag.slerp(look, 1.0 - exp(-14.0 * dt)).orthonormalized()
	torch.basis = _torch_lag
	spill.visible = torch.visible and mode == Mode.WALK
	spill.position = camera.position + look * Vector3(0, 0.1, -minf(cave.trace(camera.position, -look.z, 5.0) * 0.5, 2.0))
	torch.position = camera.position + look * Vector3(0.18, -0.16, 0.0)
	Senses.prey_present = mode == Mode.WALK
	Senses.prey = camera.position
	Senses.beams.erase(_beam)
	if torch.visible and mode == Mode.WALK:
		_beam.pos = torch.position
		_beam.dir = -torch.basis.z
		Senses.beams.push_front(_beam)


func _wish(look: Basis) -> Vector3:
	return look * Vector3(stick.x +
		float(Input.is_physical_key_pressed(KEY_D)) - float(Input.is_physical_key_pressed(KEY_A)), 0.0, stick.y +
		float(Input.is_physical_key_pressed(KEY_S)) - float(Input.is_physical_key_pressed(KEY_W)))


func _fly(dt: float, look: Basis) -> void:
	var w := _wish(look)
	w.y += float(Input.is_physical_key_pressed(KEY_E)) - float(Input.is_physical_key_pressed(KEY_Q))
	var fast := 22.0 if Input.is_physical_key_pressed(KEY_SHIFT) else 8.0
	_vel = _vel.lerp(w.limit_length(1.0) * fast, 1.0 - exp(-8.0 * dt))
	camera.position += _vel * dt
	var s := cave.probe(camera.position)
	if s.w < 0.3 and s.w > CaveField.SOLID + 0.5:
		camera.position += Vector3(s.x, s.y, s.z) * (0.3 - s.w)


func _follow(dt: float, look: Basis) -> void:
	if subject == null:
		return
	_focus = _focus.lerp(subject.eye() if subject is SpinePlan else subject.centre(), 1.0 - exp(-4.0 * dt))
	var back := look * Vector3.BACK
	# Stay inside the cave: come closer rather than look through rock.
	var room := cave.trace(_focus, back, orbit, 0.35)
	camera.position = camera.position.lerp(_focus + back * maxf(room, 1.2), 1.0 - exp(-10.0 * dt))


## Take hold of a rope, at whichever end is nearer.
func take_rope(p: CaveLayout.Pitch) -> void:
	rope = p
	_down = -1.0 if _feet.distance_to(p.bottom) < _feet.distance_to(p.top) else 1.0
	_vel = Vector3.ZERO
	out.play("creak", _feet + Vector3.UP, -12.0, 1.3)


## Forward goes on the way you were going, back goes back. Letting go is only
## possible at the ends.
func _hang(dt: float) -> void:
	var on := -(stick.y + float(Input.is_physical_key_pressed(KEY_S)) - float(Input.is_physical_key_pressed(KEY_W)))
	var by := clampf(on, -1.0, 1.0) * _down * float(not held)
	by *= 2.6 if by > 0.0 else 1.7
	var ground := rope.line.y - cave.trace(rope.line, Vector3.DOWN, 60.0)
	_feet.y -= by * dt
	var over := Vector3(rope.line.x, _feet.y, rope.line.z)
	_feet = _feet.lerp(over, 1.0 - exp(-4.0 * dt))
	_hauled += absf(by) * dt
	if _hauled > 0.75:
		_hauled = 0.0
		out.play("creak" if randf() < 0.3 else "scrape", _feet + Vector3.UP * 1.5, -19.0, randf_range(1.2, 1.6))
		Senses.make_noise(_feet, 6.0)
	_height = lerpf(_height, EYE_HEIGHT, 1.0 - exp(-8.0 * dt))
	if _feet.y <= ground + 0.05 and by >= 0.0:
		rope = null
		_feet.y = ground + 0.1
		_footstep(-10.0)
	elif _feet.y > rope.top.y - 0.4 and by <= 0.0:
		_feet = rope.top
		rope = null
		_footstep(-14.0)
	camera.position = camera.position.lerp(_feet + Vector3.UP * _height, 1.0 - exp(-14.0 * dt))
	_breathe(dt)


## Something has put its weight against you.
func shove(by: Vector3) -> void:
	_vel += by


## Carried along, whatever your own legs are doing.
func carry(by: Vector3) -> void:
	_feet += by


func feet() -> Vector3:
	return _feet


func _walk(dt: float, look: Basis) -> void:
	if rope:
		_hang(dt)
		return
	depth = clampf(cave.layout.water_at(_feet) - _feet.y, 0.0, 3.0)
	var wading := clampf(depth / 1.2, 0.0, 1.0)
	# Z as well as Ctrl, because Ctrl+W closes a browser tab.
	var crouch := crouching or Input.is_physical_key_pressed(KEY_CTRL) or Input.is_physical_key_pressed(KEY_Z)
	crouch = crouch and wading < 0.5
	var run := (Input.is_physical_key_pressed(KEY_SHIFT) or stick.length() > 0.95) and not crouch
	var w := _wish(Basis(Vector3.UP, yaw)).limit_length(1.0) * float(not held)
	var pace := 1.1 if crouch else (4.3 if run else 2.2)
	pace *= 1.0 - 0.55 * wading
	var flat := Vector3(_vel.x, 0, _vel.z).lerp(w * pace, 1.0 - exp(-(12.0 if _grounded else 2.0) * dt))
	_vel = Vector3(flat.x, _vel.y - 14.0 * dt, flat.z)
	var pulled := led != Vector3.INF
	if pulled:
		# Your legs are doing it. They are not asking you.
		w = Vector3.ZERO if held else w
		flat = Vector3(_vel.x, 0, _vel.z).lerp(led * float(not held) + w * pace * 0.22, 1.0 - exp(-5.0 * dt))
		_vel.x = flat.x
		_vel.z = flat.z
		led = Vector3.INF
	elif _grounded and Input.is_physical_key_pressed(KEY_SPACE):
		_vel.y = 5.0
		Senses.make_noise(_feet, 10.0)
	var before := _feet
	_feet += _vel * dt
	_grounded = false
	var want := maxf((CROUCH_HEIGHT if crouch else EYE_HEIGHT) - sunk, 0.28)
	if swims and depth > 1.15:
		# Up to the chin, and no floor.
		_vel.y = 0.0
		_feet.y = lerpf(_feet.y, cave.layout.water_at(_feet) - want + 0.24 + 0.05 * sin(_breath * TAU), minf(dt * 4.0, 1.0))
	_height = lerpf(_height, want, 1.0 - exp(-10.0 * dt))
	if barrier.is_valid() and barrier.call(_feet + Vector3.UP):
		_feet = before
	for _i in 3:
		for h in [0.32, _height * 0.55, _height]:
			var s := cave.probe(_feet + Vector3.UP * h)
			if s.w < 0.32:
				var n := Vector3(s.x, s.y, s.z)
				_feet += n * (0.32 - s.w)
				if n.y > 0.55:
					_grounded = true
					_vel.y = maxf(_vel.y, 0.0)
	if fence.is_valid():
		_feet = fence.call(_feet + Vector3.UP) - Vector3.UP
	if footing and not pulled and not held:
		_feet = footing.keep_off(_feet)
	var speed := Vector2(_vel.x, _vel.z).length()
	if _grounded and speed > 0.5:
		_stride += speed * dt
		if _stride > (0.7 if crouch else (1.25 if run else 0.85)):
			_stride = 0.0
			Senses.make_noise(_feet, 3.0 if crouch else (24.0 if run else 11.0))
			_footstep(-24.0 if crouch else (-9.0 if run else -14.0))
	_breathe(dt)
	var bob := sin(_stride / 0.85 * PI) * 0.03 * minf(speed / 2.0, 1.0)
	camera.position = _feet + Vector3.UP * (_height + bob - lowered)


## What a boot sounds like depends on what it is standing on.
func _footstep(db: float) -> void:
	var alive := cave.layout.growth_at(_feet + Vector3.UP * 0.5)
	if _feet.y < cave.layout.water_at(_feet) + 0.05:
		out.play("splash", _feet, db + 1.0, randf_range(0.9, 1.2))
		waded.emit(_feet, 0.5)
	elif randf() < alive * 1.3 - 0.3:
		out.play("boot_wet", _feet, db + 1.0, randf_range(0.7, 0.9))
		out.play("squelch", _feet, db - 6.0, randf_range(1.1, 1.5))
	else:
		out.play("boot", _feet, db, randf_range(0.9, 1.1))


func is_crouched() -> bool:
	return _height < 1.1


## You only hear yourself when something has hold of you. The rest of the time
## your own breath would be one more noise between you and the cave.
func _breathe(dt: float) -> void:
	_winded = move_toward(_winded, 1.0 if gasping else 0.0, dt * 0.35)
	gasping = false
	_breath -= dt
	if _winded < 0.3 or _breath > 0.0:
		return
	_breath = lerpf(3.4, 1.7, _winded) * randf_range(0.9, 1.15)
	out.play("gasp", camera.position + camera.basis * Vector3(0, -0.12, -0.15), lerpf(-26.0, -19.0, _winded), randf_range(0.92, 1.04))
