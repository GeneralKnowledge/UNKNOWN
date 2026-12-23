extends SceneTree
## Checks on heredity: that a blueprint grows the body it describes, that
## relatives share what was not changed, and that changes have consequences.
##   godot --headless --path . -s tests/life.gd [-- part of a name ...]

const DT := 1.0 / 60.0
var failures := 0


func _initialize() -> void:
	await process_frame
	var only := OS.get_cmdline_user_args()
	Catalogue.path = "user://test_catalogue.json"
	for m in get_method_list():
		var n: String = m.name
		if not n.begins_with("test_") or (not only.is_empty() and not Array(only).any(func(o: String) -> bool: return n.contains(o))):
			continue
		var before := failures
		call(n)
		print("%s  %s" % ["ok  " if failures == before else "FAIL", n.trim_prefix("test_").replace("_", " ")])
	print("%d failures" % failures)
	quit(1 if failures else 0)


func check(ok: bool, what: String) -> void:
	if not ok:
		failures += 1
		print("      not true: ", what)


func dice(s: int) -> RandomNumberGenerator:
	var r := RandomNumberGenerator.new()
	r.seed = s
	return r


func tried(cfg: CreatureConfig, kind: String) -> Dictionary:
	var t := Trials.new(cfg, kind)
	while not t.advance(100000):
		pass
	return t.found


func test_a_record_survives_being_written_down() -> void:
	var r := dice(3)
	for cfg in CreatureConfig.presets():
		var o := Organism.of(cfg)
		for _k in 6:
			o = Mutation.wander(o, r, 2)
		var text := JSON.stringify(o.to_data())
		var back := Organism.from_data(JSON.parse_string(text))
		check(Organism.compare(o.genes, back.genes).is_empty() and o.genes.size() == back.genes.size(), "%s comes back the same: %s" % [cfg.title, Organism.compare(o.genes, back.genes)])
		for t: String in o.genes:
			check(typeof(o.genes[t]) == typeof(back.genes[t]), "%s keeps its type" % t)
		check(back.history.size() == o.history.size() and back.parents == o.parents, "and its history")


func test_every_preset_grows_the_same_from_its_record() -> void:
	var cave := Trials.ground("walk")
	for cfg in CreatureConfig.presets():
		var a := Creature.spawn(cfg, cave, Vector3(0, 1, 0), true)
		var b := Creature.spawn(Organism.of(cfg).express(), cave, Vector3(0, 1, 0), true)
		check(a.limbs.size() == b.limbs.size(), "%s: as many limbs" % cfg.title)
		var worst := 0.0
		for i in a.limbs.size():
			worst = maxf(worst, absf(a.limbs[i].length - b.limbs[i].length))
		check(worst < 0.0001, "%s: the same limbs (%.3f m out)" % [cfg.title, worst])
		a.free()
		b.free()


func test_what_was_not_changed_stays_the_same() -> void:
	var cave := Trials.ground("walk")
	var o := Organism.of(CreatureConfig.six()).child()
	var more := Mutation.apply(o, "Another pair of legs", dice(1))
	var a := Creature.spawn(o.express(), cave, Vector3(0, 1, 0), true)
	var b := Creature.spawn(more.express(), cave, Vector3(0, 1, 0), true)
	check(b.limbs.size() == a.limbs.size() + 2, "two more limbs (%d, %d)" % [a.limbs.size(), b.limbs.size()])
	for i in a.limbs.size():
		check(a.limbs[i].length == b.limbs[i].length and a.limbs[i].has_hand == b.limbs[i].has_hand, "limb %d is the one it was" % i)
	check(not b.limbs[6].has_hand and not b.limbs[7].has_hand, "the new ones are legs")
	check(more.history.size() == 1 and more.history[0].changes.size() == 3, "all of it is written down: %s" % [more.history])
	a.free()
	b.free()


func test_every_mutation_works_on_every_body_it_is_offered_to() -> void:
	var r := dice(11)
	var cave := Trials.ground("walk")
	var done := 0
	for cfg in CreatureConfig.presets():
		var o := Organism.of(cfg)
		for m in Mutation.possible(cfg.plan):
			var c := Mutation.apply(o, m, r)
			if c == null:
				continue
			done += 1
			var body := Creature.spawn(c.express(), cave, Vector3(0, 1.2, 0), true)
			body.mind.command(Vector3(15, 1, 0))
			for _i in 90:
				Senses.tick(DT)
				body.advance(DT)
			check(body.centre().is_finite() and body.centre().length() < 60.0, "%s, %s: still in one piece at %v" % [cfg.title, m, body.centre()])
			for l in body.limbs:
				if not l.tip.is_finite():
					check(false, "%s, %s: a limb went to %v" % [cfg.title, m, l.tip])
					break
			body.free()
	print("      %d mutated bodies grown and walked" % done)


func test_locked_traits_are_left_alone() -> void:
	var r := dice(5)
	for k in 30:
		var o := Organism.of(CreatureConfig.presets()[k % 10])
		var c := Mutation.wander(o, r, 3, {"Anatomy": true, "skin_tone": true}, 0.2)
		var ref := o.child()
		for ch: Dictionary in Organism.compare(ref.genes, c.genes):
			var spec: Variant = CreatureConfig.SPECS.get(ch.trait)
			check(spec != null and Organism.KIND_OF[spec[1]] != "Anatomy" and ch.trait != "skin_tone" or ch.trait == "habit", "%s was locked" % ch.trait)
		var d := Mutation.reroll(o, "Everything", r, {"limb_count": true, "Anatomy": true})
		check(d.express().plan == o.express().plan and d.express().limb_count == o.express().limb_count, "a new roll keeps what is locked")


func test_weight_and_balance_have_consequences() -> void:
	var six := CreatureConfig.six()
	var base := tried(six, "walk")
	var heavy := CreatureConfig.six()
	heavy.density = 4.0
	heavy.body_size = 0.75
	var weighed := tried(heavy, "walk")
	check(weighed.speed < base.speed, "a heavy body on the same legs is slower (%.2f, %.2f)" % [weighed.speed, base.speed])
	var tail := CreatureConfig.six()
	tail.tails = 3
	tail.tail_length = 3.0
	tail.limb_thickness = 0.13
	var dragged := tried(tail, "turn")
	var quick := tried(six, "turn")
	check(dragged.turn > quick.turn, "three long tails make it slow to turn (%.1f s, %.1f s)" % [dragged.turn, quick.turn])
	var odd := CreatureConfig.six()
	odd.limb_edits = {1: {"length": 2.2}, 3: {"length": 0.45}, 5: {"length": 0.45}}
	var lame := tried(odd, "walk")
	check(lame.steady < base.steady, "legs that do not match cost it balance (%d%%, %d%%)" % [lame.steady, base.steady])
	print("      six limbs %s, heavy %s, uneven %s" % [base, weighed, lame])


func test_trials_tell_bodies_apart() -> void:
	var six := CreatureConfig.six()
	var small := CreatureConfig.six()
	small.body_size = 0.3
	var big := CreatureConfig.six()
	big.body_size = 1.1
	big.grip = 3.0
	big.strength = 3.0
	var a := tried(small, "squeeze")
	var b := tried(big, "squeeze")
	check(a.squeeze < b.squeeze, "the small one gets through less (%.2f, %.2f)" % [a.squeeze, b.squeeze])
	var weak := CreatureConfig.six()
	weak.grip = 0.1
	var up := tried(six, "climb")
	var down := tried(weak, "climb")
	check(up.climb > 120.0 and down.climb < up.climb, "grip decides what it can hang from (%d, %d)" % [up.climb, down.climb])
	var shy := CreatureConfig.six()
	shy.light_response = -1.0
	var bold := CreatureConfig.six()
	bold.light_response = 0.0
	var s := tried(shy, "dark")
	var l := tried(bold, "dark")
	check(s.dark < l.dark, "one that hates light gets out of it sooner than one that does not mind (%.1f, %.1f)" % [s.dark, l.dark])
	print("      rough %s, turn %s" % [tried(six, "rough"), tried(six, "turn")])


func test_practice_helps() -> void:
	var o := Mutation.apply(Organism.of(CreatureConfig.six()), "Another pair of legs", dice(2))
	o = Mutation.apply(o, "Longer limbs all round", dice(2))
	var p := Trials.Practice.new(o)
	while not p.advance(100000):
		pass
	check(p.after.speed * (0.35 + p.after.steady / 100.0) >= p.before.speed * (0.35 + p.before.steady / 100.0), "it is no worse than before")
	print("      ", o.history.back().what)


func test_catalogue_keeps_individuals() -> void:
	Catalogue.open()
	Catalogue.all.clear()
	var o := Organism.of(CreatureConfig.upright())
	Catalogue.keep(o)
	var kid := Mutation.apply(o, "Grow a tail", dice(1))
	kid.resident = true
	Catalogue.keep(kid)
	Catalogue.reopen()
	check(Catalogue.all.size() == 2, "both were kept")
	check(Catalogue.children(o.id).size() == 1 and Catalogue.root_of(Catalogue.find(kid.id)).id == o.id, "the family is known")
	var wild := CreatureConfig.upright().sibling(99)
	var first := Catalogue.witness(wild, "ribs")
	var again := Catalogue.witness(wild, "roost")
	check(first == again and first.sightings.size() == 2, "met twice, it is one creature")
	var grown := Catalogue.find(first.id).express()
	check(grown.limb_count == wild.limb_count and grown.rng_seed == wild.rng_seed, "and the same body")
	check(Catalogue.residents().size() == 1, "one lives in the cave")
	for f: String in ["user://test_catalogue.json", "user://test_catalogue.json.old"]:
		DirAccess.remove_absolute(f)


func test_census() -> void:
	DirAccess.remove_absolute("user://test_catalogue.json")
	Catalogue.reopen()
	var o := Organism.of(CreatureConfig.six(), "grown")
	var rng := RandomNumberGenerator.new()
	rng.seed = 4
	o = Mutation.apply(o, "Lengthen one limb", rng)
	o.resident = true
	Catalogue.keep(o)
	Catalogue.reopen()
	var stage := Stage.new()
	stage.cave = CaveField.create(Vivarium.hall())
	stage.set_process(false)
	root.add_child(stage)
	stage.observer.cave = stage.cave
	stage.add_child(stage.observer)
	stage.add_child(stage.acoustics)
	stage.acoustics.setup(stage.cave)
	var census := Census.new()
	stage.add_child(census)
	census.setup(stage)
	check(census._homes.has(o.id), "a released specimen has somewhere to live")
	# Seen: written down once, not every half second.
	var c := stage.grow(o.express(), Vector3(0, 1, 0))
	census.watch(c)
	stage.observer.camera.look_at_from_position(Vector3(0, 1.5, 6), Vector3(0, 0.5, 0))
	for _i in 60:
		census.tick(0.1)
	var again := Catalogue.find(o.id)
	check(again.sightings.size() == 1, "a meeting is written down once (%d)" % again.sightings.size())
	check(Organism.compare(again.genes, o.genes).is_empty(), "and it is still the same body")
	# Somebody nobody made: remembered under its place in the cave.
	var wild := Census.identify(CreatureConfig.ceiling_crawler(), "the crawler")
	wild.limb_count = 9
	Catalogue.witness(wild, "station")
	Catalogue.reopen()
	check(Census.identify(CreatureConfig.ceiling_crawler(), "the crawler").limb_count == 9, "met again, it is the same one")
	stage.free()
