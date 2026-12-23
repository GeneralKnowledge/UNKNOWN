class_name Hud
extends CanvasLayer
## Everything between the player's eye and the cave: grain, darkness at the
## edges, and as few words as possible.

signal begun(way: String)
signal lab_wanted
signal quality_picked(level: int)

const INK := Color(0.80, 0.76, 0.68)

var veil := ColorRect.new()
var _lens := ColorRect.new()
var _glass: ShaderMaterial
var _title := VBoxContainer.new()
var _begin := Button.new()
var _others := HBoxContainer.new()
var _again := Button.new()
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
	_title.add_theme_constant_override("separation", 16)
	add_child(_title)
	var name_label := Label.new()
	name_label.text = "UNKNOWN"
	name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	name_label.add_theme_font_size_override("font_size", 54)
	name_label.add_theme_color_override("font_color", INK)
	_title.add_child(name_label)
	var advice := Label.new()
	advice.text = "Best in the dark, with headphones."
	advice.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	advice.add_theme_color_override("font_color", INK.darkened(0.35))
	_title.add_child(advice)
	_begin.text = "Carving rock"
	_begin.disabled = true
	_begin.custom_minimum_size = Vector2(220, 52)
	_begin.pressed.connect(func() -> void: begun.emit("long"))
	_again.text = "Carry on with the survey"
	_again.custom_minimum_size = Vector2(220, 52)
	_again.visible = false
	_again.pressed.connect(func() -> void: begun.emit("carry on"))
	_title.add_child(_again)
	_title.add_child(_begin)
	_others.alignment = BoxContainer.ALIGNMENT_CENTER
	_others.modulate.a = 0.0
	for q: Array in [["The short way, 3 minutes", "short"], ["Measure this machine", "measure"]]:
		var b := Button.new()
		b.text = q[0]
		b.custom_minimum_size.y = 44
		b.pressed.connect(func() -> void: begun.emit(q[1]))
		_others.add_child(b)
	_title.add_child(_others)
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	_title.add_child(row)
	var pick := OptionButton.new()
	for n: String in Quality.NAMES:
		pick.add_item(n + " detail")
	Quality.current()
	pick.selected = Quality.level
	pick.custom_minimum_size.y = 44
	pick.item_selected.connect(func(i: int) -> void: quality_picked.emit(i))
	row.add_child(pick)
	var lab := Button.new()
	lab.text = "Creature lab"
	lab.custom_minimum_size.y = 44
	lab.pressed.connect(func() -> void: lab_wanted.emit())
	row.add_child(lab)


func ready_to_begin(can_carry_on := false) -> void:
	_begin.text = "Start again from the top" if can_carry_on else "Go down"
	_begin.disabled = false
	_again.visible = can_carry_on
	_others.modulate.a = 1.0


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
	_line_left -= dt
	_line.modulate.a = clampf(minf(_line_left, 1.0), 0.0, 1.0)
