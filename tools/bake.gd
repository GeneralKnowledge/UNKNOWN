extends SceneTree
## Works the caves out beforehand, so that nobody has to wait for it.
##   godot --headless --path . -s tools/bake.gd [-- name...]
## Run it after changing cave_layout.gd or how the field is carved.


func _init() -> void:
	var only := OS.get_cmdline_user_args()
	for l: CaveLayout in [CaveLayout.laboratory(), CaveLayout.hollow(), CaveLayout.deep()]:
		if not only.is_empty() and l.name not in only:
			continue
		var began := Time.get_ticks_msec()
		var cave := CaveField.create(l, true)
		var b := CaveBake.new()
		b.key = l.key()
		b.pack(cave.data, Vector3i(cave.nx, cave.ny, cave.nz))
		cave.data = b.unpack()    # what will be used is what should be drawn
		b.meshes = cave.build_meshes()
		b.air_size = Atmosphere.grid(l.bounds)
		b.air = Atmosphere.chart(cave).compress(FileAccess.COMPRESSION_ZSTD)
		b.sight = Sightlines.new(cave).survey()
		var err := ResourceSaver.save(b, CaveBake.path(l.name), ResourceSaver.FLAG_COMPRESS)
		print("%s: %s, %d meshes, field %.1f MB, file %.1f MB, %.1f s" % [l.name, error_string(err), b.meshes.size(), b.field.size() / 1e6,
				FileAccess.get_file_as_bytes(CaveBake.path(l.name)).size() / 1e6, (Time.get_ticks_msec() - began) / 1000.0])
	quit()
