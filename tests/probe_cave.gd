extends SceneTree
func _init():
	var t=Time.get_ticks_msec()
	var f=CaveField.create(CaveLayout.laboratory(),false)
	print("carve ms ",Time.get_ticks_msec()-t," cells ",f.nx," ",f.ny," ",f.nz)
	t=Time.get_ticks_msec()
	var m=f.build_meshes(); var v=0
	for x in m: v+=x.surface_get_array_len(0)
	print("mesh ms ",Time.get_ticks_msec()-t," verts ",v)
	t=Time.get_ticks_usec()
	for i in 100000: f.probe(Vector3(i%20,3,1))
	print("probe us ",(Time.get_ticks_usec()-t)/100000.0)
	for r in f.layout.rooms: print(r.name," centre dist ",snappedf(f.dist(r.stand),.1))
	for tn in f.layout.tunnels:
		var mn=99.
		for i in 21:
			mn=min(mn,f.dist(tn.from.lerp(tn.to,i/20.)))
		print(f.layout.rooms[tn.a].name,"->",f.layout.rooms[tn.b].name," r ",tn.radius," min clearance ",snappedf(mn,.01))
	quit()
