shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx, cull_disabled;
// Somebody. Bodies from BodyForge: UV2.x is how much of it moves, UV2.y how
// much blood is on it.

#include "flesh.gdshaderinc"
#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

uniform float begs = 0.0;        // 1: the arms go to whoever is passing
uniform float toils = 0.0;       // 1: at something, in time with the rest
uniform float walks = 0.0;       // 1: going somewhere
uniform float stride = 0.0;      // where they have got to in a step
uniform float swings = 0.0;      // 1: hangs from something
uniform float gore = 1.0;
uniform vec3 cloth : source_color = vec3(0.0);
uniform float clothed = 0.0;     // 1: dressed the way you are
uniform float alike = 0.0;       // 1: every one of them is the same person

varying vec3 wp;
varying vec3 lp;
varying float seed;
varying vec2 is;
varying vec3 down;               // which way that is, to whoever it is

void vertex() {
	vec3 at = MODEL_MATRIX[3].xyz;
	seed = mix(fract(sin(dot(at, vec3(12.99, 78.2, 37.7))) * 4375.5), 0.37, alike);
	lp = VERTEX;
	is = UV2;
	down = normalize((inverse(MODEL_MATRIX) * vec4(0.0, -1.0, 0.0, 0.0)).xyz);
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	if (begs > 0.0) {
		vec3 to = CAMERA_POSITION_WORLD - at;
		to.y -= 1.1;
		float near = smoothstep(6.0, 1.6, length(to));
		float t = TIME * (0.8 + seed * 0.7 + near * 0.9);
		// They have been doing it for so long that it has a rhythm.
		vec3 off = vec3(sin(t + seed * 40.0), 0.8 * sin(t * 1.27 + seed * 17.0), 0.0) * 0.05 + vec3(0.0, sin(t * 5.1), cos(t * 4.3)) * 0.012 * near;
		off += normalize(to) * (0.05 + 0.17 * near + 0.05 * sin(t * 1.9 + seed * 9.0));
		wp += off * UV2.x * UV2.x * begs;
	}
	float loose = UV2.x < -0.5 ? -UV2.x - 1.0 : UV2.x;
	if (toils > 0.0) {
		// Two beats of the song to each piece of work, and nobody is quite together.
		float t = TIME * 0.785 * 2.0 + seed * 1.1;
		vec3 ahead = MODEL_MATRIX[2].xyz;
		wp += (ahead * sin(t) * 0.11 + vec3(0.0, 0.07 * cos(t * 2.0), 0.0)) * loose * toils;
		wp += ahead * sin(t - 0.5) * 0.020 * toils * VERTEX.y * VERTEX.y;
	}
	if (walks > 0.0) {
		vec3 ahead = MODEL_MATRIX[2].xyz;
		float leg = smoothstep(0.92, 0.0, VERTEX.y);
		float which = clamp(VERTEX.x / 0.07, -1.0, 1.0);       // one skirt, two legs
		float s = -sin(stride) * which;
		float c = -cos(stride) * which;
		wp += (ahead * s * 0.30 * leg + vec3(0.0, max(c, 0.0) * 0.10 * leg * leg, 0.0)) * walks;
		wp.y += 0.018 * abs(cos(stride)) * walks * (1.0 - leg);
	}
	if (swings > 0.0) {
		float t = TIME * (0.45 + seed * 0.2) + seed * 40.0;
		wp += vec3(sin(t), 0.0, cos(t * 0.87)) * 0.16 * UV2.x * swings;
	}
	VERTEX = (inverse(MODEL_MATRIX) * vec4(wp, 1.0)).xyz;
}

void fragment() {
	Flesh f = flesh(UV * 1.3 + lp.xy * 0.4, seed * 9.0, 0.0);
	vec3 c = f.albedo * mix(vec3(0.95, 1.05, 1.0), vec3(1.25, 1.05, 0.92), seed);
	float weave = texture(skin_noise, lp.xy * vec2(3.0, 9.0) + lp.z * 2.0).r;
	float rag = smoothstep(-0.25, -0.45, is.y + (weave - 0.5) * 0.6) * (1.0 - clothed);
	float covered = max(clothed * step(-0.5, is.x), rag);
	c = mix(c, mix(vec3(0.17, 0.155, 0.13), cloth, clothed) * mix(0.5 + 0.9 * weave, 0.75 + 0.3 * weave, clothed), covered);
	float dirt = texture(skin_noise, lp.zy * 1.7 + seed * 3.0).r;
	c *= mix(mix(0.45, 0.86, clothed), 1.0, smoothstep(0.35, 0.60, dirt));
	// It ran down, whichever way down was.
	vec3 q = lp - down * dot(lp, down);
	float ran = texture(skin_noise, vec2((q.x + q.y * 0.6 + q.z * 0.8) * 1.7 + seed * 5.0, dot(lp, down) * 0.34)).r;
	// And where it was wiped, or lain in, it did not run at all.
	float lay = texture(skin_noise, vec2(lp.x + lp.z * 0.7, lp.y + lp.z * 0.5) * 0.95 + seed * 2.3).r;
	float torn = texture(skin_noise, vec2(lp.x - lp.z, lp.y + lp.z) * 6.0).r - 0.5;
	ran = 0.5 + (mix(ran, lay, 0.62) - 0.5) * 1.30 + torn * 0.10;
	float blood = smoothstep(0.58, 0.51, ran + 0.185 - (is.y < 0.0 ? 0.3 : is.y) * 0.19 * gore) * step(0.02, abs(is.y) * gore);
	blood = max(blood, smoothstep(1.05, 1.25, is.y));
	c = mix(c, mix(vec3(0.22, 0.007, 0.005), vec3(0.10, 0.004, 0.004), dirt), blood * 0.95);
	ALBEDO = c;
	NORMAL_MAP = f.bump;
	NORMAL_MAP_DEPTH = 0.5 * (1.0 - 0.6 * blood);
	ROUGHNESS = settled(mix(mix(max(f.roughness, 0.5), 0.9, covered), 0.34, blood * (1.0 - 0.7 * covered)), NORMAL);
	SPECULAR = mix(0.35, 0.12, covered);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
