class_name Womb
extends Node3D
## Where they come from. It is in the wall, it opens, and somebody crawls out of
## it with their light already in their hand.
##
## The same thing, smaller and rounder and higher up, is what the river runs out of.

var stage: Stage
var open := 0.0               ## 0..1
var _flesh := MeshInstance3D.new()
var _held: Array = []         ## [node, where it is when it is shut, how it stands]
var _said := false
var _t := 0.0


## at: the middle of it on the wall. out: away from the wall.
static func make(p_stage: Stage, to: Node3D, at: Vector3, out: Vector3, size := Vector2(0.50, 0.80), people := true) -> Womb:
	var w := Womb.new()
	w.stage = p_stage
	to.add_child(w)
	out.y = 0.0
	w.transform = Transform3D(Basis(Vector3.UP, atan2(out.x, out.z)), at)
	w._grow(size, people)

	p_stage.sight.watch(w, AABB(at - Vector3.ONE * 3.0, Vector3.ONE * 6.0))
	return w


func _grow(size: Vector2, people: bool) -> void:
	var r := RandomNumberGenerator.new()
	r.seed = int(position.x * 7.0) & 0xff
	var wet := Tissue.material("viscera")
	wet.set_shader_parameter("told", Color(0.42, 0.24, 0.24))
	_flesh.mesh = _lips(size)
	_flesh.material_override = wet
	add_child(_flesh)
	# The end of it.
	var black := StandardMaterial3D.new()
	black.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	black.albedo_color = Color(0.004, 0.0, 0.0)
	var end := MeshInstance3D.new()
	var disc := SphereMesh.new()
	disc.radius = 1.0
	disc.height = 2.0
	disc.radial_segments = 24
	disc.rings = 8
	end.mesh = disc
	end.material_override = black
	end.transform = Transform3D(Basis.from_scale(Vector3(size.x - 0.05, size.y - 0.05, 0.30)), Vector3(0, 0, 0.0))
	add_child(end)
	# What else is in there.
	for k in 5:
		var mi := MeshInstance3D.new()
		mi.mesh = stage.gore._loop(k % 2)
		mi.material_override = wet
		var a := r.randf_range(-1.0, 1.0)
		var wide := r.randf_range(0.7, 1.5)
		mi.transform = Transform3D(Basis.from_scale(Vector3(wide, r.randf_range(0.25, 0.7), 1.2)), Vector3(a * size.x - wide * 0.5, -size.y * r.randf_range(0.7, 1.0), 0.72 + 0.06 * k))
		add_child(mi)
	if not people:
		return
	var skin := Flock.body("alike")
	skin.set_shader_parameter("gore", 0.8)
	# They have hold of the edges of it, from inside.
	var arms := 11 if Quality.lite() else 17
	for k in arms:
		var a := TAU * (k + r.randf_range(-0.6, 0.6)) / arms + 0.2
		if sin(a) < -0.7:
			continue
		var from := Vector3(cos(a) * size.x, sin(a) * size.y, 0.0) * r.randf_range(0.85, 1.30)
		var y := (Vector3(cos(a) + r.randfn() * 0.55, sin(a) * 0.8 + r.randfn() * 0.55 - 0.25, r.randf_range(0.35, 1.2))).normalized()
		var x := y.cross(Vector3.BACK).normalized()
		_hold(BodyForge.limb(true), skin, Transform3D(Basis(x, y, x.cross(y)).rotated(y, r.randf_range(-1.5, 1.5)), from + Vector3(0, 0, 0.62 if from.length() > size.x else 0.35) - y * r.randf_range(0.06, 0.34)))
	for k in 4 if Quality.lite() else 6:
		var a := TAU * k / 6.0 + r.randf_range(0.1, 0.7)
		if sin(a) < -0.6:
			continue
		var from := Vector3(cos(a) * (size.x + 0.42), sin(a) * (size.y + 0.36), 0.60)
		var lean := Basis(Vector3.BACK, -a + PI / 2 + r.randfn() * 0.4) * Basis(Vector3.RIGHT, r.randf_range(-0.7, -0.2))
		_hold(BodyForge.head(), skin, Transform3D(lean, from))
	stage.gore.spill(global_position + global_basis.z * 0.8 + Vector3.DOWN * size.y, 4.5)
	var glow := Lamp.make(Lamp.Kind.LIVING, Color(1.0, 0.42, 0.26), 0.9, 6.0)
	glow.plain = true
	glow.position = Vector3(0.5, 1.1, 2.1)
	add_child(glow)


func _hold(mesh: Mesh, m: Material, at: Transform3D) -> void:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = m
	mi.transform = at
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	_held.append([mi, at])


## Swollen out of the rock, over the lip, and down a throat that nobody has seen the end of.
func _lips(size: Vector2) -> ArrayMesh:
	# [metres out from the opening, metres off the wall]
	var side := [[-0.34, 0.02], [-0.22, 0.16], [-0.13, 0.40], [-0.09, 0.64], [-0.03, 0.82], [0.06, 0.92], [0.16, 0.88], [0.23, 0.76], [0.33, 0.72], [0.46, 0.62], [0.60, 0.40], [0.80, 0.24], [1.05, 0.04], [1.45, -0.40]]
	var round := 40 if Quality.lite() else 72
	var v := PackedVector3Array()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	var idx := PackedInt32Array()
	for i in side.size():
		for k in round + 1:
			var a := TAU * k / round
			# Drawn in towards the opening, like anything that closes.
			var fold := sin(a * 13.0 + 1.3 * sin(a * 3.0)) * 0.045 + sin(a * 7.0 + i * 0.35) * 0.05
			var out: float = side[i][0] + fold * smoothstep(1.4, 0.2, absf(side[i][0]))
			var deep: float = side[i][1] + 0.6 * fold + 0.05 * sin(a * 5.0 + i)
			# It has roots, and it is not the same all the way round.
			var root := smoothstep(0.2, 1.0, side[i][0])
			var arm := pow(absf(sin(a * 3.5 + 0.8 * sin(a * 2.0))), 3.0)
			out *= 1.0 + root * (0.25 * sin(a * 2.0 + 1.0) - 0.12 + 0.35 * arm)
			deep -= 0.12 * sin(a * 3.0 + 0.6) * smoothstep(-0.2, 0.1, side[i][0])
			if root > 0.0:
				# The rest of it lies on whatever the wall does.
				var from := global_transform * Vector3(cos(a) * (size.x + out), sin(a) * (size.y + out), 1.3)
				var wall := 1.3 - stage.cave.trace(from, -global_basis.z, 4.0)
				deep = lerpf(deep, wall + 0.03 + 0.16 * arm * (1.0 - root) - 0.10 * smoothstep(0.85, 1.0, root), smoothstep(0.0, 0.75, root))
			v.append(Vector3(cos(a) * maxf(size.x + out, 0.05), sin(a) * maxf(size.y + out, 0.05), deep))
			uv.append(Vector2(10.0 * k / round, float(i) / side.size()))
			uv2.append(Vector2(0, 0))
	var w := round + 1
	for i in side.size() - 1:
		for k in round:
			var o := i * w + k
			idx.append_array(PackedInt32Array([o, o + 1, o + w, o + 1, o + w + 1, o + w]))
	var n := PackedVector3Array()
	n.resize(v.size())
	for t in range(0, idx.size(), 3):
		var c := (v[idx[t + 2]] - v[idx[t]]).cross(v[idx[t + 1]] - v[idx[t]])
		for j in 3:
			n[idx[t + j]] += c
	for i in side.size():
		var both := n[i * w] + n[i * w + round]
		n[i * w] = both
		n[i * w + round] = both
	for i in n.size():
		n[i] = n[i].normalized()
	return MeshForge._commit(v, n, idx, {Mesh.ARRAY_TEX_UV: uv, Mesh.ARRAY_TEX_UV2: uv2})


## how: 0 shut, 1 as wide as it goes. Somebody is on the way out.
func strain(how: float) -> void:
	open = how
	_t += get_process_delta_time()
	var wide := lerpf(0.62, 1.10, how) + 0.02 * sin(_t * 1.7)
	var tall := lerpf(0.96, 1.04, how)
	_flesh.scale = Vector3(wide, tall, 1.0 + 0.18 * how)
	for q: Array in _held:
		var at: Transform3D = q[1]
		(q[0] as Node3D).transform = Transform3D(at.basis, at.origin * Vector3(wide, tall, 1.0 + 0.3 * how))
	if how > 0.5 and not _said:
		_said = true
		if stage.acoustics.ear.distance_to(global_position) < 18.0:
			stage.acoustics.play("squelch", global_position, -9.0, randf_range(0.45, 0.6))
			stage.acoustics.play("peel", global_position, -14.0, randf_range(0.6, 0.8))
	elif how < 0.2:
		_said = false
