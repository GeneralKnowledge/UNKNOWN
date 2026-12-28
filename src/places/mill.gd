class_name Mill
extends Node3D
## The press. They have all come, from both sides, and they are all going the same way. You
## are somewhere in the middle. Nobody is holding you. There are only a great
## many of them behind.

const IN := 113.2             ## z past which there are people behind you
const EDGE := 128.0
const FLOOR := 1.0
const START := 110.5          ## behind the doors
const REACH := 19.9           ## how far they walk before they come round again
const PULL := 2.9             ## metres of roller they turn at a time
const NEAR := 4.0             ## closer than this they are drawn properly
const CLOSE_BY := 64

var stage: Descent
var on := false
var t := 0.0
var _mob: ShaderMaterial
var _touch: ShaderMaterial
var _crowd := Node3D.new()
var _data: PackedColorArray = []
var _by_you: MultiMesh        ## the few you could touch
var _pick_in := 0.0
var _rollers: Array[Node3D] = []
var _walked := 0.0
var _pace := 0.35
var _grind: Acoustics.Voice
var _wet_in := 0.0
var _red: Lamp
var _done := false
var _arms: Array[Node3D] = []
var _pulled := 0.0


func setup(p_stage: Descent) -> void:
	stage = p_stage
	_mob = Tissue.material("mob")
	_mob.set_shader_parameter("origin", Vector3(34, FLOOR, START))
	var lanes := 23 if Quality.lite() else 29
	var rows := 27 if Quality.lite() else 34
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	mm.mesh = MeshForge.one_of_many()
	mm.instance_count = lanes * rows
	var r := RandomNumberGenerator.new()
	r.seed = 8
	for i in mm.instance_count:
		var lane := i % lanes
		mm.set_instance_transform(i, Transform3D(Basis.IDENTITY, Vector3(34, FLOOR, 120)))
		_data.append(Color((i / lanes + 0.5 * (lane % 2) + r.randf_range(-0.2, 0.2)) / rows, (lane - (lanes - 1) * 0.5) / (lanes * 0.5), r.randf(), 0))
		mm.set_instance_custom_data(i, _data[i])
	add_child(_crowd)
	_by_you = MultiMesh.new()
	_by_you.transform_format = MultiMesh.TRANSFORM_3D
	_by_you.use_custom_data = true
	_by_you.mesh = MeshForge.pilgrim(true, true)
	_by_you.instance_count = CLOSE_BY
	for i in CLOSE_BY:
		_by_you.set_instance_transform(i, Transform3D(Basis.IDENTITY, Vector3(34, FLOOR, 120)))
	_by_you.visible_instance_count = 0
	for some: MultiMesh in [mm, _by_you]:
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = some
		mi.material_override = _mob if some == mm else _mob.duplicate()
		mi.custom_aabb = AABB(Vector3(22, -4, 109), Vector3(24, 9, 24))
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_crowd.add_child(mi)
		stage.sight.watch(mi, AABB(Vector3(23, 0, 112), Vector3(22, 4, 19)))
		if some == _by_you:
			_touch = mi.material_override
	_mob.set_shader_parameter("between", Vector2(NEAR, 999.0))
	_touch.set_shader_parameter("between", Vector2(0.0, NEAR))
	_build_rollers()
	_build_doors()
	_fit()
	_red = Lamp.make(Lamp.Kind.LIVING, Color(1.0, 0.12, 0.05), 26.0, 20.0)
	_red.position = Vector3(34, 4.6, 127.6)
	add_child(_red)
	for x: float in [-4.5, -1.5, 1.6, 4.4]:
		add_child(Shaft.make(Vector3(34 + x * 0.7, 1.5, 128.2), Vector3(34 + x * 1.5, 6.2, 117.0), 0.5, 1.9, Color.WHITE, 0.05, _red, 0.9))
	for side: float in [-1.0, 1.0]:
		var l := Lamp.make(Lamp.Kind.STEADY, Arena.BLUE if side < 0.0 else Arena.RED, 16.0, 19.0)
		l.position = Vector3(34 + side * 7.0, 6.5, 119)
		add_child(l)
	stage.gore.spill(Vector3(34, 1, 128), 13.0)
	_grind = stage.acoustics.voice("grind", 1.0)
	_grind.pitch = 0.55
	_grind.pos = Vector3(34, 0.5, 130)
	# Hooks over it, and what is still on them.
	var hung: Array[Transform3D] = []
	for i in 16:
		var p := Vector3(25.5 + (i % 8) * 2.4 + r.randf_range(-0.4, 0.4), 6, 117.0 + (i / 8) * 6.0 + r.randf_range(-1.5, 1.5))
		var up := stage.cave.trace(p, Vector3.UP, 12.0)
		hung.append(Transform3D(Basis(Vector3.UP, r.randf() * TAU), Vector3(p.x, minf(p.y + up - 1.0, 6.4), p.z)))
	Flock.of(stage, self, BodyForge.who("hung"), Flock.body("swings"), hung, 9.0, 34.0)
	var chains: Array[Transform3D] = []
	for h in hung:
		chains.append(Transform3D(Basis.IDENTITY, h.origin))
	var link := []
	for k in 12:
		link.append([Vector3(0, 0.2 + k * 0.42, 0), Vector3(0.05 if k % 2 else 0.02, 0.44, 0.02 if k % 2 else 0.05)])
	var iron := Tissue.material("prop")
	iron.set_shader_parameter("paint", Color(0.10, 0.08, 0.07))
	iron.set_shader_parameter("metal", 0.7)
	Flock.of(stage, self, Flock.boxes(link), iron, chains, 99.0, 34.0, 0.0)


## Where they come in. Nobody has counted how far back it goes.
func _build_doors() -> void:
	var stone := []
	var dark := []
	for side: float in [-1.0, 1.0]:
		for k in 4:
			var x := side * (4.2 + 2.1 * k)
			dark.append([Vector3(x, 1.3, 0.0), Vector3(1.6, 2.6, 0.02)])
			stone.append([Vector3(x, 2.78, 0.10), Vector3(2.12, 0.36, 0.62)])
			stone.append([Vector3(x - 1.02, 1.3, 0.08), Vector3(0.44, 2.6, 0.52)])
			stone.append([Vector3(x + 1.02, 1.3, 0.08), Vector3(0.44, 2.6, 0.52)])
	var wall := Tissue.material("prop")
	wall.set_shader_parameter("paint", Color(0.17, 0.15, 0.13))
	wall.set_shader_parameter("decay", -0.6)
	var night := StandardMaterial3D.new()
	night.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	night.albedo_color = Color(0.004, 0.0, 0.0)
	for q: Array in [[stone, wall], [dark, night]]:
		var mi := MeshInstance3D.new()
		mi.mesh = Flock.boxes(q[0])
		mi.material_override = q[1]
		mi.position = Vector3(34, FLOOR, 111.3)
		add_child(mi)
		stage.sight.watch(mi, AABB(Vector3(23, 0, 110), Vector3(22, 4, 3)))


## Two of them, turning towards each other, with teeth.
func _build_rollers() -> void:
	var iron := Tissue.material("prop")
	iron.set_shader_parameter("paint", Color(0.13, 0.05, 0.04))
	iron.set_shader_parameter("metal", 0.75)
	iron.set_shader_parameter("decay", 0.45)
	for k in 2:
		var n := Node3D.new()
		# One at the lip, and one behind it that is as high as the room.
		var r: float = [0.86, 2.7][k]
		n.position = Vector3(34, [-0.35, 2.0][k], [129.0, 132.75][k])
		add_child(n)
		var drum := CylinderMesh.new()
		drum.top_radius = r
		drum.bottom_radius = r
		drum.height = 21.0
		drum.radial_segments = 28
		var a := MeshInstance3D.new()
		a.mesh = drum
		a.rotation.z = PI / 2
		a.material_override = iron
		n.add_child(a)
		var teeth := []
		for ring in 26:
			for i in [7, 16][k]:
				var turn: float = TAU * (i + 0.5 * (ring % 2)) / [7.0, 16.0][k]
				teeth.append([Vector3((ring - 12.5) * 0.8, sin(turn) * (r + 0.12), cos(turn) * (r + 0.12)), Vector3(0.20, 0.17 + 0.09 * k, 0.44 + 0.14 * k), Vector3(-turn, 0, 0)])
		var b := MeshInstance3D.new()
		b.mesh = Flock.boxes(teeth)
		b.material_override = iron
		n.add_child(b)
		_rollers.append(n)


## Nothing here has a motor. On top of each end of it there is something that was
## put there to turn it, a long time ago, and that has two very good arms.
func _work_it() -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 31
	var lumps: Array[Transform3D] = []
	for side: float in [-1.0, 1.0]:
		var at := Vector3(34 + side * 7.4, 8.7, 131.3)
		var middle := MeshInstance3D.new()
		var ball := SphereMesh.new()
		ball.radius = 0.86
		ball.height = 1.72
		ball.radial_segments = 20
		ball.rings = 10
		middle.mesh = ball
		middle.material_override = Tissue.material("viscera")
		middle.transform = Transform3D(Basis.from_scale(Vector3(2.15, 1.15, 1.0)), at)
		add_child(middle)
		stage.sight.watch(middle, AABB(Vector3(22, 1, 126), Vector3(24, 11, 6)))
		for i in 40:
			var y := 1.0 - 2.0 * (i + 0.5) / 40.0
			var a := i * 2.399
			var n := Vector3(cos(a) * sqrt(1.0 - y * y), y, sin(a) * sqrt(1.0 - y * y))
			var along := n.cross(Vector3(r.randfn(), r.randfn(), r.randfn())).normalized()
			var out_ := n * r.randf_range(0.88, 1.02)
			lumps.append(Transform3D(Basis(along.cross(n), along, n), at + Vector3(out_.x * 2.1, out_.y * 1.15, out_.z * 0.95)))
		for hand: float in [-1.0, 1.0]:
			var arm := Node3D.new()
			arm.position = at + Vector3(hand * 1.5, -0.5, -0.4)
			arm.set_meta("y", arm.position.y)
			add_child(arm)
			_arms.append(arm)
			stage.sanctum._carve_people(arm, [Transform3D(Basis.from_scale(Vector3.ONE * 0.001), Vector3.ZERO)] as Array[Transform3D],
					[[Vector3.ZERO, Vector3(0, -3.55, 0), Vector3(hand, 0, -0.3).normalized(), true, 3.55 / 0.545, 0.93]], null, false)
			stage.sight.watch(arm, AABB(Vector3(22, 1, 126), Vector3(24, 11, 6)))
	Flock.of(stage, self, BodyForge.who("towed"), Flock.body(), lumps, 12.0, 34.0, 0.06)


## What it says on the walls, for those who can still see the walls.
func _fit() -> void:
	var w := Works.open(stage, self)
	w.plate("PRESS", Vector3(34, 9.4, 131.7), PI, 0.7, Works.PARTS)
	w.plate("KEEP MOVING", Vector3(34, 7.9, 131.7), PI, 0.34)
	for side: float in [-1.0, 1.0]:
		w.next()
		# The frame that holds the rollers up, and what turns them.
		w.box(w.bench, Vector3(0.9, 8.5, 2.4), w.steel, Vector3(34 + side * 10.6, 3.5, 131.2))
		w.box(w.bench, Vector3(1.1, 1.3, 1.3), w.iron, Vector3(34 + side * 10.5, 2.0, 131.4))
		w.gauge(Vector3(34 + side * 10.6, 5.6, 129.95), PI, 0.93, 0.42)
		w.board("TONNES", 61 if side < 0.0 else 60, Vector3(34 + side * 11.85, 3.6, 121.0), -side * PI / 2, "before lunch")
		w.pipe([Vector3(34 + side * 11.6, 7.4, 111.4), Vector3(34 + side * 11.6, 7.4, 131.5)], 0.16)
		w.pipe([Vector3(34 + side * 11.6, 8.0, 111.4), Vector3(34 + side * 11.6, 8.0, 131.5)], 0.10)
	_work_it()
	# A steel lip where the floor stops, striped for safety.
	w.next()
	for k in 24:
		w.box(w.bench, Vector3(0.95, 0.03, 0.42), w.paint(Color(0.40, 0.30, 0.03) if k % 2 else Color(0.03, 0.03, 0.03), 0.0, 0.1), Vector3(22.6 + k, FLOOR + 0.02, 127.6), Vector3(0, 0.5, 0))
	w.close(AABB(Vector3(22, 0, 111), Vector3(24, 12, 21)))


func here(p: Vector3) -> bool:
	return absf(p.x - 34.0) < 13.0 and p.z > 106.0 and p.z < 135.0


func tick(dt: float) -> void:
	var o := stage.observer
	var feet := o.feet()
	var near := here(feet)
	_crowd.visible = near or feet.distance_to(Vector3(34, 1, 98)) < 9.0
	_grind.level = float(feet.distance_to(Vector3(34, 1, 120)) < 40.0)
	if not near:
		return
	_rollers[0].rotation.x += dt * 1.25
	_rollers[1].rotation.x -= dt * 0.42
	_pulled += dt * 0.42 * 2.7 / PULL
	for k in _arms.size():
		# Hand over hand. One is always on its way back.
		var s := fposmod(_pulled + 0.5 * (k % 2), 1.0)
		var down := s < 0.62
		var on_ := s / 0.62 if down else 1.0 - (s - 0.62) / 0.38
		_arms[k].rotation.x = lerpf(0.42, -0.42, on_ if down else smoothstep(0.0, 1.0, on_))
		_arms[k].position.y = _arms[k].get_meta("y") + (0.0 if down else 0.45 * sin(PI * (s - 0.62) / 0.38))
	_walked += _pace * dt
	for m: ShaderMaterial in [_mob, _touch]:
		m.set_shader_parameter("gone", _walked)
		m.set_shader_parameter("you", feet if feet.z > 109.0 else Vector3(0, -99, 0))
	_pick_in -= dt
	if _pick_in <= 0.0:
		_pick_in = 0.25
		_pick(feet)
	_wet_in -= dt
	if _wet_in <= 0.0:
		_wet_in = randf_range(0.25, 0.8)
		var p := Vector3(34 + randf_range(-5.0, 5.0), 0.5, 130.0)
		stage.debris.bleed(p, 1.4)
		stage.acoustics.play(["crack", "squelch", "crack"][randi() % 3], p, -9.0, randf_range(0.55, 0.85))
	if not on:
		if feet.z > IN and not stage.hollow.moving:
			on = true
			t = 0.0
			stage.rite.climb()
		return
	t += dt
	var rite := stage.rite
	rite.at = feet + Vector3(0, 1.4, -1.5)
	rite.along = clampf(t / Litany.END, 0.05, 1.0)
	# It is not fast. It takes exactly as long as the singing does.
	var due := lerpf(IN, EDGE, clampf(t / Litany.END, 0.0, 1.0))
	_pace = (EDGE - IN) / Litany.END
	var by := Vector3(clampf(34.0 - feet.x, -1.0, 1.0) * 0.25 * float(absf(feet.x - 34.0) > 1.5) + sin(t * 1.3) * 0.10, 0, 0)
	by.z = clampf(_pace + (due - feet.z) * 1.2, 0.0, 2.2)
	o.led = by
	o.fear = clampf(t / 14.0, 0.2, 1.0)
	if t > Litany.END - 2.6 and not _done:
		_done = true
		stage.finish("mill", Color(0.05, 0.0, 0.0), 2.4)


## Whichever of the doors is nearest to where they are going.
static func _door(lane: float) -> float:
	var k := absf(lane) * 3.999
	return signf(lane) * (4.2 + 2.1 * floorf(k) + (fposmod(k, 1.0) - 0.5) * 1.1)


## Which of them those are. The same sum as in mob.gdshader, near enough.
func _pick(feet: Vector3) -> void:
	var n := 0
	for c in _data:
		var s := fposmod(c.r * REACH + _walked, REACH)
		var z := START + s - feet.z
		if absf(z) > NEAR + 0.6:
			continue
		var x := lerpf(_door(c.g), c.g * lerpf(10.0, 5.2, smoothstep(0.0, 17.5, s)), smoothstep(1.2, 4.5, s)) + 34.0 - feet.x
		if x * x + z * z < (NEAR + 0.6) * (NEAR + 0.6) and n < CLOSE_BY:
			_by_you.set_instance_custom_data(n, c)
			n += 1
	_by_you.visible_instance_count = n


func forget() -> void:
	on = false
	t = 0.0
	_done = false
	_pace = 0.35
