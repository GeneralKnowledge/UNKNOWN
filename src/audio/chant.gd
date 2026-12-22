class_name Chant
extends Node
## The singing. It is the only map the player gets.
##
## It is heard the way everything here is heard: out of the mouth of whichever
## tunnel leads to it, so walking towards it is walking the right way. How far
## the walk is decides how much of it there is: first only what a hundred
## metres of rock lets through, then men's voices, then a second group a fifth
## above them, then bells. At the doors it begins to climb and does not stop.

signal ended                  ## the last chord has been cut off

## name: [starts to be heard at, all there by (metres to walk), dB at full]
const LAYERS := {
	"chant_far": [260.0, 120.0, -12.0],
	"chant_drone": [150.0, 45.0, -8.0],
	"chant_low": [135.0, 40.0, -4.0],
	"chant_fifth": [85.0, 24.0, -6.0],
	"chant_high": [52.0, 12.0, -5.0],
}
const CLIMB := 36.0           ## seconds from the first chord to the silence

var source: Vector3
var away := 999.0             ## metres left to walk
var nearness := 0.0           ## 0 far off, 1 at the source
var climbing := -1.0          ## seconds into the climb, -1 before it
var over := false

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
		a.panning_strength = 1.1
		a.bus = "Deep" if key == "chant_far" else "Cave"
		add_child(a)
		_players[key] = a
	_glory.stream = load(SoundBank.DIR + "glory.ogg")
	_glory.volume_db = 0.5
	add_child(_glory)
	for a: AudioStreamPlayer3D in _players.values():
		a.play()


## The doors have been reached.
func climb() -> void:
	if climbing < 0.0:
		climbing = 0.0
		_glory.play()


func _process(dt: float) -> void:
	if _out == null:
		return
	_listen_in -= dt
	if _listen_in <= 0.0:
		_listen_in = 0.25
		var h := _out.hear(source)
		away = h.distance
		_dir = _out.ear.direction_to(h.at)
	nearness = lerpf(nearness, clampf(1.0 - away / 230.0, 0.0, 1.0), 1.0 - exp(-dt))
	if climbing >= 0.0:
		climbing += dt
		if climbing > CLIMB and not over:
			over = true
			ended.emit()
	for key: String in LAYERS:
		var l: Array = LAYERS[key]
		var a: AudioStreamPlayer3D = _players[key]
		var here := clampf(inverse_lerp(l[0], l[1], away), 0.0, 1.0)
		if key == "chant_far":
			here *= 1.0 - 0.8 * clampf(inverse_lerp(90.0, 40.0, away), 0.0, 1.0)
		# The climb starts from almost nothing, so the voices that led here
		# stay until it has overtaken them, the low ones longest.
		var give_way := clampf((climbing - 4.0) / (16.0 if key == "chant_drone" else 10.0), 0.0, 1.0)
		var want: float = l[2] + 26.0 * (pow(here, 0.7) - 1.0) - give_way * 30.0 if here > 0.01 and not over else -80.0
		a.volume_db = lerpf(a.volume_db, want, 1.0 - exp(-1.2 * dt))
		# At arm's length in the right direction: loudness is set above.
		a.global_position = a.global_position.lerp(_out.ear + _dir * 4.0, 1.0 - exp(-3.0 * dt))
