shader_type spatial;
render_mode diffuse_burley;
// Muscle that has been at it a very long time. It wrings itself out from the
// point upwards, and there is light in it when it does.

#include "flesh.gdshaderinc"
#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

uniform float squeeze = 0.0;
uniform float life = 1.0;

varying vec3 rest;
varying vec3 wp;

void vertex() {
	rest = VERTEX;
	float up = clamp(VERTEX.y * 0.5 + 0.5, 0.0, 1.0);
	float grip = squeeze * mix(1.0, 0.35, up);
	float a = grip * 0.35 * (1.0 - up);
	VERTEX.xz = mat2(vec2(cos(a), sin(a)), vec2(-sin(a), cos(a))) * VERTEX.xz * (1.0 - 0.13 * grip);
	VERTEX.y += 0.09 * grip * (1.0 - up);
	VERTEX += NORMAL * 0.025 * sin(TIME * 1.3 + VERTEX.y * 5.0) * life;
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	// Fibres run round it at a slant.
	float turn = atan(rest.z, rest.x);
	vec2 uv = vec2(turn * 1.3 + rest.y * 1.6, rest.y * 1.2);
	float fibre = texture(skin_noise, vec2(uv.x * 0.35, uv.y * 3.2 - uv.x * 0.8)).r;
	float fat = smoothstep(0.52, 0.66, texture(skin_noise, uv * 0.34 + 0.2).r + 0.12 * rest.y);
	float line = abs(texture(skin_noise, uv * 0.28 + 0.55).r * 2.0 - 1.0);
	float vein = smoothstep(0.13, 0.03, line);
	vec3 c = mix(vec3(0.16, 0.012, 0.010), vec3(0.40, 0.055, 0.040), fibre);
	c = mix(c, vec3(0.52, 0.36, 0.17), fat * 0.7);
	c = mix(c, vec3(0.055, 0.018, 0.055), vein * 0.85);
	c = mix(c * vec3(0.35, 0.40, 0.45), c, life);
	vec3 b = texture(skin_bump, uv * 1.1).xyz * 2.0 - 1.0;
	vec3 around = normalize(vec3(-rest.z, 0.001, rest.x));
	NORMAL = normalize(NORMAL + mat3(VIEW_MATRIX) * (around * b.x + vec3(0.0, 1.0, 0.0) * b.y) * 0.8);
	ALBEDO = c;
	ROUGHNESS = settled(mix(0.30, 0.55, fibre), NORMAL);
	SPECULAR = 0.6;
	EMISSION = vec3(0.55, 0.03, 0.01) * (1.0 - fat) * (0.02 + squeeze * 0.30) * (0.4 + fibre) * life;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
