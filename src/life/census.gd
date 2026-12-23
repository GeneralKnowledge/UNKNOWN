class_name Census
extends Node
## Who lives in the cave. Everybody in it is somebody: once one has been seen
## it is written down, and from then on that body, with that history, is the
## one that is met. Specimens released from the laboratory live here too.
##
##   grow(census.identify(CreatureConfig.long_one(), "the long one"), at)
##   census.watch(creature)
##   census.tick(dt)

const NEAR := 45.0              ## closer than this, it exists
const FAR := 70.0               ## further than this, it is only on record
const CLEAR := 14.0             ## seen well enough to know it again
const AT_ONCE := 3              ## released specimens grown at the same time
const AGAIN := 180.0            ## seconds before it counts as another meeting

signal met(o: Organism, before: int)

var stage: Stage
var allowed := true             ## false: nobody comes out
var _watched: Array[Creature] = []
var _last := {}                 ## id -> when it was last written down
var _homes := {}                ## id -> where it is, or was
var _out := {}                  ## id -> Creature, for those released
var _clock := 0.0
var _look := 0.0


func setup(p_stage: Stage) -> void:
	stage = p_stage
	Catalogue.open()
	for o: Organism in Catalogue.residents():
		_settle(o)


## The same creature as last time, if there was a last time. `key` names a
## place in the life of the cave, such as "the long one" or "warden of ribs".
static func identify(cfg: CreatureConfig, key: String) -> CreatureConfig:
	var o := Catalogue.find(key)
	if o:
		return o.express()
	cfg.organism_id = key
	return cfg


func watch(c: Creature) -> void:
	_watched.append(c)


## Where it was last seen, or somewhere with room for it.
func _settle(o: Organism) -> void:
	var l := stage.cave.layout
	var rooms := l.rooms.filter(func(r: CaveLayout.Room) -> bool: return r.name == o.place and not r.high)
	if rooms.is_empty():
		var wide: float = o.genes.get("body_size", 1.0) * 1.6 + 2.0
		rooms = l.rooms.filter(func(r: CaveLayout.Room) -> bool:
			return not r.high and r.radius > wide and r.radius < 20.0 and r.name not in ["camp", "mouth", "hall", "maw"])
	if rooms.is_empty():
		return
	var home: CaveLayout.Room = rooms[posmod(hash(o.id), rooms.size())]
	o.place = home.name
	_homes[o.id] = home.stand + Vector3.UP * 0.6


func tick(dt: float) -> void:
	_clock += dt
	_look -= dt
	if _look > 0.0:
		return
	_look = 0.5
	var eye := stage.observer.camera.global_position
	_come_and_go(eye)
	_watched = _watched.filter(func(c: Creature) -> bool: return is_instance_valid(c) and not c.is_queued_for_deletion())
	for c in _watched:
		if c.visible and _clock - _last.get(c.cfg.organism_id, -INF) > AGAIN and _seen(c, eye):
			var here := stage.cave.layout.locate(c.centre())
			var o := Catalogue.witness(c.cfg, stage.cave.layout.rooms[here.room].name if here.room >= 0 else "a passage")
			_last[o.id] = _clock
			met.emit(o, o.sightings.size() - 1)


func _seen(c: Creature, eye: Vector3) -> bool:
	var at := c.centre()
	var d := c.distance_to(eye)
	return d < CLEAR and stage.observer.camera.is_position_in_frustum(at) and stage.cave.sees(eye, at)


## Released specimens are grown when somebody is near enough to run into them,
## out of sight, and put away again when nobody is.
func _come_and_go(eye: Vector3) -> void:
	for id: String in _out.keys():
		var c: Creature = _out[id]
		_homes[id] = c.centre()
		if not allowed or c.distance_to(eye) > FAR:
			var o := Catalogue.find(id)
			var here := stage.cave.layout.locate(c.centre())
			if o and here.room >= 0:
				o.place = stage.cave.layout.rooms[here.room].name
			stage.ungrow(c)
			_out.erase(id)
	if not allowed or _out.size() >= AT_ONCE:
		return
	for id: String in _homes:
		if _out.has(id):
			continue
		var at: Vector3 = _homes[id]
		var d := at.distance_to(eye)
		if d < NEAR and d > 12.0 and not stage.cave.sees(eye, at):
			var o := Catalogue.find(id)
			if o == null:
				continue
			var c := stage.grow(o.express(), at)
			if c is BurrowPlan:
				(c as BurrowPlan).enter_at(at + Vector3.DOWN * (stage.cave.trace(at, Vector3.DOWN, 4.0) - 0.25), Vector3.UP)
			c.mind.release()
			_out[id] = c
			watch(c)
			return


func out() -> Array:
	return _out.values()
