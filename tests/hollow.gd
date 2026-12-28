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
		if key.begins_with("suggest"):
			continue          # that changes, and so do the questions
		var p: Props = camp._things[key]
		for n in p.get_children():
			all.append([key, p.visible, (n as Node3D).transform.origin.snappedf(0.01), n.get_child_count() > 0])
	all.append([camp.lamp.light_color, camp.lamp.global_position.snappedf(0.01), camp.rule[0], camp.sleeper, (camp as FirstRoom)._glow[0].light_color])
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
	for place: String in ["heart", "pyre", "vigil", "nest", "ford", "shaft", "camp", "cells", "rites", "well", "ossuary", "twin"]:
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


func test_what_is_in_the_river_keeps_to_the_river() -> void:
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


func test_it_knows_more_each_time() -> void:
	var e := hollow.further.expected
	var was := hollow.round_number
	hollow.round_number = 3
	e._before = {door = 1, behind = 2, stood = 12.0, minded = -1}
	check(e.depth() == 3 and e.known(), "it has forgotten")
	camp.right()
	check("[x]  twice" not in camp.rule[1] and "yes, twice" in camp.rule[1] and "12 seconds" in camp.rule[1], "the form is not true")
	check(camp.rule[1].count("[x]") == 5, "%d of five are answered" % camp.rule[1].count("[x]"))
	e._lay_out()
	check(hollow.further.ossuary._filled.visible, "the shelf is still empty")
	hollow.round_number = was


func test_they_stop_and_then_they_do_not() -> void:
	var e := hollow.further.expected
	for place: String in ["bleeding", "assembly", "sorting", "hopper"]:
		var who := e._shift(place)
		e.last_place = place
		e.silent = 1.0
		e._quiet(1.0)
		check(chant.hush == 1.0 and rite.quiet == 1.0, "still singing in %s" % place)
		check(who[0].all(func(f: Flock) -> bool: return f._heed == 1.0) and (who[3] == null or who[3].watching == 1.0), "nobody in %s has looked up" % place)
		e._quiet(0.0)
		e.silent = -1.0
		check(chant.hush == 0.0 and rite.quiet == 0.0, "%s never starts again" % place)
		check(who[0].all(func(f: Flock) -> bool: return f._heed == 0.0) and (who[3] == null or who[3].watching == 0.0), "somebody in %s is still looking" % place)


func test_a_line_goes_on_from_the_same_foot() -> void:
	var p := hollow.lines[2]
	observer.stand_at(p.at(p.gate) + Vector3.UP, 0.0)
	acoustics.ear = observer.camera.global_position
	var time := 100.0
	p.tick(DT, false, time)
	var stood := p._place
	p.watching = 1.0
	for k in 300:
		time += DT
		p.tick(DT, false, time)
	check(is_equal_approx(p._place, stood), "it crept")
	p.watching = 0.0
	var most := 0.0
	for k in 300:
		time += DT
		var last := p._place
		p.tick(DT, false, time)
		most = maxf(most, p._place - last)
	check(p._place > stood + 0.5 and most < 0.08, "it jumped %.2f m" % most)


## Walk up to a thing and you stop at the thing: not before it, and not in it.
func test_everything_is_as_big_as_it_looks() -> void:
	var f := observer.footing
	check(f != null, "nothing is in anybody's way")
	var mid := cave.layout.at("heap") + Vector3(1.2, 0, 0.6)
	mid += Vector3.DOWN * cave.trace(mid, Vector3.DOWN, 5.0)
	for k in 16:
		# The heap of heads, from every side. It is about a metre and a half across, each way.
		var out := Vector3(sin(TAU * k / 16.0), 0, cos(TAU * k / 16.0))
		var p := mid + out * 3.2
		for _step in 200:
			p = f.keep_off(p - out * 0.02)
		var far := (p - mid).dot(out)
		check(far > 1.0 and far < 1.95, "%.2f m from the middle of the heads" % far)
	for side: float in [-1.0, 1.0]:
		# The front of a bin.
		var x := 41.8 if side > 0.0 else 28.0
		var p := Vector3(x - side * 2.5, 1.0, 91.4)
		for _step in 200:
			p = f.keep_off(p + Vector3(side * 0.02, 0, 0))
		var gap := absf(p.x - x) - 0.625
		check(gap > 0.2 and gap < 0.42, "%.2f m from a bin" % gap)


func test_nobody_is_put_down_inside_something() -> void:
	for place: String in ["heart", "pyre", "vigil", "nest", "ford", "shaft", "camp", "cells", "rites", "well", "ossuary", "twin"]:
		var at: Vector3 = hollow._landing(place)[0]
		at += Vector3.DOWN * cave.trace(at, Vector3.DOWN, 9.0)
		check(not observer.footing.taken(at), "%s is in the middle of something" % place)
