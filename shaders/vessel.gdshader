shader_type spatial;
render_mode specular_schlick_ggx;
// A window in the wall, and what goes by behind it.

#include "flesh.gdshaderinc"
#include "haze.gdshaderinc"

uniform float pace = 0.32;       // metres a second

varying vec3 wp;

void vertex() {
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	// UV is in metres along it, and 0 to 1 up it.
	float beat = pow(0.5 + 0.5 * sin(TIME * 3.93), 4.0);
	float at = UV.x - TIME * pace - 0.05 * sin(TIME * 3.93);
	float bend = sqrt(max(1.0 - pow(UV.y * 2.0 - 1.0, 2.0), 0.0));
	float slow = texture(skin_noise, vec2(at * 0.55, UV.y * 0.35)).r;
	float quick = texture(skin_noise, vec2((UV.x - TIME * pace * 1.5) * 1.6, UV.y * 0.9 + 0.4)).r;
	vec3 c = mix(vec3(0.10, 0.002, 0.003), vec3(0.27, 0.008, 0.008), slow * 0.7 + quick * 0.5 - 0.1);
	// Not all of it is liquid.
	float lump = smoothstep(0.64, 0.70, texture(skin_noise, vec2(at * 0.9 + 0.3, UV.y * 0.6 + 0.2)).r);
	c = mix(c, vec3(0.055, 0.004, 0.008), lump);
	float air = smoothstep(0.90, 0.97, UV.y + 0.05 * sin(at * 7.0));
	c = mix(c, vec3(0.16, 0.13, 0.12), air * 0.8);
	ALBEDO = c * (0.35 + 0.65 * bend);
	EMISSION = c * (0.10 + 0.10 * beat) * bend;
	ROUGHNESS = 0.10;
	SPECULAR = 0.6;
	NORMAL = normalize(NORMAL + mat3(VIEW_MATRIX) * vec3(0.0, (UV.y - 0.5) * 1.1, 0.0));
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
