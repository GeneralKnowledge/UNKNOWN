shader_type spatial;
render_mode diffuse_burley, cull_disabled;
// Things people brought down here. Rust, mould and wet over one flat colour.

#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

uniform sampler2D rock_noise : repeat_enable, filter_linear_mipmap;
uniform vec3 paint : source_color = vec3(0.2, 0.2, 0.18);
uniform float metal = 0.0;
uniform float decay = 0.6;
uniform vec3 shine : source_color = vec3(0.0);
uniform float shine_power = 0.0;
uniform float painted = 0.0;   // 1: the paint is in the mesh. See Props.combine

varying vec3 wp;
varying vec3 lp;
varying vec3 ln;
varying vec3 coat;
varying vec2 wear;   // metal, decay
varying vec3 lit;
varying vec2 place;

void vertex() {
	lp = VERTEX;
	ln = NORMAL;
	place = CUSTOM0.xy;
	coat = mix(paint, vec3(UV, UV2.x), painted);
	wear = mix(vec2(metal, decay), vec2(COLOR.a, UV2.y), painted);
	lit = mix(shine * shine_power, COLOR.rgb, painted);
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec3 w = abs(ln);
	vec2 uv = w.x > w.y && w.x > w.z ? lp.zy : (w.y > w.z ? lp.xz : lp.xy);
	uv = mix(uv, place, painted);
	float a = texture(rock_noise, uv * 0.6 + 0.2).r;
	float b = texture(rock_noise, uv * 2.3).r;
	float rot = smoothstep(0.62 - wear.y * 0.25, 0.72 - wear.y * 0.2, a * 0.7 + b * 0.3);
	vec3 rust = mix(vec3(0.10, 0.045, 0.018), vec3(0.045, 0.022, 0.012), b);
	vec3 mould = vec3(0.035, 0.045, 0.028);
	// Below nothing it is a wall or a floor: it does not rot in spots, it has
	// been damp, and that has run down.
	// And far below nothing somebody still cleans it. Below that it is meant to be read.
	float clean = step(wear.y, -0.5);
	float kept = clamp(-wear.y * 6.0, 0.0, 1.0);
	rot *= 1.0 - kept;
	float run = texture(rock_noise, vec2(wp.x + wp.z, wp.y * 0.11) * 0.31).r * 0.65 + texture(rock_noise, vec2(wp.x - wp.z, wp.y * 0.6 + wp.x) * 0.13).r * 0.35;
	float damp = smoothstep(0.46, 0.68, run) * kept * (1.0 - clean);
	vec3 whole = coat * mix(mix(0.45 + 0.7 * b, 0.74 + 0.22 * b, kept), 0.94 + 0.10 * b, clean) * mix(vec3(1.0), vec3(0.42, 0.36, 0.25), damp * 0.8);
	ALBEDO = mix(whole, mix(mould, rust, wear.x), rot);
	METALLIC = wear.x * (1.0 - rot) * 0.7;
	ROUGHNESS = settled(mix(mix(0.45, 0.9, max(rot, b * 0.6)), wear.y < -1.5 ? 0.85 : 0.34, clean), NORMAL);
	SPECULAR = wear.y < -1.5 ? 0.12 : 0.5;
	EMISSION = lit;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
