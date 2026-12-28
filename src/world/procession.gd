class_name Procession
extends Node3D
## The queue.
##
## They come out of the wall, cross three rooms in single file and go down
## a passage that is only wide enough for one, a step to every beat. Each of them
## carries a flame. At the same place in the passage each of them puts it out, and
## goes on. Past that there is an edge. Nobody stops at it.
##
## There are others like it: one that goes off a ledge, and one that goes round
## and round a fire, a little nearer each time.
##
## Nothing here chases anybody. Whoever steps into the passage has a place in the
## line, and then there is somebody in front, and somebody behind.

signal joined
signal released
signal gone                   ## you have walked to the end of it

const APART := 1.5            ## metres from one to the next
const STEP := 0.64            ## metres to a beat
const FINE := 0.25            ## metres between samples of the way
const CLOSE := 6.0            ## nearer than this they are drawn in full
const FAR := 55.0
const SMALL := 11.0           ## and further than this, with much less
const CRAWL := 3.6            ## metres before they are on their feet
const SNUFF := 9.0            ## metres of the way with no light left in it

enum End { DARK, FALL, FIRE, HEAP }

## Where they go and what they wear. Points are above the floor they walk on.
class Order:
	var corners := PackedVector3Array()
	var gate: Vector3         ## from here on you have a place in it
	var aside := Vector3.INF  ## the one way out, if there is one
	var end := End.DARK
	var cloth := Color(0.016, 0.030, 0.062)
	var worn := Color(0.045, 0.080, 0.120)
	var core := Color(0.16, 0.36, 0.85)
	var halo := Color(0.12, 0.34, 1.0)
	var smooth := 3
	var burden: Mesh          ## what they carry, if it is not a light
	var other: Mesh           ## and what every third of them has instead
	var paint: Material
	var born := false         ## out of the wall: see Womb
	var stop := Vector3.INF   ## where they put it down, if that is not the end of the way

var order: Order
var womb: Womb
var cave: CaveField
var out: Acoustics
var rite: Litany
var observer: Observer
var own_time := false         ## for when seconds here are not seconds anywhere else
var inside := false           ## you are in the line
var done := false
var _late := 0.0              ## seconds they once stood still for
var watching := 0.0           ## 1: they have stopped, and are looking at you
var _stopped := -1.0
var dark := 0.0               ## 0..1, how little can be seen where you are
var _even := 0.0              ## where they would be if nobody ever stopped between steps
var way := PackedVector3Array()   ## along the floor, a point every FINE metres
var gate := 0.0               ## metres along: the mouth of the passage
var edge := 0.0               ## and its end
var length := 0.0
var count := 0

var _slot := -1               ## who is in front of you
var _gap := 0.0               ## 0..1, how far the ones behind have fallen back
var _left := 0.0              ## seconds since you got out
var _place := 0.0             ## metres along, of the one numbered 0
var _beat := 0
var _aside := INF             ## metres along, of the way out
var _you := 0.0               ## metres along, when you are in it
var _near: MultiMesh
var _far: MultiMesh
var _small: MultiMesh         ## and those too far off to tell apart
var sight: Sightlines
var _posed := -1
var _nearest := 0.0           ## the part of the way that is nearest to you
var _nearest_far := 0.0
var _searched := 0
var _from := Vector3.INF
var _flames: MultiMesh
var _others: MultiMesh
var _robes: ShaderMaterial
var _torch := -1.0
var _spill := 1.0
var _dimmed := false
var _clock := 0.0


func setup(p_cave: CaveField, p_out: Acoustics, p_rite: Litany, p_observer: Observer, p_order: Order) -> void:
	order = p_order
	cave = p_cave
	out = p_out
	rite = p_rite
	observer = p_observer
	_lay_way()
	count = int(length / APART)
	_robes = Tissue.material("robe")
	_robes.set_shader_parameter("dark", order.cloth)
	_robes.set_shader_parameter("worn", order.worn)
	_robes.set_shader_parameter("walking", 2.0)
	if order.end == End.DARK:
		_robes.set_shader_parameter("gloom", Vector2(at(edge - 9.0).z, at(edge - 1.0).z))
	var body := MeshForge.pilgrim(true)
	_near = _many(MeshForge.pilgrim(true, true), _robes)
	_far = _many(body if Quality.lite() else MeshForge.far(body), _robes)
	_small = _many(MeshForge.one_of_many(), _robes) if Quality.lite() else null
	var card := QuadMesh.new()
	card.size = Vector2(0.24, 0.24)
	card.center_offset = Vector3(0, 0.11, 0)
	var flame := ShaderMaterial.new()
	flame.shader = load("res://shaders/flame.gdshader")
	flame.set_shader_parameter("core", order.core)
	flame.set_shader_parameter("halo_colour", order.halo)
	flame.set_shader_parameter("walking", 2.0)
	_flames = _many(order.burden if order.burden else card, order.paint if order.burden else flame)
	if order.other:
		_others = _many(order.other, order.paint)
	_walk(0.0)


## Has to be given somewhere to come from, by whoever has a stage.
func open_wall(stage: Stage) -> void:
	sight = stage.sight
	womb = Womb.make(stage, self, at(0.0) + Vector3.UP * 0.62, ahead(0.3))


func _many(mesh: Mesh, m: Material) -> MultiMesh:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	# Which of them it is. Their places in the list change with who is in view.
	mm.use_custom_data = m == _robes or not order.burden
	mm.mesh = mesh
	mm.instance_count = count
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if Quality.lite() else GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	mi.custom_aabb = AABB(cave.layout.bounds)
	add_child(mi)
	return mm


# --- The way ----------------------------------------------------------------------------

## The queue: down the middle of the tunnels from the shaft to the edge.
static func queue(l: CaveLayout) -> Order:
	var o := Order.new()
	o.born = true
	o.corners = PackedVector3Array([l.at("shaft") + Vector3(-3.6, 0, 2.6), l.at("shaft") + Vector3(0.6, 0, -1.0)])
	for q: Array in [["shaft", "gut"], ["gut", "vigil"]]:
		o.corners.append(l.at(q[0]).lerp(l.at(q[1]), 0.12))
		o.corners.append(l.at(q[0]).lerp(l.at(q[1]), 0.86))
	# The passage keeps its own level to the last step.
	var t := l.tunnels[l.links[l.find("abyss")][0]]
	o.corners.append(l.at("vigil"))
	o.corners.append(t.from.lerp(t.to, 0.12))
	o.corners.append(t.to + (t.from - t.to).normalized() * 5.0)
	o.gate = t.from + (t.to - t.from).normalized() * (l.rooms[l.find("vigil")].radius + 0.2)
	o.aside = l.at("niche")
	return o


## Off the platform of the hoist, or out of the hole in the side of the loft.
## Something has to go down for the rest to come up.
static func ledge(l: CaveLayout) -> Order:
	var o := Order.new()
	o.born = true
	if l.find("loft") >= 0:
		var c := l.at("loft")
		var way := l.tunnels[l.links[l.find("loft")][1]]
		var on := (way.to - way.from).normalized()
		o.corners = PackedVector3Array([c + Vector3(-2.8, 0, -0.6), c + Vector3(-2.2, 0, 2.2), c + Vector3(0.6, 0, 2.4)])
		o.gate = o.corners[0]
		for k in 5:
			o.corners.append(way.from + on * (5.0 + k * 4.0))
	else:
		var p := CaveLayout.PIT + Vector3.UP * 1.2
		o.corners = PackedVector3Array([p + Vector3(8.2, 0, 1.4), p + Vector3(6.2, 0, 3.6), p + Vector3(1.6, 0, 5.4), p + Vector3(0, 0, 4.4), p + Vector3(0, 0, 3.0), p + Vector3(0, 0, -1.2)])
		o.gate = o.corners[2]
		o.cloth = Color(0.028, 0.048, 0.125)
		o.worn = Color(0.065, 0.090, 0.150)
	o.end = End.FALL
	o.smooth = 2
	return o


## Round the fire and in.
static func spiral(centre: Vector3) -> Order:
	var o := Order.new()
	o.born = true
	for k in 45:
		var t := k / 44.0
		var a := t * TAU * 1.75
		o.corners.append(centre + Vector3(cos(a), 0, sin(a)) * lerpf(5.6, 0.4, t))
	o.gate = o.corners[8]
	o.end = End.FIRE
	o.cloth = Color(0.085, 0.030, 0.018)
	o.worn = Color(0.120, 0.080, 0.035)
	o.core = Color(1.0, 0.62, 0.22)
	o.halo = Color(1.0, 0.45, 0.14)
	o.smooth = 0
	return o


## Along the floor from corner to corner, and the corners rounded.
func _lay_way() -> void:
	var corners := order.corners
	if order.born:
		# From inside the rock behind the first of them.
		var on := ((corners[1] - corners[0]) * Vector3(1, 0, 1)).normalized()
		corners.insert(0, corners[0] - on * (cave.trace(corners[0], -on, 12.0) - 0.15))
	for _k in order.smooth:
		var round := PackedVector3Array([corners[0]])
		for i in corners.size() - 1:
			round.append(corners[i].lerp(corners[i + 1], 0.25))
			round.append(corners[i].lerp(corners[i + 1], 0.75))
		round.append(corners[-1])
		corners = round
	var run := 0.0
	var next := 0.0
	for i in corners.size() - 1:
		var span := corners[i].distance_to(corners[i + 1])
		while next <= run + span:
			var p := corners[i].lerp(corners[i + 1], (next - run) / maxf(span, 0.001))
			way.append(p + Vector3.DOWN * cave.trace(p, Vector3.DOWN, 4.0))
			next += FINE
		run += span
	# Nobody's feet notice every bump.
	for _k in 2:
		var level := way.duplicate()
		for i in range(1, way.size() - 1):
			level[i].y = (way[i - 1].y + way[i].y + way[i + 1].y) / 3.0
		way = level
	length = (way.size() - 1) * FINE
	edge = length
	gate = nearest(order.gate)
	_aside = nearest(order.aside, gate) if order.aside != Vector3.INF else INF
	if order.stop != Vector3.INF:
		edge = nearest(order.stop, gate)
		return
	for i in range(int(gate / FINE), way.size() - 3):
		if way[i + 2].y < way[i].y - 0.35:
			edge = i * FINE
			break


## The floor this many metres along.
func at(s: float) -> Vector3:
	var f := clampf(s / FINE, 0.0, way.size() - 1.001)
	return way[int(f)].lerp(way[int(f) + 1], f - int(f))


func ahead(s: float) -> Vector3:
	var d := at(s + 0.6) - at(s - 0.6)
	d.y = 0.0
	return d.normalized()


## How far along the nearest place on the way to p is.
func nearest(p: Vector3, from := 0.0, to := INF) -> float:
	var best := INF
	var found := from
	for i in range(maxi(int(from / FINE), 0), mini(way.size(), int(minf(to, 9999.0) / FINE) + 1)):
		var d := Vector2(way[i].x - p.x, way[i].z - p.z).length_squared() + pow(clampf(absf(way[i].y - p.y) - 2.0, 0.0, 9.0), 2.0)
		if d < best:
			best = d
			found = i * FINE
	return found


## Where number i has got to.
func whereabouts(i: int) -> float:
	return fposmod(_place - i * APART, count * APART)


# --- Walking ----------------------------------------------------------------------------

## Together, on the beat: the foot goes forward, comes down, and waits.
func _walk(time: float) -> void:
	var beats := time / Litany.BEAT
	var part := beats - floorf(beats)
	var moved := smoothstep(0.0, 0.62, part)
	_place = (floorf(beats) + moved) * STEP
	_even = (beats + 0.19) * STEP
	if int(beats) != _beat:
		_beat = int(beats)
		_tread()
	# Where they stand is worked out once for every picture, however many steps
	# of the clock went into it.
	if _posed == Engine.get_process_frames() and Engine.is_in_physics_frame():
		return
	_posed = Engine.get_process_frames()
	var eye := out.ear
	var near := 0
	var far := 0
	var small := 0
	var lit := 0
	var odd := 0
	var side := 1.0 if _beat % 2 else -1.0
	if womb:
		# Wide for the shoulders, and it closes on the hem.
		var out_by := fposmod(_place, APART)
		womb.strain(smoothstep(0.0, 0.55, out_by) * smoothstep(APART, 0.95, out_by))
	for i in count:
		var s := whereabouts(i)
		var p := at(s)
		var d := p.distance_to(eye)
		if d > FAR or sight and not sight.shows(p, 2.5 + d * 0.15):
			continue
		if inside or _gap > 0.0:
			s -= _gap * APART * float(_is_behind(s))
		if s < 0.0:
			continue
		if order.end == End.FIRE and s > edge - 0.6:
			continue
		p = at(s)
		# No two of them are quite together, or quite upright.
		var late := fposmod(i * 0.618, 1.0)
		var lift := sin(PI * clampf(part * 1.55 - late * 0.12, 0.0, 1.0))
		var f := ahead(s)
		if watching > 0.0:
			f = f.slerp(((observer.feet() - p) * Vector3(1, 0, 1)).normalized(), watching) if s > CRAWL else f
		var b := Basis(Vector3.UP, atan2(f.x, f.z) + sin(i * 2.4) * 0.05)
		b = b * Basis(Vector3.BACK, side * lift * 0.045 + sin(i * 1.7) * 0.015) * Basis(Vector3.RIGHT, 0.03 + 0.03 * lift)
		p += b.x * sin(i * 3.1) * 0.07 + Vector3.UP * lift * 0.025
		var beyond := s - (edge - 0.3) if order.end != End.HEAP else -1.0
		if beyond > 0.0:
			# There is no floor there. It makes no difference to them.
			p = at(edge - 0.3) + f * beyond + Vector3.DOWN * beyond * beyond * 3.0
		var up := smoothstep(1.7, CRAWL, s) if womb else 1.0
		if up < 1.0:
			# On their hands and knees until there is room to stand.
			var reach := sin(PI * part) * (1.0 - up)
			b = b * Basis(Vector3.RIGHT, 1.32 * (1.0 - up)) * Basis(Vector3.BACK, side * 0.16 * reach)
			p += f * -0.55 * (1.0 - up) + Vector3.UP * (0.26 * (1.0 - up) + 0.34 * smoothstep(2.1, 1.3, s) + 0.05 * reach)
		b = b.scaled(Vector3.ONE * (0.94 + 0.12 * late))
		if d < CLOSE:
			_near.set_instance_transform(near, Transform3D(b, p))
			_near.set_instance_custom_data(near, Color(late, 0, 0))
			near += 1
		elif _small and d > SMALL:
			_small.set_instance_transform(small, Transform3D(b, p))
			_small.set_instance_custom_data(small, Color(late, 0, 0))
			small += 1
		else:
			_far.set_instance_transform(far, Transform3D(b, p))
			_far.set_instance_custom_data(far, Color(late, 0, 0))
			far += 1
		var left := clampf((edge - SNUFF - s + 0.3) / 0.3, 0.0, 1.0) if order.end == End.DARK else 1.0 - clampf(beyond * 2.0, 0.0, 1.0)
		if order.burden:
			# Held in front, in both hands, looking the way they are going.
			if s < edge:
				if order.other and i % 3 == 2:
					_others.set_instance_transform(odd, Transform3D(b, p))
					odd += 1
				else:
					_flames.set_instance_transform(lit, Transform3D(b, p))
					lit += 1
		elif left > 0.0:
			left *= lerpf(0.55, 1.0, up)
			_flames.set_instance_transform(lit, Transform3D(Basis.IDENTITY.scaled(Vector3.ONE * left), p + b * Vector3(0.0, 1.30, 0.36)))
			_flames.set_instance_custom_data(lit, Color(late, 0, 0))
			lit += 1
	_near.visible_instance_count = near
	_far.visible_instance_count = far
	if _small:
		_small.visible_instance_count = small
	_flames.visible_instance_count = lit
	if _others:
		_others.visible_instance_count = odd


## Those you can make out one by one, coming down.
func _tread() -> void:
	if out.ear.distance_to(rite.at) > 18.0 or rite.over:
		return
	var s := nearest(out.ear)
	for k: float in [-APART, APART, APART * 2.0]:
		var q := s + k + randf() * 0.4
		if q > 1.0 and q < edge - 1.0:
			out.play("boot", at(q), -15.0, randf_range(0.65, 0.85))
	var last := at(edge - SNUFF)
	if order.end == End.DARK and out.ear.distance_to(last) < 14.0 and _beat % 2 == 0:
		out.play("sigh", last + Vector3.UP * 1.3, -24.0, 0.9)


func _is_behind(s: float) -> bool:
	return _slot >= 0 and s < whereabouts(_slot) - 0.1


## Which of them is next in front of somebody at s.
func _in_front_of(s: float) -> int:
	return posmod(int(floorf((_place - s) / APART)), count)


## Where you are supposed to be.
func your_place() -> float:
	return whereabouts(_slot) - APART


# --- You ---------------------------------------------------------------------------------

## leads: this is the one that is being sung for.
func tick(dt: float, leads := true, time := -1.0) -> void:
	_clock += dt
	var eye := observer.camera.global_position
	# The whole length of it is searched now and then. In between it is a step
	# or two from where it was.
	_searched -= 1
	if inside:
		_nearest = nearest(eye, _you - 3.0, _you + 4.0)
	elif _searched <= 0 or eye.distance_squared_to(_from) > 1.0:
		_searched = 10
		_from = eye
		_nearest = nearest(eye)
	elif _nearest_far < FAR:
		_nearest = nearest(eye, _nearest - 2.0, _nearest + 2.0)
	_nearest_far = eye.distance_to(at(_nearest))
	if not inside and _nearest_far > FAR:
		_near.visible_instance_count = 0
		_far.visible_instance_count = 0
		if _small:
			_small.visible_instance_count = 0
		_flames.visible_instance_count = 0
		if _others:
			_others.visible_instance_count = 0
		return
	var now := time if time >= 0.0 else (_clock if own_time else rite.clock())
	if watching > 0.0:
		_late = ceilf((now - _stopped) / (Litany.BEAT * 2.0)) * Litany.BEAT * 2.0
	else:
		# They go on from the same foot, and still on the beat.
		_stopped = maxf(_stopped, now - _late)
	_walk(_stopped)
	var s := _nearest
	var off := Vector2(at(s).x - eye.x, at(s).z - eye.z).length()
	if leads:
		rite.at = at(s) + Vector3.UP * 1.4
	_left += dt
	if done:
		return
	if inside:
		_you = s
		_hold(dt, s, off)
	else:
		_gap = move_toward(_gap, 0.0, dt * 0.5)
		if _gap <= 0.0:
			_slot = -1
		if leads:
			rite.along = move_toward(rite.along, 0.0, dt * 0.4)
		dark = move_toward(dark, 0.0, dt * 0.5)
		_brush(dt, s)
		if s > gate + 1.2 and s < edge and off < 1.3 and _left > 1.5 and absf(at(s).y + 1.6 - eye.y) < 1.5:
			_slot = _in_front_of(s)
			_you = s
			inside = true
			joined.emit()
	_dim()


## How far off the nearest of them could be, as the crow flies.
func away(p: Vector3) -> float:
	return at(nearest(p)).distance_to(p)


## You go at the pace of the one in front. If you stop, there is the one behind.
func _hold(dt: float, s: float, off: float) -> void:
	_gap = move_toward(_gap, 1.0, dt * 0.45)
	var place := your_place()
	if off > 1.15 and absf(s - _aside) < 3.0:
		# Out of it, into the side of the passage. Nobody turns to look.
		inside = false
		_left = 0.0
		if rite.ending >= 0.0:
			rite.relent()
		released.emit()
		return
	# They go by steps. You are walked at the pace that comes to.
	place += _even - _place
	var walk := ahead(s) * clampf(STEP / Litany.BEAT + (place - s) * 0.9, 0.0, 1.9)
	# There is only one way to be standing in a line this narrow.
	var across := at(s) - observer.feet()
	across.y = 0.0
	if _aside == INF or s > _aside + 4.0:
		walk += (across * 1.4).limit_length(0.8)
	observer.led = walk
	rite.along = clampf((s - gate) / (edge - gate), 0.0, 1.0)
	if order.end == End.DARK:
		dark = maxf(dark, smoothstep(edge - 24.0, edge - SNUFF, s))
	if s > edge - Litany.END / Litany.BEAT * STEP:
		rite.climb()
	if s >= edge - 0.8 or rite.over:
		done = true
		gone.emit()


## Your own light is no better than theirs.
func _dim() -> void:
	if dark <= 0.0 and not _dimmed:
		return
	if not _dimmed:
		_torch = observer.torch.light_energy
		_spill = observer.spill.light_energy
	_dimmed = dark > 0.0
	var fails := 1.0 - dark
	if dark > 0.1 and dark < 0.9 and fposmod(_clock * 7.3, 1.0) < dark * 0.4:
		fails *= 0.35
	observer.torch.light_energy = _torch * fails
	observer.spill.light_energy = _spill * fails


## They do not step aside for anyone. You find yourself going round them.
func _brush(dt: float, s: float) -> void:
	if s > gate + 1.2:
		return
	var me := observer.feet()
	for k in 2:
		var i := posmod(_in_front_of(s) + k, count)
		var p := at(whereabouts(i))
		var from := me - p
		var level := absf(from.y)
		from.y = 0.0
		if level < 1.5 and from.length() < 0.6:
			var aside := ahead(s).cross(Vector3.UP)
			aside *= signf(from.dot(aside) + 0.001)
			observer.carry(aside * (0.6 - from.length()) * minf(dt * 9.0, 1.0))


## Let go of whoever is in it, for when they are put somewhere else.
func forget() -> void:
	inside = false
	done = false
	_slot = -1
	_gap = 0.0
	dark = 0.0
	_left = 0.0
	rite.along = 0.0
	rite.relent()
	_dim()
