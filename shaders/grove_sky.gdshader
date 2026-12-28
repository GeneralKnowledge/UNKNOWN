shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, cull_disabled, depth_draw_never;

#include "grove.gdshaderinc"

varying vec3 wp;

void vertex() {
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec3 dir = normalize(wp - CAMERA_POSITION_WORLD);
	float to = dot(dir, normalize(SUN));
	ALBEDO = beyond(dir) + mix(vec3(3.0, 2.6, 1.8), vec3(3.0, 1.3, 0.3), truth) * smoothstep(0.9965, 0.9985, to);
}
