class_name Organism
extends RefCounted
## One individual, written down. Everything a creature is can be grown from
## this record, and everything that was done to its line can be read off it.
##
## Genes are the properties of CreatureConfig that differ from its defaults,
## by name. A trait added there is saved, inherited, varied and shown without
## anything changing here; a name nobody knows any more is kept as it is.

const FORMAT := 1
const HOLDS := ["title", "organism_id", "full_ik_limbs"]   ## not inherited as genes
const KINDS := ["Appearance", "Anatomy", "Movement", "Behaviour"]
## Which of those each group of CreatureConfig.SPECS belongs to.
const KIND_OF := {"Surface": "Appearance", "Anatomy": "Anatomy", "Physique": "Anatomy",
	"Movement": "Movement", "Reaction": "Behaviour", "Temperament": "Behaviour"}

var id := ""
var name := ""
var species := ""
var origin := "founder"          ## founder, grown, mutated, bred, copied, met
var parents: PackedStringArray = []
var generation := 0
var born := 0                    ## unix time
var genes := {}
var history: Array = []          ## [{what, changes: [{trait, from, to}]}] since its parent
var results := {}                ## trial -> what it managed
var resident := false            ## lives in the cave
var place := ""                  ## the room it was last known to be in
var sightings: Array = []        ## [{when, where}]
var kept := false

static var _defaults: CreatureConfig


static func _plain() -> CreatureConfig:
	if _defaults == null:
		_defaults = CreatureConfig.new()
	return _defaults


static func traits() -> PackedStringArray:
	var out := PackedStringArray()
	for p in _plain().get_property_list():
		if p.usage & PROPERTY_USAGE_SCRIPT_VARIABLE and p.usage & PROPERTY_USAGE_STORAGE and p.name not in HOLDS:
			out.append(p.name)
	return out


static func new_id() -> String:
	return "%08x" % (randi() ^ int(Time.get_unix_time_from_system() * 1000.0) & 0xffffffff)


## Write down a body that already exists.
static func of(cfg: CreatureConfig, p_origin := "founder") -> Organism:
	var o := Organism.new()
	o.id = cfg.organism_id if cfg.organism_id != "" else new_id()
	o.species = cfg.title
	o.name = cfg.title
	o.origin = p_origin
	o.born = int(Time.get_unix_time_from_system())
	o.genes = read(cfg)
	return o


static func read(cfg: CreatureConfig) -> Dictionary:
	var out := {}
	for t in traits():
		var v: Variant = cfg.get(t)
		if t == "limb_edits":
			v = _tidy(v)
		elif v is float:
			v = snappedf(v, 0.0001)
		if not same(v, _plain().get(t)):
			out[t] = v
	return out


## Edits that say nothing are left out, so that no change is no difference.
static func _tidy(edits: Dictionary) -> Dictionary:
	var out := {}
	for i: int in edits:
		var e := {}
		for k: Variant in edits[i]:
			var v: Variant = edits[i][k]
			if k != "arm" and k != "joints" and is_equal_approx(v, 0.0 if k == "knee" else 1.0):
				continue
			e[str(k)] = v
		if not e.is_empty():
			out[i] = e
	return out


static func same(a: Variant, b: Variant) -> bool:
	if a is Dictionary and b is Dictionary:
		return a.size() == b.size() and a.keys().all(func(k: Variant) -> bool: return b.has(k) and same(a[k], b[k]))
	if a is float or b is float:
		return absf(float(a) - float(b)) < 0.00005
	return a == b


## The body this record describes.
func express() -> CreatureConfig:
	var cfg := CreatureConfig.new()
	for t: String in genes:
		if t in cfg:
			var v: Variant = genes[t]
			cfg.set(t, v.duplicate(true) if v is Dictionary else v)
	cfg.title = name
	cfg.organism_id = id
	# As many joints worked out one by one as the kind has always had.
	cfg.full_ik_limbs = 24 if cfg.plan == CreatureConfig.Plan.HUB and cfg.limb_count > 60 else 80
	return cfg


## A child that is, so far, the same as its parent.
func child(p_origin := "mutated") -> Organism:
	var o := Organism.new()
	o.id = new_id()
	o.species = species
	o.name = Organism.christen(o.id)
	o.origin = p_origin
	o.parents = PackedStringArray([id])
	o.generation = generation + 1
	o.born = int(Time.get_unix_time_from_system())
	var cfg := express()
	# From here on each part has its own dice, so that relatives keep in common
	# whatever has not been changed; and its colours are its own to pass on.
	cfg.heritable = true
	Tissue.settle_colours(cfg)
	o.genes = Organism.read(cfg)
	return o


## Another of the same kind: numbers drift, nothing is added or taken away.
## amount 0.1 is a brother or sister, 0.3 a distant cousin.
func relative(rng: RandomNumberGenerator, amount := 0.12) -> Organism:
	var o := child("bred")
	var cfg := o.express()
	cfg.rng_seed = rng.randi() % 1000000
	var before := o.genes
	for k: String in CreatureConfig.SPECS:
		var s: Array = CreatureConfig.SPECS[k]
		if cfg.plan not in s[5] or k in HOLDS:
			continue
		if s[4] == 1:
			if k == "limb_count" and rng.randf() < amount * 1.5:
				cfg.set(k, clampi(int(cfg.get(k)) + rng.randi_range(-1, 1), 3, s[3]))
			continue
		var by := amount * (0.35 if s[1] == "Surface" else 1.0)
		var v := float(cfg.get(k)) * (1.0 + rng.randfn() * by) + rng.randfn() * by * 0.12 * (float(s[3]) - float(s[2])) * float(s[1] in ["Temperament", "Reaction"])
		cfg.set(k, clampf(snappedf(v, s[4]), minf(s[2], cfg.get(k)), maxf(s[3], cfg.get(k))))
	o.genes = read(cfg)
	o.note("Varied from its parent", compare(before, o.genes))
	return o


## A child of two. Each trait comes from one of them, whole: nothing is
## averaged away. The shape of the body goes with whoever gave it its plan.
static func cross(a: Organism, b: Organism, rng: RandomNumberGenerator) -> Organism:
	var o := a.child("bred")
	o.parents = PackedStringArray([a.id, b.id])
	o.generation = maxi(a.generation, b.generation) + 1
	var other := b.child().genes
	var before := o.genes.duplicate(true)
	var alike: bool = before.get("plan", _plain().plan) == other.get("plan", _plain().plan)
	for t in traits():
		if t in ["plan", "heritable"] or rng.randf() < 0.5:
			continue
		var spec: Variant = CreatureConfig.SPECS.get(t)
		if not alike and (spec == null or KIND_OF[spec[1]] in ["Anatomy", "Movement"]):
			continue
		if other.has(t):
			o.genes[t] = other[t].duplicate(true) if other[t] is Dictionary else other[t]
		else:
			o.genes.erase(t)
	o.note("Child of %s and %s" % [a.name, b.name], compare(before, o.genes))
	return o


# --- Differences --------------------------------------------------------------------------------

static func compare(a: Dictionary, b: Dictionary) -> Array:
	var out := []
	for t in traits():
		var x: Variant = a.get(t, _plain().get(t))
		var y: Variant = b.get(t, _plain().get(t))
		if t == "limb_edits":
			for i in range(0, 200):
				if not same(x.get(i, {}), y.get(i, {})):
					out.append({"trait": "limb %d" % (i + 1), "from": x.get(i, {}).duplicate(), "to": y.get(i, {}).duplicate()})
		elif not same(x, y) and t != "rng_seed" and t != "heritable":
			out.append({"trait": t, "from": x, "to": y})
	return out


func note(what: String, changes: Array) -> void:
	history.append({"what": what, "changes": changes})


static func say_change(c: Dictionary) -> String:
	var t: String = c.trait
	if t.begins_with("limb "):
		var parts := PackedStringArray()
		for k: String in ["length", "girth", "knee", "bend", "joints", "arm"]:
			var was: Variant = c.from.get(k)
			var now: Variant = c.to.get(k)
			if was == now:
				continue
			match k:
				"arm": parts.append("is an arm" if now else "is a leg")
				"bend": parts.append("folds backwards" if now == -1.0 else "folds the usual way")
				"knee": parts.append("joint moved %s" % ("towards the end" if float(now if now != null else 0.0) > float(was if was != null else 0.0) else "towards the body"))
				_: parts.append("%s %s to %s" % [k, _short(was if was != null else 1.0), _short(now if now != null else 1.0)])
		return "Limb %s: %s" % [t.trim_prefix("limb "), ", ".join(parts) if not parts.is_empty() else "as before"]
	var label: String = CreatureConfig.SPECS[t][0] if CreatureConfig.SPECS.has(t) else t.replace("_", " ").capitalize()
	match t:
		"plan": return "Body plan: %s to %s" % [plan_name(c.from), plan_name(c.to)]
		"gait": return "Gait: %s to %s" % [GAITS[int(c.from)], GAITS[int(c.to)]]
		"habit": return "Habit: %s to %s" % [HABITS[int(c.from)], HABITS[int(c.to)]]
	return "%s: %s to %s" % [label, _short(c.from), _short(c.to)]


const GAITS := ["alternating", "wave", "ripple", "free"]
const HABITS := ["none", "hiding", "hunting", "scavenging"]


static func plan_name(p: int) -> String:
	return ["soft mass", "long spine", "hub of limbs", "rooted graft", "upright", "burrower"][p]


static func _short(v: Variant) -> String:
	if v is float:
		return str(snappedf(v, 0.01))
	return str(v)


## How unlike two bodies are, 0 for twins. Not a judgement.
static func distance(a: Dictionary, b: Dictionary) -> float:
	var sum := 0.0
	for c: Dictionary in compare(a, b):
		var t: String = c.trait
		if t.begins_with("limb "):
			sum += 0.35
		elif t == "plan":
			sum += 3.0
		elif CreatureConfig.SPECS.has(t):
			var s: Array = CreatureConfig.SPECS[t]
			var wide := float(s[3]) - float(s[2])
			if s[4] == 1 and s[1] == "Anatomy":
				wide = maxf(float(c.from), 6.0)
			sum += minf(absf(float(c.to) - float(c.from)) / wide, 1.0) * (0.3 if s[1] == "Surface" else 1.0)
		else:
			sum += 0.3
	return sum


# --- Names ----------------------------------------------------------------------------------------

const _FIRST := ["Al", "Be", "Cor", "Do", "Es", "Fen", "Ga", "Hol", "Is", "Ju", "Ka", "Lo", "Mar", "Ne", "Os", "Pel", "Qui", "Ro", "Sa", "Ti", "Um", "Ve", "Wen", "Yr", "Ze"]
const _LAST := ["ba", "ce", "dra", "el", "fa", "gan", "ith", "ka", "la", "min", "na", "or", "pa", "ris", "sa", "thea", "us", "va", "wick", "yn", "zer"]


## Somebody's name, nearly. The same record always gets the same one.
static func christen(from: String) -> String:
	var h := hash(from)
	var n: String = _FIRST[h % _FIRST.size()] + _LAST[(h / 31) % _LAST.size()]
	return n + (_LAST[(h / 977) % _LAST.size()] if h % 3 == 0 else "")


# --- Storing ---------------------------------------------------------------------------------------

func to_data() -> Dictionary:
	var g := genes.duplicate(true)
	if g.has("limb_edits"):
		var e := {}
		for i: int in g.limb_edits:
			e[str(i)] = g.limb_edits[i]
		g.limb_edits = e
	return {"format": FORMAT, "id": id, "name": name, "species": species, "origin": origin,
		"parents": Array(parents), "generation": generation, "born": born, "genes": g, "history": history,
		"results": results, "kept": kept, "resident": resident, "place": place, "sightings": sightings}


## JSON has only one kind of number, so each gene is put back into its own type.
static func from_data(d: Variant) -> Organism:
	if not d is Dictionary or not d.get("genes") is Dictionary or int(d.get("format", 0)) > FORMAT:
		return null
	var o := Organism.new()
	o.id = str(d.get("id", new_id()))
	o.name = str(d.get("name", "Unnamed"))
	o.species = str(d.get("species", o.name))
	o.origin = str(d.get("origin", "founder"))
	o.parents = PackedStringArray(d.get("parents", []))
	o.generation = int(d.get("generation", 0))
	o.born = int(d.get("born", 0))
	o.history = d.get("history", [])
	o.results = d.get("results", {})
	o.resident = bool(d.get("resident", false))
	o.place = str(d.get("place", ""))
	o.sightings = d.get("sightings", [])
	o.kept = bool(d.get("kept", true))
	for t: String in d.genes:
		o.genes[t] = _typed(t, d.genes[t])
	return o


static func _typed(t: String, v: Variant) -> Variant:
	if t == "limb_edits":
		var out := {}
		if v is Dictionary:
			for i: Variant in v:
				var e: Dictionary = v[i].duplicate()
				if e.has("joints"):
					e.joints = clampi(int(e.joints), 2, 6)
				out[int(str(i))] = e
		return out
	if not t in _plain() or not (v is float or v is int or v is bool):
		return v
	var like: Variant = _plain().get(t)
	if like is bool:
		return bool(v)
	# A record from somewhere else may say anything. A body has limits.
	if CreatureConfig.SPECS.has(t):
		var s: Array = CreatureConfig.SPECS[t]
		v = clampf(v, minf(0.0, s[2]), float(s[3]) * 1.5)
	if t == "plan":
		v = clampi(int(v), 0, CreatureConfig.Plan.size() - 1)
	return int(v) if like is int else float(v)
