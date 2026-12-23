extends SceneTree
## Runs one creature without a window and prints what it is doing, for tuning.
##   godot --headless --path . -s tools/trial.gd -- c=spine at=fork to=cellar
## c      mass | spine | hub | many | <seed of a random organism>
## at,to  room names from cave_layout.gd
## n      steps to run (60 per second), every = steps between lines
## Any CreatureConfig property can be set the same way: flexibility=0.8

const DT := 1.0 / 60.0

var field: CaveField


func _init() -> void:
	field = CaveField.create(CaveLayout.laboratory())
	var args := {}
	for a in OS.get_cmdline_user_args():
		if "=" in a:
			args[a.get_slice("=", 0)] = a.get_slice("=", 1)
	var cfg := CreatureConfig.by_name(args.get("c", "mass"))
	for key: String in args:
		if key in cfg:
			cfg.set(key, float(args[key]))
	var c := Creature.spawn(cfg, field, field.layout.at(args.get("at", "nave")), true)
	if args.has("to"):
		c.mind.command(field.layout.at(args.to))

	var steps := int(args.get("n", "2400"))
	var every := int(args.get("every", "240"))
	var total := 0
	var worst := 0
	for i in steps:
		Senses.tick(DT)
		c.advance(DT)
		total += c.sim_usec
		worst = maxi(worst, c.sim_usec)
		if i % every == 0:
			print("%3d s  %-12s %s" % [i / 60, _room(c.eye()), _describe(c)])
	print("simulation: %d us per step on average, %d at worst" % [total / steps, worst])
	quit()


func _describe(c: Creature) -> String:
	if c is MassPlan:
		return "at %s  %.1f m/s  spin %.1f  width %.2f  impacts %d  bracing %d  disorder %.2f" % [
			c.com.snappedf(0.1), c.com_v.length(), c.spin.length(), c.squeeze, c.impacts, c.braces, c.disorder]
	if c is SpinePlan:
		return "head %s  tail %s  jams %d  backing %s  refused %s" % [
			c.p[0].snappedf(0.1), c.p[c.n - 1].snappedf(0.1), c.jams, c._backing, c.refused.keys()]
	if c is UprightPlan or c is BurrowPlan:
		return "at %s  %.1f m/s  %s  feet %s" % [c.pos.snappedf(0.1), c.vel.length(), c.status, c.limbs.map(func(l: Limb) -> int: return l.state)]
	return "at %s  up %.2f  planted %d  support %.2f  falls %d" % [
		c.pos.snappedf(0.1), c.frame.y.y, c.planted, c.support, c.falls]


func _room(p: Vector3) -> String:
	var best := field.layout.rooms[0]
	for r in field.layout.rooms:
		if r.pos.distance_to(p) < best.pos.distance_to(p):
			best = r
	return best.name
