extends Descent
## Works the shapes in assets/forms out beforehand, by starting the game the way
## a browser does and keeping whatever it makes.
##   godot --headless --rendering-method gl_compatibility --path . res://tools/forms.tscn
## and then again with `-- hollow`, which adds what only The Hollow has.
## Run both after changing mesh_forge.gd, mass_surface.gd or who lives in the cave.


func _init() -> void:
	Forms.remake = true
	Quality.level = Quality.MEDIUM
	deep = not "hollow" in OS.get_cmdline_user_args()


func _built() -> void:
	assert(Quality.lite())
	for d in [3, 4, 5]:
		MeshForge.far(MeshForge.head(d))
	# There is less rubble on a phone.
	for level: int in [Quality.LOW]:
		Quality.level = level
		var again := Dressing.new()
		again.setup(cave)
		dressing = again
		if gore:
			Gore.new().setup(self)
	DirAccess.make_dir_recursive_absolute(Forms.DIR)
	if deep:
		for f in DirAccess.get_files_at(Forms.DIR):
			DirAccess.remove_absolute(Forms.DIR + f)
	for k: String in Forms.made:
		if Forms.made[k] is Resource:
			ResourceSaver.save(Forms.made[k], Forms.DIR + k + ".res", ResourceSaver.FLAG_COMPRESS)
		else:
			FileAccess.open(Forms.DIR + k + ".bin", FileAccess.WRITE).store_buffer(Forms.made[k].compress(FileAccess.COMPRESSION_GZIP))
	print("%d shapes kept" % Forms.made.size())
	get_tree().quit()
