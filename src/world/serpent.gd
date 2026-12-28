class_name Serpent
extends Node3D
## What keeps the river clear. It goes down one side of it and comes back up the
## other, and whatever has settled on the bottom comes along.
##
## It is people, each with hold of the ankles of the one in front. Everybody
## passes through the same water the first one did, so the way they swim is a
## track laid along the channel. If you stand in the water the first one lifts
## its head as it goes by, to see that you are not a blockage.

const FROM := -64.0           ## z at each end of its round
const TO := -99.0
const APART := 1.35           ## from the middle of the channel to where it swims
const LINK := 1.74            ## metres from one pair of hands to the next

var stage: Stage
var head := Vector3.ZERO
var regard := 0.0             ## how much it is looking at you, 0..1
var _s := 0.0                 ## metres round the track, of the head
var _pace := 1.3
var _at := PackedVector3Array()       ## where each has hold of the next, the first one first
var _first := MeshInstance3D.new()
var _rest := MultiMeshInstance3D.new()
var _roll := PackedFloat32Array()
var _look := 0.0
var _wave_in := 0.0
var _breath_in := 6.0


func setup(p_stage: Stage, seed_value: int) -> void:
	stage = p_stage
	var skin := Flock.body()
	skin.set_shader_parameter("pale", Color(0.42, 0.33, 0.29))
	_first.mesh = BodyForge.who("tows")
	_first.material_override = skin
	_rest.multimesh = MultiMesh.new()
	_rest.multimesh.transform_format = MultiMesh.TRANSFORM_3D
	_rest.multimesh.mesh = MeshForge.far(BodyForge.who("towed"), 0.05) if Quality.level == 0 else BodyForge.who("towed")
	_rest.material_override = skin
	for v: GeometryInstance3D in [_first, _rest]:
		v.top_level = true
		v.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(v)
	change(seed_value)


## Somebody has been added, or somebody has let go.
func change(seed_value: int) -> void:
	var r := RandomNumberGenerator.new()
	r.seed = seed_value
	var n := r.randi_range(6, 9)
	_at.resize(n + 1)
	_roll.resize(n)
	for k in n:
		_roll[k] = r.randfn() * 0.35
	_rest.multimesh.instance_count = n - 1
	_s = r.randf() * _round()


func length() -> float:
	return (_at.size() - 1) * LINK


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
	var weave := sin(s * 0.55) * 0.40 + sin(s * 0.27) * 0.25
	var rise := sin(s * 0.42 + 0.8 * sin(s * 0.13)) * 0.22
	return p + on.cross(Vector3.UP) * weave + Vector3.UP * (rise + 0.02)


func tick(dt: float) -> void:
	var o := stage.observer
	var eye := o.camera.global_position
	visible = head.distance_to(eye) < 45.0 or head == Vector3.ZERO or _at[-1].distance_to(eye) < 45.0
	_first.visible = visible
	_rest.visible = visible
	var near := clampf(inverse_lerp(9.0, 4.0, head.distance_to(eye)), 0.0, 1.0)
	regard = move_toward(regard, near, dt * 0.35)
	_pace = lerpf(1.25, 0.42, regard)
	_s = fposmod(_s + _pace * dt, _round())
	var n := _at.size()
	if not visible:
		head = _lies(_s)
		_at[n - 1] = _lies(_s - length())
		return
	for k in n:
		_at[k] = _lies(_s - k * LINK)
	# The first of them comes up out of it.
	_at[0].y = lerpf(_at[0].y, River.LEVEL + 0.55, smoothstep(0.0, 1.0, regard))
	head = _at[0]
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
		stage.acoustics.play("exhale", head, -8.0, 0.62)
		stage.acoustics.play("splash", head, -17.0, 0.5)
	var on := (_at[0] - _at[1]).normalized()
	var to := (eye - head).normalized()
	_look = lerpf(_look, clampf(on.cross(to).y, -1.0, 1.0) * 0.8 * regard, 1.0 - exp(-1.3 * dt))
	_first.global_transform = _between(_at[0], _at[1], _look + _roll[0] * (1.0 - regard))
	var box := AABB(head, Vector3.ZERO)
	for k in range(1, n - 1):
		_rest.multimesh.set_instance_transform(k - 1, _between(_at[k], _at[k + 1], _roll[k] + 0.12 * sin(_s * 0.8 - k * 0.9)))
		box = box.expand(_at[k])
	_rest.custom_aabb = box.expand(_at[n - 1]).grow(1.5)


## Lying on their front, with the hands here and the feet there.
func _between(hands: Vector3, feet: Vector3, roll: float) -> Transform3D:
	var y := (hands - feet).normalized()
	var x := y.cross(Vector3.DOWN).normalized().rotated(y, roll)
	return Transform3D(Basis(x, y, x.cross(y)), feet + y * 1.02)
