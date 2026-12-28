class_name Hollow
extends Node3D
## All the ways down, and the way back to the top of them.
##
## The cave is small and every way through it ends. Some of the ways are doors.
## Some of them are only something you did: stood too long, waded too deep, fell
## in behind somebody. When one has ended you are at the camp again, and it is
## not always the camp.

const LOOPS := 3              ## times the wrong camp comes round before it lets you out
const COMPANY := 12

var stage: Descent
var rite: Litany
var lines: Array[Procession] = []   ## the queue, the ledge, the fire
var river := River.new()
var heart := Heart.new()
var pyre := Pyre.new()
var grove := Grove.new()
var grasp := Grasp.new()
var arena := Arena.new()
var serpent := Serpent.new()
var sides := Sides.new()
var further: Further          ## only where there is a further
var last := ""                ## how it ended the time before
var round_number := 0         ## how many times it has begun
var wrong := 0                ## 0: this is the camp. Otherwise how wrong it is, 1..LOOPS
var moving := false           ## between one place and another
var dark := 0.0
var rng := RandomNumberGenerator.new()
var _crowd: MultiMesh
var _come := 0                ## how many have come to sit with you
var _at_camp := 0.0
var _come_in := 0.0
var _doubted := false
var _bed := 0.0               ## how long you have been standing by yours
var _torch := 0.0
var _spill := 0.0
var _went := {}
var _drops := 0               ## times you have gone down from the camp


func setup(p_stage: Descent, p_rite: Litany) -> void:
	stage = p_stage
	rite = p_rite
	rng.randomize()
	_torch = stage.observer.torch.light_energy
	_spill = stage.observer.spill.light_energy
	for n: Node3D in [river, heart, pyre, grasp, arena]:
		add_child(n)
		n.setup(stage)
	add_child(sides)
	sides.setup(stage)
	add_child(serpent)
	serpent.setup(stage, rng.randi() & 0xffff)
	var l := stage.cave.layout
	for q: Array in [["queue", Procession.queue(l)], ["ledge", Procession.ledge(l)], ["fire", Procession.spiral(pyre.at + Vector3.UP * 1.2)]]:
		var p := Procession.new()
		add_child(p)
		p.setup(stage.cave, stage.acoustics, rite, stage.observer, q[1])
		p.open_wall(stage)
		p.gone.connect(_walked.bind(p, q[0]))
		lines.append(p)
	if l.find("cells") >= 0:
		further = Further.new()
		add_child(further)
		further.setup(stage, rite)
		lines.append(further.heap.line)
	add_child(grove)
	grove.setup(stage)
	river.swept.connect(func() -> void: move("heart", 3.5))
	heart.stopped.connect(func() -> void: stage.finish("heart", Color.BLACK, 0.2))
	grasp.let_go.connect(func() -> void: move(_somewhere(), 3.0))
	_seat_them()


## You are in somebody's line.
func in_line() -> Procession:
	for p in lines:
		if p.inside:
			return p
	return null


## Nothing else is to happen to you just now.
func busy() -> bool:
	return moving or grove.on or grasp.holds() or river.taken or in_line() != null or heart.awake or arena.on or further != null and further.busy()


func blocks(p: Vector3) -> bool:
	return heart.blocks(p)


func tick(dt: float) -> void:
	var eye := stage.observer.camera.global_position
	# They sing for whoever is nearest.
	var lead := in_line()
	if lead == null:
		var best := INF
		for p in lines:
			var d := p.away(eye)
			if d < best:
				best = d
				lead = p
	for p in lines:
		p.tick(dt, p == lead and not arena.on)
	arena.tick(dt)
	serpent.tick(dt)
	river.tick(dt)
	heart.tick(dt)
	pyre.tick(dt)
	grasp.tick(dt, stage.playing and not moving and not stage.finale and in_line() == null and not heart.awake and not arena.on and not river.taken and wrong == 0 and eye.distance_to(stage.cave.layout.at("camp")) > 7.0 and not (further and further.within()))
	dark = maxf(river.dark, grasp.dark)
	for p in lines:
		dark = maxf(dark, smoothstep(0.35, 1.0, p.dark))
	if further:
		further.tick(dt)
	if not moving and stage.playing and not grove.on:
		_look_about(dt, eye)


## Places that take you somewhere when you get to them.
func _look_about(dt: float, eye: Vector3) -> void:
	var l := stage.cave.layout
	if eye.distance_to(l.at("crawl")) < 1.6:
		# There was a way out of the queue. This is where it goes.
		move("pyre", 2.0)
	var feet := stage.observer.feet()
	if absf(feet.y - stage.camp.hole().y) < 9.0 and Vector2(feet.x - stage.camp.hole().x, feet.z - stage.camp.hole().z).length() < 1.02:
		_go_down()
		return
	if wrong > 0:
		var by := (eye - stage.camp.sleeper) * Vector3(1, 0, 1) if stage.camp.sleeper != Vector3.INF else Vector3.INF
		_bed = _bed + dt if by.length() < 1.5 else 0.0
		if _bed > 3.5:
			_bed = 0.0
			lie_down()
		elif stage.camp.leaving(eye):
			if wrong < LOOPS:
				wrong += 1
				_through()
			else:
				# That was as wrong as it gets. It lets go of you.
				wrong = 0
				move(_somewhere(), 3.0)
		return
	_keep_company(dt, eye)


## Behind the door is the room. It is done in the dark, while you squeeze by.
func _through() -> void:
	moving = true
	await stage.hud.darken(1.0, 0.5).finished
	if not is_inside_tree():
		return
	_set_out()
	var at := stage.cave.layout.at("camp")
	stage.camp.arrive()
	stage.acoustics.play("scrape", at + Vector3(0, 0, 2), -16.0, 0.8)
	await get_tree().create_timer(0.4).timeout
	if is_inside_tree():
		stage.hud.darken(0.0, 1.6)
		moving = false


## You walk into the hole, and that is going down the rope. From the camp it
## goes to the shaft. From what is not the camp it goes to the camp, as a rule.
func _go_down() -> void:
	moving = true
	var o := stage.observer
	o.held = true
	stage.acoustics.play("creak", o.feet() + Vector3.UP, -8.0, 0.9)
	stage.hud.darken(1.0, 2.6)
	var line := stage.camp.hole()
	for k in 170:
		await get_tree().physics_frame
		if not is_inside_tree():
			return
		var off := (line - o.feet()) * Vector3(1, 0, 1)
		o.carry(off * 0.06)
		o.lowered = maxf(k - 20, 0.0) * 0.022
		if k % 40 == 30:
			stage.acoustics.play("creak" if k % 80 == 30 else "scrape", o.feet() + Vector3.UP * 1.5, -14.0, randf_range(1.1, 1.5))
	o.sunk = 0.0
	o.lowered = 0.0
	_drops += int(wrong == 0)
	if wrong > 0:
		wrong = 1 if not _doubted and rng.randf() < 0.3 else 0
		_doubted = wrong > 0
		_set_out()
		stage.camp.arrive()
	elif Endings.found().size() == Endings.ALL.size() - 1 and not Endings.found().has("last"):
		# There is only the one left, and it was always down here.
		moving = false
		stage.finish("last", Color.BLACK, 0.0)
		return
	elif _drops % 2 == 0 and further:
		moving = false
		move("twin", 1.5)
		return
	else:
		o.stand_at(stage.cave.layout.at("shaft") + Vector3(0.5, 0, 1.5), 0.6)
		stage.arrived("shaft")
	stage.acoustics.play("boot", o.feet(), -10.0, 0.8)
	stage.hud.darken(0.0, 2.5)
	o.held = false
	moving = false


# --- From one place to another -----------------------------------------------------------

## In the dark, and then there is a floor under you, and you get up.
func move(place: String, wait: float) -> void:
	if moving:
		return
	moving = true
	_went[place] = true
	var o := stage.observer
	o.held = true
	stage.hud.darken(1.0, 0.05)
	await get_tree().create_timer(wait).timeout
	if not is_inside_tree():
		return
	for p in lines:
		p.forget()
	river.forget()
	grasp.forget()
	var spot := _landing(place)
	o.stand_at(spot[0], spot[1])
	o.sunk = 1.25
	o.fear = 0.5
	stage.arrived(place)
	stage.hud.darken(0.0, 5.0)
	var up := create_tween()
	up.tween_interval(1.2)
	up.tween_property(o, "sunk", 0.0, 2.6).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	await get_tree().create_timer(2.4).timeout
	if is_inside_tree():
		o.held = false
		moving = false


## Where in it, and facing which way.
func _landing(place: String) -> Array:
	var l := stage.cave.layout
	match place:
		"heart": return [l.at("heart") + Vector3(1.0, 0, 5.8), 0.0]
		"pyre": return [l.at("pyre") + Vector3(4.4, 0, 4.4), PI / 4]
		"loft": return [l.at("loft") + Vector3(1.8, 0, 1.8), 1.1]
		"vigil": return [l.at("vigil") + Vector3(3.8, 0, 2.5), 0.7]
		"nest": return [l.at("nest") + Vector3(-3.0, 0, 3.0), 0.4]
		"ford": return [l.at("ford") + Vector3(1.6, 0, 1.0), 0.1]
		"cells": return [Vector3(34, 2.2, 45.0), PI]
		"rites": return [l.at("rites") + Vector3(6.2, 0.8, 1.0), 1.4]
		"well": return [l.at("well") + Vector3(2.0, 0, 3.0), 0.6]
		"ossuary": return [Vector3(20, 2.2, 98), PI / 2]
		"twin": return [Vector3(-1.2, 2.4, 122.6), 1.9]
	return [l.at(place), 0.0]


## Wherever has an end you have not seen, if there is one.
func _somewhere() -> String:
	var found := Endings.found()
	var fresh: Array[String] = []
	var all: Array[String] = ["loft", "pyre", "vigil", "nest", "ford"]
	var ends := [["loft", "ledge"], ["pyre", "fire"], ["vigil", "queue"], ["ford", "heart"]]
	if further:
		all.append_array(["cells", "rites", "well", "ossuary", "twin"])
		ends.append_array([["cells", "mill"], ["rites", "pattern"], ["well", "up"], ["ossuary", "round"], ["twin", "copy"], ["twin", "original"]])
	for q: Array in ends:
		if not found.has(q[1]) and not _went.has(q[0]):
			fresh.append(q[0])
	var here := stage.where()
	fresh.erase(here)
	all.erase(here)
	var from := fresh if not fresh.is_empty() else all
	return from[rng.randi() % from.size()]


## Whoever is behind you walks on.
func _walked(p: Procession, key: String) -> void:
	rite.hush()
	if p.order.end == Procession.End.FALL:
		_step_off(p)
	elif p.order.end == Procession.End.FIRE:
		grove.take(p)
	else:
		stage.finish(key, Color.BLACK, 0.0, true)


## There is no floor, and it makes no difference to you either.
func _step_off(p: Procession) -> void:
	var on := p.ahead(p.edge - 1.0)
	stage.hud.darken(1.0, 1.7)
	for k in 45:
		await get_tree().physics_frame
		if not is_inside_tree():
			return
		stage.observer.carry(on * 0.030)
	stage.finish("ledge", Color.BLACK, 0.5)


# --- The start, and what is not quite the start -------------------------------------------

## Put everything back, and begin once more. `odd`: this is not really it.
func begin_again(odd: bool) -> void:
	round_number += 1
	wrong = 1 if odd else 0
	_went.clear()
	grove.forget()
	for p in lines:
		p.forget()
	river.forget()
	heart.forget()
	arena.forget()
	if further:
		further.forget()
		further.remark(last)
	sides.deal(rng, false)
	serpent.change(rng.randi() & 0xffff)
	grasp.forget()
	rite.relent()
	stage.chant.relent()
	stage.sanctum.forget()
	var o := stage.observer
	o.sunk = 0.0
	o.lowered = 0.0
	o.fear = 0.0
	o.torch.light_energy = _torch
	o.spill.light_energy = _spill
	o.torch.visible = true
	o.crouching = false
	_come = 0
	_at_camp = 0.0
	if _crowd:
		_crowd.visible_instance_count = 0
	_doubted = false
	_set_out()


## The camp, as right or as wrong as it is going to be.
func _set_out() -> void:
	if wrong > 0:
		stage.camp.wrong(wrong, rng)
	else:
		stage.camp.right()


## The ones who come if you do not leave. They are not there yet.
func _seat_them() -> void:
	var camp := stage.cave.layout.at("camp")
	var ring: Array[Transform3D] = []
	for i in COMPANY:
		var a := TAU * (i * 5 % COMPANY) / COMPANY + 0.2 * sin(i * 3.0)
		var p := camp + (Vector3(cos(a), 0, sin(a)) * minf(3.7, stage.cave.trace(camp, Vector3(cos(a), 0, sin(a)), 6.0) - 0.45) if stage.deep else Vector3(cos(a) * 3.0, 0, 0.9 + sin(a) * 2.6))
		p += Vector3.DOWN * stage.cave.trace(p, Vector3.DOWN, 4.0)
		ring.append(Transform3D(Basis(Vector3.UP, atan2(camp.x - p.x, camp.z - p.z)), p))
	var robe := Tissue.material("robe")
	robe.set_shader_parameter("fervour", 0.0)
	_crowd = MultiMesh.new()
	_crowd.transform_format = MultiMesh.TRANSFORM_3D
	_crowd.mesh = MeshForge.pilgrim(false)
	_crowd.instance_count = COMPANY
	for i in COMPANY:
		_crowd.set_instance_transform(i, ring[i])
	_crowd.visible_instance_count = 0
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = _crowd
	mi.material_override = robe
	mi.custom_aabb = AABB(camp - Vector3.ONE * 7.0, Vector3.ONE * 14.0)
	add_child(mi)


## There is room beside you.
func lie_down() -> void:
	var o := stage.observer
	o.held = true
	create_tween().tween_property(o, "sunk", 1.3, 3.0).set_trans(Tween.TRANS_SINE)
	stage.finish("tent", Color.BLACK, 5.0)


## Somebody who does not leave the camp is not left alone in it. Nobody is seen
## to arrive.
func _keep_company(dt: float, eye: Vector3) -> void:
	var camp := stage.cave.layout.at("camp")
	if eye.distance_to(camp) > 6.5:
		_at_camp = 0.0
		return
	_at_camp += dt
	if _at_camp < 50.0:
		return
	_come_in -= dt
	if _come >= COMPANY:
		if _come_in <= 0.0:
			stage.finish("company", Color.BLACK, 0.0)
		return
	if _come_in > 0.0:
		return
	# Whichever place is behind you.
	var look := -stage.observer.camera.global_basis.z
	var seat := -1
	for i in range(_come, COMPANY):
		if (_crowd.get_instance_transform(i).origin + Vector3.UP * 0.6 - eye).normalized().dot(look) < 0.45:
			seat = i
			break
	if seat < 0:
		return
	var there := _crowd.get_instance_transform(seat)
	_crowd.set_instance_transform(seat, _crowd.get_instance_transform(_come))
	_crowd.set_instance_transform(_come, there)
	var where := there.origin
	_come += 1
	_crowd.visible_instance_count = _come
	_come_in = lerpf(7.0, 2.0, float(_come) / COMPANY)
	stage.acoustics.play("boot", where, -22.0, 0.7)
	stage.camp.lamp.power = 1.0 - 0.85 * float(_come) / COMPANY
	if _come == COMPANY:
		_come_in = 9.0
