class_name River
extends Node3D
## What has run down from both sides. It is about waist deep along the bank. In
## the middle it is deeper than that, and it is going somewhere.

signal swept                  ## it has taken you into the rock

const LEVEL := -0.42
const TOP := -58.0            ## z where it comes down out of the wall
const FALLS := -100.0         ## z where the roof comes down to it
const GONE := -112.0

var stage: Stage
var dark := 0.0               ## 0..1
var taken := false            ## you are not walking any more
var _skin: ShaderMaterial
var _lap: Acoustics.Voice
var _rush: Acoustics.Voice
var _fall: Acoustics.Voice
var _foot := Vector3.ZERO     ## where the fall meets the rest of it
var _ripple_in := 0.0
var _splash_in := 0.0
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
	_pour()
	_lap = stage.acoustics.voice("lap", -9.0)
	_lap.pitch = 0.62
	_rush = stage.acoustics.voice("lap", -5.0)
	_rush.pitch = 0.38
	_rush.pos = Vector3(-29, LEVEL, FALLS - 5.0)


## Something in the wall that has not healed, and all of this comes out of it.
func _pour() -> void:
	var from := Vector3(-27.6, 2.5, -62.0)
	var wall := from + Vector3.BACK * (stage.cave.trace(from, Vector3.BACK, 14.0) - 0.05)
	Womb.make(stage, self, wall, Vector3.FORWARD, Vector2(0.75, 0.42), false).strain(0.8)
	const ALONG := 26
	const ROUND := 14
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()
	var idx := PackedInt32Array()
	var out_of := 0.62        # over the lip of it
	var down := wall.y - LEVEL + 0.1
	for i in ALONG + 1:
		var fell := down * pow(float(i) / ALONG, 1.7) - 0.02
		var z := out_of + 0.62 * sqrt(maxf(fell, 0.0)) if i > 0 else 0.15
		# It draws together as it goes faster.
		var wide := lerpf(0.52, 0.40, smoothstep(0.0, 1.2, fell)) + 0.10 * smoothstep(down - 0.5, down, fell)
		for k in ROUND + 1:
			var a := TAU * k / ROUND
			var ring := Vector3(cos(a) * wide, sin(a) * 0.05, -sin(a) * lerpf(0.05, 0.16, smoothstep(0.0, 0.8, fell)))
			v.append(wall + Vector3(0, -0.20 - fell, -z) + ring)
			n.append(Vector3(cos(a) * 0.6, 0.15, -sin(a)).normalized())
			uv.append(Vector2(float(k) / ROUND, fell))
	for i in ALONG:
		for k in ROUND:
			var o := i * (ROUND + 1) + k
			idx.append_array(PackedInt32Array([o, o + 1, o + ROUND + 1, o + 1, o + ROUND + 2, o + ROUND + 1]))
	var mi := MeshInstance3D.new()
	mi.mesh = MeshForge._commit(v, n, idx, {Mesh.ARRAY_TEX_UV: uv})
	mi.material_override = Tissue.material("pour")
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	_foot = Vector3(wall.x, LEVEL, wall.z - out_of - 0.62 * sqrt(down))
	stage.sight.watch(mi, AABB(_foot - Vector3(1.5, 0.5, 1.5), Vector3(3, 5, 4)))
	stage.gore.spill(wall + Vector3.DOWN, 6.0)
	var glow := Lamp.make(Lamp.Kind.LIVING, Color(1.0, 0.24, 0.14), 2.4, 9.0)
	glow.plain = true
	glow.position = _foot + Vector3(1.7, 1.9, -1.6)
	add_child(glow)
	_fall = stage.acoustics.voice("lap", -3.0)
	_fall.pitch = 0.95
	_fall.pos = _foot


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
	_fall.level = 1.0
	_splash_in -= dt
	if _splash_in <= 0.0 and p.distance_to(_foot) < 26.0:
		_splash_in = randf_range(0.18, 0.4)
		o.waded.emit(_foot + Vector3(randf_range(-0.4, 0.4), 0, randf_range(-0.2, 0.3)), 0.30)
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
