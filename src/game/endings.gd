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
	"mill": "All of you went in together. That was the idea.",
	"cage": "It was never locked. You pulled it to behind you.",
	"held": "They were not asking to be let out.",
	"heads": "You looked at the top one for a while before you knew it.",
	"nails": "There were four nails left over. Somebody had counted.",
	"niche": "There was a place left for you in the wall. It fits.",
	"round": "You have been walking past yourself.",
	"ritual": "They had kept your place. It was still warm.",
	"pattern": "From the middle of it you can see that you repeat.",
	"small": "It was never far. It was small, and now you are too large to go back.",
	"up": "You fell for a long time. It was up.",
	"copy": "You went home. Somebody is still on the table, being told that it worked.",
	"original": "It went home as you. Nobody there will ever know. You do.",
	"dark": "You let it be dark. It had been waiting to be asked.",
	"last": "You climb out. The paper is blank, and the pen is in your hand. IF THIS IS YOUR ROOM, you write.",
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
