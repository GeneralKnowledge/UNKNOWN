class_name Limb
extends RefCounted
## A human arm or a human leg: the right lengths, the right joints, bending the
## one way they bend. What it is attached to is another matter.
## The limb knows how to move; the creature decides where the hand or foot goes.

enum { PLANTED, SWING, REACH, FOLDED, LIMP }

var index := 0
var state := FOLDED
var root: Vector3
var tip: Vector3              ## actual endpoint after solving
var target: Vector3           ## where the endpoint wants to be
var normal := Vector3.UP      ## surface normal at the contact
var pole := Vector3.UP        ## knees bend this way
var extension := 1.0          ## 0 = drawn into the body, 1 = full length
var tuck := 0.0               ## 1 = folded away against the body, 0 = free
var _dirs: PackedVector3Array  ## where each bone pointed last step
var _held: Vector3
var folded: PackedVector3Array ## where each joint lies when folded away

var bones: PackedFloat32Array
var radii: PackedFloat32Array ## one per joint
var joints: PackedVector3Array
var length := 1.0
var has_hand := true          ## an arm; otherwise a leg, with a foot
var side := 1.0               ## -1 left, +1 right
var sole := 0.0               ## 1 = palm or sole flat on the rock
var heading := Vector3.FORWARD ## where fingers or toes point when it is
var curl := 0.4
var stretch := 1.0            ## fingers that went on growing
var bend := 1.0               ## -1 = the joint goes the other way
var power := 1.0              ## share of the usual load it can take
var primary := true           ## solved on the CPU with every joint

# Swing
var swing_from: Vector3
var swing_to: Vector3
var swing_normal: Vector3
var swing_t := 0.0
var swing_time := 0.25
var swing_height := 0.4
var _carried := false         ## the start of the movement travels with the body

# Free for the body plan to use
var group := 0
var timer := 0.0
var delay := 0.0
var load := 0.0


## Bone lengths in metres of someone 1.75 m tall. Scaled together, never apart.
const LEG: Array[float] = [0.445, 0.435]
const ARM: Array[float] = [0.320, 0.265]
const LEG_LENGTH := 0.88
## Radius at each joint, as a share of the hip's.
const LEG_GIRTH: Array[float] = [1.0, 0.66, 0.44]
const ARM_GIRTH: Array[float] = [0.62, 0.48, 0.31]


## `leg_length` sets the size of the person this came from. An arm from the
## same person is two thirds of that. More than two bones means forearms that
## went on growing forearms.
func build(p_index: int, bone_count: int, leg_length: float, thickness: float, rng: RandomNumberGenerator, variation: float, arm := true) -> void:
	index = p_index
	has_hand = arm
	side = -1.0 if p_index % 2 else 1.0
	var person := leg_length / LEG_LENGTH * (1.0 + rng.randf_range(-0.22, 0.22) * variation)
	var girth := thickness * rng.randf_range(0.82, 1.15)
	bone_count = maxi(bone_count, 2)
	bones.resize(bone_count)
	radii.resize(bone_count + 1)
	joints.resize(bone_count + 1)
	length = 0.0
	for i in bone_count:
		bones[i] = (ARM if arm else LEG)[mini(i, 1)] * person
		length += bones[i]
	for i in bone_count + 1:
		radii[i] = girth * (ARM_GIRTH if arm else LEG_GIRTH)[2 if i == bone_count else mini(i, 1)]


## What sets this one apart from the rest of its set: length and girth as
## factors, knee = how far the joint has moved along the limb (-1..1),
## bend = -1 for a joint that folds the wrong way.
func edit(e: Dictionary, joint_range := 1.0) -> void:
	var longer: float = e.get("length", 1.0)
	var thicker: float = e.get("girth", 1.0)
	var knee: float = clampf(e.get("knee", 0.0), -0.7, 0.7)
	bend = e.get("bend", 1.0)
	power = thicker * thicker
	if longer != 1.0 or knee != 0.0:
		var upper := bones[0]
		var rest := length - upper
		var moved := knee * (rest if knee > 0.0 else upper)
		for i in bones.size():
			bones[i] = (upper + moved if i == 0 else bones[i] * (rest - moved) / rest) * longer
		length *= longer
	if thicker != 1.0:
		for i in radii.size():
			radii[i] *= thicker
	length *= joint_range


## Size of the hand or foot, in units of its mesh.
func end_size() -> float:
	return bones[0] / ARM[0] * 0.19 * stretch if has_hand else bones[0] / LEG[0] * 0.25


## Height of the wrist or ankle above the rock it stands on.
func heel() -> float:
	return radii[radii.size() - 1] * (0.9 if has_hand else 2.0)


## Turn the hand or foot flat as it arrives and keep it exactly there while it
## bears weight. A foot does not swivel under someone.
func settle(dt: float) -> void:
	var want := 1.0 if state == PLANTED else (smoothstep(0.45, 0.95, swing_t) if state == SWING and delay <= 0.0 else 0.0)
	sole = move_toward(sole, want, dt * 7.0)
	if state != PLANTED:
		var h := (tip - root).normalized() + pole * (0.2 if has_hand else 0.9)
		h -= normal * h.dot(normal)
		if h.length_squared() > 0.01:
			heading = heading.slerp(h.normalized(), minf(dt * 8.0, 1.0)).normalized() if heading.dot(h) > -0.9 else h.normalized()


## Every movement a limb makes is decided before it starts: where to, by what
## path, and when it will be there. Nothing searches by waving.
func swing(to: Vector3, n: Vector3, time: float, height: float) -> void:
	state = SWING
	_set_out(to, n, time, height, false)


## Stretch out to a place and be still there. Leaves from the body, not from
## a foothold, so the start moves with it.
func reach(to: Vector3, n: Vector3, time: float, height := 0.15) -> void:
	state = REACH
	_set_out(to, n, time, height, true)


func _set_out(to: Vector3, n: Vector3, time: float, height: float, carried: bool) -> void:
	_carried = carried
	swing_from = tip - root if carried else tip
	swing_to = to
	swing_normal = n
	swing_t = 0.0
	swing_time = maxf(time, 0.05)
	swing_height = height


## Move along the planned path the way a practised hand does: slow away, slow
## to arrive, no corrections. Returns true once it is there.
func follow_through(dt: float, up: Vector3) -> bool:
	swing_t = minf(swing_t + dt / swing_time, 1.0)
	var t := swing_t
	var s := t * t * t * (10.0 - 15.0 * t + 6.0 * t * t)
	var from := root + swing_from if _carried else swing_from
	target = from.lerp(swing_to, s) + (up + swing_normal).normalized() * sin(PI * s) * swing_height
	normal = normal.lerp(swing_normal, minf(dt * 8.0, 1.0)).normalized()
	return swing_t >= 1.0


## Advance a step. Returns true on the frame it lands.
func advance_swing(dt: float, up: Vector3) -> bool:
	if not follow_through(dt, up):
		return false
	target = swing_to
	normal = swing_normal
	state = PLANTED
	return true


## FABRIK from a fresh, pole-biased arc each frame. Starting from the arc
## instead of last frame's pose means joints never tangle or flip.
func solve() -> void:
	var n := bones.size()
	var ext := maxf(extension, 0.05)
	var total := length * ext
	var raised := normal * heel() * sole
	var d := target + raised - root
	var dist := d.length()
	var dir := d / dist if dist > 0.0001 else pole
	if dist > total * 0.998:
		dist = total * 0.998
	var end := root + dir * dist
	tip = end - raised
	if not primary:
		return
	joints[0] = root
	var side := (pole - dir * pole.dot(dir)) * bend
	side = side.normalized() if side.length_squared() > 0.0001 else dir.cross(Vector3.RIGHT).normalized()
	if n == 2:
		var a := bones[0] * ext
		var b := bones[1] * ext
		var along := clampf((a * a - b * b + dist * dist) / maxf(2.0 * dist, 0.001), -a, a)
		joints[1] = root + dir * along + side * sqrt(maxf(a * a - along * along, 0.0))
		joints[2] = end
		return
	var arch := sqrt(maxf(total * total - dist * dist, 0.0)) * 0.55
	var run := 0.0
	for i in range(1, n):
		run += bones[i - 1]
		var t := run / length
		joints[i] = root + dir * dist * t + side * arch * sin(PI * pow(t, 0.8))
	joints[n] = end
	for _it in 3:
		for i in range(n - 1, 0, -1):
			joints[i] = joints[i + 1] + joints[i + 1].direction_to(joints[i]) * bones[i] * ext
		for i in range(1, n):
			joints[i] = joints[i - 1] + joints[i - 1].direction_to(joints[i]) * bones[i - 1] * ext
		joints[n] = end


## Come out of (or go into) the folded pose. The shoulder moves first and the
## hand last, and every bone keeps its length all the way.
func unfold() -> void:
	if tuck <= 0.0:
		return
	var n := bones.size()
	var from := joints[0]
	for i in range(1, n + 1):
		# Outer joints lag behind inner ones.
		var late := 0.45 * (i - 1) / maxf(n - 1, 1)
		var free := clampf(((1.0 - tuck) - late) / 0.55, 0.0, 1.0)
		free = free * free * (3.0 - 2.0 * free)
		# Each bone turns from where it lay to where it is needed, by way of
		# outwards, so that it opens like an arm and never passes through.
		var lay := folded[i - 1].direction_to(folded[i])
		var need := from.direction_to(joints[i])
		from = joints[i]
		var dir := lay.lerp(need, free) + pole * sin(PI * free) * 0.7
		joints[i] = joints[i - 1] + dir.normalized() * bones[i - 1]


## solve, unfold and limber in one, for a limb that is folded right away.
func lie(dt: float, rate: float) -> void:
	tip = target
	var n := bones.size()
	if _dirs.size() != n:
		solve()
		unfold()
		limber(dt, rate)
		return
	joints[0] = root
	# A turn this small needs no limiting: cos of rate * dt, near enough.
	var still := 1.0 - 0.5 * rate * rate * dt * dt
	for i in n:
		var want := folded[i].direction_to(folded[i + 1])
		if _dirs[i].dot(want) < still:
			var axis := _dirs[i].cross(want)
			axis = axis.normalized() if axis.length_squared() > 1e-6 else _dirs[i].cross(pole + Vector3(0.01, 0.02, 0.03)).normalized()
			want = _dirs[i].rotated(axis, rate * dt)
		_dirs[i] = want
		joints[i + 1] = joints[i] + want * bones[i]


## Muscle has a top speed: no bone may swing faster than `rate` (rad/s).
func limber(dt: float, rate: float) -> void:
	var n := bones.size()
	if _dirs.size() != n:
		_dirs.resize(n)
		for i in n:
			_dirs[i] = joints[i].direction_to(joints[i + 1])
	for i in n:
		var want := joints[i + 1] - (joints[i] if i == 0 else _held)
		_held = joints[i + 1]
		want = want.normalized()
		var a := _dirs[i].angle_to(want)
		if a > rate * dt:
			var axis := _dirs[i].cross(want)
			axis = axis.normalized() if axis.length_squared() > 1e-6 else _dirs[i].cross(pole + Vector3(0.01, 0.02, 0.03)).normalized()
			want = _dirs[i].rotated(axis, rate * dt)
		_dirs[i] = want
		joints[i + 1] = joints[i] + want * bones[i]


## Keep elbows out of the rock without stretching the arm.
func clear_of(cave: CaveField) -> void:
	var n := bones.size()
	var moved := false
	for j in range(1, n):
		var s := cave.probe(joints[j])
		if s.w < 0.08:
			joints[j] += Vector3(s.x, s.y, s.z) * minf(0.08 - s.w, bones[j - 1] * 0.5)
			moved = true
	if not moved:
		return
	var end := joints[n]
	for _it in 2:
		joints[n] = end
		for i in range(n - 1, 0, -1):
			joints[i] = joints[i + 1] + joints[i + 1].direction_to(joints[i]) * bones[i]
		for i in range(1, n + 1):
			joints[i] = joints[i - 1] + joints[i - 1].direction_to(joints[i]) * bones[i - 1]


## Where the hand really is. `tip` is where the limb is working towards, which
## is somewhere else while it is still unfolding.
func hand() -> Vector3:
	return joints[joints.size() - 1] - normal * heel() * sole if primary else tip


## Drift the endpoint towards a point: reaching, feeling about, folding away.
func ease_towards(p: Vector3, rate: float, dt: float) -> void:
	target = tip.lerp(p, 1.0 - exp(-rate * dt))
