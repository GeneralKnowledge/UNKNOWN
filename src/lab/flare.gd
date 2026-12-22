class_name Flare
extends Node3D
## A thrown light. It clatters, it burns, and things come to look at it.

var cave: CaveField
var velocity := Vector3.ZERO
var synth: Synth
var _life := 40.0
var _light := OmniLight3D.new()
var _beam := Senses.Beam.new()
var _flicker := RandomNumberGenerator.new()


func _ready() -> void:
	var stick := MeshInstance3D.new()
	var m := CapsuleMesh.new()
	m.radius = 0.025
	m.height = 0.22
	stick.mesh = m
	var mat := StandardMaterial3D.new()
	mat.emission_enabled = true
	mat.emission = Color(1.0, 0.3, 0.12)
	mat.emission_energy_multiplier = 8.0
	stick.material_override = mat
	stick.rotation.z = 1.3
	add_child(stick)
	_light.light_color = Color(1.0, 0.36, 0.18)
	_light.omni_range = 16.0
	_light.shadow_enabled = true
	_light.position.y = 0.15
	add_child(_light)
	_beam.cos_angle = -1.0
	_beam.reach = 12.0
	Senses.beams.append(_beam)


func _exit_tree() -> void:
	Senses.beams.erase(_beam)


func _physics_process(dt: float) -> void:
	_life -= dt
	if _life <= 0.0:
		queue_free()
		return
	velocity.y -= 9.8 * dt
	position += velocity * dt
	var s := cave.probe(position)
	if s.w < 0.06:
		var n := Vector3(s.x, s.y, s.z)
		position += n * (0.06 - s.w)
		var into := velocity.dot(n)
		if into < -1.0:
			Senses.make_noise(position, 26.0)
			synth.thud(position, -8.0)
		velocity = (velocity - n * into * 1.35) * 0.6
	_beam.pos = position + Vector3.UP * 0.2
	_light.light_energy = clampf(_life / 6.0, 0.0, 1.0) * (3.2 + _flicker.randf_range(-0.5, 0.5))
