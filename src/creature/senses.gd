class_name Senses
## Things that can be perceived. Anyone may add; every creature listens.

class Sound:
	var pos: Vector3
	var loudness: float   ## metres at which it is just audible in the open
	var time: float

class Beam:
	var pos: Vector3
	var dir: Vector3
	var cos_angle: float
	var reach: float

static var noises: Array[Sound] = []
static var beams: Array[Beam] = []
static var food: PackedVector3Array = []    ## things lying about that can be eaten
static var now := 0.0
## The one who is being hunted. Null while observing.
static var prey_present := false
static var prey: Vector3


static func reset() -> void:
	noises.clear()
	beams.clear()
	food.clear()
	now = 0.0
	prey_present = false


static func tick(dt: float) -> void:
	now += dt
	while not noises.is_empty() and now - noises[0].time > 1.5:
		noises.pop_front()


static func make_noise(p: Vector3, loudness: float) -> void:
	var n := Sound.new()
	n.pos = p
	n.loudness = loudness
	n.time = now
	noises.append(n)


## How strongly p is lit by a torch, 0..1.
static func light_at(p: Vector3, cave: CaveField) -> float:
	var sum := 0.0
	for b in beams:
		var d := p - b.pos
		var l := d.length()
		if l > b.reach or l < 0.01 or d.dot(b.dir) / l < b.cos_angle:
			continue
		if cave.sees(b.pos, p):
			sum += 1.0 - l / b.reach
	return minf(sum, 1.0)
