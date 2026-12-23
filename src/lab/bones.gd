class_name Bones
extends Node3D
## What a body is hung on, and what it is standing on. Drawn from the same
## joints the limbs are solved with, so what is seen here is what is happening.

const REST := Color(0.86, 0.80, 0.68)
const HOLDING := Color(0.38, 0.78, 0.52)
const MOVING := Color(0.95, 0.62, 0.25)
const IDLE := Color(0.62, 0.60, 0.66)
const PICKED := Color(1.0, 0.95, 0.35)
const SPINE := Color(0.80, 0.52, 0.44)

var show_bones := false
var show_contacts := false
var picked := -1

var _bone := MultiMeshInstance3D.new()
var _joint := MultiMeshInstance3D.new()
var _lines := MeshInstance3D.new()
var _mesh := ImmediateMesh.new()


func _ready() -> void:
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.albedo_color = Color(0.32, 0.32, 0.32)
	m.roughness = 0.9
	m.emission_enabled = true
	m.emission = Color(0.03, 0.03, 0.03)
	for v: Array in [[_bone, _shaft()], [_joint, _ball()]]:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = true
		mm.mesh = v[1]
		v[0].multimesh = mm
		v[0].material_override = m
		add_child(v[0])
	var flat := StandardMaterial3D.new()
	flat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	flat.vertex_color_use_as_albedo = true
	flat.no_depth_test = true
	flat.cull_mode = BaseMaterial3D.CULL_DISABLED
	flat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	flat.render_priority = 50
	_lines.mesh = _mesh
	_lines.material_override = flat
	add_child(_lines)


## A bone: thick near one end, tapering to the other, from y = 0 to 1.
static func _shaft() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(-1)
	for k in 4:
		var a := Vector3(cos(k * TAU / 4), 0.14, sin(k * TAU / 4))
		var b := Vector3(cos((k + 1) * TAU / 4), 0.14, sin((k + 1) * TAU / 4))
		for v: Vector3 in [Vector3.ZERO, a, b, Vector3.UP, b, a]:
			st.add_vertex(v)
	st.generate_normals()
	return st.commit()


static func _ball() -> SphereMesh:
	var s := SphereMesh.new()
	s.radius = 1.0
	s.height = 2.0
	s.radial_segments = 10
	s.rings = 5
	return s


# --- Reading a body --------------------------------------------------------------------------------

## Every joint of a limb, also of the ones whose knee is only worked out while
## drawing.
static func joints_of(l: Limb) -> PackedVector3Array:
	if l.primary:
		return l.joints
	var end := l.tip + l.normal * l.heel() * l.sole
	var d := end - l.root
	var len := maxf(d.length(), 0.001)
	d /= len
	var along := clampf((l.bones[0] * l.bones[0] - l.bones[1] * l.bones[1] + len * len) / (2.0 * len), -l.bones[0], l.bones[0])
	var side := (l.pole * l.bend - d * l.pole.dot(d) * l.bend).normalized()
	return PackedVector3Array([l.root, l.root + d * along + side * sqrt(maxf(l.bones[0] * l.bones[0] - along * along, 0.0)), end])


## The backbones: lists of points.
static func trunks_of(c: Creature) -> Array:
	var out := []
	if c is SpinePlan:
		out.append((c as SpinePlan).p.duplicate())
	elif c is HubPlan:
		var h := c as HubPlan
		for t in h.torsos:
			out.append(_back(Transform3D(h.frame * t.at.basis, h.pos + h.frame * t.at.origin), t.size))
	elif c is UprightPlan:
		out.append(_back((c as UprightPlan)._trunk, (c as UprightPlan)._size))
	elif c is BurrowPlan:
		out.append((c as BurrowPlan)._node.duplicate())
	elif c is MassPlan:
		for k in c.torsos.size():
			var host := c.torsos[k].host
			out.append(PackedVector3Array([c.com, c.p[host]]))
	elif c is GraftPlan:
		for t in c.torsos:
			out.append(_back(c._torso_at(t), t.size))
	for t in c.tails:
		out.append(t.p.duplicate())
	return out


static func _back(at: Transform3D, size: float) -> PackedVector3Array:
	return PackedVector3Array([at * (Vector3(0, Torso.HIP.y, -0.04) * size), at * (Vector3(0, -0.02, -0.06) * size),
			at * (Vector3(0, Torso.SHOULDER.y, -0.04) * size), at * (Torso.NECK * size), at * ((Torso.NECK + Vector3(0, 0.16, 0.02)) * size)])


static func read(c: Creature) -> Dictionary:
	var out := {"limbs": [], "trunks": trunks_of(c), "states": PackedInt32Array(), "targets": PackedVector3Array(), "normals": PackedVector3Array(), "loads": PackedFloat32Array(), "heads": PackedVector3Array()}
	for set: Array in [c.limbs, c.feelers]:
		for l: Limb in set:
			out.limbs.append(joints_of(l).duplicate())
			out.states.append(l.state)
			out.targets.append(l.swing_to if l.state == Limb.SWING else l.target)
			out.normals.append(l.normal)
			out.loads.append(l.root.distance_to(l.tip) / maxf(l.length, 0.01))
	if c is HubPlan:
		var h := c as HubPlan
		out.com = h.com
		out.up = h.frame.y
		out.balance = h.balance
	return out


# --- Drawing ---------------------------------------------------------------------------------------

func draw(poses: Array) -> void:
	_mesh.clear_surfaces()
	_bone.visible = show_bones
	_joint.visible = show_bones
	if show_bones:
		_draw_bones(poses)
	if show_contacts or picked >= 0:
		_draw_contacts(poses)


func _draw_bones(poses: Array) -> void:
	var bones := []
	var balls := []
	for p: Dictionary in poses:
		for i: int in p.limbs.size():
			var j: PackedVector3Array = p.limbs[i]
			var tint: Color = PICKED if i == picked and p == poses[0] else [HOLDING, MOVING, IDLE, IDLE, IDLE][p.states[i]]
			for k in j.size() - 1:
				bones.append([j[k], j[k + 1], 0.32, tint])
				balls.append([j[k], 0.026, REST])
			balls.append([j[j.size() - 1], 0.034, tint])
		for t: PackedVector3Array in p.trunks:
			for k in t.size() - 1:
				bones.append([t[k + 1], t[k], 0.42, SPINE])
				balls.append([t[k], 0.036, REST])
			if not t.is_empty():
				balls.append([t[t.size() - 1], 0.036, REST])
	_fill(_bone, bones.size(), func(i: int) -> Transform3D:
		var a: Vector3 = bones[i][0]
		var d: Vector3 = bones[i][1] - a
		var len := maxf(d.length(), 0.001)
		var y := d / len
		var x := y.cross(Vector3(0.31, 0.2, 0.93)).normalized()
		var wide := clampf(len * bones[i][2], 0.02, 0.09)
		return Transform3D(Basis(x * wide, y * len, x.cross(y) * wide), a), func(i: int) -> Color: return bones[i][3])
	_fill(_joint, balls.size(), func(i: int) -> Transform3D: return Transform3D(Basis.from_scale(Vector3.ONE * balls[i][1]), balls[i][0]),
			func(i: int) -> Color: return balls[i][2])


func _fill(to: MultiMeshInstance3D, n: int, place: Callable, tint: Callable) -> void:
	var mm := to.multimesh
	if mm.instance_count < n:
		mm.instance_count = n + 32
	mm.visible_instance_count = n
	for i in n:
		mm.set_instance_transform(i, place.call(i))
		mm.set_instance_color(i, tint.call(i))


func _draw_contacts(poses: Array) -> void:
	var tris := []
	var lines := []
	for p: Dictionary in poses:
		var feet := PackedVector3Array()
		for i: int in p.limbs.size():
			var at: Vector3 = p.targets[i]
			var n: Vector3 = p.normals[i]
			var x := n.cross(Vector3(0.31, 0.2, 0.93)).normalized() if n.length() > 0.5 else Vector3.RIGHT
			var y := n.cross(x)
			if i == picked and p == poses[0]:
				var j: PackedVector3Array = p.limbs[i]
				for k in j.size() - 1:
					lines.append([j[k], j[k + 1], PICKED])
			if not show_contacts:
				continue
			if p.states[i] == Limb.PLANTED:
				feet.append(at)
				# Fuller the closer the limb is to the end of its reach.
				var tint := HOLDING.lerp(Color(0.95, 0.25, 0.2), clampf((p.loads[i] - 0.75) * 4.0, 0.0, 1.0))
				tint.a = 0.55
				for k in 12:
					var a := TAU * k / 12.0
					var b := TAU * (k + 1) / 12.0
					tris.append([at + n * 0.012, at + n * 0.012 + (x * cos(a) + y * sin(a)) * 0.085, at + n * 0.012 + (x * cos(b) + y * sin(b)) * 0.085, tint])
				lines.append([at, at + n * 0.22, tint])
			elif p.states[i] == Limb.SWING:
				for k in 12:
					var a := TAU * k / 12.0
					var b := TAU * (k + 1) / 12.0
					lines.append([at + (x * cos(a) + y * sin(a)) * 0.085, at + (x * cos(b) + y * sin(b)) * 0.085, MOVING])
				lines.append([p.limbs[i][p.limbs[i].size() - 1], at, Color(MOVING, 0.5)])
		if show_contacts and p.has("com") and feet.size() > 2:
			_draw_balance(p, feet, lines)
	if not tris.is_empty():
		_mesh.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
		for t: Array in tris:
			for k in 3:
				_mesh.surface_set_color(t[3])
				_mesh.surface_add_vertex(t[k])
		_mesh.surface_end()
	if not lines.is_empty():
		_mesh.surface_begin(Mesh.PRIMITIVE_LINES)
		for l: Array in lines:
			for k in 2:
				_mesh.surface_set_color(l[2])
				_mesh.surface_add_vertex(l[k])
		_mesh.surface_end()


## The edge of what it stands on, and where its weight comes down in it.
func _draw_balance(p: Dictionary, feet: PackedVector3Array, lines: Array) -> void:
	var up: Vector3 = p.up
	var x := up.cross(Vector3(0.31, 0.2, 0.93)).normalized()
	var y := up.cross(x)
	var middle := Vector3.ZERO
	var flat := PackedVector2Array()
	for f in feet:
		middle += f / feet.size()
	for f in feet:
		flat.append(Vector2((f - middle).dot(x), (f - middle).dot(y)))
	var hull := Geometry2D.convex_hull(flat)
	for k in hull.size() - 1:
		lines.append([middle + x * hull[k].x + y * hull[k].y, middle + x * hull[k + 1].x + y * hull[k + 1].y, Color(0.5, 0.75, 1.0, 0.8)])
	var com: Vector3 = p.com
	var down := com - up * (com - middle).dot(up)
	var tint := Color(0.95, 0.3, 0.2).lerp(Color(0.5, 0.75, 1.0), clampf(p.balance * 2.0, 0.0, 1.0))
	lines.append([com, down, tint])
	for d: Vector3 in [x, y]:
		lines.append([down - d * 0.09, down + d * 0.09, tint])


## The limb under a point on the screen, or -1.
static func pick(c: Creature, camera: Camera3D, at: Vector2) -> int:
	var best := 26.0 * maxf(1.0, camera.get_viewport().get_visible_rect().size.y / 900.0)
	var found := -1
	for i in c.limbs.size():
		var j := joints_of(c.limbs[i])
		for k in j.size() - 1:
			if camera.is_position_behind(j[k]) or camera.is_position_behind(j[k + 1]):
				continue
			var q := Geometry2D.get_closest_point_to_segment(at, camera.unproject_position(j[k]), camera.unproject_position(j[k + 1]))
			# Nearer ones win when several are under the finger.
			var d := q.distance_to(at) + camera.global_position.distance_to(j[k]) * 1.5
			if d < best:
				best = d
				found = i
	return found
