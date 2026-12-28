shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled;
// Ground, bark, stone, and people, depending on `what`.

#include "grove.gdshaderinc"

uniform int what = 0;            // 0 ground, 1 bark, 2 stone, 3 somebody

varying vec3 wp;
varying vec3 n;
varying float who;

void vertex() {
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	n = normalize(mat3(MODEL_MATRIX) * NORMAL);
	who = speck(MODEL_MATRIX[3].xz);
	VERTEX = VERTEX;
	wp -= vec3(0.0, 500.0, 0.0);
}

void fragment() {
	vec3 m = normalize(n);
	float a = texture(rock_noise, wp.xz * 0.23).r;
	float b = texture(rock_noise, wp.xz * 1.7).r;
	vec3 c;
	float gloss = 0.0;
	if (what == 0) {
		float path = smoothstep(1.5, 0.5, abs(wp.x - 0.9 * sin(wp.z * 0.21)) + (a - 0.5) * 1.6) * step(-22.0, wp.z);
		vec3 moss = mix(vec3(0.030, 0.060, 0.014), vec3(0.090, 0.125, 0.028), b);
		vec3 litter = mix(vec3(0.060, 0.042, 0.026), vec3(0.150, 0.108, 0.064), texture(rock_noise, wp.xz * 3.1).r);
		c = mix(mix(moss, litter, smoothstep(0.52, 0.66, a)), litter, path);
	} else if (what == 1) {
		vec2 q = vec2(atan(m.x, m.z) * 1.1, wp.y * 0.22);
		float ridge = texture(rock_noise, q * vec2(2.0, 1.0) + who * 7.0).r;
		float fine = texture(rock_noise, q * vec2(5.0, 2.2) + who * 3.0).r;
		c = mix(vec3(0.030, 0.022, 0.015), vec3(0.150, 0.112, 0.075), smoothstep(0.30, 0.68, ridge * 0.55 + fine * 0.45));
		c = mix(c, vec3(0.050, 0.095, 0.018), smoothstep(2.6, 0.0, wp.y + a * 2.0) * 0.8 * smoothstep(0.35, 0.6, fine));
	} else if (what == 2) {
		float s = texture(rock_noise, wp.xy * 0.4 + wp.z * 0.3).r;
		c = mix(vec3(0.012), vec3(0.075, 0.070, 0.060), s);
	} else {
		// They have been standing there all along.
		if (speck(floor(FRAGCOORD.xy)) > smoothstep(0.35, 0.75, truth) * 1.02 - 0.01) {
			discard;
		}
		c = vec3(0.050, 0.020, 0.012) * (0.5 + texture(rock_noise, vec2(wp.x * 4.0 + wp.z * 4.0, wp.y * 0.7)).r);
	}
	vec3 sun = normalize(SUN);
	float day = clamp(dot(m, sun) * 0.8 + 0.2, 0.0, 1.0) * dapple(wp);
	vec3 v = normalize(CAMERA_POSITION_WORLD - vec3(0.0, 500.0, 0.0) - wp);
	float edge = pow(1.0 - clamp(dot(m, v), 0.0, 1.0), 3.0) * float(what != 0);
	vec3 shade = mix(vec3(0.80, 0.90, 0.75), vec3(0.30, 0.10, 0.05), truth);
	vec3 light = mix(vec3(4.0, 3.35, 2.1), vec3(3.4, 1.15, 0.28), truth);
	c = c * (shade + light * day) + light * edge * 0.05 * max(dot(-v, sun) + 0.6, 0.0);
	// What is under the bark, and under the leaves on the ground.
	float crack = texture(rock_noise, what == 0 ? wp.xz * 0.6 : vec2(wp.x + wp.z, wp.y * 0.4) * 0.7).r;
	float ember = smoothstep(0.66 - 0.10 * truth, 0.70, crack + (b - 0.5) * 0.12) * smoothstep(0.25, 0.9, truth) * float(what != 3);
	c = mix(c, c * 0.25, truth * float(what != 3)) + vec3(1.0, 0.25, 0.03) * ember * (0.6 + 0.4 * sin(TIME * 1.7 + crack * 40.0));
	ALBEDO = through_air(c, wp, CAMERA_POSITION_WORLD - vec3(0.0, 500.0, 0.0));
}
