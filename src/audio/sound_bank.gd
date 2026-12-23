class_name SoundBank
## The recordings that were never recorded. See tools/make_sounds.py.
## What is heard all the time is kept in a form that starts at once: tools/quicken.gd.

const DIR := "res://assets/audio/"
## Everything a body or the cave can do without warning, the commonest first.
const SOON := ["boot", "boot_wet", "drip", "tap", "palm", "claw", "peel", "scrape", "splash", "squelch",
		"creak", "crack", "thud", "pebbles", "spark", "switch", "inhale", "exhale", "voice", "scream"]

static var _shots := {}
static var _loops := {}
static var _last := {}
static var _waiting: Array = []
static var _asked := 0


## Reads one more sound in. The first time a sound is heard it has to be unpacked,
## and it should not be the scream that makes the picture stop. False when done.
static func get_one_ready() -> bool:
	if _waiting.is_empty():
		if _asked >= SOON.size() * 2:
			return false
		var kind: String = SOON[_asked % SOON.size()]
		_waiting = _variants(kind + ("_far" if _asked >= SOON.size() else "")).duplicate()
		_asked += 1
		return true
	var s: AudioStream = _waiting.pop_back()
	if OS.has_feature("web") and not AudioServer.is_stream_registered_as_sample(s):
		AudioServer.register_stream_as_sample(s)
	return true


static func _variants(key: String) -> Array[AudioStream]:
	if not _shots.has(key):
		var found: Array[AudioStream] = []
		for form: String in ["%squick/%s_%d.res", "%s%s_%d.ogg"]:
			while ResourceLoader.exists(form % [DIR, key, found.size()]):
				found.append(load(form % [DIR, key, found.size()]))
		_shots[key] = found
	return _shots[key]


## One of the variants of a sound, never the same one twice running.
static func shot(kind: String, far := false) -> AudioStream:
	var key := kind + ("_far" if far else "")
	var list := _variants(key)
	if list.is_empty():
		return shot(kind) if far else null
	var i := randi() % list.size()
	if list.size() > 1 and i == _last.get(key, -1):
		i = (i + 1) % list.size()
	_last[key] = i
	return list[i]


static func loop(kind: String) -> AudioStream:
	if not _loops.has(kind):
		var s: AudioStreamOggVorbis = load(DIR + "loop_%s.ogg" % kind)
		s.loop = true
		_loops[kind] = s
	return _loops[kind]
