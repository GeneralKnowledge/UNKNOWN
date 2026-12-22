extends SceneTree
func _init():
	var f=CaveField.create(CaveLayout.laboratory())
	for x in [30,32,34,35,36,37,38]:
		var o=""
		for z in [38,39,40,41,42,43,44]: o+=" %5.1f"%f.dist(Vector3(x,1.2,z))
		print(x,o)
	var m=Creature.spawn(CreatureConfig.amalgamation(),f,f.layout.at("cellar"),true); m.mind.command(f.layout.at("north hall"))
	for i in 1800:
		Senses.tick(1/60.); m.advance(1/60.)
		if i%90==0:
			var vol=0.; var fc=MassSurface.cage_faces
			for k in range(0,fc.size(),3): vol+=(m.p[fc[k]]-m.com).dot((m.p[fc[k+2]]-m.com).cross(m.p[fc[k+1]]-m.com))/6
			print(i," com ",m.com.snappedf(.1)," v ",m.com_v.snappedf(.1)," vol ",snappedf(vol/(4.05*pow(1.9,3)),.01)," sq ",snappedf(m.squeeze,.01)," gnd ",m._on_ground," spin ",snappedf(m.spin.length(),.1)," dis ",snappedf(m.disorder,.1)," lead ",m._lead.snappedf(.1)," err ",m._err.snappedf(.1)," planted ",m.limbs.filter(func(l):return l.state==0).size()," pas ",m._passage)
	quit()
