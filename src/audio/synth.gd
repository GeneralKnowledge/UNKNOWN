class_name Synth
extends Node
## All sound is synthesised at startup. Positional voices come from a pool.

const RATE := 22050
const POOL := 20

var _players: Array[AudioStreamPlayer3D] = []
var _next := 0
var _steps: Array[AudioStreamWAV] = []
var _hits: Array[AudioStreamWAV] = []
var _voices: Array[AudioStreamWAV] = []
var _drips: Array[AudioStreamWAV] = []
var _drone: AudioStreamPlayer
var _step_budget := 0.0
var _drip := 2.0
var _rng := RandomNumberGenerator.new()


func _ready() -> void:
	if AudioServer.get_bus_index("Cave") < 0:
		AudioServer.add_bus()
		var b := AudioServer.bus_count - 1
		AudioServer.set_bus_name(b, "Cave")
		var rv := AudioEffectReverb.new()
		rv.room_size = 0.92
		rv.damping = 0.65
		rv.wet = 0.38
		rv.dry = 0.75
		AudioServer.add_bus_effect(b, rv)
	for _i in POOL:
		var p := AudioStreamPlayer3D.new()
		p.bus = "Cave"
		p.unit_size = 7.0
		p.max_distance = 70.0
		p.attenuation_filter_cutoff_hz = 3500.0
		add_child(p)
		_players.append(p)
	_rng.seed = 99
	for i in 5:
		_steps.append(_step_sound())
	for i in 3:
		_hits.append(_hit_sound())
	for i in 5:
		_voices.append(_voice_sound(i))
	for i in 3:
		_drips.append(_drip_sound())
	_drone = AudioStreamPlayer.new()
	_drone.stream = _drone_sound()
	_drone.volume_db = -20.0
	add_child(_drone)
	_drone.play()


func _process(dt: float) -> void:
	_step_budget = minf(_step_budget + dt * 26.0, 5.0)
	_drip -= dt
	if _drip <= 0.0:
		_drip = _rng.randf_range(0.8, 6.0)
		var cam := get_viewport().get_camera_3d()
		if cam:
			var off := Vector3(_rng.randf_range(-14, 14), _rng.randf_range(0, 6), _rng.randf_range(-14, 14))
			_play(_drips.pick_random(), cam.global_position + off, -14.0, _rng.randf_range(0.8, 1.3))


func attach(c: Creature) -> void:
	c.stepped.connect(func(p: Vector3, w: float) -> void:
		# With two hundred feet, most of them go unheard.
		if _step_budget >= 1.0:
			_step_budget -= 1.0
			_play(_steps.pick_random(), p, -9.0 + 8.0 * clampf(w, 0.0, 1.2), _rng.randf_range(0.75, 1.3)))
	c.struck.connect(func(p: Vector3, f: float) -> void:
		_play(_hits.pick_random(), p, clampf(-6.0 + f * 1.8, -6.0, 8.0), _rng.randf_range(0.8, 1.1)))
	c.voiced.connect(func(p: Vector3, d: float) -> void:
		_play(_voices.pick_random(), p, -5.0 + d * 8.0, _rng.randf_range(0.55, 0.85) * (1.0 + d * 0.5)))


func thud(p: Vector3, db := -8.0) -> void:
	_play(_steps.pick_random(), p, db, 0.7)


func _play(s: AudioStream, p: Vector3, db: float, pitch: float) -> void:
	var a := _players[_next]
	_next = (_next + 1) % POOL
	a.stream = s
	a.global_position = p
	a.volume_db = db
	a.pitch_scale = pitch
	a.play()


static func _wav(x: PackedFloat32Array, loop := false) -> AudioStreamWAV:
	var peak := 0.001
	for s in x:
		peak = maxf(peak, absf(s))
	var bytes := PackedByteArray()
	bytes.resize(x.size() * 2)
	for i in x.size():
		bytes.encode_s16(i * 2, int(x[i] / peak * 29000.0))
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = RATE
	w.data = bytes
	if loop:
		w.loop_mode = AudioStreamWAV.LOOP_FORWARD
		w.loop_end = x.size()
	return w


## A palm on wet stone: low thump, then a sticky release.
func _step_sound() -> AudioStreamWAV:
	var n := int(RATE * 0.28)
	var x := PackedFloat32Array()
	x.resize(n)
	var lp := 0.0
	var peel := _rng.randf_range(0.10, 0.16)
	for i in n:
		var t := float(i) / RATE
		lp += (_rng.randf_range(-1, 1) - lp) * 0.22
		var slap := lp * exp(-t * 45.0) * 1.4
		var thump := sin(TAU * (85.0 * t - 90.0 * t * t)) * exp(-t * 28.0)
		var stick := lp * exp(-pow((t - peel) / 0.018, 2.0)) * 0.35 * (0.5 + 0.5 * sin(t * 900.0))
		x[i] = slap + thump * 0.9 + stick
	return _wav(x)


func _hit_sound() -> AudioStreamWAV:
	var n := int(RATE * 1.3)
	var x := PackedFloat32Array()
	x.resize(n)
	var lp := 0.0
	var f := _rng.randf_range(38.0, 50.0)
	for i in n:
		var t := float(i) / RATE
		lp += (_rng.randf_range(-1, 1) - lp) * (0.05 + 0.2 * exp(-t * 12.0))
		var boom := sin(TAU * f * t + 5.0 * exp(-t * 14.0)) * exp(-t * 5.0)
		var wet := lp * exp(-t * 7.0) * (0.6 + 0.4 * sin(TAU * 17.0 * t + sin(t * 40.0) * 3.0))
		x[i] = boom + wet * 1.6
	return _wav(x)


## Several throats at once, none of them keeping time.
func _voice_sound(kind: int) -> AudioStreamWAV:
	var dur := _rng.randf_range(1.8, 3.4)
	var n := int(RATE * dur)
	var x := PackedFloat32Array()
	x.resize(n)
	var vowels := [[640.0, 1190.0], [300.0, 870.0], [440.0, 1020.0], [530.0, 1840.0]]
	for _throat in 2 + kind % 3:
		var pitch := _rng.randf_range(62.0, 175.0)
		var glide := _rng.randf_range(-0.35, 0.25)
		var start := _rng.randf_range(0.0, 0.5)
		var va: Array = vowels.pick_random()
		var vb: Array = vowels.pick_random()
		var phase := 0.0
		var s1 := Vector2.ZERO
		var s2 := Vector2.ZERO
		var rough := _rng.randf_range(0.1, 0.5)
		for i in n:
			var t := float(i) / RATE
			var u := clampf((t - start) / (dur - start), 0.0, 1.0)
			var env := sin(PI * pow(u, 0.6))
			env *= env
			phase = fposmod(phase + pitch * (1.0 + glide * u + 0.03 * sin(t * 31.0) + 0.02 * _rng.randf_range(-1, 1)) / RATE, 1.0)
			var src := (1.0 - phase * 2.0) * (1.0 - rough) + _rng.randf_range(-1, 1) * rough
			# Two state-variable band-passes make a mouth.
			var f1 := 2.0 * sin(PI * lerpf(va[0], vb[0], u) / RATE)
			var f2 := 2.0 * sin(PI * lerpf(va[1], vb[1], u) / RATE)
			s1.x += f1 * s1.y
			s1.y += f1 * (src - s1.x - 0.12 * s1.y)
			s2.x += f2 * s2.y
			s2.y += f2 * (src - s2.x - 0.12 * s2.y)
			x[i] += (s1.y + s2.y * 0.5) * env
	return _wav(x)


func _drip_sound() -> AudioStreamWAV:
	var n := int(RATE * 0.12)
	var x := PackedFloat32Array()
	x.resize(n)
	var f := _rng.randf_range(900.0, 1700.0)
	for i in n:
		var t := float(i) / RATE
		x[i] = sin(TAU * (f * t + 2600.0 * t * t)) * exp(-t * 55.0)
	return _wav(x)


func _drone_sound() -> AudioStreamWAV:
	var dur := 12.0
	var n := int(RATE * dur)
	var x := PackedFloat32Array()
	x.resize(n)
	var lp := 0.0
	var lp2 := 0.0
	for i in n:
		var t := float(i) / RATE
		var w := TAU * t / dur
		lp += (_rng.randf_range(-1, 1) - lp) * 0.02
		lp2 += (lp - lp2) * 0.03
		x[i] = lp2 * 6.0 * (0.7 + 0.3 * sin(w * 2.0)) \
				+ 0.16 * sin(w * 444.0) * (0.6 + 0.4 * sin(w)) \
				+ 0.12 * sin(w * 447.0) + 0.07 * sin(w * 663.0) * (0.5 + 0.5 * sin(w * 3.0))
	return _wav(x, true)
