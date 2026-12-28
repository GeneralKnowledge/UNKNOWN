class_name Director
extends Node
## Decides what is near, never what it does when it gets there.
##
## The rule is that the player should meet each of them by ear first. They all
## have somewhere to be, because they can hear the singing too, and their ways
## cross the player's. Noise and light turn a passer-by into something else.

enum Part { LONG, CRAWLER, MASS, CHOIR, ATTEMPT }

var stage: Descent
var cast := {}                ## Part -> Creature
var dread := 0.0
var _route := {}              ## Part -> rooms still to visit, or points
var _angry := {}              ## Part -> seconds it goes on hunting
var seated := false            ## they are all somewhere, looking at something
var _curious := {}             ## Part -> it has come to see who you are
var _cues := {}
var _think := 0.0


func setup(p_stage: Descent) -> void:
	stage = p_stage
	var l := stage.cave.layout
	_enter(Part.CHOIR, CreatureConfig.choir(), l.at("nest") + Vector3(5.5, 0.4, -1.5) if stage.deep else l.at("cathedral") + Vector3(11.5, 0.4, 5.5))
	_enter(Part.LONG, CreatureConfig.long_one(), l.at("gut"))
	_enter(Part.CRAWLER, CreatureConfig.ceiling_crawler(), l.at("station" if stage.deep else "shaft") + Vector3(-1, 1, 1))
	_enter(Part.MASS, CreatureConfig.amalgamation(), l.at("maw"))
	_enter(Part.ATTEMPT, CreatureConfig.attempt(), l.at("shaft"))
	for p: int in [Part.LONG, Part.CRAWLER, Part.MASS, Part.ATTEMPT]:
		cast[p].mind.command(cast[p].centre())


func _enter(part: Part, cfg: CreatureConfig, at: Vector3) -> void:
	# The one that was here last time, if anyone has seen it.
	cast[part] = stage.grow(Census.identify(cfg, "the %s" % Part.keys()[part].to_lower()), at)
	_angry[part] = 0.0
	_route[part] = []


## Something happens once, the first time the player is in a place.
func _once(cue: String) -> bool:
	if _cues.has(cue):
		return false
	_cues[cue] = true
	return true


func send(part: Part, rooms: Array) -> void:
	_route[part] = rooms.duplicate()
	_next(part)


func _next(part: Part) -> void:
	if _route[part].is_empty():
		return
	var c: Creature = cast[part]
	var to: Variant = _route[part].pop_front()
	c.mind.command(to if to is Vector3 else stage.cave.layout.at(to))
	c.nav.invalidate()


## Is this one that ends things, if it gets hold of you?
func takes(c: Creature) -> bool:
	return c != cast[Part.ATTEMPT]


func enter_room(room: String) -> void:
	match room:
		"kink":
			if _once(room):
				stage.ambience.something()
				stage.debris.fall(stage.cave.layout.at("cathedral") + Vector3(-14, 9, 4), 0.8)
		"cathedral":
			if _once(room):
				# It goes across the far side, on its way to the singing.
				send(Part.LONG, ["cathedral", "nest", "maw"] if stage.deep else ["cathedral", "gut", "maw"])
				send(Part.CRAWLER, ["cathedral"])
				send(Part.ATTEMPT, ["cathedral"])
		"station":
			if _once(room):
				send(Part.CRAWLER, ["station"])
		"nest", "gut":
			# It is in the next passage, whichever way the player came.
			if _once("deep"):
				send(Part.MASS, [room, "cathedral", "nest", "maw"] if stage.deep else ["gut", "maw"])


func tick(dt: float) -> void:
	var eye := stage.observer.camera.global_position
	var near := INF
	_think -= dt
	for part: int in cast:
		var c: Creature = cast[part]
		var d := c.distance_to(eye)
		c.visible = d < (48.0 if stage.lite else 75.0) and not stage.finale
		if not c.visible:
			continue
		if seated and part != Part.LONG:
			continue
		if part != Part.ATTEMPT and part != Part.CHOIR:
			near = minf(near, d)
		_angry[part] -= dt
		if part == Part.CHOIR:
			continue
		if _angry[part] > 0.0:
			continue
		if not c.mind.frozen_goal or _curious.erase(part):
			# Lost interest. Back to the pilgrimage.
			send(part, (["maw", "gut", "cathedral", "nest", "maw"] if stage.deep else ["maw", "gut", "cathedral", "gut", "maw"]) if part != Part.CRAWLER else [["cathedral", "station" if stage.deep else "shaft", "nest" if stage.deep else "gut", "gut"].pick_random()])
		elif c.centre().distance_to(c.mind.goal) < 5.0 or part == Part.LONG and (c as SpinePlan).p[(c as SpinePlan).lead()].distance_to(c.mind.goal) < 5.0:
			# Whichever end is in front. And then back for the next load.
			if _route[part].is_empty() and part == Part.LONG and not stage.deep:
				send(part, ["cathedral", "gut", "maw", "gut"])
			else:
				_next(part)
		if _think <= 0.0 and _provoked(part, c, d, eye):
			if stage.deep:
				_angry[part] = 16.0
				c.mind.release()
			else:
				# It only comes to see who it is, and stops short.
				_angry[part] = 9.0
				_curious[part] = true
				var off := (c.centre() - eye) * Vector3(1, 0, 1)
				c.mind.command(eye + off.normalized() * 3.4)
				c.nav.invalidate()
			c.mind.attention = eye
	if _think <= 0.0:
		_think = 0.3
	dread = lerpf(dread, clampf(1.25 - near / 24.0, 0.0, 1.0), 1.0 - exp(-0.8 * dt))


func _provoked(part: int, c: Creature, d: float, eye: Vector3) -> bool:
	if not stage.deep and part != Part.ATTEMPT:
		return false          # it has work to do
	if part == Part.ATTEMPT:
		# It only wants to see how it is done.
		return d < 14.0 and stage.cave.sees(c.eye(), eye)
	var loud := 0.0
	for n in Senses.noises:
		loud = maxf(loud, n.loudness)
	var hears := d < loud * 0.5 * c.cfg.hearing
	var lit := Senses.light_at(c.eye(), stage.cave) > 0.25 and d < 14.0
	return (hears or lit or d < 2.2) and stage.cave.sees(c.eye(), eye)


## Nobody has been anywhere yet.
func start_over() -> void:
	_cues.clear()
	dread = 0.0
	calm()


## It has had its turn. Put everyone back where they are not in the way.
func calm() -> void:
	seated = false
	_curious.clear()
	for part: int in cast:
		_angry[part] = 0.0
	for c: Creature in cast.values():
		if c.cfg.plan != CreatureConfig.Plan.GRAFT:
			c.mind.command(stage.cave.layout.at("gut"))
			c.nav.invalidate()
