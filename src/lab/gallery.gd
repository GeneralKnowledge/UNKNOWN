class_name Gallery
extends PanelContainer
## A page full of organisms, each with its picture. Evolution and the
## catalogue are both one of these.

var lab: Laboratory
var desk: Desk
var portrait: Portrait
var cards := {}                ## id -> {root, picture, line, pick}

var _column: VBoxContainer
var _tools: VBoxContainer
var _grid: HFlowContainer
var _scroll: ScrollContainer


func setup(p_lab: Laboratory, p_desk: Desk) -> void:
	lab = p_lab
	desk = p_desk
	add_theme_stylebox_override("panel", Kit._flat(Color(0.045, 0.042, 0.040), Color.TRANSPARENT, Vector2(16, 14), 0))
	_column = Kit.column(self, 10)
	_tools = Kit.column(_column, 8)
	_tools.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	var inside := Kit.scroll(_column)
	_scroll = inside.get_parent().get_parent()
	_grid = Kit.flow(inside, 10)
	_grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL


## Made the first time it is needed: it carves itself a room.
func photographer() -> Portrait:
	if portrait == null:
		portrait = Portrait.new()
		add_child(portrait)
		portrait.taken.connect(func(o: Organism, t: Texture2D) -> void:
			if cards.has(o.id):
				cards[o.id].picture.texture = t)
	return portrait


func opened() -> void:
	pass


func close() -> void:
	if portrait:
		portrait.forget_queue()
	desk.show_page(null)


func clear() -> void:
	Kit.empty(_grid)
	cards.clear()
	if portrait:
		portrait.forget_queue()


## A picture, a name, a line about it. Pressing the picture calls `act`.
func card(o: Organism, line: String, act: Callable) -> Dictionary:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", Kit._flat(Kit.RAISED, Kit.EDGE, Vector2(8, 8)))
	# Two to a row on a phone.
	var wide := clampf((get_viewport().get_visible_rect().size.x - 72.0) / 2.0 - 16.0, 130.0, 190.0)
	p.custom_minimum_size.x = wide
	var v := Kit.column(p, 4)
	var b := TextureButton.new()
	b.ignore_texture_size = true
	b.stretch_mode = TextureButton.STRETCH_KEEP_ASPECT_COVERED
	b.custom_minimum_size = Vector2(wide, wide * 0.75)
	b.focus_mode = Control.FOCUS_NONE
	b.pressed.connect(act)
	v.add_child(b)
	var pic := TextureRect.new()
	pic.set_anchors_preset(Control.PRESET_FULL_RECT)
	pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	pic.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(pic)
	var n := Kit.label(o.name, 15)
	n.clip_text = true
	v.add_child(n)
	var l := Kit.say(v, line)
	l.max_lines_visible = 2
	l.custom_minimum_size.y = 38
	l.tooltip_text = line
	l.mouse_filter = Control.MOUSE_FILTER_PASS
	_grid.add_child(p)
	var out := {"root": p, "picture": pic, "line": l, "column": v}
	cards[o.id] = out
	photographer().ask(o)
	return out


static func mark(root: PanelContainer, on: bool) -> void:
	root.add_theme_stylebox_override("panel", Kit._flat(Color(0.23, 0.14, 0.10) if on else Kit.RAISED, Kit.RUST if on else Kit.EDGE, Vector2(8, 8)))
