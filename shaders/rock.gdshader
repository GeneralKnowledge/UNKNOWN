shader_type spatial;
render_mode diffuse_burley;
// Wet limestone, triplanar.

uniform sampler2D rock_noise : repeat_enable, filter_linear_mipmap;
uniform sampler2D rock_bump : hint_normal, repeat_enable, filter_linear_mipmap;

varying vec3 wp;
varying vec3 wn;

void vertex() {
	wp = VERTEX;
	wn = NORMAL;
}

float tri(vec3 p, vec3 w) {
	return texture(rock_noise, p.zy).r * w.x + texture(rock_noise, p.xz).r * w.y + texture(rock_noise, p.xy).r * w.z;
}

void fragment() {
	vec3 n = normalize(wn);
	vec3 w = pow(abs(n), vec3(4.0));
	w /= w.x + w.y + w.z;
	vec3 q = wp * 0.16;
	vec3 bx = texture(rock_bump, q.zy).xyz * 2.0 - 1.0;
	vec3 by = texture(rock_bump, q.xz).xyz * 2.0 - 1.0;
	vec3 bz = texture(rock_bump, q.xy).xyz * 2.0 - 1.0;
	vec3 dx = texture(rock_bump, q.zy * 4.3).xyz * 2.0 - 1.0;
	vec3 dy = texture(rock_bump, q.xz * 4.3).xyz * 2.0 - 1.0;
	vec3 dz = texture(rock_bump, q.xy * 4.3).xyz * 2.0 - 1.0;
	bx.xy += dx.xy * 0.6;
	by.xy += dy.xy * 0.6;
	bz.xy += dz.xy * 0.6;
	n = normalize(n + (vec3(0.0, bx.y, bx.x) * w.x + vec3(by.x, 0.0, by.y) * w.y + vec3(bz.x, bz.y, 0.0) * w.z) * 1.3);
	NORMAL = normalize(mat3(VIEW_MATRIX) * n);
	float a = tri(q * 0.55, w);
	float b = tri(q * 2.7, w);
	// Strata, seep stains, and damp where water would gather.
	float strata = texture(rock_noise, vec2(wp.y * 0.13 + a * 0.2, 0.3)).r;
	vec3 c = mix(vec3(0.105, 0.095, 0.085), vec3(0.24, 0.205, 0.165), strata);
	c = mix(c, vec3(0.07, 0.075, 0.07), smoothstep(0.45, 0.75, a) * 0.5);
	c *= 0.6 + b * 0.8;
	float damp = smoothstep(0.50, 0.70, a + max(n.y, 0.0) * 0.06);
	ALBEDO = c * (1.0 - damp * 0.35);
	ROUGHNESS = mix(0.95, 0.46, damp * (0.5 + b));
	SPECULAR = 0.35;
}
