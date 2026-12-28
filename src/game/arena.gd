class_name Arena
extends Node3D
## The measuring hall. At the end of the week both departments bring what they
## have, and it is read out, and what is short is made up on the spot. What they
## both came from stands in the middle, lit from two directions: the standard
## drawing, that everybody is measured against.
##
## A crowd closes behind you and does not stop walking. Along the walls on the
## one hand is everything that was made from people, on the other everything that
## was not, and none of it moves. It has come to see you.

const FLASH := "user://flashes.cfg"
const RED := Color(1.0, 0.10, 0.05)
const BLUE := Color(0.16, 0.34, 1.0)
const SIZE := 4.7             ## how many times life size he is
const ROWS := 7
const ABREAST := 5
const CLOSES := -108.0        ## z where they fall in behind
const INSIDE := -128.5        ## z where there is nowhere further to be pushed
const FEWEST := 0.40          ## seconds between one face and the next, at the very least

var stage: Descent
var on := false               ## it has hold of you
var t := -1.0                 ## seconds since you were stood in front of him
var fever := 0.0              ## 0..1
var flashes := 0
var last_gap := INF
var _front := 0.0             ## z the first row has reached
var _floor := Vector3.ZERO
var _lamps: Array[Lamp] = []
var _mobs: Array[MultiMesh] = []
var _fronts: Array[MultiMesh] = []
var _stood := INF             ## where the front of them was when they were last put there
var _seated := false
var _close := Camera3D.new()
var _near_light := OmniLight3D.new()
var _great: Array[Creature] = []
var _faces: Array[Callable] = []
var _next := 0.0
var _held := 0.0              ## of the face that is up now
var _look: Transform3D
var _since := INF
var _step_in := 0.0
var _groan := 0.0
var _rng := RandomNumberGenerator.new()


## Whether they may be shown. It is asked for on the title.
static func shows_faces() -> bool:
	var f := ConfigFile.new()
	return f.load(FLASH) != OK or bool(f.get_value("arena", "flashes", true))


static func show_faces(yes: bool) -> void:
	var f := ConfigFile.new()
	f.set_value("arena", "flashes", yes)
	f.save(FLASH)


func setup(p_stage: Descent) -> void:
	stage = p_stage
	_rng.randomize()
	var l := stage.cave.layout
	_floor = l.at("arena") + Vector3(0, 0, -8.5)
	_floor += Vector3.DOWN * stage.cave.trace(_floor, Vector3.DOWN, 12.0)
	_raise_him()
	_gather()
	_offer()
	_measure()
	# Those it is made of see to themselves.
	for n in get_children():
		if n is GeometryInstance3D or n is Node3D and n.get_script() == null and not n is Light3D:
			stage.sight.watch(n, AABB(_floor + Vector3(-11, 0, -4), Vector3(22, 8, 20)))
	add_child(_close)
	_close.fov = 52.0
	_close.near = 0.03
	add_child(_near_light)
	_near_light.omni_range = 3.2
	_near_light.light_energy = 0.0
	_near_light.light_color = Color(0.86, 0.84, 0.76)
	_near_light.shadow_enabled = false


# --- Him ------------------------------------------------------------------------------------

## Four arms and four legs, as he was drawn: once in the square, once in the circle.
func _raise_him() -> void:
	var stone := Tissue.material("hand")
	for q: Array in [["pale", Color(0.50, 0.48, 0.44)], ["raw", Color(0.43, 0.41, 0.38)], ["bruise", Color(0.40, 0.39, 0.37)], ["wetness", 0.12], ["perfect", 1.0]]:
		stone.set_shader_parameter(q[0], q[1])
	var him := Node3D.new()
	him.position = _floor
	add_child(him)
	var hips := 0.9 + (Limb.LEG_LENGTH - 0.01) * SIZE
	var body := Transform3D(Basis.from_scale(Vector3.ONE * SIZE), Vector3(0, hips - Torso.HIP.y * SIZE, 0))
	var trunks: Array[Transform3D] = [body]
	var limbs := []
	var arm := (Limb.ARM[0] + Limb.ARM[1]) * SIZE * 0.995
	var leg := Limb.LEG_LENGTH * SIZE * 0.995
	for side: float in [-1.0, 1.0]:
		var shoulder := body * (Torso.SHOULDER * Vector3(side, 1, 1))
		var hip := body * (Torso.HIP * Vector3(side, 1, 1))
		limbs.append([shoulder, shoulder + Vector3(side, 0.0, 0.02) * arm, Vector3(0, -1, 0.2).normalized(), true, SIZE, 0.05])
		limbs.append([shoulder, shoulder + Vector3(side * 0.88, 0.47, -0.05).normalized() * arm, Vector3(0, -1, 0.2).normalized(), true, SIZE, 0.05])
		limbs.append([hip, hip + Vector3(side * 0.03, -1, 0.0).normalized() * leg, Vector3.BACK, false, SIZE])
		limbs.append([hip, hip + Vector3(side * 0.50, -0.87, -0.05).normalized() * leg, Vector3(side * 0.5, 0, 1).normalized(), false, SIZE])
	stage.sanctum._carve_people(him, trunks, limbs, stone, true)
	# What he is measured against.
	var p := Props.new()
	him.add_child(p)
	var bronze := p.paint(Color(0.34, 0.25, 0.11), 0.7, 0.3)
	var foot := hips - leg
	var wide := (Torso.SHOULDER.x + Limb.ARM[0] + Limb.ARM[1] + 0.17) * SIZE
	var tall := body.origin.y + (Torso.NECK.y + 0.24) * SIZE
	var top := foot + 2.0 * wide
	var frame := Node3D.new()
	p.add_child(frame)
	for q: Array in [[Vector3(-wide, foot, 0), Vector3(wide, foot, 0)], [Vector3(-wide, top, 0), Vector3(wide, top, 0)], [Vector3(-wide, foot, 0), Vector3(-wide, top, 0)], [Vector3(wide, foot, 0), Vector3(wide, top, 0)]]:
		p.rod(frame, q[0] + Vector3(0, 0, -0.55), q[1] + Vector3(0, 0, -0.55), 0.055, bronze)
	var navel := body.origin.y - 0.16 * SIZE
	var round := navel - foot + 0.1
	for k in 48:
		var a := TAU * k / 48.0
		var b := TAU * (k + 1) / 48.0
		p.rod(frame, Vector3(sin(a) * round, navel - cos(a) * round, -0.62), Vector3(sin(b) * round, navel - cos(b) * round, -0.62), 0.05, bronze)
	var step := CylinderMesh.new()
	step.top_radius = 3.1
	step.bottom_radius = 3.5
	step.height = 1.1
	step.radial_segments = 28
	step.rings = 1
	p.add(frame, step, p.paint(Color(0.16, 0.15, 0.14), 0.0, 0.5), Vector3(0, foot - 0.62, 0)).visibility_range_end = 0.0
	for c in frame.get_children():
		(c as GeometryInstance3D).visibility_range_end = 0.0
	p.combine()
	_height = tall
	for side: float in [-1.0, 1.0]:
		# Blue from the west, red from the east.
		var lamp := Lamp.make(Lamp.Kind.STEADY, BLUE if side < 0.0 else RED, 14.0, 24.0)
		lamp.position = _floor + Vector3(side * 7.5, 5.5, 5.5)
		lamp.omni_attenuation = 0.9
		lamp.light_volumetric_fog_energy = 0.5
		lamp.power = 0.22
		lamp.plain = Quality.lite()
		add_child(lamp)
		_lamps.append(lamp)
		# Down past the two of them, to where they meet on him.
		var high := _floor + Vector3(side * 6.5, 3.0, 4.0)
		high.y += stage.cave.trace(high, Vector3.UP, 20.0) - 0.2
		add_child(Shaft.make(high, _floor + Vector3(side * -0.8, 0.0, 0.3), 0.5, 3.0, Color.WHITE, 0.85, lamp, 0.8, 0.8))
		var low := Lamp.make(Lamp.Kind.LIVING, BLUE if side < 0.0 else RED, 5.0, 13.0)
		low.position = _floor + Vector3(side * 11.0, 7.0, 9.0)
		low.power = 0.4
		add_child(low)
		_lamps.append(low)


var _height := 8.0


# --- Those who are there already, and those who bring you --------------------------------------

func _cloth(side: float) -> ShaderMaterial:
	var m := Tissue.material("robe")
	m.set_shader_parameter("dark", Color(0.028, 0.048, 0.125) if side < 0.0 else Color(0.150, 0.026, 0.020))
	m.set_shader_parameter("worn", Color(0.065, 0.090, 0.150) if side < 0.0 else Color(0.185, 0.070, 0.045))
	return m


func _flame(side: float) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = load("res://shaders/flame.gdshader")
	m.set_shader_parameter("core", Color(0.55, 0.75, 1.0) if side < 0.0 else Color(1.0, 0.45, 0.25))
	m.set_shader_parameter("halo_colour", BLUE if side < 0.0 else RED)
	return m


func _many(mesh: Mesh, m: Material, count: int) -> MultiMesh:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = count
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.custom_aabb = AABB(_floor + Vector3(-18, -2, -6), Vector3(36, 14, 46))
	add_child(mi)
	return mm


func _gather() -> void:
	var card := QuadMesh.new()
	card.size = Vector2(0.24, 0.24)
	card.center_offset = Vector3(0, 0.11, 0)
	for side: float in [-1.0, 1.0]:
		var spots: Array[Transform3D] = []
		for k in 40:
			if spots.size() >= (14 if Quality.lite() else 24):
				break
			var a := side * lerpf(0.55, 1.75, fposmod(k * 0.618, 1.0))
			var r := lerpf(5.6, 10.5, fposmod(k * 0.7549, 1.0))
			var p := _floor + Vector3(sin(a) * r, 1.6, cos(a) * r)
			if stage.cave.dist(p) < 0.8 or spots.any(func(x: Transform3D) -> bool: return x.origin.distance_to(p + Vector3.DOWN * 1.6) < 1.1):
				continue
			p += Vector3.DOWN * stage.cave.trace(p, Vector3.DOWN, 6.0)
			spots.append(Transform3D(Basis(Vector3.UP, atan2(_floor.x - p.x, _floor.z - p.z)), p))
		var sat := _many(MeshForge.pilgrim(false), _cloth(side), spots.size())
		var lit := _many(card, _flame(side), spots.size())
		for i in spots.size():
			sat.set_instance_transform(i, spots[i])
			lit.set_instance_transform(i, Transform3D(Basis.IDENTITY, spots[i] * Vector3(0.0, 0.62, 0.52)))
		# And the ones behind you. They are not there until you have gone by.
		var cloth := _cloth(side)
		cloth.set_shader_parameter("walking", 1.0)
		var mob := _many(MeshForge.pilgrim(true), cloth, ROWS * ABREAST)
		mob.visible_instance_count = 0
		_mobs.append(mob)
		var front := _many(MeshForge.pilgrim(true, true), cloth, ABREAST)
		front.visible_instance_count = 0
		_fronts.append(front)


## What has been brought to him.
func _offer() -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 21
	var heads: Array[Transform3D] = []
	# Against the foot of it, one row resting on another.
	for i in 74:
		var row := 0 if i < 38 else (1 if i < 64 else 2)
		var k: int = [i, i - 38, i - 64][row]
		var a: float = lerpf(-1.5, 1.5, (k + 0.5 + r.randf_range(-0.2, 0.2)) / [38, 26, 10][row])
		var out: float = [3.92, 3.80, 3.70][row] + (0.24 * r.randf() if row == 0 and k % 3 == 0 else 0.03 * r.randf())
		var p := _floor + Vector3(sin(a) * out, 1.2, cos(a) * out)
		p += Vector3.DOWN * stage.cave.trace(p, Vector3.DOWN, 4.0)
		heads.append(Transform3D(Basis(Vector3.UP, a + r.randfn() * 0.5) * Basis(Vector3.BACK, r.randfn() * 0.25), p + Vector3.UP * (0.02 + 0.14 * row)))
	Flock.of(stage, self, BodyForge.head(), Flock.body("alike"), heads, 3.0, 40.0, 0.05)
	var hung: Array[Transform3D] = []
	for i in 14:
		var side := -1.0 if i % 2 else 1.0
		var p := _floor + Vector3(side * (6.3 + 1.5 * (i % 3)), 4.0, -1.5 + i * 1.15)
		var up := stage.cave.trace(p, Vector3.UP, 20.0)
		if stage.cave.dist(p) < 0.8 or up > 18.0:
			continue
		var at := Vector3(p.x, minf(p.y + up - 0.6, _floor.y + r.randf_range(5.2, 6.8)), p.z)
		hung.append(Transform3D(Basis(Vector3.UP, r.randf() * TAU), at))
		var down := stage.cave.trace(at + Vector3.DOWN * 2.0, Vector3.DOWN, 20.0)
		if i % 2 == 0:
			stage.gore._drips.append([at + Vector3.DOWN * 1.9, at + Vector3.DOWN * (2.0 + down), r.randf()])
	Flock.of(stage, self, BodyForge.who("hung"), Flock.body("swings"), hung, 7.0, 45.0)
	var cord := Tissue.material("prop")
	cord.set_shader_parameter("paint", Color(0.16, 0.12, 0.08))
	Flock.of(stage, self, Flock.boxes([[Vector3(0, 4.0, 0), Vector3(0.03, 8.0, 0.03)]]), cord, hung, 99.0, 45.0, 0.0)
	# It all runs towards him.
	stage.gore.spill(_floor, 11.0)


## The totals, and a line on the floor for each of you to stand on.
func _measure() -> void:
	var w := Works.open(stage, self)
	for side: float in [-1.0, 1.0]:
		var p := _floor + Vector3(side * 7.0, 0, 3.0)
		p.y = w.floor_at(p + Vector3.UP * 2.0)
		w.next()
		# A scale each, and the needles do not agree.
		w.box(w.bench, Vector3(1.8, 0.14, 1.8), w.steel, p + Vector3(0, 0.10, 0))
		w.rod(w.bench, p + Vector3(side * 0.95, 0, -0.6), p + Vector3(side * 0.95, 4.2, -0.6), 0.09, w.steel)
		w.gauge(p + Vector3(side * 0.95, 4.0, -0.5), 0.0, 0.5 + 0.06 * side, 0.62)
		w.plate("PARTS" if side < 0.0 else "FLUIDS", p + Vector3(side * 0.95, 5.05, -0.5), 0.0, 0.34, Works.PARTS if side < 0.0 else Works.FLUIDS)
		w.board("THIS WEEK", 74 if side > 0.0 else 73, p + Vector3(side * 0.95, 2.45, -0.45), 0.0, "of 74" if side > 0.0 else "of 74.  ONE SHORT")
	# Heights, on a rule beside him, up to his.
	w.next()
	var foot := _floor + Vector3(3.75, 0, 0.4)
	w.box(w.bench, Vector3(0.34, 8.6, 0.06), w.white, foot + Vector3(0, 4.9, 0))
	for k in 44:
		w.box(w.bench, Vector3(0.24 if k % 5 == 0 else 0.12, 0.02, 0.01), w.black, foot + Vector3(-0.05, 0.75 + k * 0.19, 0.035))
	w.plate("STANDARD", foot + Vector3(0, 0.62, 0.10), 0.0, 0.13, Works.PLATE, Works.INK)
	w.close(AABB(_floor - Vector3(10, 1, 4), Vector3(20, 12, 12)))


# --- What happens -----------------------------------------------------------------------------

func tick(dt: float) -> void:
	var o := stage.observer
	var feet := o.feet()
	var here := absf(feet.x - _floor.x) < 17.0 and feet.z < -92.0 and feet.z > -156.0
	# Nor is any of it seen from the engine, whatever the rock between them allows.
	visible = o.camera.global_position.distance_to(_floor) < 44.0
	if here and not _seated and feet.z < -96.0:
		_seat()
	elif _seated and not here:
		forget()
	if not here:
		return
	if not on and feet.z < CLOSES:
		on = true
		_front = feet.z + _unseen(feet)
	if not on:
		return
	_press(dt, feet)
	if t < 0.0 and feet.z < INSIDE:
		t = 0.0
	if t < 0.0:
		return
	t += dt
	# He is lit from both sides, and then more.
	fever = clampf((t - 9.0) / Litany.END, 0.0, 1.0)
	for i in _lamps.size():
		_lamps[i].power = lerpf(0.22, 0.75, smoothstep(0.0, 6.0, t)) + 0.55 * fever * fever
	o.fear = clampf(0.25 + fever, 0.0, 1.0)
	if t > 9.0 and stage.rite.ending < 0.0 and not stage.rite.over:
		stage.rite.climb()
	_watch(dt)
	_show(dt)
	if t > 9.0 + Litany.END - 0.4:
		_done()


## How far behind you they can be without having come from nowhere.
func _unseen(feet: Vector3) -> float:
	var o := stage.observer
	var look := -o.camera.global_basis.z
	var far := 6.5
	while far < 22.0 and look.z > -0.35:
		var there := Vector3(_middle(feet.z + far), feet.y + 1.5, feet.z + far)
		var way := there - o.camera.global_position
		if stage.cave.trace(o.camera.global_position, way.normalized(), way.length()) < way.length() - 0.8:
			break
		far += 1.0
	return far


## They stand very close together and they are all walking.
func _press(dt: float, feet: Vector3) -> void:
	var o := stage.observer
	var pace := 0.95 if t < 0.0 else 0.0
	if _front > feet.z + 4.0:
		pace = 2.4
	_front = maxf(_front - pace * dt, INSIDE + 1.6)
	var into := feet.z - (_front - 0.75)
	if into > 0.0 and not o.held:
		# It is not violent. There is only nowhere to put your foot but forward.
		o.carry(Vector3(clampf(_middle(feet.z) - feet.x, -0.4, 0.4) * dt, 0, -minf(into, 3.0 * dt)))
		_groan -= dt
		if _groan <= 0.0:
			_groan = 1.1
			stage.acoustics.play("scrape", feet + Vector3(0, 1.0, 0.8), -20.0, 0.7)
	_step_in -= dt
	if _step_in <= 0.0 and pace > 0.0:
		_step_in = Litany.BEAT * 0.5
		stage.acoustics.play("boot", Vector3(_middle(_front) + _rng.randf_range(-1.5, 1.5), feet.y, _front + 0.5), -14.0, _rng.randf_range(0.65, 0.85))
	stage.rite.at = Vector3(_middle(_front), feet.y + 1.3, _front + 1.0)
	stage.rite.along = clampf(inverse_lerp(CLOSES, INSIDE, feet.z) * 0.6 + maxf(t, 0.0) * 0.045, 0.0, 1.0)
	if _front == _stood and pace <= 0.0:
		return
	_stood = _front if pace <= 0.0 else INF
	var beat := stage.rite.clock() / Litany.BEAT
	var open := smoothstep(-118.0, INSIDE, _front)
	for s in 2:
		var side := -1.0 if s == 0 else 1.0
		var n := 0
		var first := 0
		for row in ROWS:
			for k in ABREAST:
				# Half of each, down the middle, and no gap between.
				var along := _front + row * lerpf(1.05, 0.8, open) + 0.25 * sin(k * 2.7 + row)
				var x := side * (0.32 + k * lerpf(0.42, 1.35, open)) + 0.12 * sin(row * 5.1 + k)
				var p := Vector3(_middle(along) + x, feet.y + 1.2, along + open * absf(x) * -0.22)
				if stage.cave.dist(p) < 0.30:
					continue
				var ground := stage.cave.trace(p, Vector3.DOWN, 4.0)
				var lift := sin(PI * fposmod(beat * 0.5 + 0.5 * float(k % 2), 1.0)) * float(pace > 0.0)
				var b := Basis(Vector3.UP, PI + sin(k * 2.4 + row) * 0.08) * Basis(Vector3.BACK, 0.05 * lift * side) * Basis(Vector3.RIGHT, 0.05)
				var there := Transform3D(b, p + Vector3.DOWN * (ground - 0.02 * lift))
				if row == 0:
					_fronts[s].set_instance_transform(first, there)
					first += 1
				else:
					_mobs[s].set_instance_transform(n, there)
					n += 1
		_mobs[s].visible_instance_count = n
		_fronts[s].visible_instance_count = first


## The way they come, at this z.
func _middle(z: float) -> float:
	return lerpf(-23.5, -20.0, clampf(inverse_lerp(-101.0, -124.0, z), 0.0, 1.0))


## Everything that will be in the front row.
func _seat() -> void:
	_seated = true
	stage.audience = true
	var d := stage.director
	_faces.clear()
	d.seated = true
	# The other side has sent its own, and they never leave this room.
	var i := 0
	if _great.is_empty():
		for cfg: CreatureConfig in [CreatureConfig.wall_walker(), CreatureConfig.six(), CreatureConfig.upright()].slice(0, 2 if stage.lite else 3):
			_great.append(stage.grow(cfg.sibling(_rng.randi() & 0xffffff), _floor + Vector3(-13.6, 4.4, 4.5 + _great.size() * 4.5)))
	for c in _great:
		c.visible = true
		c.place(_floor + Vector3(-13.6, 4.4, 4.5 + i * 4.5))
		c.mind.command(c.centre())
		c.mind.attention = _floor + Vector3(0, 1, 16)
		_faces.append(_made_face.bind(c))
		i += 1
	i = 0
	for part: int in [Director.Part.MASS, Director.Part.CRAWLER, Director.Part.ATTEMPT]:
		var c: Creature = d.cast[part]
		var at := _floor + Vector3(13.6, 4.4, 4.5 + i * 5.0)
		c.place(at)
		c.mind.command(c.centre())
		c.mind.attention = _floor + Vector3(0, 1, 16)
		if part != Director.Part.ATTEMPT:
			_faces.append(_made_face.bind(c))
		i += 1


func _made_face(c: Creature) -> Array:
	var e := c.eye()
	var out := (stage.observer.camera.global_position - e).normalized()
	if c is MassPlan:
		var m := c as MassPlan
		var best := -INF
		for f in m.faces:
			var facing := m.normals[f.host].dot(out) + _rng.randf() * 0.7
			if facing > best:
				best = facing
				e = m.p[f.host]
				out = m.normals[f.host].lerp(out, 0.3).normalized()
	return [e + out * (_rng.randf_range(0.8, 1.1) if c is MassPlan else _rng.randf_range(0.42, 0.7)), e]


## They lean, and look at you, and one of them says something.
func _watch(dt: float) -> void:
	var d := stage.director
	var eye := stage.observer.camera.global_position
	for b in _great:
		b.mind.attention = eye
		b.distress = maxf(b.distress, fever * 0.9)
	for part: int in [Director.Part.MASS, Director.Part.CRAWLER, Director.Part.ATTEMPT]:
		var c: Creature = d.cast[part]
		c.mind.attention = eye
		c.distress = maxf(c.distress, fever * 0.9)
	_since += dt
	if _since > lerpf(3.4, 0.9, fever) and t > 3.0:
		_since = 0.0
		var red := _rng.randf() < 0.5
		var from := _floor + Vector3(13.0 if red else -13.0, 4.5, _rng.randf_range(2.0, 14.0))
		stage.acoustics.play("scream" if fever > 0.45 else "voice", from, lerpf(-12.0, 0.0, fever), _rng.randf_range(0.75, 1.05) * (1.0 if red else 0.62))


## One of the faces, much too near, for less time than it takes to be sure. They
## come further apart than three to a second, and they are no brighter than the
## room.
func _show(dt: float) -> void:
	last_gap += dt
	if _held > 0.0:
		_held -= dt
		var shake := Vector3(_rng.randfn(), _rng.randfn(), _rng.randfn())
		_close.global_transform = _look.translated(shake * 0.010)
		_close.rotate_object_local(Vector3.BACK, _rng.randfn() * 0.02)
		_near_light.position = _look.origin + _look.basis.y * 0.3 + _look.basis.x * 0.25
		if _held <= 0.0:
			_put_away()
		return
	if fever < 0.22 or fever > 0.985 or _faces.is_empty() or not shows_faces_now:
		return
	_next -= dt
	if _next > 0.0 or last_gap < FEWEST:
		return
	_next = lerpf(2.4, FEWEST, smoothstep(0.2, 0.9, fever))
	_held = lerpf(0.10, 0.22, fever)
	last_gap = 0.0
	flashes += 1
	var q: Array = _faces[_rng.randi() % _faces.size()].call()
	if stage.cave.dist(q[0]) < 0.12:
		return
	_look = Transform3D(Basis.IDENTITY, q[0]).looking_at(q[1])
	_close.global_transform = _look
	_close.make_current()
	_near_light.light_energy = 1.8
	_near_light.position = _look.origin + _look.basis.y * 0.3 + _look.basis.x * 0.25
	for c in stage.creatures:
		if c.distance_to(q[1]) < 1.5:
			c.unveil(true)
			c.stand_off(0.6)
			c.present()


var shows_faces_now := true


func _put_away() -> void:
	_held = 0.0
	_near_light.light_energy = 0.0
	if not stage.observer.camera.current:
		stage.observer.camera.make_current()


## Then it stops, and you were always going to be on one side or the other.
func _done() -> void:
	_put_away()
	on = false
	t = -1.0
	stage.rite.hush()
	stage.finish("measured", Color.BLACK, 0.15)


func forget() -> void:
	_put_away()
	on = false
	_seated = false
	t = -1.0
	fever = 0.0
	_next = 0.0
	for b in _great:
		stage.ungrow(b)
	_great.clear()
	_since = INF
	shows_faces_now = shows_faces()
	stage.audience = false
	_stood = INF
	for m in _mobs + _fronts:
		m.visible_instance_count = 0
	for i in _lamps.size():
		_lamps[i].power = 0.22 if i % 2 == 0 else 0.4
	stage.director.seated = false
