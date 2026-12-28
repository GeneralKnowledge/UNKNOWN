shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx, cull_disabled, skip_vertex_transform;
// The things on the walls. Not quite plants. They breathe, and they dim when
// something large goes by.

#include "flesh.gdshaderinc"
#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

uniform vec4 hush = vec4(0.0, -100.0, 0.0, 6.0);   // what they shrink from, how far

uniform float writhe = 0.0;      // 1: long, and never still
uniform vec3 tint : source_color = vec3(1.0);

varying vec3 wp;
varying float tip;
varying float seed;
varying float calm;

void vertex() {
	vec3 at = MODEL_MATRIX[3].xyz;
	seed = fract(sin(dot(at, vec3(12.99, 78.2, 37.7))) * 4375.5);
	calm = smoothstep(hush.w * 0.4, hush.w, distance(at, hush.xyz));
	tip = UV.y;
	float swell = 1.0 + (0.08 * sin(TIME * (0.7 + seed * 0.5) + seed * 40.0) + 0.10 * pulse) * calm;
	VERTEX.xz *= swell * mix(0.72, 1.0, calm);
	VERTEX.xz += vec2(sin(TIME * 0.6 + seed * 30.0), cos(TIME * 0.5 + seed * 17.0)) * 0.05 * tip * tip;
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	vec3 out_of = normalize(MODEL_MATRIX[1].xyz);
	wp += breathe(at, out_of, air_at(at + out_of).a, TIME);
	if (writhe > 0.0) {
		// Slow, from the root outward, like something under a sheet.
		float tall = length(MODEL_MATRIX[1].xyz);
		vec3 a = normalize(MODEL_MATRIX[0].xyz);
		vec3 b = normalize(MODEL_MATRIX[2].xyz);
		float t = TIME * (0.55 + seed * 0.5);
		float give = tip * tip * tall * 0.34 * mix(0.25, 1.0, calm) * writhe;
		wp += a * sin(t + tip * 4.0 + seed * 50.0) * give + b * cos(t * 0.83 + tip * 5.0 + seed * 31.0) * give;
	}
	VERTEX = (VIEW_MATRIX * vec4(wp, 1.0)).xyz;
	NORMAL = normalize(MODELVIEW_NORMAL_MATRIX * NORMAL);
}

void fragment() {
	Flesh f = flesh(vec2(UV.x * 1.4, UV.y * 1.2), seed * 9.0, 1.0 - tip);
	ALBEDO = mix(f.albedo * vec3(0.75, 0.8, 0.6), vec3(0.22, 0.13, 0.08), smoothstep(0.6, 1.0, tip) * 0.6 * (1.0 - writhe)) * tint;
	ROUGHNESS = settled(0.32, NORMAL + f.bump * 1.6);
	SPECULAR = 0.6;
	NORMAL_MAP = f.bump;
	NORMAL_MAP_DEPTH = 0.8;
	SSS_STRENGTH = 0.5;
	float beat = 0.35 + 0.25 * sin(TIME * 0.9 + seed * 6.0) + 0.6 * pulse;
	EMISSION = (1.0 - writhe) * vec3(0.30, 0.27, 0.055) * smoothstep(0.70, 1.0, tip) * beat * calm * pow(seed, 3.0) * 0.30;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
