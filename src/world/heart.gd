class_name Heart
extends Node3D
## At the bottom of it, a heart. It is as big as a room and it was going before
## anybody came. The nearer you are the more it has to do with you.

signal stopped                ## it has, and so have you

const LONG := 48.0            ## seconds of standing with it

var stage: Stage
var along := 0.0              ## 0..1
var rest := false             ## they have stopped it, to see to something
var awake := false            ## somebody is here
var still := -1.0             ## seconds since the last beat of all
var _at: Vector3
var _skin: ShaderMaterial
var _lamp: Lamp
var _beat_in := 1.0
var _squeeze := 0.0
var _second := -1.0


func setup(p_stage: Stage) -> void:
	stage = p_stage
	_at = stage.cave.layout.at("heart") + Vector3(0, 1.9, -3.2)
	_skin = Tissue.material("heart")
	var mi := MeshInstance3D.new()
	mi.mesh = MeshForge.great_heart()
	mi.material_override = _skin
	mi.position = _at
	mi.scale = Vector3.ONE * 2.5
	mi.extra_cull_margin = 1.0
	add_child(mi)
	_lamp = Lamp.make(Lamp.Kind.STEADY, Color(1.0, 0.13, 0.07), 3.4, 17.0)
	_lamp.position = _at + Vector3(0, 0.4, 3.4)
	_lamp.power = 0.0
	add_child(_lamp)
	# What it hangs from, and what it feeds.
	var pipes := ChainRenderer.new()
	pipes.setup(9, 5, 40, 12, 3)
	add_child(pipes)
	var r := RandomNumberGenerator.new()
	r.seed = 12
	for i in 9:
		var a := TAU * i / 9.0 + r.randf() * 0.4
		var up := i % 3 != 0
		var root := _at + Vector3(cos(a) * 0.9, 1.7 if up else -0.2, sin(a) * 0.7)
		var dir := Vector3(cos(a), 1.5 if up else -0.05, sin(a) - (0.3 if up else 0.0)).normalized()
		var far := root + dir * (stage.cave.trace(root, dir, 16.0) + 0.5)
		var sag := Vector3(0, -0.9 if up else 0.5, 0)
		var thick := r.randf_range(0.20, 0.46)
		var way := PackedVector3Array()
		for k in 5:
			var t := k / 4.0
			way.append(root.lerp(far, t) + sag * sin(PI * t) + Vector3(r.randfn(), r.randfn(), r.randfn()) * 0.22 * sin(PI * t))
		pipes.set_limb(i, way, PackedFloat32Array([thick * 1.15, thick * 0.9, thick * 0.8, thick * 0.85, thick * 1.3]), Vector3.UP, i * 0.37)
	pipes.style("pale", Color(0.42, 0.13, 0.12))
	pipes.style("raw", Color(0.30, 0.03, 0.03))
	pipes.style("wetness", 0.9)
	pipes.upload(AABB(_at - Vector3.ONE * 14.0, Vector3.ONE * 28.0))
	visible = false


func tick(dt: float) -> void:
	var eye := stage.observer.camera.global_position
	var d := eye.distance_to(_at)
	awake = d < 16.0
	visible = awake
	if not awake:
		_lamp.power = 0.0
		return
	if still >= 0.0:
		still += dt
		_lamp.power = move_toward(_lamp.power, 0.0, dt * 0.8)
	elif rest:
		_lamp.power = move_toward(_lamp.power, 0.42, dt)
	else:
		# It takes as long as it takes, and less if you go to it.
		along = minf(along + dt / LONG * lerpf(0.55, 1.6, clampf(inverse_lerp(9.0, 3.6, d), 0.0, 1.0)), 1.0)
		_beat_in -= dt
		if _second >= 0.0:
			_second -= dt
			if _second < 0.0:
				_squeeze = 0.65
		if _beat_in <= 0.0:
			if along >= 1.0:
				still = 0.0
			else:
				_beat_in = lerpf(1.55, 0.43, along * along)
				_squeeze = 1.0
				_second = 0.24 * minf(_beat_in, 1.0)
				stage.acoustics.play("heart", _at, lerpf(2.0, 13.0, along), lerpf(0.86, 1.12, along))
				if along > 0.35:
					# There is another one, much nearer, that has started to keep time with it.
					stage.acoustics.play("heart", eye + Vector3(0.1, -0.35, 0.0), lerpf(-20.0, -4.0, along), 1.35)
		_lamp.power = lerpf(0.30, 0.55, along) + _squeeze * 0.6
	_squeeze *= exp(-6.5 * dt)
	_skin.set_shader_parameter("squeeze", _squeeze)
	_skin.set_shader_parameter("life", clampf(1.0 - still * 0.4, 0.0, 1.0) if still >= 0.0 else 1.0)
	if still > 4.0:
		still = -INF
		stopped.emit()


## Nobody walks through it.
func blocks(p: Vector3) -> bool:
	return awake and Vector2(p.x - _at.x, p.z - _at.z).length() < 2.7


func forget() -> void:
	along = 0.0
	still = -1.0
	_beat_in = 1.0
