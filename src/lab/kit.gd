class_name Kit
## Pieces of interface, so that every screen of the laboratory looks like the
## same laboratory.

const INK := Color(0.90, 0.86, 0.78)
const FAINT := Color(0.62, 0.58, 0.52)
const RUST := Color(0.88, 0.58, 0.42)
const GROUND := Color(0.050, 0.046, 0.044, 0.94)
const RAISED := Color(0.115, 0.105, 0.10)
const EDGE := Color(0.24, 0.215, 0.20)

static var _theme: Theme


static func _flat(bg: Color, edge := Color.TRANSPARENT, pad := Vector2(10, 6), round := 4) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.set_corner_radius_all(round)
	if edge.a > 0.0:
		s.border_color = edge
		s.set_border_width_all(1)
	s.content_margin_left = pad.x
	s.content_margin_right = pad.x
	s.content_margin_top = pad.y
	s.content_margin_bottom = pad.y
	return s


static func theme() -> Theme:
	if _theme:
		return _theme
	var t := Theme.new()
	t.default_font_size = 14
	for type in ["Button", "OptionButton"]:
		t.set_stylebox("normal", type, _flat(RAISED, EDGE))
		t.set_stylebox("hover", type, _flat(Color(0.17, 0.15, 0.14), Color(0.42, 0.34, 0.29)))
		t.set_stylebox("pressed", type, _flat(Color(0.36, 0.20, 0.14), RUST))
		t.set_stylebox("hover_pressed", type, _flat(Color(0.42, 0.24, 0.17), RUST))
		t.set_stylebox("disabled", type, _flat(Color(0.08, 0.075, 0.07), Color(0.15, 0.14, 0.13)))
		t.set_stylebox("focus", type, _flat(Color.TRANSPARENT, INK))
		t.set_color("font_color", type, INK)
		t.set_color("font_hover_color", type, Color.WHITE)
		t.set_color("font_pressed_color", type, Color(1.0, 0.93, 0.86))
		t.set_color("font_hover_pressed_color", type, Color.WHITE)
		t.set_color("font_focus_color", type, INK)
		t.set_color("font_disabled_color", type, Color(0.42, 0.40, 0.37))
	t.set_color("font_color", "Label", INK)
	t.set_stylebox("panel", "PanelContainer", _flat(GROUND, Color.TRANSPARENT, Vector2(14, 12), 0))
	t.set_stylebox("normal", "LineEdit", _flat(Color(0.03, 0.028, 0.027), EDGE))
	t.set_stylebox("focus", "LineEdit", _flat(Color.TRANSPARENT, RUST))
	t.set_color("font_color", "LineEdit", INK)
	t.set_stylebox("panel", "TooltipPanel", _flat(Color(0.03, 0.028, 0.027), EDGE))
	_theme = t
	return t


static func label(text: String, size := 14, tint := INK, wrap := false) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", tint)
	if wrap:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.custom_minimum_size.x = 60
	return l


static func heading(to: Node, text: String) -> Label:
	var l := label(text, 17, RUST)
	if to.get_child_count() > 0:
		var gap := Control.new()
		gap.custom_minimum_size.y = 6
		to.add_child(gap)
	to.add_child(l)
	return l


static func say(to: Node, text: String, tint := FAINT) -> Label:
	var l := label(text, 13, tint, true)
	to.add_child(l)
	return l


static func button(to: Node, text: String, act: Callable, tip := "") -> Button:
	var b := Button.new()
	b.text = text
	b.tooltip_text = tip
	b.custom_minimum_size = Vector2(38, 38)
	b.focus_mode = Control.FOCUS_NONE
	b.pressed.connect(act)
	to.add_child(b)
	return b


## Buttons of which one is down.
static func choice(to: Node, names: Array, chosen: int, act: Callable) -> Array[Button]:
	var group := ButtonGroup.new()
	var out: Array[Button] = []
	for i in names.size():
		var b := button(to, names[i], func() -> void: act.call(i))
		b.toggle_mode = true
		b.button_group = group
		b.button_pressed = i == chosen
		out.append(b)
	return out


## Something that is on or off.
static func check(to: Node, text: String, on: bool, act: Callable, tip := "") -> Button:
	var b := button(to, text, func() -> void: pass, tip)
	b.toggle_mode = true
	b.button_pressed = on
	b.toggled.connect(act)
	return b


static func flow(to: Node, gap := 6) -> HFlowContainer:
	var f := HFlowContainer.new()
	f.add_theme_constant_override("h_separation", gap)
	f.add_theme_constant_override("v_separation", gap)
	to.add_child(f)
	return f


## One row that can be dragged sideways, for where there is no room to wrap.
static func strip(to: Node, gap := 4) -> HBoxContainer:
	var s := ScrollContainer.new()
	s.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	to.add_child(s)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", gap)
	s.add_child(h)
	return h


static func column(to: Node, gap := 7) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.add_theme_constant_override("separation", gap)
	to.add_child(v)
	return v


## A column that scrolls. Dragging on a slider inside it must not be taken for
## scrolling, so sliders keep their own drags.
static func scroll(to: Node) -> VBoxContainer:
	var s := ScrollContainer.new()
	s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	s.size_flags_vertical = Control.SIZE_EXPAND_FILL
	s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	to.add_child(s)
	var inset := MarginContainer.new()
	inset.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	inset.add_theme_constant_override("margin_right", 10)
	s.add_child(inset)
	return column(inset)


## A named slider with its value. `extra` goes in front, for a lock.
static func slider(to: Node, text: String, from: float, upto: float, step: float, value: float, act: Callable, extra: Control = null) -> HSlider:
	var row := HBoxContainer.new()
	if extra:
		row.add_child(extra)
	var l := label(text, 13)
	l.custom_minimum_size.x = 128
	l.clip_text = true
	l.tooltip_text = text
	l.mouse_filter = Control.MOUSE_FILTER_PASS
	row.add_child(l)
	var s := HSlider.new()
	s.min_value = from
	s.max_value = upto
	s.step = step
	s.allow_greater = true
	s.allow_lesser = true
	s.value = value
	s.custom_minimum_size.y = 30
	s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	s.focus_mode = Control.FOCUS_NONE
	row.add_child(s)
	var v := label(_number(value, step), 13, FAINT)
	v.custom_minimum_size.x = 42
	v.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	row.add_child(v)
	s.value_changed.connect(func(x: float) -> void:
		v.text = _number(x, step)
		act.call(x))
	to.add_child(row)
	return s


static func _number(v: float, step: float) -> String:
	return str(roundi(v)) if step >= 1.0 else str(snappedf(v, step))


static func rows(to: Node, pairs: Array) -> void:
	var g := GridContainer.new()
	g.columns = 2
	g.add_theme_constant_override("h_separation", 14)
	g.add_theme_constant_override("v_separation", 3)
	for p: Array in pairs:
		g.add_child(label(p[0], 13, FAINT))
		var v := label(str(p[1]), 13, INK, true)
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		g.add_child(v)
	to.add_child(g)


static func empty(n: Node) -> void:
	for c in n.get_children():
		n.remove_child(c)
		c.queue_free()
