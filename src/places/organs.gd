class_name Organs
extends Node3D
## The parts of the building that breathe, and what goes through its walls. Where
## there would be a chimney there is this. Where there would be a pipe there is a
## pipe, and in some places somebody has let in a window so that it can be checked.

const SLOW := 13.0            ## seconds, the great one, there and back
const QUICK := 5.4            ## and the bellows
const OPEN := -2.16           ## which way the chest is open, from north

var stage: Descent
var _great: ShaderMaterial
var _bellows: ShaderMaterial
var _t := 0.0
var _up_there: Array[Node3D] = []
var _was := [0.0, 0.0]


func setup(p_stage: Descent) -> void:
	stage = p_stage
	_great = Tissue.material("lung")
	_great.set_shader_parameter("swell", 0.13)
	_bellows = Tissue.material("lung")
	_bellows.set_shader_parameter("soot", 0.55)
	_bellows.set_shader_parameter("swell", 0.15)
	_chest()
	_chimney()
	_windows()


## One side of a pair, about a metre each way from the middle, flat where the
## other one would be. side: which.
static func lung() -> ArrayMesh:
	return Forms.mesh("lung", func() -> ArrayMesh:
		var ball := SphereMesh.new()
		ball.radius = 1.0
		ball.height = 2.0
		ball.radial_segments = 30
		ball.rings = 26
		var a := ball.get_mesh_arrays()
		var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
		for i in v.size():
			var p := v[i]
			var thin := lerpf(1.0, 0.42, smoothstep(-0.2, 1.0, p.y))
			p.x *= thin * (0.74 if p.x > 0.0 else 0.46)
			p.z *= thin * 0.95
			# Hollow underneath, where it sits on something.
			p.y += 0.35 * smoothstep(-0.45, -1.0, p.y) * (1.0 - 0.5 * p.x)
			v[i] = p
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		for i in v.size():
			st.set_smooth_group(0)
			st.add_vertex(v[i])
		for i: int in a[Mesh.ARRAY_INDEX]:
			st.add_index(i)
		st.generate_normals()
		return st.commit())


func _lobe(at: Vector3, size: Vector3, side: float, tilt: float, m: Material, to: Node3D) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = lung()
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	# Turned about, not mirrored, so that the light still falls the right way.
	mi.transform = Transform3D(Basis(Vector3.UP, 0.0 if side > 0.0 else PI) * Basis(Vector3.BACK, tilt) * Basis.from_scale(size), at)
	mi.extra_cull_margin = 2.0
	to.add_child(mi)
	return mi


## The boiler. It was somebody very large, or it was a great many people, and it
## has been open at the front ever since.
func _chest() -> void:
	var at := stage.hollow.pyre.at
	var w := Works.open(stage, stage.hollow.pyre)
	# Open to where they come in.
	var faces := Basis(Vector3.UP, OPEN)
	var burnt := w.paint(Color(0.21, 0.165, 0.125), 0.0, 0.35)
	var bits := BodyForge._Bits.new()
	var plain := func(_t: float) -> Vector2: return Vector2.ZERO
	const RIBS := 8
	for k in RIBS:
		var y := 0.75 + k * 0.48
		var wide := 2.15 + 0.55 * sin(PI * (k + 1.0) / (RIBS + 1.5))
		for side: float in [-1.0, 1.0]:
			var way := PackedVector3Array()
			var thick := []
			var end := lerpf(2.10, 2.40, sin(PI * k / (RIBS - 1.0)))
			for i in 15:
				var t := i / 14.0
				var a := end * t
				way.append(Vector3(side * sin(a) * wide, y + 0.30 * sin(PI * t) - 0.55 * t * t + (0.30 * t if k > 5 else 0.0), cos(a) * wide * 0.98 + 0.12))
				thick.append(lerpf(0.115, 0.062, t) * (1.0 + 0.25 * exp(-t * 12.0)) * (0.35 if i == 14 else 1.0))
			bits.tube(way, thick, plain)
	var ribs := MeshInstance3D.new()
	ribs.mesh = bits.commit()
	ribs.material_override = burnt
	ribs.transform = Transform3D(faces, at)
	stage.hollow.pyre.add_child(ribs)
	var column: Array[Transform3D] = []
	var y := 0.0
	while y < 5.2:
		column.append(Transform3D(faces * Basis(Vector3(-1, 0, 0), Vector3(0, 0, 1), Vector3(0, 1, 0)).scaled(Vector3.ONE * 3.1), at + faces * Vector3(0, y, 2.42 + 0.10 * sin(y * 0.9))))
		y += 0.40
	Flock.of(stage, stage.hollow.pyre, Works.spine(), burnt, column, 99.0, 40.0, 0.0)
	for side: float in [-1.0, 1.0]:
		_lobe(at + faces * Vector3(side * 2.75, 4.35, 0.75), Vector3(1.35, 1.55, 1.35), side, -0.22, _bellows, stage.hollow.pyre).basis = faces * Basis(Vector3.UP, 0.0 if side > 0.0 else PI) * Basis(Vector3.BACK, -0.22) * Basis.from_scale(Vector3(1.35, 1.55, 1.35))
		w.pipe([at + faces * Vector3(side * 2.4, 5.6, 0.8), at + faces * Vector3(side * 1.6, 6.2, 0.6), at + faces * Vector3(side * 0.7, 6.5, 0.2)], 0.17, w.wet)
	Staff.note(w, "Whoever is on nights:\nit likes the small ones first.", at + Vector3(-3.0, 1.55, -3.72), PI / 4)
	w.close(AABB(at - Vector3(8, 1, 8), Vector3(16, 14, 16)))


## The hoist goes up through the middle of it. There is a draught, and then there
## is a draught the other way.
func _chimney() -> void:
	var at := Well.AT
	for q: Array in [[23.0, 9.0, 6.2, 0.0], [47.0, 11.5, 5.9, 0.9], [76.0, 14.0, 5.8, 2.1]]:
		var n := Node3D.new()
		n.position = Vector3(at.x, q[0], at.z)
		n.rotation.y = q[3]
		add_child(n)
		_up_there.append(n)
		for side: float in [-1.0, 1.0]:
			var mi := _lobe(Vector3(side * float(q[2]), 0, 0), Vector3(4.4, q[1], 5.6), side, 0.0, _great, n)
			mi.visibility_range_end = 0.0


func _windows() -> void:
	var w := Works.open(stage, self)
	var glass := Tissue.material("vessel")
	# By the red door, and all along the way out of inspection, which is spotless.
	for q: Array in [[Vector3(-53.6, 2.45, 32.9), Vector3(-53.6, 2.45, 28.6), 0.30], [Vector3(-10.8, 2.35, 122.0), Vector3(-21.0, 2.35, 122.0), 0.24]]:
		var a: Vector3 = q[0]
		var b: Vector3 = q[1]
		var tall: float = q[2]
		var on := (b - a).normalized()
		var out := on.cross(Vector3.UP) * (1.0 if a.x < -40.0 else -1.0)      # towards the wall it is in
		var far := minf(stage.cave.trace(a.lerp(b, 0.15), out, 4.0), minf(stage.cave.trace(a.lerp(b, 0.5), out, 4.0), stage.cave.trace(a.lerp(b, 0.85), out, 4.0)))
		a += out * (far - 0.06)
		b += out * (far - 0.06)
		var long := a.distance_to(b)
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		var bays := ceili(long / 2.0)
		for k in bays:
			var from := a.lerp(b, float(k) / bays) + on * 0.07
			var to := a.lerp(b, float(k + 1) / bays) - on * 0.07
			for c: Vector2 in ([Vector2(0, 0), Vector2(0, 1), Vector2(1, 1), Vector2(0, 0), Vector2(1, 1), Vector2(1, 0)] if a.x > -40.0 else [Vector2(0, 0), Vector2(1, 1), Vector2(0, 1), Vector2(0, 0), Vector2(1, 0), Vector2(1, 1)]):
				var p := from.lerp(to, c.x) + Vector3.UP * tall * (c.y - 0.5)
				st.set_normal(-out)
				st.set_uv(Vector2((p - a).dot(on), c.y))
				st.add_vertex(p)
			w.next()
			var m := a.lerp(b, (k + 0.5) / bays)
			var turn := atan2(-out.x, -out.z)
			for side: float in [-1.0, 1.0]:
				w.box(w.bench, Vector3(long / bays, 0.05, 0.09), w.steel, m + Vector3.UP * side * (tall * 0.5 + 0.02), Vector3(0, turn, 0))
			w.box(w.bench, Vector3(0.14, tall + 0.08, 0.09), w.steel, a.lerp(b, float(k) / bays), Vector3(0, turn, 0))
			if k == bays - 1:
				w.box(w.bench, Vector3(0.14, tall + 0.08, 0.09), w.steel, b, Vector3(0, turn, 0))
				w.plate("CHECK COLOUR DAILY", m + Vector3.UP * (tall * 0.5 + 0.17) - out * 0.02, turn, 0.055, Works.PLATE, Works.INK)
		var pane := MeshInstance3D.new()
		pane.mesh = st.commit()
		pane.material_override = glass
		pane.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		pane.visibility_range_end = 40.0
		add_child(pane)
	w.close(AABB(Vector3(-60, 0, 25), Vector3(60, 6, 105)))


## How full, this far into a breath of that length. It is held for a moment.
static func breath(t: float, long: float) -> float:
	return smoothstep(0.06, 0.94, 0.5 - 0.5 * cos(TAU * t / long))


func tick(dt: float) -> void:
	_t += dt
	var eye := stage.observer.camera.global_position
	var by_well := Vector2(eye.x - Well.AT.x, eye.z - Well.AT.z).length()
	for n in _up_there:
		n.visible = by_well < 27.0
	if by_well < 40.0:
		var full := breath(_t, SLOW)
		_great.set_shader_parameter("full", full)
		stage.hollow.further.well.draught = absf(full - _was[0]) / maxf(dt, 0.001) * SLOW * 0.3
		_sigh(0, full, SLOW, Vector3(Well.AT.x, 12.0, Well.AT.z), -9.0, 0.30)
	if stage.hollow.pyre.awake:
		var full := breath(_t, QUICK)
		_bellows.set_shader_parameter("full", full)
		# It is let go on to the coals.
		stage.hollow.pyre.blown = clampf((_was[1] - full) / maxf(dt, 0.001) * QUICK * 0.33, 0.0, 1.0)
		_sigh(1, full, QUICK, stage.hollow.pyre.at + Vector3(0, 4.5, 0), -17.0, 0.55)


func _sigh(k: int, full: float, long: float, from: Vector3, db: float, pitch: float) -> void:
	var was: float = _was[k]
	_was[k] = full
	if was < 0.03 and full >= 0.03:
		stage.acoustics.play("inhale", from, db, pitch)
	elif was > 0.97 and full <= 0.97:
		stage.acoustics.play("exhale", from, db, pitch)
	if absf(full - was) > 1.0 / long:
		_was[k] = full
