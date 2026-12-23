class_name Crowd
extends Node3D
## The people a great body is made of. They lie half sunk in its skin, over and
## under one another, and go where the skin goes. They are at rest: the ones
## that do things are the creature's own limbs.

class Person:
	var spots := PackedInt32Array()       ## six places on the skin, three points each
	var weights := PackedFloat32Array()
	var face_up := 1.0
	var size := 1.0
	var sink := 0.0
	var bend := PackedFloat32Array([1, 1, 1, 1])
	var turn := 0.0                       ## of the head
	var pitch := 0.0
	var mouth := 0.0

var _people: Array[Person] = []
var _half := 0
var _begun := false           ## everybody has been placed once
var _limbs := ChainRenderer.new()
var _hands := PartRenderer.new()
var _feet := PartRenderer.new()
var _trunks := PartRenderer.new()
var _heads := PartRenderer.new()


## `open` says which skin points can have somebody on them.
func setup(rest: PackedVector3Array, count: int, rng: RandomNumberGenerator, complexion: int, open := Callable()) -> void:
	var taken: Array[Vector3] = []
	for _i in count:
		var best := Vector3.UP
		var score := -INF
		for _k in 40:
			var u := Vector3(rng.randfn(), rng.randfn(), rng.randfn()).normalized()
			if open.is_valid() and not open.call(u):
				continue
			var s := 2.0
			for o in taken:
				s = minf(s, o.distance_to(u))
			if s > score:
				score = s
				best = u
		taken.append(best)
		_people.append(_lay_down(best, rest, rng))
	_limbs.setup(count * 4, 3, 14, 7, complexion)
	_hands.setup(MeshForge.hand(), "hand", count * 2, complexion)
	_feet.setup(MeshForge.foot(), "hand", count * 2, complexion)
	_trunks.setup(MeshForge.torso(not Quality.lite()), "hand", count, complexion)
	_heads.setup(MeshForge.head(Quality.current().crowd), "head", count, complexion)
	for n: Node in [_limbs, _hands, _feet, _trunks, _heads]:
		add_child(n)
		if Quality.lite():
			(n as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


func _lay_down(u: Vector3, rest: PackedVector3Array, rng: RandomNumberGenerator) -> Person:
	var o := Person.new()
	var radius := rest[_nearest(rest, u)].length()
	var t := u.cross(Vector3(rng.randfn(), rng.randfn(), rng.randfn())).normalized()
	var side := t.cross(u)
	o.face_up = 1.0 if rng.randf() < 0.6 else -1.0
	o.size = rng.randf_range(0.92, 1.08)
	o.sink = rng.randf_range(0.0, 0.07)
	o.turn = rng.randf_range(-1.0, 1.0)
	o.pitch = rng.randf_range(-0.5, 0.3)
	o.mouth = rng.randf_range(0.0, 0.7) * float(rng.randf() < 0.5)
	_spot(o, rest, u)
	_spot(o, rest, (u * radius - t * 0.45).normalized())
	for k in 4:
		# Arms thrown out, legs drawn up, all of it lying down.
		var s := (1.0 if k % 2 == 0 else -1.0) * o.face_up
		var arm := k < 2
		var reach := rng.randf_range(0.34, 0.52) if arm else rng.randf_range(0.36, 0.74)
		var from := side * s * (0.19 if arm else 0.10) + t * (0.10 if arm else -0.50)
		var way := (side * s * rng.randf_range(0.3, 1.0) + t * rng.randf_range(-0.9, 1.0)) if arm \
				else (side * s * rng.randf_range(-0.2, 0.9) - t * rng.randf_range(0.2, 1.0))
		_spot(o, rest, (u * radius + from + way.normalized() * reach).normalized())
		o.bend[k] = 1.0 if rng.randf() < 0.5 else -1.0
	return o


func _nearest(rest: PackedVector3Array, u: Vector3) -> int:
	var best := 0
	var score := -INF
	for i in rest.size():
		var s := rest[i].normalized().dot(u)
		if s > score:
			score = s
			best = i
	return best


func _spot(o: Person, rest: PackedVector3Array, u: Vector3) -> void:
	var near := []
	for i in rest.size():
		near.append([rest[i].normalized().distance_squared_to(u), i])
	near.sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])
	var sum := 0.0
	for k in 3:
		sum += 1.0 / (near[k][0] + 0.002)
	for k in 3:
		o.spots.append(near[k][1])
		o.weights.append(1.0 / (near[k][0] + 0.002) / sum)


## shared: this comes every picture, so half of them can wait for the next.
func upload(skin: PackedVector3Array, normals: PackedVector3Array, box: AABB, shared := false) -> void:
	var some := shared and _begun
	_half = 1 - _half if some else 0
	for i in range(_half, _people.size(), 2 if some else 1):
		var o := _people[i]
		var at := PackedVector3Array()
		var up := PackedVector3Array()
		for k in 6:
			var a := o.spots[k * 3]
			var b := o.spots[k * 3 + 1]
			var c := o.spots[k * 3 + 2]
			var wa := o.weights[k * 3]
			var wb := o.weights[k * 3 + 1]
			var wc := o.weights[k * 3 + 2]
			at.append(skin[a] * wa + skin[b] * wb + skin[c] * wc)
			up.append((normals[a] * wa + normals[b] * wb + normals[c] * wc).normalized())
		var y := at[1].direction_to(at[0])
		var n := (up[0] + up[1]).normalized()
		n = (n - y * n.dot(y)).normalized()
		var z := n * o.face_up
		var breath := 1.0 + 0.02 * sin(Senses.now * (1.1 + 0.1 * (i % 5)) + i * 1.9)
		var trunk := Transform3D(Basis(y.cross(z), y, z), at[0] + n * (0.045 - o.sink))
		_trunks.put(i, trunk.basis * Basis.from_scale(Vector3(breath, 1.0, breath * breath) * o.size), trunk.origin, 0, 0, i * 0.83 + 0.2, 0)
		var neck := trunk.translated_local((Torso.NECK + Vector3(0, 0.055, 0)) * o.size)
		neck.basis = neck.basis * Basis(Vector3.UP, o.turn) * Basis(Vector3.RIGHT, o.pitch) * Basis.from_scale(Vector3.ONE * o.size)
		neck = neck.translated_local(Vector3(0, 0.03, 0))
		_heads.put(i, neck.basis, neck.origin, o.mouth * (0.8 + 0.2 * breath), 0, 0, 3.0 + i * 5 + 0.42)
		for k in 4:
			var arm := k < 2
			var s := 1.0 if k % 2 == 0 else -1.0
			var root := trunk * ((Torso.SHOULDER if arm else Torso.HIP) * Vector3(s, 1, 1) * o.size)
			var tip := at[2 + k] + up[2 + k] * (0.05 if arm else 0.06)
			var along := root.direction_to(tip)
			var pole := along.cross(up[2 + k]) * o.bend[k] + n * 0.35
			pole = (pole - along * pole.dot(along)).normalized()
			var bones: Array = Limb.ARM if arm else Limb.LEG
			var thick := 0.052 if arm else 0.078
			_limbs.set_limb_ends(i * 4 + k, root, tip, thick * o.size, thick * 0.5 * o.size, pole, bones[0] * o.size, bones[1] * o.size, i * 0.7 + k * 0.37, not arm)
			var flat := Creature._frame((along - pole * 0.4).normalized(), up[2 + k], true)
			var scale := Vector3(s, 1, 1) * (0.19 if arm else 0.25) * o.size
			(_hands if arm else _feet).put(i * 2 + k % 2, flat * Basis.from_scale(scale), tip, 0.25 + 0.05 * k, 0.4, i * 0.61 + k, 0)
	_begun = true
	for r: Node in [_limbs, _hands, _feet, _trunks, _heads]:
		r.upload(box)
