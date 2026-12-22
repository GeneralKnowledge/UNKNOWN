class_name Limb
extends RefCounted
## One appendage: a chain of bones from an attachment point to an endpoint.
## The limb knows how to bend; the creature decides where the endpoint goes.

enum { PLANTED, SWING, REACH, FOLDED, LIMP }

var index := 0
var state := FOLDED
var root: Vector3
var tip: Vector3              ## actual endpoint after solving
var target: Vector3           ## where the endpoint wants to be
var normal := Vector3.UP      ## surface normal at the contact
var pole := Vector3.UP        ## knees bend this way
var extension := 1.0          ## 0 = drawn into the body, 1 = full length

var bones: PackedFloat32Array
var radii: PackedFloat32Array ## one per joint
var joints: PackedVector3Array
var length := 1.0
var has_hand := true
var curl := 0.4
var primary := true           ## solved on the CPU with every joint

# Swing
var swing_from: Vector3
var swing_to: Vector3
var swing_normal: Vector3
var swing_t := 0.0
var swing_time := 0.25
var swing_height := 0.4

# Free for the body plan to use
var group := 0
var timer := 0.0
var delay := 0.0
var load := 0.0


func build(p_index: int, bone_count: int, p_length: float, thickness: float, rng: RandomNumberGenerator, variation: float) -> void:
	index = p_index
	length = p_length
	bones.resize(bone_count)
	radii.resize(bone_count + 1)
	joints.resize(bone_count + 1)
	var sum := 0.0
	for i in bone_count:
		bones[i] = (1.15 - 0.3 * i / bone_count) * (1.0 + rng.randf_range(-0.5, 0.5) * variation)
		sum += bones[i]
	for i in bone_count:
		bones[i] *= length / sum
	for i in bone_count + 1:
		radii[i] = thickness * lerpf(1.25, 0.5, float(i) / bone_count)


func swing(to: Vector3, n: Vector3, time: float, height: float) -> void:
	state = SWING
	swing_from = tip
	swing_to = to
	swing_normal = n
	swing_t = 0.0
	swing_time = time
	swing_height = height


## Advance a swing along a smooth arc. Returns true on the frame it lands.
func advance_swing(dt: float, up: Vector3) -> bool:
	swing_t += dt / swing_time
	if swing_t >= 1.0:
		target = swing_to
		normal = swing_normal
		state = PLANTED
		return true
	var s := swing_t * swing_t * (3.0 - 2.0 * swing_t)
	var lift := sin(PI * pow(swing_t, 0.8)) * swing_height
	target = swing_from.lerp(swing_to, s) + (up + swing_normal).normalized() * lift
	normal = normal.lerp(swing_normal, minf(dt * 12.0, 1.0)).normalized()
	return false


## FABRIK from a fresh, pole-biased arc each frame. Starting from the arc
## instead of last frame's pose means joints never tangle or flip.
func solve() -> void:
	var n := bones.size()
	var ext := maxf(extension, 0.05)
	var total := length * ext
	var d := target - root
	var dist := d.length()
	var dir := d / dist if dist > 0.0001 else pole
	if dist > total * 0.998:
		dist = total * 0.998
	tip = root + dir * dist
	if not primary:
		return
	joints[0] = root
	var side := (pole - dir * pole.dot(dir))
	side = side.normalized() if side.length_squared() > 0.0001 else dir.cross(Vector3.RIGHT).normalized()
	if n == 2:
		var a := bones[0] * ext
		var b := bones[1] * ext
		var along := clampf((a * a - b * b + dist * dist) / maxf(2.0 * dist, 0.001), -a, a)
		joints[1] = root + dir * along + side * sqrt(maxf(a * a - along * along, 0.0))
		joints[2] = tip
		return
	var arch := sqrt(maxf(total * total - dist * dist, 0.0)) * 0.55
	var run := 0.0
	for i in range(1, n):
		run += bones[i - 1]
		var t := run / length
		joints[i] = root + dir * dist * t + side * arch * sin(PI * pow(t, 0.8))
	joints[n] = tip
	for _it in 3:
		for i in range(n - 1, 0, -1):
			joints[i] = joints[i + 1] + joints[i + 1].direction_to(joints[i]) * bones[i] * ext
		for i in range(1, n):
			joints[i] = joints[i - 1] + joints[i - 1].direction_to(joints[i]) * bones[i - 1] * ext
		joints[n] = tip


## Drift the endpoint towards a point: reaching, feeling about, folding away.
func ease_towards(p: Vector3, rate: float, dt: float) -> void:
	target = tip.lerp(p, 1.0 - exp(-rate * dt))
