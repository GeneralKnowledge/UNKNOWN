class_name Burrows
extends Node3D
## Holes, and what was thrown out of them.

const MOST := 14

class Hole:
	var pos: Vector3
	var n: Vector3
	var room := -1
	var nest := false

var cave: CaveField
var holes: Array[Hole] = []
var _mouths := MultiMesh.new()
var _soil := MultiMesh.new()
var _rng := RandomNumberGenerator.new()
const LUMPS := 26


func setup(p_cave: CaveField, rooms: Dictionary) -> void:
	cave = p_cave
	_rng.seed = 23
	var disc := SphereMesh.new()
	disc.radius = 0.46
	disc.height = 0.92
	disc.radial_segments = 18
	disc.rings = 5
	var dark := StandardMaterial3D.new()
	dark.albedo_color = Color.BLACK
	dark.metallic_specular = 0.0
	_make(_mouths, disc, dark, MOST)
	var rock := Tissue.material("rock")
	rock.set_shader_parameter("dressing", 1.0)
	_make(_soil, Dressing.new()._lump(), rock, MOST * LUMPS)
	for name: String in rooms:
		var k := cave.layout.find(name)
		if k < 0:
			continue
		var r := cave.layout.rooms[k]
		for i in rooms[name]:
			for _try in 20:
				var a := _rng.randf() * TAU
				var p := r.stand + Vector3(cos(a), 0.2, sin(a)) * r.radius * _rng.randf_range(0.3, 0.72)
				if cave.dist(p) > 0.5 and holes.all(func(h: Hole) -> bool: return h.pos.distance_to(p) > 2.5):
					var h := open(p)
					if h:
						h.room = k
						h.nest = i == 0
						break


func _make(mm: MultiMesh, mesh: Mesh, m: Material, count: int) -> void:
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = count
	mm.visible_instance_count = 0
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = m
	mi.custom_aabb = cave.layout.bounds
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)


## Break through the floor under p.
func open(p: Vector3) -> Hole:
	if holes.size() >= MOST:
		return null
	p += Vector3.DOWN * cave.trace(p, Vector3.DOWN, 14.0)
	var g := cave.probe(p + Vector3.UP * 0.15)
	var n := Vector3(g.x, g.y, g.z)
	if n.y < 0.75 or p.y < cave.layout.water_at(p) + 0.1:
		return null
	p = cave.to_surface(p)
	var h := Hole.new()
	h.pos = p
	h.n = n
	var i := holes.size()
	holes.append(h)
	var x := n.cross(Vector3(0.2, 0.1, 0.9)).normalized()
	var b := Basis(x, n, x.cross(n))
	_mouths.set_instance_transform(i, Transform3D(b * Basis.from_scale(Vector3(1.0, 0.16, 0.86)), p + n * 0.03))
	for k in LUMPS:
		var a := k * TAU / LUMPS * 2.0 + _rng.randf()
		var far := _rng.randf_range(0.44, 0.62) + 0.7 * pow(_rng.randf(), 3.0)
		var s := _rng.randf_range(0.05, 0.17) * (1.3 - 0.6 * far)
		var at := cave.to_surface(p + b * Vector3(cos(a) * far, 0.1, sin(a) * far))
		_soil.set_instance_transform(i * LUMPS + k, Transform3D(Basis(Vector3(_rng.randfn(), _rng.randfn(), _rng.randfn()).normalized(), _rng.randf() * 6.0).scaled(Vector3(s, s * 0.7, s)), at + n * s * 0.3))
	_mouths.visible_instance_count = holes.size()
	_soil.visible_instance_count = holes.size() * LUMPS
	return h


func nearest(p: Vector3, reach := INF, not_this: Hole = null) -> Hole:
	var best: Hole = null
	for h in holes:
		if h != not_this and h.pos.distance_to(p) < reach:
			reach = h.pos.distance_to(p)
			best = h
	return best
