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
uniform float dry = 0.0;         // 1 where one of the two departments is kept that way
uniform float dressing = 0.0;    // 1 for loose pieces: no puddles on those
global uniform vec4 spilt_0;     // where most of it was: place, radius
global uniform vec4 spilt_1;
global uniform vec4 spilt_2;
global uniform vec4 spilt_3;

varying vec3 wp;
varying vec3 wn;
varying vec2 cover;               // tiles or concrete, and whose stripe is on it
varying float bare;              // 1 where it is still rock

void vertex() {
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wn = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	bare = COLOR.r;
	cover = COLOR.gb;
	vec3 off = bare * breathe(wp, wn, air_at(wp + wn * 1.2).a, TIME) * (1.0 - dressing);
	VERTEX += off;
	wp += off;
}

#ifdef LEAN
// One side of three, and which one is a throw of the dice near the corners. The
// sharpness is worked out from the place, since what is next to it may have
// landed on another side.
vec2 side_of(vec3 p, vec3 w) {
	return w.x > 0.5 ? p.zy : (w.y > 0.5 ? p.xz : p.xy);
}

float soft(vec3 p, float size) {
	return log2(max(length(fwidth(p)) * size * 0.6, 0.0001));
}

float tri(vec3 p, vec3 w) {
	return textureLod(rock_noise, side_of(p, w), soft(p, 256.0)).r;
}
#else
float tri(vec3 p, vec3 w) {
	return texture(rock_noise, p.zy).r * w.x + texture(rock_noise, p.xz).r * w.y + texture(rock_noise, p.xy).r * w.z;
}
#endif

float spill(vec4 s) {
	return smoothstep(1.0, 0.45, distance(wp, s.xyz) / max(s.w, 0.01));
}

// Four fingers, dragged. Most of the wall has none.
vec2 clawed(vec2 at) {
	vec2 cell = floor(at / 1.7);
	vec2 h = fract(sin(vec2(dot(cell, vec2(12.99, 78.2)), dot(cell, vec2(39.3, 11.1)))) * 43758.5);
	if (h.x < 0.66) {
		return vec2(0.0);
	}
	vec2 f = (fract(at / 1.7) - 0.5) * 1.7;
	float lean = (h.y - 0.5) * 1.5;
	f = mat2(vec2(cos(lean), sin(lean)), vec2(-sin(lean), cos(lean))) * f;
	f.x += f.y * f.y * 0.20 + 0.012 * sin(f.y * 23.0);
	float each = 0.062 + 0.02 * h.y;
	float finger = floor(f.x / each + 2.0);
	float mine = abs(f.x - (finger - 1.5) * each);
	float on = step(0.0, finger) * step(finger, 3.0);
	float ends = smoothstep(0.52, 0.30, abs(f.y + 0.05 * finger - 0.08));
	return vec2(smoothstep(0.013, 0.004, mine), smoothstep(0.030, 0.010, mine)) * on * ends;
}

// What somebody has put over the rock: tiles, or concrete as it came out of the
// boards. Nobody has to look at three sides of it, so it is cheap as well.
void built(vec4 air, inout vec3 albedo, inout vec3 n, inout float rough) {
	vec3 side = abs(normalize(wn));
	vec2 at = side.y > max(side.x, side.z) ? wp.xz : (side.x > side.z ? wp.zy : wp.xy);
	vec3 square = side.y > max(side.x, side.z) ? vec3(0.0, sign(wn.y), 0.0) : (side.x > side.z ? vec3(sign(wn.x), 0.0, 0.0) : vec3(0.0, 0.0, sign(wn.z)));
	n = normalize(mix(square, normalize(wn), 0.25));
	float standing = step(side.y, max(side.x, side.z));
	float width = length(fwidth(wp)) + 0.0005;
	float old = texture(rock_noise, at * 0.075 + 0.2).r;
	float fine = texture(rock_noise, at * 0.61).r;
	vec3 stripe = mix(vec3(0.26, 0.016, 0.012), vec3(0.018, 0.045, 0.21), cover.y);
	float whose = smoothstep(0.1, 0.4, abs(cover.y - 0.5));
	float band = standing * whose * smoothstep(0.04 + width, 0.04, abs(wp.y - 2.36) - 0.07);
	if (cover.x > 0.5) {
		vec2 size = mix(vec2(0.30, 0.30), vec2(0.30, 0.15), standing);
		vec2 cell = at / size;
		cell.x += 0.5 * standing * step(0.5, fract(floor(cell.y) * 0.5));
		vec2 to = (0.5 - abs(fract(cell) - 0.5)) * size;
		float joint = 1.0 - smoothstep(0.003, 0.004 + width, min(to.x, to.y));
		joint *= clamp(0.02 / width, 0.0, 1.0);
		float each = fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453);
		albedo = vec3(0.37, 0.40, 0.375) * (0.86 + 0.18 * each * clamp(0.08 / width, 0.0, 1.0));
		albedo = mix(albedo, stripe * 1.3, band);
		albedo = mix(albedo, vec3(0.14, 0.135, 0.12), step(0.988, each));
		albedo = mix(albedo, vec3(0.10, 0.095, 0.08), joint * 0.8);
		rough = mix(0.16 + 0.14 * each, 0.8, max(joint, step(0.988, each)));
		n = normalize(n + (vec3(each, fract(each * 7.0), fract(each * 13.0)) - 0.5) * 0.035 * clamp(0.03 / width, 0.0, 1.0));
	} else {
		vec2 cell = at / vec2(2.4, 1.2);
		vec2 to = (0.5 - abs(fract(cell) - 0.5)) * vec2(2.4, 1.2);
		float joint = (1.0 - smoothstep(0.006, 0.010 + width, min(to.x, to.y))) * clamp(0.04 / width, 0.0, 1.0);
		float each = fract(sin(dot(floor(cell), vec2(39.34, 11.13))) * 43758.5453);
		vec2 tie = abs(abs(fract(cell) - 0.5) * vec2(2.4, 1.2) - vec2(0.8, 0.3));
		float hole = standing * (1.0 - smoothstep(0.018, 0.022 + width, length(tie)));
		albedo = vec3(0.235, 0.232, 0.22) * (0.82 + 0.22 * each) * (0.72 + 0.5 * fine);
		albedo = mix(albedo, stripe, band * 0.85);
		albedo *= 1.0 - 0.6 * max(joint, hole);
		rough = 0.86 - 0.25 * smoothstep(0.55, 0.4, old) * (1.0 - standing);
	}
	// It is cleaned every day. It has been a great many days.
	albedo *= mix(1.0, 0.62, smoothstep(0.46, 0.66, old + 0.08 * fine));
	float foot = wp.y - 1.0;
	albedo *= mix(0.6, 1.0, max(1.0 - standing, smoothstep(0.0, 0.35, foot)));
}

void fragment() {
	vec4 air = air_at(wp + normalize(wn) * 0.8);
	if (bare < 0.5) {
		vec3 made;
		vec3 way;
		float dull;
		built(air, made, way, dull);
		float worst = max(max(spill(spilt_0), spill(spilt_1)), max(spill(spilt_2), spill(spilt_3)));
		if (worst > 0.01) {
			float down = smoothstep(0.5, 0.8, way.y);
			float over = abs(way.x) > abs(way.z) ? wp.z : wp.x;
			float ran = smoothstep(0.55, 0.62, texture(rock_noise, vec2(over * 0.42, wp.y * 0.026 + 0.1)).r + worst * 0.09) * smoothstep(4.2, 2.6, wp.y);
			float lies = smoothstep(0.52, 0.56, texture(rock_noise, wp.xz * 0.11 + 0.31).r + worst * 0.11);
			float blood = worst * mix(ran, lies, down) * step(-0.5, way.y);
			made = mix(made, vec3(0.20, 0.006, 0.004), blood * 0.95);
			dull = mix(dull, 0.12, blood);
		}
		ALBEDO = made;
		SPECULAR = 0.45;
		NORMAL = facing(normalize(mat3(VIEW_MATRIX) * way), VIEW);
		ROUGHNESS = settled(dull, NORMAL);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
		FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
	} else {
	vec3 n = normalize(wn);
	vec3 w = pow(abs(n), vec3(4.0));
	w /= w.x + w.y + w.z;
#ifdef LEAN
	float dice = grain(FRAGCOORD.xy) * 0.6 + 0.2;
	w = w.x > dice ? vec3(1.0, 0.0, 0.0) : (w.x + w.y > dice ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0));
#endif
	vec3 q = wp * 0.16;
	float a = tri(q * 0.55, w);
	float b = tri(q * 2.7, w);
	float damp = clamp(air.b * 0.9 + 0.1, 0.0, 1.0);
	// Hollows in the floor fill up.
	float pool = smoothstep(0.90, 0.975, n.y) * smoothstep(0.62 - damp * 0.14, 0.68 - damp * 0.14, texture(rock_noise, wp.xz * 0.045 + 0.13).r + b * 0.05);
	pool *= 1.0 - dressing;
	float stored = dry * step(-26.5, wp.x) * step(wp.x, 27.4) * step(abs(wp.z - 98.0), 3.2);
	pool *= 1.0 - stored;

#ifdef LEAN
	vec3 bx = textureLod(rock_bump, side_of(q, w), soft(q, 512.0)).xyz * 2.0 - 1.0;
	bx.xy += (textureLod(rock_bump, side_of(q, w) * 4.3, soft(q * 4.3, 512.0)).xy * 2.0 - 1.0) * 0.6;
	vec3 by = bx;
	vec3 bz = bx;
#else
	vec3 bx = texture(rock_bump, q.zy).xyz * 2.0 - 1.0;
	vec3 by = texture(rock_bump, q.xz).xyz * 2.0 - 1.0;
	vec3 bz = texture(rock_bump, q.xy).xyz * 2.0 - 1.0;
	vec3 dx = texture(rock_bump, q.zy * 4.3).xyz * 2.0 - 1.0;
	vec3 dy = texture(rock_bump, q.xz * 4.3).xyz * 2.0 - 1.0;
	vec3 dz = texture(rock_bump, q.xy * 4.3).xyz * 2.0 - 1.0;
	bx.xy += dx.xy * 0.6;
	by.xy += dy.xy * 0.6;
	bz.xy += dz.xy * 0.6;
#endif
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
	wet *= 1.0 - stored;
	c = mix(c, vec3(0.30, 0.275, 0.23) * (0.6 + 0.6 * b), stored * smoothstep(0.55, 0.9, n.y) * 0.85);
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
		float thin = 0.0;
#ifndef LEAN
		thin = smoothstep(0.012, 0.002, abs(tri(q * 3.1 + 0.4, w) - 0.5)) * close;
#endif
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
	// What has been done in here. It has run down the walls and it is still wet.
	vec3 flat_n = normalize(wn);
	float stood = smoothstep(0.80, 0.45, abs(flat_n.y));
	float across_wall = abs(flat_n.x) > abs(flat_n.z) ? wp.z : wp.x;
	float worst = max(max(spill(spilt_0), spill(spilt_1)), max(spill(spilt_2), spill(spilt_3)));
	float shed = smoothstep(0.49, 0.60, texture(rock_noise, vec2(wp.x * 0.023 + wp.y * 0.011, wp.z * 0.023 + 0.4)).r + air.a * 0.05 + worst * 0.16);
	// Parts is kept dry, except where something is being done. The store is always dry.
	float parts = dry * step(28.5, wp.z) * step(-44.0, wp.x);
	shed *= mix(1.0, 0.25 + 0.75 * worst, parts) * (1.0 - stored);
	vec2 mark = clawed(vec2(across_wall, wp.y)) * stood * smoothstep(16.0, 9.0, distance(wp, CAMERA_POSITION_WORLD)) * (1.0 - dressing);
	ALBEDO *= 1.0 - 0.75 * mark.x;
	if (shed > 0.01) {
		float sheet = texture(rock_noise, vec2(across_wall * 0.42 + a * 0.10, wp.y * 0.026)).r;
		float threads = texture(rock_noise, vec2(across_wall * 2.1 + a * 0.16, wp.y * 0.040 - TIME * 0.004)).r;
		float ran = smoothstep(0.53, 0.60, sheet * 0.55 + threads * 0.45 + shed * 0.045 - 0.02) * stood;
		float down = smoothstep(0.25, 0.7, flat_n.y);
		float lies = smoothstep(0.54, 0.60, a * 0.75 + b * 0.25 + worst * 0.12) * down;
		// Drops, on their way.
		float drop = 0.0;
#ifndef LEAN
		drop = smoothstep(0.60, 0.68, texture(rock_noise, vec2(across_wall * 2.9, wp.y * 0.16 + TIME * 0.030)).r) * ran;
#endif
		float blood = shed * max(max(ran, lies), max(pool, mark.y * 0.9));
		vec3 red = mix(vec3(0.19, 0.005, 0.004), vec3(0.42, 0.014, 0.008), drop * 0.7 + 0.3 * smoothstep(0.4, 0.7, threads));
		ALBEDO = mix(ALBEDO, red, blood * 0.94);
		ROUGHNESS = mix(ROUGHNESS, 0.24 + 0.16 * b, blood);
		SPECULAR = mix(SPECULAR, 0.34, blood);
		NORMAL = normalize(mix(NORMAL, normalize(mat3(VIEW_MATRIX) * mix(rough_n, flat_n, 0.70)), blood * (1.0 - pool)));
	}
	NORMAL = facing(NORMAL, VIEW);
	ROUGHNESS = settled(ROUGHNESS, NORMAL);
	if (pool > 0.01) {
		// Still water gives back the lit air above it.
		vec3 eye = CAMERA_POSITION_WORLD;
		vec3 dir = reflect(normalize(wp - eye), n);
#ifdef LEAN
		EMISSION += light_in(wp + dir * 3.0) * air_colour(air.a) * pool * 0.45;
#else
		EMISSION += haze(wp, dir, 16.0, 0.5, TIME).rgb * pool * 1.2;
#endif
	}
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
	}
}
