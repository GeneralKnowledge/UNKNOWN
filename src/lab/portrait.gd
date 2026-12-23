class_name Portrait
extends SubViewport
## Grows somebody in a room of their own for long enough to take a picture.
## The body is the real one, so the picture is what it looks like standing.

const SIZE := Vector2i(320, 240)

signal taken(o: Organism, picture: Texture2D)

static var album := {}         ## id -> Texture2D

var cave: CaveField
var _queue: Array[Organism] = []
var _busy := false
var _camera := Camera3D.new()


func _ready() -> void:
	size = SIZE
	own_world_3d = true
	render_target_update_mode = SubViewport.UPDATE_DISABLED
	msaa_3d = Viewport.MSAA_4X
	cave = Trials.ground("walk")
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.085, 0.080, 0.076)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.62, 0.66, 0.72)
	env.ambient_light_energy = 0.8
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	for l: Array in [[Vector3(-0.9, -0.8, -0.7), 2.4, Color(1.0, 0.95, 0.88)], [Vector3(0.9, -0.3, 0.8), 1.3, Color(0.65, 0.78, 1.0)]]:
		var sun := DirectionalLight3D.new()
		sun.light_energy = l[1]
		sun.light_color = l[2]
		add_child(sun)
		sun.look_at_from_position(Vector3.ZERO, l[0])
	_camera.fov = 32.0
	add_child(_camera)
	_camera.make_current()


func ask(o: Organism, first := false) -> void:
	if album.has(o.id):
		taken.emit(o, album[o.id])
	elif o not in _queue:
		if first:
			_queue.push_front(o)
		else:
			_queue.append(o)


func forget_queue() -> void:
	_queue.clear()


func _process(_dt: float) -> void:
	if _busy or _queue.is_empty():
		return
	_busy = true
	var o: Organism = _queue.pop_front()
	var c := Creature.spawn(o.express(), cave, Vector3(-9, 1, 0))
	add_child(c)
	c.mind.command(c.centre())
	for _i in 45:
		c.advance(1.0 / 60.0)
	c.mind.attention = c.centre() + Vector3(4, 2, 5)
	for _i in 6:
		c.present()
	var box := measure(c)
	var middle := box.get_center()
	var away := box.size.length() * 0.5 / tan(deg_to_rad(_camera.fov * 0.5)) * 0.80
	_camera.look_at_from_position(middle + Vector3(0.62, 0.42, 0.70).normalized() * away, middle)
	render_target_update_mode = SubViewport.UPDATE_ONCE
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	album[o.id] = ImageTexture.create_from_image(get_texture().get_image())
	c.queue_free()
	_busy = false
	taken.emit(o, album[o.id])


## The space a body takes up, limbs and all.
static func measure(c: Creature) -> AABB:
	var pose := Bones.read(c)
	var box := AABB(c.centre(), Vector3.ZERO)
	for set: Array in [pose.limbs, pose.trunks]:
		for line: PackedVector3Array in set:
			for q in line:
				if q.is_finite():
					box = box.expand(q)
	var around: float = c.cfg.body_size * {CreatureConfig.Plan.MASS: 1.15, CreatureConfig.Plan.GRAFT: 1.2, CreatureConfig.Plan.HUB: 0.8}.get(c.cfg.plan, 0.0)
	return box.merge(AABB(c.centre() - Vector3.ONE * around, Vector3.ONE * around * 2.0)).grow(0.06)
