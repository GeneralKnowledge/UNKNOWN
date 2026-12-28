class_name Serpent
extends Node3D
## Something has always lived in the river. It goes down one side of it and
## comes back up the other, and that is all it does.
##
## Every part of it passes through the same water the head did, so the way it
## swims is a track laid along the channel and the body is only drawn along it.
## If you stand in the water it lifts its head as it goes by, to see.

const FROM := -64.0           ## z at each end of its round
const TO := -99.0
const APART := 1.35           ## from the middle of the channel to where it swims

var stage: Stage
var forge: BeastForge
var head := Vector3.ZERO
var regard := 0.0             ## how much it is looking at you, 0..1
var _s := 0.0                 ## metres round the track, of the head
var _pace := 1.3
var _long := PackedFloat32Array()     ## of each joint, how far behind the head it is
var _at := PackedVector3Array()
var _view := MeshInstance3D.new()
var _skin: ShaderMaterial
var _pose := PackedVector4Array()
var _undo: Array[Transform3D] = []
var _look := Vector2.ZERO
var _gape := 0.0
var _wave_in := 0.0
var _breath_in := 6.0


func setup(p_stage: Stage, seed_value: int) -> void:
	stage = p_stage
	add_child(_view)
	_view.top_level = true
	change(seed_value)


## Another one. It is never quite the same animal.
func change(seed_value: int) -> void:
	BeastForge.heft = 0.92
	forge = BeastForge.of(seed_value, BeastForge.Kind.SERPENT)
	BeastForge.heft = 1.0
	var g := forge.genes
	_skin = Tissue.material("hide")
	for q: Array in [["dark", g.dark], ["pale", g.pale.lerp(Color(0.45, 0.16, 0.13), 0.35)], ["horn", g.horn], ["gleam", Color(1.0, 0.55, 0.30)], ["scales", g.scale], ["plates", g.plates], ["bands", g.bands], ["wet", 1.0], ["gore", 0.45]]:
		_skin.set_shader_parameter(q[0], q[1])
	_view.mesh = forge.mesh
	_view.material_override = _skin
	_undo.clear()
	for r in forge.rest:
		_undo.append(r.affine_inverse())
	_pose.resize(BeastForge.MOST * 3)
	var n := forge.trunk.size()
	_long.resize(n)
	_at.resize(n)
	_long[n - 1] = 0.0
	for k in range(n - 2, -1, -1):
		_long[k] = _long[k + 1] + forge.trunk[k].distance_to(forge.trunk[k + 1])
	_s = randf() * _round()


func length() -> float:
	return _long[0]


static func _round() -> float:
	return 2.0 * (FROM - TO) + TAU * APART


## The place s metres round, before it has done anything of its own.
static func track(s: float) -> Vector3:
	var straight := FROM - TO
	var bend := PI * APART
	s = fposmod(s, _round())
	var x := -APART
	var z := FROM - s
	if s > straight:
		var a := (s - straight) / APART
		x = -APART * cos(minf(a, PI))
		z = TO - APART * sin(minf(a, PI))
		if s > straight + bend:
			x = APART
			z = TO + (s - straight - bend)
			if s > straight * 2.0 + bend:
				a = (s - straight * 2.0 - bend) / APART
				x = APART * cos(a)
				z = FROM + APART * sin(a)
	return River.middle(z) + Vector3(x, 0, 0)


## Where it is when it is that far round: weaving, and in and out of the surface.
func _lies(s: float) -> Vector3:
	var p := track(s)
	var on := (track(s + 0.3) - p).normalized()
	var weave := sin(s * 0.95) * 0.42 + sin(s * 0.37) * 0.25
	var rise := sin(s * 0.62 + 0.8 * sin(s * 0.13)) * 0.36 - 0.12
	return p + on.cross(Vector3.UP) * weave + Vector3.UP * rise


func tick(dt: float) -> void:
	var o := stage.observer
	var eye := o.camera.global_position
	visible = head.distance_to(eye) < 45.0 or head == Vector3.ZERO or _at[0].distance_to(eye) < 45.0
	_view.visible = visible
	var near := clampf(inverse_lerp(9.0, 4.0, head.distance_to(eye)), 0.0, 1.0)
	regard = move_toward(regard, near, dt * 0.35)
	_pace = lerpf(1.45, 0.42, regard)
	_s = fposmod(_s + _pace * dt, _round())
	if not visible:
		head = _lies(_s)
		_at[0] = _lies(_s - _long[0])
		return
	var n := _at.size()
	for k in n:
		var p := _lies(_s - _long[k])
		# The neck comes up out of it.
		var up := clampf(1.0 - _long[k] / 2.4, 0.0, 1.0)
		p.y = lerpf(p.y, River.LEVEL + 0.18 + 0.95 * regard * up, maxf(up * up * 0.8, regard * smoothstep(0.0, 1.0, up)))
		_at[k] = p
	head = _at[n - 1]
	_wave_in -= dt
	if _wave_in <= 0.0:
		_wave_in = 0.34
		stage.air.ripple(head * Vector3(1, 0, 1) + Vector3.UP * River.LEVEL, 0.35)
		var back := _at[randi() % n]
		if back.y > River.LEVEL - 0.25:
			stage.air.ripple(back, 0.25)
	_breath_in -= dt
	if _breath_in <= 0.0 and head.distance_to(eye) < 26.0:
		_breath_in = randf_range(5.0, 11.0)
		stage.acoustics.play("exhale", head, -8.0, 0.42)
		stage.acoustics.play("splash", head, -17.0, 0.5)
	_draw(dt, eye)


func _draw(dt: float, eye: Vector3) -> void:
	var n := _at.size()
	for b in n - 1:
		_set_bone(b, BeastForge.frame(_at[b], _at[b + 1], Vector3.UP))
	var on := (_at[n - 1] - _at[n - 2]).normalized()
	var yaw := atan2(-on.x, -on.z)
	var to := (eye - Vector3(0, 0.2, 0) - head).rotated(Vector3.UP, -yaw)
	var want := Vector2(clampf(atan2(-to.x, -to.z), -1.5, 1.5), clampf(atan2(to.y, Vector2(to.x, to.z).length()), -0.6, 0.6)) * smoothstep(0.1, 0.8, regard)
	_look = _look.lerp(want, 1.0 - exp(-1.3 * dt))
	_gape = lerpf(_gape, 0.06 + 0.22 * regard * (0.5 + 0.5 * sin(Senses.now * 0.7)), minf(dt * 2.0, 1.0))
	var turn := Basis(Vector3.UP, yaw + _look.x) * Basis(Vector3.RIGHT, _look.y)
	var skull := BeastForge.frame(head, head + turn * Vector3.FORWARD, turn * Vector3.UP)
	_set_bone(forge.head, skull)
	var hinge := forge.rest[forge.head].affine_inverse() * forge.rest[forge.jaw]
	_set_bone(forge.jaw, skull * Transform3D(Basis(Vector3.RIGHT, -_gape * 0.85), Vector3.ZERO) * hinge)
	_skin.set_shader_parameter("bones", _pose)
	var box := AABB(head, Vector3.ZERO)
	for p in _at:
		box = box.expand(p)
	_view.custom_aabb = box.grow(1.5)


func _set_bone(b: int, now: Transform3D) -> void:
	var m := now * _undo[b]
	_pose[b * 3] = Vector4(m.basis.x.x, m.basis.y.x, m.basis.z.x, m.origin.x)
	_pose[b * 3 + 1] = Vector4(m.basis.x.y, m.basis.y.y, m.basis.z.y, m.origin.y)
	_pose[b * 3 + 2] = Vector4(m.basis.x.z, m.basis.y.z, m.basis.z.z, m.origin.z)
