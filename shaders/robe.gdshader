shader_type spatial;
render_mode diffuse_burley;
// Cloth that has been down here a long time. The wearers rock with the chant.

#include "haze.gdshaderinc"

uniform sampler2D rock_noise : repeat_enable, filter_linear_mipmap;
uniform float fervour = 0.5;     // how loud the singing is, 0 when it stops

uniform vec3 dark = vec3(0.085, 0.030, 0.018);
uniform vec3 worn = vec3(0.120, 0.080, 0.035);
uniform vec2 gloom = vec2(-1000.0, -1001.0);   // z where the light gives out, from and to

uniform float walking = 0.0;     // 1: they are moved by whoever walks them; 2: and each has its number

varying vec3 wp;
varying vec3 lp;

void vertex() {
	vec3 at = MODEL_MATRIX[3].xyz;
	float who = mix(fract(sin(dot(at.xz, vec2(12.9, 78.2))) * 4375.5), walking > 1.5 ? INSTANCE_CUSTOM.x : fract(float(INSTANCE_ID) * 0.618), min(walking, 1.0));
	float lean = sin(TIME * 0.785 + who * 0.9) * 0.05 * fervour * (1.0 - min(walking, 1.0));
	float up = VERTEX.y;
	lp = VERTEX + who * 7.0;
	VERTEX.z += lean * up * up;
	VERTEX.y -= abs(lean) * up * 0.15;
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	float a = texture(rock_noise, lp.xy * 0.5 + lp.z * 0.3).r;
	float b = texture(rock_noise, vec2(lp.x * 4.0 + lp.z * 4.0, lp.y * 0.35)).r;
	vec3 cloth = mix(dark, worn, a);
	cloth *= 0.62 + 0.46 * b;
	// Mud and mould have climbed the hem.
	cloth = mix(vec3(0.020, 0.022, 0.016), cloth, smoothstep(0.0, 0.5, lp.y - floor(lp.y / 7.0) * 7.0 + a * 0.3));
	ALBEDO = cloth * smoothstep(gloom.y, gloom.x, wp.z);
	ROUGHNESS = 0.93;
	SPECULAR = 0.2;
	EMISSION = edge_light(wp, NORMAL, VIEW) * (0.15 + 0.5 * b) * smoothstep(gloom.y, gloom.x, wp.z);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
