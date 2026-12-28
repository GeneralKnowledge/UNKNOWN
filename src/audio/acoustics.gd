class_name Acoustics
extends Node
## How sound gets from there to here.
##
## In the open, sound comes from its source. Round a corner it cannot: it
## travels the tunnels and arrives from the mouth of whichever one it came
## down. So each source is heard at the end of the shortest way through the
## cave graph, as far off as that way is long, and duller for every bend.
## Something forty metres behind the wall in front of you is heard from the
## passage on your left, because that is how it will reach you.

## A sound that goes on. The owner sets level, pitch and place; the rest follows.
class Voice:
	var player: AudioStreamPlayer3D
	var pos := Vector3.ZERO
	var level := 0.0          ## 0..1, what the owner wants
	var pitch := 1.0
	var gain := 0.0           ## dB at level 1
	var _now := 0.0
	var _muffle := 0.0
	var _heard := Vector3.INF
	var _loss := 0.0          ## dB lost on the way here

## Where and how a point is heard from where the listener is.
class Heard:
	var at: Vector3
	var distance: float
	var muffle: float         ## 0 clear, 1 through a great deal of rock

const SPEED_OF_SOUND := 343.0
const UNIT := 5.0
const FAINT := -46.0          ## dB; nothing below this can be made out

var cave: CaveField
var ear := Vector3.ZERO
var trim := -9.0               ## dB on everything that has a place
var _pool: Array[AudioStreamPlayer3D] = []
var _loudness: PackedFloat32Array = []
var _voices: Array[Voice] = []
var _queue: Array = []          ## [time, stream, Heard, db, pitch]
var _later: Array = []          ## [time, kind, position, db, pitch]
var _time := 0.0
var _ear_place: CaveLayout.Place
var _path: PackedFloat32Array = []    ## metres from the ear to each room
var _bends: PackedFloat32Array = []
var _first: PackedInt32Array = []     ## the room each path sets off towards
var _survey_in := 0.0
var _surveyed := Vector3.INF
var _voice_turn := 0
var _readying := true
var _reverb := AudioEffectReverb.new()
var _far_reverb := AudioEffectReverb.new()
var _echo := AudioEffectDelay.new()


func setup(p_cave: CaveField) -> void:
	cave = p_cave
	if AudioServer.get_bus_index("Cave") < 0:
		# A browser plays each sound by itself and never passes it through these.
		var web := OS.has_feature("web")
		_bus("Cave", [] if web else [_echo, _reverb])
		_bus("Deep", [] if web else [_far_reverb])
		_bus("Chant", [])
		# Something very large, very close, should not crackle.
		var ceiling := AudioEffectHardLimiter.new()
		ceiling.ceiling_db = -0.6
		if not web:
			AudioServer.add_bus_effect(0, ceiling)
	elif not OS.has_feature("web"):
		_echo = AudioServer.get_bus_effect(AudioServer.get_bus_index("Cave"), 0)
		_reverb = AudioServer.get_bus_effect(AudioServer.get_bus_index("Cave"), 1)
	_far_reverb.room_size = 0.95
	_far_reverb.damping = 0.8
	_far_reverb.wet = 0.55
	_far_reverb.dry = 0.55
	_far_reverb.predelay_msec = 60.0
	_echo.feedback_active = true
	_echo.tap2_active = false
	_echo.tap1_level_db = -60.0
	for _i in (22 if OS.has_feature("web") else 44):
		_pool.append(_new_player())
		_loudness.append(-INF)
	survey()


func _bus(bus_name: String, effects: Array) -> void:
	AudioServer.add_bus()
	var b := AudioServer.bus_count - 1
	AudioServer.set_bus_name(b, bus_name)
	for e: AudioEffect in effects:
		AudioServer.add_bus_effect(b, e)


func _new_player() -> AudioStreamPlayer3D:
	var p := AudioStreamPlayer3D.new()
	p.unit_size = UNIT
	p.max_db = 6.0
	p.panning_strength = 1.3
	add_child(p)
	return p


# --- The way through the rock ------------------------------------------------------

## Shortest ways from the ear to every room.
func survey() -> void:
	var l := cave.layout
	_ear_place = l.locate(ear)
	var n := l.rooms.size()
	_path.resize(n)
	_path.fill(INF)
	_bends.resize(n)
	_bends.fill(0.0)
	_first.resize(n)
	_first.fill(-1)
	var came := PackedVector3Array()
	came.resize(n)
	var open: Array[int] = []
	if _ear_place.room >= 0:
		_path[_ear_place.room] = 0.0
		_first[_ear_place.room] = _ear_place.room
		open.append(_ear_place.room)
	else:
		var t := l.tunnels[_ear_place.tunnel]
		for r in [t.a, t.b]:
			_path[r] = ear.distance_to(l.rooms[r].stand)
			_first[r] = r
			came[r] = ear.direction_to(l.rooms[r].stand)
			open.append(r)
	while not open.is_empty():
		var here := open[0]
		for r in open:
			if _path[r] < _path[here]:
				here = r
		open.erase(here)
		for ti in l.links[here]:
			var t := l.tunnels[ti]
			var there := t.b if t.a == here else t.a
			var way := l.rooms[there].stand - l.rooms[here].stand
			var d := _path[here] + way.length()
			if d < _path[there]:
				_path[there] = d
				_first[there] = there if here == _ear_place.room else _first[here]
				came[there] = way.normalized()
				_bends[there] = _bends[here] + (came[here].angle_to(came[there]) if here != _ear_place.room else 0.0)
				if there not in open:
					open.append(there)


func hear(p: Vector3) -> Heard:
	var h := Heard.new()
	var straight := ear.distance_to(p)
	h.at = p
	h.distance = straight
	if cave.sees(ear, p) or straight < 2.0:
		return h
	var l := cave.layout
	var place := l.locate(p)
	var best := INF
	var via := -1
	var ends := [place.room]
	if place.room < 0:
		var t := l.tunnels[place.tunnel]
		ends = [t.a, t.b]
	for r: int in ends:
		var d := _path[r] + l.rooms[r].stand.distance_to(p)
		if d < best:
			best = d
			via = r
	if via < 0:
		# No way through the rock at all.
		h.distance = 999.0
		h.muffle = 1.0
		return h
	if (place.room >= 0 and place.room == _ear_place.room) \
			or (place.room < 0 and _ear_place.room < 0 and place.tunnel == _ear_place.tunnel):
		# Same space, something in the way: it leaks round.
		h.muffle = 0.25
		return h
	var toward := _first[via] if via != _ear_place.room or place.room >= 0 else -1
	h.distance = maxf(best, straight)
	h.muffle = clampf(0.30 + _bends[via] * 0.18 + h.distance * 0.005, 0.0, 1.0)
	if toward >= 0 and toward != _ear_place.room:
		# A little of it does come through the wall.
		var dir := (ear.direction_to(l.rooms[toward].stand) + ear.direction_to(p) * 0.2).normalized()
		h.at = ear + dir * h.distance
	return h


# --- Making noise ------------------------------------------------------------------

## db is how loud it is at five metres.
func play(kind: String, p: Vector3, db := 0.0, pitch := 1.0) -> void:
	var h := hear(p)
	var loud := db - 20.0 * log(maxf(h.distance / UNIT, 0.5)) / log(10.0) - h.muffle * 12.0
	if loud < FAINT:
		return
	var stream := SoundBank.shot(kind, h.muffle > 0.5 or h.distance > 45.0)
	if stream == null:
		return
	var late := h.distance / SPEED_OF_SOUND
	if late > 0.03:
		_queue.append([_time + late, stream, h, db, pitch, loud])
	else:
		_start(stream, h, db, pitch, loud)


## The same, a moment from now.
func play_in(delay: float, kind: String, p: Vector3, db := 0.0, pitch := 1.0) -> void:
	_later.append([_time + delay, kind, p, db, pitch])


func _start(stream: AudioStream, h: Heard, db: float, pitch: float, loud: float) -> void:
	var pick := -1
	var least := loud
	for i in _pool.size():
		if not _pool[i].playing:
			pick = i
			break
		if _loudness[i] < least:
			least = _loudness[i]
			pick = i
	if pick < 0:
		return     # Everything already sounding is louder than this.
	var a := _pool[pick]
	_loudness[pick] = loud
	a.stream = stream
	a.volume_db = db + trim - h.muffle * 12.0
	a.pitch_scale = maxf(pitch, 0.05)
	_place(a, h.at, h.muffle)
	a.play()


func _place(a: AudioStreamPlayer3D, at: Vector3, muffle: float) -> void:
	if a.global_position.distance_squared_to(at) > 0.0004:
		a.global_position = at
	if a.has_meta("muffle") and absf(a.get_meta("muffle") - muffle) < 0.01:
		return
	a.set_meta("muffle", muffle)
	a.attenuation_filter_cutoff_hz = lerpf(7000.0, 420.0, sqrt(muffle))
	a.attenuation_filter_db = lerpf(-14.0, -40.0, muffle)
	a.bus = "Deep" if muffle > 0.4 else "Cave"


func voice(kind: String, gain := 0.0) -> Voice:
	var v := Voice.new()
	v.player = _new_player()
	v.player.stream = SoundBank.loop(kind)
	v.gain = gain
	_voices.append(v)
	return v


func drop(v: Voice) -> void:
	_voices.erase(v)
	v.player.queue_free()


func _process(dt: float) -> void:
	if cave == null:
		return
	_time += dt
	var cam := get_viewport().get_camera_3d()
	if cam:
		ear = cam.global_position
	_survey_in -= dt
	if _survey_in <= 0.0:
		_survey_in = 0.3
		if ear.distance_squared_to(_surveyed) > 0.16:
			_surveyed = ear
			survey()
		_tune_room()
	for i in range(_later.size() - 1, -1, -1):
		var q: Array = _later[i]
		if q[0] <= _time:
			_later.remove_at(i)
			play(q[1], q[2], q[3], q[4])
	for i in range(_queue.size() - 1, -1, -1):
		var q: Array = _queue[i]
		if q[0] <= _time:
			_queue.remove_at(i)
			_start(q[1], q[2], q[3], q[4], q[5])
	_voice_turn += 1
	if _readying and _voice_turn % 4 == 0:
		_readying = SoundBank.get_one_ready()
	for i in _voices.size():
		# What can be heard is traced often, what cannot only in case it now can.
		_follow(_voices[i], dt, (i + _voice_turn) % (6 if _voices[i].player.playing else 18) == 0)


func _follow(v: Voice, dt: float, listen: bool) -> void:
	v._now = lerpf(v._now, v.level, 1.0 - exp(-9.0 * dt))
	if v._now < 0.004:
		if v.player.playing:
			v.player.stop()
		return
	# One that is about to start is traced first, or it would start where it was.
	var starting := not v.player.playing and v.gain + linear_to_db(v._now) - v._loss > FAINT - 3.0
	if listen or starting or v._heard == Vector3.INF:
		var h := hear(v.pos)
		v._heard = h.at
		v._loss = 20.0 * log(maxf(h.distance / UNIT, 0.5)) / log(10.0) + h.muffle * 12.0
		v._muffle = lerpf(v._muffle, h.muffle, 0.5) if v.player.playing else h.muffle
		if not v.player.playing:
			v.player.global_position = h.at
	# Out of earshot it waits. It has to be louder to start than to go on, so that
	# it does not dither at the edge.
	if v.gain + linear_to_db(v._now) - v._loss < FAINT - (6.0 if v.player.playing else 3.0):
		if v.player.playing:
			v.player.stop()
		return
	_place(v.player, v.player.global_position.lerp(v._heard, 1.0 - exp(-7.0 * dt)), v._muffle)
	# Each of these is a trip to the browser there, so only when it can be heard.
	var db := v.gain + linear_to_db(v._now) + trim - v._muffle * 12.0
	if absf(db - v.player.volume_db) > 0.1:
		v.player.volume_db = db
	var pitch := clampf(v.pitch, 0.1, 4.0)
	if absf(pitch - v.player.pitch_scale) > pitch * 0.003:
		v.player.pitch_scale = pitch
	if not v.player.playing:
		v.player.play(randf() * 6.0)


## Each space rings according to its size.
func _tune_room() -> void:
	var l := cave.layout
	var size := l.rooms[_ear_place.room].radius if _ear_place.room >= 0 else l.tunnels[_ear_place.tunnel].radius
	var big := clampf(inverse_lerp(2.0, 18.0, size), 0.0, 1.0)
	_reverb.room_size = lerpf(_reverb.room_size, lerpf(0.35, 0.97, sqrt(big)), 0.3)
	_reverb.damping = lerpf(_reverb.damping, lerpf(0.35, 0.72, big), 0.3)
	_reverb.predelay_msec = lerpf(8.0, 70.0, big)
	_reverb.wet = lerpf(_reverb.wet, lerpf(0.16, 0.42, sqrt(big)), 0.3)
	_reverb.dry = 0.85
	# Only the great spaces answer back.
	_echo.tap1_delay_ms = lerpf(90.0, 340.0, big)
	_echo.tap1_level_db = lerpf(-60.0, -15.0, clampf(big * 1.6 - 0.4, 0.0, 1.0))
	_echo.feedback_delay_ms = _echo.tap1_delay_ms * 1.37
	_echo.feedback_level_db = lerpf(-60.0, -18.0, big)
	_echo.feedback_lowpass = 1400.0
