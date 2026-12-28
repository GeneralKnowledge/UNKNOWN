class_name Stage
extends Node3D
## A cave with its air, its sound, whoever is watching and whatever lives there.
## The laboratory and the game are both one of these.

var cave: CaveField
var creatures: Array[Creature] = []
var observer := Observer.new()
var acoustics := Acoustics.new()
var ambience := Ambience.new()
var air := Atmosphere.new()
var debris := Debris.new()
var sight: Sightlines
var dressing := Dressing.new()
var drips := Drips.new()
var gore: Gore                ## not in the laboratory
var vermin: Vermin            ## likewise
var people: WallPeople        ## only where the walls are alive enough to have any
var lite := Quality.lite()
var touch := Quality.touch()

var _ears := {}               ## Creature -> Foley
var _noticed := {}            ## Creature -> takes one step in this many
var _tick := 0
var _shown := 0


func build(layout: CaveLayout) -> void:
	Senses.reset()
	if OS.has_feature("web"):
		add_child(WebFit.new())
		# A slow machine should get a slower cave, not a slideshow.
		Engine.max_physics_steps_per_frame = 2
	cave = CaveField.create(layout)
	sight = Sightlines.new(cave)
	if cave.baked:
		sight.adopt(cave.baked.sight)
	var rock := Tissue.material("rock")
	rock.set_shader_parameter("dry", float(layout.name == "hollow"))
	for m in cave.build_meshes():
		var mi := MeshInstance3D.new()
		mi.mesh = m
		mi.material_override = rock
		add_child(mi)
		sight.watch(mi, m.get_aabb())
	add_child(air)
	air.setup(cave)
	add_child(acoustics)
	acoustics.setup(cave)
	add_child(ambience)
	ambience.setup(cave, acoustics)
	add_child(dressing)
	dressing.setup(cave)
	if layout.name != "laboratory":
		gore = Gore.new()
		add_child(gore)
		gore.setup(self)
	for b in dressing.scattered:
		sight.watch(b[0], b[1])
	add_child(debris)
	debris.setup(cave, acoustics, air)
	add_child(drips)
	drips.setup(cave)
	ambience.dripped.connect(func(from: Vector3, to: Vector3) -> void:
		air.ripple(to, 0.15)
		drips.drop(from, to))
	ambience.cracked.connect(func(at: Vector3) -> void: debris.fall(at, 0.7))
	if layout.rooms.any(func(r: CaveLayout.Room) -> bool: return r.growth > 0.25):
		people = WallPeople.new()
		add_child(people)
		people.setup(cave, acoustics)
		people.sight = sight
		vermin = Vermin.new()
		add_child(vermin)
		vermin.setup(cave, acoustics)
		vermin.sight = sight
	observer.cave = cave
	observer.out = acoustics
	observer.waded.connect(air.ripple)
	add_child(observer)
	if lite:
		# Held beside the eye, the torch hides its own shadows. Drawing them
		# would mean every lit surface twice, and the second drawing does not
		# always land exactly on the first.
		observer.torch.shadow_enabled = false
		observer.torch.spot_angle_attenuation = 1.4
		observer.torch.light_energy *= 1.6 * Quality.UNSHADOWED


func grow(cfg: CreatureConfig, at: Vector3) -> Creature:
	var c := Creature.spawn(cfg, cave, at)
	add_child(c)
	c.shown_by_stage = true
	creatures.append(c)
	debris.watch(c)
	_ears[c] = Foley.new(c, acoustics)
	return c


func ungrow(c: Creature) -> void:
	_ears[c].close()
	_ears.erase(c)
	_noticed.erase(c)
	creatures.erase(c)
	c.queue_free()


## One step of everything that lives.
## They have all sat down to watch, and there is a great deal else to draw.
var audience := false


func advance(dt: float) -> void:
	Senses.tick(dt)
	_tick += 1
	for i in creatures.size():
		var c := creatures[i]
		if not c.visible:
			_ears[c].hush()
			continue
		if (_tick + i * 7) % 24 == 0:
			_noticed[c] = _matters(c)
		# What is round a corner lives at half speed, and what is far off round
		# a corner at a quarter. It is heard, but nobody can see it hurry.
		var each: int = _noticed.get(c, 1) if not c.busy else 1
		if audience:
			each = 2
		if (_tick + i) % each == 0:
			c.advance(dt)
			_ears[c].tick(dt)


func _matters(c: Creature) -> int:
	var eye := observer.camera.global_position
	var d := c.distance_to(eye)
	if d < 8.0 or cave.sees(eye, c.centre()):
		return 1
	if sight.sees(c.extent()):
		return 1 if d < 22.0 else 2
	return 2 if d < 22.0 else 4


## Draw only what the camera could be looking at.
func _present() -> void:
	var planes := observer.camera.get_frustum()
	_shown += 1
	for i in creatures.size():
		var c := creatures[i]
		if not c.visible:
			continue
		# A pose is as much work as a step. Close to, there is a new one every
		# picture; further off, where a hand moves less than a pixel or two in
		# that time, they take turns.
		var away := c.distance_to(observer.camera.global_position)
		if audience:
			away += 8.0
		var turns := 1 if away < 7.0 else (2 if away < 20.0 and not audience else 3)
		if (_shown + i) % turns:
			continue
		var box := c.extent()
		# Behind rock it is not drawn at all; behind your back it only keeps
		# the pose you last saw.
		c.unveil(sight.sees(box))
		c.stand_off(away)
		c.every_picture = turns == 1
		var middle := box.get_center()
		var reach := box.size.length() * 0.5
		if planes.all(func(p: Plane) -> bool: return p.distance_to(middle) < reach) and c.unveiled:
			c.present()


## Metres from p to the nearest part of anything.
func nearest(p: Vector3) -> float:
	var best := INF
	for c in creatures:
		if c.visible:
			best = minf(best, c.distance_to(p))
	return best


func _process(dt: float) -> void:
	if cave == null:
		return
	air.follow(observer.torch, dt)
	sight.look(observer.camera.global_position)
	sight.frame(observer.camera)
	if people:
		people.tick(dt, observer.torch)
		vermin.tick(dt, observer.camera.global_position, -observer.camera.global_basis.z, observer.torch)
	_present()
	# Wiring fails near them, and the small lives in the wall go quiet.
	var lamps := get_tree().get_nodes_in_group("lamps")
	for i in lamps.size():
		if (i + Engine.get_process_frames()) % 8 == 0:
			var l: Lamp = lamps[i]
			l.trouble = lerpf(l.trouble, clampf(1.2 - nearest(l.global_position) / 14.0, 0.0, 1.0), 1.0 - exp(-16.0 * dt))
	var by := Vector4(0, -100, 0, 9)
	var close := INF
	for c in creatures:
		var d := c.centre().distance_to(observer.camera.global_position)
		if c.visible and d < close:
			close = d
			by = Vector4(c.centre().x, c.centre().y, c.centre().z, 9)
	dressing.growth_material.set_shader_parameter("hush", by)


func throw_flare() -> void:
	var f := Flare.new()
	f.cave = cave
	f.out = acoustics
	f.position = observer.camera.position - observer.camera.basis.z * 0.5
	f.velocity = -observer.camera.basis.z * 13.0 + Vector3.UP * 2.0
	add_child(f)
