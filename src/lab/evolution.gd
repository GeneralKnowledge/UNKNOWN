class_name Evolution
extends Gallery
## A generation at a time: twenty variations of one body, seen together, put
## through whatever is interesting, and the next twenty from the chosen ones.
## There is no overall score. What matters is up to whoever is looking.

const LITTER := 20

var line: Array = []               ## generations: [{parents, brood}]
var at := -1                       ## which is on show
var chosen: Array[String] = []
var changes := 2                   ## mutations per child

var _queue: Array = []             ## [Organism, trial]
var _trial: Trials
var _sorted := ""                  ## the measure they are in order of
var _status: Label
var _buttons: HFlowContainer


func opened() -> void:
	if line.is_empty():
		breed([lab.specimen])
	else:
		_lay_out()


func breed(from: Array) -> void:
	_stop()
	var rng := Laboratory._dice()
	var brood: Array[Organism] = []
	var locked := desk.locks()
	for i in LITTER:
		var one: Organism = from[i % from.size()]
		if from.size() > 1 and i % 2 == 1:
			# Every other one has two parents.
			one = Organism.cross(one, from[(i / 2 + 1 + i) % from.size()] if from.size() > 2 else from[(i + 1) % from.size()], rng)
			brood.append(Mutation.vary(one, rng, maxi(changes - 1, 0), locked))
		else:
			brood.append(Mutation.wander(one, rng, changes, locked))
	for o in brood + from:
		lab.remember(o)
	line = line.slice(0, at + 1)
	line.append({"parents": from.duplicate(), "brood": brood})
	at = line.size() - 1
	chosen.clear()
	_sorted = ""
	_lay_out()


func _brood() -> Array:
	return line[at].brood


func _lay_out() -> void:
	clear()
	Kit.empty(_tools)
	var top := Kit.flow(_tools)
	Kit.button(top, "Back to the table", close)
	var from: Array = line[at].parents
	var who := ", ".join(PackedStringArray(from.map(func(o: Organism) -> String: return o.name)))
	var l := Kit.label("Round %d of %d, from %s" % [at + 1, line.size(), who], 17, Kit.RUST)
	l.custom_minimum_size.y = 38
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	top.add_child(l)
	if at > 0:
		Kit.button(top, "Earlier", func() -> void: _turn_to(at - 1))
	if at < line.size() - 1:
		Kit.button(top, "Later", func() -> void: _turn_to(at + 1))
	Kit.button(top, "Start again from %s" % lab.specimen.name, func() -> void:
		at = -1
		breed([lab.specimen]))
	var ask := Kit.flow(_tools, 4)
	for k: String in Trials.LIST:
		for m: String in Trials.LIST[k][1]:
			var b := Kit.button(ask, Trials.MEASURES[m][0], func() -> void: _challenge(k, m), Trials.MEASURES[m][3])
			b.toggle_mode = true
			b.set_pressed_no_signal(m == _sorted)
	_status = Kit.say(_tools, "Tap the ones you like. Or give them something to do, and see how each manages.")
	_buttons = Kit.flow(_tools)
	_scroll.scroll_vertical = 0
	var order := _brood().duplicate()
	if _sorted != "":
		order.sort_custom(func(a: Organism, b: Organism) -> bool: return _rank(a) > _rank(b))
	for o: Organism in order:
		var c := card(o, _line(o), func() -> void: _choose(o))
		mark(c.root, o.id in chosen)
		var f := Kit.flow(c.column, 4)
		Kit.button(f, "Look", func() -> void:
			lab.examine(o)
			close())
		Kit.button(f, "Keep", func() -> void:
			Catalogue.keep(o, lab.known)
			desk.tell("%s is in the catalogue" % o.name))
	_refresh_buttons()


func _turn_to(i: int) -> void:
	_stop()
	at = i
	chosen.clear()
	_sorted = ""
	_lay_out()


func _line(o: Organism) -> String:
	if _sorted != "":
		return "%s: %s" % [Trials.MEASURES[_sorted][0], Trials.say(_sorted, o.results.get(_sorted)) if o.results.has(_sorted) else "..."]
	var out := PackedStringArray()
	for h: Dictionary in o.history:
		if h.what != "Small differences":
			out.append(h.what)
	return ". ".join(out) if not out.is_empty() else "Small differences only"


## Higher first. The ones that have not been tried come last.
func _rank(o: Organism) -> float:
	if not o.results.has(_sorted):
		return -1e9
	return o.results[_sorted] * Trials.MEASURES[_sorted][2]


func _choose(o: Organism) -> void:
	if o.id in chosen:
		chosen.erase(o.id)
	else:
		chosen.append(o.id)
	mark(cards[o.id].root, o.id in chosen)
	_refresh_buttons()


func _refresh_buttons() -> void:
	Kit.empty(_buttons)
	var some := chosen.map(func(id: String) -> Organism: return lab.look_up(id))
	var b := Kit.button(_buttons, "Breed the next twenty" if some.is_empty() else "Breed the next twenty from %d" % some.size(), func() -> void: breed(some))
	b.disabled = some.is_empty()
	Kit.button(_buttons, "Compare these two", func() -> void:
		lab.rival = some[1]
		lab.remember(some[1])
		lab.examine(some[0])
		close()
		desk.go(4)).disabled = some.size() != 2
	Kit.button(_buttons, "Save the chosen", func() -> void:
		for o: Organism in some:
			Catalogue.keep(o, lab.known)
		desk.tell("%d saved" % some.size())).disabled = some.is_empty()
	var how := OptionButton.new()
	for t: String in ["Hardly any change", "One change each", "Two changes each", "Four changes each"]:
		how.add_item(t)
	var amounts := [0, 1, 2, 4]
	how.select(amounts.find(changes))
	how.focus_mode = Control.FOCUS_NONE
	how.custom_minimum_size.y = 38
	how.item_selected.connect(func(i: int) -> void: changes = amounts[i])
	_buttons.add_child(how)


# --- Trials ----------------------------------------------------------------------------------------

func _challenge(kind: String, measure: String) -> void:
	_stop()
	_sorted = measure
	for o: Organism in _brood():
		if not o.results.has(measure):
			_queue.append([o, kind])
	_lay_out()
	_report()


func _stop() -> void:
	_queue.clear()
	if _trial:
		_trial.cancel()
		_trial = null


func _report() -> void:
	var m: Array = Trials.MEASURES[_sorted]
	var left := _queue.size() + int(_trial != null)
	_status.text = m[3] + ("" if left == 0 else " %d still to go." % left)


func _process(_dt: float) -> void:
	if not visible or (_trial == null and _queue.is_empty()):
		return
	if _trial == null:
		var next: Array = _queue.pop_front()
		_trial = Trials.new(next[0].express(), next[1])
		_trial.set_meta("who", next[0])
		if cards.has(next[0].id):
			cards[next[0].id].line.text = "Trying..."
		return
	if not _trial.advance(12000):
		return
	var o: Organism = _trial.get_meta("who")
	o.results.merge(_trial.found, true)
	_trial = null
	if cards.has(o.id):
		cards[o.id].line.text = _line(o)
	_report()
	if _queue.is_empty():
		_lay_out()
		_report()
