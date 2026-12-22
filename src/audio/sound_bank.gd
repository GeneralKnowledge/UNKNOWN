class_name SoundBank
## The recordings that were never recorded. See tools/make_sounds.py.

const DIR := "res://assets/audio/"

static var _shots := {}
static var _loops := {}
static var _last := {}


## One of the variants of a sound, never the same one twice running.
static func shot(kind: String, far := false) -> AudioStream:
	var key := kind + ("_far" if far else "")
	if not _shots.has(key):
		var found: Array[AudioStream] = []
		while ResourceLoader.exists("%s%s_%d.ogg" % [DIR, key, found.size()]):
			found.append(load("%s%s_%d.ogg" % [DIR, key, found.size()]))
		_shots[key] = found
	var list: Array[AudioStream] = _shots[key]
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
