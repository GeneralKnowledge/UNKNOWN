shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_schlick_ggx;
// A bag that fills and empties, and what trails from it.
// UV2.x = 0 on the bag, then distance along a trailing part. UV2.y = its place
// round the rim. INSTANCE_CUSTOM: fill, alarm, seed, speed

#include "flesh.gdshaderinc"
#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

varying float seed;
varying float thin;
varying float fill;

void vertex() {
	seed = INSTANCE_CUSTOM.z;
	fill = INSTANCE_CUSTOM.x;
	float t = TIME * 0.9 + seed * 7.0;
	float wide = mix(0.70, 1.12, fill);
	if (UV2.x <= 0.0) {
		float low = smoothstep(0.35, -0.45, VERTEX.y);
		// The rim draws in last.
		VERTEX.xz *= mix(1.0, wide, 0.55 + 0.45 * low);
		VERTEX.y *= mix(1.22, 0.92, fill);
		VERTEX += NORMAL * 0.018 * sin(t * 2.0 + VERTEX.y * 9.0);
	} else {
		float along = UV2.x;
		VERTEX.xz *= mix(wide, 1.0, min(along, 1.0));
		float lag = along * 2.6;
		VERTEX.x += along * 0.22 * sin(t - lag + UV2.y * 6.3);
		VERTEX.z += along * 0.22 * cos(t * 0.8 - lag + UV2.y * 9.1);
		VERTEX.y *= mix(1.0, 0.72, INSTANCE_CUSTOM.y);
	}
	thin = UV2.x;
}

void fragment() {
	vec3 n = normalize(FRONT_FACING ? NORMAL : -NORMAL);
	NORMAL = n;
	Flesh f = flesh(UV * 1.3, seed, 0.15);
	float edge = pow(1.0 - abs(dot(n, normalize(VIEW))), 2.0);
	// Thin enough to be lit from the other side.
	ALBEDO = mix(f.albedo * vec3(1.05, 0.85, 0.80), vec3(0.62, 0.42, 0.34), edge * 0.6);
	ROUGHNESS = settled(0.34, n);
	SPECULAR = 0.5;
	EMISSION = vec3(0.16, 0.060, 0.035) * (0.05 + 0.30 * edge) * (0.35 + 0.65 * fill) * (1.0 - min(thin, 0.8));
	SSS_STRENGTH = 0.6;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze((INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
