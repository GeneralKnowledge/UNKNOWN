class_name Quality
## How much the machine can afford. One place decides; everything else asks.

enum { LOW, MEDIUM, HIGH, ULTRA }
const NAMES := ["Low", "Medium", "High", "Ultra"]
const TABLE := {
	# volumetric fog grid, fog reach, march steps, motes, lamp shadows, shadow
	# atlas, ambient occlusion, reflections on wet rock, resolution, stalactites,
	# loose hands, detail of a face, detail of one face among many
	LOW: {fog = 0, reach = 40.0, steps = 6, motes = 220, shadows = 0, atlas = 1024, ssao = false, ssr = false, scale = 0.75, clutter = 0.5, hands = 50, face = 4, crowd = 3},
	MEDIUM: {fog = 56, reach = 44.0, steps = 9, motes = 500, shadows = 1, atlas = 2048, ssao = false, ssr = false, scale = 1.0, clutter = 0.75, hands = 90, face = 4, crowd = 3},
	HIGH: {fog = 88, reach = 52.0, steps = 12, motes = 900, shadows = 3, atlas = 4096, ssao = true, ssr = false, scale = 1.0, clutter = 1.0, hands = 150, face = 5, crowd = 4},
	ULTRA: {fog = 128, reach = 60.0, steps = 16, motes = 1500, shadows = 6, atlas = 4096, ssao = true, ssr = true, scale = 1.0, clutter = 1.0, hands = 220, face = 5, crowd = 4},
}
const SAVE := "user://settings.cfg"

static var level := -1


## The browser renderer has no volumetric fog: see haze.gdshaderinc.
static func lite() -> bool:
	return RenderingServer.get_current_rendering_method() == "gl_compatibility"


static func touch() -> bool:
	return OS.has_feature("web") and DisplayServer.is_touchscreen_available()


static func current() -> Dictionary:
	if level < 0:
		level = LOW if touch() else (MEDIUM if lite() else HIGH)
		var f := ConfigFile.new()
		if f.load(SAVE) == OK:
			level = clampi(f.get_value("video", "quality", level), LOW, ULTRA)
	return TABLE[level]


static func choose(p_level: int) -> void:
	level = p_level
	var f := ConfigFile.new()
	f.set_value("video", "quality", level)
	f.save(SAVE)
