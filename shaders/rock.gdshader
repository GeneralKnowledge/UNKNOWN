shader_type spatial;
render_mode diffuse_burley;
// The inside of the cave, triplanar. Near the surface it is wet limestone, with
// water lying in its hollows. Further in the stone is a rind over something
// else, and then there is no stone: folds, muscle, membrane and vessels, which
// move with a heartbeat.

#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

uniform sampler2D rock_noise : repeat_enable, filter_linear_mipmap;
uniform sampler2D rock_bump : hint_normal, repeat_enable, filter_linear_mipmap;
uniform float dressing = 0.0;    // 1 for loose pieces: no puddles on those

varying vec3 wp;
varying vec3 wn;

void vertex() {
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wn = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	vec3 off = breathe(wp, wn, air_at(wp + wn * 1.2).a, TIME) * (1.0 - dressing);
	VERTEX += off;
	wp += off;
}

float tri(vec3 p, vec3 w) {
	return texture(rock_noise, p.zy).r * w.x + texture(rock_noise, p.xz).r * w.y + texture(rock_noise, p.xy).r * w.z;
}

void fragment() {
	vec4 air = air_at(wp + normalize(wn) * 0.8);
	vec3 n = normalize(wn);
	vec3 w = pow(abs(n), vec3(4.0));
	w /= w.x + w.y + w.z;
	vec3 q = wp * 0.16;
	float a = tri(q * 0.55, w);
	float b = tri(q * 2.7, w);
	float damp = clamp(air.b * 0.9 + 0.1, 0.0, 1.0);
	// Hollows in the floor fill up.
	float pool = smoothstep(0.90, 0.975, n.y) * smoothstep(0.62 - damp * 0.14, 0.68 - damp * 0.14, texture(rock_noise, wp.xz * 0.045 + 0.13).r + b * 0.05);
	pool *= 1.0 - dressing;

	vec3 bx = texture(rock_bump, q.zy).xyz * 2.0 - 1.0;
	vec3 by = texture(rock_bump, q.xz).xyz * 2.0 - 1.0;
	vec3 bz = texture(rock_bump, q.xy).xyz * 2.0 - 1.0;
	vec3 dx = texture(rock_bump, q.zy * 4.3).xyz * 2.0 - 1.0;
	vec3 dy = texture(rock_bump, q.xz * 4.3).xyz * 2.0 - 1.0;
	vec3 dz = texture(rock_bump, q.xy * 4.3).xyz * 2.0 - 1.0;
	bx.xy += dx.xy * 0.6;
	by.xy += dy.xy * 0.6;
	bz.xy += dz.xy * 0.6;
	vec3 rough_n = normalize(n + (vec3(0.0, bx.y, bx.x) * w.x + vec3(by.x, 0.0, by.y) * w.y + vec3(bz.x, bz.y, 0.0) * w.z) * 1.5);
	vec2 rip = (texture(rock_bump, wp.xz * 0.35 + TIME * 0.012).xy + texture(rock_bump, wp.zx * 0.27 - TIME * 0.010).xy - 1.0) * 0.05;
	n = normalize(mix(rough_n, normalize(vec3(rip.x, 1.0, rip.y)), pool));
	NORMAL = normalize(mat3(VIEW_MATRIX) * n);

	// Strata, seep stains, cracks, and damp where water would gather.
	float strata = texture(rock_noise, vec2(wp.y * 0.13 + a * 0.2, 0.3)).r;
	vec3 c = mix(vec3(0.080, 0.082, 0.080), vec3(0.190, 0.180, 0.155), strata);
	c = mix(c, vec3(0.055, 0.070, 0.058), smoothstep(0.45, 0.75, a) * 0.6);
	// Beds, laid down one on another, tilted since. Some are paler, some softer.
	float bed = dot(wp, vec3(0.10, 1.15, 0.17)) + a * 1.7 + strata * 0.8;
	float layer = fract(sin(floor(bed) * 12.9898) * 43.7585);
	float ledge = smoothstep(0.86, 1.0, fract(bed)) * (1.0 - abs(n.y));
	c *= mix(vec3(0.72, 0.74, 0.80), vec3(1.30, 1.18, 1.00), layer);
	c *= 1.0 - 0.55 * ledge;
	c *= 0.55 + b * 0.9;
	float seam = abs(tri(q * 0.9 + 0.37, w) - 0.5);
	float crack = 1.0 - smoothstep(0.0, 0.018 + b * 0.012, seam);
	// Where water has been through a crack for long enough it has filled it.
	float filled = smoothstep(0.46, 0.56, a);
	float calcite = crack * filled;
	c *= mix(1.0, 0.22, crack * (1.0 - filled));
	c = mix(c, vec3(0.40, 0.375, 0.32), calcite * 0.8);
	// Iron, washed down the walls from somewhere above.
	float run = texture(rock_noise, vec2((wp.x + wp.z) * 0.11, wp.y * 0.018 + 0.6)).r;
	float rust = smoothstep(0.55, 0.72, run) * (1.0 - smoothstep(0.55, 0.85, n.y));
	c = mix(c, vec3(0.175, 0.085, 0.035) * (0.5 + b), rust * 0.55);
	float wet = smoothstep(0.62, 0.40, a - damp * 0.22 + b * 0.10);
	wet = max(wet * damp, smoothstep(0.5, 0.7, a) * 0.6);
	wet = max(wet, rust * 0.5 * damp);
	c *= 1.0 - wet * 0.45;
	ALBEDO = c * (1.0 - pool * 0.72);
	ROUGHNESS = mix(mix(mix(0.96, 0.80, layer), 0.30, max(wet, calcite * 0.7)), 0.035, pool);
	SPECULAR = mix(0.35, 0.6, max(wet, pool));
	EMISSION = vec3(0.0);

	// How much of this is not stone. It breaks through in patches.
	float flesh = smoothstep(0.50, 0.60, air.a * 1.08 + (a - 0.5) * 0.9 + (b - 0.5) * 0.15);
	if (flesh > 0.0) {
		// Folds: long, wandering, lying across the way through.
		float bend = tri(q * 0.8 + 0.5, w);
		float along = dot(wp, vec3(0.55, 0.85, 0.45)) + bend * 5.0;
		float fold = 0.5 + 0.5 * sin(along * 3.4);
		float slope = cos(along * 3.4);
		// Seen across a hall, only the great ribs are left of all this.
		float across = smoothstep(9.0, 30.0, distance(wp, CAMERA_POSITION_WORLD));
		float arch = wp.z * 1.05 + bend * 1.6;
		float rib = pow(0.5 + 0.5 * cos(arch), 3.0) * (1.0 - smoothstep(0.5, 0.85, n.y));
		rough_n = normalize(mix(rough_n, n + vec3(0.0, 0.0, sin(arch)) * 0.55 * (1.0 - smoothstep(0.5, 0.85, n.y)), max(across, 0.35)));
		vec3 fold_n = normalize(rough_n * 0.55 + n * 0.45 + vec3(0.55, 0.85, 0.45) * -slope * 0.42 * (1.0 - pool) * (1.0 - across * 0.85));
		float fibre = tri(vec3(wp.x * 1.4 + along * 0.1, wp.y * 0.25, wp.z * 1.4) * 0.8, w);
		vec3 meat = mix(vec3(0.17, 0.030, 0.026), vec3(0.30, 0.105, 0.085), fold * 0.7 + fibre * 0.5 - 0.1);
		meat = mix(meat, vec3(0.36, 0.27, 0.19), smoothstep(0.54, 0.68, bend) * 0.75);            // fat and fascia
		meat = mix(meat, vec3(0.10, 0.045, 0.075), smoothstep(0.56, 0.70, tri(q * 1.3 + 0.7, w)) * 0.8); // bruise
		meat *= mix(0.35 + 0.65 * smoothstep(0.0, 0.45, fold), 0.75, across);
		meat = mix(meat * mix(1.0, 0.45, across), vec3(0.34, 0.27, 0.19), rib * mix(0.25, 0.75, across));
		float vessel = abs(tri(q * 0.62 + 0.11, w) - 0.5);
		float thick = smoothstep(0.030, 0.012, vessel);
		// Fine detail only where it can be made out.
		float close = smoothstep(34.0, 8.0, distance(wp, CAMERA_POSITION_WORLD));
		float thin = smoothstep(0.012, 0.002, abs(tri(q * 3.1 + 0.4, w) - 0.5)) * close;
		meat = mix(meat, vec3(0.060, 0.012, 0.030), max(thick, thin * 0.7));
		ALBEDO = mix(ALBEDO, meat * (1.0 - pool * 0.8), flesh);
		ROUGHNESS = mix(ROUGHNESS, mix(0.20 + 0.32 * b + 0.35 * across, 0.05, pool), flesh);
		SPECULAR = mix(SPECULAR, 0.6, flesh);
		NORMAL = normalize(mat3(VIEW_MATRIX) * mix(n, fold_n, flesh));
		// Something in the vessels gives a little light, just after the beat.
		EMISSION += vec3(0.090, 0.075, 0.016) * thin * flesh * smoothstep(0.45, 0.7, a) * (0.25 + pulse);
		EMISSION += vec3(0.055, 0.006, 0.004) * thick * flesh * pulse;
		// The torn edge where the stone gives out.
		ALBEDO *= mix(1.0, 0.25, smoothstep(0.0, 0.5, flesh) * smoothstep(1.0, 0.5, flesh));
	}
	NORMAL = facing(NORMAL, VIEW);
	ROUGHNESS = settled(ROUGHNESS, NORMAL);
	if (pool > 0.01) {
		// Still water gives back the lit air above it.
		vec3 eye = CAMERA_POSITION_WORLD;
		vec3 dir = reflect(normalize(wp - eye), n);
		EMISSION += haze(wp, dir, 16.0, 0.5, TIME).rgb * pool * 1.2;
	}
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
