class_name Creature
extends Node3D
## Base for every organism. A body plan extends this and supplies physics;
## limbs, footholds, faces, senses and drawing are shared.

signal stepped(pos: Vector3, weight: float)
signal struck(pos: Vector3, force: float)
signal voiced(pos: Vector3, distress: float)

var cfg: CreatureConfig
var cave: CaveField
var rng := RandomNumberGenerator.new()
var mind: Mind
var nav: Navigator
var limbs: Array[Limb] = []
var faces: Array[Face] = []
var limb_view: ChainRenderer
var hand_view: PartRenderer
var head_view: PartRenderer
var distress := 0.0           ## 0 calm, 1 overwhelmed; shows on the faces
var status := ""              ## what the body is doing, for the lab readout
var draw_debug := false
var debug_lines := PackedVector3Array()
var debug_colors := PackedColorArray()
var headless := false         ## skip drawing entirely (tests)
var sim_usec := 0
var _voice := 4.0


static func spawn(p_cfg: CreatureConfig, p_cave: CaveField, at: Vector3, p_headless := false) -> Creature:
	var c: Creature
	match p_cfg.plan:
		CreatureConfig.Plan.MASS: c = MassPlan.new()
		CreatureConfig.Plan.SPINE: c = SpinePlan.new()
		_: c = HubPlan.new()
	c.cfg = p_cfg
	c.cave = p_cave
	c.headless = p_headless
	c.rng.seed = p_cfg.rng_seed
	c.name = "Creature"
	c.nav = Navigator.new(p_cave)
	c.mind = Mind.new(p_cfg, p_cave, c.rng, at)
	for i in p_cfg.face_count:
		c.faces.append(Face.new(c.rng, i))
	c._grow(at)
	if not p_headless:
		c._dress()
	return c


## Build the simulated body around `at`.
func _grow(_at: Vector3) -> void:
	pass


## One physics step.
func _live(_dt: float) -> void:
	pass


## Push the current pose to the renderers.
func _draw_body() -> void:
	pass


func centre() -> Vector3:
	return Vector3.ZERO


## Where its attention lives: the thing that sees and hears.
func eye() -> Vector3:
	return centre()


## Gap between q and the nearest part of the body, ignoring limbs.
func distance_to(_q: Vector3) -> float:
	return INF


func extent() -> AABB:
	return AABB(centre() - Vector3.ONE * 8.0, Vector3.ONE * 16.0)


func _dress() -> void:
	if not limbs.is_empty():
		var most := 0
		for l in limbs:
			most = maxi(most, l.joints.size())
		limb_view = ChainRenderer.new()
		limb_view.setup(limbs.size(), most, 44 if limbs.size() < 60 else 20, 10 if limbs.size() < 60 else 7, cfg.rng_seed)
		add_child(limb_view)
		var handed := 0
		for l in limbs:
			handed += int(l.has_hand)
		if handed > 0:
			hand_view = PartRenderer.new()
			hand_view.setup(MeshForge.hand(), "hand", handed, cfg.rng_seed)
			add_child(hand_view)
	if not faces.is_empty():
		head_view = PartRenderer.new()
		head_view.setup(MeshForge.head(), "head", faces.size(), cfg.rng_seed)
		add_child(head_view)


func advance(dt: float) -> void:
	var t := Time.get_ticks_usec()
	if draw_debug:
		debug_lines.clear()
		debug_colors.clear()
	_live(dt)
	_voice -= dt * (1.0 + distress * 3.0)
	if _voice <= 0.0:
		_voice = rng.randf_range(5.0, 14.0)
		voiced.emit(eye(), distress)
	sim_usec = Time.get_ticks_usec() - t
	if not headless:
		_draw_body()
		var box := extent()
		_draw_limbs(box)
		if head_view:
			head_view.upload(box)


func _draw_limbs(box: AABB) -> void:
	if limb_view == null:
		return
	var h := 0
	for i in limbs.size():
		var l := limbs[i]
		var hand_dir: Vector3
		if l.primary:
			# A limb being drawn in thins to a nub and is swallowed.
			limb_view.set_limb(i, l.joints, l.radii, l.pole, i * 0.37, smoothstep(0.08, 0.6, l.extension))
			var n := l.joints.size()
			hand_dir = l.joints[n - 1] - l.joints[n - 2]
		else:
			limb_view.set_limb_ends(i, l.root, l.tip, l.radii[0], l.radii[l.radii.size() - 1], l.pole,
					l.length * l.extension * 0.55, l.length * l.extension * 0.45, i * 0.37)
			hand_dir = l.tip - l.root - l.pole * l.length * 0.5
		if l.has_hand and hand_view:
			var size := l.radii[l.radii.size() - 1] * 8.6 * clampf(l.extension * 1.6, 0.1, 1.0)
			var y := hand_dir.normalized()
			var z := l.normal
			var gripping := l.state == Limb.PLANTED
			if gripping:
				# Palm flat on the rock, fingers pointing on from the arm.
				y = (y - z * y.dot(z))
				y = y.normalized() if y.length_squared() > 0.01 else z.cross(l.pole).normalized()
			else:
				z = l.pole - y * l.pole.dot(y)
				z = z.normalized() if z.length_squared() > 0.001 else y.cross(Vector3.RIGHT).normalized()
			var x := y.cross(z).normalized()
			z = x.cross(y)
			hand_view.put(h, Basis(x * size, y * size, z * size), l.tip + (z * 0.06 - y * 0.18) * size * float(gripping),
					l.curl, 0.5 if gripping else 0.15, i * 0.61, 0.0)
			h += 1
	limb_view.upload(box)
	if hand_view:
		hand_view.upload(box)


func _line(a: Vector3, b: Vector3, c: Color) -> void:
	if draw_debug:
		debug_lines.append(a)
		debug_lines.append(b)
		debug_colors.append(c)
		debug_colors.append(c)
