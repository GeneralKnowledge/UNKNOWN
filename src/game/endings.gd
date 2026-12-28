class_name Endings
## The ways it can end, and which of them somebody has found. It is remembered
## from one visit to the next.

const FILE := "user://endings.cfg"
## What is said at the end of each.
const ALL := {
	"kneel": "It gets you right the first time.",
	"leave": "At the top of the rope, somebody with your face is already climbing out.",
	"queue": "Somebody steps into the place where you were standing.",
	"ledge": "You have not landed yet.",
	"fire": "It is not hot. They were right about that.",
	"heart": "It was yours. It has been keeping you all this time.",
	"red": "They have made room for you on the red side. They always had.",
	"blue": "They have made room for you on the blue side. They always had.",
	"tent": "You lie down beside yourself, and one of you sleeps.",
	"company": "They only wanted to sit with you.",
}

static var _found := {}
static var _read := false


static func found() -> Dictionary:
	if not _read:
		_read = true
		var f := ConfigFile.new()
		if f.load(FILE) == OK:
			for key: String in f.get_section_keys("found") if f.has_section("found") else PackedStringArray():
				if ALL.has(key):
					_found[key] = true
	return _found


## True the first time.
static func reach(key: String) -> bool:
	if found().has(key):
		return false
	_found[key] = true
	var f := ConfigFile.new()
	for k: String in _found:
		f.set_value("found", k, true)
	f.save(FILE)
	return true


static func tally() -> String:
	return "%d of %d endings" % [found().size(), ALL.size()]
