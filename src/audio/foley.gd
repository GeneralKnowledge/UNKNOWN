class_name Foley
extends RefCounted
## Listens to one body and makes the noise it would make.
##
## Nothing here is on a timer except breath, and breath follows effort. Every
## footfall is a limb that landed, at the speed it landed. Dragging is a tip
## moving along rock. Wetness is flesh changing shape. A joint cracks when a
## bracing arm gives way or a spine is bent close to what it can bear.

const BREATH_CARRIES := 7.0

var body: Creature
var out: Acoustics

var _was: PackedInt32Array = []
var _tip: PackedVector3Array = []
var _on_rock: PackedByteArray = []
var _budget := 6.0            ## separate footfalls still allowed; the rest blur
var _blur := 0.0
var _drag := 0.0
var _drag_at := Vector3.ZERO
var _phase := 0.0
var _breathed_in := false
var _effort := 0.0
var _creak_in := 1.0
var _wet_in := 0.0
var _turn := 0
var _low := 1.0               ## bigger bodies sound lower
var _scraping: Acoustics.Voice
var _flesh: Acoustics.Voice
var _legs: Array[Acoustics.Voice] = []
var _leg_rate: PackedFloat32Array = []
var _grind: Acoustics.Voice

var _shape: PackedFloat32Array = []
var _touch: PackedByteArray = []
var _buckled := 0
var _bend: PackedFloat32Array = []


func _init(p_body: Creature, p_out: Acoustics) -> void:
	body = p_body
	out = p_out
	_low = pow(maxf(body.cfg.body_size, 0.2), -0.35)
	for l in body.limbs:
		_was.append(l.state)
		_tip.append(l.hand())
		_on_rock.append(0)
	_scraping = out.voice("drag", -9.0)
	if body is MassPlan:
		_flesh = out.voice("wet", -3.0)
	if body is SpinePlan:
		_grind = out.voice("grind", -4.0)
	# Many feet become one long sound, heard from several places along the body.
	for _i in (4 if body is SpinePlan else 1):
		_legs.append(out.voice("rustle", -8.0))
		_leg_rate.append(0.0)
	body.struck.connect(_on_struck)
	body.voiced.connect(_on_voiced)


func close() -> void:
	for v: Acoustics.Voice in [_scraping, _flesh, _grind] + _legs:
		if v:
			out.drop(v)


## The body is out of the story for now: nothing of it goes on sounding.
func hush() -> void:
	for v: Acoustics.Voice in [_scraping, _flesh, _grind] + _legs:
		if v:
			v.level = 0.0
	_drag = 0.0


## Call after the body has moved.
func tick(dt: float) -> void:
	_turn += 1
	# Close by every hand is heard. Far off a few are enough to say where it is.
	var off := body.centre().distance_to(out.ear)
	_budget = minf(_budget + dt * lerpf(14.0, 3.0, smoothstep(6.0, 30.0, off)), 5.0)
	_hear_limbs(dt)
	if body is MassPlan:
		_hear_mass(body, dt)
	elif body is SpinePlan:
		_hear_spine(body, dt)
	elif body is HubPlan:
		_hear_hub(body, dt)
	elif body is GraftPlan:
		_strain_sounds(dt, body.strain, body.centre())
	_breathe(dt)
	_drag = lerpf(_drag, 0.0, 1.0 - exp(-7.0 * dt))
	_scraping.level = clampf(_drag * 0.28, 0.0, 1.0)
	_scraping.pitch = clampf(0.75 + _drag * 0.12, 0.7, 1.5) * _low
	_scraping.pos = _drag_at


# --- Limbs ---------------------------------------------------------------------------

func _hear_limbs(dt: float) -> void:
	var girth := body.cfg.limb_thickness
	for i in body.limbs.size():
		var l := body.limbs[i]
		var was := _was[i]
		if l.state == was and (was == Limb.PLANTED or l.tuck >= 1.0):
			continue     # Standing on the rock or folded away, it makes no sound.
		var hand := l.hand()
		var speed := (hand - _tip[i]).length() / dt
		if l.state != was:
			if l.state == Limb.PLANTED:
				_footfall(i, l, minf(speed, 14.0), girth)
			elif was == Limb.PLANTED:
				_let_go(l, girth)
			_was[i] = l.state
		elif l.state != Limb.PLANTED and (i + _turn) % 3 == 0:
			# Is the tip on the rock while it moves? Then it is scraping,
			# and if it only just arrived, it is touching.
			var near := l.tuck < 0.5 and body.cave.dist(hand) < 0.10
			if near and speed > 0.35:
				_drag += minf(speed, 5.0) * girth * 2.4
				_drag_at = l.tip
			if near and _on_rock[i] == 0 and l.state == Limb.REACH and _budget >= 1.0:
				_budget -= 0.5
				_fingers(l, 2 + randi() % 4, -9.0)
			_on_rock[i] = int(near)
		_tip[i] = hand


func _footfall(i: int, l: Limb, speed: float, girth: float) -> void:
	if body is SpinePlan and i < body.cfg.limb_count:
		var part := clampi(body._host[i] * _legs.size() / body.n, 0, _legs.size() - 1)
		_leg_rate[part] += 1.0
	else:
		_leg_rate[0] += 1.0
	if _budget < 1.0:
		return
	_budget -= 1.0
	if l.tip.y < body.cave.layout.water_at(l.tip):
		out.play("splash", l.tip, -12.0 + speed * 0.8, randf_range(0.9, 1.4) * _low)
		return
	# Slow hands are placed. Fast ones are thrown.
	var weight := clampf(girth / 0.12, 0.3, 2.2)
	var db := -13.0 + minf(speed, 12.0) * 0.8 + 7.0 * log(weight)
	var pitch := randf_range(0.85, 1.15) * pow(weight, -0.4)
	if l.has_hand:
		out.play("palm", l.tip, db, pitch)
		if randf() < 0.5:
			_fingers(l, 1 + randi() % 3, db - 5.0)
	else:
		out.play("claw", l.tip, db + 1.0, pitch)


func _let_go(l: Limb, girth: float) -> void:
	if l.state == Limb.LIMP:
		return    # a joint went; that has its own sound
	if _budget < 2.0:
		return
	var r := randf()
	if l.has_hand and r < 0.30:
		out.play("peel", l.tip, -17.0, randf_range(0.8, 1.2))
	elif r > 0.82:
		out.play("scrape", l.tip, -15.0 + girth * 20.0, randf_range(0.8, 1.25) * _low)


func _fingers(l: Limb, count: int, db: float) -> void:
	for k in count:
		out.play_in(randf_range(0.02, 0.07) * (k + 1), "tap", l.tip, db + randf_range(-5.0, 1.0), randf_range(0.8, 1.3))


# --- Bodies --------------------------------------------------------------------------

## Rolling flesh. How wet it sounds is how fast the skin is changing shape;
## how heavy, how much new skin is meeting rock and how hard.
func _hear_mass(m: MassPlan, dt: float) -> void:
	if _shape.is_empty():
		_shape = m._strain.duplicate()
		_touch = m._contact.duplicate()
		_buckled = m.buckled
	var churn := 0.0
	var landed := 0
	var at := Vector3.ZERO
	for i in MassPlan.N:
		churn += absf(m._strain[i] - _shape[i])
		if m._contact[i] == 1 and _touch[i] == 0:
			landed += 1
			at += m.p[i]
	_shape = m._strain.duplicate()
	_touch = m._contact.duplicate()
	churn /= MassPlan.N * dt
	var base := m.com - Vector3.UP * m.cfg.body_size * 0.8
	_flesh.pos = base
	_flesh.level = lerpf(_flesh.level, clampf(churn * 0.9 + m.spin.length() * 0.10, 0.0, 1.0), 1.0 - exp(-6.0 * dt))
	_flesh.pitch = clampf(0.55 + churn * 0.35, 0.5, 1.2) * _low * 1.25
	_wet_in -= dt
	if landed > 3 and _wet_in <= 0.0:
		_wet_in = randf_range(0.10, 0.24)
		var hard := clampf(m.com_v.length() / 5.0, 0.0, 1.0) * clampf(landed / 14.0, 0.2, 1.0)
		out.play("squelch", at / landed, -14.0 + 14.0 * hard, randf_range(0.75, 1.15) * _low)
	if m.buckled > _buckled:
		_buckled = m.buckled
		out.play("crack", m.com, 2.0, randf_range(0.7, 1.0))
	# Arms holding off tonnes complain about it.
	var load := 0.0
	for l in m.limbs:
		if l.state == Limb.PLANTED:
			load = maxf(load, l.load)
			l.load = move_toward(l.load, 0.0, dt * 2.0)
	_strain_sounds(dt, clampf(load * 0.3 + (1.0 - m.squeeze) * 1.6 + churn * 0.15, 0.0, 1.0), m.com)


## Hundreds of feet, and the plates between them.
func _hear_spine(s: SpinePlan, dt: float) -> void:
	for k in _legs.size():
		# Each stretch of body is heard from its nearest point.
		var lo := k * s.n / _legs.size()
		var hi := (k + 1) * s.n / _legs.size()
		var near := lo
		for i in range(lo, hi):
			if s.p[i].distance_squared_to(out.ear) < s.p[near].distance_squared_to(out.ear):
				near = i
		_settle_legs(k, s.p[near] - s.ups[near] * s.cfg.ride_height, s.v[near].length(), dt)
	if _bend.is_empty():
		_bend.resize(s.n)
	var worst := 0.0
	var where := s.n / 2
	var rate := 0.0
	var limit := s.max_bend()
	for i in s.n - 1:
		var b := s.tangents[i].angle_to(s.tangents[i + 1]) / limit
		var change := absf(b - _bend[i]) / dt
		rate += change
		_bend[i] = b
		var strain := b * clampf(change * 2.0, 0.0, 1.0)
		if strain > worst:
			worst = strain
			where = i
	var moving := s.v[s.n / 2].length()
	_grind.pos = s.p[where]
	_grind.level = lerpf(_grind.level, clampf(float(s.touching) / s.n * moving * 0.5 + rate / s.n * 0.5, 0.0, 1.0), 1.0 - exp(-4.0 * dt))
	_grind.pitch = clampf(0.6 + moving * 0.06, 0.5, 1.1)
	_strain_sounds(dt, worst * 0.9, s.p[where])


func _hear_hub(h: HubPlan, dt: float) -> void:
	_settle_legs(0, h.pos - h.frame.y * h.cfg.ride_height, h.vel.length(), dt)
	# Hanging by too few hands.
	_strain_sounds(dt, clampf(1.4 - h.support, 0.0, 1.0) if not h.falling else 0.0, h.pos)


## Footfalls per second in one part of the body, heard as texture once there
## are too many to tell apart.
func _settle_legs(k: int, p: Vector3, speed: float, dt: float) -> void:
	_leg_rate[k] *= exp(-3.0 * dt)
	var v := _legs[k]
	v.pos = p
	var many := _leg_rate[k] * 3.0
	v.level = lerpf(v.level, clampf((many - 5.0) / 45.0, 0.0, 1.0), 1.0 - exp(-5.0 * dt))
	v.pitch = clampf(0.72 + speed * 0.055, 0.6, 1.4)


func _strain_sounds(dt: float, strain: float, at: Vector3) -> void:
	_creak_in -= dt * strain
	if _creak_in <= 0.0:
		_creak_in = randf_range(0.5, 2.2)
		if strain > 0.75 and randf() < 0.45:
			out.play("crack", at, -4.0, randf_range(0.75, 1.2) * _low)
		else:
			out.play("creak", at, -9.0 + 8.0 * strain, randf_range(0.6, 1.1) * _low)


# --- Throats --------------------------------------------------------------------------

## Breath keeps time with effort. When it stops to listen, it holds it. It is
## for when you are close enough to feel it: from further off it was only noise.
func _breathe(dt: float) -> void:
	if body.faces.is_empty():
		return
	var m := body.mind
	var want := m.drive * 0.6 + body.distress * 0.6
	_effort = lerpf(_effort, want, 1.0 - exp(-0.6 * dt))
	if m.state == Mind.LISTEN and body.distress < 0.4:
		return
	if body.eye().distance_to(out.ear) > BREATH_CARRIES:
		return
	_phase += dt / lerpf(6.0, 1.7, clampf(_effort, 0.0, 1.0))
	if not _breathed_in and _phase >= 0.45:
		_breathed_in = true
		out.play("exhale", body.eye(), -13.0 + 11.0 * _effort, randf_range(0.6, 0.75) * _low * lerpf(0.95, 1.25, _effort))
	elif _phase >= 1.0:
		_phase = 0.0
		_breathed_in = false
		out.play("inhale", body.eye(), -16.0 + 10.0 * _effort, randf_range(0.6, 0.75) * _low * lerpf(0.95, 1.25, _effort))


func _on_struck(p: Vector3, force: float) -> void:
	out.play("thud", p, clampf(-3.0 + force * 2.2, -3.0, 11.0), randf_range(0.75, 1.1) * _low)
	if force > 2.2:
		out.play_in(randf_range(0.01, 0.06), "crack", p, clampf(-9.0 + force * 2.0, -9.0, 4.0), randf_range(0.7, 1.1))
	if force > 3.5:
		out.play_in(randf_range(0.1, 0.5), "pebbles", p, -4.0, randf_range(0.7, 1.1))


func _on_voiced(p: Vector3, distress: float) -> void:
	if body.mind.state == Mind.LISTEN:
		return
	if body is BeastPlan:
		out.play("snarl" if distress > 0.5 else "growl", p, -5.0 + distress * 7.0, randf_range(0.85, 1.15) * _low)
		return
	if distress > 0.72:
		out.play("scream", p, 4.0, randf_range(0.55, 0.85) * _low)
	else:
		out.play("voice", p, -7.0 + distress * 10.0, randf_range(0.5, 0.85) * _low * (1.0 + distress * 0.4))
