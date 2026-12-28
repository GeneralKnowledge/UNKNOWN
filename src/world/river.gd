class_name River
extends Node3D
## What has run down from both sides. It is about waist deep along the bank. In
## the middle it is deeper than that, and it is going somewhere.

signal swept                  ## it has taken you into the rock

const LEVEL := -0.42
const TOP := -58.0            ## z where it wells up
const FALLS := -100.0         ## z where the roof comes down to it
const GONE := -112.0

var stage: Stage
var dark := 0.0               ## 0..1
var taken := false            ## you are not walking any more
var _skin: ShaderMaterial
var _lap: Acoustics.Voice
var _rush: Acoustics.Voice
var _ripple_in := 0.0
var _left := false


func setup(p_stage: Stage) -> void:
	stage = p_stage
	_skin = Tissue.material("water")
	_skin.set_shader_parameter("body", Color(0.085, 0.004, 0.003))
	_skin.set_shader_parameter("shine", Color(1.0, 0.26, 0.20))
	_skin.set_shader_parameter("thick", 1.0)
	_skin.set_shader_parameter("flow", Vector2(0.0, -0.5))
	stage.air.rivers.append(_skin)
	var plane := PlaneMesh.new()
	plane.size = Vector2(17, 64)
	var mi := MeshInstance3D.new()
	mi.mesh = plane
	mi.material_override = _skin
	mi.position = Vector3(-26.0, LEVEL, -87.0)
	add_child(mi)
	stage.sight.watch(mi, AABB(Vector3(-34, -2, -118), Vector3(16, 4, 64)))
	# It gives off a little of what it was.
	for z: float in [-66.0, -80.0, -94.0, -108.0]:
		var glow := Lamp.make(Lamp.Kind.LIVING, Color(1.0, 0.12, 0.05), 2.6, 11.0)
		glow.position = middle(z) + Vector3(-1.6, 1.7, 0)
		add_child(glow)
	_lap = stage.acoustics.voice("lap", -9.0)
	_lap.pitch = 0.62
	_rush = stage.acoustics.voice("lap", -5.0)
	_rush.pitch = 0.38
	_rush.pos = Vector3(-29, LEVEL, FALLS - 5.0)


## The middle of it, at this z.
static func middle(z: float) -> Vector3:
	return Vector3(lerpf(-28.0, -28.5, inverse_lerp(-62.0, -105.0, z)) if z > -105.0 else lerpf(-28.5, -30.0, inverse_lerp(-105.0, -114.0, z)), LEVEL, z)


static func near(p: Vector3) -> bool:
	return p.x < (-19.0 if p.z > -103.0 else -25.0) and p.x > -34.0 and p.z < TOP + 2.0 and p.z > -116.0 and p.y < 5.0


func tick(dt: float) -> void:
	var o := stage.observer
	var p := o.feet()
	var here := near(p)
	o.swims = here
	_lap.pos = middle(clampf(p.z, FALLS, TOP))
	_lap.level = 1.0
	_rush.level = 1.0
	if not here or _left:
		dark = move_toward(dark, 0.0, dt)
		taken = false
		return
	taken = o.depth > 1.15
	if taken:
		var m := middle(p.z)
		var pace := lerpf(0.55, 1.9, clampf(inverse_lerp(-85.0, FALLS, p.z), 0.0, 1.0))
		o.carry(Vector3(clampf(m.x - p.x, -1.0, 1.0) * 0.5, 0.0, -pace) * dt)
		_ripple_in -= dt
		if _ripple_in <= 0.0:
			_ripple_in = randf_range(0.5, 1.1)
			o.waded.emit(p + Vector3(randf_range(-0.6, 0.6), 0, randf_range(-0.6, 0.6)), 0.35)
			if randf() < 0.3:
				stage.acoustics.play("splash", p + Vector3(0, 1.4, 0), -20.0, 0.6)
	dark = clampf(inverse_lerp(FALLS - 3.0, GONE + 2.0, p.z), 0.0, 1.0)
	if p.z < GONE:
		_left = true
		swept.emit()


func forget() -> void:
	_left = false
	taken = false
	dark = 0.0
