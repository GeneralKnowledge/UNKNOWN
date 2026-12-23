// Shared skin. Every organism uses it, so that parts read as one tissue.

uniform sampler2D skin_noise : repeat_enable, filter_linear_mipmap;
uniform sampler2D skin_bump : hint_normal, repeat_enable, filter_linear_mipmap;
uniform vec3 pale : source_color = vec3(0.62, 0.47, 0.40);
uniform vec3 raw : source_color = vec3(0.34, 0.075, 0.06);
uniform vec3 bruise : source_color = vec3(0.16, 0.11, 0.17);
uniform float wetness = 0.55;
uniform float mottling = 1.0;
uniform float veins = 1.0;
uniform float markings = 0.0;       // bands and blotches of the darkest colour
uniform float marking_size = 0.35;

struct Flesh {
	vec3 albedo;
	float roughness;
	vec3 bump;
	float sss;
};

// uv: tissue coordinates in metres. depth: 0 on ridges, 1 in creases.
Flesh flesh(vec2 uv, float seed, float depth) {
	vec2 q = uv + vec2(seed * 7.31, seed * 3.17);
	float broad = texture(skin_noise, q * 0.21).r;
	float mid = texture(skin_noise, q * 0.9 + 0.37).r;
	float vein = 1.0 - abs(texture(skin_noise, q * 0.55 + 0.71).r * 2.0 - 1.0);
	vein = smoothstep(0.90, 0.99, vein);
	Flesh f;
	f.albedo = mix(pale, raw, smoothstep(0.46, 0.66, broad) * 0.62 * mottling);
	f.albedo = mix(f.albedo, bruise, smoothstep(0.46, 0.68, mid) * 0.62 * mottling);
	f.albedo = mix(f.albedo, bruise * vec3(0.8, 0.7, 1.1), vein * min(0.6 * veins, 1.0));
	if (markings > 0.0) {
		float wide = 0.12 + marking_size;
		float edge = texture(skin_noise, q * 0.12 / wide).r;
		float band = sin((uv.y / wide + edge * 3.0) * 6.2832) * 0.5 + edge;
		f.albedo = mix(f.albedo, bruise * 0.45, smoothstep(0.62, 0.74, band) * markings);
	}
	f.albedo = mix(f.albedo, raw * 0.55, clamp(depth, 0.0, 1.0) * 0.85);
	f.albedo *= 0.75 + 0.5 * mid;
	f.roughness = clamp(0.88 - wetness * (0.25 + 0.65 * smoothstep(0.45, 0.68, mid)), 0.24, 1.0);
	f.bump = texture(skin_bump, q * 1.7).xyz;
	f.sss = 0.35 * (1.0 - depth);
	return f;
}
