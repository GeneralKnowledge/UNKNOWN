shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
// UV2.x = distance along the finger, UV2.y = finger length (0 = palm).
// CUSTOM0 = finger base. Fingers bend with constant curvature.
// INSTANCE_CUSTOM: curl, spread, seed, -

#include "flesh.gdshaderinc"

varying float seed;
varying float nail;

void vertex() {
	float curl = INSTANCE_CUSTOM.x;
	seed = INSTANCE_CUSTOM.z;
	nail = 0.0;
	if (UV2.y > 0.0) {
		vec3 base = CUSTOM0.xyz;
		vec3 v = VERTEX - base;
		float wob = sin(seed * 40.0 + base.x * 90.0);
		float angle = (curl + wob * 0.22) * 2.6;
		float k = angle / UV2.y;
		float l = clamp(v.y, 0.0, UV2.y);
		float a = k * l;
		float y = abs(k) > 0.001 ? sin(a) / k : l;
		float z = abs(k) > 0.001 ? (1.0 - cos(a)) / k : 0.0;
		float over = v.y - l;
		vec3 q = vec3(v.x, y + sin(a) * v.z + cos(a) * over, -z + cos(a) * v.z - sin(a) * over);
		NORMAL = normalize(vec3(NORMAL.x, cos(a) * NORMAL.y + sin(a) * NORMAL.z, cos(a) * NORMAL.z - sin(a) * NORMAL.y));
		float fan = CUSTOM0.w * (0.6 + INSTANCE_CUSTOM.y * 1.2) ;
		q.xy = mat2(vec2(cos(fan), -sin(fan)), vec2(sin(fan), cos(fan))) * q.xy;
		VERTEX = base + q;
		nail = smoothstep(0.80, 0.86, v.y / UV2.y) * step(0.0, v.z);
	}
}

void fragment() {
	Flesh f = flesh(UV, seed, 0.0);
	ALBEDO = mix(f.albedo, vec3(0.16, 0.12, 0.09), nail * 0.7);
	ROUGHNESS = mix(f.roughness, 0.25, nail);
	SPECULAR = 0.55;
	SSS_STRENGTH = f.sss;
}
