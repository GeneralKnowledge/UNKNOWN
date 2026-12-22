extends SceneTree
func _init():
	var f=CaveField.create(CaveLayout.laboratory())
	var a=OS.get_cmdline_user_args(); var o={}
	for x in a:
		if "=" in x: o[x.get_slice("=",0)]=x.get_slice("=",1)
	var P={"mass":CreatureConfig.amalgamation(),"spine":CreatureConfig.long_one(),"hub":CreatureConfig.ceiling_crawler(),"many":CreatureConfig.multitude()}
	var cfg=P[o.c] if P.has(o.c) else CreatureConfig.random(int(o.c))
	for k in o:
		if k in cfg: cfg.set(k,float(o[k]))
	var c=Creature.spawn(cfg,f,f.layout.at(o.get("at","nave")),true)
	if o.has("to"): c.mind.command(f.layout.at(o.to))
	var vm=0.
	var n=int(o.get("n","2400")); var us=0; var mx=0
	for i in n:
		Senses.tick(1/60.); c.advance(1/60.); us+=c.sim_usec; mx=max(mx,c.sim_usec)
		if c is MassPlan: vm=max(vm,c.com_v.length())
		if i%int(o.get("every","240"))==0:
			var s=""
			if c is MassPlan: s="com %s v %.2f spin %.2f gnd %d dis %.2f imp %d br %d tan %.2f sq %.2f jolt %.1f"%[c.com.snappedf(.1),c.com_v.length(),c.spin.length(),c._on_ground,c.disorder,c.impacts,c.braces,c.tangle,c.squeeze,c.worst_jolt]
			elif c is SpinePlan: s="head %s tail %s prog %.2f trav %d jams %d touch %d ref %s back %s"%[c.p[0].snappedf(.1),c.p[c.n-1].snappedf(.1),c.progress,c.travel,c.jams,c.touching,c.refused.keys(),c._backing]
			else: s="pos %s up.y %.2f planted %d sup %.2f falls %d v %.1f"%[c.pos.snappedf(.1),c.frame.y.y,c.planted,c.support,c.falls,c.vel.length()]
			if o.has("route") and c.nav.route: s+=" R %s from %d idx %d"%[c.nav.route.rooms,c.nav.route.from_room,c.nav.index]
			print(i/60," ",s," | ",f.layout.rooms[_near(f,c.eye())].name)
	print("avg us ",us/n," max ",mx," vmax ",vm)
	quit()
func _near(f,p):
	var b=0
	for i in f.layout.rooms.size():
		if f.layout.rooms[i].pos.distance_to(p)<f.layout.rooms[b].pos.distance_to(p): b=i
	return b
