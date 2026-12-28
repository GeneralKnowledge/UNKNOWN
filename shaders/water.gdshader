shader_type spatial;
render_mode blend_mix, depth_draw_always, cull_back, specular_schlick_ggx, diffuse_burley;
// Black water. It shows the lit air above it, broken up by whatever disturbs it.

#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

uniform sampler2D rock_bump : hint_normal, repeat_enable, filter_linear_mipmap;
uniform vec4 rings[8];      // xz, time it started, strength

uniform vec3 body = vec3(0.004, 0.007, 0.007);
uniform vec3 shine = vec3(1.0);   // what it does to the light it gives back
uniform float thick = 0.0;        // 1: nothing shows through it
uniform vec2 flow = vec2(0.0);    // metres a second

varying vec3 wp;

void vertex() {
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 run = wp.xz - flow * TIME;
	vec2 g = (texture(rock_bump, run * 0.11 + TIME * 0.010).xy + texture(rock_bump, run.yx * 0.17 - TIME * 0.013).xy - 1.0) * (0.045 + 0.05 * thick);
	for (int i = 0; i < 8; i++) {
		float age = TIME - rings[i].z;
		if (rings[i].w <= 0.0 || age < 0.0 || age > 7.0) {
			continue;
		}
		vec2 d = wp.xz - rings[i].xy;
		float r = length(d);
		float front = age * 1.5;
		float wave = sin((r - front) * 9.0) * exp(-abs(r - front) * 1.6) * exp(-age * 0.7);
		g += d / max(r, 0.05) * wave * rings[i].w * 0.35;
	}
	vec3 n = normalize(vec3(g.x, 1.0, g.y));
	vec3 v = normalize(CAMERA_POSITION_WORLD - wp);
	float fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
	vec3 dir = reflect(-v, n);
	dir.y = abs(dir.y);
	NORMAL = normalize(mat3(VIEW_MATRIX) * n);
	ALBEDO = body;
	ROUGHNESS = settled(0.05, NORMAL);
	SPECULAR = 0.6;
	EMISSION = haze(wp, dir, 30.0, grain(FRAGCOORD.xy), TIME).rgb * (0.15 + fresnel * 1.6) * shine;
	ALPHA = clamp(0.80 + 0.17 * thick + fresnel, 0.0, 1.0);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
