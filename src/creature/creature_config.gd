class_name CreatureConfig
extends Resource
## Everything that makes one organism different from another.
## A creature is a body plan plus these numbers; there are no animations.

enum Plan { MASS, SPINE, HUB, GRAFT, UPRIGHT, BURROW, BEAST }
enum Gait { ALTERNATING, WAVE, RIPPLE, FREE }
enum Habit { NONE, HIDING, HUNTING, SCAVENGING }

@export var title := "organism"
@export var plan := Plan.HUB
@export var rng_seed := 1

@export_group("Anatomy")
@export var body_size := 1.0          ## radius in metres
@export var body_length := 36.0       ## spines only, metres
@export var segments := 32            ## spines only
@export var limb_count := 8
@export var limb_joints := 2          ## 2 as in people; more are extra elbows
@export var limb_length := 0.88       ## of a leg, hip to ankle; arms are in proportion
@export var limb_thickness := 0.085   ## radius at the hip
@export var limb_variation := 0.2     ## spread of lengths and proportions
@export var asymmetry := 0.2
@export var face_count := 4
@export var hands := 0.5              ## share of the limbs that are arms
@export var tails := 0
@export var tail_length := 1.2        ## metres; the weight of it is carried behind
@export var eyes := 0                 ## loose ones, besides those in the faces
@export var feelers := 0              ## thin arms that only ever touch
@export var limb_edits := {}          ## limb index -> what is odd about it, see Limb.edit
@export var heritable := false        ## parts keep their own dice: relatives share what did not change

@export_group("Physique")
@export var density := 1.0            ## weight for its size
@export var strength := 1.0           ## what one limb can carry
@export var joint_range := 1.0        ## below 1 a limb never quite straightens

@export_group("Movement")
@export var speed := 3.0
@export var gait := Gait.ALTERNATING
@export var step_height := 0.5
@export var step_time := 0.24
@export var ride_height := 1.0        ## clearance between belly and rock
@export var flexibility := 0.5        ## spines: bend per joint. masses: softness
@export var grip := 1.0               ## how much load one planted limb can hold
@export var full_ik_limbs := 40       ## further limbs use the GPU knee solver

@export_group("Reaction")
@export var collision_response := 0.5 ## how springy limbs and flesh are on impact
@export var brace_skill := 0.8        ## chance that a limb reacts to a coming impact
@export var curiosity := 0.5          ## idle limbs reaching and feeling about
@export var hearing := 1.0
@export var sight := 1.0
@export var light_response := 0.0     ## -1 flees light, +1 is drawn to it
@export var climbing := 0.5           ## preference for walls and ceilings
@export var vibration := 0.0          ## hears through the rock it stands on
@export var sealed := 0               ## 1 = the eyes in its faces have closed over
@export var nocturnal := 0.0          ## slows down and turns away in the light

@export_group("Temperament")
@export var fear := 0.5               ## how little it takes to send it away
@export var nosiness := 0.5           ## how much it wants to see what you are
@export var territorial := 0.0        ## how far it will go to be left alone
@export var social := 0.3             ## whether it would rather be with its own
@export var habit := Habit.NONE       ## what it does with its time

## skin_light = 0 leaves the complexion to the seed, as it was before anyone chose.
@export_group("Surface")
@export var skin_tone := 0.06
@export var skin_depth := 0.27
@export var skin_light := 0.0
@export var blood_tone := 0.01
@export var bruise_tone := 0.8
@export var wetness := 0.6
@export var mottling := 1.0
@export var veins := 1.0
@export var markings := 0.0
@export var marking_size := 0.35

@export_group("Identity")
@export var organism_id := ""         ## the blueprint it was grown from, if any

## property: [label, group, min, max, step, plans it applies to, needs regrowth]
const SPECS := {
	"body_size": ["Body size", "Anatomy", 0.3, 3.5, 0.05, [0, 1, 2, 3, 4, 5], true],
	"body_length": ["Body length (m)", "Anatomy", 2.0, 60.0, 1.0, [1], true],
	"segments": ["Segments", "Anatomy", 6, 60, 1, [1], true],
	"limb_count": ["Limbs", "Anatomy", 0, 200, 1, [0, 1, 2, 3, 4, 5], true],
	"limb_joints": ["Bones per limb", "Anatomy", 2, 5, 1, [0, 1, 2, 3, 4, 5], true],
	"limb_length": ["Leg length (m)", "Anatomy", 0.5, 2.0, 0.02, [0, 1, 2, 3, 4, 5], true],
	"limb_thickness": ["Limb thickness", "Anatomy", 0.04, 0.16, 0.005, [0, 1, 2, 3, 4, 5], true],
	"limb_variation": ["Limb variation", "Anatomy", 0.0, 0.8, 0.05, [0, 1, 2, 3, 4, 5], true],
	"asymmetry": ["Asymmetry", "Anatomy", 0.0, 1.0, 0.05, [0, 1, 2, 3, 4, 5], true],
	"face_count": ["Faces", "Anatomy", 0, 30, 1, [0, 1, 2, 3, 4, 5], true],
	"hands": ["Arms rather than legs", "Anatomy", 0.0, 1.0, 0.05, [0, 1, 2, 3, 4, 5], true],
	"tails": ["Tails", "Anatomy", 0, 4, 1, [0, 1, 2, 3, 4, 5], true],
	"tail_length": ["Tail length (m)", "Anatomy", 0.4, 3.0, 0.1, [0, 1, 2, 3, 4, 5], true],
	"eyes": ["Loose eyes", "Anatomy", 0, 60, 1, [0, 1, 2, 3, 4, 5], true],
	"feelers": ["Feelers", "Anatomy", 0, 12, 1, [0, 1, 2, 3, 4, 5], true],
	"density": ["Weight for its size", "Physique", 0.3, 4.0, 0.05, [2], false],
	"strength": ["Limb strength", "Physique", 0.2, 3.0, 0.05, [2], false],
	"joint_range": ["Joint range", "Physique", 0.5, 1.0, 0.02, [0, 1, 2, 3, 4, 5], true],
	"speed": ["Speed", "Movement", 0.2, 10.0, 0.1, [0, 1, 2, 3, 4, 5], false],
	"step_height": ["Step height", "Movement", 0.05, 2.0, 0.05, [1, 2], false],
	"step_time": ["Step time (s)", "Movement", 0.08, 1.0, 0.02, [1, 2], false],
	"ride_height": ["Ride height", "Movement", 0.2, 4.0, 0.05, [1, 2], false],
	"flexibility": ["Body flexibility", "Movement", 0.05, 1.0, 0.01, [0, 1, 2, 3, 4, 5], false],
	"grip": ["Grip", "Movement", 0.0, 3.0, 0.05, [0, 1, 2], false],
	"full_ik_limbs": ["Full-IK limbs", "Movement", 0, 100, 1, [1, 2], true],
	"collision_response": ["Collision springiness", "Reaction", 0.0, 1.0, 0.05, [0, 2], false],
	"brace_skill": ["Bracing skill", "Reaction", 0.0, 1.0, 0.05, [0], false],
	"curiosity": ["Limb curiosity", "Reaction", 0.0, 1.0, 0.05, [0, 1, 2, 3, 4, 5], false],
	"hearing": ["Hearing", "Reaction", 0.0, 2.0, 0.05, [0, 1, 2, 3, 4, 5], false],
	"sight": ["Sight", "Reaction", 0.0, 2.0, 0.05, [0, 1, 2, 3, 4, 5], false],
	"light_response": ["Response to light", "Reaction", -1.0, 1.0, 0.05, [0, 1, 2, 3, 4, 5], false],
	"climbing": ["Climbing urge", "Reaction", 0.0, 1.0, 0.05, [1, 2], false],
	"vibration": ["Feels vibration", "Reaction", 0.0, 2.0, 0.05, [0, 1, 2, 3, 4, 5], false],
	"sealed": ["Sealed eyelids", "Reaction", 0, 1, 1, [0, 1, 2, 3, 4], false],
	"nocturnal": ["Nocturnal", "Reaction", 0.0, 1.0, 0.05, [0, 1, 2, 3, 4, 5], false],
	"fear": ["Fear", "Temperament", 0.0, 1.0, 0.05, [2, 4, 5], false],
	"nosiness": ["Curiosity", "Temperament", 0.0, 1.0, 0.05, [2, 4, 5], false],
	"territorial": ["Territoriality", "Temperament", 0.0, 1.0, 0.05, [2, 4, 5], false],
	"social": ["Sociability", "Temperament", 0.0, 1.0, 0.05, [2, 4, 5], false],
	"skin_tone": ["Skin tone", "Surface", 0.0, 1.0, 0.005, [0, 1, 2, 3, 4, 5], false],
	"skin_depth": ["Skin colour", "Surface", 0.0, 1.0, 0.01, [0, 1, 2, 3, 4, 5], false],
	"skin_light": ["Paleness", "Surface", 0.08, 0.95, 0.01, [0, 1, 2, 3, 4, 5], false],
	"blood_tone": ["Blood tone", "Surface", 0.0, 1.0, 0.005, [0, 1, 2, 3, 4, 5], false],
	"bruise_tone": ["Bruise tone", "Surface", 0.0, 1.0, 0.005, [0, 1, 2, 3, 4, 5], false],
	"wetness": ["Wetness", "Surface", 0.0, 1.0, 0.02, [0, 1, 2, 3, 4, 5], false],
	"mottling": ["Mottling", "Surface", 0.0, 1.6, 0.05, [0, 1, 2, 3, 4, 5], false],
	"veins": ["Veins", "Surface", 0.0, 2.0, 0.05, [0, 1, 2, 3, 4, 5], false],
	"markings": ["Markings", "Surface", 0.0, 1.0, 0.05, [0, 1, 2, 3, 4, 5], false],
	"marking_size": ["Marking size", "Surface", 0.05, 1.0, 0.05, [0, 1, 2, 3, 4, 5], false],
}


func _make(values: Dictionary) -> CreatureConfig:
	for k in values:
		set(k, values[k])
	return self


static func amalgamation() -> CreatureConfig:
	return CreatureConfig.new()._make({
		title = "The Amalgamation", plan = Plan.MASS, rng_seed = 7,
		body_size = 1.45, limb_count = 72, limb_joints = 2, limb_length = 0.92,
		limb_thickness = 0.088, limb_variation = 0.5, asymmetry = 0.6, face_count = 24, hands = 0.55,
		speed = 3.0, flexibility = 0.5, grip = 1.0, collision_response = 0.4, brace_skill = 0.8,
		curiosity = 0.6, hearing = 0.8, sight = 1.0, light_response = 0.5, climbing = 0.0,
	})


static func long_one() -> CreatureConfig:
	return CreatureConfig.new()._make({
		title = "The Long One", plan = Plan.SPINE, rng_seed = 3,
		body_size = 0.26, body_length = 30.0, segments = 41, limb_count = 80, limb_joints = 2,
		limb_length = 0.88, limb_thickness = 0.082, limb_variation = 0.4, asymmetry = 0.25,
		face_count = 9, hands = 0.5, speed = 2.7, gait = Gait.WAVE, step_height = 0.16, step_time = 0.18,
		ride_height = 0.42, flexibility = 0.32, grip = 1.0, full_ik_limbs = 80, curiosity = 0.6,
		hearing = 1.6, sight = 0.3, light_response = 0.1, climbing = 0.35,
	})


static func ceiling_crawler() -> CreatureConfig:
	return CreatureConfig.new()._make({
		title = "The Ceiling Crawler", plan = Plan.HUB, rng_seed = 12,
		body_size = 0.55, limb_count = 20, limb_joints = 2, limb_length = 0.9, limb_thickness = 0.084,
		limb_variation = 0.5, asymmetry = 0.5, face_count = 8, hands = 0.5,
		speed = 2.0, gait = Gait.ALTERNATING, step_height = 0.16, step_time = 0.2, ride_height = 0.42,
		flexibility = 0.4, grip = 1.0, curiosity = 0.5, hearing = 1.1, sight = 1.2,
		light_response = -0.7, climbing = 1.0,
	})


static func multitude() -> CreatureConfig:
	return CreatureConfig.new()._make({
		title = "The Multitude", plan = Plan.HUB, rng_seed = 21,
		body_size = 1.0, limb_count = 120, limb_joints = 2, limb_length = 0.9, limb_thickness = 0.084,
		limb_variation = 0.45, asymmetry = 0.5, face_count = 34, hands = 0.5, full_ik_limbs = 24,
		speed = 1.7, gait = Gait.WAVE, step_height = 0.16, step_time = 0.24, ride_height = 0.55,
		flexibility = 0.8, grip = 1.0, curiosity = 0.8, hearing = 1.0, sight = 0.8,
		light_response = 0.6, climbing = 0.8,
	})


## Not one of them. `kind` is a BeastForge.Kind, or -1 to let the seed choose.
static func beast(p_seed: int, kind := -1) -> CreatureConfig:
	return CreatureConfig.new()._make({
		title = "The Other Kind", plan = Plan.BEAST, rng_seed = p_seed, body_length = float(kind) if kind >= 0 else 99.0,
		limb_count = 0, face_count = 0, hands = 0.0, speed = 1.7, hearing = 1.1, sight = 1.2,
	})


## Copies that did not come out right. They are not hunting anything.

## It got the parts and the number of parts, but not the order.
static func attempt() -> CreatureConfig:
	return CreatureConfig.new()._make({
		title = "The Attempt", plan = Plan.HUB, rng_seed = 88,
		body_size = 0.3, limb_count = 7, limb_joints = 3, limb_length = 0.88, limb_thickness = 0.08,
		limb_variation = 0.8, asymmetry = 1.0, face_count = 5, hands = 0.5,
		speed = 0.8, gait = Gait.FREE, step_height = 0.15, step_time = 0.42, ride_height = 0.45,
		flexibility = 0.9, grip = 0.6, curiosity = 1.0, hearing = 0.7, sight = 0.5,
		light_response = 0.3, climbing = 0.0,
	})


## Several people, begun in the same place, still part of the wall.
static func choir() -> CreatureConfig:
	return CreatureConfig.new()._make({
		title = "The Choir", plan = Plan.GRAFT, rng_seed = 41,
		body_size = 0.95, limb_count = 16, limb_joints = 2, limb_length = 0.9, limb_thickness = 0.082,
		limb_variation = 0.7, asymmetry = 0.9, face_count = 9, hands = 0.6,
		speed = 0.7, flexibility = 0.7, curiosity = 0.9, hearing = 1.0, sight = 1.0, light_response = 0.6,
	})


## About as tall as you, on two legs. The rest of the arms are for the walls.
static func upright() -> CreatureConfig:
	return CreatureConfig.new()._make({
		title = "An Upright One", plan = Plan.UPRIGHT, rng_seed = 5,
		body_size = 0.32, limb_count = 6, limb_joints = 3, limb_length = 0.96, limb_thickness = 0.062,
		limb_variation = 0.12, asymmetry = 0.35, face_count = 1, hands = 0.67,
		speed = 0.95, step_height = 0.09, step_time = 0.46, curiosity = 0.6, hearing = 1.2, sight = 1.2,
		climbing = 0.0, fear = 0.5, nosiness = 0.6, social = 0.2,
	})


## Mostly reach. It would rather be above you than near you.
static func wall_walker() -> CreatureConfig:
	return CreatureConfig.new()._make({
		title = "A Wall Walker", plan = Plan.HUB, rng_seed = 52,
		body_size = 0.3, limb_count = 7, limb_joints = 4, limb_length = 0.90, limb_thickness = 0.050,
		limb_variation = 0.15, asymmetry = 0.7, face_count = 2, hands = 0.75,
		speed = 0.75, gait = Gait.FREE, step_height = 0.22, step_time = 0.75, ride_height = 0.62,
		flexibility = 0.5, grip = 5.0, curiosity = 0.15, hearing = 1.3, sight = 1.0,
		light_response = -0.3, climbing = 1.0, fear = 0.6, nosiness = 0.5,
	})


## Low, blind and very strong in front. The floor is where it lives.
static func burrower() -> CreatureConfig:
	return CreatureConfig.new()._make({
		title = "A Burrower", plan = Plan.BURROW, rng_seed = 9,
		body_size = 0.34, limb_count = 6, limb_joints = 2, limb_length = 0.86, limb_thickness = 0.10,
		limb_variation = 0.15, asymmetry = 0.3, face_count = 1, hands = 0.67,
		speed = 1.5, step_height = 0.10, step_time = 0.24, curiosity = 0.3, hearing = 1.8, sight = 0.0,
		climbing = 0.0, fear = 0.45, nosiness = 0.2, territorial = 0.8,
	})


## Six limbs and nothing remarkable about any of them. Somewhere to start from.
static func six() -> CreatureConfig:
	return CreatureConfig.new()._make({
		title = "A Six-Limbed Crawler", plan = Plan.HUB, rng_seed = 606,
		body_size = 0.36, limb_count = 6, limb_joints = 2, limb_length = 0.92, limb_thickness = 0.085,
		limb_variation = 0.1, asymmetry = 0.15, face_count = 2, hands = 0.5,
		speed = 1.2, gait = Gait.ALTERNATING, step_height = 0.16, step_time = 0.26, ride_height = 0.34,
		flexibility = 0.4, grip = 2.2, curiosity = 0.3, climbing = 0.8, heritable = true,
	})


static func presets() -> Array[CreatureConfig]:
	return [amalgamation(), long_one(), ceiling_crawler(), multitude(), attempt(), choir(), upright(), wall_walker(), burrower(), six()]


## Another of the same kind. Numbers of arms differ, and so do natures.
func sibling(p_seed: int) -> CreatureConfig:
	var r := RandomNumberGenerator.new()
	r.seed = p_seed
	var c: CreatureConfig = duplicate()
	c.rng_seed = p_seed
	match plan:
		Plan.UPRIGHT:
			c.limb_count = 2 + [3, 4, 4, 5, 6][r.randi() % 5]
			c.limb_length *= r.randf_range(0.92, 1.12)
			c.limb_joints = 2 if r.randf() < 0.3 else 3
			c.speed *= r.randf_range(0.8, 1.2)
		Plan.HUB:
			c.limb_count += r.randi_range(-1, 2)
			c.limb_joints = r.randi_range(3, 5)
			c.speed *= r.randf_range(0.7, 1.3)
		_:
			c.limb_length *= r.randf_range(0.9, 1.1)
			c.body_size *= r.randf_range(0.9, 1.15)
	for k: String in ["fear", "nosiness", "territorial", "social"]:
		c.set(k, clampf(float(get(k)) + r.randfn() * 0.22, 0.0, 1.0))
	return c


## For the command line tools: mass, spine, hub, many, or a number to grow from.
static func by_name(which: String) -> CreatureConfig:
	match which:
		"mass": return amalgamation()
		"spine": return long_one()
		"hub": return ceiling_crawler()
		"many": return multitude()
		"attempt": return attempt()
		"choir": return choir()
		"upright": return upright()
		"walker": return wall_walker()
		"burrower": return burrower()
		"six": return six()
	return random(int(which))


## An organism nobody designed.
static func random(p_seed: int) -> CreatureConfig:
	var r := RandomNumberGenerator.new()
	r.seed = p_seed
	var c := CreatureConfig.new()
	c.rng_seed = p_seed
	c.plan = r.randi_range(0, 2) as Plan
	c.title = "Organism %04d" % (p_seed % 10000)
	c.body_size = [r.randf_range(0.9, 2.0), r.randf_range(0.22, 0.45), r.randf_range(0.3, 1.0)][c.plan]
	c.segments = r.randi_range(9, 40)
	c.body_length = c.segments * r.randf_range(0.66, 0.9)
	c.limb_joints = 2 if r.randf() < 0.75 else 3
	c.limb_length = r.randf_range(0.70, 1.05)
	c.limb_thickness = r.randf_range(0.07, 0.105)
	c.limb_count = [r.randi_range(24, 90), c.segments * r.randi_range(1, 2), int(5 + 60 * pow(r.randf(), 2.5))][c.plan]
	c.limb_variation = r.randf_range(0.0, 0.7)
	c.asymmetry = r.randf()
	c.face_count = r.randi_range(3, 24)
	c.hands = r.randf_range(0.2, 0.8)
	c.speed = r.randf_range(1.0, 3.4)
	c.gait = r.randi_range(0, 3) as Gait
	c.step_height = c.limb_length * r.randf_range(0.1, 0.35)
	c.step_time = r.randf_range(0.14, 0.45)
	c.ride_height = c.limb_length * r.randf_range(0.42, 0.56)
	c.flexibility = r.randf_range(0.2, 0.9)
	c.grip = r.randf_range(0.5, 1.6)
	c.collision_response = r.randf()
	c.brace_skill = r.randf()
	c.curiosity = r.randf()
	c.hearing = r.randf_range(0.3, 1.6)
	c.sight = r.randf_range(0.2, 1.4)
	c.light_response = r.randf_range(-1.0, 1.0)
	c.climbing = r.randf()
	return c


## A close relative: every number drifts a little.
func mutated(p_seed: int, amount := 0.25) -> CreatureConfig:
	var r := RandomNumberGenerator.new()
	r.seed = p_seed
	var c: CreatureConfig = duplicate()
	c.rng_seed = p_seed
	for k: String in SPECS:
		var s: Array = SPECS[k]
		if k == "full_ik_limbs" or plan not in s[5] or s[1] == "Surface" or k in ["tails", "eyes", "feelers", "sealed"]:
			continue
		var v: float = get(k)
		v = v * (1.0 + r.randfn() * amount) + r.randfn() * amount * 0.08 * (float(s[3]) - float(s[2])) * (0.0 if s[4] == 1 else 0.3)
		v = clampf(snappedf(v, s[4]), s[2], s[3])
		c.set(k, v)
	return c
