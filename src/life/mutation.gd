class_name Mutation
## Changes that can happen to a body. Each works on the blueprint, never on the
## animal: what the change does to the way it moves is found out by growing it.
##
## Nothing here is checked for being a good idea.

const H := CreatureConfig.Plan.HUB
const M := CreatureConfig.Plan.MASS
const S := CreatureConfig.Plan.SPINE
const G := CreatureConfig.Plan.GRAFT
const U := CreatureConfig.Plan.UPRIGHT
const B := CreatureConfig.Plan.BURROW
const ANY := [M, S, H, G, U, B]
const GROUPS := ["Anatomical", "Physical", "Sensory", "Behavioural"]

## name: [group, body plans it can happen to]
const LIST := {
	"Another pair of legs": ["Anatomical", [M, S, H, G]],
	"Another pair of arms": ["Anatomical", ANY],
	"Lose a pair of limbs": ["Anatomical", ANY],
	"Lose one limb": ["Anatomical", ANY],
	"Lengthen one limb": ["Anatomical", ANY],
	"Shorten one limb": ["Anatomical", ANY],
	"Longer front limbs": ["Anatomical", ANY],
	"Longer limbs all round": ["Anatomical", ANY],
	"Move a joint": ["Anatomical", ANY],
	"Turn a joint backwards": ["Anatomical", ANY],
	"An extra joint in every limb": ["Anatomical", ANY],
	"An extra joint in one limb": ["Anatomical", [M, S, H]],
	"Another head": ["Anatomical", [M, S, H, G]],
	"Grow a tail": ["Anatomical", [M, S, H, U, B]],
	"Longer tail": ["Anatomical", [M, S, H, U, B]],
	"Narrower body": ["Anatomical", ANY],
	"Broader body": ["Anatomical", ANY],
	"Split the body into segments": ["Anatomical", [S, H]],
	"One side larger than the other": ["Anatomical", ANY],
	"Less symmetrical": ["Anatomical", ANY],
	"Larger all over": ["Physical", ANY],
	"Smaller all over": ["Physical", ANY],
	"Heavier": ["Physical", [H]],
	"Lighter": ["Physical", [H]],
	"More flexible": ["Physical", ANY],
	"Stiffer": ["Physical", ANY],
	"Stiffer joints": ["Physical", ANY],
	"Stronger limbs": ["Physical", [H]],
	"Weaker limbs": ["Physical", [H]],
	"One limb carries more": ["Physical", [M, H]],
	"Better grip": ["Physical", [M, S, H]],
	"More eyes": ["Sensory", ANY],
	"Eyes close over, feels vibration": ["Sensory", ANY],
	"Feelers": ["Sensory", ANY],
	"Drawn to light": ["Sensory", ANY],
	"Flees from light": ["Sensory", ANY],
	"Sharper hearing": ["Sensory", ANY],
	"More curious": ["Behavioural", ANY],
	"More fearful": ["Behavioural", ANY],
	"More territorial": ["Behavioural", ANY],
	"More social": ["Behavioural", ANY],
	"Prefers ceilings": ["Behavioural", [S, H]],
	"Prefers the floor": ["Behavioural", [S, H]],
	"Becomes nocturnal": ["Behavioural", ANY],
	"Takes to hiding": ["Behavioural", ANY],
	"Takes to hunting": ["Behavioural", ANY],
	"Takes to scavenging": ["Behavioural", ANY],
}


static func possible(plan: int, group := "") -> PackedStringArray:
	var out := PackedStringArray()
	for m: String in LIST:
		if plan in LIST[m][1] and (group == "" or LIST[m][0] == group):
			out.append(m)
	return out


## Returns the mutated child, or null if there was nothing left to change.
static func apply(o: Organism, what: String, rng: RandomNumberGenerator) -> Organism:
	var c := o.child("mutated")
	return c if add(c, what, rng) else null


## Several at once, for a generation. `locked` holds kinds and traits to leave alone.
static func wander(o: Organism, rng: RandomNumberGenerator, count := 2, locked := {}, drift := 0.08) -> Organism:
	return vary(o.child("mutated"), rng, count, locked, drift)


## The same, done to this record itself.
static func vary(c: Organism, rng: RandomNumberGenerator, count := 2, locked := {}, drift := 0.08) -> Organism:
	var tries := 0
	while count > 0 and tries < 30:
		tries += 1
		var options := possible(c.genes.get("plan", H))
		var what := options[rng.randi_range(0, options.size() - 1)]
		if _touches_locked(what, locked):
			continue
		var was := c.genes.duplicate(true)
		if not add(c, what, rng):
			continue
		if _broke_lock(was, c.genes, locked):
			c.genes = was
			c.history.pop_back()
			continue
		count -= 1
	if drift > 0.0:
		_drift(c, rng, drift, locked)
	return c


static func _touches_locked(what: String, locked: Dictionary) -> bool:
	return LIST[what][0] in ["Anatomical", "Physical"] and locked.has("Anatomy") \
			or LIST[what][0] in ["Sensory", "Behavioural"] and locked.has("Behaviour")


static func _broke_lock(a: Dictionary, b: Dictionary, locked: Dictionary) -> bool:
	for ch: Dictionary in Organism.compare(a, b):
		var spec: Variant = CreatureConfig.SPECS.get(ch.trait)
		if locked.has(ch.trait) or ch.trait.begins_with("limb ") and locked.has("limb_edits") \
				or spec != null and locked.has(Organism.KIND_OF[spec[1]]):
			return true
	return false


## The small differences that nobody asked for.
static func _drift(o: Organism, rng: RandomNumberGenerator, amount: float, locked: Dictionary) -> void:
	var cfg := o.express()
	var was := o.genes
	for k: String in CreatureConfig.SPECS:
		var s: Array = CreatureConfig.SPECS[k]
		if s[4] == 1 or cfg.plan not in s[5] or locked.has(k) or locked.has(Organism.KIND_OF.get(s[1], "")) or rng.randf() > 0.35:
			continue
		var v := float(cfg.get(k)) * (1.0 + rng.randfn() * amount)
		cfg.set(k, clampf(snappedf(v, s[4]), minf(s[2], cfg.get(k)), maxf(s[3], cfg.get(k))))
	o.genes = Organism.read(cfg)
	var changes := Organism.compare(was, o.genes)
	if not changes.is_empty():
		o.note("Small differences", changes)


## Do it to this record itself, and write down exactly what changed.
static func add(o: Organism, what: String, rng: RandomNumberGenerator) -> bool:
	var cfg := o.express()
	if cfg.plan not in LIST[what][1]:
		return false
	_do(cfg, what, rng)
	var after := Organism.read(cfg)
	var changes := Organism.compare(o.genes, after)
	if changes.is_empty():
		return false
	o.genes = after
	o.note(what, changes)
	return true


static func _limit(cfg: CreatureConfig, t: String, v: float) -> void:
	var s: Array = CreatureConfig.SPECS[t]
	v = clampf(snappedf(v, s[4]), s[2], s[3])
	cfg.set(t, int(v) if cfg.get(t) is int else v)


static func _times(cfg: CreatureConfig, t: String, by: float) -> void:
	_limit(cfg, t, float(cfg.get(t)) * by)


static func _plus(cfg: CreatureConfig, t: String, by: float) -> void:
	_limit(cfg, t, float(cfg.get(t)) + by)


static func _limb(cfg: CreatureConfig, i: int) -> Dictionary:
	if not cfg.limb_edits.has(i):
		cfg.limb_edits[i] = {}
	return cfg.limb_edits[i]


static func _some_limb(cfg: CreatureConfig, rng: RandomNumberGenerator) -> int:
	return rng.randi_range(0, maxi(cfg.limb_count - 1, 0))


static func _least(cfg: CreatureConfig) -> int:
	return {H: 3, M: 0, S: 8, G: 2, U: 2, B: 2}[cfg.plan]


static func _do(cfg: CreatureConfig, what: String, rng: RandomNumberGenerator) -> void:
	var edits := cfg.limb_edits.duplicate(true)
	cfg.limb_edits = edits
	match what:
		"Another pair of legs", "Another pair of arms":
			# New limbs come last, so every limb it had stays the one it was.
			var arms := what.ends_with("arms")
			var from := cfg.limb_count
			_plus(cfg, "limb_count", 2)
			for i in range(from, cfg.limb_count):
				_limb(cfg, i).arm = arms
		"Lose a pair of limbs", "Lose one limb":
			var gone := 2 if what == "Lose a pair of limbs" else 1
			if cfg.limb_count - gone >= _least(cfg):
				for _k in gone:
					_remove_limb(cfg, _some_limb(cfg, rng) if cfg.plan in [H, M] else cfg.limb_count - 1)
		"Lengthen one limb":
			var e := _limb(cfg, _some_limb(cfg, rng))
			e.length = snappedf(clampf(e.get("length", 1.0) * rng.randf_range(1.25, 1.7), 0.3, 2.6), 0.01)
		"Shorten one limb":
			var e := _limb(cfg, _some_limb(cfg, rng))
			e.length = snappedf(clampf(e.get("length", 1.0) * rng.randf_range(0.5, 0.75), 0.3, 2.6), 0.01)
		"Longer front limbs":
			for i in _front(cfg):
				var e := _limb(cfg, i)
				e.length = snappedf(clampf(e.get("length", 1.0) * 1.3, 0.3, 2.6), 0.01)
		"Longer limbs all round":
			_times(cfg, "limb_length", 1.18)
			_times(cfg, "ride_height", 1.1)
			_times(cfg, "step_height", 1.1)
		"Move a joint":
			var e := _limb(cfg, _some_limb(cfg, rng))
			e.knee = snappedf(clampf(e.get("knee", 0.0) + rng.randf_range(0.3, 0.55) * (1.0 if rng.randf() < 0.5 else -1.0), -0.7, 0.7), 0.01)
		"Turn a joint backwards":
			var e := _limb(cfg, _some_limb(cfg, rng))
			e.bend = -e.get("bend", 1.0)
		"An extra joint in every limb":
			_plus(cfg, "limb_joints", 1)
		"An extra joint in one limb":
			var e := _limb(cfg, _some_limb(cfg, rng))
			e.joints = mini(int(e.get("joints", cfg.limb_joints)) + 1, 5)
		"Another head":
			_plus(cfg, "face_count", 1)
		"Grow a tail":
			_plus(cfg, "tails", 1)
		"Longer tail":
			cfg.tails = maxi(cfg.tails, 1)
			_times(cfg, "tail_length", 1.4)
		"Narrower body":
			_times(cfg, "body_size", 0.78)
		"Broader body":
			_times(cfg, "body_size", 1.28)
		"Split the body into segments":
			_split(cfg)
		"One side larger than the other":
			var s := 0 if rng.randf() < 0.5 else 1
			for i in cfg.limb_count:
				if i % 2 == s:
					var e := _limb(cfg, i)
					e.length = snappedf(clampf(e.get("length", 1.0) * 1.22, 0.3, 2.6), 0.01)
					e.girth = snappedf(clampf(e.get("girth", 1.0) * 1.15, 0.4, 2.2), 0.01)
		"Less symmetrical":
			_plus(cfg, "asymmetry", 0.3)
			_plus(cfg, "limb_variation", 0.2)
		"Larger all over": _scale(cfg, 1.25)
		"Smaller all over": _scale(cfg, 0.8)
		"Heavier": _times(cfg, "density", 1.5)
		"Lighter": _times(cfg, "density", 0.66)
		"More flexible": _plus(cfg, "flexibility", 0.18)
		"Stiffer": _plus(cfg, "flexibility", -0.18)
		"Stiffer joints": _plus(cfg, "joint_range", -0.12)
		"Stronger limbs": _times(cfg, "strength", 1.4)
		"Weaker limbs": _times(cfg, "strength", 0.7)
		"One limb carries more":
			var e := _limb(cfg, _some_limb(cfg, rng))
			e.girth = snappedf(clampf(e.get("girth", 1.0) * 1.45, 0.4, 2.2), 0.01)
		"Better grip": _times(cfg, "grip", 1.35)
		"More eyes": _plus(cfg, "eyes", rng.randi_range(3, 9))
		"Eyes close over, feels vibration":
			cfg.sealed = 1
			cfg.eyes = 0
			_plus(cfg, "vibration", 0.8)
			_plus(cfg, "hearing", 0.3)
		"Feelers": _plus(cfg, "feelers", 2)
		"Drawn to light": _plus(cfg, "light_response", 0.5)
		"Flees from light": _plus(cfg, "light_response", -0.5)
		"Sharper hearing": _plus(cfg, "hearing", 0.4)
		"More curious":
			_plus(cfg, "nosiness", 0.3)
			_plus(cfg, "curiosity", 0.2)
			_live_by_wits(cfg)
		"More fearful":
			_plus(cfg, "fear", 0.3)
			_live_by_wits(cfg)
		"More territorial":
			_plus(cfg, "territorial", 0.35)
			_live_by_wits(cfg)
		"More social": _plus(cfg, "social", 0.3)
		"Prefers ceilings": _plus(cfg, "climbing", 0.4)
		"Prefers the floor": _plus(cfg, "climbing", -0.4)
		"Becomes nocturnal": _plus(cfg, "nocturnal", 0.6)
		"Takes to hiding": cfg.habit = CreatureConfig.Habit.HIDING
		"Takes to hunting": cfg.habit = CreatureConfig.Habit.HUNTING
		"Takes to scavenging": cfg.habit = CreatureConfig.Habit.SCAVENGING


## Temperament only counts for something that weighs up what it meets.
static func _live_by_wits(cfg: CreatureConfig) -> void:
	if cfg.habit == CreatureConfig.Habit.NONE:
		cfg.habit = CreatureConfig.Habit.SCAVENGING


static func _remove_limb(cfg: CreatureConfig, gone: int) -> void:
	# The last one takes the place of the one that is lost.
	var last := cfg.limb_count - 1
	if cfg.limb_edits.has(last):
		cfg.limb_edits[gone] = cfg.limb_edits[last]
		cfg.limb_edits.erase(last)
	else:
		cfg.limb_edits.erase(gone)
	cfg.limb_count -= 1


## Limbs nearest the leading end.
static func _front(cfg: CreatureConfig) -> PackedInt32Array:
	var out := PackedInt32Array()
	if cfg.plan == U:
		out = PackedInt32Array([2, 3])
	elif cfg.plan == H:
		# Those whose place on the body is forward of the middle.
		var cave := CaveField.create(Vivarium.bowl())
		var body := Creature.spawn(cfg, cave, Vector3(0, 1, 0), true) as HubPlan
		var order := range(cfg.limb_count)
		order.sort_custom(func(a: int, b: int) -> bool: return body._splay[a].z < body._splay[b].z)
		for i: int in order.slice(0, maxi(2, cfg.limb_count / 4)):
			out.append(i)
		body.free()
	else:
		for i in clampi(cfg.limb_count / 8, 2, 8):
			out.append(i)
	return out


static func _scale(cfg: CreatureConfig, by: float) -> void:
	for t: String in ["body_size", "limb_length", "limb_thickness", "ride_height", "step_height"]:
		_times(cfg, t, by)
	if cfg.plan == S:
		_times(cfg, "body_length", by)
	# Longer legs swing more slowly.
	_times(cfg, "step_time", sqrt(by))


## A spine gets more, shorter segments. A single body comes apart into a short
## one, and has to learn to follow its own front.
static func _split(cfg: CreatureConfig) -> void:
	if cfg.plan == S:
		_times(cfg, "segments", 1.3)
		_plus(cfg, "flexibility", 0.05)
		return
	var pairs := maxi(ceili(cfg.limb_count / 2.0), 3)
	cfg.plan = S
	cfg.segments = clampi(pairs + 1, 6, 30)
	cfg.body_length = maxf(cfg.segments * 0.55, 3.0)
	cfg.body_size = clampf(cfg.body_size * 0.62, 0.3, 0.6)
	cfg.limb_count = maxi(pairs, cfg.segments - 1) * 2
	cfg.ride_height = clampf(cfg.ride_height, 0.3, cfg.limb_length * 0.55)
	cfg.gait = CreatureConfig.Gait.WAVE
	cfg.flexibility = maxf(cfg.flexibility, 0.45)
	cfg.grip = clampf(cfg.grip, 1.0, 3.0)
	cfg.limb_edits.clear()


# --- Randomising by kind --------------------------------------------------------------------------

## New dice for one side of an organism, or all of it. Locked traits stay.
static func reroll(o: Organism, kind: String, rng: RandomNumberGenerator, locked := {}) -> Organism:
	var c := o.child("grown")
	var cfg := c.express()
	var fresh := CreatureConfig.random(rng.randi() % 1000000)
	var kinds := Organism.KINDS if kind == "Everything" else [kind]
	var was := c.genes
	if kind == "Everything" and not (locked.has("plan") or locked.has("Anatomy")):
		var plan := [H, H, H, S, M, U][rng.randi_range(0, 5)] as int
		while fresh.plan != plan and plan != U:
			fresh = CreatureConfig.random(rng.randi() % 1000000)
		if plan == U:
			fresh = CreatureConfig.upright().sibling(rng.randi() % 1000000)
		cfg.plan = plan as CreatureConfig.Plan
	else:
		while fresh.plan != cfg.plan and cfg.plan in [H, S, M]:
			fresh = CreatureConfig.random(rng.randi() % 1000000)
	for k: String in kinds:
		if locked.has(k):
			continue
		match k:
			"Appearance": _new_skin(cfg, rng, locked)
			"Anatomy": _new_body(cfg, fresh, rng, locked)
			"Movement":
				_take(cfg, fresh, ["speed", "gait", "step_height", "step_time", "flexibility", "grip"], locked)
				if not locked.has("ride_height"):
					_limit(cfg, "ride_height", cfg.limb_length * rng.randf_range(0.32, 0.56))
				if not locked.has("step_height"):
					_limit(cfg, "step_height", cfg.limb_length * rng.randf_range(0.1, 0.35))
			"Behaviour":
				_take(cfg, fresh, ["curiosity", "hearing", "sight", "light_response", "climbing", "collision_response", "brace_skill"], locked)
				for t: String in ["fear", "nosiness", "territorial", "social"]:
					if not locked.has(t):
						_limit(cfg, t, rng.randf())
				if not locked.has("nocturnal"):
					_limit(cfg, "nocturnal", maxf(rng.randf() * 1.6 - 0.8, 0.0))
				if not locked.has("vibration"):
					_limit(cfg, "vibration", maxf(rng.randf() * 2.0 - 1.0, 0.0))
				if not locked.has("habit"):
					cfg.habit = rng.randi_range(1, 3) as CreatureConfig.Habit
	c.genes = Organism.read(cfg)
	if kind == "Everything" and not locked.has("plan") and not locked.has("Anatomy"):
		# Nobody's child.
		c.parents = PackedStringArray()
		c.generation = 0
		c.species = "Unknown"
	c.note("%s rolled again" % kind, Organism.compare(was, c.genes))
	return c


static func _take(cfg: CreatureConfig, from: CreatureConfig, which: Array, locked: Dictionary) -> void:
	for t: String in which:
		if not locked.has(t):
			cfg.set(t, from.get(t))


static func _new_skin(cfg: CreatureConfig, rng: RandomNumberGenerator, locked: Dictionary) -> void:
	# Mostly the colours people come in and turn to. Now and then, not.
	var odd := rng.randf() < 0.22
	var new := {
		"skin_tone": rng.randf() if odd else fposmod(rng.randf_range(-0.03, 0.14), 1.0),
		"skin_depth": rng.randf_range(0.04, 0.55),
		"skin_light": rng.randf_range(0.10, 0.85),
		"blood_tone": rng.randf() if odd else fposmod(rng.randf_range(-0.06, 0.05), 1.0),
		"bruise_tone": rng.randf_range(0.45, 1.0),
		"wetness": rng.randf(),
		"mottling": rng.randf_range(0.0, 1.6),
		"veins": rng.randf_range(0.0, 2.0),
		"markings": maxf(rng.randf_range(-0.8, 1.0), 0.0),
		"marking_size": rng.randf_range(0.05, 1.0),
	}
	for t: String in new:
		if not locked.has(t):
			cfg.set(t, new[t])


static func _new_body(cfg: CreatureConfig, fresh: CreatureConfig, rng: RandomNumberGenerator, locked: Dictionary) -> void:
	if not locked.has("rng_seed"):
		cfg.rng_seed = rng.randi() % 1000000
	_take(cfg, fresh, ["body_size", "limb_joints", "limb_length", "limb_thickness", "limb_variation", "asymmetry", "face_count", "hands"], locked)
	match cfg.plan:
		S: _take(cfg, fresh, ["segments", "body_length", "limb_count"], locked)
		H, M: _take(cfg, fresh, ["limb_count"], locked)
		G, U, B:
			if not locked.has("limb_count"):
				cfg.limb_count = rng.randi_range(2, 5) * 2
			if not locked.has("body_size"):
				cfg.body_size = rng.randf_range(0.3, 0.45) if cfg.plan != G else rng.randf_range(0.7, 1.4)
			if not locked.has("face_count") and cfg.plan != G:
				cfg.face_count = 1
	for t: Array in [["tails", 0.25, 2], ["feelers", 0.25, 6], ["eyes", 0.3, 24]]:
		if not locked.has(t[0]):
			cfg.set(t[0], rng.randi_range(1, t[2]) if rng.randf() < t[1] else 0)
	if not locked.has("tail_length"):
		_limit(cfg, "tail_length", rng.randf_range(0.5, 2.2))
	if not locked.has("density"):
		_limit(cfg, "density", exp(rng.randf_range(-0.6, 0.8)))
	if not locked.has("strength"):
		_limit(cfg, "strength", exp(rng.randf_range(-0.4, 0.7)))
	if not locked.has("joint_range"):
		_limit(cfg, "joint_range", minf(rng.randf_range(0.7, 1.3), 1.0))
	if not locked.has("limb_edits"):
		cfg.limb_edits = {}
		for _k in int(rng.randf_range(-2.0, 4.0)):
			_do(cfg, ["Lengthen one limb", "Shorten one limb", "Move a joint", "Turn a joint backwards"][rng.randi_range(0, 3)], rng)
	if not locked.has("ride_height"):
		_limit(cfg, "ride_height", cfg.limb_length * rng.randf_range(0.32, 0.5))
