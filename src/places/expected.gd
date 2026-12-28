class_name Expected
extends Node3D
## It has been expecting you. There is a number for you and it is already in the
## day's total. Nobody will ever mention this. It is only that wherever something
## of yours would be, it is.
##
## The first time round nearly all of it could be a mistake. After that it is a
## little more so every time you come back to the office.

const NUMBER := 214                              ## everybody's, today. You are the last of them
const CLOTH := Color(0.30, 0.17, 0.06)           ## what you have on
const LONG := 9.0                                ## seconds they stop for
const SETTLE := 5.0                              ## seconds you have been among them first
const APART := 3                                 ## times round before they do it again

var stage: Descent
var further: Further
var silent := -1.0            ## seconds since they all stopped
var always := false           ## for whoever is testing it
var last_place := ""
var _among := 0.0
var _due := 0                 ## the time round when it may happen next
var _where := ""
var _bell_in := 55.0
var _pause := -1.0
var _folded: Node3D
var _notice: Works
var _crew: Array[MeshInstance3D] = []
var _boots: ShaderMaterial
var _works := -1.0            ## seconds since you came upon them at the heart
# What has been noted about you, this time and the time before.
var _now := {}
var _before := {}
var _still := 0.0
var _turned := false
var _heading := 0.0
var _feet := Vector3.ZERO


func setup(p_stage: Descent, p_further: Further) -> void:
	stage = p_stage
	further = p_further
	_begin()
	_pen()
	_heart()


## 0: the first time anybody has been. 3: it has stopped pretending.
func depth() -> int:
	if stage == null or stage.hollow == null:
		return 0
	return clampi(stage.hollow.round_number + int(not Endings.found().is_empty()), 0, 3)


# --- The form --------------------------------------------------------------------------------

## How many of the questions somebody has already seen to.
func answered() -> int:
	return [0, 2, 4, 4][depth()]


## There is enough on you by now that you need not be asked.
func known() -> bool:
	return depth() >= 2 and _before.has("door")


## All of it is true.
func form() -> String:
	var b := _before
	var t := ""
	var line := func(k: int, ask: String, yes: String, no: String, which: int) -> String:
		var box := func(on: bool) -> String: return "[x]" if on else "[  ]"
		return "%d.  %s\n      %s  %s\n%s\n" % [k, ask, box.call(which == 0), yes, "      %s  %s\n" % [box.call(which == 1), no] if no != "" else ""]
	t += line.call(1, "Which door did you take?", "left", "right", b.door)
	t += line.call(2, "Did you look behind you?", "yes, %s" % _times(b.behind), "no", 0 if b.behind > 0 else 1)
	t += line.call(3, "How long did you stand still?", "%d seconds" % int(b.stood), "", 0)
	if depth() >= 3:
		t += line.call(4, "Will you read this to the end?", "yes", "", 0)
	else:
		t += line.call(4, "Did you do as we suggested?", "yes", "no", 0 if b.minded > 0 else 1)
	return t + "5.  Which door would you like?\n      [x]  this has been answered"


static func _times(n: int) -> String:
	return ["", "once", "twice"][n] if n < 3 else "%d times" % n


func _begin() -> void:
	_now = {behind = 0, stood = 0.0, minded = 0}
	_still = 0.0
	_turned = false


## Whatever you do, somebody makes a note of it.
func _note(dt: float) -> void:
	var o := stage.observer
	var office := stage.camp as FirstRoom
	if office and office.minded != 0 and not _now.has("door"):
		_now.door = int(o.camera.global_position.x > office.centre.x)
		_now.minded = office.minded
	if not _now.has("door") or o.held:
		return
	var feet := o.feet()
	var pace := (feet - _feet) * Vector3(1, 0, 1) / maxf(dt, 0.001)
	_feet = feet
	if pace.length() > 0.5:
		_still = 0.0
		_heading = lerp_angle(_heading, atan2(-pace.x, -pace.z), minf(dt * 2.0, 1.0))
	else:
		_still += dt
		_now.stood = maxf(_now.stood, _still)
	var off := absf(angle_difference(o.yaw, _heading))
	if off > 2.3 and not _turned:
		_turned = true
		_now.behind += 1
	elif off < 1.0:
		_turned = false


# --- Every time round --------------------------------------------------------------------------

func forget() -> void:
	if _now.has("door"):
		_before = _now
	_begin()
	_quiet(0.0)
	silent = -1.0
	_among = 0.0
	_where = ""
	_works = -1.0
	stage.hollow.heart.rest = false
	_lay_out.call_deferred()


## Once it is known how many times this makes.
func _lay_out() -> void:
	var d := depth()
	_folded.visible = d >= 1
	further.freight.expect(d)
	further.ossuary.kept(d >= 2)
	further.bleeding.mistake(d >= 1)


func tick(dt: float) -> void:
	if not stage.playing:
		return
	_note(dt)
	_stop_work(dt)
	_ring(dt)
	_maintain(dt)


# --- The silent shift ---------------------------------------------------------------------------

## Who works here, and what they are made of: [flocks, cloths, how hard at it, a
## line, what it is called in the cloth, and anybody who is on their own].
func _shift(place: String) -> Array:
	match place:
		"bleeding": return [further.bleeding.staff, [further.bleeding._staff], 1.0, null, "toils", further.bleeding.hands]
		"assembly": return [further.rites.staff, further.rites._robes, 1.3, null, "fervour", []]
		"hopper": return [[], [], 0.0, stage.hollow.lines[0], "", []]
	return [[], [further.sorters.skin], 0.8, further.heap.line, "toils", further.sorters.staff]


func _among_whom(feet: Vector3) -> String:
	if further.bleeding.here(feet):
		return "bleeding"
	if further.rites.here(feet):
		return "assembly"
	for q: Array in [["hopper", stage.hollow.lines[0], "vigil"], ["sorting", further.heap.line, "heap"]]:
		var p: Procession = q[1]
		if feet.distance_to(stage.cave.layout.at(q[2])) < 9.0 and p.away(feet) < 7.0:
			return q[0]
	return ""


## They stop, and they look. The machines do not stop. Then it is over, and
## nobody has come any nearer.
func _stop_work(dt: float) -> void:
	var feet := stage.observer.feet()
	if silent >= 0.0:
		silent += dt
		_quiet(smoothstep(0.0, 0.5, silent) * smoothstep(LONG, LONG - 2.2, silent))
		if silent > LONG:
			_quiet(0.0)
			silent = -1.0
		return
	if stage.hollow.busy() or stage.finale or depth() < 1 and not always:
		_among = 0.0
		return
	var place := _among_whom(feet)
	_among = _among + dt if place != "" and place == _where else 0.0
	_where = place
	if _among < SETTLE or not always and (stage.hollow.round_number < _due or place == last_place) or not _in_sight(place):
		return
	silent = 0.0
	last_place = place
	_due = stage.hollow.round_number + APART
	stage.acoustics.play("switch", stage.observer.feet() + Vector3(0, 3, 0), -16.0, 0.6)


## It is no use if you have your back to them.
func _in_sight(place: String) -> bool:
	var eye := stage.observer.camera.global_position
	var at := eye
	match place:
		"bleeding": at = Vector3(Bleeding.ROW, eye.y, clampf(eye.z + signf(-stage.observer.camera.global_basis.z.z) * 4.0, 2.0, 21.0))
		"assembly": at = Rites.AT + Vector3.UP * 1.5
		_:
			var line: Procession = _shift(place)[3]
			at = line.at(line.nearest(eye)) + Vector3.UP * 1.5
	return (-stage.observer.camera.global_basis.z).dot((at - eye).normalized()) > 0.45


## much: 0 to 1, how entirely they have stopped.
func _quiet(much: float) -> void:
	if silent < 0.0 and much <= 0.0:
		return
	var who := _shift(last_place)
	var eye := stage.observer.camera.global_position
	stage.chant.hush = much
	stage.rite.quiet = much
	for f: Flock in who[0]:
		f.regard(eye, much)
	for m: ShaderMaterial in who[1]:
		m.set_shader_parameter(who[4], lerpf(who[2], 0.0, much))
	for mi: MeshInstance3D in who[5]:
		var home: float = mi.get_meta("turn")
		var to := eye - mi.global_position
		mi.rotation.y = home + angle_difference(home, atan2(to.x, to.z)) * smoothstep(0.0, 1.0, much)
	if last_place == "bleeding":
		further.bleeding.porter.quiet = much
	if who[3]:
		(who[3] as Procession).watching = much


# --- Small routines -----------------------------------------------------------------------------

## Every so often something is struck, once, and everybody waits for it to finish.
func _ring(dt: float) -> void:
	if silent >= 0.0 or further.busy():
		if _pause >= 0.0 and further.busy():
			_pause = -1.0
		return
	var place := _among_whom(stage.observer.feet())
	if _pause >= 0.0:
		_pause += dt
		var on := smoothstep(0.0, 0.6, _pause) * smoothstep(5.0, 4.0, _pause)
		for p: String in ["bleeding", "assembly", "sorting"]:
			var who := _shift(p)
			for m: ShaderMaterial in who[1]:
				m.set_shader_parameter(who[4], lerpf(who[2], 0.0, on))
		if _pause > 5.0:
			_pause = -1.0
		return
	_bell_in -= dt
	if _bell_in <= 0.0 and stage.hollow.wrong == 0:
		_bell_in = 97.0
		_pause = 0.0
		var eye := stage.observer.camera.global_position
		stage.acoustics.play("bell", eye + Vector3(sin(eye.x), 0.5, cos(eye.z)) * (6.0 if place != "" else 14.0), -14.0, 1.0)


# --- What is yours -------------------------------------------------------------------------------

## In the pen nobody is in: what you came in, folded, by somebody who folds a lot of them.
func _pen() -> void:
	_folded = Node3D.new()
	_folded.position = Vector3(Cells.MID - Cells.AISLE - 1.35, Cells.FLOOR, Cells.FIRST + Cells.OPEN * Cells.EACH - 0.35)
	further.cells.add_child(_folded)
	var cloth := Tissue.material("prop")
	cloth.set_shader_parameter("paint", CLOTH * 0.8)
	cloth.set_shader_parameter("decay", 0.15)
	var black := Tissue.material("prop")
	black.set_shader_parameter("paint", Color(0.030, 0.026, 0.024))
	black.set_shader_parameter("decay", 0.1)
	for q: Array in [[[[Vector3(0, 0.05, 0), Vector3(0.36, 0.09, 0.44)], [Vector3(0.01, 0.115, 0), Vector3(0.33, 0.05, 0.40)], [Vector3(0, 0.15, 0.02), Vector3(0.30, 0.03, 0.34)]], cloth],
			[[[Vector3(0.36, 0.035, -0.07), Vector3(0.27, 0.06, 0.085)], [Vector3(0.36, 0.035, 0.07), Vector3(0.27, 0.06, 0.085)], [Vector3(0.30, 0.085, -0.07), Vector3(0.13, 0.05, 0.08)], [Vector3(0.30, 0.085, 0.07), Vector3(0.13, 0.05, 0.08)]], black]]:
		var mi := MeshInstance3D.new()
		mi.mesh = Flock.boxes(q[0])
		mi.material_override = q[1]
		_folded.add_child(mi)


# --- Maintenance ----------------------------------------------------------------------------------

func _heart() -> void:
	var h := stage.hollow.heart
	_boots = Staff.dressed(Staff.FLUIDS)
	for k in 3:
		_crew.append(Staff.one(h, "carries", Vector3.ZERO, 0.0, _boots))
	var at := stage.cave.layout.at("heart") + Vector3(3.1, 0, 1.0)
	_notice = Works.open(stage, h)
	var down := _notice.floor_at(at)
	at.y = down
	for x: float in [-0.5, 0.5]:
		_notice.rod(_notice.bench, at + Vector3(x, 0, 0), at + Vector3(x, 1.5, 0), 0.02, _notice.steel)
	_notice.plate("STOPPED FOR\nMAINTENANCE\n3 IN    0 OUT", at + Vector3(0, 1.35, 0.03), 0.0, 0.13, Works.PLATE, Works.INK)
	_notice.close(AABB(at - Vector3.ONE * 2.0, Vector3.ONE * 5.0))
	_maintain(0.0)


## It has to be stopped for that. They go round behind, where it opens, one after
## another, and then it is started again.
func _maintain(dt: float) -> void:
	var h := stage.hollow.heart
	var on := h.awake and depth() >= 2
	_notice.visible = on
	if not on:
		_works = -1.0
		h.rest = false
		for mi in _crew:
			mi.visible = false
		return
	if _works < 0.0:
		_works = 0.0
		h.rest = h.along < 0.05
	_works += dt
	var mid := stage.cave.layout.at("heart") + Vector3(0, 0, -3.2)
	var way := [Vector3(-3.3, 0, 4.6), Vector3(-3.6, 0, 1.4), Vector3(-3.5, 0, -0.8), Vector3(-2.0, 0, -2.9), Vector3(0.2, 0, -1.6)]
	var gone := 0
	for k in _crew.size():
		var went := maxf(_works - 3.5 - k * 0.4, 0.0) * 0.62 - k * 1.05 + 2.1
		var p: Vector3 = way[0]
		var f := Vector3.FORWARD
		var left := maxf(went, 0.0)
		for i in way.size() - 1:
			var span: Vector3 = way[i + 1] - way[i]
			f = span.normalized()
			if left <= span.length() or i == way.size() - 2:
				p = way[i] + f * minf(left, span.length())
				break
			left -= span.length()
		var done := went > 9.6
		gone += int(done)
		_crew[k].visible = not done and h.rest
		p += mid
		p.y = stage.cave.layout.at("heart").y + 0.5
		p.y -= stage.cave.trace(p, Vector3.DOWN, 6.0)
		if k == 0:
			_boots.set_shader_parameter("walks", clampf(went * 2.0, 0.0, 1.0))
			_boots.set_shader_parameter("stride", went / 0.68 * PI)
		_crew[k].transform = Transform3D(Basis(Vector3.UP, lerp_angle(_crew[k].rotation.y, atan2(f.x, f.z), minf(dt * 2.5, 1.0))), p)
	if h.rest and gone == 3 and _works > 24.0:
		h.rest = false
