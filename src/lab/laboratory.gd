class_name Laboratory
extends Stage
## Where the organisms of the cave are studied. The bodies here are grown by
## the same code, drawn by the same renderer and walk by the same rules as the
## ones down there; only the light and the company are different.

enum View { STUDIO, CAVE, SILHOUETTE, WIREFRAME, SKELETON }
const VIEWS := ["Studio", "Cave", "Silhouette", "Wireframe", "Skeleton"]
const ACTS := ["Stand", "Walk", "Course", "Crawl", "Climb", "Feed", "React", "Rest"]
const DT := 1.0 / 60.0

## Who to show first. Set before changing to this scene.
static var guest: Organism

var desk := Desk.new()
var eyepiece := Eyepiece.new()
var bones := Bones.new()
var reel := Reel.new()
var specimen: Organism           ## what is on the table
var rival: Organism              ## and beside it, when comparing
var bodies: Array[Creature] = [] ## one for each of those
static var known := {}                  ## everybody met this session, by id, saved or not
static var past: Array[Organism] = []   ## for taking a step back
var view := View.STUDIO
var act := "Stand"
var playing := true
var pace := 1.0
var gallery := false             ## a full-screen page is open; the table rests
var meters: Array = []           ## running measurements, one per body
var practice: Trials.Practice

var _studio := Node3D.new()
var _key := SpotLight3D.new()
var _gloom := Node3D.new()
var _rock: Array[MeshInstance3D] = []
var _plain := ShaderMaterial.new()
var _meal := MeshInstance3D.new()
var _flash := SpotLight3D.new()
var _beam: Senses.Beam
var _regrow := -1.0
var _since := 0.0
var _act_time := 0.0
var _startled := 0.0
var _owed := 0.0


func _ready() -> void:
	RenderingServer.set_debug_generate_wireframes(true)
	add_child(desk)
	desk.lab = self
	await get_tree().process_frame
	await get_tree().process_frame
	build(Vivarium.hall())
	_plain.shader = load("res://shaders/studio.gdshader")
	for n in get_children():
		if n is MeshInstance3D:
			_rock.append(n)
	dressing.visible = false
	observer.set_physics_process(false)
	observer.set_process_unhandled_input(false)
	observer.torch.visible = false
	observer.camera.fov = 38.0
	eyepiece.camera = observer.camera
	add_child(eyepiece)
	eyepiece.tapped.connect(_on_tapped)
	add_child(bones)
	_light()
	_lay_table()
	Catalogue.open()
	desk.open()
	examine(guest if guest else Organism.of(CreatureConfig.ceiling_crawler()))
	guest = null
	set_view(View.STUDIO)
	_built()


func _built() -> void:
	pass


# --- The room ---------------------------------------------------------------------------------------

func _light() -> void:
	add_child(_studio)
	_key.spot_range = 40.0
	_key.spot_angle = 48.0
	_key.light_energy = 6.0
	_key.spot_attenuation = 0.4
	_key.light_color = Color(1.0, 0.95, 0.88)
	_key.shadow_enabled = not touch
	_key.shadow_bias = 0.04
	_key.shadow_blur = 1.5
	_studio.add_child(_key)
	for l: Array in [[Vector3(-7, 5, 6), 2.2, Color(0.72, 0.82, 1.0)], [Vector3(6, 4.5, -7), 3.4, Color(0.80, 0.88, 1.0)], [Vector3(0, 0.8, 7), 0.8, Color(1.0, 0.86, 0.75)]]:
		var o := OmniLight3D.new()
		o.position = l[0]
		o.light_energy = l[1]
		o.light_color = l[2]
		o.omni_range = 22.0
		o.omni_attenuation = 0.7
		_studio.add_child(o)
	add_child(_gloom)
	for x: float in [-18.0, 0.0, 18.0]:
		var o := OmniLight3D.new()
		o.position = Vector3(x, 7.5, -8)
		o.omni_range = 19.0
		o.light_color = Color(0.42, 0.62, 0.78)
		o.light_energy = 1.7
		_gloom.add_child(o)
	_flash.spot_range = 30.0
	_flash.spot_angle = 24.0
	_flash.light_energy = 14.0
	_flash.visible = false
	add_child(_flash)


## Something to eat. It is better not to ask.
func _lay_table() -> void:
	var ball := MeshForge.icosphere(3)
	var v := PackedVector3Array()
	var n := FastNoiseLite.new()
	n.frequency = 1.1
	for q: Vector3 in ball.points:
		v.append(q * Vector3(0.34, 0.17, 0.26) * (1.0 + 0.6 * n.get_noise_3dv(q * 1.6)))
	_meal.mesh = MeshForge._commit(v, ball.points, ball.faces, {})
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.30, 0.065, 0.055)
	m.roughness = 0.28
	_meal.material_override = m
	_meal.visible = false
	add_child(_meal)


func set_view(v: View) -> void:
	view = v
	var vp := get_viewport()
	vp.debug_draw = Viewport.DEBUG_DRAW_WIREFRAME if v == View.WIREFRAME else Viewport.DEBUG_DRAW_DISABLED
	air.apply_quality()
	var dark := v == View.CAVE
	var plain := v == View.SILHOUETTE
	_studio.visible = not dark and not plain
	_gloom.visible = dark
	observer.torch.visible = dark
	for r in _rock:
		r.visible = not plain and v != View.WIREFRAME
		r.material_override = Tissue.material("rock") if dark else _plain
	air.environment.background_color = Color(0.70, 0.67, 0.60) if plain else (Color(0.03, 0.03, 0.035) if v == View.WIREFRAME else Color.BLACK)
	air.environment.glow_enabled = not plain
	air._motes.visible = dark
	drips.visible = dark
	if not dark:
		RenderingServer.global_shader_parameter_set("haze_steps", 0)
		air.environment.volumetric_fog_enabled = false
		air.environment.ambient_light_color = Color(0.62, 0.66, 0.70)
		air.environment.ambient_light_energy = 0.0 if plain else (0.75 if lite else 0.5)
	else:
		air.environment.ambient_light_color = Color(0.36, 0.47, 0.52)
	bones.show_bones = v == View.SKELETON
	_show_skin(v != View.SKELETON)
	_redraw()


func _show_skin(on: bool) -> void:
	for c in bodies:
		for n in c.get_children():
			if n is GeometryInstance3D or n is Crowd:
				n.visible = on


# --- Who is on the table ----------------------------------------------------------------------------

func remember(o: Organism) -> void:
	known[o.id] = o


func look_up(id: String) -> Organism:
	return known.get(id, Catalogue.find(id))


## Put somebody on the table. What was there can be gone back to.
func examine(o: Organism, step := true) -> void:
	if specimen and step and specimen != o:
		past.append(specimen)
		if past.size() > 60:
			past.pop_front()
	remember(o)
	practice = null
	specimen = o
	bones.picked = -1
	_grow_all()
	desk.refresh()


func go_back() -> void:
	if not past.is_empty():
		examine(past.pop_back(), false)


func set_rival(o: Organism) -> void:
	rival = o
	if o:
		remember(o)
	_grow_all()
	desk.refresh()


func swap() -> void:
	var o := rival
	rival = specimen
	examine(o)


## The record to write a change in. Whoever is saved, or was here first, is
## not altered: the change happens to their child.
func editable() -> Organism:
	if specimen.kept or specimen.origin in ["founder", "met"] or Catalogue.all.has(specimen.id):
		var c := specimen.child()
		remember(c)
		past.append(specimen)
		specimen = c
		desk.name_changed()
	return specimen


## One trait set by hand.
func adjust(trait_name: String, v: Variant, regrow: bool) -> void:
	var o := editable()
	var cfg := o.express()
	var was := o.genes
	cfg.set(trait_name, int(v) if cfg.get(trait_name) is int else v)
	_write(o, was, Organism.read(cfg))
	var body := bodies[0]
	if regrow or body.cfg.heritable != cfg.heritable:
		_regrow = 0.22
	else:
		body.cfg.set(trait_name, cfg.get(trait_name))
		if CreatureConfig.SPECS.has(trait_name) and CreatureConfig.SPECS[trait_name][1] == "Surface":
			body.recolour()
	_redraw()


## One limb changed by hand.
func adjust_limb(i: int, key: String, v: Variant) -> void:
	var o := editable()
	var cfg := o.express()
	var was := o.genes
	if not cfg.limb_edits.has(i):
		cfg.limb_edits[i] = {}
	cfg.limb_edits[i][key] = v
	_write(o, was, Organism.read(cfg))
	_regrow = 0.22


## Any number of slider movements in a row are one entry in the history.
func _write(o: Organism, was: Dictionary, now: Dictionary) -> void:
	o.genes = now
	o.results.clear()
	Portrait.album.erase(o.id)
	if not o.history.is_empty() and o.history.back().what == "Adjusted by hand":
		o.history.back().changes = Organism.compare(o.history.back().from, now)
	else:
		o.history.append({"what": "Adjusted by hand", "changes": Organism.compare(was, now), "from": was.duplicate(true)})


func _grow_all() -> void:
	for c in bodies:
		ungrow(c)
	bodies.clear()
	meters.clear()
	reel.clear()
	_regrow = -1.0
	for o: Organism in [specimen, rival]:
		if o == null:
			continue
		var at := _spot(bodies.size())
		var c := grow(o.express(), at)
		if c is BurrowPlan:
			(c as BurrowPlan).enter_at(at + Vector3.DOWN * (cave.trace(at, Vector3.DOWN, 4.0) - 0.25), Vector3.UP)
		bodies.append(c)
		meters.append(Meter.new(c))
	if view == View.SKELETON:
		_show_skin(false)
	perform(act)
	# Settled before anyone looks.
	for _i in 30:
		advance(DT)
	_frame(true)


func _spot(i: int) -> Vector3:
	if act == "Climb":
		return Vector3(-7.0 + _lane(i), 1.2, 2.2 - Vivarium.HALL.z)
	return Vector3(Vivarium.START if act == "Course" else -7.0, 1.2, _lane(i))


## Two of them walk as close together as their legs allow.
func _lane(i: int) -> float:
	if act == "Course" or rival == null:
		return Vivarium.LANE if i == 0 else -Vivarium.LANE
	var wide := 0.0
	for o: Organism in [specimen, rival]:
		var c := o.express()
		wide = maxf(wide, c.body_size * (1.3 if c.plan == CreatureConfig.Plan.MASS else 0.6) + c.limb_length * 0.8)
	return clampf(wide, 0.9, Vivarium.LANE) * (1.0 if i == 0 else -1.0)


# --- What it is asked to do -------------------------------------------------------------------------

func able(what: String) -> bool:
	if bodies.is_empty():
		return true
	for c in bodies:
		var p := c.cfg.plan
		if p == CreatureConfig.Plan.GRAFT and what in ["Walk", "Course", "Crawl", "Climb"]:
			return false
		if what == "Climb" and p not in [CreatureConfig.Plan.HUB, CreatureConfig.Plan.SPINE]:
			return false
	return true


func perform(what: String) -> void:
	if not able(what):
		what = "Stand"
	var was := act
	act = what
	# The wall and the course are somewhere else in the room.
	if was != what and (was in ["Climb", "Course"] or what in ["Climb", "Course"]):
		_grow_all()
		if what == "Climb":
			eyepiece.look(0.35, 0.22)
		return
	_act_time = 0.0
	_startled = 0.0
	_flash.visible = false
	_meal.visible = act == "Feed"
	Senses.food.clear()
	Senses.prey_present = false
	for i in bodies.size():
		var c := bodies[i]
		c.drowse = 0.0
		if c is HubPlan:
			var h := c as HubPlan
			h.want_low = {"Crawl": 0.75, "Rest": 1.0, "Feed": 0.45}.get(act, 0.0)
			h.climb_will = 1.0 if act == "Climb" else (0.0 if act != "Stand" else -1.0)
			h._climb_timer = 0.0
			h.eat(Vector3.INF)
		elif c is UprightPlan:
			var u := c as UprightPlan
			u.want_low = float(act == "Crawl")
			u.want_crouch = float(act in ["Rest", "Feed"])
		elif c is BurrowPlan:
			var b := c as BurrowPlan
			b.want_rear = 0.0
			b.digging = float(act == "Feed")
		match act:
			"Walk", "Crawl": _send(c, Vector3(-18.0, 1.0, _lane(i)))
			"Course": _send(c, Vector3(Vivarium.FINISH, 1.0, _lane(i)))
			"Climb": _send(c, Vector3(-7.0 + _lane(i), Vivarium.HALL.y - 0.8, 2.0))
			"Feed":
				var way := c.mind.goal - c.centre()
				way.y = 0.0
				way = way.normalized() if way.length() > 0.5 else Vector3(1, 0, 0)
				var at := c.centre() + way * (c.cfg.body_size * 0.7 + c.cfg.limb_length * 0.75 + 0.35)
				at.y = 2.0
				at.y -= cave.trace(at, Vector3.DOWN, 5.0)
				if i == 0:
					_meal.position = at
				Senses.food.append(at)
				_send(c, c.centre())
				c.mind.attention = at
				if c is HubPlan:
					(c as HubPlan).eat(at)
			"React":
				c.mind.release()
				_startled = 5.0
			_: _send(c, c.centre())
	if act == "React":
		_startle()
	desk.acted()


func _send(c: Creature, to: Vector3) -> void:
	c.mind.command(to)
	c.nav.invalidate()
	if c is BurrowPlan:
		(c as BurrowPlan).way = [] if to.distance_to(c.centre()) < 1.0 else [[Vector3(to.x, 0.35, to.z), false]]


## A loud crack and a light in its face. What it does about it is up to it.
func _startle() -> void:
	var c := bodies[0]
	var from := observer.camera.position
	if from.y < 0.4:
		from.y = 1.5
	_flash.visible = true
	_flash.position = from
	_flash.look_at(c.centre())
	_beam = Senses.Beam.new()
	_beam.pos = from
	_beam.dir = from.direction_to(c.centre())
	_beam.cos_angle = cos(deg_to_rad(24.0))
	_beam.reach = 40.0
	Senses.make_noise(from.lerp(c.centre(), 0.5), 40.0)
	acoustics.play("boot", from.lerp(c.centre(), 0.5), -4.0, 0.6)


func _keep_at_it(dt: float) -> void:
	_act_time += dt
	for i in bodies.size():
		var c := bodies[i]
		var at := c.eye() if c is SpinePlan else c.centre()
		match act:
			"Walk", "Crawl":
				if Vector2(at.x - c.mind.goal.x, at.z - c.mind.goal.z).length() < 4.5 + c.cfg.body_size or c is BurrowPlan and (c as BurrowPlan).way.is_empty():
					_send(c, Vector3(4.0 - c.mind.goal.x if c is not BurrowPlan else (-20.0 if at.x > -8.0 else 0.0), 1.0, _lane(i)) if not c is SpinePlan else _round(c.mind.goal))
			"Course":
				if absf(at.x - c.mind.goal.x) < 3.5:
					_send(c, Vector3(Vivarium.FINISH if c.mind.goal.x < 0.0 else Vivarium.START, 1.0, _lane(i)))
			"Climb":
				# Always a little further round: up the wall, along the ceiling,
				# down the other side.
				var middle := Vivarium.HALL.y * 0.5
				var a := atan2(at.z / Vivarium.HALL.z, (middle - at.y) / middle) - 0.5
				var out := Vector2(sin(a) * Vivarium.HALL.z, -cos(a) * middle)
				out *= 0.93 / maxf(absf(out.x) / Vivarium.HALL.z, absf(out.y) / middle)
				var to := Vector3(-7.0 + _lane(i), middle + out.y, out.x)
				c.mind.goal = to
				c.mind.attention = to
				c.mind.drive = 1.0
				c.nav.adopt(Trials._straight(to), to)
			"Feed":
				c.mind.attention = Senses.food[mini(i, Senses.food.size() - 1)]
			"Rest":
				c.drowse = move_toward(c.drowse, 1.0, dt * 0.5)
				c.mind.alert = 0.0
	if _startled > 0.0:
		_startled -= dt
		Senses.beams.erase(_beam)
		if _startled > 0.0:
			Senses.beams.push_front(_beam)
		else:
			_flash.visible = false


## Something thirty metres long is asked to go round, not back and forth.
func _round(was: Vector3) -> Vector3:
	var ring: Array[Vector3] = [Vector3(-18, 1, 7), Vector3(18, 1, 7), Vector3(18, 1, -7), Vector3(-18, 1, -7)]
	var best := 0
	for k in 4:
		if ring[k].distance_to(was) < ring[best].distance_to(was):
			best = k
	return ring[(best + 1) % 4]


# --- Time -------------------------------------------------------------------------------------------

func play(on: bool) -> void:
	playing = on
	if on and reel.at >= 0:
		reel.at = -1
	desk.timed()


## Forwards one step of the simulation; backwards through what was drawn.
func step(by: int) -> void:
	playing = false
	if by < 0:
		if reel.frames.is_empty():
			return
		var i := reel.at if reel.at >= 0 else reel.frames.size() - 1
		bones.draw(reel.show(i + by))
	elif reel.at >= 0 and reel.at < reel.frames.size() - 1:
		bones.draw(reel.show(reel.at + by))
	else:
		reel.at = -1
		_live(DT)
		_redraw()
	desk.timed()


func _live(dt: float) -> void:
	for c in bodies:
		c.draw_debug = false
	advance(dt)
	_keep_at_it(dt)
	for m: Meter in meters:
		m.tick(dt)


func _physics_process(dt: float) -> void:
	if cave == null or gallery or bodies.is_empty():
		return
	if _regrow > 0.0:
		_regrow -= dt
		if _regrow <= 0.0:
			_replace()
	if playing and _regrow <= 0.0:
		# Slow motion takes smaller steps, down to a quarter; below that, fewer.
		_owed += dt * pace
		var by := minf(DT, maxf(dt * pace, DT * 0.25))
		var most := 4
		while _owed >= by * 0.999 and most > 0:
			_live(by)
			_owed -= by
			most -= 1
		_owed = minf(_owed, DT)


## Grown again on the spot after a change to its anatomy.
func _replace() -> void:
	var at := bodies[0].centre()
	var held := act
	ungrow(bodies[0])
	var c := grow(specimen.express(), at if held != "Climb" else _spot(0))
	bodies[0] = c
	creatures.erase(c)
	creatures.push_front(c)
	meters[0] = Meter.new(c)
	reel.clear()
	if view == View.SKELETON:
		_show_skin(false)
	perform(held)
	desk.measured()


func _process(dt: float) -> void:
	if practice and not practice.done:
		if practice.advance(7000):
			desk.practised()
			examine(practice.organism, false)
		else:
			desk.practising()
	if cave == null or gallery:
		return
	super(dt)
	if reel.at < 0 and playing:
		_redraw()
		reel.record(bodies)
	_frame()
	observer.torch.transform = observer.camera.transform.translated_local(Vector3(0.25, 0.2, 0))
	_since += dt
	if _since > 0.25:
		_since = 0.0
		desk.measured()


## The stage draws bodies as they are now. While looking back, leave them be.
func _present() -> void:
	if reel.at < 0:
		super()


func _redraw() -> void:
	if reel.at >= 0:
		return
	if not playing:
		for c in bodies:
			c.present()
	bones.draw(bodies.map(func(c: Creature) -> Dictionary: return Bones.read(c)))


func _frame(at_once := false) -> void:
	if bodies.is_empty():
		return
	var box := Portrait.measure(bodies[0])
	if box.size.length() > 16.0:
		# Too long to be seen whole and be seen. The front of it, then.
		var c := bodies[0]
		var ahead := c.eye() if c is SpinePlan else c.centre()
		box = AABB(ahead, Vector3.ZERO)
		if c is SpinePlan:
			for q in (c as SpinePlan).p:
				if q.distance_to(ahead) < 6.0:
					box = box.expand(q)
		box = box.grow(1.0)
	for c in bodies.slice(1):
		box = box.merge(Portrait.measure(c))
	var focus := box.get_center()
	var reach := box.size.length() * 0.41
	if bones.picked >= 0 and bones.picked < bodies[0].limbs.size() and desk.close_up:
		var j := Bones.joints_of(bodies[0].limbs[bones.picked])
		var limb := AABB(j[0], Vector3.ZERO)
		for q in j:
			limb = limb.expand(q)
		focus = limb.get_center()
		reach = maxf(limb.size.length() * 0.62, 0.2)
	eyepiece.focus = focus
	eyepiece.reach = reach
	_studio.position = Vector3(focus.x, 0, focus.z)
	_key.position = Vector3(5.0, 8.2, 6.0)
	_key.look_at(_studio.position + Vector3(0, focus.y, 0))
	if at_once:
		eyepiece._at = focus
		eyepiece._size = reach


func _on_tapped(at: Vector2) -> void:
	if bodies.is_empty():
		return
	bones.picked = Bones.pick(bodies[0], observer.camera, at)
	desk.close_up = false
	desk.picked()
	_redraw()


# --- Changing it ------------------------------------------------------------------------------------

func randomise(kind: String, locked: Dictionary) -> void:
	examine(Mutation.reroll(specimen, kind, _dice(), locked))


func mutate(what: String) -> bool:
	var c := Mutation.apply(specimen, what, _dice())
	if c == null:
		return false
	examine(c)
	return true


func mutate_freely(count: int, locked: Dictionary) -> void:
	examine(Mutation.wander(specimen, _dice(), count, locked))


func practise() -> void:
	practice = Trials.Practice.new(editable())
	if practice.done:
		desk.practised()


static func _dice() -> RandomNumberGenerator:
	var r := RandomNumberGenerator.new()
	r.randomize()
	return r


## Out of the laboratory and into the test cave, on foot, with it.
func let_loose() -> void:
	Lab.guest = specimen.express()
	guest = specimen
	RenderingServer.set_debug_generate_wireframes(false)
	get_viewport().debug_draw = Viewport.DEBUG_DRAW_DISABLED
	get_tree().change_scene_to_file("res://scenes/lab.tscn")


func leave() -> void:
	RenderingServer.set_debug_generate_wireframes(false)
	get_viewport().debug_draw = Viewport.DEBUG_DRAW_DISABLED
	get_tree().change_scene_to_file("res://scenes/hollow.tscn")


# --- Measuring --------------------------------------------------------------------------------------

## What a body has been doing over the last couple of seconds.
class Meter:
	extends RefCounted
	var body: Creature
	var speed := 0.0
	var turning := 0.0          ## degrees a second
	var steady := 1.0
	var noise := 0.0
	var step_usec := 0.0
	var show_usec := 0.0
	var falls := 0
	var _was := Vector3.INF
	var _way := Vector3.ZERO

	func _init(c: Creature) -> void:
		body = c
		body.stepped.connect(func(_p: Vector3, w: float) -> void: noise += w)

	func tick(dt: float) -> void:
		var k := 1.0 - exp(-dt * 1.2)
		var at := body.eye() if body is SpinePlan else body.centre()
		if _was != Vector3.INF:
			var v := (at - _was) / dt
			speed = lerpf(speed, v.length(), k)
			if v.length() > 0.15:
				if _way != Vector3.ZERO:
					turning = lerpf(turning, rad_to_deg(_way.angle_to(v)) / dt, k * 0.4)
				_way = v
			else:
				turning = lerpf(turning, 0.0, k)
		_was = at
		if body is HubPlan:
			steady = lerpf(steady, clampf((body as HubPlan).balance, 0.0, 1.0), k)
		elif body is MassPlan:
			steady = lerpf(steady, 1.0 - (body as MassPlan).disorder, k)
		elif body is SpinePlan:
			steady = lerpf(steady, (body as SpinePlan).progress, k)
		noise *= exp(-dt * 0.8)
		step_usec = lerpf(step_usec, body.sim_usec, 0.05)
		show_usec = lerpf(show_usec, body.show_usec, 0.05)
		falls = Trials.mishaps(body)


## What it costs. Counted from the meshes and buffers actually in use.
static func cost(c: Creature) -> Dictionary:
	var out := {"triangles": 0, "bones": 0, "joints": 0, "ik": 0, "cheap": 0, "working": 0, "calls": 0, "bytes": 0}
	var seen := {}
	for n: Node in c.find_children("*", "GeometryInstance3D", true, false):
		var mesh: Mesh = null
		var times := 1
		if n is MultiMeshInstance3D:
			var mm := (n as MultiMeshInstance3D).multimesh
			if mm == null:
				continue
			mesh = mm.mesh
			times = mm.instance_count
			out.bytes += times * 64
		elif n is MeshInstance3D:
			mesh = (n as MeshInstance3D).mesh
		if mesh == null or not mesh is ArrayMesh:
			continue
		var shape := mesh as ArrayMesh
		for s in mesh.get_surface_count():
			var idx: int = shape.surface_get_array_index_len(s)
			var len: int = shape.surface_get_array_len(s)
			out.triangles += (idx if idx > 0 else len) / 3 * times
			out.calls += 1
			if not seen.has(mesh):
				var f := shape.surface_get_format(s)
				var wide := RenderingServer.mesh_surface_get_format_vertex_stride(f, len) + RenderingServer.mesh_surface_get_format_normal_tangent_stride(f, len) \
						+ RenderingServer.mesh_surface_get_format_attribute_stride(f, len)
				out.bytes += len * wide + idx * (2 if len < 65536 else 4)
		seen[mesh] = true
		if n.has_method("held"):
			out.bytes += var_to_bytes(n.held()).size()
	for set: Array in [c.limbs, c.feelers]:
		for l: Limb in set:
			out.bones += l.bones.size()
			out.joints += l.bones.size() + 1
			if l.primary:
				out.ik += 1
				out.working += int(l.state != Limb.FOLDED and l.state != Limb.LIMP)
			else:
				out.cheap += 1
	for t: PackedVector3Array in Bones.trunks_of(c):
		out.bones += t.size() - 1
		out.joints += t.size()
	return out


## The same body drawn at each level of detail, on this machine, now.
func measure_detail() -> void:
	var before := Quality.level
	var rows := []
	var vsync := DisplayServer.window_get_vsync_mode()
	DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
	var vp := get_viewport().get_viewport_rid()
	RenderingServer.viewport_set_measure_render_time(vp, true)
	for q in Quality.NAMES.size():
		Quality.level = q
		_grow_all()
		set_view(view)
		desk.busy("Measuring %s detail" % Quality.NAMES[q].to_lower())
		for _i in 20:
			await get_tree().process_frame
		var from := Time.get_ticks_usec()
		var frames := 0
		var draw := 0.0
		while Time.get_ticks_usec() - from < 1500000 or frames < 8:
			await get_tree().process_frame
			frames += 1
			draw += RenderingServer.viewport_get_measured_render_time_cpu(vp) + RenderingServer.viewport_get_measured_render_time_gpu(vp)
		var took := (Time.get_ticks_usec() - from) / 1000.0
		rows.append([Quality.NAMES[q], 1000.0 * frames / took, cost(bodies[0]).triangles, draw / frames])
	Quality.level = before
	RenderingServer.viewport_set_measure_render_time(vp, false)
	DisplayServer.window_set_vsync_mode(vsync)
	_grow_all()
	set_view(view)
	desk.detail_measured(rows)


func _unhandled_key_input(e: InputEvent) -> void:
	if not e.pressed or cave == null or gallery:
		return
	match e.physical_keycode:
		KEY_SPACE: play(not playing)
		KEY_COMMA, KEY_LEFT: step(-1)
		KEY_PERIOD, KEY_RIGHT: step(1)
		KEY_1, KEY_2, KEY_3, KEY_4, KEY_5: desk.press_view(e.physical_keycode - KEY_1)
		KEY_X: desk.toggle_contacts()
		KEY_T: eyepiece.turntable = not eyepiece.turntable
		KEY_TAB: desk.toggle_panel()
		KEY_Z:
			if e.is_command_or_control_pressed():
				go_back()
