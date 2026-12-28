class_name Hud
extends CanvasLayer
## Everything between the player's eye and the cave: grain, darkness at the
## edges, and as few words as possible.

signal begun(way: String)
signal lab_wanted
signal leave_wanted
signal quality_picked(level: int)

const INK := Color(0.80, 0.76, 0.68)

var dimmed := 0.0
var veil := ColorRect.new()
var _lens := ColorRect.new()
var _glass: ShaderMaterial
var _title := VBoxContainer.new()
var _name := Label.new()
var _advice := Label.new()
var _ways := VBoxContainer.new()
var _others := HFlowContainer.new()
var _settings := VBoxContainer.new()
var _again: Button
var _whole: Button
var _warning := Label.new()
var _leave := Button.new()
var _sure := 0.0              ## seconds left in which a second press leaves
var _hint := Label.new()
var _line := Label.new()
var _paper := PanelContainer.new()
var _paper_text := Label.new()
var _line_left := 0.0
var _fade: Tween


func _ready() -> void:
	_glass = ShaderMaterial.new()
	_glass.shader = load("res://shaders/lens.gdshader")
	_lens.material = _glass
	_lens.set_anchors_preset(Control.PRESET_FULL_RECT)
	_lens.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_lens)
	veil.color = Color.BLACK
	veil.set_anchors_preset(Control.PRESET_FULL_RECT)
	veil.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(veil)
	_text(_hint, 15, Control.PRESET_CENTER_BOTTOM, -118 if Quality.touch() else -90)
	_text(_line, 19, Control.PRESET_CENTER_BOTTOM, -150)
	var sheet := StyleBoxFlat.new()
	sheet.bg_color = Color(0.56, 0.52, 0.41)
	sheet.set_content_margin_all(26)
	_paper.add_theme_stylebox_override("panel", sheet)
	_paper.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	_paper.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_paper.grow_vertical = Control.GROW_DIRECTION_BOTH
	_paper.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_paper_text.custom_minimum_size.x = 300
	_paper_text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_paper_text.add_theme_color_override("font_color", Color(0.10, 0.08, 0.06))
	_paper_text.add_theme_font_size_override("font_size", 17)
	_paper.add_child(_paper_text)
	_paper.visible = false
	add_child(_paper)
	_build_title()


func _text(l: Label, size: int, preset: int, up: float) -> void:
	l.set_anchors_preset(preset)
	var fit := func() -> void:
		var half := minf(320.0, get_viewport().get_visible_rect().size.x * 0.5 - 14.0)
		l.offset_left = -half
		l.offset_right = half
	fit.call()
	get_viewport().size_changed.connect(fit)
	l.grow_vertical = Control.GROW_DIRECTION_BEGIN
	l.offset_top = up
	l.offset_bottom = up + 40
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", INK)
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.9))
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(l)


func _build_title() -> void:
	_title.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	_title.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_title.grow_vertical = Control.GROW_DIRECTION_BOTH
	_title.alignment = BoxContainer.ALIGNMENT_CENTER
	_title.add_theme_constant_override("separation", 14)
	add_child(_title)
	_name.text = "UNKNOWN"
	_name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_name.add_theme_color_override("font_color", INK)
	var wide := FontVariation.new()
	wide.base_font = ThemeDB.fallback_font
	wide.spacing_glyph = 16
	wide.variation_embolden = -0.35
	_name.add_theme_font_override("font", wide)
	_plain(_title)
	_title.add_child(_name)
	_advice.text = "Best in the dark, with headphones." + ("" if Endings.found().is_empty() else "   " + Endings.tally() + " found")
	_advice.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_advice.add_theme_color_override("font_color", INK.darkened(0.12))
	_legible(_advice)
	_title.add_child(_advice)
	_ways.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_ways.add_theme_constant_override("separation", 10)
	_title.add_child(_ways)
	_way("Enter The Hollow", "Two doors. %d endings." % Endings.ALL.size(), func() -> void: begun.emit("short"))
	_others.alignment = FlowContainer.ALIGNMENT_CENTER
	_others.add_theme_constant_override("h_separation", 8)
	_others.add_theme_constant_override("v_separation", 8)
	_title.add_child(_others)
	_again = _other("Carry on in the whole cave", func() -> void: begun.emit("carry on"))
	_again.visible = false
	_whole = _other("The whole cave", func() -> void: begun.emit("long"))
	_other("Creature lab", func() -> void: lab_wanted.emit())
	var more := _other("Settings", Callable())
	more.toggle_mode = true
	more.toggled.connect(func(yes: bool) -> void:
		_settings.visible = yes
		_fit_title())
	_settings.visible = false
	_settings.add_theme_constant_override("separation", 6)
	_title.add_child(_settings)
	var row := HFlowContainer.new()
	row.alignment = FlowContainer.ALIGNMENT_CENTER
	_settings.add_child(row)
	var pick := OptionButton.new()
	for n: String in Quality.NAMES:
		pick.add_item(n + " detail")
	Quality.current()
	pick.selected = Quality.level
	pick.custom_minimum_size.y = 44
	pick.item_selected.connect(func(i: int) -> void: quality_picked.emit(i))
	row.add_child(pick)
	var measure := Button.new()
	measure.text = "Speed test"
	measure.custom_minimum_size.y = 44
	measure.pressed.connect(func() -> void: begun.emit("measure"))
	row.add_child(measure)
	var faces := CheckButton.new()
	faces.text = "Flashing images"
	faces.tooltip_text = "One room ends in quick flashes of faces. Off, it does without them."
	faces.button_pressed = Arena.shows_faces()
	faces.custom_minimum_size.y = 44
	faces.toggled.connect(func(yes: bool) -> void: Arena.show_faces(yes))
	row.add_child(faces)
	var thanks := Label.new()
	thanks.text = "Choir recordings: MuseScore General, S. Christian Collins, Michael Cowgill, Frank Wen. Footsteps: Kenney. Breaths: bacruz666, GentlemanWalrus."
	thanks.add_theme_font_size_override("font_size", 10)
	thanks.add_theme_color_override("font_color", INK.darkened(0.5))
	thanks.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	thanks.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_settings.add_child(thanks)
	_warning.text = "Blood, bodies, and one room with flashing images. Settings turns the flashes off."
	_warning.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_warning.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_warning.add_theme_font_size_override("font_size", 12)
	_warning.add_theme_color_override("font_color", INK.darkened(0.2))
	_legible(_warning)
	_title.add_child(_warning)
	_fit_title()
	get_viewport().size_changed.connect(_fit_title)
	_leave.text = "Title"
	_leave.position = Vector2(12, 12)
	_leave.custom_minimum_size = Vector2(56, 44)
	_leave.focus_mode = Control.FOCUS_NONE
	_leave.modulate.a = 0.75
	_leave.visible = false
	_leave.pressed.connect(func() -> void:
		if _sure > 0.0:
			leave_wanted.emit()
		else:
			_leave.text = "Leave? Press again"
			_sure = 3.0)
	add_child(_leave)
	_set_ready(false)


# --- For testing. See Visits ------------------------------------------------------------------

var _places: Control
var _places_way := Button.new()
var _halt := Button.new()

func offer_test(then: Callable) -> void:
	_other("Test", then).disabled = false


func show_places(v: Visits) -> void:
	offer_test(func() -> void: _places.visible = true)
	_places = ColorRect.new()
	(_places as ColorRect).color = Color(0.03, 0.025, 0.02, 0.96)
	_places.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_places.visible = false
	_plain(_places)
	var scroll := ScrollContainer.new()
	scroll.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 14)
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_places.add_child(scroll)
	var all := VBoxContainer.new()
	all.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	all.add_theme_constant_override("separation", 10)
	scroll.add_child(all)
	var top := HFlowContainer.new()
	top.add_theme_constant_override("h_separation", 8)
	top.add_theme_constant_override("v_separation", 8)
	all.add_child(top)
	_press(top, "Run the whole test, about %d minutes" % v.minutes(), func() -> void: v.run())
	_press(top, "Close", Callable())
	for main: bool in [true, false]:
		var l := Label.new()
		l.text = "Go to one of the main places. You walk the last part." if main else "The other endings"
		l.add_theme_font_size_override("font_size", 13)
		l.add_theme_color_override("font_color", INK.darkened(0.25))
		all.add_child(l)
		var some := HFlowContainer.new()
		some.add_theme_constant_override("h_separation", 8)
		some.add_theme_constant_override("v_separation", 8)
		all.add_child(some)
		for s in v.stops:
			if s.walked == main:
				_press(some, s.name, func() -> void: v.go(s))
	add_child(_places)
	for b: Button in [_places_way, _halt]:
		b.custom_minimum_size = Vector2(56, 44)
		b.focus_mode = Control.FOCUS_NONE
		b.modulate.a = 0.75
		b.visible = false
		add_child(b)
	_places_way.text = "Places"
	_places_way.position = Vector2(76, 12)
	_places_way.pressed.connect(func() -> void: _places.visible = true)
	_halt.text = "Stop the test"
	_halt.position = Vector2(12, 12)
	_halt.pressed.connect(v.stop)
	move_child(_places, -1)


func _press(on: Control, what: String, then: Callable) -> void:
	var b := Button.new()
	b.text = what
	b.custom_minimum_size.y = 46
	b.add_theme_font_size_override("font_size", 15)
	b.pressed.connect(func() -> void:
		_places.visible = false
		if then.is_valid():
			then.call())
	on.add_child(b)


## While it walks by itself there is only a way to stop it.
func offer_places(yes: bool, by_itself := false) -> void:
	if _places == null:
		return
	_places_way.visible = yes and not by_itself and _sure <= 0.0
	_halt.visible = by_itself


## Words with nothing behind them but the room.
func _legible(l: Label) -> void:
	l.add_theme_color_override("font_outline_color", Color(0.02, 0.015, 0.01, 0.85))
	l.add_theme_constant_override("outline_size", 7)


## Buttons that look like they belong to the wall behind them.
func _plain(on: Control) -> void:
	var t := Theme.new()
	for q: Array in [["normal", 0.68, 0.40], ["hover", 0.55, 0.85], ["pressed", 0.20, 0.95], ["disabled", 0.50, 0.10], ["focus", 0.0, 0.75]]:
		var b := StyleBoxFlat.new()
		b.bg_color = Color(0.020, 0.016, 0.014, q[1])
		b.border_color = Color(INK, q[2])
		b.set_border_width_all(1)
		b.set_content_margin_all(10)
		if q[0] == "focus":
			b.draw_center = false
		for kind in ["Button", "OptionButton"]:
			t.set_stylebox(q[0], kind, b)
	on.theme = t


## One of the ways on from the title, and what it is in a few words.
func _way(what: String, about: String, then: Callable) -> Button:
	var b := Button.new()
	b.custom_minimum_size.y = 62
	b.pressed.connect(then)
	var lines := VBoxContainer.new()
	lines.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	lines.alignment = BoxContainer.ALIGNMENT_CENTER
	lines.mouse_filter = Control.MOUSE_FILTER_IGNORE
	lines.add_theme_constant_override("separation", 0)
	b.add_child(lines)
	for k in 2:
		var l := Label.new()
		l.text = [what, about][k]
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.mouse_filter = Control.MOUSE_FILTER_IGNORE
		l.add_theme_font_size_override("font_size", [21, 13][k])
		l.add_theme_color_override("font_color", INK if k == 0 else INK.darkened(0.3))
		lines.add_child(l)
	_ways.add_child(b)
	return b


## And the ones most people will not want the first time.
func _other(what: String, then: Callable) -> Button:
	var b := Button.new()
	b.text = what
	b.custom_minimum_size.y = 44
	b.add_theme_font_size_override("font_size", 14)
	b.add_theme_color_override("font_color", INK.darkened(0.25))
	if then.is_valid():
		b.pressed.connect(then)
	_others.add_child(b)
	return b


## A phone on its side has less room above and below.
func _fit_title() -> void:
	var s := get_viewport().get_visible_rect().size
	var low := s.y < 480.0
	for b: Button in _ways.get_children():
		b.custom_minimum_size = Vector2(minf(340.0, s.x - 32.0), 62 if low else 72)
	_title.add_theme_constant_override("separation", 9 if low else 16)
	_warning.visible = not low or not _settings.visible
	_name.add_theme_font_size_override("font_size", 40 if low else 54)
	_advice.visible = not low or not _settings.visible
	_title.custom_minimum_size.x = minf(560.0, s.x - 24.0)
	_title.reset_size()
	_title.set_anchors_and_offsets_preset(Control.PRESET_CENTER)


func _set_ready(yes: bool) -> void:
	for b: Button in _ways.get_children() + _others.get_children():
		b.disabled = not yes
	_ways.modulate.a = 1.0 if yes else 0.35
	_others.modulate.a = _ways.modulate.a


func ready_to_begin(can_carry_on := false) -> void:
	_again.visible = can_carry_on
	_whole.text = "The whole cave, from the top" if can_carry_on else "The whole cave"
	_fit_title()
	_set_ready(true)


## While something large is being made and the picture will stand still.
func wait_for(what: String) -> void:
	hide_title()
	if _fade:
		_fade.kill()
	veil.color = Color.BLACK
	say(what, 600.0)


## A way back to the title, whenever there is a pointer to press it with.
func offer_leaving(yes: bool) -> void:
	_leave.visible = yes


func hide_title() -> void:
	_title.visible = false


## Fade the dark in or out. 0 is clear.
func darken(to: float, time: float, colour := Color.BLACK) -> Tween:
	if _fade:
		_fade.kill()
	var from := Color(colour, veil.color.a)
	veil.color = from
	_fade = create_tween()
	_fade.tween_property(veil, "color:a", to, time)
	return _fade


## How little can be seen, 0..1, when nothing else has hold of the dark.
func dim(to: float) -> void:
	dimmed = to
	if _fade == null or not _fade.is_running():
		veil.color = Color(Color.BLACK, to)


func hint(text: String) -> void:
	_hint.text = text


func say(text: String, time := 6.0) -> void:
	_line.text = text
	_line_left = time


func read(text: String) -> void:
	_paper_text.text = text
	_paper.visible = true
	_paper.reset_size()
	_paper.set_anchors_and_offsets_preset(Control.PRESET_CENTER)


func reading() -> bool:
	return _paper.visible


func put_down() -> void:
	_paper.visible = false


## fear 0..1 closes in from the edges.
func feel(fear: float) -> void:
	_glass.set_shader_parameter("fear", fear)


func _process(dt: float) -> void:
	if _sure > 0.0:
		_sure -= dt
		if _sure <= 0.0:
			_leave.text = "Title"
			_leave.reset_size()
	_line_left -= dt
	_line.modulate.a = clampf(minf(_line_left, 1.0), 0.0, 1.0)
