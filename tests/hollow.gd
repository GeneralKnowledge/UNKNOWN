extends Descent
## Checks on The Hollow: that every way it can start, turn and end holds up.
##   godot --headless --fixed-fps 60 --path . res://tests/hollow.tscn

const DT := 1.0 / 60.0
var failures := 0


func _init() -> void:
	deep = false


func check(ok: bool, what: String) -> void:
	if not ok:
		failures += 1
		print("      not true: ", what)


func _built() -> void:
	observer.set_physics_process(false)
	for m in get_method_list():
		var n: String = m.name
		if n.begins_with("test_"):
			var before := failures
			await call(n)
			print("%s  %s" % ["ok  " if failures == before else "FAIL", n.trim_prefix("test_").replace("_", " ")])
	print("%d failures" % failures)
	get_tree().quit(1 if failures else 0)


## Everything there is in the camp, and where, and what it is lit by.
func _look_round() -> Array:
	var all := []
	for key: String in camp._things:
		var p: Props = camp._things[key]
		for n in p.get_children():
			all.append([key, p.visible, (n as Node3D).transform.origin.snappedf(0.01), n.get_child_count() > 0])
	all.append([camp.lamp.light_color, camp.lamp.global_position.snappedf(0.01), camp.rule[1], camp.sleeper, (camp as FirstRoom)._glow[0].light_color])
	return all


func test_the_camp_is_always_the_same_camp() -> void:
	camp.right()
	await get_tree().process_frame
	var was := _look_round()
	var rng := RandomNumberGenerator.new()
	for how in 3:
		for which: String in FirstRoom.ODD[how]:
			camp.wrong(how + 1, rng, which)
			await get_tree().process_frame
			check(_look_round() != was or not camp._extra.is_empty(), "nothing is different when it is '%s'" % which)
			check(camp.lamp.is_inside_tree(), "no lantern when it is '%s'" % which)
			camp.right()
			await get_tree().process_frame
			check(_look_round() == was and camp._extra.is_empty(), "'%s' leaves something behind" % which)


func test_differences_do_not_repeat_until_all_were_seen() -> void:
	camp._seen.clear()
	var rng := RandomNumberGenerator.new()
	var met := {}
	for k: int in FirstRoom.ODD[0].size():
		camp.wrong(1, rng)
		met[camp.now] = true
	check(met.size() == FirstRoom.ODD[0].size(), "only %d of %d met" % [met.size(), FirstRoom.ODD[0].size()])
	camp.right()


func test_the_hole_is_a_hole() -> void:
	var q := camp.hole()
	check(cave.trace(q, Vector3.DOWN, 20.0) > 5.0, "it is %.1f m deep" % cave.trace(q, Vector3.DOWN, 20.0))
	check(cave.dist(q + Vector3(0, -1.0, 2.0)) > 0.2, "nowhere to stand by it")


func test_every_place_you_can_be_put_down_in() -> void:
	for place: String in ["heart", "pyre", "loft", "vigil", "nest", "ford", "shaft", "camp", "cells", "rites", "well", "ossuary", "twin"]:
		var at: Vector3 = hollow._landing(place)[0]
		check(cave.dist(at) > 0.5, "%s is %.2f m from rock" % [place, cave.dist(at)])
		check(cave.trace(at, Vector3.DOWN, 9.0) < 4.0, "%s has no floor" % place)


func test_nobody_sees_past_the_boards() -> void:
	for k in 72:
		var out := Vector3(sin(TAU * k / 72.0), 0, cos(TAU * k / 72.0)) * 5.4
		var q := camp.fence(camp.centre + out) - camp.centre
		var in_door := absf(absf(q.x) - FirstRoom.DOOR) < 0.7
		check(absf(q.x) < FirstRoom.SIDE - 0.3 and q.z < FirstRoom.BACK - 0.3 and (q.z > FirstRoom.FRONT + 0.3 or in_door), "somebody can stand at %v" % q)


func test_every_line_can_be_walked() -> void:
	for p in hollow.lines:
		# Where they come out of the wall they are not on their feet yet.
		var s := Procession.CRAWL if p.womb else 0.5
		while s < p.edge - 0.5:
			var d := cave.dist(p.at(s) + Vector3.UP * 0.9)
			check(d > 0.25, "%.2f m of room, %.0f m along a line of %d" % [d, s, p.count])
			s += 1.0


func test_beasts_have_nothing_human_and_stand_up() -> void:
	var at := cave.layout.at("cathedral")
	for kind in 4:
		for s in 6:
			var b := Creature.spawn(CreatureConfig.beast(s * 37 + kind, kind), cave, at, true) as BeastPlan
			check(b.faces.is_empty() and b.torsos.is_empty() and b.limbs.all(func(l: Limb) -> bool: return not l.has_hand), "one has a person in it")
			b.mind.command(at + Vector3(6, 0, 2))
			for k in 240:
				Senses.tick(DT)
				b.advance(DT)
			check(b.pos.is_finite() and b.eye().is_finite(), "kind %d seed %d is nowhere" % [kind, s])
			check(absf(b.pos.y - b._ground(b.pos).y) < 0.3, "kind %d seed %d is not on the floor" % [kind, s])
			check(b.pos.distance_to(at + Vector3.DOWN * 1.6) > 1.0, "kind %d seed %d has not gone anywhere" % [kind, s])
			b.free()


func test_a_beast_can_die_once() -> void:
	var b := Creature.spawn(CreatureConfig.beast(5, 0), cave, cave.layout.at("cathedral"), true) as BeastPlan
	for k in 5:
		b.hurt(0.4, b.centre() + Vector3.RIGHT)
	check(b.act == BeastPlan.Do.DEAD, "it is still alive")
	b.set_act(BeastPlan.Do.ROAM)
	check(b.act == BeastPlan.Do.DEAD, "it got up again")
	b.free()


func test_the_two_kinds_fight_and_it_ends() -> void:
	var f := director.feud
	observer.camera.position = cave.layout.at("cathedral") + Vector3(0, 0, 6)
	f._rng.seed = 3
	f.start_over()
	f.meet(Director.Part.CRAWLER, cave.layout.at("cathedral") + Vector3(-12, 0, -4))
	for k in 60 * 95:
		director.tick(DT)
		advance(DT)
		if not f.on():
			break
	check(f.bites > 0 and f.blows > 0, "%d bites and %d blows" % [f.bites, f.blows])
	check(not f.on(), "it is still going on")
	check(not director.takes(f.beasts[0]), "a beast would take hold of you")


func test_the_snake_keeps_to_the_river() -> void:
	var s := 0.0
	while s < Serpent._round():
		var p := Serpent.track(s)
		check(p.distance_to(Serpent.track(s + 0.5)) < 0.75, "it jumps at %.1f" % s)
		check(cave.dist(p + Vector3.UP * 0.4) > 0.3, "it is in the rock at %v" % p)
		s += 0.5


func test_faces_come_no_faster_than_three_a_second() -> void:
	var a := hollow.arena
	observer.stand_at(cave.layout.at("arena") + Vector3(0, 0, 3), 0.0)
	a._seat()
	a.on = true
	a.t = 0.0
	a.shows_faces_now = true
	var when := []
	var now := 0.0
	while a.t < 9.0 + Litany.END - 1.0:
		var n := a.flashes
		a.t += DT
		a.fever = clampf((a.t - 9.0) / Litany.END, 0.0, 1.0)
		a._show(DT)
		now += DT
		if a.flashes > n:
			when.append(now)
	check(when.size() > 8, "only %d faces" % when.size())
	for i in when.size() - 1:
		check(when[i + 1] - when[i] > 0.334, "%.2f s between two" % (when[i + 1] - when[i]))
	a.shows_faces_now = false
	var were := a.flashes
	for k in 600:
		a._show(DT)
	check(a.flashes == were, "they come when they were asked not to")
	a.forget()
	check(observer.camera.current, "you are left looking at one")


func test_starting_over_puts_everything_back() -> void:
	hollow.begin_again(false)
	director.start_over()
	check(hollow.wrong == 0 and camp.now == "", "it is not the camp")
	check(not hollow.busy(), "something still has hold of you")
	check(director.feud.beasts.all(func(b: BeastPlan) -> bool: return b.act != BeastPlan.Do.DEAD), "there is a dead one")


func test_every_end_has_words_and_a_remark() -> void:
	check(Endings.ALL.size() == 25, "there are %d ends" % Endings.ALL.size())
	for key: String in Endings.ALL:
		check(Further.REMARKS.has(key), "the wall says nothing about '%s'" % key)


func test_the_further_places_start_over() -> void:
	var f := hollow.further
	f.ossuary.times = 4
	f.mill.on = true
	f.rites._seen = 5.0
	f.well._falling = 3.0
	f.twin.step = 4
	f.cells._hold = 1.0
	check(hollow.busy(), "nothing has hold of you when it should")
	hollow.begin_again(false)
	check(not hollow.busy() and f.ossuary.times == 0 and f.twin.step == 0, "something still has hold of you")
	check(not f.rites._glass.visible and observer.lowered == 0.0, "you still see it")


func test_the_bones_go_round() -> void:
	var f := hollow.further
	f.ossuary.forget()
	observer.stand_at(Vector3(-6.0, 2.2, 98), PI / 2)
	for k in 400:
		observer.carry(Vector3(-0.05, 0, 0))
		f.ossuary.tick(DT)
	check(f.ossuary.times == 3, "round %d times in twenty metres" % f.ossuary.times)
	check(observer.feet().x > Ossuary.BACK, "it let go too soon")
	for k in 100:
		observer.carry(Vector3(0.05, 0, 0))
		f.ossuary.tick(DT)
	for k in 500:
		observer.carry(Vector3(-0.05, 0, 0))
		f.ossuary.tick(DT)
	check(observer.feet().x < Ossuary.BACK - 3.0, "it does not let go of somebody who turned round")
	f.ossuary.forget()


func test_nobody_nailed_up_hides_the_camp() -> void:
	for g in hollow.further.find_children("*", "Flock", false, false):
		for b: Array in (g as Flock)._blocks:
			check((b[1] as Vector3).distance_to(cave.layout.at("camp")) > 7.0, "somebody is on the wall of the camp")
