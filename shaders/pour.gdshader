shader_type spatial;
render_mode diffuse_burley, cull_disabled;
// Something thick, falling. UV: across, and metres down from where it began.

#include "haze.gdshaderinc"

uniform sampler2D rock_noise : repeat_enable, filter_linear_mipmap;
uniform vec3 body : source_color = vec3(0.17, 0.006, 0.004);
uniform float fast = 1.7;

varying vec3 wp;

void vertex() {
	float down = UV.y;
	VERTEX.xz += NORMAL.xz * 0.05 * sin(down * 5.0 - TIME * 9.0 + UV.x * 9.0) * smoothstep(0.0, 0.8, down);
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	float down = sqrt(UV.y + 0.05) * 1.6 - TIME * fast;
	float a = texture(rock_noise, vec2(UV.x * 1.0, down * 0.16)).r;
	float b = texture(rock_noise, vec2(UV.x * 3.0 + 0.3, down * 0.34)).r;
	// It comes apart into ropes the further it has fallen.
	float gap = smoothstep(0.30, 0.46, a * 0.6 + b * 0.4 + 0.22 * (1.0 - smoothstep(0.2, 2.6, UV.y)));
	if (gap < 0.5) {
		discard;
	}
	ALBEDO = body * (0.5 + 1.1 * b);
	ROUGHNESS = 0.16 + 0.25 * a;
	SPECULAR = 0.7;
	NORMAL = normalize(NORMAL + (VIEW_MATRIX * vec4((a - b) * 1.6, (b - 0.5) * 0.9, 0.0, 0.0)).xyz);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
