class_name Tail
extends RefCounted
## A spine that went on past the pelvis. It hangs from the body, lies on what
## it touches and follows a moment late. Its weight counts.

const LINKS := 11

var p: PackedVector3Array = []
var length := 1.0
var radius := 0.08
var _v: PackedVector3Array = []
var _lift := 0.3              ## how far it is carried up
var _aside := 0.0
var _phase := 0.0
var _view: ChainRenderer


func grow(at: Transform3D, cfg: CreatureConfig, k: int, r: RandomNumberGenerator) -> void:
	length = cfg.tail_length * r.randf_range(0.85, 1.15)
	radius = clampf(cfg.limb_thickness * 1.05, 0.04, 0.2)
	_lift = r.randf_range(0.0, 0.5)
	_aside = (k - (cfg.tails - 1) * 0.5) * 0.45
	_phase = r.randf() * TAU
	for i in LINKS:
		p.append(at.origin + _rest(at, i))
		_v.append(Vector3.ZERO)


func _rest(at: Transform3D, i: int) -> Vector3:
	var t := float(i) / (LINKS - 1)
	var way := (-at.basis.z + at.basis.x * _aside + at.basis.y * (_lift - t * (0.6 + _lift))).normalized()
	return way * length * t


## Kilograms, more or less, on the scale the hub plan weighs bodies in.
func weight() -> float:
	return length * radius * radius * 22.0


func middle() -> Vector3:
	return p[LINKS / 2]


func tick(dt: float, at: Transform3D, cave: CaveField) -> void:
	var link := length / (LINKS - 1)
	var was := p.duplicate()
	p[0] = at.origin
	for i in range(1, LINKS):
		var t := float(i) / (LINKS - 1)
		# Held at the root, loose at the end.
		var home := at.origin + _rest(at, i) + at.basis.x * sin(Senses.now * 0.8 + _phase - t * 2.5) * 0.05 * t * length
		var a := (home - p[i]) * lerpf(60.0, 9.0, t) - _v[i] * lerpf(9.0, 3.0, t) + Vector3.DOWN * 2.5 * t
		p[i] += (_v[i] + a * dt) * dt
	for _k in 3:
		for i in range(1, LINKS):
			var d := p[i] - p[i - 1]
			# The further along, the more of the correction it takes.
			p[i] = p[i - 1] + d.normalized() * link
	for i in range(1, LINKS):
		var s := cave.probe(p[i])
		var r := girth(i) * 0.9
		if s.w < r:
			p[i] += Vector3(s.x, s.y, s.z) * (r - s.w)
	for i in LINKS:
		_v[i] = ((p[i] - was[i]) / dt).limit_length(12.0)


func girth(i: int) -> float:
	return radius * lerpf(1.0, 0.22, pow(float(i) / (LINKS - 1), 0.8))


func dress(to: Node3D, cfg: CreatureConfig) -> void:
	_view = ChainRenderer.new()
	_view.setup(1, LINKS, LINKS * 6, 12, cfg.rng_seed, true)
	_view.style("corner", 0.5)
	_view.style("ribs", 0.12)
	to.add_child(_view)


func draw() -> void:
	if _view == null:
		return
	var box := AABB(p[0], Vector3.ZERO)
	for i in LINKS:
		var along := p[maxi(i - 1, 0)].direction_to(p[mini(i + 1, LINKS - 1)])
		var up := (Vector3.UP - along * along.y)
		_view.set_trunk_joint(i, p[i], girth(i), up.normalized() if up.length_squared() > 0.01 else Vector3.RIGHT)
		box = box.expand(p[i])
	_view.upload(box.grow(0.3))
