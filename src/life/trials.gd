class_name Trials
extends RefCounted
## Puts a body through something and measures what it does. The body is the real
## one, without its skin: same limbs, same footholds, same laws. Nothing is
## scored overall, because there is no such thing as the best animal.
##
##   var t := Trials.new(cfg, "climb")
##   while not t.advance(6000): await get_tree().process_frame
##   t.found   ->  {"climb": 143.0}

const DT := 1.0 / 60.0

## key: [what it is called, unit, 1 when more is the interesting end, question]
const MEASURES := {
	"speed": ["Speed", "m/s", 1, "Which gets along fastest?"],
	"steady": ["Steadiness", "%", 1, "Which keeps its weight over its feet?"],
	"quiet": ["Noise", "/m", -1, "Which moves most quietly?"],
	"climb": ["Steepest held", "°", 1, "Which climbs the steepest surface? 90 is a wall, 180 a ceiling."],
	"squeeze": ["Smallest gap", "m", -1, "Which gets through the smallest gap?"],
	"dark": ["Time to dark", "s", -1, "Which escapes soonest from bright light?"],
	"rough": ["Before a fall", "m", 1, "Which goes furthest over broken ground without falling?"],
	"turn": ["Turning back", "s", -1, "Which comes about soonest?"],
}
## trial: [title, what it measures, seconds]
const LIST := {
	"walk": ["Walk", ["speed", "steady", "quiet"], 9.0],
	"climb": ["Climb", ["climb"], 26.0],
	"squeeze": ["Squeeze", ["squeeze"], 34.0],
	"rough": ["Broken ground", ["rough"], 34.0],
	"dark": ["Bright light", ["dark"], 12.0],
	"turn": ["Turn back", ["turn"], 14.0],
}

static var _grounds := {}

var kind := ""
var found := {}
var done := false
var body: Creature

var _cave: CaveField
var _clock := 0.0
var _limit := 0.0
var _noise := 0.0
var _way := 0.0
var _level := 0.0
var _count := 0
var _last := Vector3.ZERO
var _from := Vector3.ZERO
var _best := 0.0
var _phase := 0
var _dark_for := 0.0
var _beam: Senses.Beam
var _rng := RandomNumberGenerator.new()


static func ground(kind: String) -> CaveField:
	var which: String = {"climb": "bowl", "squeeze": "slots", "rough": "rubble"}.get(kind, "hall")
	if not _grounds.has(which):
		_grounds[which] = CaveField.create({"bowl": Vivarium.bowl, "slots": Vivarium.slots, "rubble": Vivarium.rubble, "hall": Vivarium.hall}[which].call())
	return _grounds[which]


static func say(key: String, v: Variant) -> String:
	if v == null:
		return "not tried"
	var m: Array = MEASURES[key]
	if key == "squeeze" and v > 3.0:
		return "none"
	if key == "dark" and v >= LIST.dark[2]:
		return "never"
	if key == "turn" and v >= LIST.turn[2]:
		return "never"
	if key in ["steady", "climb"]:
		return "%d%s" % [roundi(v), m[1]]
	return "%.*f %s" % [2 if key == "squeeze" else 1, v, m[1]]


func _init(cfg: CreatureConfig, p_kind: String) -> void:
	kind = p_kind
	_limit = LIST[kind][2]
	_cave = ground(kind)
	_rng.seed = 7
	var kept := _borrow()
	var at := Vector3(0, 1.2, 0)
	var small: CreatureConfig = cfg.duplicate()
	small.limb_edits = cfg.limb_edits.duplicate(true)
	if kind in ["walk", "turn"]:
		at = Vector3(-14.0 if kind == "walk" else 0.0, 1.2, 0)
	elif kind == "dark":
		at = Vector3(-7, 1.2, 0)
	body = Creature.spawn(small, _cave, at, true)
	body.stepped.connect(func(_p: Vector3, w: float) -> void: _noise += w * _heft())
	body.struck.connect(func(_p: Vector3, f: float) -> void: _noise += f * 2.0)
	# Let it find its feet.
	body.mind.command(body.centre())
	for _i in 40:
		Senses.tick(DT)
		body.advance(DT)
	_noise = 0.0
	_from = body.centre()
	_last = _from
	match kind:
		"walk": body.mind.command(Vector3(24, 1, 0))
		"turn": body.mind.command(Vector3(8, 1, 0))
		"squeeze", "rough": body.mind.command(Vector3(40, 0.8, 0))
		"climb":
			if body is HubPlan:
				(body as HubPlan).climb_will = 1.0
			body.mind.command(Vector3(5, 2, 0))
		"dark":
			body.mind.release()
			_beam = Senses.Beam.new()
			# From above, so that it can be got out of.
			_beam.pos = body.centre() + Vector3(-1.5, 8.0, 0)
			_beam.dir = _beam.pos.direction_to(body.centre())
			_beam.cos_angle = cos(deg_to_rad(20.0))
			_beam.reach = 26.0
	_give_back(kept)


## How hard one foot comes down, given what is on top of it.
func _heft() -> float:
	var c := body.cfg
	var weight := pow(c.body_size, 3.0) * c.density + c.limb_count * 0.025
	return pow(maxf(weight / maxf(c.limb_count, 1.0), 0.002) * 30.0, 0.6) * clampf(0.3 / c.step_time, 0.4, 2.5) * (0.6 + c.step_height)


## Work for so many microseconds. True when there is a result.
func advance(budget: int) -> bool:
	if done:
		return true
	var until := Time.get_ticks_usec() + budget
	var kept := _borrow()
	while not done and Time.get_ticks_usec() < until:
		for _k in 6:
			if not done:
				_step()
	_give_back(kept)
	if done:
		body.free()
		body = null
	return done


func cancel() -> void:
	if body:
		body.free()
		body = null
	done = true


# The senses are shared by everything alive. A trial has its own while it runs.
func _borrow() -> Array:
	var kept := [Senses.noises, Senses.beams, Senses.now, Senses.prey_present, Senses.food]
	Senses.noises = []
	Senses.beams = []
	Senses.food = PackedVector3Array()
	Senses.prey_present = false
	Senses.now = _clock
	return kept


func _give_back(kept: Array) -> void:
	Senses.noises = kept[0]
	Senses.beams = kept[1]
	Senses.now = kept[2]
	Senses.prey_present = kept[3]
	Senses.food = kept[4]


static func _straight(to: Vector3) -> CaveLayout.Route:
	var r := CaveLayout.Route.new()
	r.points = PackedVector3Array([to])
	r.rooms = PackedInt32Array([-1])
	return r


## Times it has lost its footing, whatever that means for this body.
static func mishaps(c: Creature) -> int:
	if c is HubPlan:
		return c.falls
	if c is MassPlan:
		return c.impacts
	if c is SpinePlan:
		return c.jams
	return 0


func _step() -> void:
	if _beam:
		Senses.beams.append(_beam)
	if kind == "climb":
		# Always a little further round.
		var c := body.eye() if body is SpinePlan else body.centre()
		var a := atan2(c.x, 7.0 - c.y) + 0.8
		body.mind.goal = Vector3(sin(a) * 6.6, 7.0 - cos(a) * 6.6, 0)
		body.mind.attention = body.mind.goal
		body.mind.drive = 1.0
		body.nav.adopt(_straight(body.mind.goal), body.mind.goal)
	elif kind == "walk":
		# Straight down the middle, not by way of anywhere.
		body.nav.adopt(_straight(body.mind.goal), body.mind.goal)
	Senses.tick(DT)
	body.advance(DT)
	Senses.beams.clear()
	_clock += DT
	_count += 1
	var at := body.eye() if body is SpinePlan else body.centre()
	if not at.is_finite():
		found = {}
		done = true
		return
	_way += Vector2(at.x - _last.x, at.z - _last.z).length()
	_last = at
	var over := _clock >= _limit
	match kind:
		"walk":
			_level += _poise()
			if over or at.x > 20.0:
				var gone := maxf(at.distance_to(_from), 0.0)
				found = {"speed": gone / _clock, "steady": 100.0 * _level / _count, "quiet": _noise / maxf(gone, 0.5)}
				done = true
		"climb":
			var s := _cave.probe(at)
			var held := not (body is HubPlan and (body as HubPlan).falling) and s.w < body.cfg.ride_height + body.cfg.body_size + 0.4
			if held:
				_best = maxf(_best, rad_to_deg(acos(clampf(s.y, -1.0, 1.0))))
			if over or _best > 172.0:
				found = {"climb": _best}
				done = true
		"squeeze":
			# The whole of it has to be through, not just the front.
			var back := at.x - (body.cfg.body_size * 0.5)
			if over or back > 6.0 + 4.2 * Vivarium.GAPS.size():
				var least := 9.0
				for i in Vivarium.GAPS.size():
					if back > 6.0 + i * 4.2 + 0.6:
						least = Vivarium.GAPS[i] * 2.0
				found = {"squeeze": least}
				done = true
		"rough":
			_best = maxf(_best, at.x - _from.x)
			if over or mishaps(body) > _phase or _best > 38.0:
				found = {"rough": _best}
				done = true
		"dark":
			var lit := false
			Senses.beams.append(_beam)
			lit = Senses.light_at(body.eye(), _cave) > 0.05
			Senses.beams.clear()
			_dark_for = 0.0 if lit else _dark_for + DT
			if over or _dark_for > 1.0:
				found = {"dark": _limit if over else _clock - 1.0}
				done = true
		"turn":
			if _phase == 0 and (at.x - _from.x > 3.0 or _clock > 6.0):
				_phase = 1
				_best = _clock
				_from = at
				body.mind.command(Vector3(-20, 1, 0))
				body.nav.invalidate()
			elif _phase == 1 and at.x < _from.x - 1.0:
				found = {"turn": _clock - _best}
				done = true
			if over and not done:
				found = {"turn": _limit}
				done = true


## 1 = weight squarely over its feet and the body level.
func _poise() -> float:
	if body is HubPlan:
		var h := body as HubPlan
		return 0.0 if h.falling else clampf(h.balance, 0.0, 1.0)
	if body is SpinePlan:
		return clampf((body as SpinePlan).progress, 0.0, 1.0)
	if body is MassPlan:
		return 1.0 - (body as MassPlan).disorder
	return 1.0


# --- Learning to walk ------------------------------------------------------------------------------

## A changed body does not know how to use itself. It tries small changes to
## how it steps, keeps what gets it along without falling, and that is all.
class Practice:
	extends RefCounted
	const TRIES := 14
	var organism: Organism
	var done := false
	var tries := 0
	var before := {}
	var after := {}
	var _best: CreatureConfig
	var _score := -INF
	var _now: CreatureConfig
	var _trial: Trials
	var _start: Dictionary
	var _r := RandomNumberGenerator.new()

	func _init(o: Organism) -> void:
		organism = o
		_start = o.genes.duplicate(true)
		_best = o.express()
		_now = _best
		_r.seed = hash(o.id)
		done = _best.plan in [CreatureConfig.Plan.GRAFT, CreatureConfig.Plan.MASS, CreatureConfig.Plan.BURROW]

	func advance(budget: int) -> bool:
		if done:
			return true
		if _trial == null:
			_trial = Trials.new(_now, "walk")
		if not _trial.advance(budget):
			return false
		var f := _trial.found
		_trial = null
		var score: float = -1.0
		if not f.is_empty():
			score = f.speed * (0.35 + f.steady / 100.0)
		if tries == 0:
			before = f
		if score > _score * 1.02 or tries == 0:
			_score = score
			_best = _now
			after = f
		tries += 1
		if tries > TRIES:
			_finish()
			return true
		_now = _try()
		return false

	func cancel() -> void:
		if _trial:
			_trial.cancel()
		done = true

	func _try() -> CreatureConfig:
		var c: CreatureConfig = _best.duplicate()
		c.limb_edits = _best.limb_edits
		var wide := lerpf(0.30, 0.10, float(tries) / TRIES)
		if tries % 4 == 1:
			c.gait = ((c.gait + 1 + _r.randi() % 3) % 4) as CreatureConfig.Gait
		else:
			c.ride_height = clampf(c.ride_height * exp(_r.randfn() * wide), 0.12, 3.0)
			c.step_time = clampf(c.step_time * exp(_r.randfn() * wide), 0.1, 1.0)
			c.step_height = clampf(c.step_height * exp(_r.randfn() * wide), 0.05, 1.5)
		return c

	func _finish() -> void:
		done = true
		for t: String in ["gait", "ride_height", "step_time", "step_height"]:
			var v: Variant = _best.get(t)
			organism.genes[t] = snappedf(v, 0.01) if v is float else v
		# Written back through the same door as everything else.
		organism.genes = Organism.read(organism.express())
		var changes := Organism.compare(_start, organism.genes)
		var how := "no better way than its own"
		if not changes.is_empty() and not before.is_empty() and not after.is_empty():
			how = "%.2f to %.2f m/s, steadiness %d%% to %d%%" % [before.speed, after.speed, roundi(before.steady), roundi(after.steady)]
		organism.note("Practised walking: " + how, changes)
