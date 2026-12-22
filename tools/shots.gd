extends Lab
## Renders stills of a scenario:  -- <creature> <steps,steps,...> [key=value ...]
var _args := {}
func _ready_done() -> void:
	for a in OS.get_cmdline_user_args():
		if "=" in a: _args[a.get_slice("=",0)]=a.get_slice("=",1)
	panel.visible = _args.has("ui")
	panel.veil.color.a = 0.0
	set_physics_process(false); observer.set_physics_process(false)
	var pre := {"mass":CreatureConfig.amalgamation(),"spine":CreatureConfig.long_one(),"hub":CreatureConfig.ceiling_crawler(),"many":CreatureConfig.multitude()}
	var kind: String = _args.get("c","mass")
	var cfg: CreatureConfig = pre[kind] if pre.has(kind) else CreatureConfig.random(int(kind))
	var c := spawn(cfg, cave.layout.at(_args.get("at","nave")))
	if _args.has("to"): c.mind.command(cave.layout.at(_args.to))
	if _args.has("lights"): _on_option("lights", true)
	if _args.has("debug"): _debug_on = true
	if _args.has("notorch"): observer.torch.visible=false
	observer.orbit = float(_args.get("orbit","7")); observer.yaw=float(_args.get("yaw","0.6")); observer.pitch=float(_args.get("pitch","-0.15"))
	var i := 0
	for s in _args.get("steps","60,240").split(","):
		while i < int(s):
			i += 1; Senses.tick(1/60.); c.draw_debug=_debug_on; c.advance(1/60.)
		if _debug_on: _draw_debug()
		observer._focus = c.eye() if c is SpinePlan else c.centre()
		if _args.has("face") and not c.faces.is_empty(): _look_at_face(c)
		else:
			var look := Basis(Vector3.UP, observer.yaw) * Basis(Vector3.RIGHT, observer.pitch)
			var back := look*Vector3.BACK
			observer.camera.position = observer._focus + back*maxf(cave.trace(observer._focus, back, observer.orbit,.35),1.2)
			observer.camera.basis = look
		observer.torch.transform = observer.camera.transform.translated_local(Vector3(.4,.35,0))
		observer.torch.light_energy=float(_args.get("torch","8"))
		_update_readout()
		for k in 3: await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_jpg("%s_%s.jpg"%[_args.get("out","/tmp/shot"),s],.9)
		print(s," ",c.status)
	get_tree().quit()
func _look_at_face(c):
	var i:=int(_args.face); var o:=i*16; var b:PackedFloat32Array=c.head_view._buf
	var p:=Vector3(b[o+3],b[o+7],b[o+11]); var z:=Vector3(b[o+2],b[o+6],b[o+10]).normalized(); var y:=Vector3(b[o+1],b[o+5],b[o+9]).normalized()
	observer.camera.position=p+z*float(_args.get("d","1.2"))+y*.1
	observer.camera.look_at(p,y)
