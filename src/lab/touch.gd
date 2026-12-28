class_name TouchControls
extends CanvasLayer
## Fingers instead of a mouse and keyboard. Only added on a touchscreen.
##
## Following: one finger turns the view, two pinch, a tap calls the creature.
## Flying and on foot: the left half is a stick, the right half looks around.
## Pushing the stick all the way runs, which is loud.

signal pressed(action: String)

const STICK_REACH := 60.0
const TAP_TIME := 260          ## milliseconds
const TAP_SLOP := 12.0

var observer: Observer
var in_game := false           ## on foot only: no modes, no panel
var has_book := false
var has_tools := true         ## anything to throw or to work
var bare := false:            ## nothing on the picture but the picture
	set(v):
		bare = v
		_buttons.visible = not v
var _fingers := {}             ## index -> where it is now
var _down_at := Vector2.ZERO
var _down_time := 0
var _stick_finger := -1
var _stick_from := Vector2.ZERO
var _buttons := HFlowContainer.new()
var _mode_buttons: Array[Button] = []
var _on_foot: Array[Button] = []
var _ring := Control.new()


func _ready() -> void:
	layer = 2  # the panel must not cover the button that closes it
	_ring.set_anchors_preset(Control.PRESET_FULL_RECT)
	_ring.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ring.draw.connect(_draw_stick)
	add_child(_ring)
	_buttons.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE, Control.PRESET_MODE_MINSIZE, 12)
	_buttons.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_buttons.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_buttons.add_theme_constant_override("h_separation", 6)
	_buttons.add_theme_constant_override("v_separation", 6)
	add_child(_buttons)
	if not in_game:
		for m in ["Follow", "Fly", "On foot"]:
			_mode_buttons.append(_button(m))
	_button("Torch")
	if has_tools:
		_button("Flare")
	_on_foot.append(_button("Crouch"))
	_on_foot.back().toggle_mode = true
	if has_tools:
		_button("Use" if in_game else "Panel")
	if has_book:
		_button("Book")
	observer.mode_changed.connect(_show_mode)
	_show_mode()


func _button(text: String) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size = Vector2(56, 44)
	b.add_theme_font_size_override("font_size", 14)
	b.pressed.connect(func() -> void: pressed.emit(text))
	_buttons.add_child(b)
	return b


func _show_mode() -> void:
	for i in _mode_buttons.size():
		_mode_buttons[i].modulate = Color(1.0, 0.75, 0.6) if i == observer.mode else Color(1, 1, 1, 0.75)
	for b in _on_foot:
		b.visible = observer.mode == Observer.Mode.WALK
		b.set_pressed_no_signal(false)
	observer.crouching = false
	_release_stick()


func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed:
			_finger_down(e)
		else:
			_finger_up(e)
	elif e is InputEventScreenDrag and _fingers.has(e.index):
		_finger_moved(e)


func _finger_down(e: InputEventScreenTouch) -> void:
	_fingers[e.index] = e.position
	if _fingers.size() == 1:
		_down_at = e.position
		_down_time = Time.get_ticks_msec()
	else:
		_down_time = 0
	var left := e.position.x < get_viewport().get_visible_rect().size.x * 0.5
	if observer.mode != Observer.Mode.FOLLOW and left and _stick_finger < 0:
		_stick_finger = e.index
		_stick_from = e.position


func _finger_up(e: InputEventScreenTouch) -> void:
	if not _fingers.erase(e.index):
		return
	var tapped := Time.get_ticks_msec() - _down_time < TAP_TIME and e.position.distance_to(_down_at) < TAP_SLOP
	if tapped and not e.canceled and observer.mode != Observer.Mode.WALK:
		observer.call_to(e.position)
	if e.index == _stick_finger:
		_release_stick()


func _finger_moved(e: InputEventScreenDrag) -> void:
	var before: Vector2 = _fingers[e.index]
	_fingers[e.index] = e.position
	if e.index == _stick_finger:
		observer.stick = ((e.position - _stick_from) / STICK_REACH).limit_length(1.0)
		_ring.queue_redraw()
	elif observer.mode == Observer.Mode.FOLLOW and _fingers.size() == 2:
		for i: int in _fingers:
			if i != e.index:
				var other: Vector2 = _fingers[i]
				observer.zoom(maxf(before.distance_to(other), 1.0) / maxf(e.position.distance_to(other), 1.0))
	else:
		observer.turn((e.position - before) * 1.8)


func _release_stick() -> void:
	_stick_finger = -1
	observer.stick = Vector2.ZERO
	_ring.queue_redraw()


func _draw_stick() -> void:
	if _stick_finger < 0:
		return
	_ring.draw_arc(_stick_from, STICK_REACH, 0.0, TAU, 48, Color(1, 1, 1, 0.18), 2.0, true)
	_ring.draw_circle(_stick_from + observer.stick * STICK_REACH, 20.0, Color(1, 1, 1, 0.22))
