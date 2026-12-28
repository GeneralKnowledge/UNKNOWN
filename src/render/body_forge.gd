class_name BodyForge
## People, all in one piece and holding still: on walls, in cages, on hooks, in
## heaps. Whoever is made here is not a creature. It costs one draw for a
## hundred of them.
##
## UV2.x is how much a place moves, for the shader. UV2.y is how much blood, or -1
## where there is a rag round them. Below nothing in UV2.x: no sleeve covers it,
## and what is left of it past -1 is how much it moves.

const SOLE := 0.079                ## metres from there up to the ankle
const STANDS := 0.953              ## and to the hip

static var _made := {}

## Arms and legs are [from the body to, bent towards], in the space of the body,
## in metres. Zero length leaves the limb off, and shows where it was.
class Pose:
	var body := Transform3D.IDENTITY
	var nod := Vector3.ZERO           ## of the head
	var arms := [[Vector3(-0.1, -0.5, 0.05), Vector3.BACK], [Vector3(0.1, -0.5, 0.05), Vector3.BACK]]
	var legs := [[Vector3(-0.02, -0.8, 0), Vector3.BACK], [Vector3(0.02, -0.8, 0), Vector3.BACK]]
	var feet := []                    ## [to the side, forward] of the hips, for whoever stands on the floor
	var flat := false                 ## the soles are on something
	var head := true
	var cap := false                  ## they have been given one
	var long := false                 ## and a coat to the knee
	var moves := "arms"               ## arms, or all of it below where it hangs
	var blood := Vector2(0.15, 0.3)   ## on the trunk, and at the ends


## name: how many ways there are of being it.
static func who(name: String) -> ArrayMesh:
	if not _made.has(name):
		_made[name] = Forms.mesh("body_" + name, func() -> ArrayMesh: return _join(_pose(name)))
	return _made[name]


static func _pose(name: String) -> Pose:
	var p := Pose.new()
	var up := Limb.LEG_LENGTH - Torso.HIP.y + 0.02
	match name:
		"beg_a":     # at the bars, both arms through
			p.body = Transform3D(Basis(Vector3.RIGHT, 0.16), Vector3(0, up - 0.03, 0))
			p.arms = [[Vector3(-0.02, 0.02, 0.56), Vector3.DOWN], [Vector3(0.10, 0.16, 0.52), Vector3.DOWN]]
			p.legs = [[Vector3(-0.05, -0.82, -0.16), Vector3.BACK], [Vector3(0.05, -0.83, 0.04), Vector3.BACK]]
			p.nod = Vector3(-0.15, 0.1, 0.15)
		"beg_b":     # one arm as far as it goes, the other holding on
			p.body = Transform3D(Basis(Vector3.UP, 0.55) * Basis(Vector3.RIGHT, 0.10), Vector3(0, up - 0.02, 0.04))
			p.arms = [[Vector3(-0.28, 0.06, 0.50), Vector3.DOWN], [Vector3(0.04, 0.36, 0.26), Vector3.RIGHT]]
			p.nod = Vector3(0.05, -0.35, -0.2)
		"beg_c":     # on the floor
			p.body = Transform3D(Basis(Vector3.RIGHT, 0.28), Vector3(0, 0.74, -0.05))
			p.arms = [[Vector3(-0.08, -0.02, 0.55), Vector3.DOWN], [Vector3(0.0, 0.26, 0.48), Vector3.DOWN]]
			p.legs = [[Vector3(-0.08, -0.36, -0.30), Vector3(0, -0.4, 1)], [Vector3(0.10, -0.36, -0.28), Vector3(0, -0.4, 1)]]
			p.nod = Vector3(-0.5, 0, 0.1)
		"nail_a":
			p.body = Transform3D(Basis(Vector3.BACK, 0.05), Vector3(0, 0, 0.13))
			p.arms = [[Vector3(-0.49, 0.29, -0.12), Vector3(0, -1, 0.3)], [Vector3(0.50, 0.26, -0.12), Vector3(0, -1, 0.3)]]
			p.legs = [[Vector3(0.06, -0.80, -0.06), Vector3(-0.4, 0, 1)], [Vector3(-0.06, -0.78, -0.04), Vector3(0.4, 0, 1)]]
			p.nod = Vector3(0.75, 0.0, 0.35)
			p.blood = Vector2(0.5, 1.0)
			p.moves = "none"
		"nail_b":    # the other way up
			p.body = Transform3D(Basis(Vector3.BACK, PI + 0.08), Vector3(0, 0, 0.13))
			p.arms = [[Vector3(-0.42, 0.34, 0.0), Vector3(0, 0, 1)], [Vector3(0.48, 0.18, -0.06), Vector3(0, 0, 1)]]
			p.legs = [[Vector3(-0.42, -0.70, -0.05), Vector3(-0.3, 0, 1)], [Vector3(0.42, -0.70, -0.05), Vector3(0.3, 0, 1)]]
			p.nod = Vector3(-0.35, 0.2, 0.2)
			p.blood = Vector2(0.7, 0.9)
			p.moves = "none"
		"nail_c":    # not all of them
			p.body = Transform3D(Basis(Vector3.BACK, -0.12), Vector3(0, 0, 0.13))
			p.arms = [[Vector3(-0.36, 0.42, -0.10), Vector3(-1, 0, 0.3)], [Vector3(0.36, 0.42, -0.10), Vector3(1, 0, 0.3)]]
			p.legs = [[Vector3.ZERO, Vector3.BACK], [Vector3.ZERO, Vector3.BACK]]
			p.nod = Vector3(0.5, 0.3, -0.45)
			p.blood = Vector2(0.9, 0.8)
			p.moves = "none"
		"hung":      # by the feet, which are at the origin
			p.body = Transform3D(Basis(Vector3.BACK, PI), Vector3(0, -(Limb.LEG_LENGTH - Torso.HIP.y), 0))
			p.arms = [[Vector3(-0.08, 0.53, 0.10), Vector3.BACK], [Vector3(0.12, 0.52, 0.02), Vector3.BACK]]
			p.legs = [[Vector3(0.05, -0.85, 0), Vector3.BACK], [Vector3(-0.05, -0.85, 0), Vector3.BACK]]
			p.nod = Vector3(-0.3, 0, 0.1)
			p.moves = "hangs"
			p.blood = Vector2(0.6, 0.5)
		"lying":     # on their back, head towards -Z, on a floor at y = 0
			p.body = Transform3D(Basis(Vector3.RIGHT, -PI / 2), Vector3(0, 0.12, -0.35))
			p.nod = Vector3(0.1, 0, 0)
			p.moves = "none"
		"standing":  # arms at the sides, looking at you
			p.body = Transform3D(Basis.IDENTITY, Vector3(0, up, 0))
			p.feet = [Vector2(-0.02, 0.02), Vector2(0.02, -0.02)]
			p.moves = "none"
		"towed":     # along +Y, holding on to whoever is in front, face to -Z
			p.arms = [[Vector3(0.06, 0.54, 0.04), Vector3.BACK], [Vector3(-0.06, 0.54, 0.0), Vector3.BACK]]
			p.legs = [[Vector3(0.05, -0.86, 0.02), Vector3.BACK], [Vector3(-0.05, -0.86, -0.02), Vector3.BACK]]
			p.nod = Vector3(-0.5, 0.2, 0.1)
			p.moves = "none"
			p.blood = Vector2(0.6, 0.6)
		"tows":      # and whoever that is
			p.arms = [[Vector3(-0.16, 0.50, 0.16), Vector3.DOWN], [Vector3(0.20, 0.26, 0.40), Vector3.DOWN]]
			p.legs = [[Vector3(0.05, -0.86, 0.02), Vector3.BACK], [Vector3(-0.05, -0.86, -0.02), Vector3.BACK]]
			p.nod = Vector3(-0.85, 0.0, 0.12)
			p.moves = "none"
			p.blood = Vector2(0.5, 0.5)
		"works":     # at something in front of them, about as high as a table
			p.body = Transform3D(Basis(Vector3.RIGHT, 0.24), Vector3(0, up - 0.02, -0.02))
			p.feet = [Vector2(-0.03, 0.02), Vector2(0.04, -0.06)]
			p.arms = [[Vector3(0.05, -0.20, 0.46), Vector3(-0.6, -1, 0)], [Vector3(-0.07, -0.16, 0.48), Vector3(0.6, -1, 0)]]
			p.nod = Vector3(0.45, 0.0, 0.0)
			p.blood = Vector2(0.1, 0.8)
		"pushes":    # both hands on a bar
			p.body = Transform3D(Basis(Vector3.RIGHT, 0.42), Vector3(0, up - 0.08, -0.05))
			p.arms = [[Vector3(0.02, 0.02, 0.50), Vector3(-0.8, -1, 0)], [Vector3(-0.02, 0.02, 0.50), Vector3(0.8, -1, 0)]]
			p.legs = [[Vector3(-0.02, -0.76, 0.02), Vector3.BACK], [Vector3(0.02, -0.70, -0.42), Vector3.BACK]]
			p.nod = Vector3(-0.1, 0.0, 0.05)
			p.moves = "none"
			p.blood = Vector2(0.1, 0.1)
		"reject_a":  # put on the wrong way round
			p.body = Transform3D(Basis.IDENTITY, Vector3(0, up, 0))
			p.feet = [Vector2(-0.02, 0.0), Vector2(0.02, 0.0)]
			p.nod = Vector3(0.05, PI, 0.0)
			p.moves = "none"
			p.blood = Vector2(0.0, 0.0)
		"reject_b":  # one short
			p.body = Transform3D(Basis(Vector3.BACK, 0.04), Vector3(0, up, 0))
			p.feet = [Vector2(-0.02, 0.0), Vector2(0.02, 0.0)]
			p.arms = [[Vector3.ZERO, Vector3.BACK], [Vector3(0.06, -0.50, 0.06), Vector3.BACK]]
			p.nod = Vector3(0.25, 0.1, 0.35)
			p.moves = "none"
			p.blood = Vector2(0.0, 0.0)
		"reject_c":  # nothing on the end of it
			p.body = Transform3D(Basis.IDENTITY, Vector3(0, up, 0))
			p.feet = [Vector2(-0.02, 0.0), Vector2(0.02, 0.0)]
			p.head = false
			p.moves = "none"
			p.blood = Vector2(0.0, 0.0)
		"reject_d":  # more than was asked for
			p.body = Transform3D(Basis.IDENTITY, Vector3(0, up, 0))
			p.feet = [Vector2(-0.02, 0.0), Vector2(0.02, 0.0)]
			p.arms = [[Vector3(-0.1, -0.5, 0.05), Vector3.BACK], [Vector3(0.1, -0.5, 0.05), Vector3.BACK], [Vector3(-0.30, -0.36, 0.14), Vector3.BACK], [Vector3(0.30, -0.36, 0.14), Vector3.BACK]]
			p.nod = Vector3(0.1, -0.15, -0.1)
			p.moves = "none"
			p.blood = Vector2(0.0, 0.0)
		"sits":      # on a chair, reading something that lies on a desk
			p.body = Transform3D(Basis(Vector3.RIGHT, 0.20), Vector3(0, 0.70, 0))
			p.arms = [[Vector3(0.04, -0.30, 0.40), Vector3(-0.6, -1, -0.2)], [Vector3(-0.06, -0.28, 0.42), Vector3(0.6, -1, -0.2)]]
			p.flat = true
			p.legs = [[Vector3(-0.03, -0.36, 0.42), Vector3(0, 1, 1)], [Vector3(0.03, -0.36, 0.40), Vector3(0, 1, 1)]]
			p.nod = Vector3(0.55, 0.0, 0.0)
			p.moves = "none"
			p.blood = Vector2(0.0, 0.0)
		"staff":     # at the bench, and has been since six
			p.body = Transform3D(Basis(Vector3.RIGHT, 0.09), Vector3(0, up - 0.01, -0.01))
			p.feet = [Vector2(-0.03, 0.03), Vector2(0.04, -0.05)]
			p.arms = [[Vector3(0.05, -0.27, 0.42), Vector3(-0.6, -1, 0)], [Vector3(-0.08, -0.22, 0.44), Vector3(0.6, -1, 0)]]
			p.nod = Vector3(0.20, 0.0, 0.0)
			p.blood = Vector2.ZERO
			p.long = true
			p.cap = true
		"writes":    # it down
			p.body = Transform3D(Basis(Vector3.RIGHT, 0.03), Vector3(0, up, 0))
			p.feet = [Vector2(-0.03, -0.02), Vector2(0.03, 0.02)]
			p.arms = [[Vector3(0.14, -0.20, 0.34), Vector3(-0.5, -1, -0.2)], [Vector3(-0.17, -0.13, 0.33), Vector3(0.7, -1, -0.1)]]
			p.nod = Vector3(0.36, 0.0, 0.0)
			p.blood = Vector2.ZERO
			p.long = true
		"mops":      # both hands on the handle, one above the other
			p.body = Transform3D(Basis(Vector3.RIGHT, 0.16), Vector3(0, up - 0.02, -0.02))
			p.arms = [[Vector3(0.20, -0.02, 0.36), Vector3(-0.7, -1, 0)], [Vector3(-0.12, -0.34, 0.42), Vector3(0.7, -1, 0)]]
			p.feet = [Vector2(-0.03, 0.08), Vector2(0.04, -0.14)]
			p.nod = Vector3(0.32, 0.0, 0.0)
			p.blood = Vector2.ZERO
			p.long = true
			p.cap = true
		"carries":   # something about as wide as they are
			p.body = Transform3D(Basis(Vector3.RIGHT, -0.05), Vector3(0, up, 0))
			p.feet = [Vector2(-0.02, 0.0), Vector2(0.02, 0.0)]
			p.arms = [[Vector3(-0.02, -0.36, 0.38), Vector3(-0.4, -1, -0.5)], [Vector3(0.02, -0.36, 0.38), Vector3(0.4, -1, -0.5)]]
			p.nod = Vector3(0.05, 0.0, 0.0)
			p.moves = "none"
			p.blood = Vector2.ZERO
			p.long = true
			p.cap = true
		"half":      # what the mill has had some of
			p.body = Transform3D(Basis(Vector3.RIGHT, 0.5), Vector3(0, 0.34, 0))
			p.arms = [[Vector3(-0.14, -0.20, 0.50), Vector3.UP], [Vector3(0.18, 0.06, 0.52), Vector3.UP]]
			p.legs = [[Vector3.ZERO, Vector3.BACK], [Vector3.ZERO, Vector3.BACK]]
			p.nod = Vector3(-0.6, 0, 0)
			p.blood = Vector2(0.9, 0.7)
	return p


## An arm or a leg by itself, along +Y from where it came off.
static func limb(arm: bool) -> ArrayMesh:
	var name := "arm" if arm else "leg"
	if not _made.has(name):
		_made[name] = Forms.mesh("off_" + name, func() -> ArrayMesh:
			var b := _Bits.new()
			var long := (Limb.ARM[0] + Limb.ARM[1] if arm else Limb.LEG_LENGTH) * 0.95
			b.limb(Vector3.ZERO, Vector3(0, long, 0.05), Vector3(0, 0, -1 if arm else 1), arm, 1.0, 1.0, 0.0)
			return b.commit())
	return _made[name]


## A roller. Three lengths of five, back to back to back, shoulder to shoulder, with
## their arms out so that it grips. It lies along X and turns.
static func roller() -> ArrayMesh:
	if not _made.has("roller"):
		_made["roller"] = Forms.mesh("off_roller", func() -> ArrayMesh:
			var b := _Bits.new()
			for row in 3:
				for k in 5:
					var a := TAU * (k + 0.5 * (row % 2)) / 5.0
					var out := Vector3(0, cos(a), sin(a))
					var along := Vector3.RIGHT if row % 2 == 0 else Vector3.LEFT
					var lie := Basis(along.cross(-out), along, -out)       # the face is inwards
					var mid := Vector3((row - 1) * 0.56, 0, 0) + out * 0.17
					b.add(MeshForge.torso(false), Transform3D(lie, mid), func(p: Vector3) -> Vector2: return Vector2(0, 0.16 + 0.12 * sin(p.x * 9.0)), 0.036)
					if (k * 2 + row) % 5 < 2:
						var from := mid + along * 0.20 + out * 0.05 + lie.x * 0.14
						var round := Vector3.RIGHT.cross(out)
						b.limb(from, from + out * 0.15 + round * 0.34, out, true, 1.0 if k % 2 else -1.0, 0.35, 0.0)
			return b.commit())
	return _made["roller"]


## A table top. It is warm.
static func backs() -> ArrayMesh:
	if not _made.has("backs"):
		_made["backs"] = Forms.mesh("off_backs", func() -> ArrayMesh:
			var b := _Bits.new()
			for i in 6:
				for side: float in [-1.0, 1.0]:
					var lie := Basis(Vector3.BACK * side, Vector3.RIGHT * side, Vector3.DOWN)
					lie = Basis(lie.y.cross(lie.z), lie.y, lie.z)
					b.add(MeshForge.torso(false), Transform3D(lie * Basis(Vector3.UP, 0.10 * sin(i * 5.0 + side)), Vector3(side * 0.29, 0.02 * sin(i * 3.0 + side), (i - 2.5) * 0.36)), func(p: Vector3) -> Vector2: return Vector2(0, 0.10 + 0.14 * sin(p.z * 7.0 + p.x * 5.0)), 0.030)
			return b.commit())
	return _made["backs"]


## An arm that comes up out of something, as far as it will go, and is looking for something.
static func reach() -> ArrayMesh:
	if not _made.has("reach"):
		_made["reach"] = Forms.mesh("off_reach", func() -> ArrayMesh:
			var b := _Bits.new()
			b.limb(Vector3(0, -0.10, 0), Vector3(0.0, 0.32, 0.20), Vector3(0, 0.3, -1), true, 1.0, 0.45, 1.0)
			return b.commit())
	return _made["reach"]


## A head that is nobody's any more, standing on its neck.
static func head() -> ArrayMesh:
	if not _made.has("head"):
		_made["head"] = Forms.mesh("off_head", func() -> ArrayMesh:
			var b := _Bits.new()
			b.add(MeshForge.head(3), Transform3D(Basis.IDENTITY, Vector3(0, 0.13, 0)), func(p: Vector3) -> Vector2: return Vector2(0, clampf(0.9 - p.y * 5.0, 0.15, 1.0)))
			b.tube(PackedVector3Array([Vector3(0, -0.01, -0.02), Vector3(0, 0.08, -0.01)]), [0.055, 0.050], func(_t: float) -> Vector2: return Vector2(0, 1), true)
			return b.commit())
	return _made["head"]


## The same head, or a leg, in the hands of whoever is carrying it. It stands where
## they stand: a pilgrim's own size, and in front of their chest.
static func carried(whole_leg: bool) -> ArrayMesh:
	var name := "carried_leg" if whole_leg else "carried_head"
	if not _made.has(name):
		_made[name] = Forms.mesh("off_" + name, func() -> ArrayMesh:
			var b := _Bits.new()
			var what := limb(false) if whole_leg else head()
			var on := Transform3D(Basis(Vector3.BACK, PI / 2), Vector3(0.50, 1.215, 0.36)) if whole_leg else Transform3D(Basis(Vector3.RIGHT, 0.18), Vector3(0.0, 1.17, 0.35))
			b.add(what, on, func(p: Vector3) -> Vector2:
				var q := on.affine_inverse() * p
				return Vector2(0, 1.4 if whole_leg and q.y < 0.02 else (0.8 if whole_leg else clampf(1.0 - q.y * 5.0, 0.15, 1.0))))
			for side: float in [-1.0, 1.0]:
				var wrist := Vector3(side * 0.17, 1.120, 0.25) if whole_leg else Vector3(side * 0.112, 1.125, 0.315)
				var y := (Vector3(-side * 0.10, 0.05, 1.0) if whole_leg else Vector3(-side * 0.10, 0.92, 0.32)).normalized()
				var out := (Vector3(0, -1, 0) if whole_leg else Vector3(side, 0.05, 0)).normalized()
				out = (out - y * out.dot(y)).normalized()
				b.tube(PackedVector3Array([Vector3(side * 0.20, 1.03, 0.10), Vector3(side * 0.195, 1.06, 0.17), wrist]), [0.040, 0.036, 0.027], func(_t: float) -> Vector2: return Vector2(0, 0.25))
				b.add(MeshForge.hand(), Transform3D(Basis(y.cross(out), y, out) * Basis.from_scale(Vector3(side, 1, 1) * 0.20), wrist), func(_p: Vector3) -> Vector2: return Vector2(0, 0.35), 0.016)
			return b.commit())
	return _made[name]


static func _join(p: Pose) -> ArrayMesh:
	var b := _Bits.new()
	var hangs := p.moves == "hangs"
	b.dressed = p.blood == Vector2.ZERO
	b.flat = p.flat or not p.feet.is_empty()
	if not p.feet.is_empty():
		# Knees all but straight, whatever the back is doing.
		p.body.origin.y += STANDS - (p.body * Vector3(0, Torso.HIP.y, 0)).y
	var sway := func(at: Vector3) -> float: return clampf(-at.y / 1.9, 0.0, 1.0) if hangs else (0.12 if p.moves == "arms" else 0.0)
	if b.dressed:
		b.coat(p.body, 0.66 if p.long else 0.30)
	# Under a coat there is only as much of them as shows.
	var under := func(at: Vector3) -> bool: return (at.y < 0.25 or absf(at.x) > 0.10) and (p.long or at.y > -0.20)
	b.add(MeshForge.torso(false), p.body, func(at: Vector3) -> Vector2: return Vector2(sway.call(at), p.blood.x if (p.body.affine_inverse() * at).y > -0.17 else -1.0), 0.032, under if b.dressed else Callable())
	if p.head:
		var neck := p.body * Transform3D(Basis.from_euler(p.nod), Torso.NECK - Vector3(0, 0.02, 0)) * Transform3D(Basis.IDENTITY, Vector3(0, 0.105, 0.01))
		b.add(MeshForge.head(3), neck, func(at: Vector3) -> Vector2: return Vector2(-1.0 if b.dressed else sway.call(at) * 1.1, p.blood.x * 0.8))
		if p.cap:
			b.cap(neck)
	for arm: bool in [true, false]:
		var all: Array = p.arms if arm else p.legs
		for k in all.size():
			var side := -1.0 if k % 2 == 0 else 1.0
			var root := (Torso.SHOULDER if arm else Torso.HIP) * Vector3(side, 1, 1)
			var by: Vector3 = all[k][0]
			if by == Vector3.ZERO:
				b.stump(p.body * root, p.body.basis * Vector3(side * 0.1, -1, 0), 0.075)
				continue
			var from := p.body * root
			var to := p.body * (root + by)
			if not arm and p.flat:
				to.y = SOLE
			if not arm and not p.feet.is_empty():
				to = Vector3(from.x + p.feet[k].x, SOLE, from.z + p.feet[k].y)
			b.limb(from, to, (p.body.basis * (all[k][1] as Vector3)).normalized(), arm, side, p.blood.y, 1.0 if p.moves == "arms" and arm else 0.0, sway if hangs else Callable())
	return b.commit()


## Everything goes into one heap of triangles.
class _Bits:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	var idx := PackedInt32Array()
	var dressed := false
	var flat := false

	func add(mesh: ArrayMesh, xf: Transform3D, wear: Callable, cell := 0.032, without := Callable()) -> void:
		var a := MeshForge._make_far(mesh, cell / xf.basis.get_scale().y).surface_get_arrays(0)
		var at: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
		var out: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
		var tex: PackedVector2Array = a[Mesh.ARRAY_TEX_UV] if a[Mesh.ARRAY_TEX_UV] else PackedVector2Array()
		var turned := xf.basis.inverse().transposed()
		var flip := xf.basis.determinant() < 0.0
		var to := {}
		var tri: PackedInt32Array = a[Mesh.ARRAY_INDEX]
		for f in range(0, tri.size(), 3):
			if without.is_valid() and without.call(at[tri[f]]) and without.call(at[tri[f + 1]]) and without.call(at[tri[f + 2]]):
				continue
			for e: int in ([0, 2, 1] if flip else [0, 1, 2]):
				var i := tri[f + e]
				if not to.has(i):
					to[i] = v.size()
					var p := xf * at[i]
					v.append(p)
					n.append((turned * out[i]).normalized())
					uv.append(tex[i] if not tex.is_empty() else Vector2.ZERO)
					uv2.append(wear.call(p))
				idx.append(to[i])

	func tube(way: PackedVector3Array, girth: Array, wear: Callable, closed := false) -> void:
		var sides := 7
		var first := v.size()
		var side := (way[-1] - way[0]).cross(Vector3(0.13, 0.31, 0.94)).normalized()
		for i in way.size():
			var on := (way[mini(i + 1, way.size() - 1)] - way[maxi(i - 1, 0)]).normalized()
			side = (side - on * side.dot(on)).normalized()
			var other := on.cross(side)
			var t := float(i) / (way.size() - 1)
			for k in sides + 1:
				var a := TAU * k / sides
				var out := side * cos(a) + other * sin(a)
				v.append(way[i] + out * girth[i])
				n.append(out)
				uv.append(Vector2(float(k) / sides * 0.3, t * way[0].distance_to(way[-1])))
				uv2.append(wear.call(t))
		var w := sides + 1
		for i in way.size() - 1:
			for k in sides:
				var o := first + i * w + k
				idx.append_array(PackedInt32Array([o, o + w, o + 1, o + 1, o + w, o + w + 1]))
		if closed:
			stump(way[0], way[0] - way[1], girth[0])

	## Where something was.
	func stump(at: Vector3, out: Vector3, r: float) -> void:
		out = out.normalized()
		var side := out.cross(Vector3(0.13, 0.31, 0.94)).normalized()
		var other := out.cross(side)
		var o := v.size()
		v.append(at + out * r * 0.35)
		n.append(out)
		uv.append(Vector2.ZERO)
		uv2.append(Vector2(0, 1.5))
		for k in 9:
			var a := TAU * k / 8
			v.append(at + (side * cos(a) + other * sin(a)) * r)
			n.append((out + side * cos(a) + other * sin(a)).normalized())
			uv.append(Vector2(cos(a), sin(a)) * 0.1)
			uv2.append(Vector2(0, 1.3))
			if k < 8:
				idx.append_array(PackedInt32Array([o, o + k + 2, o + k + 1]))

	func limb(from: Vector3, to: Vector3, pole: Vector3, arm: bool, side: float, blood: float, moves: float, sway := Callable()) -> void:
		var bones := Limb.ARM if arm else Limb.LEG
		var girth := Limb.ARM_GIRTH if arm else Limb.LEG_GIRTH
		var knee := Sanctum.bend(from, to, pole, bones[0], bones[1])
		var end := knee + knee.direction_to(to) * bones[1]
		var way := PackedVector3Array()
		var thick := []
		for k in 9:
			var t := k / 8.0
			way.append(from.lerp(knee, t * 2.0) if t < 0.5 else knee.lerp(end, t * 2.0 - 1.0))
			var g := lerpf(girth[0], girth[1], t * 2.0) if t < 0.5 else lerpf(girth[1], girth[2], t * 2.0 - 1.0)
			# Muscle, such as it is, between the joints.
			thick.append(g * 0.082 * (1.0 + 0.16 * absf(sin(t * TAU))) * (1.28 if dressed and arm else 1.0) * (1.14 if not arm and t < 0.27 and from != Vector3.ZERO else 1.0))
		var wear := func(t: float) -> Vector2:
			var m: float = sway.call(from.lerp(end, t)) if sway.is_valid() else moves * lerpf(0.12, 0.85, t)
			return Vector2(m, blood * smoothstep(0.35, 1.0, t) if arm or t > 0.27 or from == Vector3.ZERO else -1.0)
		if dressed and arm:
			# A sleeve is sewn in, and rounded where it is.
			var off: Vector3 = from.direction_to(knee) * float(thick[0])
			for q: Array in [[0.45, 0.88], [0.80, 0.55], [0.98, 0.02]]:
				way.insert(0, from - off * float(q[0]))
				thick.insert(0, float(thick[-9]) * float(q[1]))
		tube(way, thick, wear, from == Vector3.ZERO)
		var along := knee.direction_to(end)
		# The hand goes as far as the wrist does, or it is not theirs.
		var m2: float = sway.call(end) if sway.is_valid() else moves * 0.85
		if arm:
			add(MeshForge.hand(), Transform3D(Creature._frame(along, pole) * Basis.from_scale(Vector3(side, 1, 1) * 0.19), end), func(_p: Vector3) -> Vector2: return Vector2(-1.0 - m2 if dressed else m2, blood), 0.016)
		elif flat:
			add(MeshForge.foot(), Transform3D(Creature._frame(Vector3(side * 0.14, 0, 1).normalized(), Vector3.UP) * Basis.from_scale(Vector3.ONE * 0.25), end), func(_p: Vector3) -> Vector2: return Vector2(-1.0 if dressed else m2, blood))
		else:
			add(MeshForge.foot(), Transform3D(Creature._frame(along * 0.8 + pole * 0.5, -along) * Basis.from_scale(Vector3.ONE * 0.25), end), func(_p: Vector3) -> Vector2: return Vector2(-1.0 if dressed else m2, blood))

	## Rings, one above another, joined up, and open at both ends. at: [height, half
	## as wide, half as deep, how far forward].
	func _cloth(on: Transform3D, rows: Array, folds: float) -> void:
		const AROUND := 18
		var first := v.size()
		var rises: bool = rows[-1][0] > rows[0][0]
		for j in rows.size():
			var q: Array = rows[j]
			for k in AROUND + 1:
				var a := TAU * k / AROUND
				var full := 1.0 + folds * j / (rows.size() - 1.0) * (0.07 * sin(a * 5.0) + 0.04 * sin(a * 7.0 + 1.0))
				var tilt: float = q[4] if q.size() > 4 else 0.0
				v.append(on * Vector3(cos(a) * float(q[1]) * full, float(q[0]) + tilt * sin(a), float(q[3]) + sin(a) * float(q[2]) * full))
				n.append((on.basis * Vector3(cos(a) / float(q[1]), 1.0, sin(a) / float(q[2]))).normalized())
				uv.append(Vector2(k * 0.05, q[0]))
				uv2.append(Vector2.ZERO)
		for j in rows.size() - 1:
			for k in AROUND:
				var o := first + j * (AROUND + 1) + k
				# Outwards, whether it was drawn from the bottom up or the top down.
				idx.append_array(PackedInt32Array([o, o + 1, o + AROUND + 1, o + 1, o + AROUND + 2, o + AROUND + 1] if rises else [o, o + AROUND + 1, o + 1, o + 1, o + AROUND + 1, o + AROUND + 2]))

	## Cotton, with a band, and pulled well down.
	func cap(on: Transform3D) -> void:
		_cloth(on, [[0.034, 0.090, 0.110, -0.006, 0.022], [0.062, 0.094, 0.112, -0.008, 0.018], [0.092, 0.092, 0.106, -0.014, 0.010], [0.126, 0.074, 0.086, -0.018], [0.142, 0.034, 0.040, -0.020], [0.145, 0.002, 0.002, -0.020]], 0.0)

	## What everybody is given. It buttons, and it is let down to the knee for the
	## ones who stand in things. long: from the middle of them to the hem.
	func coat(on: Transform3D, long: float) -> void:
		var rows := [[0.285, 0.075, 0.070, -0.005], [0.262, 0.160, 0.108, -0.006], [0.215, 0.222, 0.132, -0.004], [0.110, 0.206, 0.158, 0.0], [-0.06, 0.170, 0.134, 0.0], [-0.20, 0.176, 0.124, -0.004], [-0.30, 0.190, 0.132, -0.004]]
		if long > 0.35:
			rows.append([-0.46, 0.205, 0.150, -0.004])
			rows.append([-long, 0.232, 0.185, -0.002])
		_cloth(on, rows, 1.0 if long > 0.35 else 0.3)

	func commit() -> ArrayMesh:
		return MeshForge._commit(v, n, idx, {Mesh.ARRAY_TEX_UV: uv, Mesh.ARRAY_TEX_UV2: uv2})


# --- What is left later ---------------------------------------------------------------

static func _socket(p: Vector3) -> float:
	var q := Vector3(absf(p.x), p.y, p.z)
	return minf(minf(MeshForge._ell(q, Vector3(0.033, 0.098, 0.088), Vector3(0.021, 0.019, 0.030)), MeshForge._ell(q, Vector3(0, 0.062, 0.098), Vector3(0.012, 0.018, 0.022))),
			MeshForge._ell(q, Vector3(0, 0.024, 0.090), Vector3(0.030, 0.0045, 0.022)))


static func _skull_sdf(q: Vector3) -> float:
	var p := Vector3(absf(q.x), q.y, q.z)
	var d := MeshForge._ell(p, Vector3(0, 0.135, -0.012), Vector3(0.074, 0.078, 0.096))
	d = MeshForge._smin(d, MeshForge._ell(p, Vector3(0, 0.060, 0.050), Vector3(0.050, 0.058, 0.044)), 0.03)
	d = MeshForge._smin(d, MeshForge._ell(p, Vector3(0.050, 0.072, 0.052), Vector3(0.020, 0.012, 0.024)), 0.015)
	d = MeshForge._smin(d, MeshForge._ell(p, Vector3(0, 0.012, 0.056), Vector3(0.036, 0.020, 0.034)), 0.02)
	return -MeshForge._smin(-d, _socket(q), 0.008)


## Standing on its jaw at the origin, looking along +Z.
static func skull() -> ArrayMesh:
	if not _made.has("skull"):
		_made["skull"] = Forms.mesh("skull", func() -> ArrayMesh:
			var v := PackedVector3Array()
			var n := PackedVector3Array()
			var uv := PackedVector2Array()
			var idx := PackedInt32Array()
			MeshForge._wrap_rings(_skull_sdf, -0.008, 0.212, func(y: float) -> float: return lerpf(0.045, -0.01, smoothstep(0.0, 0.12, y)), 0.16, 26, 26, v, n, uv, idx, 1.0)
			for i in v.size():
				uv[i] = Vector2(smoothstep(0.008, -0.004, _socket(v[i])), 0)
			return MeshForge._commit(v, n, idx, {Mesh.ARRAY_TEX_UV: uv}))
	return _made["skull"]
