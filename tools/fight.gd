extends Descent
## Watches one fight, and says how it went.
##   godot --headless --fixed-fps 60 --path . res://tools/fight.tscn -- part=CRAWLER room=cathedral seconds=60

var _args := {}


func _init() -> void:
	deep = false


func _built() -> void:
	for a in OS.get_cmdline_user_args():
		if "=" in a:
			_args[a.get_slice("=", 0)] = a.get_slice("=", 1)
	seed(int(_args.get("seed", "1")))
	observer.set_physics_process(false)
	var at := cave.layout.at(_args.get("room", "cathedral"))
	observer.camera.position = at + Vector3(0, 0, 6)
	var f := director.feud
	f._rng.seed = int(_args.get("seed", "1"))
	f.start_over()
	playing = false
	var spent := 0
	if not _args.has("idle"):
		f.meet(Director.Part[_args.get("part", "CRAWLER")], at + Vector3(-12, 0, -4) if _args.get("room", "cathedral") == "cathedral" else at)
	var each := int(_args.get("each", "4"))
	for k in int(_args.get("seconds", "50")) * 60:
		var t := Time.get_ticks_usec()
		director.tick(1.0 / 60.0)
		advance(1.0 / 60.0)
		spent = maxi(spent, Time.get_ticks_usec() - t)
		if k % (60 * each) == 0:
			var line := "%4.1f " % (k / 60.0)
			if f.on():
				line += "%s %v  " % [Director.Part.keys()[f.part], f.foe.centre().snappedf(0.1)]
			for b in f.beasts:
				line += "| %s %s %.1f m %v h%.2f " % [BeastForge.Kind.keys()[b.forge.genes.kind], BeastPlan.Do.keys()[b.act], f.foe.distance_to(b.eye()) if f.on() else 0.0, b.pos.snappedf(0.1), b.health]
			print(line)
		if k % 60 == 0:
			await get_tree().process_frame
	print("bouts %d, bites %d, blows %d, deaths %d, wounds %.1f; worst step %.1f ms" % [f.bouts, f.bites, f.blows, f.deaths, f._wounds, spent / 1000.0])
	get_tree().quit()
