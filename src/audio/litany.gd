class_name Litany
extends Node
## The other singing: men walking into the dark, a step to a beat.
##
## It says nothing about where to go. It only gets louder, and there is more and
## more of it between the steps, the further down the last passage you are, and
## at the end of that it stops. Where both chants can be heard they take turns,
## a line each, because two tunes at once are only noise.

## name: dB when it is all there
const LAYERS := {"rite_far": -9.0, "rite_men": -7.0, "rite_tread": -10.0, "rite_press": -11.0}
const BEAT := 0.8
const LINE := 8.0
const END := 24.0             ## seconds from the start of the climb to the silence

var near := 999.0             ## metres to walk to the nearest of the line
var along := 0.0              ## how far down the last passage you are, 0..1
var ending := -1.0            ## seconds into the climb
var over := false
var quiet := 0.0              ## 1: they have stopped, all of them, and are waiting
var at := Vector3.ZERO        ## where the nearest of them is

var _out: Acoustics
var _chant: Chant
var _players := {}
var _end := AudioStreamPlayer.new()
var _listen_in := 0.0
var _dir := Vector3.FORWARD
var _began := 0


func setup(out: Acoustics, chant: Chant) -> void:
	_out = out
	_chant = chant
	for key: String in LAYERS:
		var a := AudioStreamPlayer3D.new()
		a.stream = SoundBank.loop(key)
		a.attenuation_model = AudioStreamPlayer3D.ATTENUATION_DISABLED
		a.attenuation_filter_cutoff_hz = 20500.0
		a.max_db = 6.0
		a.volume_db = -80.0
		a.panning_strength = 0.6
		a.bus = "Chant"
		add_child(a)
		_players[key] = a
	_end.stream = load(SoundBank.DIR + "rite_end.ogg")
	_end.volume_db = 1.0
	add_child(_end)
	_began = Time.get_ticks_msec()


func start() -> void:
	await SoundBank.sing(_players.values())
	_began = Time.get_ticks_msec()


## Seconds the singing has been going, by the same clock the sound keeps. A slow
## picture must not make the feet fall behind the drum.
func clock() -> float:
	return (Time.get_ticks_msec() - _began) / 1000.0


## The last of the walk has begun.
func climb() -> void:
	if ending < 0.0:
		ending = 0.0
		_end.play()


## All of it at once.
func hush() -> void:
	over = true
	_end.stop()


## Whoever was in the line is not in it any more.
func relent() -> void:
	ending = -1.0
	over = false
	_end.stop()


func _process(dt: float) -> void:
	if _out == null:
		return
	_listen_in -= dt
	if _listen_in <= 0.0:
		_listen_in = 0.25
		var h := _out.hear(at)
		near = h.distance
		if near > 1.0:
			_dir = _out.ear.direction_to(h.at)
	if ending >= 0.0 and not over:
		ending += dt
		over = ending >= END
	var here := clampf(inverse_lerp(75.0, 22.0, near), 0.0, 1.0)
	var close := clampf(inverse_lerp(26.0, 5.0, near), 0.0, 1.0)
	# In the passage there is nothing else.
	_chant.under = lerpf(0.0, -34.0, maxf(along * 3.0, clampf(ending, 0.0, 1.0))) if along > 0.0 or ending >= 0.0 else -8.0 * close
	var mine := fposmod(clock(), LINE * 2.0) >= LINE
	var both := here * (1.0 - close) * clampf(inverse_lerp(170.0, 120.0, _chant.away), 0.0, 1.0) * float(along <= 0.0)
	_chant.under -= 9.0 * both * float(mine)
	var wait := -9.0 * both * float(not mine)
	var gone := clampf(ending / 3.0, 0.0, 1.0)
	var want := {
		"rite_far": here * (1.0 - close * 0.8),
		"rite_men": close,
		"rite_tread": clampf(inverse_lerp(14.0, 3.0, near), 0.0, 1.0) * lerpf(0.55, 1.0, along),
		"rite_press": smoothstep(0.12, 0.65, along),
	}
	for key: String in LAYERS:
		var a: AudioStreamPlayer3D = _players[key]
		var on: float = want[key]
		var db: float = LAYERS[key] + 26.0 * (pow(on, 0.7) - 1.0) + 6.0 * along + wait - gone * 40.0 - quiet * 60.0 if on > 0.01 and not over else -80.0
		a.volume_db = lerpf(a.volume_db, db, 1.0 - exp(-(1.8 + quiet * 8.0) * dt)) if not over else -80.0
		a.global_position = a.global_position.lerp(_out.ear + _dir * 4.0, 1.0 - exp(-1.2 * dt))
