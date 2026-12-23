class_name LabPanel
extends CanvasLayer
## The live configuration interface. Sliders are generated from
## CreatureConfig.SPECS, so a new parameter appears here by itself.

signal spawn_requested(cfg: CreatureConfig, keep_others: bool)
signal regrow_requested
signal remove_requested
signal option_changed(name: String, value: Variant)

var cfg: CreatureConfig
var body := PanelContainer.new()
var readout := Label.new()
var help := Label.new()
var veil := ColorRect.new()
var _list := VBoxContainer.new()
var _title := Label.new()
var _keep := CheckBox.new()
var _regrow := -1.0
var _rng := RandomNumberGenerator.new()


func _ready() -> void:
	_rng.randomize()
	veil.color = Color(0, 0, 0, 1)
	veil.set_anchors_preset(Control.PRESET_FULL_RECT)
	veil.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(veil)
	readout.position = Vector2(18, 14)
	readout.add_theme_font_size_override("font_size", 14)
	readout.add_theme_color_override("font_color", Color(0.80, 0.76, 0.68))
	readout.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.9))
	add_child(readout)
	help.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT, Control.PRESET_MODE_MINSIZE, 16)
	help.grow_vertical = Control.GROW_DIRECTION_BEGIN
	help.add_theme_font_size_override("font_size", 13)
	help.add_theme_color_override("font_color", Color(0.62, 0.60, 0.55))
	help.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.9))
	add_child(help)

	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.045, 0.042, 0.04, 0.90)
	style.set_content_margin_all(14)
	body.add_theme_stylebox_override("panel", style)
	body.set_anchors_preset(Control.PRESET_RIGHT_WIDE)
	body.offset_left = -350
	add_child(body)
	var scroll := ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	body.add_child(scroll)
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	col.add_theme_constant_override("separation", 6)
	scroll.add_child(col)

	_button(col, "Back to the table", func() -> void: get_tree().change_scene_to_file("res://scenes/laboratory.tscn"))
	_heading(col, "Organism")
	for preset in CreatureConfig.presets():
		_button(col, preset.title, func() -> void: _spawn(preset.duplicate()))
	_button(col, "Grow something unknown", func() -> void: _spawn(CreatureConfig.random(_rng.randi() % 1000000)))
	_button(col, "Mutate this one", func() -> void:
		if cfg:
			_spawn(cfg.mutated(_rng.randi() % 1000000)))
	_keep.text = "Keep the others alive"
	col.add_child(_keep)
	_button(col, "Remove this one", func() -> void: remove_requested.emit())

	_heading(col, "Laboratory")
	_check(col, "Work lights (L)", "lights", false)
	_check(col, "Show forces, footholds and routes (X)", "debug", false)
	_check(col, "Let it decide for itself", "autonomous", true)
	var row := HBoxContainer.new()
	var lab := Label.new()
	lab.text = "Time"
	lab.custom_minimum_size.x = 70
	row.add_child(lab)
	var s := HSlider.new()
	s.min_value = 0.0
	s.max_value = 1.0
	s.step = 0.05
	s.value = 1.0
	s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	s.value_changed.connect(func(x: float) -> void: option_changed.emit("time", x))
	row.add_child(s)
	col.add_child(row)
	col.add_child(_title)
	_title.add_theme_font_size_override("font_size", 17)
	col.add_child(_list)


func _heading(to: Control, text: String) -> void:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", 17)
	l.add_theme_color_override("font_color", Color(0.86, 0.62, 0.48))
	to.add_child(l)


func _button(to: Control, text: String, act: Callable) -> void:
	var b := Button.new()
	b.text = text
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.focus_mode = Control.FOCUS_NONE
	b.pressed.connect(act)
	to.add_child(b)


func _check(to: Control, text: String, key: String, on: bool) -> void:
	var c := CheckBox.new()
	c.text = text
	c.button_pressed = on
	c.name = key
	c.focus_mode = Control.FOCUS_NONE
	c.toggled.connect(func(v: bool) -> void: option_changed.emit(key, v))
	to.add_child(c)
	c.add_to_group("lab_checks")


func toggle(key: String) -> void:
	for c: CheckBox in get_tree().get_nodes_in_group("lab_checks"):
		if c.name == key:
			c.button_pressed = not c.button_pressed


func set_check(key: String, on: bool) -> void:
	for c: CheckBox in get_tree().get_nodes_in_group("lab_checks"):
		if c.name == key:
			c.set_pressed_no_signal(on)


func _spawn(c: CreatureConfig) -> void:
	spawn_requested.emit(c, _keep.button_pressed)


func show_config(c: CreatureConfig) -> void:
	cfg = c
	for child in _list.get_children():
		child.queue_free()
	if c == null:
		_title.text = ""
		return
	_title.text = c.title
	_title.add_theme_color_override("font_color", Color(0.86, 0.62, 0.48))
	if c.plan != CreatureConfig.Plan.MASS:
		var gait := OptionButton.new()
		gait.focus_mode = Control.FOCUS_NONE
		for g in ["Alternating gait", "Wave gait", "Ripple gait", "Free gait, no coordination"]:
			gait.add_item(g)
		gait.selected = c.gait
		gait.item_selected.connect(func(i: int) -> void:
			c.gait = i as CreatureConfig.Gait
			_regrow = 0.05)
		_list.add_child(gait)
	var group := ""
	for key: String in CreatureConfig.SPECS:
		var spec: Array = CreatureConfig.SPECS[key]
		if c.plan not in spec[5]:
			continue
		if spec[1] != group:
			group = spec[1]
			var l := Label.new()
			l.text = group
			l.add_theme_color_override("font_color", Color(0.62, 0.60, 0.55))
			_list.add_child(l)
		_slider(c, key, spec)


func _slider(c: CreatureConfig, key: String, spec: Array) -> void:
	var row := HBoxContainer.new()
	var name_l := Label.new()
	name_l.text = spec[0]
	name_l.custom_minimum_size.x = 150
	name_l.add_theme_font_size_override("font_size", 13)
	row.add_child(name_l)
	var s := HSlider.new()
	s.min_value = spec[2]
	s.max_value = spec[3]
	s.step = spec[4]
	s.allow_greater = true
	s.value = c.get(key)
	s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	s.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	s.focus_mode = Control.FOCUS_NONE
	row.add_child(s)
	var val := Label.new()
	val.custom_minimum_size.x = 44
	val.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	val.add_theme_font_size_override("font_size", 13)
	val.text = str(snappedf(c.get(key), spec[4]))
	row.add_child(val)
	s.value_changed.connect(func(x: float) -> void:
		c.set(key, x)
		val.text = str(snappedf(x, spec[4]))
		if spec[6]:
			_regrow = 0.25)
	_list.add_child(row)


func _process(dt: float) -> void:
	# Anatomy changes regrow the animal once the slider settles.
	if _regrow > 0.0:
		_regrow -= dt
		if _regrow <= 0.0:
			regrow_requested.emit()
