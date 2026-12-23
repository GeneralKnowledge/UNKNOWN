class_name Life
## Who is about. Everything that lives here can be noticed by everything else,
## including the player, and each kind makes of it what it will.

class Being:
	var kind: String
	var pos: Vector3
	var size: float           ## what it would be like to be stood on by it
	var who: Object

class Tremor:
	var pos: Vector3
	var force: float
	var time: float

static var beings: Array[Being] = []
static var tremors: Array[Tremor] = []
## The singing comes in tides. Everything that lives here stops for one.
static var swell := 0.0
static var singing := Vector3.ZERO    ## the way it seems to come from


static func reset() -> void:
	beings.clear()
	tremors.clear()
	swell = 0.0


static func note(kind: String, pos: Vector3, size: float, who: Object) -> void:
	var b := Being.new()
	b.kind = kind
	b.pos = pos
	b.size = size
	b.who = who
	beings.append(b)


## Something very heavy moved.
static func shake(p: Vector3, force: float) -> void:
	var t := Tremor.new()
	t.pos = p
	t.force = force
	t.time = Senses.now
	tremors.append(t)
	if tremors.size() > 6:
		tremors.pop_front()


## The nearest thing bigger than `than` within reach of p.
static func bigger(p: Vector3, reach: float, than: float, me: Object = null) -> Being:
	var best: Being = null
	var d := reach
	for b in beings:
		if b.size <= than or b.who == me:
			continue
		var s := b.pos.distance_to(p) - minf(b.size, 2.0) * 0.5
		if s < d:
			d = s
			best = b
	return best


static func shaken(p: Vector3, within := 1.0) -> Tremor:
	for t in tremors:
		if Senses.now - t.time < within and t.pos.distance_to(p) < t.force:
			return t
	return null
