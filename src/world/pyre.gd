class_name Pyre
extends Node3D
## A fire with people walking round it. Nobody has ever been seen to put
## anything on it.

var stage: Stage
var at: Vector3               ## the middle of it, on the floor
var awake := false
var _lamp: Lamp
var _tongues: MultiMeshInstance3D
var _sparks := CPUParticles3D.new()
var _roar: Acoustics.Voice
var _t := 0.0
var blown := 0.0              ## 1: something is breathing on it


func setup(p_stage: Stage) -> void:
	stage = p_stage
	var c := stage.cave.layout.at("pyre")
	at = c + Vector3.DOWN * stage.cave.trace(c, Vector3.DOWN, 5.0)
	var r := RandomNumberGenerator.new()
	r.seed = 31
	var many := MultiMesh.new()
	many.transform_format = MultiMesh.TRANSFORM_3D
	many.mesh = tongue()
	many.instance_count = 22
	for i in many.instance_count:
		var a := i * 2.4
		var out := sqrt((i + 0.5) / many.instance_count) * 1.15
		many.set_instance_transform(i, Transform3D(Basis.IDENTITY.scaled(Vector3.ONE * lerpf(1.75, 0.6, out) * r.randf_range(0.8, 1.2)), at + Vector3(cos(a) * out, -0.12, sin(a) * out)))
	_tongues = MultiMeshInstance3D.new()
	_tongues.multimesh = many
	_tongues.material_override = burning()
	_tongues.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_tongues)
	_lamp = Lamp.make(Lamp.Kind.STEADY, Color(1.0, 0.44, 0.13), 6.5, 19.0)
	_lamp.position = at + Vector3(0, 1.9, 0)
	_lamp.nerve = 0.0
	_lamp.power = 0.0
	add_child(_lamp)
	var speck := QuadMesh.new()
	speck.size = Vector2.ONE * 0.022
	var hot := StandardMaterial3D.new()
	hot.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	hot.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	hot.albedo_color = Color(1.0, 0.5, 0.15)
	_sparks.mesh = speck
	_sparks.material_override = hot
	_sparks.amount = 46
	_sparks.lifetime = 3.4
	_sparks.position = at + Vector3(0, 0.8, 0)
	_sparks.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	_sparks.emission_sphere_radius = 0.9
	_sparks.direction = Vector3.UP
	_sparks.spread = 22.0
	_sparks.gravity = Vector3(0, 0.6, 0)
	_sparks.initial_velocity_min = 0.7
	_sparks.initial_velocity_max = 2.1
	_sparks.emitting = false
	add_child(_sparks)
	_roar = stage.acoustics.voice("fire", 3.0)
	_roar.pos = at + Vector3(0, 0.8, 0)
	visible = false


static func tongue() -> QuadMesh:
	var quad := QuadMesh.new()
	quad.size = Vector2(2.3, 2.7)
	quad.center_offset = Vector3(0, 1.15, 0)
	return quad


static func burning() -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = load("res://shaders/flame.gdshader")
	m.set_shader_parameter("core", Color(0.55, 0.24, 0.06))
	m.set_shader_parameter("halo_colour", Color(0.5, 0.16, 0.03))
	m.set_shader_parameter("walking", 1.0)
	m.set_shader_parameter("sway", 0.35)
	m.set_shader_parameter("wild", 1.0)
	return m


func tick(dt: float) -> void:
	_t += dt
	awake = stage.observer.camera.global_position.distance_to(at) < 16.0
	visible = awake
	_sparks.emitting = awake
	_roar.level = float(awake)
	_lamp.power = (0.80 + 0.34 * blown + 0.10 * sin(_t * 11.0) * sin(_t * 3.7) + 0.06 * sin(_t * 23.0)) if awake else 0.0
