class_name SoundBank
## The recordings that were never recorded. See tools/make_sounds.py.
## What is heard all the time is kept in a form that starts at once: tools/quicken.gd.

const DIR := "res://assets/audio/"
## Everything a body or the cave can do without warning, the commonest first.
const SOON := ["boot", "boot_wet", "drip", "tap", "palm", "claw", "peel", "scrape", "splash", "squelch",
		"creak", "crack", "thud", "pebbles", "spark", "switch", "inhale", "exhale", "gasp", "sigh", "voice", "scream"]

static var _shots := {}
static var _loops := {}
static var _last := {}
static var _files := {}
static var _asked := 0
static var _nth := 0


## Reads one more sound in. The first time a sound is heard it has to be unpacked,
## and it should not be the scream that makes the picture stop. False when done.
static func get_one_ready() -> bool:
	if _asked >= SOON.size() * 2:
		return false
	var key: String = SOON[_asked % SOON.size()] + ("_far" if _asked >= SOON.size() else "")
	var s := _read(key, _nth)
	if s == null:
		_asked += 1
		_nth = 0
		return true
	_nth += 1
	if OS.has_feature("web") and not AudioServer.is_stream_registered_as_sample(s):
		AudioServer.register_stream_as_sample(s)
	return true


## Starts these together. A browser unpacks a whole recording before its first
## note, so there that is done one at a time, with a picture in between.
static func sing(who: Array) -> void:
	if OS.has_feature("web"):
		for a: Node in who:
			if not AudioServer.is_stream_registered_as_sample(a.stream):
				AudioServer.register_stream_as_sample(a.stream)
				await a.get_tree().process_frame
				if not is_instance_valid(who[0]) or not who[0].is_inside_tree():
					return
	for a: Node in who:
		a.play()


static func _read(key: String, i: int) -> AudioStream:
	var name := "%s_%d" % [key, i]
	if not _files.has(name):
		_files[name] = null
		for form: String in ["%squick/%s.res", "%s%s.ogg"]:
			if ResourceLoader.exists(form % [DIR, name]):
				_files[name] = load(form % [DIR, name])
				break
	return _files[name]


static func _variants(key: String) -> Array[AudioStream]:
	if not _shots.has(key):
		var found: Array[AudioStream] = []
		while _read(key, found.size()):
			found.append(_read(key, found.size()))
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
