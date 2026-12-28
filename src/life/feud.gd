class_name Feud
extends Node
## Two kinds of thing live down here, and one of them was never a person.
##
## They do not agree about whose cave it is. When they meet they fight, wherever
## that is and whoever is watching, and neither of them has any interest in you.
## The beasts that die are not the beasts that come next.

const LAIR: Array[String] = ["vigil", "ford", "cathedral", "nest"]
const LONGEST := 42.0         ## seconds of it, and then they have had enough

var stage: Descent
var beasts: Array[BeastPlan] = []
var foe: Creature             ## which of the others is in it, while there is a fight
var part := -1
var bouts := 0                ## how many fights there have been
var bites := 0
var blows := 0
var deaths := 0
var lent := false             ## somebody else is telling them what to do
var _where := Vector3.ZERO
var _t := 0.0
var _met := false
var _climbs := true
var _met_for := 0.0
var _wounds := 0.0            ## what the other one has taken
var _wait := {}               ## beast -> seconds until it may spring
var _struck := {}             ## beast -> it has been answered for this bite
var _side := {}
var _idle := {}
var _think := 0.0
var _roar_in := 0.0
var _rng := RandomNumberGenerator.new()


func setup(p_stage: Descent) -> void:
	stage = p_stage
	_rng.randomize()
	for i in 2 if stage.lite else 3:
		_come(i)


func _come(i: int) -> void:
	var kinds: Array[int] = [BeastForge.Kind.HOUND, BeastForge.Kind.DRAKE, BeastForge.Kind.CREEPER, BeastForge.Kind.STAG]
	for b in beasts:
		kinds.erase(int(b.forge.genes.kind))
	var eye := stage.observer.camera.global_position if stage.observer else Vector3.INF
	var room := LAIR[i % LAIR.size()]
	for r in LAIR:
		if stage.cave.layout.at(r).distance_to(eye) > stage.cave.layout.at(room).distance_to(eye):
			room = r
	if stage.playing:
		i = _rng.randi() % 3
	else:
		room = LAIR[i % LAIR.size()]
	var at := stage.cave.layout.at(room) + Vector3(1.4 * i - 1.4, 0, 0.8 * i)
	var b := stage.grow(CreatureConfig.beast(_rng.randi() & 0xffffff, kinds[_rng.randi() % kinds.size()]), at) as BeastPlan
	b.landed.connect(_on_landed.bind(b))
	b.mind.command(b.pos)
	beasts.append(b)
	_wait[b] = _rng.randf_range(0.2, 1.5)
	_side[b] = 1.0 if beasts.size() % 2 else -1.0
	_idle[b] = _rng.randf_range(2.0, 9.0)


## As many as there ought to be, and all of them alive.
func fill() -> void:
	for b: BeastPlan in beasts.duplicate():
		if b.act == BeastPlan.Do.DEAD:
			_go(b)
	while beasts.size() < (2 if stage.lite else 3):
		_come(0)


func _go(b: BeastPlan) -> void:
	stage.ungrow(b)
	beasts.erase(b)
	for d: Dictionary in [_wait, _side, _idle, _struck]:
		d.erase(b)


func on() -> bool:
	return foe != null


## Is this one of the beasts?
func owns(c: Creature) -> bool:
	return c is BeastPlan


## They are going to meet, there.
func meet(p_part: int, at: Vector3) -> void:
	if on() or lent:
		return
	part = p_part
	foe = stage.director.cast[part]
	_where = at
	_t = 0.0
	_wounds = 0.0
	_roar_in = 0.0
	bouts += 1
	_met_for = 0.0
	if foe.distance_to(at) > 26.0:
		var q := _out_of_sight(at, ["gut", "maw", "nest", "station"])
		foe.place(q + Vector3.DOWN * maxf(stage.cave.trace(q, Vector3.DOWN, 5.0) - 0.25, 0.0))
	# It has come down to deal with this.
	_climbs = foe.nav.climbs
	foe.nav.climbs = false
	foe.mind.climbs = false
	foe.busy = true
	foe.mind.command(at)
	foe.nav.invalidate()
	for b in beasts:
		if b.act != BeastPlan.Do.DEAD:
			b.set_act(BeastPlan.Do.ROAM)
			b.busy = true
			b.target = Vector3.INF
			if b.pos.distance_to(at) > 20.0:
				b.place(_out_of_sight(at, ["shaft", "vigil", "ford", "kink"]) + Vector3(_rng.randf_range(-0.8, 0.8), 0.3, _rng.randf_range(-0.8, 0.8)))
			b.mind.command(at + Vector3(_rng.randf_range(-2, 2), 0, _rng.randf_range(-2, 2)))
			b.nav.invalidate()


## On the way there from one of these, where nobody can see it start.
func _out_of_sight(at: Vector3, from: Array[String]) -> Vector3:
	var eye := stage.observer.camera.global_position
	var l := stage.cave.layout
	var best := l.at(from[0])
	var least := INF
	for r in from:
		var way := l.route(at, l.at(r)).points
		way.insert(0, at)
		way.append(l.at(r))
		var gone := 0.0
		for i in range(1, way.size()):
			var steps := maxi(int(way[i].distance_to(way[i - 1]) / 1.5), 1)
			for j in steps:
				var q := way[i - 1].lerp(way[i], (j + 1.0) / steps)
				gone += way[i].distance_to(way[i - 1]) / steps
				if gone >= least:
					break
				if gone > 9.0 and q.distance_to(eye) > 11.0 and stage.cave.dist(q) > 1.45 and (foe.distance_to(q) > 9.0 or q.distance_to(at) > 26.0) and not stage.cave.sees(eye, q):
					best = q
					least = gone
					break
	return best


func _let_go() -> void:
	foe.busy = false
	foe.nav.climbs = _climbs
	foe.mind.climbs = _climbs


func part_them() -> void:
	if not on():
		return
	var was := part
	_let_go()
	foe = null
	part = -1
	for b in beasts:
		b.busy = false
		b.angry = 0.0
		b.keep_off = 0.0
		if b.act != BeastPlan.Do.DEAD:
			b.set_act(BeastPlan.Do.ROAM)
			b.target = Vector3.INF
			_wander(b)
	stage.director.send(was, ["nest", "maw", "gut"])


func start_over() -> void:
	if foe:
		_let_go()
	foe = null
	part = -1
	lent = false
	for b in beasts.duplicate():
		_go(b)
	for i in 2 if stage.lite else 3:
		_come(i)


func tick(dt: float) -> void:
	var eye := stage.observer.camera.global_position
	for b in beasts:
		b.visible = b.distance_to(eye) < (48.0 if stage.lite else 75.0) and not stage.finale
	if lent:
		return
	_think -= dt
	if on():
		_fight(dt)
	else:
		_live(dt, eye)
	if _think <= 0.0:
		_think = 0.2


# --- Between times ------------------------------------------------------------------------

func _wander(b: BeastPlan) -> void:
	b.mind.command(stage.cave.layout.at(LAIR[_rng.randi() % LAIR.size()]) + Vector3(_rng.randf_range(-2, 2), 0, _rng.randf_range(-2, 2)))
	b.nav.invalidate()
	_idle[b] = _rng.randf_range(16.0, 34.0)


func _live(dt: float, eye: Vector3) -> void:
	for b: BeastPlan in beasts.duplicate():
		if b.act == BeastPlan.Do.DEAD:
			# It is there until nobody is looking.
			if b.act_t > 25.0 and b.centre().distance_to(eye) > 16.0 and not stage.cave.sees(eye, b.centre()):
				_go(b)
				_come(0)
			continue
		var d := b.distance_to(eye)
		_idle[b] -= dt
		if b.act == BeastPlan.Do.WATCH:
			b.target = eye
			if d < 2.4:
				# You are in its way. It would rather you were not.
				b.set_act(BeastPlan.Do.BACK_OFF, eye)
			elif b.act_t > 7.0:
				b.target = Vector3.INF
				b.set_act(BeastPlan.Do.ROAM)
				_wander(b)
				_idle[b] += 20.0
		elif b.act == BeastPlan.Do.ROAM:
			if _think <= 0.0 and d < 7.0 and _idle[b] < 30.0 and stage.cave.sees(b.eye(), eye):
				b.set_act(BeastPlan.Do.WATCH, eye)
				stage.acoustics.play("growl", b.eye(), -9.0, 0.8)
			elif _idle[b] <= 0.0:
				_wander(b)


# --- When they meet -----------------------------------------------------------------------

func _fight(dt: float) -> void:
	_t += dt
	_met_for += dt * float(_met)
	var middle := foe.centre()
	var up := 0
	_met = false
	_roar_in -= dt
	for b in beasts:
		if b.act == BeastPlan.Do.DEAD:
			continue
		up += 1
		var d := foe.distance_to(b.eye())
		if d > 15.0:
			if _think <= 0.0:
				b.angry = move_toward(b.angry, 0.5, 0.1)
				b.mind.command(_where if middle.distance_to(_where) > 14.0 else middle)
			continue
		_met = true
		b.angry = move_toward(b.angry, 1.0, dt * 1.4)
		_wait[b] -= dt
		var on_it := _nearest_of(b.eye())
		match b.act:
			BeastPlan.Do.HOLD:
				b.target = on_it
				# It has hold of the thing, and the thing has hands.
				if b.act_t > 1.1 and not _struck.get(b, false):
					_struck[b] = true
					_answer(b)
				elif b.act_t > 2.0:
					b.set_act(BeastPlan.Do.BACK_OFF, on_it)
			BeastPlan.Do.ROAM:
				b.target = on_it if d < 7.0 else Vector3.INF
				if d < 5.2 and _wait[b] <= 0.0 and stage.cave.sees(b.eye(), on_it):
					_struck[b] = false
					_wait[b] = _rng.randf_range(2.8, 5.6)
					b.set_act(BeastPlan.Do.SPRING, on_it)
					stage.acoustics.play("snarl", b.eye(), -1.0, _rng.randf_range(0.85, 1.1))
				elif _think <= 0.0:
					# Round it, not at it.
					var out := (b.pos - middle) * Vector3(1, 0, 1)
					out = out.normalized().rotated(Vector3.UP, 0.7 * float(_side[b])) * (3.6 + _reach())
					b.mind.command(middle + out)
			BeastPlan.Do.WATCH, BeastPlan.Do.LIE:
				b.set_act(BeastPlan.Do.ROAM)
	# They do not stand in one another.
	for i in beasts.size():
		for j in i:
			var by := (beasts[i].pos - beasts[j].pos) * Vector3(1, 0, 1)
			if by.length() < 1.5 and by.length() > 0.01 and beasts[i].act != BeastPlan.Do.DEAD and beasts[j].act != BeastPlan.Do.DEAD:
				by = by.normalized() * (1.5 - by.length()) * minf(dt * 3.0, 0.5)
				beasts[i].pos += by
				beasts[j].pos -= by
	if _met:
		if _roar_in <= 0.0:
			_roar_in = _rng.randf_range(5.0, 9.0)
			stage.acoustics.play("roar" if _rng.randf() < 0.5 else "snarl", _any().eye(), 1.0, _rng.randf_range(0.8, 1.05))
		if _think <= 0.0:
			# The other one does not run from animals.
			foe.mind.command(_any().centre())
			foe.mind.attention = _any().eye()
			foe.distress = maxf(foe.distress, 0.75)
	if _met_for > LONGEST or _t > 90.0 or up == 0 or _wounds > 2.6:
		if _wounds > 2.6 and up > 0:
			stage.acoustics.play("roar", _any().eye(), 3.0, 0.8)
		part_them()


func _any() -> BeastPlan:
	var best := beasts[0]
	for b in beasts:
		if b.act != BeastPlan.Do.DEAD and (best.act == BeastPlan.Do.DEAD or foe.distance_to(b.eye()) < foe.distance_to(best.eye())):
			best = b
	return best


func _reach() -> float:
	return minf(foe.extent().size.length() * 0.12, 2.0)


## The nearest of it that can be got at.
func _nearest_of(from: Vector3) -> Vector3:
	var best := foe.centre()
	if foe is SpinePlan:
		for q in (foe as SpinePlan).p:
			if q.distance_squared_to(from) < best.distance_squared_to(from):
				best = q
	else:
		best = best + best.direction_to(from) * minf(foe.cfg.body_size * 0.5, 0.8)
	best.y = minf(best.y, from.y + 1.2)
	return best


func _on_landed(at: Vector3, b: BeastPlan) -> void:
	if not on() or foe.distance_to(b.eye()) > 1.9:
		b.set_act(BeastPlan.Do.BACK_OFF, at)
		return
	bites += 1
	_wounds += 0.22
	b.gore = minf(b.gore + 0.25, 1.0)
	foe.distress = 1.0
	foe.jolt(at, b.pos.direction_to(foe.centre()) * 2.4)
	foe.struck.emit(at, 1.6)
	stage.acoustics.play("bite", at, 0.0, _rng.randf_range(0.85, 1.1))
	stage.debris.bleed(at, 1.0)


func _answer(b: BeastPlan) -> void:
	blows += 1
	var from := foe.centre()
	b.hurt(_rng.randf_range(0.14, 0.36), from)
	stage.acoustics.play("thud", b.centre(), 0.0, 0.8)
	stage.debris.bleed(b.centre(), 0.7)
	if b.act == BeastPlan.Do.DEAD:
		deaths += 1
		stage.acoustics.play("crack", b.centre(), 1.0, 0.7)
		stage.acoustics.play("growl", b.eye(), -4.0, 0.6)
