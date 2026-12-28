class_name Shaft
extends MeshInstance3D
## A shaft of light, for where light has to come a long way through this air.
## One card's worth of work for the machine, whatever it looks like.

const SIDES := 28

static var _shapes := {}

var lamp: Lamp               ## whose light it is, if it is anybody's
var strength := 1.0
var power := 1.0
var _m: ShaderMaterial
var _shown := -1.0


static func make(from: Vector3, to: Vector3, narrow: float, wide: float, colour: Color, p_strength: float, of: Lamp = null, streaks := 0.6, dies := 1.3) -> Shaft:
	var b := Shaft.new()
	b.mesh = _cone(narrow / wide)
	b.lamp = of
	b.strength = p_strength
	b.visibility_range_end = 62.0 + from.distance_to(to) * 0.5
	b.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	b._m = Tissue.material("shaft")
	b._m.set_shader_parameter("colour", colour)
	b._m.set_shader_parameter("streaks", streaks)
	b._m.set_shader_parameter("dies", dies)
	b._m.set_shader_parameter("seed", fposmod(from.x * 0.37 + from.z * 0.71, 1.0))
	b.material_override = b._m
	var down := (to - from).normalized()
	var side := down.cross(Vector3.RIGHT if absf(down.x) < 0.8 else Vector3.UP).normalized()
	b.transform = Transform3D(Basis(side * wide, to - from, side.cross(down) * wide), from)
	return b


## Open at both ends, one metre along Y.
static func _cone(narrow: float) -> ArrayMesh:
	var key := snappedf(narrow, 0.01)
	if _shapes.has(key):
		return _shapes[key]
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in SIDES + 1:
		var a := TAU * i / SIDES
		for end in 2:
			st.set_uv(Vector2(float(i) / SIDES, end))
			st.set_normal(Vector3(cos(a), 0, sin(a)))
			st.add_vertex(Vector3(cos(a), 0, sin(a)) * lerpf(narrow, 1.0, end) + Vector3(0, end, 0))
	for i in SIDES:
		var k := i * 2
		for j: int in [k, k + 2, k + 1, k + 1, k + 2, k + 3]:
			st.add_index(j)
	_shapes[key] = st.commit()
	return _shapes[key]


func tint(colour: Color) -> void:
	_m.set_shader_parameter("colour", colour)


func _process(_dt: float) -> void:
	var now := strength * power * (pow(lamp.level, 0.6) if lamp else 1.0)
	visible = now > 0.004 and (lamp == null or lamp.in_sight)
	if visible and absf(now - _shown) > 0.004:
		_shown = now
		if lamp:
			_m.set_shader_parameter("colour", lamp.light_color)
		_m.set_shader_parameter("power", now)
