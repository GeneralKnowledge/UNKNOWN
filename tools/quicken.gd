extends SceneTree
## Keeps the short, constant sounds in a form that starts at once.
##
##   godot --headless --path . -s tools/quicken.gd
##
## Starting an Ogg sets up a whole decoder, about half a millisecond, and a body
## with ninety feet starts several sounds a frame. QOA starts a thousand times
## faster and is a little larger, so only what is heard all the time is kept so.
## Run this after tools/make_sounds.py. Needs ffmpeg.

const KINDS := ["tap", "claw", "palm", "peel", "scrape", "squelch", "drip", "boot", "boot_wet", "gasp",
		"splash", "crack", "creak", "pebbles", "thud", "spark", "switch"]


func _initialize() -> void:
	var bytes := 0
	for kind: String in KINDS:
		for key: String in [kind, kind + "_far"]:
			var i := 0
			while FileAccess.file_exists("%s%s_%d.ogg" % [SoundBank.DIR, key, i]):
				var from := "%s%s_%d.ogg" % [SoundBank.DIR, key, i]
				var wav := OS.get_cache_dir().path_join("quicken.wav")
				if OS.execute("ffmpeg", ["-v", "error", "-y", "-i", ProjectSettings.globalize_path(from), wav]) != 0:
					push_error("ffmpeg could not read " + from)
					quit(1)
					return
				var s := AudioStreamWAV.load_from_buffer(FileAccess.get_file_as_bytes(wav), {"compress/mode": 2})
				ResourceSaver.save(s, "%squick/%s_%d.res" % [SoundBank.DIR, key, i], ResourceSaver.FLAG_COMPRESS)
				bytes += s.data.size()
				i += 1
	print("quickened, %d KB" % (bytes / 1024))
	quit()
