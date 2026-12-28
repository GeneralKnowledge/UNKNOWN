class_name Tissue
## Shared materials and the tiling noise they sample.

static var _noise: ImageTexture
static var _bump: ImageTexture
static var _rock_bump: ImageTexture
static var _shaders := {}


static func _prepare() -> void:
	if _noise:
		return
	_noise = Forms.picture("noise", func() -> Image:
		var n := FastNoiseLite.new()
		n.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
		n.frequency = 0.018
		n.fractal_octaves = 5
		return n.get_seamless_image(256, 256))
	_bump = Forms.picture("pores", func() -> Image:
		var c := FastNoiseLite.new()
		c.noise_type = FastNoiseLite.TYPE_CELLULAR
		c.cellular_return_type = FastNoiseLite.RETURN_DISTANCE2_SUB
		c.frequency = 0.045
		c.fractal_octaves = 3
		c.domain_warp_enabled = true
		c.domain_warp_amplitude = 14.0
		var pores := c.get_seamless_image(256, 256)
		pores.convert(Image.FORMAT_RGBA8)
		pores.bump_map_to_normal_map(5.0)
		return pores)
	_rock_bump = Forms.picture("rock", func() -> Image:
		var r := FastNoiseLite.new()
		r.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
		r.fractal_type = FastNoiseLite.FRACTAL_RIDGED
		r.frequency = 0.012
		r.fractal_octaves = 5
		var rock := r.get_seamless_image(512, 512)
		rock.convert(Image.FORMAT_RGBA8)
		rock.bump_map_to_normal_map(9.0)
		return rock)


## The same surface, or a leaner one for a machine that has to carry it in a pocket.
static func shader(name: String) -> Shader:
	Quality.current()
	var key := [name, Quality.level == Quality.LOW]
	if not _shaders.has(key):
		var s: Shader = load("res://shaders/%s.gdshader" % name)
		if key[1] and s.code.contains("LEAN"):
			var lean := Shader.new()
			lean.code = s.code.replace("shader_type spatial;", "shader_type spatial;\n#define LEAN").replace('#include "', '#include "res://shaders/')
			s = lean
		_shaders[key] = s
	return _shaders[key]


static func material(shader_name: String) -> ShaderMaterial:
	_prepare()
	var m := ShaderMaterial.new()
	m.shader = shader(shader_name)
	m.set_shader_parameter("rock_noise", _noise)
	m.set_shader_parameter("rock_bump", _rock_bump)
	m.set_shader_parameter("skin_noise", _noise)
	m.set_shader_parameter("skin_bump", _bump)
	return m


## Each organism gets its own complexion from its seed.
static func complexion(m: ShaderMaterial, rng_seed: int) -> void:
	var r := RandomNumberGenerator.new()
	r.seed = rng_seed
	var hue := r.randf_range(0.03, 0.10)
	m.set_shader_parameter("pale", Color.from_hsv(hue, r.randf_range(0.20, 0.34), r.randf_range(0.42, 0.54)))
	m.set_shader_parameter("raw", Color.from_hsv(wrapf(hue - 0.05, 0.0, 1.0), 0.68, r.randf_range(0.24, 0.34)))
	m.set_shader_parameter("bruise", Color.from_hsv(r.randf_range(0.68, 0.92), 0.38, 0.17))
	m.set_shader_parameter("wetness", r.randf_range(0.4, 0.8))


## Colours somebody chose, or inherited. Without them the seed's stand.
static func dye(m: ShaderMaterial, cfg: CreatureConfig) -> void:
	if cfg.skin_light <= 0.0:
		return
	m.set_shader_parameter("pale", Color.from_hsv(cfg.skin_tone, cfg.skin_depth, cfg.skin_light))
	m.set_shader_parameter("raw", Color.from_hsv(cfg.blood_tone, 0.68, 0.10 + cfg.skin_light * 0.4))
	m.set_shader_parameter("bruise", Color.from_hsv(cfg.bruise_tone, 0.38, 0.05 + cfg.skin_light * 0.26))
	m.set_shader_parameter("wetness", cfg.wetness)
	m.set_shader_parameter("mottling", cfg.mottling)
	m.set_shader_parameter("veins", cfg.veins)
	m.set_shader_parameter("markings", cfg.markings)
	m.set_shader_parameter("marking_size", cfg.marking_size)


## Write down the complexion a seed gives, so that it can be inherited.
static func settle_colours(cfg: CreatureConfig) -> void:
	if cfg.skin_light > 0.0:
		return
	var r := RandomNumberGenerator.new()
	r.seed = cfg.rng_seed
	cfg.skin_tone = r.randf_range(0.03, 0.10)
	cfg.skin_depth = r.randf_range(0.20, 0.34)
	cfg.skin_light = r.randf_range(0.42, 0.54)
	cfg.blood_tone = wrapf(cfg.skin_tone - 0.05, 0.0, 1.0)
	r.randf()
	cfg.bruise_tone = r.randf_range(0.68, 0.92)
	cfg.wetness = r.randf_range(0.4, 0.8)
