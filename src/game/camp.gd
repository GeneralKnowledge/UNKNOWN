class_name Camp
extends Node3D
## Where a survey slept, at the bottom of the long way.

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

var stage: Descent
var centre: Vector3
var lamp: Lamp
var sleeper := Vector3.INF    ## where you are already lying, if you are
var now := ""                 ## what is different
var rule: Array               ## the paper that says what to do: [position, text]
var other: Array
var _things := {}             ## name -> Props
var _extra: Array[Node] = []
var _robe: ShaderMaterial


func setup(p_stage: Descent) -> void:
	stage = p_stage
	centre = stage.cave.layout.at("camp")
	rule = [Vector3.ZERO, Descent.NOTES.camp2]
	other = [Vector3.ZERO, Descent.NOTES.camp]
	_robe = Tissue.material("robe")
	for q: Array in [["fervour", 0.0], ["dark", Color(0.09, 0.10, 0.10)], ["worn", Color(0.13, 0.14, 0.13)]]:
		_robe.set_shader_parameter(q[0], q[1])
	lamp = Lamp.make(Lamp.Kind.FAILING, Color(1.0, 0.78, 0.36), 3.2, 12.0)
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


func _lay_out() -> void:
	var at := func(x: float, z: float) -> Vector3: return centre + Vector3(x, 0, z)
	_put("tent", func(p: Props) -> void: p.tent(at.call(TENT.x, TENT.z), 0.5, 0.75))
	_put("bed", func(p: Props) -> void: p.bedroll(at.call(BED.x, BED.z), 1.2))
	_put("bed2", func(p: Props) -> void: p.bedroll(at.call(BED2.x, BED2.z), 1.5))
	_put("crate", func(p: Props) -> void: p.crate(at.call(CRATE.x, CRATE.z), 0.4))
	_put("crate2", func(p: Props) -> void: p.crate(at.call(CRATE2.x, CRATE2.z), 1.1, 0.45))
	_put("boots", func(p: Props) -> void: p.boots(at.call(BOOTS.x, BOOTS.z), 0.35))
	_put("lantern", func(p: Props) -> void: p.lantern(at.call(LANTERN.x, LANTERN.z), lamp))
	_put("tally", func(p: Props) -> void: p.tally(centre, Vector3(1, 0.05, -0.2).normalized(), 87))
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
## Nearest place to p that is not in one of its walls. A tent has none.
func fence(p: Vector3) -> Vector3:
	return p


func arrive() -> void:
	stage.observer.stand_at(centre + HERE, FACING)
	stage.observer.pitch = DOWNCAST


## This is it.
func right() -> void:
	pass


## This is not. how: 1 to 3.
func wrong(_how: int, _rng: RandomNumberGenerator, _which := "") -> void:
	pass


## Whether p is on the way out of it.
func leaving(_p: Vector3) -> bool:
	return false


## Whether the papers can be read.
func papers() -> bool:
	return true


## You, from behind, with the blanket up.
func _lie(p: Vector3, turn: float, up := 0.0) -> void:
	p += Vector3.DOWN * (stage.cave.trace(p, Vector3.DOWN, 4.0) - up)
	_stand(Transform3D(Basis(Vector3.UP, turn) * Basis(Vector3.BACK, PI / 2), p + Vector3(0.7, 0.16, -0.3)), MeshForge.pilgrim(true))


func _stand(at: Transform3D, mesh: Mesh) -> void:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = _robe
	mi.transform = at
	add_child(mi)
	_extra.append(mi)
