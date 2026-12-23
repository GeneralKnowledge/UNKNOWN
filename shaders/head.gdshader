shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx, cull_disabled;
// One face. Sculpted with the mouth open; the jaw weight closes it.
// CUSTOM1: r jaw weight, g mouth cavity / crease, b lips, a part
//        (0 skin, 0.33 eyeball, 0.66 eyelid). CUSTOM0.xyz = eye centre.
// INSTANCE_CUSTOM: mouth open, gaze yaw, gaze pitch, seed + lid * 0.5

#include "flesh.gdshaderinc"
#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

uniform float clings = 0.0;     // 1 when it is part of a breathing wall
uniform float perfect = 0.0;    // 1 for the one that came out right

varying float seed;
varying vec4 mask;
varying vec3 eye_dir;
varying vec3 rest;

vec3 turn(vec3 v, float yaw, float pitch) {
	float c = cos(pitch), s = sin(pitch);
	v = vec3(v.x, c * v.y + s * v.z, c * v.z - s * v.y);
	c = cos(yaw);
	s = sin(yaw);
	return vec3(c * v.x + s * v.z, v.y, c * v.z - s * v.x);
}

void vertex() {
	float whole = floor(INSTANCE_CUSTOM.w);
	float lid = (INSTANCE_CUSTOM.w - whole) * 2.0;
	seed = whole;
	mask = CUSTOM1;
	rest = VERTEX;
	eye_dir = vec3(0.0);
	float r1 = fract(sin(seed * 12.99) * 437.5) - 0.5;
	float r2 = fract(sin(seed * 78.23) * 437.5) - 0.5;
	float r3 = fract(sin(seed * 39.35) * 437.5) - 0.5;
	r1 *= 1.0 - perfect;
	r2 *= 1.0 - perfect;
	r3 *= 1.0 - perfect;
	if (mask.a > 0.5) {
		vec3 v = VERTEX - CUSTOM0.xyz;
		float droop = lid * 1.55 * CUSTOM0.w + r1 * 0.35;
		VERTEX = CUSTOM0.xyz + turn(v, 0.0, -droop);
		NORMAL = turn(NORMAL, 0.0, -droop);
	} else if (mask.a > 0.15) {
		vec3 v = VERTEX - CUSTOM0.xyz;
		eye_dir = normalize(v);
		// Eyes on one face never quite agree.
		float squint = sign(CUSTOM0.x) * r2 * 0.35;
		VERTEX = CUSTOM0.xyz + turn(v, INSTANCE_CUSTOM.y + squint, INSTANCE_CUSTOM.z);
		NORMAL = turn(NORMAL, INSTANCE_CUSTOM.y + squint, INSTANCE_CUSTOM.z);
	} else {
		float jaw = (INSTANCE_CUSTOM.x * 0.75 - 0.24 - 0.30 * perfect) * mask.r;
		vec3 hinge = vec3(0.0, -0.030, -0.005);
		VERTEX = hinge + turn(VERTEX - hinge, 0.0, jaw);
		NORMAL = turn(NORMAL, 0.0, jaw);
	}
	// No two alike: skew, stretch and sag the whole head.
	VERTEX.x *= 1.0 + r1 * 0.30;
	VERTEX.y *= 1.0 + r2 * 0.35;
	VERTEX.x += VERTEX.y * r3 * 0.45 + sin(VERTEX.y * 18.0 + seed) * 0.006 * (1.0 - perfect);
	VERTEX.y += VERTEX.x * r2 * 0.35;
	VERTEX.z += sin(VERTEX.x * 25.0 + seed * 3.0) * 0.004 * (1.0 - perfect);
	POSITION = PROJECTION_MATRIX * MODELVIEW_MATRIX * vec4(VERTEX, 1.0);
	if (clings > 0.0) {
		vec3 at = MODEL_MATRIX[3].xyz;
		vec3 up = normalize(MODEL_MATRIX[2].xyz);
		POSITION = PROJECTION_MATRIX * (MODELVIEW_MATRIX * vec4(VERTEX, 1.0) + vec4(mat3(VIEW_MATRIX) * breathe(at, up, air_at(at + up).a, TIME), 0.0));
	}
}

void fragment() {
	if (mask.a > 0.15 && mask.a < 0.5) {
		float a = acos(clamp(eye_dir.z, -1.0, 1.0));
		float red = texture(skin_noise, eye_dir.xy * 1.4 + seed).r;
		vec3 sclera = mix(vec3(0.72, 0.66, 0.55), vec3(0.45, 0.07, 0.05), smoothstep(0.45, 1.3, a) * (0.4 + red * 0.6));
		vec3 iris = mix(vec3(0.32, 0.34, 0.30), vec3(0.09, 0.08, 0.07), smoothstep(0.22, 0.42, a));
		vec3 c = mix(iris, sclera, smoothstep(0.42, 0.47, a));
		ALBEDO = mix(vec3(0.004), c, smoothstep(0.17, 0.21, a));
		ROUGHNESS = 0.06;
		SPECULAR = 0.8;
		// Tapetum: a faint return, so eyes find the light before faces do.
		EMISSION = vec3(0.5, 0.42, 0.3) * 0.012 * smoothstep(0.42, 0.2, a);
	} else {
		Flesh f = flesh(rest.xy * 2.2 + rest.z * vec2(1.4, -1.7), seed, mask.g * 0.8);
		f.albedo = mix(f.albedo, raw * 0.8, mask.b * 0.6);
		f.albedo = mix(f.albedo, vec3(0.035, 0.006, 0.006), smoothstep(0.55, 0.95, mask.g));
		vec2 q = rest.xy * 7.0 + rest.z * vec2(4.5, -5.0) + seed;
		float e = 0.012;
		float h0 = texture(skin_noise, q).r;
		vec2 g = vec2(texture(skin_noise, q + vec2(e, 0.0)).r - h0, texture(skin_noise, q + vec2(0.0, e)).r - h0);
		vec2 g2 = vec2(texture(skin_noise, q * 0.31 + vec2(e, 0.0)).r - texture(skin_noise, q * 0.31).r,
				texture(skin_noise, q * 0.31 + vec2(0.0, e)).r - texture(skin_noise, q * 0.31).r);
		NORMAL = normalize(NORMAL + (VIEW_MATRIX * MODEL_MATRIX * vec4(g * 2.2 + g2 * 3.0, 0.0, 0.0)).xyz);
		ALBEDO = f.albedo * (0.8 + 0.4 * h0);
		ROUGHNESS = mix(max(f.roughness, 0.42), 0.3, mask.b);
		SPECULAR = 0.55;
		SSS_STRENGTH = f.sss;
	}
	ROUGHNESS = settled(ROUGHNESS, NORMAL);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze((INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
