class_name Desk
extends CanvasLayer
## The instruments round the table: what is being looked at, how, and what can
## be done to it. Knows nothing about animals; it asks the laboratory.

const TABS := ["Specimen", "Shape", "Mutate", "Evolve", "Compare", "Catalogue", "Cost"]
## Things that can be kept while the rest is rolled again.
const PARTS := {
	"Head and body": ["plan", "body_size", "body_length", "segments", "face_count", "eyes", "density", "tails", "tail_length", "rng_seed"],
	"Limbs": ["limb_count", "limb_joints", "limb_length", "limb_thickness", "limb_variation", "asymmetry", "hands", "limb_edits", "feelers", "strength", "joint_range", "rng_seed"],
	"Skin": ["Appearance"],
	"Movement": ["Movement"],
	"Behaviour": ["Behaviour"],
}
const PANEL := 372.0

var lab: Laboratory
var close_up := false
var parts := {}                    ## parts that are locked
var single := {}                   ## and single traits
var evolution := Evolution.new()
var registry := Registry.new()

var _root := Control.new()
var _head := VBoxContainer.new()
var _title := Label.new()
var _bar := PanelContainer.new()
var _bar_rows: VBoxContainer
var _panel := PanelContainer.new()
var _tabs: VBoxContainer
var _views: VBoxContainer
var _built_for := -1               ## which way up the rows of buttons were made
var _page: VBoxContainer
var _veil := ColorRect.new()
var _veil_text: Label
var _toast: Label
var _view_buttons: Array[Button] = []
var _act_buttons: Array[Button] = []
var _tab_buttons: Array[Button] = []
var _play: Button
var _when: Label
var _tab := 0
var _open := {"Anatomy": true}     ## which slider groups are unfolded
var _live: Array = []              ## [Label, Callable]
var _folded := false
var _rows: Array = []              ## the last measurement of detail levels
var _pair := {}                    ## trial results of the two being compared
var _toast_left := 0.0
var _trial: Trials
var _portrait := false
var _slim := false             ## rows slide sideways instead of wrapping


func _ready() -> void:
	layer = 5
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.theme = Kit.theme()
	add_child(_root)
	_veil.color = Color(0.03, 0.028, 0.027)
	_veil.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.add_child(_veil)
	_veil_text = Kit.label("Preparing the table", 18, Kit.FAINT)
	_veil_text.set_anchors_preset(Control.PRESET_FULL_RECT)
	_veil_text.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_veil_text.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_veil.add_child(_veil_text)


## Everything else, once there is something to look at.
func open() -> void:
	_head.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_head.add_theme_constant_override("separation", 6)
	_root.add_child(_head)
	var line := HBoxContainer.new()
	line.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_head.add_child(line)
	Kit.button(line, "Leave", lab.leave, "Back to the title")
	_title = Kit.label("", 19)
	_title.add_theme_color_override("font_outline_color", Color(0.05, 0.045, 0.04))
	_title.add_theme_constant_override("outline_size", 6)
	_title.clip_text = true
	_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	line.add_child(_title)
	_views = Kit.column(_head)
	_views.mouse_filter = Control.MOUSE_FILTER_IGNORE

	_root.add_child(_bar)
	_bar_rows = Kit.column(_bar, 6)

	_root.add_child(_panel)
	var column := Kit.column(_panel, 8)
	_tabs = Kit.column(column)
	_page = Kit.scroll(column)

	for p: Control in [evolution, registry]:
		p.set_anchors_preset(Control.PRESET_FULL_RECT)
		p.visible = false
		_root.add_child(p)
	evolution.setup(lab, self)
	registry.setup(lab, self)
	_toast = Kit.label("", 15, Kit.INK, true)
	_toast.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_toast.add_theme_stylebox_override("normal", Kit._flat(Color(0.16, 0.10, 0.08, 0.96), Kit.RUST, Vector2(14, 9)))
	_toast.visible = false
	_root.add_child(_toast)
	_root.move_child(_veil, -1)
	_root.resized.connect(_fit)
	_fit()
	create_tween().tween_property(_veil, "modulate:a", 0.0, 0.8).finished.connect(func() -> void: _veil.visible = false)


func _row(to: Node) -> Container:
	return Kit.strip(to) if _slim else Kit.flow(to, 4)


## The rows of buttons: wrapped where there is width, dragged sideways on a phone.
func _build_rows() -> void:
	if _built_for == int(_slim):
		return
	_built_for = int(_slim)
	for n: Node in [_views, _bar_rows, _tabs]:
		Kit.empty(n)
	var views := _row(_views)
	views.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_view_buttons = Kit.choice(views, Laboratory.VIEWS, lab.view, func(i: int) -> void: lab.set_view(i as Laboratory.View))
	_tab_buttons = Kit.choice(_row(_tabs), TABS, _tab, go)
	_act_buttons = Kit.choice(_row(_bar_rows), Laboratory.ACTS, Laboratory.ACTS.find(lab.act), func(i: int) -> void: lab.perform(Laboratory.ACTS[i]))
	var time := _row(_bar_rows)
	Kit.button(time, "|<", func() -> void: lab.step(-1), "Back one frame (left arrow)")
	_play = Kit.button(time, "Pause", func() -> void: lab.play(not lab.playing), "Space")
	_play.custom_minimum_size.x = 66
	Kit.button(time, ">|", func() -> void: lab.step(1), "Forward one frame (right arrow)")
	Kit.choice(time, ["1x", "1/4", "1/10"], [1.0, 0.25, 0.1].find(lab.pace), func(i: int) -> void: lab.pace = [1.0, 0.25, 0.1][i])
	var turn := Kit.button(time, "Turntable", func() -> void: pass, "T")
	turn.toggle_mode = true
	turn.button_pressed = lab.eyepiece.turntable
	turn.toggled.connect(func(on: bool) -> void: lab.eyepiece.turntable = on)
	var touch := Kit.button(time, "Contacts", func() -> void: pass, "Where the limbs hold, and where the weight falls (X)")
	touch.toggle_mode = true
	touch.button_pressed = lab.bones.show_contacts
	touch.toggled.connect(func(on: bool) -> void:
		lab.bones.show_contacts = on
		lab._redraw())
	_bar_rows.set_meta("contacts", touch)
	var angle := OptionButton.new()
	for a in ["Angle", "Front", "Side", "Behind", "Above", "Below"]:
		angle.add_item(a)
	angle.custom_minimum_size.y = 38
	angle.focus_mode = Control.FOCUS_NONE
	angle.item_selected.connect(func(i: int) -> void:
		_look(i)
		angle.select(0))
	time.add_child(angle)
	_when = Kit.label("", 13, Kit.FAINT)
	_when.custom_minimum_size = Vector2(60, 38)
	_when.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	time.add_child(_when)
	if lab.specimen:
		for i in _act_buttons.size():
			_act_buttons[i].disabled = not lab.able(Laboratory.ACTS[i])
	timed()


func _fit() -> void:
	var s := _root.size
	_portrait = s.x < s.y
	_slim = _portrait or s.y < 480.0
	_build_rows()
	var wide := s.x if _portrait else minf(PANEL, s.x * 0.45)    # less on a phone held sideways
	var tall := s.y * 0.40 if _portrait else s.y
	if _folded:
		tall = 62.0 if _portrait else s.y
		wide = s.x if _portrait else 0.0
	_panel.visible = wide > 0.0
	_panel.position = Vector2(s.x - wide, s.y - tall)
	_panel.size = Vector2(wide, tall)
	var free := s.x if _portrait else s.x - wide
	_head.position = Vector2(12, 10)
	_head.size = Vector2(free - 24, 0)
	_bar.size = Vector2(free, 0)
	_bar.reset_size()
	_bar.size.x = free
	await get_tree().process_frame
	var up := s.y - (tall if _portrait else 0.0)
	_bar.position = Vector2(0, up - _bar.size.y)
	lab.eyepiece.room = Vector4(0, 84, 0.0 if _portrait else wide, _bar.size.y + (tall if _portrait else 0.0))
	_toast.size = Vector2(minf(free - 40, 460), 0)
	_toast.position = Vector2((free - _toast.size.x) * 0.5, 100)


func _look(i: int) -> void:
	if i == 0 or lab.bodies.is_empty():
		return
	var c := lab.bodies[0]
	var ahead := c.eye() - c.centre()
	if c is HubPlan:
		ahead = -(c as HubPlan).frame.z
	elif c is UprightPlan:
		ahead = (c as UprightPlan)._trunk.basis.z
	var y := atan2(ahead.x, ahead.z) if Vector2(ahead.x, ahead.z).length() > 0.05 else 0.0
	lab.eyepiece.settle()
	lab.eyepiece.look([0.0, y, y + PI * 0.5, y + PI, y, y][i], [0.0, -0.05, -0.05, -0.05, -1.5, 1.35][i])


# --- Told by the laboratory ------------------------------------------------------------------------

func refresh() -> void:
	name_changed()
	for i in _act_buttons.size():
		_act_buttons[i].disabled = not lab.able(Laboratory.ACTS[i])
	_pair = {}
	if _trial:
		_trial.cancel()
		_trial = null
	_fill()


func name_changed() -> void:
	_title.text = "  " + lab.specimen.name + ("" if lab.rival == null else "   and   " + lab.rival.name)


func acted() -> void:
	for i in _act_buttons.size():
		_act_buttons[i].set_pressed_no_signal(Laboratory.ACTS[i] == lab.act)


func timed() -> void:
	_play.text = "Pause" if lab.playing else "Play"
	_when.text = "" if lab.reel.at < 0 or lab.playing else "%.2f s ago" % ((lab.reel.frames.size() - 1 - lab.reel.at) / 60.0)


func picked() -> void:
	if lab.bones.picked >= 0 and _tab != 0:
		go(0)
	else:
		_fill()


func measured() -> void:
	for l: Array in _live:
		if is_instance_valid(l[0]):
			l[0].text = l[1].call()


func busy(text: String) -> void:
	tell(text)


func detail_measured(rows: Array) -> void:
	_rows = rows
	_fill()


func practising() -> void:
	tell("%s is working out how to walk. Try %d of %d" % [lab.practice.organism.name, lab.practice.tries, Trials.Practice.TRIES])


func practised() -> void:
	var h := lab.practice.organism.history
	tell("This kind of body does not walk that way" if h.is_empty() or not h.back().what.begins_with("Practised") else h.back().what, 6.0)


func tell(text: String, secs := 3.0) -> void:
	_toast.text = text
	_toast.visible = true
	_toast_left = secs


func press_view(i: int) -> void:
	_view_buttons[i].button_pressed = true
	lab.set_view(i as Laboratory.View)


func toggle_contacts() -> void:
	var b: Button = _bar_rows.get_meta("contacts")
	b.button_pressed = not b.button_pressed


func toggle_panel() -> void:
	_folded = not _folded
	_fit()


func locks() -> Dictionary:
	var out := single.duplicate()
	for p: String in parts:
		for t: String in PARTS[p]:
			out[t] = true
	return out


func _process(dt: float) -> void:
	if _toast_left > 0.0:
		_toast_left -= dt
		if _toast_left <= 0.0:
			_toast.visible = false
	if _trial and _trial.advance(5000):
		var who: String = _trial.get_meta("who")
		_pair[who] = _pair.get(who, {})
		_pair[who].merge(_trial.found, true)
		var kind := _trial.kind
		_trial = null
		if who == lab.specimen.id and lab.rival:
			_start_trial(lab.rival, kind)
		else:
			_fill()


# --- Pages -----------------------------------------------------------------------------------------

func go(i: int) -> void:
	if i == 3 or i == 5:
		_tab_buttons[_tab].set_pressed_no_signal(true)
		_tab_buttons[i].set_pressed_no_signal(false)
		show_page(evolution if i == 3 else registry)
		return
	if _folded and _portrait:
		_folded = false
		_fit()
	elif i == _tab and _portrait and _page.get_child_count() > 0:
		# A second press puts the sheet away, to see more of the animal.
		_folded = true
		_fit()
	_tab = i
	for k in _tab_buttons.size():
		_tab_buttons[k].set_pressed_no_signal(k == i)
	_fill()


func show_page(p: Control) -> void:
	lab.gallery = p != null
	for q: Control in [evolution, registry]:
		q.visible = q == p
	_head.visible = p == null
	_bar.visible = p == null
	_panel.visible = p == null and not (_folded and not _portrait)
	lab.eyepiece.set_process_unhandled_input(p == null)
	if p:
		p.opened()


func _fill() -> void:
	if _page == null or lab.specimen == null:
		return
	Kit.empty(_page)
	_live.clear()
	match TABS[_tab]:
		"Specimen": _specimen()
		"Shape": _shape()
		"Mutate": _mutate()
		"Compare": _compare()
		"Cost": _cost()


func _now(pairs: Array) -> void:
	Kit.rows(_page, pairs.map(func(p: Array) -> Array: return [p[0], p[1].call()]))
	var g := _page.get_child(_page.get_child_count() - 1)
	for i in pairs.size():
		_live.append([g.get_child(i * 2 + 1), pairs[i][1]])


# --- Specimen --------------------------------------------------------------------------------------

func _specimen() -> void:
	var o := lab.specimen
	if lab.bones.picked >= 0 and lab.bones.picked < lab.bodies[0].limbs.size():
		_limb(lab.bones.picked)
	var name_box := LineEdit.new()
	name_box.text = o.name
	name_box.max_length = 28
	name_box.custom_minimum_size.y = 38
	name_box.text_changed.connect(func(t: String) -> void:
		lab.specimen.name = t if t.strip_edges() != "" else lab.specimen.name
		name_changed())
	name_box.text_submitted.connect(func(_t: String) -> void:
		name_box.release_focus()
		if lab.specimen.kept:
			Catalogue.save())
	_page.add_child(name_box)
	Kit.say(_page, "%s. %s, generation %d.%s" % [o.species, {"founder": "As first found", "grown": "Grown here", "mutated": "Mutated", "bred": "Bred", "copied": "A copy", "met": "Met in the cave"}.get(o.origin, o.origin), o.generation,
			" Lives in the cave." if o.resident else ""])
	var f := Kit.flow(_page)
	Kit.button(f, "Saved" if o.kept else "Save", _save).disabled = o.kept
	Kit.button(f, "Duplicate", func() -> void:
		Catalogue.keep(o, lab.known)
		lab.examine(Catalogue.copy(o))
		tell("Duplicated and saved"))
	Kit.button(f, "Take out of the cave" if o.resident else "Release into the cave", func() -> void:
		o.resident = not o.resident
		Catalogue.keep(o, lab.known)
		tell("%s lives in The Hollow now. You may meet it on your next descent." % o.name if o.resident else "%s has left The Hollow" % o.name, 5.0)
		_fill(), "It becomes one of the creatures living in the game")
	Kit.button(f, "Walk with it", lab.let_loose, "Let it loose in the test cave and follow it on foot")
	Kit.button(f, "Export", func() -> void: registry.hand_out(o))
	Kit.button(f, "Family tree", func() -> void:
		show_page(registry)
		registry.tree_of(o))
	Kit.heading(_page, "Body")
	var cfg := o.express()
	var pairs := [["Plan", Organism.plan_name(cfg.plan)], ["Limbs", "%d, %d bones each" % [cfg.limb_count, cfg.limb_joints]], ["Leg length", "%.2f m" % cfg.limb_length],
		["Heads", cfg.face_count], ["Gait", Organism.GAITS[cfg.gait]], ["Habit", Organism.HABITS[cfg.habit]]]
	for t: Array in [["tails", "Tails"], ["eyes", "Loose eyes"], ["feelers", "Feelers"]]:
		if cfg.get(t[0]) > 0:
			pairs.append([t[1], cfg.get(t[0])])
	if not cfg.limb_edits.is_empty():
		pairs.append(["Odd limbs", cfg.limb_edits.size()])
	Kit.rows(_page, pairs)
	Kit.heading(_page, "Right now")
	_now(_vitals(0))
	Kit.heading(_page, "Start from another")
	var g := Kit.flow(_page)
	for p in CreatureConfig.presets():
		Kit.button(g, p.title, func() -> void: lab.examine(Organism.of(p)))
	Kit.say(_page, "Drag to turn it, pinch or scroll to come closer, right-drag or use two fingers to shift. Tap a limb to choose it.")


func _vitals(i: int) -> Array:
	var m := func() -> Laboratory.Meter: return lab.meters[i] if i < lab.meters.size() else null
	var held := func() -> String:
		if i >= lab.bodies.size():
			return ""
		var n := 0
		for l in lab.bodies[i].limbs:
			n += int(l.state == Limb.PLANTED)
		return "%d of %d limbs" % [n, lab.bodies[i].limbs.size()]
	return [
		["Speed", func() -> String: return "%.2f m/s" % m.call().speed if m.call() else ""],
		["Turning", func() -> String: return "%d° a second" % roundi(m.call().turning) if m.call() else ""],
		["Stability", func() -> String: return "%d%%" % roundi(m.call().steady * 100.0) if m.call() else ""],
		["Standing on", held],
		["Slips and knocks", func() -> String: return str(m.call().falls) if m.call() else ""],
	]


func _save() -> void:
	Catalogue.keep(lab.specimen, lab.known)
	tell("%s is in the catalogue" % lab.specimen.name)
	_fill()


func _limb(i: int) -> void:
	var l := lab.bodies[0].limbs[i]
	var e: Dictionary = lab.specimen.genes.get("limb_edits", {}).get(i, {})
	Kit.heading(_page, "Limb %d, %s" % [i + 1, "an arm" if l.has_hand else "a leg"])
	var limb := func() -> Limb: return lab.bodies[0].limbs[i] if not lab.bodies.is_empty() and i < lab.bodies[0].limbs.size() else null
	_now([
		["Doing", func() -> String: return ["holding", "reaching", "feeling about", "limp", "folded"][limb.call().state] if limb.call() else ""],
		["Joints", func() -> String:
			if limb.call() == null:
				return ""
			var j := Bones.joints_of(limb.call())
			var out := PackedStringArray()
			for k in range(1, j.size() - 1):
				out.append("%d°" % roundi(180.0 - rad_to_deg((j[k] - j[k - 1]).angle_to(j[k + 1] - j[k]))))
			return ", ".join(out)],
		["Reach used", func() -> String: return "%d%%" % roundi(100.0 * limb.call().root.distance_to(limb.call().tip) / limb.call().length) if limb.call() else ""],
	])
	Kit.check(_page, "Close-up", close_up, func(on: bool) -> void:
		close_up = on
		lab.eyepiece.settle())
	for s: Array in [["Length", "length", 0.3, 2.6, 1.0], ["Thickness", "girth", 0.4, 2.2, 1.0], ["Joint position", "knee", -0.7, 0.7, 0.0], ["Bones", "joints", 2, 5, lab.bodies[0].cfg.limb_joints]]:
		Kit.slider(_page, s[0], s[2], s[3], 1.0 if s[1] == "joints" else 0.05, e.get(s[1], s[4]), func(v: float) -> void:
			lab.adjust_limb(i, s[1], int(v) if s[1] == "joints" else v))
	var f := Kit.flow(_page)
	Kit.button(f, "Bend it the other way", func() -> void:
		lab.adjust_limb(i, "bend", -float(lab.specimen.genes.get("limb_edits", {}).get(i, {}).get("bend", 1.0))))
	Kit.button(f, "Make it a leg" if l.has_hand else "Make it an arm", func() -> void: lab.adjust_limb(i, "arm", not lab.bodies[0].limbs[i].has_hand))
	Kit.button(f, "Let go of it", func() -> void:
		lab.bones.picked = -1
		_fill())


# --- Shape -----------------------------------------------------------------------------------------

func _shape() -> void:
	Kit.heading(_page, "Randomise")
	var f := Kit.flow(_page)
	for k: String in Organism.KINDS + ["Everything"]:
		Kit.button(f, k, func() -> void: lab.randomise(k, locks()))
	Kit.say(_page, "Keep these as they are:")
	add_locks(_page)
	var g := Kit.flow(_page)
	Kit.button(g, "Step back", lab.go_back, "Ctrl+Z").disabled = lab.past.is_empty()
	Kit.button(g, "Saved" if lab.specimen.kept else "Save this one", _save).disabled = lab.specimen.kept
	var cfg := lab.specimen.express()
	for kind: String in Organism.KINDS:
		var fold := Kit.button(_page, ("- " if _open.get(kind, false) else "+ ") + kind, func() -> void:
			_open[kind] = not _open.get(kind, false)
			_fill())
		fold.alignment = HORIZONTAL_ALIGNMENT_LEFT
		if not _open.get(kind, false):
			continue
		if kind == "Movement":
			_options("Gait", Organism.GAITS, cfg.gait, func(i: int) -> void: lab.adjust("gait", i, false))
		elif kind == "Behaviour":
			_options("Habit", Organism.HABITS, cfg.habit, func(i: int) -> void: lab.adjust("habit", i, false))
		for t: String in CreatureConfig.SPECS:
			var s: Array = CreatureConfig.SPECS[t]
			if Organism.KIND_OF[s[1]] != kind or cfg.plan not in s[5] or t in Organism.HOLDS:
				continue
			var hold := Button.new()
			hold.toggle_mode = true
			hold.button_pressed = single.has(t)
			hold.text = "*" if single.has(t) else " "
			hold.tooltip_text = "Keep this as it is when randomising or mutating"
			hold.custom_minimum_size = Vector2(26, 26)
			hold.focus_mode = Control.FOCUS_NONE
			hold.toggled.connect(func(on: bool) -> void:
				hold.text = "*" if on else " "
				if on:
					single[t] = true
				else:
					single.erase(t))
			Kit.slider(_page, s[0], s[2], s[3], s[4], cfg.get(t), func(v: float) -> void: lab.adjust(t, v, s[6]), hold)
	Kit.say(_page, "The small box in front of a slider locks that one trait.")


func add_locks(to: Node) -> void:
	var f := Kit.flow(to)
	for p: String in PARTS:
		Kit.check(f, p, parts.has(p), func(on: bool) -> void:
			if on:
				parts[p] = true
			else:
				parts.erase(p))


func _options(text: String, names: Array, now: int, act: Callable) -> void:
	var row := HBoxContainer.new()
	var l := Kit.label(text, 13)
	l.custom_minimum_size.x = 158
	row.add_child(l)
	var b := OptionButton.new()
	for n: String in names:
		b.add_item(n)
	b.select(now)
	b.focus_mode = Control.FOCUS_NONE
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.item_selected.connect(act)
	row.add_child(b)
	_page.add_child(row)


# --- Mutate ----------------------------------------------------------------------------------------

func _mutate() -> void:
	var o := lab.specimen
	var plan: int = o.express().plan
	var top := Kit.flow(_page)
	for n: int in [1, 3, 6]:
		Kit.button(top, "%d at random" % n, func() -> void: lab.mutate_freely(n, locks()))
	Kit.button(top, "Step back", lab.go_back).disabled = lab.past.is_empty()
	Kit.button(top, "Let it practise", lab.practise, "It tries small changes to how it walks and keeps what works")
	if not o.history.is_empty():
		Kit.heading(_page, "What happened to %s" % o.name)
		_story(o)
	for g: String in Mutation.GROUPS:
		Kit.heading(_page, g)
		var f := Kit.flow(_page)
		for m in Mutation.possible(plan, g):
			Kit.button(f, m, func() -> void:
				if not lab.mutate(m):
					tell("There is nothing left to change that way"))
	var up := o
	var steps := 0
	while not up.parents.is_empty() and steps < 12:
		up = lab.look_up(up.parents[0])
		if up == null:
			break
		if steps == 0:
			Kit.heading(_page, "Before that")
		steps += 1
		var who := up
		var b := Kit.button(_page, "%s, generation %d" % [up.name, up.generation], func() -> void: lab.examine(who), "Put this ancestor on the table")
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		_story(up)


func _story(o: Organism) -> void:
	for h: Dictionary in o.history:
		Kit.say(_page, h.what, Kit.INK)
		var lines := PackedStringArray()
		for c: Dictionary in h.changes.slice(0, 9):
			lines.append("   " + Organism.say_change(c))
		if h.changes.size() > 9:
			lines.append("   and %d more" % (h.changes.size() - 9))
		if not lines.is_empty():
			Kit.say(_page, "\n".join(lines))


# --- Compare ---------------------------------------------------------------------------------------

func _compare() -> void:
	var a := lab.specimen
	if lab.rival == null:
		Kit.say(_page, "Put a second one beside %s. Both are asked to do the same thing at the same moment." % a.name, Kit.INK)
	var f := Kit.flow(_page)
	var parent: Organism = lab.look_up(a.parents[0]) if not a.parents.is_empty() else null
	if parent:
		Kit.button(f, "Its parent", func() -> void: lab.set_rival(parent))
	Kit.button(f, "A new variation", func() -> void: lab.set_rival(Mutation.wander(a, Laboratory._dice(), 2, locks())))
	Kit.button(f, "From the catalogue", func() -> void:
		show_page(registry)
		registry.choose(func(o: Organism) -> void: lab.set_rival(o)))
	if lab.rival == null:
		return
	Kit.button(f, "Swap", lab.swap)
	Kit.button(f, "Just one", func() -> void: lab.set_rival(null))
	var b := lab.rival
	Kit.heading(_page, "Side by side")
	var g := _table(["", a.name, b.name])
	var left := _vitals(0)
	var right := _vitals(1)
	for i in left.size():
		g.add_child(Kit.label(left[i][0], 13, Kit.FAINT))
		for v: Callable in [left[i][1], right[i][1]]:
			var l := Kit.label(v.call(), 13)
			g.add_child(l)
			_live.append([l, v])
	Kit.heading(_page, "Trials")
	var t := Kit.flow(_page)
	for k: String in Trials.LIST:
		Kit.button(t, Trials.LIST[k][0], func() -> void: _start_trial(a, k)).disabled = _trial != null
	if not _pair.is_empty():
		var r := _table(["", a.name, b.name])
		for m: String in Trials.MEASURES:
			var x: Variant = _pair.get(a.id, {}).get(m)
			var y: Variant = _pair.get(b.id, {}).get(m)
			if x == null and y == null:
				continue
			r.add_child(Kit.label(Trials.MEASURES[m][0], 13, Kit.FAINT))
			r.add_child(Kit.label(Trials.say(m, x), 13))
			r.add_child(Kit.label(Trials.say(m, y), 13))
	Kit.heading(_page, "Where they differ")
	var plans := [a.express().plan, b.express().plan]
	var d := Organism.compare(a.genes, b.genes).filter(func(c: Dictionary) -> bool:
		var s: Variant = CreatureConfig.SPECS.get(c.trait)
		return s == null or plans.any(func(p: int) -> bool: return p in s[5]))
	if d.is_empty():
		Kit.say(_page, "Nowhere. The same body twice.")
	else:
		Kit.say(_page, "\n".join(PackedStringArray(d.slice(0, 40).map(func(c: Dictionary) -> String: return Organism.say_change(c)))))


func _table(heads: Array) -> GridContainer:
	var g := GridContainer.new()
	g.columns = heads.size()
	g.add_theme_constant_override("h_separation", 16)
	g.add_theme_constant_override("v_separation", 3)
	for h: String in heads:
		var l := Kit.label(h, 13, Kit.RUST)
		l.clip_text = true
		l.custom_minimum_size.x = 92
		g.add_child(l)
	_page.add_child(g)
	return g


func _start_trial(o: Organism, kind: String) -> void:
	tell("%s: %s" % [Trials.LIST[kind][0], o.name], 20.0)
	_trial = Trials.new(o.express(), kind)
	_trial.set_meta("who", o.id)


# --- Cost ------------------------------------------------------------------------------------------

func _cost() -> void:
	var c := Laboratory.cost(lab.bodies[0])
	var m := func() -> Laboratory.Meter: return lab.meters[0]
	Kit.heading(_page, "This specimen")
	Kit.rows(_page, [["Triangles", _count(c.triangles)], ["Draw calls", c.calls], ["Bones", c.bones], ["Joints", c.joints], ["Limbs with full IK", c.ik], ["Limbs with one joint", c.cheap],
		["Memory for shapes", "%.1f MB" % (c.bytes / 1048576.0)]])
	_now([
		["IK solving now", func() -> String: return str(Laboratory.cost(lab.bodies[0]).working)],
		["Movement", func() -> String: return "%.2f ms a step" % (m.call().step_usec / 1000.0)],
		["Animation", func() -> String: return "%.2f ms a frame" % (m.call().show_usec / 1000.0)],
	])
	Kit.heading(_page, "Everything on screen")
	_now([
		["Frame rate", func() -> String: return "%d" % Engine.get_frames_per_second()],
		["Triangles", func() -> String: return _count(int(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME)))],
		["Draw calls", func() -> String: return str(int(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)))],
		["Video memory", func() -> String: return "%d MB" % (Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED) / 1048576.0)],
	])
	Kit.heading(_page, "Levels of detail")
	Kit.say(_page, "Draws this specimen at each quality setting for a moment and times it on this machine.")
	Kit.button(Kit.flow(_page), "Measure", lab.measure_detail)
	if not _rows.is_empty():
		var g := _table(["", "Frames/s", "Triangles"])
		for r: Array in _rows:
			g.add_child(Kit.label(r[0], 13, Kit.FAINT))
			g.add_child(Kit.label("%d" % roundi(r[1]), 13))
			g.add_child(Kit.label(_count(r[2]), 13))


static func _count(n: int) -> String:
	return "%.2f million" % (n / 1e6) if n >= 1000000 else ("%d,%03d" % [n / 1000, n % 1000] if n >= 1000 else str(n))
