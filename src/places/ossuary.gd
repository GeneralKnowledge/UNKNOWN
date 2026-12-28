class_name Ossuary
extends Node3D
## The store. Fifty metres of it, stacked like timber, and dry, and nothing out of
## its place. It goes on for longer than it is, unless you turn round.
##
## Every so often there is a shelf with nobody on it. It has been measured.

const AT := 98.0              ## z of the middle of it
const FLOOR := 1.0
const EAST := 27.0
const WEST := -25.6
const HALF := 1.62
const ROUND := 8.0
const BACK := -7.0            ## x that is the same place as the one eight metres before
const NICHE := -1.3           ## and this far along each time, somebody is missing
const ENOUGH := 6             ## times past, and then it has made its point

var stage: Descent
var times := 0                ## how often you have come by
var free := false
var _heed: ShaderMaterial
var _turned := 0.0
var _high := INF
var _stood := 0.0
var _done := false
var _writing: Array[Label3D] = []
var _filled: Node3D            ## a place that was empty the time before


func setup(p_stage: Descent) -> void:
	stage = p_stage
	_wall()
	var skulls: Array[Transform3D] = []
	var flames: Array[Transform3D] = []
	var many := int((EAST - WEST) / ROUND) + 1
	for lap in many:
		var x0 := WEST - fposmod(WEST, ROUND) + lap * ROUND
		for side: float in [-1.0, 1.0]:
			for row in 3:
				for k in 32:
					var x := x0 + k * 0.25 + 0.125 * (row % 2)
					if x < WEST + 0.2 or x > EAST - 0.2 or side < 0.0 and _in_niche(x, 0.12):
						continue
					var jog := sin(k * 5.3 + row * 2.0 + side)
					skulls.append(Transform3D(Basis(Vector3.UP, (0.0 if side < 0.0 else PI) + jog * 0.13) * Basis(Vector3.BACK, sin(k * 3.7) * 0.12) * Basis.from_scale(Vector3.ONE * (1.0 + 0.07 * sin(k * 9.1))),
							Vector3(x, FLOOR + 0.62 + row * 0.72 + 0.012 * jog, AT + side * (HALF - 0.05))))
		for k in 2:
			for i in 3:
				var x := x0 + k * 4.0 + 1.2 + i * 0.13
				if x > WEST + 0.5 and x < EAST - 0.5:
					flames.append(Transform3D(Basis.IDENTITY, Vector3(x, FLOOR + 0.02 + 0.05 * i, AT + (HALF - 0.16) * (1.0 if k else -1.0))))
		var lamp := Lamp.make(Lamp.Kind.LIVING, Color(1.0, 0.66, 0.32), 2.2, 7.5)
		lamp.position = Vector3(x0 + 3.0, FLOOR + 1.1, AT)
		if lamp.position.x < EAST and lamp.position.x > WEST:
			add_child(lamp)
			lamp._t = 0.0
		# It has been written there for whoever needs it. Not everybody sees it.
		var l := Flock.label("TURN ROUND", 0.17, Transform3D(Basis(Vector3.UP, -PI / 2), Vector3(x0 + 6.4, FLOOR + 3.0, AT)))
		l.visible = false
		add_child(l)
		_writing.append(l)
	_heed = Tissue.material("skull")
	Flock.of(stage, self, BodyForge.skull(), _heed, skulls, 0.0, 20.0, 0.030, 4.0)
	_label()
	_fill()
	Flock.of(stage, self, Flock.card(0.20), Flock.fire(0.0), flames, 99.0, 26.0, 0.0)


## Somebody of the right size, left-handed. It is further on each time you pass
## the same place, or nearer, until it is beside you.
func _fill() -> void:
	_filled = Node3D.new()
	add_child(_filled)
	var skin := Flock.body("alike")
	skin.set_shader_parameter("clothed", 1.0)
	skin.set_shader_parameter("cloth", Expected.CLOTH)
	skin.set_shader_parameter("gore", 0.0)
	var mi := MeshInstance3D.new()
	mi.mesh = BodyForge.who("standing")
	mi.material_override = skin
	mi.position = Vector3(0, FLOOR, AT - HALF - 0.24)
	_filled.add_child(mi)
	var w := Works.open(stage, _filled)
	w.plate("178 CM   71 KG   LEFT-HANDED\n%d   RECEIVED" % Expected.NUMBER, Vector3(0, FLOOR + 2.12, AT - HALF + 0.075), 0.0, 0.06, Works.PLATE, Works.INK)
	w.close(AABB(Vector3(WEST, 1, AT - 2), Vector3(EAST - WEST, 4, 4)))
	_filled.visible = false


func kept(on: bool) -> void:
	_filled.visible = on
	_filled.position.x = _taken()


func _taken() -> float:
	return NICHE - ROUND * (2 - times)


## By what it is, which side, and how long, on every shelf.
func _label() -> void:
	const WHAT := ["FEMUR  L", "FEMUR  R", "TIBIA  L", "TIBIA  R", "HUMERUS  L", "HUMERUS  R", "SKULL"]
	var w := Works.open(stage, self)
	var x := WEST - fposmod(WEST, 2.0) + 2.0
	while x < EAST - 0.5:
		var lap := int(fposmod(x, ROUND) / 2.0)      # the same every time round, or it would show
		w.next()
		for side: float in [-1.0, 1.0]:
			var turn := 0.0 if side < 0.0 else PI
			var z := AT + side * (HALF - 0.055)
			if side < 0.0 and _in_niche(x, 0.35):
				continue
			w.box(w.bench, Vector3(0.055, 2.75, 0.07), w.steel, Vector3(x + 0.98, FLOOR + 1.375, z))
			for row in 2:
				w.box(w.bench, Vector3(1.95, 0.075, 0.035), w.steel, Vector3(x, FLOOR + 0.50 + row * 1.44, z))
				w.plate("%s   %d-%d" % [WHAT[(lap * 2 + row + int(side > 0.0) * 3) % 7], 38 + lap * 2, 39 + lap * 2], Vector3(x, FLOOR + 0.50 + row * 1.44, z - side * 0.03), turn, 0.045, Works.PLATE, Works.INK)
		x += 2.0
	# And yours.
	x = NICHE - ROUND * 4.0
	while x < EAST:
		if x > WEST + 1.0:
			w.next()
			w.plate("178 CM   71 KG   LEFT-HANDED\nDUE TODAY", Vector3(x, FLOOR + 2.12, AT - HALF + 0.05), 0.0, 0.06, Works.PLATE, Works.INK)
		x += ROUND
	w.close(AABB(Vector3(WEST, 1, AT - 2), Vector3(EAST - WEST, 4, 4)))


func _in_niche(x: float, more := 0.0) -> bool:
	return absf(fposmod(x - NICHE + ROUND * 0.5, ROUND) - ROUND * 0.5) < 0.42 + more


## Panels, with a place left out in each round.
func _wall() -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var quad := func(a: Vector3, along: Vector3, up: Vector3, uv: Vector2) -> void:
		var n := along.cross(up).normalized()
		st.set_normal(n)
		st.set_tangent(Plane(along.normalized(), 1.0))
		for q: Vector2 in [Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 0), Vector2(1, 1), Vector2(0, 1)]:
			st.set_uv(uv + Vector2(q.x * along.length(), q.y * up.length()))
			st.set_normal(n)
			st.set_tangent(Plane(along.normalized(), 1.0))
			st.add_vertex(a + along * q.x + up * q.y)
	const TOP := 2.75
	# North wall, seen from the south, and the other.
	quad.call(Vector3(WEST, FLOOR, AT + HALF), Vector3(EAST - WEST, 0, 0), Vector3(0, TOP, 0), Vector2(WEST, 0))
	var x := WEST
	while x < EAST:
		var to := NICHE + ROUND * ceilf((x - NICHE + 0.43) / ROUND)
		var end := minf(to - 0.42, EAST)
		quad.call(Vector3(x, FLOOR, AT - HALF), Vector3(end - x, 0, 0), Vector3(0, TOP, 0), Vector2(x, 0))
		x = to + 0.42
		if x < EAST:
			quad.call(Vector3(to - 0.42, FLOOR, AT - HALF - 0.56), Vector3(0.84, 0, 0), Vector3(0, 2.0, 0), Vector2(to + 3.0, 0))
			quad.call(Vector3(to - 0.42, FLOOR + 1.95, AT - HALF), Vector3(0.84, 0, 0), Vector3(0, TOP - 1.95, 0), Vector2(to - 0.42, 1.95))
			for s: float in [-0.42, 0.42]:
				quad.call(Vector3(to + s, FLOOR, AT - HALF - 0.56), Vector3(0, 0, 0.56), Vector3(0, 2.0, 0), Vector2(s, 0))
			quad.call(Vector3(to - 0.42, FLOOR + 1.95, AT - HALF - 0.56), Vector3(0.84, 0, 0), Vector3(0, 0, 0.56), Vector2(to, 0))
	# The roof goes over in a few flat pieces.
	var arc := []
	for k in 7:
		var a := PI * k / 6.0
		arc.append(Vector2(cos(a) * HALF, TOP + sin(a) * 0.95))
	for k in 6:
		var p: Vector2 = arc[k]
		var q: Vector2 = arc[k + 1]
		quad.call(Vector3(WEST, FLOOR + p.y, AT + p.x), Vector3(EAST - WEST, 0, 0), Vector3(0, q.y - p.y, q.x - p.x), Vector2(WEST, 3.0 + k * 0.85))
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	mi.material_override = Tissue.material("ossuary")
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	stage.sight.watch(mi, AABB(Vector3(WEST, 1.5, AT - 1), Vector3(EAST - WEST, 2, 2)))


func here(p: Vector3) -> bool:
	return p.x > WEST and p.x < EAST and absf(p.z - AT) < 2.6 and p.y > 0.0 and p.y < 6.0


func tick(dt: float) -> void:
	var o := stage.observer
	var feet := o.feet()
	if not here(feet):
		_high = INF
		return
	var off := feet.z - AT
	_filled.position.x = _taken()
	var niche := off < 0.0 and _in_niche(feet.x, -0.05) and not (_filled.visible and absf(feet.x - _filled.position.x) < 1.0)
	if absf(off) > HALF - 0.36 and not niche:
		o.carry(Vector3(0, 0, signf(off) * (HALF - 0.36) - off))
	# Going west it goes on. Anybody who comes back five steps has understood.
	_high = minf(_high, feet.x)
	if times > 0 and feet.x > _high + 3.6:
		free = true
	if not free and feet.x < BACK:
		times += 1
		_high += ROUND
		o.carry(Vector3(ROUND, 0, 0))
		o.camera.position.x += ROUND
		if times >= ENOUGH:
			free = true
		if times == 3:
			for l in _writing:
				l.visible = true
	_turned = lerpf(_turned, clampf((times - 1) / 4.0, 0.0, 1.0), minf(dt * 0.4, 1.0))
	_heed.set_shader_parameter("heed", _turned)
	o.fear = clampf(times * 0.11, 0.0, 0.9)
	if off < -1.3 and niche:
		var before := _stood
		_stood += dt
		if before < 1.5 and _stood >= 1.5:
			stage.acoustics.play("scrape", feet + Vector3.UP, -14.0, 0.5)
		if _stood > 5.0 and not _done:
			_done = true
			o.held = true
			stage.finish("niche", Color.BLACK, 4.0)
	else:
		_stood = 0.0


func forget() -> void:
	times = 0
	free = false
	_high = INF
	_stood = 0.0
	_done = false
	for l in _writing:
		l.visible = false
