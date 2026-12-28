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
var torsos: Array[Torso] = []
var limb_view: ChainRenderer
var hand_view: PartRenderer
var foot_view: PartRenderer
var head_view: PartRenderer
var torso_view: PartRenderer
var distress := 0.0           ## 0 calm, 1 overwhelmed; shows on the faces
var status := ""              ## what the body is doing, for the lab readout
var draw_debug := false
var debug_lines := PackedVector3Array()
var debug_colors := PackedColorArray()
var shown_by_stage := false
var busy := false             ## in the middle of something that cannot wait for being looked at
var unveiled := true
var every_picture := false     ## posed as often as the screen is drawn
var _far_off := 0
var headless := false         ## skip drawing entirely (tests)
var tails: Array[Tail] = []
var feelers: Array[Limb] = []
var feeler_view: ChainRenderer
var feeler_hands: PartRenderer
var eye_view: PartRenderer
var drowse := 0.0             ## 1 = asleep, or as near as it comes
var show_usec := 0
var sim_usec := 0
var _voice := 4.0


static func spawn(p_cfg: CreatureConfig, p_cave: CaveField, at: Vector3, p_headless := false) -> Creature:
	var c: Creature
	match p_cfg.plan:
		CreatureConfig.Plan.MASS: c = MassPlan.new()
		CreatureConfig.Plan.SPINE: c = SpinePlan.new()
		CreatureConfig.Plan.GRAFT: c = GraftPlan.new()
		CreatureConfig.Plan.UPRIGHT: c = UprightPlan.new()
		CreatureConfig.Plan.BURROW: c = BurrowPlan.new()
		_: c = HubPlan.new()
	c.cfg = p_cfg
	c.cave = p_cave
	c.headless = p_headless
	c.rng.seed = p_cfg.rng_seed
	c.name = "Creature"
	c.nav = Navigator.new(p_cave)
	c.mind = Mind.new(p_cfg, p_cave, c.rng, at)
	for i in p_cfg.face_count:
		c.faces.append(Face.new(c._dice("look", i), i))
	c._grow(at)
	c._grow_extras()
	if not p_headless:
		c._dress()
		c._dress_extras()
		c.recolour()
	return c


## The dice for one part. A heritable body keeps a separate set for every part,
## so that growing one more leg leaves the others as they were.
func _dice(kind: String, i: int) -> RandomNumberGenerator:
	if not cfg.heritable:
		return rng
	var r := RandomNumberGenerator.new()
	r.seed = hash([cfg.rng_seed, kind, i])
	return r


func _edit(i: int) -> Dictionary:
	return cfg.limb_edits.get(i, {})


## Where a feeler, a tail or a loose eye is fixed: -Z points away from the body.
func _head_mount() -> Transform3D:
	return Transform3D(Basis.IDENTITY, eye())


func _tail_mount() -> Transform3D:
	return Transform3D(Basis.IDENTITY, centre())


## Somewhere on the skin, looking out along Z.
func _eye_seat(k: int) -> Transform3D:
	# On the limbs, where the skin is thin, looking away from the bone.
	if limbs.is_empty():
		return Transform3D(Basis.IDENTITY, centre())
	var l := limbs[k * 7 % limbs.size()]
	var j := k % 2
	var a := l.root
	var b := l.tip
	if l.primary:
		a = l.joints[j]
		b = l.joints[j + 1]
	var along := a.direction_to(b)
	var out := (l.pole - along * l.pole.dot(along)).normalized().rotated(along, sin(k * 2.4) * 1.4)
	return Transform3D(_frame(along, out), a.lerp(b, 0.25 + 0.5 * fposmod(k * 0.618, 1.0)) + out * l.radii[j] * 0.8)


func _grow_extras() -> void:
	for k in cfg.tails:
		var t := Tail.new()
		t.grow(_tail_mount(), cfg, k, _dice("tail", k))
		tails.append(t)
	for k in cfg.feelers:
		var l := Limb.new()
		var r := _dice("feeler", k)
		l.build(k, 3, cfg.limb_length * 1.15, cfg.limb_thickness * 0.42, r, 0.4, true)
		l.stretch = 1.5
		l.timer = r.randf() * 2.0
		l.root = _head_mount().origin
		l.tip = l.root
		l.target = l.root
		l.state = Limb.FOLDED
		feelers.append(l)


## Feelers go ahead of the body, one touch at a time, and wait there.
func _live_extras(dt: float) -> void:
	for t in tails:
		t.tick(dt, _tail_mount(), cave)
	if feelers.is_empty():
		return
	var m := _head_mount()
	var ahead := -m.basis.z
	var touched := false
	for k in feelers.size():
		var l := feelers[k]
		var a := PI * (k + 0.5) / feelers.size()
		var out := (m.basis.x * cos(a) + m.basis.y * sin(a) * 0.8).normalized()
		l.root = m.origin + out * 0.07
		l.pole = (out + ahead * 0.2).normalized()
		l.timer -= dt
		if l.state == Limb.REACH:
			l.follow_through(dt, out)
			l.curl = lerpf(0.5, 0.08, smoothstep(0.4, 1.0, l.swing_t))
			if Senses.prey_present and l.tip.distance_to(Senses.prey) < 1.3:
				touched = true
			if l.timer <= 0.0 or l.root.distance_to(l.swing_to) > l.length * 1.05:
				l.state = Limb.FOLDED
				l.timer = 0.5 + 0.35 * (k % 3)
		else:
			l.ease_towards(l.root + (ahead * 0.55 + out * 0.6) * l.length * 0.7, 3.0, dt)
			l.curl = lerpf(l.curl, 0.5, minf(dt * 3.0, 1.0))
			if l.timer <= 0.0 and drowse < 0.5:
				var to := l.root + (ahead + out * 0.55 - m.basis.y * 0.5).normalized() * l.length * 0.92
				var n := m.basis.y
				if Foothold.find(cave, l.root, to, n, l.length, rng, 2, 0.25):
					to = Foothold.point
					n = Foothold.normal
				l.reach(to, n, 0.7, 0.08)
				l.timer = 2.2 + 0.5 * (k % 4)
		l.solve()
		l.settle(dt)
	if touched:
		mind.touched(Senses.prey)


func _dress_extras() -> void:
	for t in tails:
		t.dress(self, cfg)
	if not feelers.is_empty():
		feeler_view = ChainRenderer.new()
		feeler_view.setup(feelers.size(), 4, 24, 6, cfg.rng_seed)
		add_child(feeler_view)
		feeler_hands = PartRenderer.new()
		feeler_hands.setup(MeshForge.hand(), "hand", feelers.size(), cfg.rng_seed)
		feeler_hands.cast_shadow = _small_shadow()
		add_child(feeler_hands)
	if cfg.eyes > 0:
		eye_view = PartRenderer.new()
		eye_view.setup(MeshForge.eyeball(), "eye", cfg.eyes, cfg.rng_seed)
		eye_view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(eye_view)


func _draw_extras(box: AABB) -> void:
	for t in tails:
		t.draw()
	for i in feelers.size():
		var l := feelers[i]
		feeler_view.set_limb(i, l.joints, l.radii, l.pole, i * 0.53 + 0.2)
		var n := l.joints.size()
		var b := _end_basis(l, l.joints[n - 2].direction_to(l.joints[n - 1])) * Basis.from_scale(Vector3(l.side, 1, 1) * l.end_size())
		feeler_hands.put(i, b, l.joints[n - 1], l.curl, 0.5, i * 0.61, 0.0)
	if feeler_view:
		feeler_view.upload(box.grow(1.5))
		feeler_hands.upload(box.grow(1.5))
	if eye_view:
		for k in cfg.eyes:
			var at := _eye_seat(k)
			var size := 0.016 + 0.016 * fposmod(k * 0.7548, 1.0)
			var look := (mind.attention - at.origin) * at.basis.orthonormalized()
			var yaw := clampf(atan2(look.x, maxf(look.z, 0.1)), -0.6, 0.6)
			var pitch := clampf(atan2(look.y, Vector2(look.x, maxf(look.z, 0.1)).length()), -0.5, 0.5)
			var blink := maxf(drowse, float(fposmod(Senses.now * 0.23 + k * 0.618, 1.0) < 0.03))
			eye_view.put(k, at.basis * Basis.from_scale(Vector3.ONE * size), at.origin, blink, yaw, -pitch, k * 1.7)
		eye_view.upload(box)


## Put the colours in the blueprint on everything that has skin.
func recolour() -> void:
	for n: Node in find_children("*", "GeometryInstance3D", true, false):
		var m := (n as GeometryInstance3D).material_override as ShaderMaterial
		if m:
			Tissue.dye(m, cfg)


## Build the simulated body around `at`.
func _grow(_at: Vector3) -> void:
	pass


## Something has run into it, there.
func jolt(_at: Vector3, _push: Vector3) -> void:
	pass


## Be somewhere else, standing. For when nobody could have seen it get there.
func place(_at: Vector3) -> void:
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


## Spreads arms and legs evenly through a count, by the share that are arms.
func _is_arm(i: int) -> bool:
	return int((i + 1) * cfg.hands + 0.001) > int(i * cfg.hands + 0.001)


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
			hand_view.cast_shadow = _small_shadow()
			add_child(hand_view)
		if handed < limbs.size():
			foot_view = PartRenderer.new()
			foot_view.setup(MeshForge.foot(), "hand", limbs.size() - handed, cfg.rng_seed)
			foot_view.cast_shadow = _small_shadow()
			add_child(foot_view)
	if not torsos.is_empty():
		torso_view = PartRenderer.new()
		torso_view.setup(MeshForge.torso(not Quality.lite()), "hand", torsos.size(), cfg.rng_seed)
		add_child(torso_view)
	if not faces.is_empty():
		head_view = PartRenderer.new()
		head_view.setup(MeshForge.head(Quality.current().face), "head", faces.size(), cfg.rng_seed)
		add_child(head_view)


static func _small_shadow() -> GeometryInstance3D.ShadowCastingSetting:
	return GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if Quality.lite() else GeometryInstance3D.SHADOW_CASTING_SETTING_ON


func advance(dt: float) -> void:
	var t := Time.get_ticks_usec()
	if draw_debug:
		debug_lines.clear()
		debug_colors.clear()
	_live(dt)
	for l in limbs:
		l.settle(dt)
	if cfg.tails + cfg.feelers > 0:
		_live_extras(dt)
	_voice -= dt * (1.0 + distress * 3.0)
	if _voice <= 0.0:
		_voice = rng.randf_range(5.0, 14.0)
		voiced.emit(eye(), distress)
	sim_usec = Time.get_ticks_usec() - t
	if not headless and not shown_by_stage:
		present()


## Put the pose on the screen. The simulation does not need it, so whoever
## knows what can be seen decides when.
func present() -> void:
	var t := Time.get_ticks_usec()
	for f in faces:
		f.shut = maxf(drowse, float(cfg.sealed))
	_draw_body()
	var box := extent()
	_draw_limbs(box)
	_draw_extras(box)
	if head_view:
		head_view.upload(box)
	if torso_view:
		torso_view.upload(box)
	show_usec = Time.get_ticks_usec() - t


## Whether to draw it. Separate from `visible`, which is whether it is here.
func unveil(on: bool) -> void:
	if on == unveiled:
		return
	unveiled = on
	for n in get_children():
		if n is Node3D:
			n.visible = on


## Further than you could count its fingers, it is drawn with less.
func stand_off(metres: float) -> void:
	var far := 2 if metres > (11.0 if _far_off == 2 else 14.0) else 0
	if far == 0 and Quality.lite() and metres > (5.0 if _far_off else 6.0):
		far = 1
	if far == _far_off:
		return
	_far_off = far
	for n in find_children("*", "MultiMeshInstance3D", true, false):
		if n.has_method("coarse"):
			n.call("coarse", far)


func _draw_limbs(box: AABB) -> void:
	if limb_view == null:
		return
	var hands := 0
	var feet := 0
	for i in limbs.size():
		var l := limbs[i]
		var along: Vector3
		var end: Vector3
		if l.primary:
			limb_view.set_limb(i, l.joints, l.radii, l.pole * l.bend, i * 0.37, not l.has_hand)
			var n := l.joints.size()
			end = l.joints[n - 1]
			along = l.joints[n - 2].direction_to(end)
		else:
			end = l.tip + l.normal * l.heel() * l.sole
			limb_view.set_limb_ends(i, l.root, end, l.radii[0], l.radii[2], l.pole * l.bend, l.bones[0], l.bones[1], i * 0.37, not l.has_hand)
			along = l.root.direction_to(end) - l.pole * 0.4
		var b := _end_basis(l, along.normalized()) * Basis.from_scale(Vector3(l.side, 1, 1) * l.end_size())
		if l.has_hand:
			hand_view.put(hands, b, end, l.curl, 0.15 + 0.35 * l.sole, i * 0.61, 0.0)
			hands += 1
		else:
			foot_view.put(feet, b, end, 0.10 + l.curl * 0.25 * (1.0 - l.sole), 0.1, i * 0.61, 0.0)
			feet += 1
	limb_view.upload(box)
	if hand_view:
		hand_view.upload(box)
	if foot_view:
		foot_view.upload(box)


## Y along the fingers or toes, Z out of the back of the hand or top of the
## foot. In the air they follow the limb; on the rock they lie flat.
func _end_basis(l: Limb, along: Vector3) -> Basis:
	var y := along
	var z := l.pole
	if not l.has_hand:
		# Toes forward of the shin, a little pointed.
		y = (along * 0.8 + (l.pole - along * l.pole.dot(along)).normalized() * 0.75).normalized()
		z = -along
	var free := _frame(y, z)
	if l.sole <= 0.0:
		return free
	return free.orthonormalized().slerp(_frame(l.heading, l.normal, true).orthonormalized(), l.sole)


static func _frame(y: Vector3, z: Vector3, keep_z := false) -> Basis:
	if keep_z:
		y -= z * y.dot(z)
		y = y.normalized() if y.length_squared() > 0.0001 else z.cross(Vector3(0.31, 0.2, 0.93)).normalized()
	else:
		z -= y * z.dot(y)
		z = z.normalized() if z.length_squared() > 0.0001 else y.cross(Vector3(0.31, 0.2, 0.93)).normalized()
	return Basis(y.cross(z), y, z)


## A trunk, and the head on its neck, which turns to look as far as a neck can.
func _put_torso(k: int, xf: Transform3D, f: Face, dt: float, neck_yaw := 1.2, neck_pitch := 1.1) -> void:
	var t := torsos[k]
	var breath := 1.0 + 0.018 * sin(Senses.now * 1.7 + k * 1.9)
	torso_view.put(k, xf.basis * Basis.from_scale(Vector3(breath, 1.0, breath * breath) * t.size), xf.origin, 0.0, 0.0, k * 0.83 + 0.2, 0.0)
	if f == null:
		return
	var neck := xf.translated_local((Torso.NECK + Vector3(0, 0.055, 0)) * t.size)
	var want := neck.basis.inverse() * neck.origin.direction_to(mind.attention)
	var yaw := clampf(atan2(want.x, maxf(want.z, 0.05) if neck_yaw < 1.6 else want.z), -neck_yaw, neck_yaw)
	var pitch := clampf(asin(clampf(want.y, -1.0, 1.0)), -0.7, neck_pitch)
	f.neck = f.neck.lerp(Vector2(yaw, pitch), 1.0 - exp(-1.1 * dt))
	neck.basis = neck.basis * Basis(Vector3.UP, f.neck.x) * Basis(Vector3.RIGHT, -f.neck.y) * Basis.from_scale(Vector3.ONE * f.scale)
	neck = neck.translated_local(Vector3(0, 0.03, 0.0))
	f.tick(dt, neck, mind.attention, distress)
	f.put(head_view, faces.find(f), neck)


func _line(a: Vector3, b: Vector3, c: Color) -> void:
	if draw_debug:
		debug_lines.append(a)
		debug_lines.append(b)
		debug_colors.append(c)
		debug_colors.append(c)
