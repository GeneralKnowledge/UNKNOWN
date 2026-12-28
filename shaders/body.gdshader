shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx, cull_disabled;
// Somebody. Bodies from BodyForge: UV2.x is how much of it moves, UV2.y how
// much blood is on it.

#include "flesh.gdshaderinc"
#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

uniform float begs = 0.0;        // 1: the arms go to whoever is passing
uniform float swings = 0.0;      // 1: hangs from something
uniform float gore = 1.0;
uniform vec3 cloth : source_color = vec3(0.0);
uniform float clothed = 0.0;     // 1: dressed the way you are
uniform float alike = 0.0;       // 1: every one of them is the same person

varying vec3 wp;
varying vec3 lp;
varying float seed;
varying vec2 is;

void vertex() {
	vec3 at = MODEL_MATRIX[3].xyz;
	seed = mix(fract(sin(dot(at, vec3(12.99, 78.2, 37.7))) * 4375.5), 0.37, alike);
	lp = VERTEX;
	is = UV2;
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
	float ran = texture(skin_noise, vec2((wp.x + wp.z) * 2.3 + seed * 5.0, wp.y * 0.30)).r;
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
