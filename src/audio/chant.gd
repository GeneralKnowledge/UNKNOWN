class_name Chant
extends Node
## The singing. It is the only map the player gets.
##
## It is heard the way everything here is heard: out of the mouth of whichever
## tunnel leads to it, so walking towards it is walking the right way. How far
## the walk is decides how much of it there is: first only what a hundred
## metres of rock lets through, then men's voices, then a second group a fifth
## above them, then women and a bell. At the doors it begins to climb and does
## not stop. It is always the same tune, and at any distance you can follow it.

signal ended                  ## the last chord has been cut off

## name: [starts to be heard at, all there by (metres to walk), dB at full]
const LAYERS := {
	"chant_far": [360.0, 120.0, -6.0],
	"chant_drone": [120.0, 30.0, -17.0],
	"chant_low": [120.0, 40.0, -5.0],
	"chant_fifth": [75.0, 22.0, -11.0],
	"chant_high": [55.0, 14.0, -8.0],
}
const CLIMB := 36.0           ## seconds from the first chord to the silence

var source: Vector3
var away := 999.0             ## metres left to walk
var nearness := 0.0           ## 0 far off, 1 at the source
var climbing := -1.0          ## seconds into the climb, -1 before it
var over := false
var under := 0.0              ## dB it gives way to the other singing, see Litany
var carries := 1.0            ## how much further than usual the faintest of it reaches
var tides := false            ## it comes and goes, and what lives here answers to it
var shy := 0.0                ## dB it holds back by when it is still a long way off
var hush := 0.0               ## 1: they have all stopped, in the middle of a word
var _tide_in := 55.0
var _tide := -1.0             ## seconds into one

var _out: Acoustics
var _players := {}
var _dir := Vector3.FORWARD
var _listen_in := 0.0
var _glory := AudioStreamPlayer.new()


func setup(out: Acoustics, at: Vector3) -> void:
	_out = out
	source = at
	for key: String in LAYERS:
		var a := AudioStreamPlayer3D.new()
		a.stream = SoundBank.loop(key)
		a.attenuation_model = AudioStreamPlayer3D.ATTENUATION_DISABLED
		a.attenuation_filter_cutoff_hz = 20500.0
		a.max_db = 6.0
		a.volume_db = -80.0
		a.panning_strength = 0.6
		a.bus = "Chant"      # it was sung in a hall already: more echo would blur it
		add_child(a)
		_players[key] = a
	_glory.stream = load(SoundBank.DIR + "glory.ogg")
	_glory.volume_db = 0.5
	add_child(_glory)


## All of them at the same moment, once each has been unpacked: see SoundBank.sing.
func start() -> void:
	await SoundBank.sing(_players.values())


## The doors have been reached.
func climb() -> void:
	if climbing < 0.0:
		climbing = 0.0
		_glory.play()


## From the beginning, as if nobody had got there.
func relent() -> void:
	climbing = -1.0
	over = false
	_glory.stop()


## Every minute or two it rises, holds, and sinks again. Everything stops for it.
func _turn_tide(dt: float) -> void:
	if not tides or climbing >= 0.0:
		Life.swell = move_toward(Life.swell, 0.0, dt)
		return
	_tide_in -= dt
	if _tide_in <= 0.0:
		_tide_in = randf_range(70.0, 130.0)
		_tide = 0.0
	if _tide >= 0.0:
		_tide += dt
		Life.swell = smoothstep(0.0, 6.0, _tide) * (1.0 - smoothstep(12.0, 20.0, _tide))
		if _tide > 20.0:
			_tide = -1.0
	else:
		Life.swell = move_toward(Life.swell, 0.0, dt * 0.2)


func _process(dt: float) -> void:
	if _out == null:
		return
	_listen_in -= dt
	if _listen_in <= 0.0:
		_listen_in = 0.25
		var h := _out.hear(source)
		away = h.distance
		_dir = _out.ear.direction_to(h.at)
		Life.singing = h.at
	nearness = lerpf(nearness, clampf(1.0 - away / 230.0, 0.0, 1.0), 1.0 - exp(-dt))
	if climbing >= 0.0:
		climbing += dt
		if climbing > CLIMB and not over:
			over = true
			ended.emit()
	_turn_tide(dt)
	for key: String in LAYERS:
		var l: Array = LAYERS[key]
		var a: AudioStreamPlayer3D = _players[key]
		var on := carries if key == "chant_far" else 1.0
		var here := clampf(inverse_lerp(l[0] * on, l[1] * on, away), 0.0, 1.0)
		if key in ["chant_far", "chant_drone", "chant_low"] and tides:
			# From very far off a tide is a thing you are not sure you heard.
			here = clampf(here + Life.swell * (0.30 if key == "chant_far" else 0.22), 0.0, 1.0)
		if key == "chant_far":
			here *= 1.0 - 0.8 * clampf(inverse_lerp(90.0, 40.0, away), 0.0, 1.0)
		# The climb starts from almost nothing, so the voices that led here
		# stay until it has overtaken them, the low ones longest.
		var give_way := clampf((climbing - 4.0) / (16.0 if key == "chant_drone" else 10.0), 0.0, 1.0)
		var want: float = l[2] + 26.0 * (pow(here, 0.7) - 1.0) - give_way * 30.0 + under - shy * smoothstep(80.0, 190.0, away) if here > 0.01 and not over else -80.0
		a.volume_db = lerpf(a.volume_db, want - hush * 60.0, 1.0 - exp(-(1.2 + hush * 9.0) * dt))
		# At arm's length in the right direction: loudness is set above.
		a.global_position = a.global_position.lerp(_out.ear + _dir * 4.0, 1.0 - exp(-1.2 * dt))
