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
	// Two knuckles to an end, like any thigh. What stands out furthest is seen.
	float high = 0.0;
	vec2 lean = vec2(0.0);
	vec2 mine = vec2(0.5);
	for (int y = -1; y <= 1; y++) {
		for (int x = -1; x <= 1; x++) {
			vec2 c = id + vec2(float(x), float(y));
			vec2 h = toss(vec2(mod(c.x, across), c.y) + course * 3.0);
			vec2 d = q - c - 0.5 - (h - 0.5) * vec2(0.34, 0.26) - vec2(flat_one ? 0.0 : 0.5 * mod(c.y, 2.0), 0.0);
			if (flat_one) {
				// A shaft, and it is thicker where it ends.
				float wide = 0.34 + 0.16 * smoothstep(0.30, 0.46, abs(d.x));
				float k = d.y / wide;
				float up_ = (1.0 - k * k) * step(abs(d.x), 0.485) * (0.8 + 0.2 * h.y);
				if (up_ > high) {
					high = up_;
					lean = vec2(0.0, k);
					mine = h;
				}
				continue;
			}
			float turn = h.x * 6.283;
			vec2 a = vec2(cos(turn), sin(turn)) * 0.20;
			for (int lobe = 0; lobe < 2; lobe++) {
				vec2 k = (d + (lobe == 0 ? a : -a)) / (0.41 + 0.07 * h.y);
				float up_ = (1.0 - dot(k, k)) * (0.75 + 0.25 * h.y);
				if (up_ > high) {
					high = up_;
					lean = k;
					mine = h;
				}
			}
		}
	}
	float gap = smoothstep(0.0, 0.42, high);
	vec3 up = normalize(cross(t1, t2));
	if (dot(up, CAMERA_POSITION_WORLD - wp) < 0.0) {
		up = -up;
	}
	vec3 n = normalize(up * 0.85 + (t1 * lean.x + t2 * lean.y) * 0.85 * step(0.001, high));
	NORMAL = normalize(mat3(VIEW_MATRIX) * n);
	float a = texture(rock_noise, vec2(UV.x / ROUND * 2.0, UV.y * 0.22)).r;
	float b = texture(rock_noise, vec2(UV.x / ROUND * 11.0, UV.y * 1.3)).r;
	vec3 bone = mix(vec3(0.34, 0.27, 0.17), vec3(0.50, 0.44, 0.33), mine.x);
	bone = mix(bone, vec3(0.16, 0.10, 0.055), smoothstep(0.45, 0.70, a) * 0.8);
	bone *= (0.16 + 0.84 * gap) * (0.6 + 0.7 * b);
	// Nothing in here has been wet for a very long time. It lies on whatever faces up.
	float dust = smoothstep(0.35, 0.80, lean.y * 0.5 + 0.45 + 0.35 * (a - 0.5)) * gap;
	ALBEDO = mix(bone, vec3(0.37, 0.345, 0.30) * (0.7 + 0.5 * b), dust * 0.55);
	ROUGHNESS = settled(mix(0.78, 0.97, dust), NORMAL);
	SPECULAR = mix(0.25, 0.08, dust);
	NORMAL = facing(NORMAL, VIEW);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
