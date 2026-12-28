extends SceneTree
## Movement tests. Every claim the README makes about the creatures is checked
## here by running them.
##   godot --headless --path . -s tests/run_tests.gd               all
##   godot --headless --path . -s tests/run_tests.gd -- mass spine  some

const DT := 1.0 / 60.0

var cave: CaveField
var failures := 0


func _init() -> void:
	cave = CaveField.create(CaveLayout.laboratory(), true)
	var only := OS.get_cmdline_user_args()
	for m in get_method_list():
		var n: String = m.name
		if not n.begins_with("test_"):
			continue
		if not only.is_empty() and not Array(only).any(func(o: String) -> bool: return n.contains(o)):
			continue
		Senses.reset()
		var before := failures
		call(n)
		print("%s  %s" % ["ok  " if failures == before else "FAIL", n.trim_prefix("test_").replace("_", " ")])
	print("%d failures" % failures)
	quit(1 if failures else 0)


func check(ok: bool, what: String) -> void:
	if not ok:
		failures += 1
		print("      not true: ", what)


func grow(cfg: CreatureConfig, at: Vector3, to := Vector3.INF) -> Creature:
	var c := Creature.spawn(cfg, cave, at, true)
	if to != Vector3.INF:
		c.mind.command(to)
	return c


## Runs until `until` returns true. Returns seconds taken, or -1.
func run(c: Creature, seconds: float, until := Callable()) -> float:
	for i in int(seconds / DT):
		Senses.tick(DT)
		c.advance(DT)
		if until.is_valid() and until.call():
			return i * DT
	return -1.0


func test_cave_tunnels_are_open() -> void:
	for t in cave.layout.tunnels:
		var least := INF
		for i in 21:
			least = minf(least, cave.dist(t.from.lerp(t.to, i / 20.0)))
		check(least > 0.5, "%s to %s has %.2f m of clearance" % [cave.layout.rooms[t.a].name, cave.layout.rooms[t.b].name, least])


func test_hub_walks_onto_the_ceiling() -> void:
	var c := grow(CreatureConfig.ceiling_crawler(), cave.layout.at("nave"), cave.layout.at("south gallery")) as HubPlan
	var slid := [0.0]
	var stretched := [0.0]
	var held := {}
	var t := run(c, 40.0, func() -> bool:
		for l in c.limbs:
			if l.state == Limb.PLANTED:
				if held.has(l.index):
					slid[0] = maxf(slid[0], l.target.distance_to(held[l.index]))
				held[l.index] = l.target
			else:
				held.erase(l.index)
			for j in l.bones.size():
				stretched[0] = maxf(stretched[0], absf(l.joints[j].distance_to(l.joints[j + 1]) / l.bones[j] - 1.0))
		return c.frame.y.y < -0.7)
	check(t > 0.0, "it hung upside down within 40 s")
	check(slid[0] < 0.001, "planted feet never slide (moved %.3f m)" % slid[0])
	check(stretched[0] < 0.12, "bones keep their length (worst %.0f%%)" % (stretched[0] * 100.0))
	print("      upside down after %.1f s, falls %d" % [t, c.falls])


func test_hub_falls_when_it_cannot_hold_its_weight() -> void:
	var c := grow(CreatureConfig.ceiling_crawler(), cave.layout.at("nave"), cave.layout.at("south gallery")) as HubPlan
	run(c, 40.0, func() -> bool: return c.frame.y.y < -0.7)
	var high := c.pos.y
	var falls := c.falls
	c.cfg.grip = 0.04
	run(c, 3.0)
	check(c.falls > falls, "weak grip makes it fall")
	check(c.pos.y < high - 2.0, "it came down (%.1f to %.1f)" % [high, c.pos.y])
	c.cfg.grip = 1.0
	var t := run(c, 6.0, func() -> bool: return not c.falling and c.planted >= 5)
	check(t >= 0.0, "it gets back on its feet")


func test_hub_with_140_legs() -> void:
	var c := grow(CreatureConfig.multitude(), cave.layout.at("nave"), cave.layout.at("pillar hall")) as HubPlan
	var usec := [0]
	var t := run(c, 110.0, func() -> bool:
		usec[0] += c.sim_usec
		return c.pos.distance_to(cave.layout.at("pillar hall")) < 6.0)
	check(t > 0.0, "it crosses the low gallery")


func test_spine_respects_its_joints() -> void:
	var c := grow(CreatureConfig.long_one(), cave.layout.at("east gate"), cave.layout.at("sump")) as SpinePlan
	var worst := [0.0, 0.0, 0.0]
	var over := [0, 0]
	run(c, 20.0, func() -> bool:
		for i in c.n - 1:
			worst[0] = maxf(worst[0], absf(c.p[i].distance_to(c.p[i + 1]) / c.seg_len - 1.0))
			if i > 0:
				var bend := (c.p[i - 1] - c.p[i]).angle_to(c.p[i] - c.p[i + 1]) / c.max_bend()
				worst[1] = maxf(worst[1], bend)
				over[0] += int(bend > 1.15)
				over[1] += 1
			worst[2] = maxf(worst[2], c.radius[i] - cave.dist(c.p[i]))
		return false)
	check(worst[0] < 0.25, "segments stay connected (worst stretch %.0f%%)" % (worst[0] * 100.0))
	var share: float = 100.0 * over[0] / over[1]
	check(worst[1] < 2.0 and share < 2.0, "joints respect their limit (worst %.2fx, over it %.1f%% of the time)" % [worst[1], share])
	check(worst[2] < 0.35, "body stays out of the rock (worst %.2f m)" % worst[2])
	print("      stretch %.0f%%, bend %.2fx limit at worst and over it %.1f%% of the time, overlap %.2f m" % [worst[0] * 100.0, worst[1], share, worst[2]])


## The heart of the Long One: same animal, same corner, different spine.
func test_spine_stiffness_decides_which_corners_it_can_take() -> void:
	var times := {}
	for flex in [0.6, 0.05]:
		var cfg := CreatureConfig.long_one()
		cfg.flexibility = flex
		var c := grow(cfg, cave.layout.at("east gate"), cave.layout.at("cellar")) as SpinePlan
		times[flex] = run(c, 60.0, func() -> bool: return minf(c.p[0].distance_to(cave.layout.at("cellar")), c.p[c.n - 1].distance_to(cave.layout.at("cellar"))) < 5.0)
		print("      turning circle %.1f m: %s, %d jams, %d corners given up on" % [c.turning_radius(),
				"arrived in %.0f s" % times[flex] if times[flex] >= 0.0 else "never arrived", c.jams, c.refused.size() / 2])
	check(times[0.6] >= 0.0, "a supple one gets through the crook")
	check(times[0.05] < 0.0 or times[0.05] > times[0.6] * 1.3, "a stiff one is beaten or badly delayed")


## No hidden engine: in free fall it must not be able to go anywhere.
func test_mass_cannot_propel_itself_in_mid_air() -> void:
	var c := grow(CreatureConfig.amalgamation(), cave.layout.at("nave"), cave.layout.at("east gate")) as MassPlan
	for i in MassPlan.N:
		c.p[i] += Vector3.UP * 12.0
	c.com += Vector3.UP * 12.0
	c.v.fill(Vector3.ZERO)
	c.com_v = Vector3.ZERO
	c.spin = Vector3.ZERO
	var fastest := [0.0]
	run(c, 0.9, func() -> bool:
		if c.limbs.all(func(l: Limb) -> bool: return l.state != Limb.PLANTED):
			fastest[0] = maxf(fastest[0], Vector2(c.com_v.x, c.com_v.z).length())
		return false)
	check(fastest[0] < 0.05, "no sideways speed without contact (%.3f m/s)" % fastest[0])


func test_mass_travels_by_rolling() -> void:
	var c := grow(CreatureConfig.amalgamation(), cave.layout.at("nave"), cave.layout.at("east bend")) as MassPlan
	var turned := [0.0]
	var t := run(c, 40.0, func() -> bool:
		turned[0] += c.spin.length() * DT
		return c.com.distance_to(cave.layout.at("east bend")) < 6.0)
	check(t > 0.0, "it arrives")
	check(turned[0] > TAU * 1.5, "it turned over %.1f times on the way" % (turned[0] / TAU))
	print("      42 m in %.0f s, %.1f revolutions" % [t, turned[0] / TAU])


func test_mass_squeezes_through_a_tunnel_narrower_than_itself() -> void:
	var c := grow(CreatureConfig.amalgamation(), cave.layout.at("elbow"), cave.layout.at("crook")) as MassPlan
	var thin := [1.0]
	var t := run(c, 40.0, func() -> bool:
		thin[0] = minf(thin[0], c.squeeze)
		return c.com.distance_to(cave.layout.at("crook")) < 5.5)
	check(t > 0.0, "it gets through")
	check(thin[0] < 0.85, "it had to thin itself to %.0f%%" % (thin[0] * 100.0))


func test_mass_bracing_softens_a_collision() -> void:
	var result := []
	for skill in [0.0, 1.0]:
		var disorder := 0.0
		var used := 0
		for s in range(2, 6):
			var cfg := CreatureConfig.amalgamation()
			cfg.rng_seed = s
			cfg.brace_skill = skill
			var c := grow(cfg, Vector3(2, 3, -2), Vector3(2, 1.5, -2)) as MassPlan
			run(c, 1.0)
			var push := Vector3(-0.75, 0, 0.66).normalized() * 8.0
			for i in MassPlan.N:
				c.v[i] += push
			c.com_v += push
			var worst := [0.0, 0]
			run(c, 4.0, func() -> bool:
				worst[0] = maxf(worst[0], c.disorder)
				worst[1] = maxi(worst[1], c.braced)
				return false)
			disorder += worst[0] / 4.0
			used = maxi(used, worst[1])
		result.append(disorder)
		print("      skill %.0f: up to %d arms out, left %.0f%% disorganised" % [skill, used, disorder * 100.0])
	check(result[1] < result[0] * 0.7, "bracing leaves it less stunned")


func test_mind_hears_then_listens_then_investigates() -> void:
	var c := grow(CreatureConfig.long_one(), cave.layout.at("nave"))
	run(c, 0.5)
	var where := c.eye() + Vector3(-6, 1, 0)
	Senses.make_noise(where, 20.0)
	var t := run(c, 1.0, func() -> bool: return c.mind.state == Mind.LISTEN)
	check(t >= 0.0, "it stops to listen")
	t = run(c, 4.0, func() -> bool: return c.mind.state == Mind.INVESTIGATE)
	check(t >= 0.0 and c.mind.goal.distance_to(where) < 0.1, "then goes to the place")


func test_mind_light_repels_the_crawler_and_draws_the_mass() -> void:
	for pair in [[CreatureConfig.ceiling_crawler(), Mind.RECOIL], [CreatureConfig.amalgamation(), Mind.PURSUE]]:
		Senses.reset()
		var c := grow(pair[0], cave.layout.at("nave"))
		var b := Senses.Beam.new()
		b.pos = c.centre() + Vector3(0, 1, 7)
		b.dir = b.pos.direction_to(c.centre())
		b.cos_angle = 0.9
		b.reach = 30.0
		Senses.beams.append(b)
		var t := run(c, 3.0, func() -> bool: return c.mind.state == pair[1])
		check(t >= 0.0, "%s should be %s" % [c.cfg.title, Mind.NAMES[pair[1]]])


## Things nobody designed still have to obey the world.
func test_unknown_organisms_survive() -> void:
	for s in range(100, 118):
		Senses.reset()
		var c := grow(CreatureConfig.random(s), cave.layout.at("nave"))
		run(c, 8.0)
		var at := c.centre()
		check(at.is_finite(), "organism %d stays finite" % s)
		check(cave.dist(at) > -0.2, "organism %d stays inside the cave (%.2f)" % [s, cave.dist(at)])


func test_mind_all_three_reach_someone_standing_still() -> void:
	for cfg: CreatureConfig in [CreatureConfig.amalgamation(), CreatureConfig.long_one(), CreatureConfig.ceiling_crawler()]:
		Senses.reset()
		var c := grow(cfg, cave.layout.at("nave"))
		Senses.prey_present = true
		Senses.prey = Vector3(-9, 1.6, 1)
		var t := run(c, 80.0, func() -> bool: return c.distance_to(Senses.prey) < 0.9)
		check(t >= 0.0, "%s gets there" % cfg.title)
		print("      %s: %.0f s" % [cfg.title, t])


## Arms may not sprout. Every bone keeps its length whether the limb is folded
## away, unfolding or at work, and no joint jumps.
func test_mass_limbs_unfold_at_full_length() -> void:
	var c: MassPlan = Creature.spawn(CreatureConfig.amalgamation(), cave, cave.layout.at("nave"), true)
	c.mind.command(cave.layout.at("east bend"))
	var worst := 0.0
	var jump := 0.0
	var who := ""
	var was: Array[Vector3] = []
	for l in c.limbs:
		was.append(l.hand() - c.com)
	for i in 600:
		Senses.tick(DT)
		c.advance(DT)
		for k in c.limbs.size():
			var l := c.limbs[k]
			for j in l.bones.size():
				worst = maxf(worst, absf(l.joints[j].distance_to(l.joints[j + 1]) / l.bones[j] - 1.0))
			if i > 5:
				var d := (l.hand() - c.com).distance_to(was[k])
				if d > jump:
					jump = d
					who = "limb %d state %d tuck %.2f step %d" % [k, l.state, l.tuck, i]
			was[k] = l.hand() - c.com
	print("      bones off by %d%% at worst, fastest hand %.2f m per step (%s)" % [roundi(worst * 100.0), jump, who])
	check(worst < 0.25, "a bone changed length by %d%%" % roundi(worst * 100.0))
	check(jump < 0.6, "a hand jumped %.2f m in one step" % jump)


# --- The Hollow ----------------------------------------------------------------------------

var _hollow: CaveField


func hollow() -> CaveField:
	if _hollow == null:
		_hollow = CaveField.create(CaveLayout.hollow())
	return _hollow


func test_hollow_tunnels_are_open() -> void:
	var l := hollow().layout
	for t in l.tunnels:
		var least := INF
		for i in 21:
			least = minf(least, _hollow.dist(t.from.lerp(t.to, i / 20.0)))
		check(least > 0.5, "%s to %s has %.2f m of clearance" % [l.rooms[t.a].name, l.rooms[t.b].name, least])


## The player finds the way by ear, so the way there has to get louder.
func test_hollow_singing_grows_along_the_way() -> void:
	var out := Acoustics.new()
	out.setup(hollow())
	var last := INF
	for r in ["camp", "kink", "cathedral", "nest", "maw"]:
		out.ear = _hollow.layout.at(r)
		out.survey()
		var h := out.hear(_hollow.layout.at("hall"))
		check(h.distance < last - 5.0, "from %s it is %.0f m, nearer than before (%.0f)" % [r, h.distance, last])
		last = h.distance
	out.free()


func test_hollow_hands_run_from_the_light_and_gather_behind() -> void:
	var v := Vermin.new()
	var out := Acoustics.new()
	out.setup(hollow())
	v.setup(_hollow, out)
	var torch := SpotLight3D.new()
	torch.visible = false
	var eye := _hollow.layout.at("nest") + Vector3(0, 0.5, 0)
	var look := Vector3(1, 0, 0)
	torch.basis = Basis.looking_at(look)
	for i in 1200:
		Senses.tick(0.05)
		v.tick(0.05, eye, look, torch)
	var behind := 0
	var front := 0
	var bad := 0
	for o in v._all:
		if not o.out:
			continue
		var d := o.pos - eye
		behind += int(d.length() < 7.0 and d.dot(look) < 0.0)
		front += int(d.length() < 7.0 and d.dot(look) > 0.0)
		bad += int(absf(_hollow.dist(o.pos)) > 0.35)
	check(behind > front, "more gather behind (%d) than in front (%d)" % [behind, front])
	check(bad == 0, "they stay on the walls (%d are off them)" % bad)
	# Now turn round, with a light.
	look = Vector3(-1, -0.7, 0).normalized()
	torch.basis = Basis.looking_at(look)
	torch.visible = true
	var lit := func() -> int:
		var n := 0
		for o in v._all:
			n += int(o.out and o.pos.distance_to(eye) < 9.0 and eye.direction_to(o.pos).dot(look) > 0.9)
		return n
	var before: int = lit.call()
	for i in 50:
		Senses.tick(0.05)
		v.tick(0.05, eye, look, torch)
	var after: int = lit.call()
	check(before > 2 and after <= before / 2, "the light clears them (%d, then %d)" % [before, after])
	print("      %d behind, %d in front; %d in the light, then %d" % [behind, front, before, after])
	v.free()
	out.free()
	torch.free()


func test_graft_stays_in_its_wall() -> void:
	var c: GraftPlan = Creature.spawn(CreatureConfig.choir(), hollow(), _hollow.layout.at("nest"), true)
	var rooted := c.at
	Senses.prey_present = true
	Senses.prey = c.centre() + c.out * 1.8
	var seen := [0.0, 0]
	run(c, 20.0, func() -> bool:
		for l in c.limbs:
			seen[0] = maxf(seen[0], l.root.distance_to(l.hand()) / l.length)
			seen[1] += int(l.state == Limb.REACH)
		return false)
	check(c.at == rooted, "it is where it was")
	check(seen[0] < 1.05, "nothing stretches (%.2f)" % seen[0])
	check(seen[1] > 0, "it reaches for whoever is there")


# --- The larger cave -----------------------------------------------------------------------

func test_deep_cave_is_open_and_baked() -> void:
	var l := CaveLayout.deep()
	check(CaveBake.find(l) != null, "the bake matches the layout; run tools/bake.gd")
	check(CaveBake.find(CaveLayout.hollow()) != null, "so does the bake of The Hollow")
	var deep := CaveField.create(l)
	for t in l.tunnels:
		var least := INF
		for i in 21:
			least = minf(least, deep.dist(t.from.lerp(t.to, i / 20.0)))
		check(least > 0.4, "%s to %s has %.2f m of clearance" % [l.rooms[t.a].name, l.rooms[t.b].name, least])
	for d in l.pitches:
		var fall := deep.trace(d.line, Vector3.DOWN, 60.0)
		check(fall > 8.0, "%s is a drop of %.1f m" % [d.name, fall])
		check(Vector2(d.top.x - d.line.x, d.top.z - d.line.z).length() > d.hole + 0.5, "%s can be stood beside" % d.name)
	# With no rope but the one that is there, the coil can be reached.
	var seen := {l.find("mouth"): true}
	var next := [l.find("mouth")]
	while not next.is_empty():
		var r: int = next.pop_back()
		for ti in l.links[r]:
			var t := l.tunnels[ti]
			var o := t.b if t.a == r else t.a
			var ends := [l.rooms[r].name, l.rooms[o].name]
			if not seen.has(o) and (not t.climb or "brink" in ends and "wade" in ends):
				seen[o] = true
				next.append(o)
	check(seen.has(l.find("old camp")), "the old camp can be reached with the rope that is there")
	check(not seen.has(l.find("chasm")), "the lower cave cannot")


## Shapes kept on disk are what the code would make now. If this fails, run
## tools/forms.gd.
func test_kept_forms_are_current() -> void:
	var makers := {hand = MeshForge._make_hand, foot = MeshForge._make_foot, torso = MeshForge._make_torso.bind(false),
			head_3 = MeshForge._make_head.bind(3), head_4 = MeshForge._make_head.bind(4), drifter = MeshForge._make_drifter,
			skitter_11 = MeshForge._make_skitter.bind(11)}
	for k: String in makers:
		check(ResourceLoader.exists(Forms.DIR + k + ".res"), k + " is kept")
		var kept: Array = load(Forms.DIR + k + ".res").surface_get_arrays(0)
		var now: Array = makers[k].call().surface_get_arrays(0)
		var off := 0.0
		for i in now[Mesh.ARRAY_VERTEX].size():
			off = maxf(off, kept[Mesh.ARRAY_VERTEX][i].distance_to(now[Mesh.ARRAY_VERTEX][i]))
		check(kept[Mesh.ARRAY_INDEX] == now[Mesh.ARRAY_INDEX] and off < 0.001, "%s is as it would be made now (off by %.4f)" % [k, off])
	MassSurface._prepare_skin()
	for f in DirAccess.get_files_at(Forms.DIR):
		if f.begins_with("dressing_") or f.begins_with("gore_"):
			var of: CaveLayout = CaveLayout.deep() if "_deep_" in f else CaveLayout.hollow()
			check(of.key().md5_text().left(8) in f, f + " lies in the cave as it is now")
		elif f.ends_with(".bin"):
			check(Forms.numbers(f.get_basename(), Callable()).size() == MassSurface._n.size() * 8, f + " fits a skin")


func test_families_upright_stands_walks_and_goes_low() -> void:
	var c: UprightPlan = grow(CreatureConfig.upright(), cave.layout.at("nave"))
	c.mind.command(c.pos)
	run(c, 2.0)
	check(c.vel.length() < 0.05, "it can stand still")
	c.close_enough = 0.5
	c.mind.command(cave.layout.at("east gate"))
	var flying := 0
	var steps := 0
	for i in 60 * 30:
		Senses.tick(DT)
		c.advance(DT)
		steps += 1
		flying += int(c.limbs[0].state == Limb.SWING and c.limbs[1].state == Limb.SWING)
	check(c.pos.distance_to(cave.layout.at("east gate")) < 3.0, "it gets there, %.1f m off" % c.pos.distance_to(cave.layout.at("east gate")))
	check(flying == 0, "one foot is always on the ground (%d of %d steps)" % [flying, steps])
	var tall := c.eye().y - c.pos.y
	c.want_low = 1.0
	c.mind.command(cave.layout.at("nave"))
	run(c, 6.0)
	check(c.eye().y - c.pos.y < tall * 0.65, "frightened, its head is at %.1f m rather than %.1f" % [c.eye().y - c.pos.y, tall])
	check(c.vel.length() > 1.5, "and it is quicker, %.1f m/s" % c.vel.length())


func test_families_walker_hangs_on() -> void:
	var c: HubPlan = grow(CreatureConfig.wall_walker(), cave.layout.at("east bend"))
	c.hangs = true
	var at := cave.layout.at("east bend")
	var roof := at + Vector3.UP * (cave.trace(at, Vector3.UP, 30.0) - 0.05)
	c.place(roof)
	c.mind.command(roof)
	var held := 0.0
	for i in 60 * 20:
		Senses.tick(DT)
		c.advance(DT)
		held += c.planted / 1200.0
	check(c.falls == 0 and c.frame.y.y < -0.3, "it hangs there, up is %.2f, falls %d" % [c.frame.y.y, c.falls])
	print("      %.1f of %d limbs holding on average" % [held, c.limbs.size()])


func test_families_burrower_comes_and_goes() -> void:
	var c: BurrowPlan = grow(CreatureConfig.burrower(), cave.layout.at("south gallery"))
	var hole := cave.layout.at("south gallery") + Vector3.DOWN * cave.trace(cave.layout.at("south gallery"), Vector3.DOWN, 9.0)
	c.enter_at(hole + Vector3.DOWN * 2.6, Vector3.UP)
	check(c.under, "it starts below")
	c.way = [[hole + Vector3.DOWN * 0.4, true], [hole + Vector3(0.5, 0.2, 0), false], [hole + Vector3(2.4, 0.3, 0), false]]
	run(c, 9.0)
	check(not c.under and c.way.is_empty(), "it comes out")
	c.way = [[hole + Vector3.UP * 0.1, false], [hole + Vector3.DOWN * 0.6, true], [hole + Vector3.DOWN * 3.4, true]]
	run(c, 9.0)
	check(c.under and c.way.is_empty(), "and goes back")


func test_families_small_ones_mind_light() -> void:
	var deep := CaveField.create(CaveLayout.deep())
	var sound := Acoustics.new()
	root.add_child(sound)
	sound.setup(deep)
	Life.reset()
	var s := Skitters.new()
	root.add_child(s)
	s.setup(deep, sound, ["fossil"])
	var torch := SpotLight3D.new()
	root.add_child(torch)
	var food := s.sites[0].food
	var eye := food + Vector3(2.5, 1.4, 1.5)
	s._wake(s.sites[0], false)
	torch.basis = Basis.looking_at(Vector3(0.2, 1, 0).normalized(), Vector3.RIGHT)
	var out := func() -> int: return s.sites[0].ones.reduce(func(n: int, o: Skitters.One) -> int: return n + int(o.state != Skitters.HID), 0)
	var before: int = out.call()
	torch.basis = Basis.looking_at(eye.direction_to(food))
	for i in 60 * 5:
		Senses.tick(DT)
		s.tick(DT, eye + Vector3(0.02 * (i % 2), 0, 0) * 3.0, -torch.basis.z, torch)
	var after: int = out.call()
	print("      %d eating, then %d in the light" % [before, after])
	check(before >= 5 and after <= before / 3, "they go")
	var d := Drifters.new()
	root.add_child(d)
	d.setup(deep, sound, {"pasture": 3})
	var o := d.all[0]
	eye = deep.layout.at("pasture")
	o.pos = eye + Vector3(0, 0.4, 4.0)
	o.home = o.pos
	torch.basis = Basis.looking_at(eye.direction_to(o.pos))
	var was := o.pos.distance_to(eye)
	for i in 60 * 5:
		Senses.tick(DT)
		torch.basis = Basis.looking_at(eye.direction_to(o.pos))
		d.tick(DT, eye, torch)
	print("      a drifter %.1f m away in the light is %.1f m away five seconds later" % [was, o.pos.distance_to(eye)])
	check(o.pos.distance_to(eye) > was + 0.4, "it drifts away from the light")
