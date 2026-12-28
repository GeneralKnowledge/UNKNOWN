class_name Camp
extends Node3D
## The place it starts, and all the ways it can fail to be that place.
##
## There is not much here and it is always laid out the same, so that anybody
## who has seen it twice knows it. Then one thing is different. Walk on from a
## camp that is not yours and you come round to another that is less so. The way
## out of it is the hole with the rope.

## Where you stand whenever you come to it, and how you face. Always the same, or
## nobody could say what has changed.
const HERE := Vector3(0.7, 0, 4.0)
const FACING := 0.0
const DOWNCAST := -0.3
## Where things belong, across and along.
const TENT := Vector3(-2.5, 0, -0.3)
const BED := Vector3(-1.0, 0, 1.7)
const BED2 := Vector3(0.55, 0, 2.0)
const CRATE := Vector3(2.9, 0, 0.7)
const CRATE2 := Vector3(3.3, 0, -0.3)
const BOOTS := Vector3(-0.9, 0, 0.3)
const LANTERN := Vector3(0.7, 0, 0.3)
const HOLE := Vector3(2.7, 0, -1.7)       ## from the middle of the room
const RULE := "If this is our camp, walk on.\n\nIf anything is different it is not our camp. Do not walk on.\n\nGo down the rope."
## By how much: hardly, plainly, altogether.
const ODD := [
	["third bed", "one bed", "tally short", "tally across", "tent turned", "boots turned", "lantern moved", "lantern green", "crate up", "rule turned", "other hand", "no boots"],
	["every boot", "three tents", "come back", "somebody ahead", "tally all round", "both beds"],
	["overhead", "sitting with it", "nothing", "stay in bed"],
]

var stage: Descent
var centre: Vector3
var lamp: Lamp
var sleeper := Vector3.INF    ## where you are already lying, if you are
var now := ""                 ## what is different
var rule: Array               ## the paper that says what to do: [position, text]
var other: Array
var _things := {}             ## name -> Props
var _extra: Array[Node] = []
var _seen := {}
var _robe: ShaderMaterial
var _lamp_is: Color


func setup(p_stage: Descent) -> void:
	stage = p_stage
	centre = stage.cave.layout.at("camp")
	rule = [Vector3.ZERO, RULE]
	other = [Vector3.ZERO, Descent.NOTES.camp]
	_robe = Tissue.material("robe")
	for q: Array in [["fervour", 0.0], ["dark", Color(0.09, 0.10, 0.10)], ["worn", Color(0.13, 0.14, 0.13)]]:
		_robe.set_shader_parameter(q[0], q[1])
	lamp = Lamp.make(Lamp.Kind.FAILING, Color(1.0, 0.78, 0.36), 3.2, 12.0)
	_lamp_is = lamp.light_color
	_lay_out()


## One thing, in a place of its own, so that it can be missed.
func _put(what: String, how: Callable) -> Props:
	var p := Props.new()
	add_child(p)
	p.setup(stage.cave, stage.acoustics)
	how.call(p)
	p.combine()
	if what != "":
		_things[what] = p
	else:
		_extra.append(p)
	return p


## hand: 1, or -1 for the same camp seen in a mirror.
func _lay_out(hand := 1.0) -> void:
	if lamp.get_parent():
		lamp.get_parent().remove_child(lamp)
	for t: Props in _things.values():
		t.queue_free()
	_things.clear()
	var at := func(x: float, z: float) -> Vector3: return centre + Vector3(x * hand, 0, z)
	_put("tent", func(p: Props) -> void: p.tent(at.call(TENT.x, TENT.z), 0.5 * hand, 0.75))
	_put("bed", func(p: Props) -> void: p.bedroll(at.call(BED.x, BED.z), 1.2 * hand))
	_put("bed2", func(p: Props) -> void: p.bedroll(at.call(BED2.x, BED2.z), 1.5 * hand))
	_put("crate", func(p: Props) -> void: p.crate(at.call(CRATE.x, CRATE.z), 0.4 * hand))
	_put("crate2", func(p: Props) -> void: p.crate(at.call(CRATE2.x, CRATE2.z), 1.1 * hand, 0.45))
	_put("boots", func(p: Props) -> void: p.boots(at.call(BOOTS.x, BOOTS.z), 0.35 * hand))
	_put("lantern", func(p: Props) -> void: p.lantern(at.call(LANTERN.x, LANTERN.z), lamp))
	_put("tally", func(p: Props) -> void: p.tally(centre, Vector3(hand, 0.05, -0.2).normalized(), 87))
	_put("papers", func(p: Props) -> void:
		rule[0] = p.paper(at.call(0.2, -0.9), 0.4)
		other[0] = p.paper(at.call(1.7, 1.2), 2.0))
	_put("rope", _hang_rope)


## Three poles over a hole, and a line from the top of them that goes down it.
func _hang_rope(p: Props) -> void:
	var q := hole()
	var n := Node3D.new()
	p.add_child(n)
	var lip := q + Vector3.DOWN * (1.0 + stage.cave.trace(q + Vector3(0, -1.0, 1.7), Vector3.DOWN, 3.0))
	var wood := p.paint(Color(0.34, 0.27, 0.15), 0.0, 0.5)
	var top := lip + Vector3.UP * 2.05
	for k in 3:
		var a := TAU * k / 3.0 + 0.5
		var foot := q + Vector3(cos(a), 0, sin(a)) * 1.55
		foot += Vector3.DOWN * minf(stage.cave.trace(foot, Vector3.DOWN, 4.0), 2.6)
		p.rod(n, foot + Vector3.DOWN * 0.1, top + (top - foot).normalized() * 0.25, 0.035, wood)
	var line := p.paint(Color(0.62, 0.56, 0.40), 0.0, 0.2)
	p.rod(n, top, lip + Vector3.DOWN * 6.0, 0.016, line)
	for k in 4:
		p.rod(n, top + Vector3(-0.05, -0.02 * k, -0.05), top + Vector3(0.05, 0.02 - 0.02 * k, 0.05), 0.016, line)


## Where the rope hangs.
func hole() -> Vector3:
	return centre + HOLE


## Puts you in it.
func arrive() -> void:
	stage.observer.stand_at(centre + HERE, FACING)
	stage.observer.pitch = DOWNCAST


## This is the camp.
func right() -> void:
	_strip()
	now = ""


func _strip() -> void:
	if now in ["other hand", "lantern moved", "overhead"]:
		_lay_out()
	for n in _extra:
		n.queue_free()
	_extra.clear()
	for p: Props in _things.values():
		p.visible = true
	lamp.light_color = _lamp_is
	lamp.power = 1.0
	rule[1] = RULE
	sleeper = Vector3.INF


## This is not. how: 1 to 3. What was wrong the last time is not what is wrong now.
func wrong(how: int, rng: RandomNumberGenerator, which := "") -> void:
	_strip()
	var ways: Array = ODD[how - 1].filter(func(w: String) -> bool: return not _seen.has(w))
	if ways.is_empty():
		for w: String in ODD[how - 1]:
			_seen.erase(w)
		ways = ODD[how - 1]
	now = which if which != "" else str(ways[rng.randi() % ways.size()])
	_seen[now] = true
	match now:
		"third bed": _put("", func(p: Props) -> void: p.bedroll(centre + Vector3(2.0, 0, 2.2), 1.5))
		"one bed": _things.bed2.visible = false
		"no boots": _things.boots.visible = false
		"tally short":
			_things.tally.visible = false
			_put("", func(p: Props) -> void: p.tally(centre, Vector3(1, 0.05, -0.2).normalized(), 43))
		"tally across":
			_things.tally.visible = false
			_put("", func(p: Props) -> void: p.tally(centre, Vector3(-1, 0.05, -0.2).normalized(), 87))
		"tent turned":
			_things.tent.visible = false
			_put("", func(p: Props) -> void: p.tent(centre + TENT, 0.5 + PI, 0.75))
		"boots turned":
			_things.boots.visible = false
			_put("", func(p: Props) -> void: p.boots(centre + BOOTS, 0.35 + PI))
		"lantern moved":
			lamp.get_parent().remove_child(lamp)
			_things.lantern.visible = false
			_put("", func(p: Props) -> void: p.lantern(centre + Vector3(-1.4, 0, -1.3), lamp))
		"lantern green": lamp.light_color = Color(0.55, 0.95, 0.62)
		"crate up":
			_things.crate2.visible = false
			_put("", func(p: Props) -> void:
				p.crate(centre + CRATE, 0.9, 0.45)
				(p.get_child(0) as Node3D).position.y += 0.50)
		"rule turned": rule[1] = "If this is our camp, go down the rope.\n\nIf anything is different it is not our camp.\n\nWalk on."
		"other hand": _lay_out(-1.0)
		"every boot":
			_things.boots.visible = false
			_put("", func(p: Props) -> void:
				for i in 11:
					var a := TAU * i / 11.0
					p.boots(centre + LANTERN + Vector3(cos(a) * 1.7, 0, sin(a) * 1.7), PI / 2 - a))
		"three tents": _put("", func(p: Props) -> void:
			p.tent(centre + Vector3(-3.0, 0, -1.2), 0.5, 0.35)
			p.tent(centre + Vector3(3.0, 0, 2.4), 0.2, 0.1))
		"come back": _put("", func(p: Props) -> void: p.writing(centre, Vector3(-0.2, 0.1, 1).normalized(), "WE HAVE ALL\nCOME BACK", 0.24))
		"somebody ahead":
			# In the way on, with their back to you.
			var q := centre.lerp(stage.cave.layout.at("kink"), 0.33) + Vector3(0.8, 0, 0)
			_stand(Transform3D(Basis(Vector3.UP, PI), q + Vector3.DOWN * stage.cave.trace(q, Vector3.DOWN, 4.0)), MeshForge.pilgrim(true))
		"tally all round":
			for k in 7:
				_put("", func(p: Props) -> void: p.tally(centre, Vector3(1, 0.05, -0.2).rotated(Vector3.UP, TAU * (k + 1) / 8.0).normalized(), 87))
		"both beds": _lie(centre + BED2, 1.5)
		"overhead":
			# Everything where it was, only not on the floor.
			_things.tally.visible = false
			for what: String in _things:
				for n: Node3D in _things[what].get_children() if not what in ["tally", "rope"] else []:
					var from := n.position + Vector3.UP * 1.2
					n.transform = Transform3D(Basis(Vector3.BACK, PI) * n.basis, from + Vector3.UP * (stage.cave.trace(from, Vector3.UP, 12.0) + 0.05))
		"sitting with it":
			for i in 10:
				var a := TAU * i / 10.0 + 0.3
				var p := centre + LANTERN + Vector3(cos(a) * 1.9, 0, sin(a) * 1.9)
				_stand(Transform3D(Basis(Vector3.UP, PI / 2 - a + PI), p + Vector3.DOWN * stage.cave.trace(p, Vector3.DOWN, 4.0)), MeshForge.pilgrim(false))
		"nothing":
			for k: String in ["tent", "bed2", "crate", "crate2", "boots", "tally", "papers"]:
				_things[k].visible = false
		"stay in bed":
			lamp.light_color = Color(1.0, 0.16, 0.08)
			_put("", func(p: Props) -> void: p.writing(centre, Vector3(0.1, 0.1, 1).normalized(), "STAY IN BED", 0.42, Color(0.5, 0.08, 0.05)))
	if how >= 2 and now != "overhead":
		sleeper = centre + BED
		_lie(sleeper, 1.2)


## Whether the papers can be read.
func papers() -> bool:
	return now != "nothing" and now != "overhead"


## You, from behind, with the blanket up.
func _lie(p: Vector3, turn: float) -> void:
	p += Vector3.DOWN * stage.cave.trace(p, Vector3.DOWN, 4.0)
	_stand(Transform3D(Basis(Vector3.UP, turn) * Basis(Vector3.BACK, PI / 2), p + Vector3(0.7, 0.16, -0.3)), MeshForge.pilgrim(true))


func _stand(at: Transform3D, mesh: Mesh) -> void:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = _robe
	mi.transform = at
	add_child(mi)
	_extra.append(mi)
