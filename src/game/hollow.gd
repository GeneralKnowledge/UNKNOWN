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
var grasp := Grasp.new()
var round_number := 0         ## how many times it has begun
var wrong := 0                ## 0: this is the camp. Otherwise how wrong it is, 1..LOOPS
var moving := false           ## between one place and another
var dark := 0.0
var rng := RandomNumberGenerator.new()
var _props := Props.new()
var _changed: Array[Node3D] = []    ## one for each degree of wrongness
var _sleeper := Vector3.INF
var _crowd: MultiMesh
var _come := 0                ## how many have come to sit with you
var _at_camp := 0.0
var _come_in := 0.0
var _lamp: Lamp
var _lamp_is := Color.WHITE
var _torch := 0.0
var _spill := 0.0
var _went := {}


func setup(p_stage: Descent, p_rite: Litany) -> void:
	stage = p_stage
	rite = p_rite
	rng.randomize()
	_torch = stage.observer.torch.light_energy
	_spill = stage.observer.spill.light_energy
	for n: Node3D in [river, heart, pyre, grasp]:
		add_child(n)
		n.setup(stage)
	var l := stage.cave.layout
	for q: Array in [["queue", Procession.queue(l)], ["ledge", Procession.ledge(l)], ["fire", Procession.spiral(pyre.at + Vector3.UP * 1.2)]]:
		var p := Procession.new()
		add_child(p)
		p.setup(stage.cave, stage.acoustics, rite, stage.observer, q[1])
		p.gone.connect(_walked.bind(p, q[0]))
		lines.append(p)
	river.swept.connect(func() -> void: move("heart", 3.5))
	heart.stopped.connect(func() -> void: stage.finish("heart", Color.BLACK, 0.2))
	grasp.let_go.connect(func() -> void: move(_somewhere(), 3.0))
	_dress_the_wrong_camp()


## You are in somebody's line.
func in_line() -> Procession:
	for p in lines:
		if p.inside:
			return p
	return null


## Nothing else is to happen to you just now.
func busy() -> bool:
	return moving or grasp.holds() or river.taken or in_line() != null or heart.awake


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
		p.tick(dt, p == lead)
	river.tick(dt)
	heart.tick(dt)
	pyre.tick(dt)
	grasp.tick(dt, stage.playing and not moving and not stage.finale and in_line() == null and not heart.awake and not river.taken and wrong == 0)
	dark = maxf(river.dark, grasp.dark)
	for p in lines:
		dark = maxf(dark, smoothstep(0.35, 1.0, p.dark))
	if not moving and stage.playing:
		_look_about(dt, eye)


## Places that take you somewhere when you get to them.
func _look_about(dt: float, eye: Vector3) -> void:
	var l := stage.cave.layout
	if eye.distance_to(l.at("crawl")) < 1.6:
		# There was a way out of the queue. This is where it goes.
		move("pyre", 2.0)
	if wrong > 0:
		if eye.distance_to(l.at("kink")) < 4.0:
			if wrong < LOOPS:
				wrong += 1
				_show_wrong()
				_through()
			else:
				wrong = 0
				_show_wrong()
		return
	_keep_company(dt, eye)


## Round the bend is the camp. It is done in the dark, while you squeeze by.
func _through() -> void:
	moving = true
	var o := stage.observer
	await stage.hud.darken(1.0, 0.5).finished
	if not is_inside_tree():
		return
	var at := stage.cave.layout.at("camp")
	o.stand_at(at + Vector3(-0.6, 0, 3.0), 0.0)
	stage.acoustics.play("scrape", at + Vector3(0, 0, 2), -16.0, 0.8)
	await get_tree().create_timer(0.4).timeout
	if is_inside_tree():
		stage.hud.darken(0.0, 1.6)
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
		"loft": return [l.at("loft") + Vector3(1.2, 0, 0.6), 1.1]
		"vigil": return [l.at("vigil") + Vector3(3.8, 0, 2.5), 0.7]
		"nest": return [l.at("nest") + Vector3(-3.0, 0, 3.0), 0.4]
		"ford": return [l.at("ford") + Vector3(1.6, 0, 1.0), 0.1]
	return [l.at(place), 0.0]


## Wherever has an end you have not seen, if there is one.
func _somewhere() -> String:
	var found := Endings.found()
	var fresh: Array[String] = []
	var all: Array[String] = ["loft", "pyre", "vigil", "nest", "ford"]
	for q: Array in [["loft", "ledge"], ["pyre", "fire"], ["vigil", "queue"], ["ford", "heart"]]:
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
		stage.finish(key, Color(1.0, 0.80, 0.52), 3.5)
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
	for p in lines:
		p.forget()
	river.forget()
	heart.forget()
	grasp.forget()
	rite.relent()
	stage.chant.relent()
	stage.sanctum.forget()
	var o := stage.observer
	o.sunk = 0.0
	o.fear = 0.0
	o.torch.light_energy = _torch
	o.spill.light_energy = _spill
	o.torch.visible = true
	o.crouching = false
	_come = 0
	_at_camp = 0.0
	if _crowd:
		_crowd.visible_instance_count = 0
	if _lamp:
		_lamp.power = 1.0
	_show_wrong()


## More of everything than there was, and somebody in one of the beds.
func _dress_the_wrong_camp() -> void:
	var l := stage.cave.layout
	var camp := l.at("camp")
	add_child(_props)
	_props.setup(stage.cave, stage.acoustics)
	for q: Lamp in stage.get_tree().get_nodes_in_group("lamps"):
		if q.global_position.distance_to(camp) < 6.0:
			_lamp = q
			_lamp_is = q.light_color
	var had := _props.get_child_count()
	for k in LOOPS:
		if k == 0:
			_props.bedroll(camp + Vector3(1.7, 0, 3.0), 1.5)
			_props.bedroll(camp + Vector3(2.7, 0, 2.6), 1.4)
			_props.boots(camp + Vector3(-1.5, 0, 0.6), 0.2, 6)
			_props.writing(camp, Vector3(-1, 0.05, -0.5).normalized(), "MORNING 5\nEVENING 8\nMORNING 11\nEVENING", 0.16)
		elif k == 1:
			_props.tent(camp + Vector3(2.6, 0, -1.8), 2.4, 0.2)
			_props.tent(camp + Vector3(-1.4, 0, -2.6), 1.1, 0.35)
			for i in 9:
				_props.boots(camp + Vector3(cos(i * 0.7) * 3.0, 0, sin(i * 0.7) * 3.0), -i * 0.7 - PI / 2)
			_props.writing(camp, Vector3(1, 0.1, 0.3).normalized(), "WE HAVE ALL COME BACK", 0.24)
		else:
			_props.writing(camp, Vector3(0.1, 0.1, 1).normalized(), "STAY IN BED", 0.42, Color(0.5, 0.08, 0.05))
		var group := Node3D.new()
		add_child(group)
		_changed.append(group)
		for n in _props.get_children().slice(had):
			n.reparent(group)
		had = _props.get_child_count()
	_sleeper = camp + Vector3(-0.6, 0, 2.6)
	_sleeper += Vector3.DOWN * stage.cave.trace(_sleeper, Vector3.DOWN, 4.0)
	# You, from behind, with the blanket up.
	var you := MeshInstance3D.new()
	you.mesh = MeshForge.pilgrim(true)
	you.material_override = Tissue.material("robe")
	(you.material_override as ShaderMaterial).set_shader_parameter("fervour", 0.0)
	(you.material_override as ShaderMaterial).set_shader_parameter("dark", Color(0.09, 0.10, 0.10))
	(you.material_override as ShaderMaterial).set_shader_parameter("worn", Color(0.13, 0.14, 0.13))
	you.position = _sleeper + Vector3(0.7, 0.16, -0.3)
	you.basis = Basis(Vector3.UP, 1.2) * Basis(Vector3.BACK, PI / 2)
	_changed[1].add_child(you)
	var ring: Array[Transform3D] = []
	for i in COMPANY:
		var a := TAU * (i * 5 % COMPANY) / COMPANY + 0.2 * sin(i * 3.0)
		var p := camp + Vector3(cos(a), 0, sin(a)) * minf(3.7, stage.cave.trace(camp, Vector3(cos(a), 0, sin(a)), 6.0) - 0.45)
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
	_show_wrong()


func _show_wrong() -> void:
	for k in _changed.size():
		_changed[k].visible = wrong > k
	if _lamp:
		_lamp.light_color = _lamp_is if wrong == 0 else [Color(0.55, 0.85, 0.75), Color(0.30, 0.45, 1.0), Color(1.0, 0.16, 0.08)][wrong - 1]


## Lie down there?
func offer(eye: Vector3) -> bool:
	return wrong >= 2 and eye.distance_to(_sleeper) < 2.4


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
	if _lamp:
		_lamp.power = 1.0 - 0.85 * float(_come) / COMPANY
	if _come == COMPANY:
		_come_in = 9.0
