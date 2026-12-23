class_name Registry
extends Gallery
## Everybody who has been written down, and how they are related.

const FILTERS := ["Everyone", "In the cave", "Met below"]

var _filter := 0
var _choosing := Callable()        ## set while somebody is being picked for something
var _sure := ""                    ## id of the one about to be deleted
var _tree: Organism


func opened() -> void:
	_choosing = Callable()
	_tree = null
	_lay_out()


func choose(act: Callable) -> void:
	_choosing = act
	_lay_out()


func tree_of(o: Organism) -> void:
	_tree = o
	_lay_out()


func _lay_out() -> void:
	clear()
	Kit.empty(_tools)
	var top := Kit.flow(_tools)
	Kit.button(top, "Back to the table", close)
	if _tree:
		_draw_tree(top)
		return
	Kit.choice(top, FILTERS, _filter, func(i: int) -> void:
		_filter = i
		_lay_out())
	if not _choosing.is_valid():
		Kit.button(top, "Import", _import)
	var all := Catalogue.listed()
	all.reverse()
	all = all.filter(func(o: Organism) -> bool: return _filter == 0 or _filter == 1 and o.resident or _filter == 2 and not o.sightings.is_empty())
	Kit.say(_tools, "Choose who to compare with." if _choosing.is_valid() else ("%d on record." % all.size() if not all.is_empty()
			else ["Nobody has been saved yet.", "Nobody from here lives in the cave yet. Open a specimen and press Release into the cave.", "Creatures you meet in The Hollow are written down here."][_filter]))
	for o: Organism in all:
		card(o, _about(o), func() -> void: _press(o))
		if not _choosing.is_valid():
			var f := Kit.flow(cards[o.id].column, 4)
			Kit.button(f, "Copy", func() -> void:
				Catalogue.copy(o)
				_lay_out(), "Duplicate")
			Kit.button(f, "Tree", func() -> void: tree_of(o))
			Kit.button(f, "Really delete" if _sure == o.id else "Delete", func() -> void:
				if _sure == o.id:
					Catalogue.forget(o.id)
					_sure = ""
				else:
					_sure = o.id
				_lay_out())


func _press(o: Organism) -> void:
	var act := _choosing
	close()
	if act.is_valid():
		act.call(o)
	else:
		lab.examine(o)


static func _about(o: Organism) -> String:
	var out := "%s, generation %d" % [o.species, o.generation]
	if o.resident:
		out += ". Lives in the cave"
	if not o.sightings.is_empty():
		out += ". Seen %d times, last in %s" % [o.sightings.size(), o.place] if o.sightings.size() > 1 else ". Seen once, in %s" % o.place
	return out


# --- Passing them on -------------------------------------------------------------------------------

## As text, because text gets through wherever a file might not.
func hand_out(o: Organism) -> void:
	desk.show_page(self)
	clear()
	Kit.empty(_tools)
	var text := JSON.stringify(o.to_data())
	var file := "%s.organism.json" % o.name.to_lower().validate_filename().replace(" ", "-")
	Kit.say(_tools, "This is all of %s. Copy it somewhere, and Import in the catalogue will grow it again." % o.name, Kit.INK)
	var f := Kit.flow(_tools)
	Kit.button(f, "Copy", func() -> void:
		DisplayServer.clipboard_set(text)
		desk.tell("Copied"))
	Kit.button(f, "Save as a file", func() -> void:
		if OS.has_feature("web"):
			JavaScriptBridge.download_buffer(text.to_utf8_buffer(), file, "application/json")
			return
		DirAccess.make_dir_recursive_absolute("user://exported")
		var to := FileAccess.open("user://exported/" + file, FileAccess.WRITE)
		to.store_string(text)
		desk.tell("Saved as %s" % ProjectSettings.globalize_path("user://exported/" + file), 7.0))
	Kit.button(f, "Back to the table", close)
	var box := TextEdit.new()
	box.text = text
	box.editable = false
	box.custom_minimum_size.y = 220
	box.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	_tools.add_child(box)


func _import() -> void:
	Kit.empty(_tools)
	clear()
	Kit.say(_tools, "Paste the contents of an exported organism.", Kit.INK)
	var box := TextEdit.new()
	box.custom_minimum_size.y = 180
	box.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	_tools.add_child(box)
	var f := Kit.flow(_tools)
	Kit.button(f, "Take it in", func() -> void:
		var o := Organism.from_data(JSON.parse_string(box.text))
		if o == null:
			desk.tell("That does not read as an organism")
			return
		if Catalogue.all.has(o.id):
			o.id = Organism.new_id()
		o.resident = false
		Catalogue.keep(o)
		close()
		lab.examine(o))
	Kit.button(f, "Never mind", _lay_out)
	box.grab_focus()


# --- The tree --------------------------------------------------------------------------------------

func _draw_tree(top: Node) -> void:
	Kit.button(top, "Catalogue", func() -> void:
		_tree = null
		_lay_out())
	var tree := Family.new()
	tree.gather(_tree, lab, photographer())
	tree.chosen.connect(func(o: Organism) -> void:
		close()
		lab.examine(o))
	Kit.say(_tools, "%d in this family. The oldest is on the left. Tap one to look at it." % tree.size_of())
	_grid.add_child(tree)


## Drawn sideways: generations go to the right, brothers and sisters downwards.
class Family:
	extends Control
	signal chosen(o: Organism)
	const STEP := Vector2(176, 96)
	const CARD := Vector2(136, 84)
	var _all := {}
	var _at := {}
	var _row := 0
	var _who: Organism

	func size_of() -> int:
		return _all.size()

	func gather(o: Organism, lab: Laboratory, portrait: Portrait) -> void:
		_who = o
		var everyone := Catalogue.all.duplicate()
		everyone.merge(lab.known, true)
		var root := o
		var seen := {}
		while not root.parents.is_empty() and everyone.has(root.parents[0]) and not seen.has(root.id):
			seen[root.id] = true
			root = everyone[root.parents[0]]
		var kids := {}
		for p: Organism in everyone.values():
			if not p.parents.is_empty():
				kids[p.parents[0]] = kids.get(p.parents[0], []) + [p]
		_place(root, 0, kids)
		var most := Vector2.ZERO
		for id: String in _at:
			most = most.max(_at[id] + CARD)
			_add(_all[id], portrait)
		custom_minimum_size = most + Vector2(8, 8)

	## Whole litters nobody did anything with are left out.
	func _matters(p: Organism, kids: Dictionary) -> bool:
		return p.kept or p == _who or p.parents.has(_who.id) and not kids.get(_who.id, []).size() > 12 or kids.get(p.id, []).any(func(k: Organism) -> bool: return _matters(k, kids))

	func _place(p: Organism, depth: int, kids: Dictionary) -> float:
		_all[p.id] = p
		var ys := []
		for k: Organism in kids.get(p.id, []):
			if not _all.has(k.id) and _matters(k, kids):
				ys.append(_place(k, depth + 1, kids))
		var y: float
		if ys.is_empty():
			y = _row * STEP.y
			_row += 1
		else:
			y = (ys[0] + ys[ys.size() - 1]) * 0.5
		_at[p.id] = Vector2(depth * STEP.x, y)
		return y

	func _add(p: Organism, portrait: Portrait) -> void:
		var b := Button.new()
		b.position = _at[p.id]
		b.size = CARD
		b.focus_mode = Control.FOCUS_NONE
		b.tooltip_text = "%s\n%s" % [p.name, "\n".join(PackedStringArray(p.history.map(func(h: Dictionary) -> String: return h.what)))]
		b.pressed.connect(func() -> void: chosen.emit(p))
		if p == _who:
			b.add_theme_stylebox_override("normal", Kit._flat(Color(0.23, 0.14, 0.10), Kit.RUST))
		add_child(b)
		var pic := TextureRect.new()
		pic.position = Vector2(4, 4)
		pic.size = Vector2(CARD.x - 8, CARD.y - 26)
		pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		pic.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(pic)
		var l := Kit.label(p.name, 13)
		l.position = Vector2(8, CARD.y - 22)
		l.size = Vector2(CARD.x - 16, 20)
		l.clip_text = true
		b.add_child(l)
		portrait.taken.connect(func(o: Organism, t: Texture2D) -> void:
			if o == p and is_instance_valid(pic):
				pic.texture = t)
		portrait.ask(p)

	func _draw() -> void:
		for id: String in _all:
			var p: Organism = _all[id]
			for k in p.parents.size():
				if not _at.has(p.parents[k]):
					continue
				var a: Vector2 = _at[p.parents[k]] + Vector2(CARD.x, CARD.y * 0.5)
				var b: Vector2 = _at[id] + Vector2(0, CARD.y * 0.5)
				var mid := (a.x + b.x) * 0.5
				draw_polyline(PackedVector2Array([a, Vector2(mid, a.y), Vector2(mid, b.y), b]), Kit.EDGE.lightened(0.2) if k == 0 else Color(Kit.RUST, 0.5), 1.5, true)
