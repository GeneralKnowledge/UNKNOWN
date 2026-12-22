class_name Tissue
## Shared materials and the tiling noise they sample.

static var _noise: ImageTexture
static var _bump: ImageTexture
static var _rock_bump: ImageTexture


static func _prepare() -> void:
	if _noise:
		return
	var n := FastNoiseLite.new()
	n.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	n.frequency = 0.018
	n.fractal_octaves = 5
	_noise = _texture(n.get_seamless_image(256, 256))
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
	_bump = _texture(pores)
	var r := FastNoiseLite.new()
	r.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	r.fractal_type = FastNoiseLite.FRACTAL_RIDGED
	r.frequency = 0.012
	r.fractal_octaves = 5
	var rock := r.get_seamless_image(512, 512)
	rock.convert(Image.FORMAT_RGBA8)
	rock.bump_map_to_normal_map(9.0)
	_rock_bump = _texture(rock)


static func _texture(img: Image) -> ImageTexture:
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)


static func material(shader_name: String) -> ShaderMaterial:
	_prepare()
	var m := ShaderMaterial.new()
	m.shader = load("res://shaders/%s.gdshader" % shader_name)
	if shader_name == "rock":
		m.set_shader_parameter("rock_noise", _noise)
		m.set_shader_parameter("rock_bump", _rock_bump)
	else:
		m.set_shader_parameter("skin_noise", _noise)
		m.set_shader_parameter("skin_bump", _bump)
	return m


## Each organism gets its own complexion from its seed.
static func complexion(m: ShaderMaterial, rng_seed: int) -> void:
	var r := RandomNumberGenerator.new()
	r.seed = rng_seed
	var hue := r.randf_range(0.03, 0.10)
	m.set_shader_parameter("pale", Color.from_hsv(hue, r.randf_range(0.13, 0.26), r.randf_range(0.40, 0.52)))
	m.set_shader_parameter("raw", Color.from_hsv(wrapf(hue - 0.05, 0.0, 1.0), 0.68, r.randf_range(0.24, 0.34)))
	m.set_shader_parameter("bruise", Color.from_hsv(r.randf_range(0.68, 0.92), 0.38, 0.17))
	m.set_shader_parameter("wetness", r.randf_range(0.4, 0.8))
