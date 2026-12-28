class_name Lamp
extends OmniLight3D
## A light with a history. It may flicker, buzz, swing or pulse, and all of
## them suffer when something very large comes near the wiring.

enum Kind { STEADY, FAILING, BEACON, LIVING }

var kind := Kind.STEADY
var power := 1.0              ## 0 = no current
var strength := 2.0
var reach := 0.0              ## glow in the fog, metres
var trouble := 0.0            ## 0..1, set by what is nearby
var nerve := 1.0              ## how much it minds
var in_sight := true          ## see Sightlines
var level := 0.0              ## what it is giving out now
var plain := false            ## never throws a shadow
var bulb: ShaderMaterial
var _t := 0.0
var _off := 0.0
var _hum: Acoustics.Voice
var _out: Acoustics


static func make(p_kind: Kind, colour: Color, p_strength: float, metres: float) -> Lamp:
	var l := Lamp.new()
	l.kind = p_kind
	l.light_color = colour
	l.strength = p_strength
	l.omni_range = metres
	l.reach = metres * 0.6
	l.omni_attenuation = 1.3
	l.light_volumetric_fog_energy = 2.2
	if Quality.lite():
		l.shadow_opacity = 0.8     # there nothing bounces into them
	l._t = randf() * 100.0
	l.add_to_group("lamps")
	return l


func wire(out: Acoustics) -> void:
	_out = out
	if kind == Kind.FAILING or kind == Kind.STEADY:
		_hum = out.voice("hum", -20.0)


func _process(dt: float) -> void:
	_t += dt
	var want := power
	match kind:
		Kind.FAILING:
			_off -= dt
			if _off < -randf_range(0.4, 7.0) * (1.0 - trouble * 0.9):
				_off = randf_range(0.03, 0.22 + trouble * 0.5)
				if _out and power > 0.5 and randf() < 0.4 + trouble:
					_out.play("spark", global_position, -13.0, randf_range(0.8, 1.3))
			if _off > 0.0:
				want *= 0.05
			want *= 0.88 + 0.12 * sin(_t * 63.0)
		Kind.STEADY:
			want *= 1.0 - trouble * randf() * 0.9
		Kind.BEACON:
			want *= pow(maxf(sin(_t * 1.5), 0.0), 3.0)
		Kind.LIVING:
			want *= 0.6 + 0.4 * sin(_t * 0.9)
			want *= 1.0 - trouble * 0.9 * nerve
	level = lerpf(level, want, 1.0 - exp(-(40.0 if kind == Kind.FAILING else 8.0) * dt))
	light_energy = strength * level
	visible = level > 0.004 and in_sight
	if bulb:
		bulb.set_shader_parameter("shine", light_color)
		bulb.set_shader_parameter("shine_power", level * 3.0)
	if _hum:
		_hum.pos = global_position
		_hum.level = level
		_hum.pitch = 1.0 + trouble * 0.06 * sin(_t * 17.0)
