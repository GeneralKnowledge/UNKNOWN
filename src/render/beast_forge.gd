class_name BeastForge
extends RefCounted
## The other kind. Nothing in them was ever anybody: they have hides, horns and
## tails, and they were here before the people were.
##
## A seed makes the bones, and the bones make the shape. What comes out is one
## mesh in the pose it was made in, with each point tied to one or two bones,
## and the lengths a body needs to move it. Everything faces -Z.

enum Kind { HOUND, DRAKE, CREEPER, STAG, SERPENT }
enum { HIDE, HORN, EYE, MOUTH }

const MOST := 58              ## bones; hide.gdshader has room for as many

## What a seed decided.
class Genes:
	var kind := Kind.HOUND
	var pairs := 2            ## of legs
	var size := 1.0
	var leg := 0.9            ## hip to ground, standing
	var body := 1.3           ## pelvis to chest
	var neck := 0.55
	var skull := 0.42
	var tail := 1.2
	var girth := 0.24
	var limb := 0.075
	var eyes := 2
	var dark := Color.BLACK
	var pale := Color.WHITE
	var glow := Color.CYAN
	var horn := Color.WHITE
	var scale := 1.0          ## of what it is covered in
	var plates := 0.0         ## 0 hide, 1 shell
	var bands := 0.0
	var wet := 0.4

var genes: Genes
var trunk := PackedVector3Array()    ## joints, end of the tail first, base of the skull last
var girths: Array[Vector2] = []      ## half width and half height at each
var pelvis := 0                      ## which joint of the trunk
var chest := 0
var head := 0                        ## bones
var jaw := 0
var legs: Array = []                 ## of [first bone, joints (hip, knee, hock, foot, toe), trunk joint]
var rest: Array[Transform3D] = []    ## of each bone
var mesh: ArrayMesh
var _rng := RandomNumberGenerator.new()
var _v := PackedVector3Array()
var _n := PackedVector3Array()
var _uv := PackedVector2Array()
var _tie := PackedFloat32Array()     ## bone, bone, share of the second, what it is
var _i := PackedInt32Array()
var _sides := 12


static func genes_of(seed_value: int, kind := -1) -> Genes:
	var r := RandomNumberGenerator.new()
	r.seed = seed_value
	var g := Genes.new()
	g.kind = (kind if kind >= 0 else r.randi() % 4) as Kind
	g.size = r.randf_range(0.85, 1.2)
	g.scale = r.randf_range(0.7, 1.6)
	g.bands = r.randf() if r.randf() < 0.5 else 0.0
	g.wet = r.randf_range(0.3, 0.8)
	g.eyes = [2, 2, 4, 6][r.randi() % 4]
	match g.kind:
		Kind.HOUND:
			g.leg = r.randf_range(0.85, 1.15)
			g.body = r.randf_range(1.0, 1.45)
			g.neck = r.randf_range(0.40, 0.65)
			g.skull = r.randf_range(0.42, 0.58)
			g.tail = r.randf_range(0.7, 1.7)
			g.girth = r.randf_range(0.19, 0.27)
			g.limb = r.randf_range(0.062, 0.085)
		Kind.DRAKE:
			g.pairs = 2 if r.randf() < 0.6 else 3
			g.leg = r.randf_range(0.60, 0.80)
			g.body = r.randf_range(1.6, 2.2)
			g.neck = r.randf_range(0.9, 1.5)
			g.skull = r.randf_range(0.50, 0.68)
			g.tail = r.randf_range(2.2, 3.2)
			g.girth = r.randf_range(0.26, 0.36)
			g.limb = r.randf_range(0.085, 0.11)
			g.plates = r.randf_range(0.4, 0.8)
		Kind.CREEPER:
			g.pairs = 3 if r.randf() < 0.5 else 4
			g.leg = r.randf_range(0.65, 0.9)
			g.body = r.randf_range(1.2, 1.7)
			g.neck = 0.24
			g.skull = r.randf_range(0.36, 0.5)
			g.tail = r.randf_range(0.9, 2.4)
			g.girth = r.randf_range(0.27, 0.38)
			g.limb = r.randf_range(0.045, 0.062)
			g.eyes = [4, 6, 8][r.randi() % 3]
			g.plates = 1.0
		Kind.STAG:
			g.leg = r.randf_range(1.35, 1.7)
			g.body = r.randf_range(1.15, 1.5)
			g.neck = r.randf_range(0.75, 1.0)
			g.skull = r.randf_range(0.48, 0.6)
			g.tail = r.randf_range(0.35, 1.0)
			g.girth = r.randf_range(0.23, 0.30)
			g.limb = r.randf_range(0.062, 0.078)
		Kind.SERPENT:
			g.pairs = 0
			g.body = 6.0
			g.neck = 2.2
			g.tail = 6.0
			g.skull = r.randf_range(0.85, 1.1)
			g.girth = r.randf_range(0.36, 0.46)
			g.plates = 0.6
			g.wet = 0.95
	# The blue side of the cave: slate, pitch, drowned green, old ice.
	var hue := r.randf_range(0.48, 0.68)
	g.dark = Color.from_hsv(hue, r.randf_range(0.25, 0.6), r.randf_range(0.05, 0.13))
	g.pale = Color.from_hsv(wrapf(hue + r.randf_range(-0.12, 0.05), 0, 1), r.randf_range(0.10, 0.35), r.randf_range(0.20, 0.42))
	g.glow = Color.from_hsv(r.randf_range(0.50, 0.62), r.randf_range(0.35, 0.8), 1.0)
	g.horn = Color.from_hsv(r.randf_range(0.08, 0.16), r.randf_range(0.05, 0.35), r.randf_range(0.12, 0.5))
	return g


static var heft := 1.0               ## of the next one made. Some are not seen often
static var _made := {}


static func of(seed_value: int, kind := -1) -> BeastForge:
	var key := [seed_value, kind, heft]
	if not _made.has(key):
		if _made.size() > 24:
			_made.clear()
		_made[key] = BeastForge.new()
		_made[key]._make(genes_of(seed_value, kind), seed_value)
	return _made[key]


func _make(g: Genes, seed_value: int) -> void:
	genes = g
	g.size *= heft
	_rng.seed = seed_value + 77
	_sides = 12 if Quality.lite() else 16
	_lay_trunk()
	_wrap_trunk()
	_build_head()
	for k in g.pairs:
		for side: float in [-1.0, 1.0]:
			_build_leg(k, side)
	_adorn()
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = _v
	a[Mesh.ARRAY_NORMAL] = _n
	a[Mesh.ARRAY_TEX_UV] = _uv
	a[Mesh.ARRAY_CUSTOM0] = _tie
	a[Mesh.ARRAY_INDEX] = _i
	mesh = ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	_v = PackedVector3Array()
	_n = PackedVector3Array()
	_uv = PackedVector2Array()
	_tie = PackedFloat32Array()
	_i = PackedInt32Array()


# --- Bones -----------------------------------------------------------------------------

## A bone from a to b: Y runs along it, Z is its back.
static func frame(a: Vector3, b: Vector3, up: Vector3) -> Transform3D:
	var y := (b - a).normalized()
	var z := up - y * up.dot(y)
	z = z.normalized() if z.length_squared() > 0.0001 else y.cross(Vector3(0.9, 0.1, 0.3)).normalized()
	return Transform3D(Basis(y.cross(z), y, z), a)


func _lay_trunk() -> void:
	var g := genes
	var s := g.size
	var y := g.leg * s
	var snake := g.kind == Kind.SERPENT
	var tails := 14 if snake else 7
	for k in tails:
		var t := 1.0 - float(k) / tails
		trunk.append(Vector3(0, y - (0.0 if snake else 0.10 * t * t * g.tail), g.body * 0.5 + g.tail * t) * Vector3(1, 1, s))
		girths.append(Vector2.ONE * g.girth * s * lerpf(0.52 if not snake else 0.95, 0.07, pow(t, 0.75 if not snake else 1.6)))
	pelvis = trunk.size()
	var parts := 10 if snake else 4
	for k in parts + 1:
		var t := float(k) / parts
		trunk.append(Vector3(0, y + (0.06 * sin(PI * t) * float(not snake)) * s, lerpf(0.5, -0.5, t) * g.body * s))
		var deep := 1.0
		if not snake:
			# Hips, a waist, and a chest with something in it.
			deep = [0.82, 0.70, 0.78, 1.02, 1.0][k] if g.kind != Kind.CREEPER else [0.9, 1.15, 1.1, 0.95, 0.85][k]
		girths.append(Vector2(g.girth * deep * (0.80 if g.kind != Kind.CREEPER else 1.12), g.girth * deep * (1.12 if g.kind != Kind.CREEPER else 0.72)) * s)
	chest = trunk.size() - 1
	var necks := 4 if snake else 3
	var rise: float = {Kind.HOUND: 0.55, Kind.DRAKE: 0.75, Kind.CREEPER: 0.0, Kind.STAG: 1.1, Kind.SERPENT: 0.0}[g.kind]
	for k in necks:
		var t := float(k + 1) / necks
		trunk.append(trunk[chest] + Vector3(0, sin(rise * t) * g.neck * t, -cos(rise * t) * g.neck * t) * s)
		girths.append(Vector2.ONE * g.girth * s * lerpf(0.78, 0.50 if not snake else 0.70, t))
	for k in trunk.size() - 1:
		rest.append(frame(trunk[k], trunk[k + 1], Vector3.UP))
	head = rest.size()
	var at := trunk[-1]
	var tip := at + Vector3(0, -0.10 if not snake else 0.0, -1.0).normalized() * g.skull * s
	rest.append(frame(at, tip, Vector3.UP))
	jaw = rest.size()
	rest.append(frame(at + rest[head].basis * Vector3(0, 0.10, -0.12) * g.skull * s, tip + Vector3(0, -0.12 * g.skull * s, 0), Vector3.UP))


# --- Skin ------------------------------------------------------------------------------

func _point(p: Vector3, n: Vector3, uv: Vector2, a: int, b: int, share: float, what: int) -> void:
	_v.append(p)
	_n.append(n)
	_uv.append(uv)
	_tie.append_array([a, b, share, what])


## Quads between the last two rings.
func _bridge(w: int) -> void:
	var o := _v.size() - w * 2
	for s in w - 1:
		_i.append_array([o + s, o + w + s, o + s + 1, o + s + 1, o + w + s, o + w + s + 1])


static func _smooth(list: Array, f: float) -> Variant:
	var i := clampi(int(f), 0, list.size() - 2)
	var t := f - i
	var a: Variant = list[maxi(i - 1, 0)]
	var b: Variant = list[i]
	var c: Variant = list[i + 1]
	var d: Variant = list[mini(i + 2, list.size() - 1)]
	return b + (c - a) * 0.5 * t + (a - b * 2.5 + c * 2.0 - d * 0.5) * t * t + (b * 1.5 - a * 0.5 - c * 1.5 + d * 0.5) * t * t * t


func _wrap_trunk() -> void:
	var joints := Array(trunk)
	var each := (3 if Quality.lite() else 5)
	var rings := (trunk.size() - 1) * each
	var run := 0.0
	var was: Vector3 = joints[0]
	for r in rings + 1:
		var f := float(r) / each
		var p: Vector3 = _smooth(joints, f)
		var girth: Vector2 = _smooth(girths, f)
		run += p.distance_to(was)
		was = p
		var bone := mini(int(f), trunk.size() - 2)
		var t := f - bone
		var other := clampi(bone + (1 if t > 0.5 else -1), 0, trunk.size() - 2)
		var share := absf(t - 0.5) if other != bone else 0.0
		var ahead: Vector3 = _smooth(joints, minf(f + 0.1, trunk.size() - 1.001))
		var back: Vector3 = _smooth(joints, maxf(f - 0.1, 0.0))
		var fr := frame(back, ahead, Vector3.UP)
		for s in _sides + 1:
			var a := TAU * s / _sides
			var out := Vector2(sin(a), cos(a))
			# A back with a ridge to it and a belly that hangs.
			var ridge := 1.0 + 0.16 * pow(maxf(out.y, 0.0), 6.0)
			var q := Vector2(out.x * girth.x, out.y * girth.y * ridge)
			var n := Vector2(out.x / girth.x, out.y / girth.y).normalized()
			_point(p + fr.basis.x * q.x + fr.basis.z * q.y, fr.basis.x * n.x + fr.basis.z * n.y, Vector2(float(s) / _sides * roundf(TAU * genes.girth * genes.size * 2.0 + 1.0), run), bone, other, share, HIDE)
		if r > 0:
			_bridge(_sides + 1)


## A tube through some points, on given bones (one for each point), closing to a
## point if `sharp`.
func _tube(path: PackedVector3Array, r: PackedFloat32Array, on: PackedInt32Array, up: Vector3, sides: int, what: int, flat := 1.0, each := 2, capped := false) -> void:
	var joints := Array(path)
	var radii := Array(r)
	var rings := (path.size() - 1) * each
	var run := 0.0
	var was := path[0]
	for k in range(-2 if capped else 0, rings + 1):
		var f := maxf(float(k) / each, 0.0)
		var p: Vector3 = _smooth(joints, f) if path.size() > 2 else path[0].lerp(path[1], f)
		var girth: float = maxf(_smooth(radii, f) if path.size() > 2 else lerpf(r[0], r[1], f), 0.0005)
		if k < 0:
			# A shoulder, rather than a sawn-off end.
			p -= path[0].direction_to(path[1]) * girth * (0.85 if k == -2 else 0.55)
			girth *= 0.03 if k == -2 else 0.72
		run += p.distance_to(was)
		was = p
		var bone := mini(int(f), path.size() - 2)
		var t := f - bone
		var other := clampi(bone + (1 if t > 0.5 else -1), 0, path.size() - 2)
		var share := absf(t - 0.5) if on[other] != on[bone] else 0.0
		var a_at: Vector3 = _smooth(joints, maxf(f - 0.1, 0.0)) if path.size() > 2 else path[0]
		var b_at: Vector3 = _smooth(joints, minf(f + 0.1, path.size() - 1.001)) if path.size() > 2 else path[1]
		var fr := frame(a_at, b_at, up)
		for s in sides + 1:
			var a := TAU * s / sides
			var n := fr.basis.x * sin(a) + fr.basis.z * cos(a)
			_point(p + fr.basis.x * sin(a) * girth + fr.basis.z * cos(a) * girth * flat, n, Vector2(float(s) / sides, run), on[bone], on[other], share, what)
		if k > (-2 if capped else 0):
			_bridge(sides + 1)


## A horn, tooth or claw.
func _spike(root: Vector3, dir: Vector3, length: float, thick: float, bone: int, curve := Vector3.ZERO, parts := 4, sides := 5) -> void:
	var path := PackedVector3Array()
	var r := PackedFloat32Array()
	var on := PackedInt32Array()
	for k in parts + 1:
		var t := float(k) / parts
		path.append(root + dir * length * t + curve * t * t)
		r.append(thick * (1.0 - t) + 0.0008)
		on.append(bone)
	_tube(path, r, on, Vector3(0.1, 0.9, 0.3), sides, HORN, 1.0, 1)


func _ball(at: Vector3, r: float, bone: int, what: int, aim: Vector3) -> void:
	var y := aim.normalized()
	var fr := frame(at, at + y, Vector3.UP)
	for k in 5:
		var a := PI * k / 4.0
		for s in 7:
			var b := TAU * s / 6.0
			var n := fr.basis * Vector3(sin(a) * sin(b), -cos(a), sin(a) * cos(b))
			_point(at + n * r, n, Vector2(0.5 + 0.5 * n.dot(y), 0.0), bone, bone, 0.0, what)
		if k > 0:
			_bridge(7)


# --- Heads -----------------------------------------------------------------------------

## [along 0..1, half width, top, bottom], in skulls.
const FACES := {
	Kind.HOUND: [[-0.08, 0.17, 0.17, 0.14], [0.10, 0.25, 0.24, 0.12], [0.28, 0.22, 0.24, 0.06], [0.42, 0.14, 0.16, 0.04], [0.65, 0.105, 0.125, 0.03], [0.88, 0.095, 0.115, 0.03], [1.0, 0.055, 0.07, 0.02]],
	Kind.DRAKE: [[-0.08, 0.15, 0.13, 0.12], [0.10, 0.24, 0.17, 0.10], [0.30, 0.25, 0.19, 0.05], [0.48, 0.16, 0.13, 0.03], [0.70, 0.12, 0.09, 0.02], [0.90, 0.13, 0.11, 0.02], [1.0, 0.07, 0.06, 0.02]],
	Kind.CREEPER: [[-0.10, 0.34, 0.22, 0.20], [0.12, 0.42, 0.28, 0.14], [0.36, 0.40, 0.28, 0.08], [0.58, 0.32, 0.22, 0.05], [0.78, 0.22, 0.15, 0.03], [0.92, 0.12, 0.09, 0.02], [1.0, 0.05, 0.04, 0.01]],
	Kind.STAG: [[-0.08, 0.14, 0.14, 0.14], [0.08, 0.17, 0.17, 0.13], [0.26, 0.17, 0.18, 0.07], [0.45, 0.115, 0.13, 0.05], [0.68, 0.075, 0.085, 0.03], [0.90, 0.075, 0.075, 0.03], [1.0, 0.04, 0.045, 0.02]],
	Kind.SERPENT: [[-0.10, 0.22, 0.17, 0.16], [0.08, 0.30, 0.19, 0.12], [0.30, 0.32, 0.20, 0.06], [0.52, 0.25, 0.16, 0.03], [0.74, 0.19, 0.12, 0.02], [0.92, 0.16, 0.10, 0.02], [1.0, 0.09, 0.05, 0.02]],
}


func _build_head() -> void:
	var g := genes
	var size := g.skull * g.size
	var fr := rest[head]
	var face: Array = FACES[g.kind] + [[1.03, 0.004, 0.004, 0.004]]
	var sides := _sides + 2
	var gaunt := _rng.randf_range(0.82, 1.12)
	for r in face.size():
		var f: Array = face[r]
		for s in sides + 1:
			var a := TAU * s / sides
			var out := Vector2(sin(a), cos(a))
			var up: float = f[2] if out.y > 0.0 else f[3]
			var q := Vector2(out.x * f[1] * gaunt, out.y * up)
			# Brows.
			if r == 2 or r == 1:
				q += Vector2(signf(out.x) * 0.03, 0.035) * smoothstep(0.35, 0.8, absf(out.x)) * smoothstep(0.2, 0.7, out.y)
			var n := Vector2(out.x / f[1], out.y / up).normalized()
			_point(fr * (Vector3(q.x, f[0], q.y) * size), fr.basis * Vector3(n.x, 0.15 if r > 2 else -0.05, n.y).normalized(), Vector2(float(s) / sides * 2.0, f[0] * size), head, maxi(head - 1, 0), 0.5 if r == 0 else 0.0,
					MOUTH if out.y < -0.55 and r > 1 else HIDE)
		if r > 0:
			_bridge(sides + 1)
	# Below, on its own hinge.
	var jf := rest[jaw]
	for r in range(1, face.size()):
		var f: Array = face[r]
		for s in sides + 1:
			var a := TAU * s / sides
			var out := Vector2(sin(a), cos(a))
			var deep: float = 0.15 * (1.0 - 0.6 * f[0])
			var q := Vector2(out.x * f[1] * gaunt * 0.90, out.y * (0.015 if out.y > 0.0 else deep) - f[3] - 0.01)
			var n := Vector2(out.x, out.y * 1.6).normalized()
			_point(fr * (Vector3(q.x, f[0] * 0.96, q.y) * size), fr.basis * Vector3(n.x, 0.0, n.y).normalized(), Vector2(float(s) / sides * 2.0, f[0] * size), jaw, head, 0.0, MOUTH if out.y > 0.35 else HIDE)
		if r > 1:
			_bridge(sides + 1)
	# Teeth, long ones forward.
	var teeth := 5 if Quality.lite() else 8
	for side: float in [-1.0, 1.0]:
		for k in teeth:
			var t := lerpf(0.42, 0.97, (k + 0.5) / teeth)
			var at := _across(face, t)
			var long := size * (0.055 + 0.075 * float(k == teeth - 2) + 0.03 * _rng.randf())
			var x: float = side * at[0] * gaunt * 0.86
			_spike(fr * (Vector3(x, t, -at[2] * 0.8) * size), -fr.basis.z, long, size * 0.017, head, fr.basis.y * -long * 0.25, 2, 4)
			_spike(fr * (Vector3(x * 0.9, t * 0.95, -at[2] - 0.02) * size), fr.basis.z, long * 0.8, size * 0.015, jaw, fr.basis.y * -long * 0.2, 2, 4)
	# Eyes, in a row or in rows.
	for k in g.eyes / 2:
		for side: float in [-1.0, 1.0]:
			var t: float = 0.33 - 0.085 * k if g.kind != Kind.CREEPER else 0.62 - 0.10 * k
			var at := _across(face, t)
			var a := lerpf(0.95, 0.60, float(k) / 3.0) if g.kind != Kind.CREEPER else lerpf(0.5, 1.0, float(k) / 3.0)
			var out := Vector3(sin(a) * at[0] * gaunt * side, 0, cos(a) * at[1])
			_ball(fr * ((Vector3(0, t, 0) + out * 0.96) * size), size * (0.044 if k == 0 else 0.030), head, EYE, fr.basis * (out.normalized() + Vector3(0, 0.6, 0)))


func _across(face: Array, t: float) -> Array:
	for r in range(1, face.size()):
		if face[r][0] >= t:
			var f := inverse_lerp(face[r - 1][0], face[r][0], t)
			return [lerpf(face[r - 1][1], face[r][1], f), lerpf(face[r - 1][2], face[r][2], f), lerpf(face[r - 1][3], face[r][3], f)]
	return [face[-1][1], face[-1][2], face[-1][3]]


# --- Legs ------------------------------------------------------------------------------

func _build_leg(k: int, side: float) -> void:
	var g := genes
	var s := g.size
	var along := float(k) / maxi(g.pairs - 1, 1)           # 0 at the back
	var root := lerpf(pelvis, chest, along if g.kind != Kind.CREEPER else lerpf(0.2, 0.95, along))
	var joint := int(roundf(root))
	var hip := trunk[joint] + Vector3(side * girths[joint].x * 0.72, -0.10 * girths[joint].y, 0)
	var high := hip.y
	var hind := along < 0.5
	var j := PackedVector3Array()
	var first := rest.size()
	if g.kind == Kind.CREEPER:
		var splay := lerpf(0.75, -0.75, along)
		var out := Vector3(side, 0, splay).normalized()
		j = PackedVector3Array([hip, hip + (out * 0.55 + Vector3.UP * 0.42) * g.leg * s, hip + out * 1.05 * g.leg * s + Vector3.DOWN * high * 0.25,
				Vector3(hip.x, 0.03, hip.z) + out * 1.32 * g.leg * s, Vector3(hip.x, 0.0, hip.z) + out * 1.42 * g.leg * s])
	else:
		var wide := Vector3(side * 0.05 * s, 0, 0)
		var bow := 0.20 * high * (-1.0 if hind else 1.0)     # knee forward behind, elbow back in front
		j = PackedVector3Array([hip, hip + wide + Vector3(0, -high * 0.40, bow), Vector3(hip.x, high * 0.27, hip.z) + wide + Vector3(0, 0, 0.14 * high),
				Vector3(hip.x, 0.045 * s, hip.z) + wide + Vector3(0, 0, 0.02 * high), Vector3(hip.x, 0.02 * s, hip.z) + wide + Vector3(0, 0, -0.13 * s)])
	for b in 4:
		rest.append(frame(j[b], j[b + 1], Vector3(0, 0.2, -1) if g.kind != Kind.CREEPER else Vector3.UP))
	legs.append([first, j, joint, side, along])
	var t := g.limb * s
	var r: PackedFloat32Array
	if g.kind == Kind.CREEPER:
		r = [t * 1.5, t * 0.9, t * 0.75, t * 0.35, t * 0.1]
	else:
		r = [t * (2.2 if hind else 1.8), t * 1.35, t * 0.72, t * 0.75, t * 0.65]
		if g.kind == Kind.STAG:
			r[1] = t * 1.1
			r[2] = t * 0.62
	var on := PackedInt32Array([first, first + 1, first + 2, first + 3, first + 3])
	_tube(j, r, on, Vector3(0, 0.2, -1) if g.kind != Kind.CREEPER else Vector3.UP, 7 if Quality.lite() else 10, HIDE, 1.15, 2 if Quality.lite() else 3, true)
	if g.kind == Kind.CREEPER:
		# Barbs down the shin.
		for q in 3:
			var at := j[1].lerp(j[2], 0.25 + 0.3 * q)
			_spike(at, (Vector3.UP + Vector3(side * 0.6, 0, 0)).normalized(), t * 1.7, t * 0.35, first + 1, Vector3.ZERO, 1, 4)
		return
	if g.kind == Kind.STAG:
		for q: float in [-1.0, 1.0]:
			_spike(j[4] + Vector3(q * t * 0.35, t * 0.35, t * 0.5), Vector3(q * 0.1, -0.12, -1).normalized(), t * 1.5, t * 0.62, first + 3, Vector3.ZERO, 2, 6)
		return
	for q in 3:
		var fan := (q - 1) * 0.45
		_spike(j[4] + Vector3(fan * t, t * 0.1, t * 0.2), Vector3(fan, 0.15, -1).normalized(), t * 1.9, t * 0.34, first + 3, Vector3(0, -t * 0.75, 0), 3, 4)


# --- What it has grown -----------------------------------------------------------------

func _adorn() -> void:
	var g := genes
	var s := g.size
	var fr := rest[head]
	var skull := g.skull * s
	# Horns.
	var style := _rng.randi() % 4
	var top: Array = _across(FACES[g.kind], 0.10)
	if g.kind == Kind.STAG:
		_antlers(fr, skull, top)
	elif g.kind != Kind.CREEPER or _rng.randf() < 0.5:
		var pairs := 1 + int(_rng.randf() < 0.45)
		for k in pairs:
			for side: float in [-1.0, 1.0]:
				var root := fr * (Vector3(side * top[0] * 0.62, 0.10 - 0.10 * k, top[1] * 0.72) * skull)
				var dir: Vector3 = [Vector3(side * 0.5, -0.8, 0.5), Vector3(side * 0.9, 0.1, 0.5), Vector3(side * 0.25, 0.2, 1.0), Vector3(side * 0.7, -0.6, 0.1)][style]
				var bend: Vector3 = [Vector3(0, 0.1, 0.5), Vector3(-side * 0.5, 0.8, 0.1), Vector3(0, -0.7, 0), Vector3(side * 0.2, 1.0, -0.3)][style]
				var long := skull * _rng.randf_range(0.5, 1.15) * (1.0 - 0.4 * k)
				_spike(root, fr.basis * dir.normalized(), long, skull * 0.075 * (1.0 - 0.3 * k), head, fr.basis * bend * long * 0.7, 6 if Quality.lite() else 9, 6)
	if g.kind == Kind.CREEPER:
		# Something to hold with.
		for side: float in [-1.0, 1.0]:
			_spike(fr * (Vector3(side * 0.22, 0.80, -0.06) * skull), fr.basis * Vector3(side * 0.6, 0.8, 0).normalized(), skull * 0.75, skull * 0.075, jaw, fr.basis * Vector3(-side * 0.62, 0.1, 0) * skull * 0.8, 6, 5)
	# Down the back.
	var ridge := _rng.randf()
	if ridge > 0.25 or g.kind == Kind.SERPENT:
		var tall := _rng.randf_range(0.10, 0.34) * s * (1.0 if g.kind != Kind.SERPENT else 1.5)
		var step := 1 if ridge > 0.55 else 2
		for k in range(2, trunk.size() - 1, step):
			for half in (2 if step == 1 and not Quality.lite() else 1):
				var f := k + half * 0.5
				if f > trunk.size() - 1.2:
					continue
				var b := mini(int(f), trunk.size() - 2)
				var at: Vector3 = _smooth(Array(trunk), f)
				var girth: Vector2 = _smooth(girths, f)
				var high := tall * (0.35 + 0.65 * sin(PI * clampf(float(f) / trunk.size() * 1.15, 0.0, 1.0)))
				_spike(at + rest[b].basis.z * girth.y * 1.02, (rest[b].basis.z - rest[b].basis.y * 0.55).normalized(), high, high * 0.20, b, -rest[b].basis.y * high * 0.35, 3, 4)
	# On the end of the tail.
	if g.kind != Kind.SERPENT:
		match _rng.randi() % 3:
			0:
				_spike(trunk[0], -rest[0].basis.y, 0.30 * s, 0.045 * s, 0, rest[0].basis.z * 0.22 * s, 5, 5)
			1:
				for k in 5:
					var a := TAU * k / 5.0
					_spike(trunk[0] + rest[0].basis.y * 0.05, (rest[0].basis * Vector3(cos(a), -0.4, sin(a))).normalized(), 0.13 * s, 0.03 * s, 0, Vector3.ZERO, 1, 4)


func _antlers(fr: Transform3D, skull: float, top: Array) -> void:
	for side: float in [-1.0, 1.0]:
		var root := fr * (Vector3(side * top[0] * 0.6, 0.04, top[1] * 0.75) * skull)
		var dir := fr.basis * Vector3(side * 0.75, -0.35, 0.8).normalized()
		var bend := fr.basis * Vector3(side * 0.12, 0.55, 0.35)
		var long := skull * _rng.randf_range(1.3, 2.0)
		_spike(root, dir, long, skull * 0.07, head, bend * long * 0.55, 9, 6)
		var tines := _rng.randi_range(3, 5)
		for k in tines:
			var t := lerpf(0.22, 0.85, float(k) / tines)
			var at := root + dir * long * t + bend * long * 0.55 * t * t
			var out := (fr.basis * Vector3(-side * 0.15 + _rng.randfn() * 0.2, 0.85, 0.75)).normalized()
			_spike(at, out, long * lerpf(0.42, 0.22, t), skull * 0.045 * (1.0 - 0.5 * t), head, fr.basis * Vector3(0, -0.10, 0.18) * long * 0.4, 4, 5)
