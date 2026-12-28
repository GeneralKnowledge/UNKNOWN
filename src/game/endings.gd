class_name Endings
## The ways it can end, and which of them somebody has found. It is remembered
## from one visit to the next.

const FILE := "user://endings.cfg"
## What is said at the end of each.
const ALL := {
	"kneel": "It looks at you the way anybody looks at their own hands.",
	"leave": "At the top of the rope, somebody with your face is already climbing out.",
	"queue": "Somebody steps into the place where you were standing.",
	"ledge": "You weigh exactly as much as what came up.",
	"fire": "It is not hot. They were right about that.",
	"heart": "It was yours. It has been keeping you all this time.",
	"measured": "They hold you up against the drawing. It is the drawing that they correct.",
	"shift": "The bell goes. Your hands know what to do in the morning. So it is morning.",
	"tool": "The load is where it was wanted. Nobody says thank you to a pair of hands.",
	"stoppage": "It had been waiting for a part. It is going again, and you can feel it go.",
	"dispatch": "Everything was in order. Nobody could think where to send you.",
	"tent": "You lie down beside yourself, and one of you sleeps.",
	"mill": "All of you went in together. That was the quota.",
	"cage": "It was never locked. You pulled it to behind you.",
	"held": "They were not asking to be let out.",
	"heads": "You looked at the top one for a while before you knew it.",
	"niche": "The measurements were right. They had been taken before you came.",
	"ritual": "They had kept your place at the table. The work in front of it was yours.",
	"pattern": "From the middle of it you can see that you repeat.",
	"small": "It was never far. It was small, and now you are too large to go back.",
	"up": "You fell for a long time. It was up.",
	"copy": "You went home. Somebody is still on the table, being told that it worked.",
	"original": "It went home as you. Nobody there will ever know. You do.",
	"dark": "You let it be dark. It had been waiting to be asked.",
	"last": "The chair is still warm. There is a form in front of you with four questions on it, and room for a fifth. Somebody is waking up. You write.",
}

static var _found := {}
static var _read := false
static var counting := true    ## not while somebody is only testing, see Visits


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
	if not counting or found().has(key):
		return false
	_found[key] = true
	var f := ConfigFile.new()
	for k: String in _found:
		f.set_value("found", k, true)
	f.save(FILE)
	return true


static func tally() -> String:
	return "%d of %d endings" % [found().size(), ALL.size()]
