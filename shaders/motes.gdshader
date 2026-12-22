shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
// Dust and spores. They exist in a box that travels with the eye, wrapped, so a
// few hundred are enough to fill the cave. They show only where light finds them.

#include "haze.gdshaderinc"

uniform float box = 13.0;
uniform float brightness = 1.0;
varying vec3 light;

float hash(float n) {
	return fract(sin(n * 127.1) * 43758.5453);
}

void vertex() {
	float id = float(INSTANCE_ID);
	vec3 seed = vec3(hash(id), hash(id + 0.31), hash(id + 0.73));
	vec3 wander = vec3(sin(TIME * 0.21 + id), sin(TIME * 0.17 + id * 1.7), cos(TIME * 0.19 + id * 0.6)) * 0.35;
	vec3 p = seed * box + wander + vec3(TIME * 0.05, -TIME * 0.035 * (0.4 + seed.x), TIME * 0.03);
	vec3 eye = CAMERA_POSITION_WORLD;
	p = mod(p - eye, box) - box * 0.5 + eye;
	vec4 air = air_at(p);
	float d = distance(p, eye);
	float edge = smoothstep(box * 0.5, box * 0.36, d) * smoothstep(0.25, 0.8, d);
	bool spore = seed.z < air.a * 0.7;
	float size = (0.0035 + 0.008 * seed.y * seed.y) * (spore ? 1.7 : 1.0);
	float twinkle = 0.55 + 0.45 * sin(TIME * (1.0 + 3.0 * seed.x) + id);
	light = vec3(0.85, 0.92, 1.0) * torch_on(p) * 0.6 * twinkle;
	light += (glow(glow_at_0, glow_color_0, p) + glow(glow_at_1, glow_color_1, p)
			+ glow(glow_at_2, glow_color_2, p) + glow(glow_at_3, glow_color_3, p)) * 1.5;
	if (spore) {
		light = light * vec3(0.8, 1.0, 0.4) + vec3(0.10, 0.13, 0.03) * twinkle;
	}
	light *= edge * brightness * (0.3 + air.r);
	vec3 right = INV_VIEW_MATRIX[0].xyz;
	vec3 up = INV_VIEW_MATRIX[1].xyz;
	p += (right * VERTEX.x + up * VERTEX.y) * size * (1.0 + d * 0.25);
	VERTEX = p;
	MODELVIEW_MATRIX = VIEW_MATRIX;
}

void fragment() {
	float r = length(UV * 2.0 - 1.0);
	float a = smoothstep(1.0, 0.0, r);
	ALBEDO = light * a * a;
}
