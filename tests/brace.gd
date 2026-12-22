extends SceneTree
# Throw the mass at the nave's south-east wall, with and without bracing.
func _init():
	var f=CaveField.create(CaveLayout.laboratory())
	for skill in [0.0,1.0]:
		var out=[]
		for sd in [1,2,3,4,5]:
			for sp in [5.,8.]:
				var c=CreatureConfig.amalgamation(); c.rng_seed=sd; c.brace_skill=skill
				var m=Creature.spawn(c,f,Vector3(2,3,-2),true)
				m.mind.command(m.com)
				for i in 60: Senses.tick(1/60.); m.advance(1/60.)
				var d=Vector3(-.75,0,.66).normalized()
				for i in MassPlan.N: m.v[i]+=d*sp
				m.com_v+=d*sp
				m.worst_jolt=0.
				var peak=0.; var last=m.com_v; var mb=0; var md=0.
				for i in 300:
					Senses.tick(1/60.); m.advance(1/60.)
					peak=max(peak,(m.com_v-last).length()*60/9.8); last=m.com_v; mb=max(mb,m.braced); md=max(md,m.disorder)
				out.append([sp,snappedf(m.worst_jolt,.1),snappedf(peak,.1),mb,snappedf(md,.01),m.buckled,m.braces])
		print("skill ",skill," [speed,jolt,peak g,braced,disorder,buckled,foreseen] ",out)
	quit()
