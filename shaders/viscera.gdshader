shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx, cull_disabled;
// What was inside, hung up. It has not been told yet: something still goes
// along it now and again.

#include "flesh.gdshaderinc"
#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

uniform vec3 told : source_color = vec3(1.0);   // how dark it has gone

varying vec3 wp;
varying float seed;

void vertex() {
	vec3 at = MODEL_MATRIX[3].xyz;
	seed = fract(sin(dot(at, vec3(12.99, 78.2, 37.7))) * 4375.5);
	// A swallow, going down it.
	float went = fract(TIME * (0.05 + 0.04 * seed) + seed * 7.0) * 1.5 - 0.25;
	VERTEX += NORMAL * exp(-pow((UV.y - went) * 13.0, 2.0)) * 0.035;
	VERTEX.z += sin(TIME * (0.6 + seed * 0.4) + seed * 30.0) * 0.02 * UV2.x;
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	Flesh f = flesh(vec2(UV.x * 0.5, UV.y * 2.2), seed * 9.0, 0.0);
	float fat = texture(skin_noise, vec2(UV.x * 0.7, UV.y * 1.3) + seed * 5.0).r;
	vec3 c = mix(f.albedo * vec3(0.95, 0.40, 0.36), vec3(0.42, 0.27, 0.15), smoothstep(0.56, 0.70, fat) * 0.7);
	ALBEDO = mix(c, vec3(0.13, 0.004, 0.003), smoothstep(0.50, 0.62, f.bump.x * 0.4 + fat * 0.6 + 0.02)) * told;
	NORMAL_MAP = f.bump;
	NORMAL_MAP_DEPTH = 0.7;
	ROUGHNESS = settled(0.13, NORMAL + f.bump * 0.8);
	SPECULAR = 0.65;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
