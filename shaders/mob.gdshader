shader_type spatial;
render_mode diffuse_burley, world_vertex_coords;
// Hundreds of them, all going the same way. Each is at a place along the hall
// that only depends on when it is, so nobody has to be told where to walk.
// INSTANCE_CUSTOM: how far along to begin with, which lane, somebody's own

#include "haze.gdshaderinc"

uniform sampler2D rock_noise : repeat_enable, filter_linear_mipmap;
uniform vec3 origin;             // middle of the hall where they come in, on the floor
uniform float reach = 19.9;      // metres to walk
uniform float wide = 10.0;       // half the width they start from
uniform float tight = 5.2;       // and end at
uniform float gone = 0.0;        // metres walked since the beginning
uniform float edge = 17.5;        // metres along, where the floor stops
uniform vec3 you;                // they make a little room
uniform vec2 between = vec2(0.0, 999.0);   // only those this far from you
uniform float beat = 0.8;

varying vec3 wp;
varying vec3 lp;
varying float who;

void vertex() {
	who = INSTANCE_CUSTOM.z;
	float s = mod(INSTANCE_CUSTOM.x * reach + gone, reach);
	float t = TIME / beat * 3.14159 + who * 1.3;
	vec3 at = origin;
	at.z += s;
	// Out of four doors on each side, and then wherever there is room.
	float k = abs(INSTANCE_CUSTOM.y) * 3.999;
	float door = sign(INSTANCE_CUSTOM.y) * (4.2 + 2.1 * floor(k) + (fract(k) - 0.5) * 1.1);
	float spread = smoothstep(1.2, 4.5, s);
	at.x += mix(door, INSTANCE_CUSTOM.y * mix(wide, tight, smoothstep(0.0, edge, s)), spread) + sin(who * 40.0) * 0.12 * spread;
	// Shoulder to shoulder, and none of them quite steady.
	at.x += sin(t * 0.5 + who * 9.0) * 0.05;
	vec2 off = at.xz - you.xz;
	float d = length(off);
	bool mine_to_draw = d >= between.x && d < between.y;
	at.xz += off / max(d, 0.01) * max(0.62 - d, 0.0);
	float over = max(s - edge, 0.0);
	at.y -= over * over * 0.55;
	float lean = 0.05 + 0.03 * sin(t) + min(over * 0.55, 1.2);
	float turn = sin(who * 63.0) * 0.16 + sin(t * 0.31 + who * 20.0) * 0.05;
	vec3 mine = VERTEX - MODEL_MATRIX[3].xyz;
	vec3 v = mine * (0.93 + 0.13 * fract(who * 7.0));
	vec3 n = NORMAL;
	v.x += v.y * 0.035 * sin(t);
	v.yz = vec2(v.y * cos(lean) - v.z * sin(lean), v.z * cos(lean) + v.y * sin(lean));
	v.xz = vec2(v.x * cos(turn) + v.z * sin(turn), v.z * cos(turn) - v.x * sin(turn));
	n.xz = vec2(n.x * cos(turn) + n.z * sin(turn), n.z * cos(turn) - n.x * sin(turn));
	lp = mine + who * 7.0;
	wp = at + v;
	VERTEX = mine_to_draw ? wp : vec3(34.0, -50.0, 120.0);
	NORMAL = n;
}

void fragment() {
	float a = texture(rock_noise, lp.xy * 0.5 + lp.z * 0.3).r;
	float b = texture(rock_noise, vec2(lp.x * 5.0 + lp.z * 5.0, lp.y * 0.8)).r;
	// Both sides have sent theirs.
	bool red = fract(who * 13.0) > 0.42;
	vec3 cloth = red ? mix(vec3(0.150, 0.026, 0.020), vec3(0.185, 0.070, 0.045), a) : mix(vec3(0.028, 0.048, 0.125), vec3(0.065, 0.090, 0.150), a);
	cloth *= 0.45 + 0.8 * b;
	// It is up to their waists by the time they are near it.
	float up = lp.y - who * 7.0;
	float soak = smoothstep(0.35 + 0.9 * smoothstep(4.0, 16.0, wp.z - origin.z), 0.0, up + (a - 0.5));
	ALBEDO = mix(cloth, vec3(0.16, 0.005, 0.004), soak);
	ROUGHNESS = mix(0.93, 0.35, soak);
	SPECULAR = 0.25;
	EMISSION = edge_light(wp, NORMAL, VIEW) * (0.15 + 0.5 * b);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
