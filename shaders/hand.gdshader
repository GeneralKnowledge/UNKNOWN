shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_schlick_ggx;
// UV2.x = distance along the finger, UV2.y = finger length (0 = palm).
// CUSTOM0 = finger base. Fingers bend with constant curvature.
// Feet and torsos use it too: a torso is all palm.
// INSTANCE_CUSTOM: curl, spread, seed, distance walked on the fingertips

#include "flesh.gdshaderinc"
#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

uniform float clings = 0.0;    // 1 for what lives on a breathing wall

varying float seed;
varying float nail;
varying vec3 vn;    // left hands are right hands mirrored: faces cannot be trusted

void vertex() {
	float curl = INSTANCE_CUSTOM.x;
	seed = INSTANCE_CUSTOM.z;
	nail = 0.0;
	if (UV2.y > 0.0) {
		vec3 base = CUSTOM0.xyz;
		vec3 v = VERTEX - base;
		float wob = sin(seed * 40.0 + base.x * 90.0);
		float angle = (curl + wob * 0.22) * 2.6;
		float fan = CUSTOM0.w * (0.6 + INSTANCE_CUSTOM.y * 1.2);
		if (INSTANCE_CUSTOM.w > 0.0) {
			// Fingers as legs: each swings, and lifts while it swings forward.
			float at = INSTANCE_CUSTOM.w + floor(base.x * 9.7 + 9.0) * 2.4;
			fan += sin(at) * 0.26;
			angle -= max(cos(at), 0.0) * 0.55;
		}
		float k = angle / UV2.y;
		float l = clamp(v.y, 0.0, UV2.y);
		float a = k * l;
		float y = abs(k) > 0.001 ? sin(a) / k : l;
		float z = abs(k) > 0.001 ? (1.0 - cos(a)) / k : 0.0;
		float over = v.y - l;
		vec3 q = vec3(v.x, y + sin(a) * v.z + cos(a) * over, -z + cos(a) * v.z - sin(a) * over);
		NORMAL = normalize(vec3(NORMAL.x, cos(a) * NORMAL.y + sin(a) * NORMAL.z, cos(a) * NORMAL.z - sin(a) * NORMAL.y));
		q.xy = mat2(vec2(cos(fan), -sin(fan)), vec2(sin(fan), cos(fan))) * q.xy;
		VERTEX = base + q;
		nail = smoothstep(0.80, 0.86, v.y / UV2.y) * step(0.0, v.z);
	}
	vn = normalize(MODELVIEW_NORMAL_MATRIX * NORMAL);
	if (clings > 0.0) {
		vec3 at = MODEL_MATRIX[3].xyz;
		vec3 up = normalize(MODEL_MATRIX[2].xyz);
		vec3 off = breathe(at, up, air_at(at + up).a, TIME);
		POSITION = PROJECTION_MATRIX * (MODELVIEW_MATRIX * vec4(VERTEX, 1.0) + vec4(mat3(VIEW_MATRIX) * off, 0.0));
	} else {
		POSITION = PROJECTION_MATRIX * MODELVIEW_MATRIX * vec4(VERTEX, 1.0);
	}
}

void fragment() {
	NORMAL = normalize(vn);
	Flesh f = flesh(UV, seed, 0.0);
	ALBEDO = mix(f.albedo, vec3(0.16, 0.12, 0.09), nail * 0.7);
	ROUGHNESS = settled(mix(f.roughness, 0.25, nail), NORMAL);
	SPECULAR = 0.55;
	SSS_STRENGTH = f.sss;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze((INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
