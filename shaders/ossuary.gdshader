shader_type spatial;
render_mode diffuse_burley, cull_disabled;
// A wall of bones, laid with the ends outwards, course upon course. It repeats
// exactly every eight metres, and nobody is supposed to be able to tell.
// UV: metres along, metres up

#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

uniform sampler2D rock_noise : repeat_enable, filter_linear_mipmap;
const float ROUND = 8.0;

varying vec3 wp;
varying vec3 t1;
varying vec3 t2;

void vertex() {
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	t1 = normalize(mat3(MODEL_MATRIX) * TANGENT);
	t2 = normalize(mat3(MODEL_MATRIX) * BINORMAL);
}

vec2 toss(vec2 c) {
	return fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5);
}

void fragment() {
	// Bigger ones low down, a course of long ones laid flat now and then.
	float course = floor(UV.y / 0.72);
	float in_it = fract(UV.y / 0.72);
	bool flat_one = in_it > 0.80;
	vec2 size = flat_one ? vec2(0.50, 0.072) : vec2(0.100, 0.096);
	vec2 q = vec2(UV.x, UV.y) / size;
	float across = floor(ROUND / size.x + 0.5);
	q.x *= across * size.x / ROUND;
	vec2 id = floor(q);
	float best = 9.0;
	float next = 9.0;
	vec2 to = vec2(0.0);
	vec2 mine = vec2(0.0);
	for (int y = -1; y <= 1; y++) {
		for (int x = -1; x <= 1; x++) {
			vec2 c = id + vec2(float(x), float(y));
			vec2 h = toss(vec2(mod(c.x, across), c.y) + course * 3.0);
			vec2 d = c + 0.5 + (h - 0.5) * 0.62 - q;
			float l = dot(d, d);
			if (l < best) {
				next = best;
				best = l;
				to = d;
				mine = h;
			} else if (l < next) {
				next = l;
			}
		}
	}
	float r = sqrt(best);
	float gap = smoothstep(0.02, 0.22, sqrt(next) - r);
	// Two knuckles to an end, like any thigh.
	float knuckle = flat_one ? 0.0 : smoothstep(0.12, 0.0, abs(dot(to, normalize(mine - 0.5)))) * smoothstep(0.42, 0.1, r);
	vec3 up = normalize(cross(t1, t2));
	if (dot(up, CAMERA_POSITION_WORLD - wp) < 0.0) {
		up = -up;
	}
	vec3 n = normalize(up * 0.75 - (t1 * to.x + t2 * to.y) * (flat_one ? 0.5 : 1.5) * gap);
	NORMAL = normalize(mat3(VIEW_MATRIX) * n);
	float a = texture(rock_noise, vec2(UV.x / ROUND * 2.0, UV.y * 0.22)).r;
	float b = texture(rock_noise, vec2(UV.x / ROUND * 11.0, UV.y * 1.3)).r;
	vec3 bone = mix(vec3(0.34, 0.27, 0.17), vec3(0.50, 0.44, 0.33), mine.x);
	bone = mix(bone, vec3(0.16, 0.10, 0.055), smoothstep(0.45, 0.70, a) * 0.8);
	bone *= (0.05 + 0.95 * gap) * (1.0 - 0.65 * knuckle) * (0.6 + 0.7 * b);
	float ran = smoothstep(0.60, 0.68, texture(rock_noise, vec2(UV.x / ROUND * 9.0, UV.y * 0.05 + 0.3)).r + 0.05 * b);
	ALBEDO = mix(bone, vec3(0.15, 0.006, 0.004), ran * 0.85);
	ROUGHNESS = settled(mix(0.72, 0.3, ran), NORMAL);
	SPECULAR = 0.3;
	NORMAL = facing(NORMAL, VIEW);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
