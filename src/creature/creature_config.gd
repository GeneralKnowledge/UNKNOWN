class_name CreatureConfig
extends Resource
## Everything that makes one organism different from another.
## A creature is a body plan plus these numbers; there are no animations.

enum Plan { MASS, SPINE, HUB }
enum Gait { ALTERNATING, WAVE, RIPPLE, FREE }

@export var title := "organism"
@export var plan := Plan.HUB
@export var rng_seed := 1

@export_group("Anatomy")
@export var body_size := 1.0          ## radius in metres
@export var body_length := 36.0       ## spines only, metres
@export var segments := 32            ## spines only
@export var limb_count := 8
@export var limb_joints := 3          ## bones per limb
@export var limb_length := 3.0
@export var limb_thickness := 0.11
@export var limb_variation := 0.2     ## spread of lengths and proportions
@export var asymmetry := 0.2
@export var face_count := 4
@export var hands := 1.0              ## 1 = every limb ends in a hand, 0 = bare points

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

## property: [label, group, min, max, step, plans it applies to, needs regrowth]
const SPECS := {
	"body_size": ["Body size", "Anatomy", 0.3, 3.5, 0.05, [0, 1, 2], true],
	"body_length": ["Body length (m)", "Anatomy", 6.0, 60.0, 1.0, [1], true],
	"segments": ["Segments", "Anatomy", 6, 60, 1, [1], true],
	"limb_count": ["Limbs", "Anatomy", 0, 200, 1, [0, 1, 2], true],
	"limb_joints": ["Bones per limb", "Anatomy", 2, 7, 1, [0, 1, 2], true],
	"limb_length": ["Limb length (m)", "Anatomy", 0.5, 8.0, 0.1, [0, 1, 2], true],
	"limb_thickness": ["Limb thickness", "Anatomy", 0.03, 0.4, 0.01, [0, 1, 2], true],
	"limb_variation": ["Limb variation", "Anatomy", 0.0, 0.8, 0.05, [0, 1, 2], true],
	"asymmetry": ["Asymmetry", "Anatomy", 0.0, 1.0, 0.05, [0, 1, 2], true],
	"face_count": ["Faces", "Anatomy", 0, 30, 1, [0, 1, 2], true],
	"hands": ["Limbs ending in hands", "Anatomy", 0.0, 1.0, 0.05, [0, 1, 2], true],
	"speed": ["Speed", "Movement", 0.2, 10.0, 0.1, [0, 1, 2], false],
	"step_height": ["Step height", "Movement", 0.05, 2.0, 0.05, [1, 2], false],
	"step_time": ["Step time (s)", "Movement", 0.08, 1.0, 0.02, [1, 2], false],
	"ride_height": ["Ride height", "Movement", 0.2, 4.0, 0.05, [1, 2], false],
	"flexibility": ["Body flexibility", "Movement", 0.05, 1.0, 0.01, [0, 1, 2], false],
	"grip": ["Grip", "Movement", 0.0, 3.0, 0.05, [0, 1, 2], false],
	"full_ik_limbs": ["Full-IK limbs", "Movement", 0, 100, 1, [1, 2], true],
	"collision_response": ["Collision springiness", "Reaction", 0.0, 1.0, 0.05, [0, 2], false],
	"brace_skill": ["Bracing skill", "Reaction", 0.0, 1.0, 0.05, [0], false],
	"curiosity": ["Limb curiosity", "Reaction", 0.0, 1.0, 0.05, [0, 1, 2], false],
	"hearing": ["Hearing", "Reaction", 0.0, 2.0, 0.05, [0, 1, 2], false],
	"sight": ["Sight", "Reaction", 0.0, 2.0, 0.05, [0, 1, 2], false],
	"light_response": ["Response to light", "Reaction", -1.0, 1.0, 0.05, [0, 1, 2], false],
	"climbing": ["Climbing urge", "Reaction", 0.0, 1.0, 0.05, [1, 2], false],
}


func _make(values: Dictionary) -> CreatureConfig:
	for k in values:
		set(k, values[k])
	return self


static func amalgamation() -> CreatureConfig:
	return CreatureConfig.new()._make({
		title = "The Amalgamation", plan = Plan.MASS, rng_seed = 7,
		body_size = 1.9, limb_count = 34, limb_joints = 3, limb_length = 2.3,
		limb_thickness = 0.12, limb_variation = 0.4, asymmetry = 0.6, face_count = 13, hands = 1.0,
		speed = 3.4, flexibility = 0.5, grip = 1.0, collision_response = 0.4, brace_skill = 0.8,
		curiosity = 0.6, hearing = 0.8, sight = 1.0, light_response = 0.5, climbing = 0.0,
	})


static func long_one() -> CreatureConfig:
	return CreatureConfig.new()._make({
		title = "The Long One", plan = Plan.SPINE, rng_seed = 3,
		body_size = 0.72, body_length = 38.0, segments = 34, limb_count = 68, limb_joints = 3,
		limb_length = 2.1, limb_thickness = 0.10, limb_variation = 0.15, asymmetry = 0.25,
		face_count = 11, hands = 1.0, speed = 5.0, gait = Gait.WAVE, step_height = 0.45, step_time = 0.22,
		ride_height = 1.05, flexibility = 0.32, grip = 1.0, full_ik_limbs = 80, curiosity = 0.6,
		hearing = 1.6, sight = 0.3, light_response = 0.1, climbing = 0.35,
	})


static func ceiling_crawler() -> CreatureConfig:
	return CreatureConfig.new()._make({
		title = "The Ceiling Crawler", plan = Plan.HUB, rng_seed = 12,
		body_size = 1.0, limb_count = 10, limb_joints = 4, limb_length = 4.4, limb_thickness = 0.15,
		limb_variation = 0.2, asymmetry = 0.5, face_count = 9, hands = 1.0,
		speed = 3.6, gait = Gait.ALTERNATING, step_height = 0.7, step_time = 0.26, ride_height = 1.4,
		flexibility = 0.4, grip = 1.0, curiosity = 0.5, hearing = 1.1, sight = 1.2,
		light_response = -0.7, climbing = 1.0,
	})


static func multitude() -> CreatureConfig:
	return CreatureConfig.new()._make({
		title = "The Multitude", plan = Plan.HUB, rng_seed = 21,
		body_size = 1.5, limb_count = 140, limb_joints = 3, limb_length = 3.0, limb_thickness = 0.055,
		limb_variation = 0.45, asymmetry = 0.5, face_count = 9, hands = 0.5, full_ik_limbs = 24,
		speed = 2.6, gait = Gait.WAVE, step_height = 0.35, step_time = 0.24, ride_height = 1.35,
		flexibility = 0.8, grip = 1.0, curiosity = 0.8, hearing = 1.0, sight = 0.8,
		light_response = 0.6, climbing = 0.8,
	})


static func presets() -> Array[CreatureConfig]:
	return [amalgamation(), long_one(), ceiling_crawler(), multitude()]


## For the command line tools: mass, spine, hub, many, or a number to grow from.
static func by_name(which: String) -> CreatureConfig:
	match which:
		"mass": return amalgamation()
		"spine": return long_one()
		"hub": return ceiling_crawler()
		"many": return multitude()
	return random(int(which))


## An organism nobody designed.
static func random(p_seed: int) -> CreatureConfig:
	var r := RandomNumberGenerator.new()
	r.seed = p_seed
	var c := CreatureConfig.new()
	c.rng_seed = p_seed
	c.plan = r.randi_range(0, 2) as Plan
	c.title = "Organism %04d" % (p_seed % 10000)
	c.body_size = [r.randf_range(0.9, 2.3), r.randf_range(0.3, 0.9), r.randf_range(0.4, 1.6)][c.plan]
	c.segments = r.randi_range(9, 40)
	c.body_length = c.segments * c.body_size * r.randf_range(1.2, 1.9)
	c.limb_joints = r.randi_range(2, 6)
	c.limb_length = c.body_size * r.randf_range(1.2, 4.0)
	c.limb_thickness = clampf(c.limb_length * r.randf_range(0.02, 0.06), 0.03, 0.3)
	c.limb_count = [r.randi_range(10, 60), c.segments * r.randi_range(1, 3), int(4 + 60 * pow(r.randf(), 2.5))][c.plan]
	c.limb_variation = r.randf_range(0.0, 0.7)
	c.asymmetry = r.randf()
	c.face_count = r.randi_range(1, 16)
	c.hands = r.randf()
	c.speed = r.randf_range(1.5, 6.0)
	c.gait = r.randi_range(0, 3) as Gait
	c.step_height = c.limb_length * r.randf_range(0.1, 0.35)
	c.step_time = r.randf_range(0.14, 0.45)
	c.ride_height = c.body_size * 0.6 + c.limb_length * r.randf_range(0.2, 0.45)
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
		if k == "full_ik_limbs" or plan not in s[5]:
			continue
		var v: float = get(k)
		v = v * (1.0 + r.randfn() * amount) + r.randfn() * amount * 0.08 * (float(s[3]) - float(s[2])) * (0.0 if s[4] == 1 else 0.3)
		v = clampf(snappedf(v, s[4]), s[2], s[3])
		c.set(k, v)
	return c
