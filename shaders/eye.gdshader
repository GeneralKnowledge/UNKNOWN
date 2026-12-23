shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
// An eye without a face. Looks along +Z; the lid is skin that closes over it.
// INSTANCE_CUSTOM: lid (1 closed), yaw, pitch, seed

#include "flesh.gdshaderinc"
#include "haze.gdshaderinc"

varying vec3 dir;
varying float lid;
varying float seed;
varying vec2 gaze;

void vertex() {
	dir = VERTEX;
	lid = INSTANCE_CUSTOM.x;
	gaze = INSTANCE_CUSTOM.yz;
	seed = INSTANCE_CUSTOM.w;
}

void fragment() {
	vec3 d = normalize(dir);
	float slit = abs(d.y + 0.10) / max(1.05 - abs(d.x) * 0.55, 0.1);
	float shut = smoothstep(0.0, 0.05, slit - mix(0.62, -0.06, lid)) + step(d.z, 0.05);
	Flesh f = flesh(d.xy * 0.3 + d.z * 0.1, seed, clamp(1.0 - abs(slit - 0.66) * 5.0, 0.0, 0.8));
	if (shut > 0.5) {
		ALBEDO = f.albedo;
		ROUGHNESS = f.roughness;
		SSS_STRENGTH = f.sss;
	} else {
		vec3 at = normalize(vec3(sin(gaze.x), -sin(gaze.y), cos(gaze.x) * cos(gaze.y)));
		float a = acos(clamp(dot(d, at), -1.0, 1.0));
		float red = texture(skin_noise, d.xy * 1.4 + seed).r;
		vec3 white = mix(vec3(0.72, 0.66, 0.55), vec3(0.45, 0.07, 0.05), smoothstep(0.45, 1.3, a) * (0.4 + red * 0.6));
		vec3 iris = mix(vec3(0.32, 0.34, 0.30), vec3(0.09, 0.08, 0.07), smoothstep(0.22, 0.42, a));
		ALBEDO = mix(vec3(0.004), mix(iris, white, smoothstep(0.42, 0.47, a)), smoothstep(0.17, 0.21, a));
		ROUGHNESS = 0.08;
		SPECULAR = 0.8;
		EMISSION = vec3(0.5, 0.42, 0.3) * 0.012 * smoothstep(0.42, 0.2, a);
	}
	ROUGHNESS = settled(ROUGHNESS, NORMAL);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze((INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
