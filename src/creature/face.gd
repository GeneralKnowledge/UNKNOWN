class_name Face
extends RefCounted
## A face with its own attention. Several can share a body and disagree.

var gaze := Vector2.ZERO
var mouth := 0.1
var lid := 0.2
var seed_value := 0.0
var scale := 1.0
## Which vertex, joint or lobe carries it, and an offset meaning whatever
## the body plan wants it to mean.
var host := 0
var offset := Vector3.ZERO
var neck := Vector2.ZERO      ## how far the neck is turned
var roll := 0.0
var shut := 0.0               ## 1 = eyelids down and staying down

var _want := Vector2.ZERO
var _want_mouth := 0.1
var _watch := false
var _timer := 0.0
var _blink := 1.0
var _rng: RandomNumberGenerator


func _init(rng: RandomNumberGenerator, i: int) -> void:
	_rng = rng
	seed_value = float(rng.randi_range(1, 400)) + 0.0 * i
	_blink = rng.randf_range(0.5, 6.0)


func tick(dt: float, xf: Transform3D, look_at: Vector3, distress: float) -> void:
	_timer -= dt
	_blink -= dt
	if _timer <= 0.0:
		_timer = _rng.randf_range(0.4, 3.5) * (1.0 - 0.6 * distress)
		_watch = _rng.randf() < 0.6
		_want = Vector2(_rng.randfn() * 0.35, _rng.randfn() * 0.25)
		_want_mouth = clampf(_rng.randf_range(-0.3, 0.5) + distress * _rng.randf_range(0.2, 1.0), 0.0, 1.0)
	if _blink < -0.16:
		_blink = _rng.randf_range(1.5, 7.0)
	if _watch:
		var l := (look_at - xf.origin) * xf.basis.orthonormalized()
		if l.z > 0.0:
			_want = Vector2(clampf(atan2(l.x, l.z), -0.65, 0.65), clampf(atan2(l.y, Vector2(l.x, l.z).length()), -0.45, 0.45))
	# Saccades are quick, jaws are slow.
	gaze = gaze.lerp(_want, 1.0 - exp(-14.0 * dt))
	mouth = lerpf(mouth, _want_mouth + 0.04 * sin(Senses.now * 2.1 + seed_value), 1.0 - exp(-3.0 * dt))
	var closed := 0.92 if _blink < 0.0 else 0.22 - 0.2 * distress
	closed = maxf(closed, shut * 0.99)
	lid = lerpf(lid, closed, 1.0 - exp(-25.0 * dt))


func put(r: PartRenderer, i: int, xf: Transform3D) -> void:
	r.put(i, xf.basis, xf.origin, mouth, gaze.x, -gaze.y, floorf(seed_value) + clampf(lid, 0.0, 0.99) * 0.5)
