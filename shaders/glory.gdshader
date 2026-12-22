shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;
// What burns behind it. A disc, rays that turn against each other, and a rim.

global uniform float pulse;
uniform sampler2D rock_noise : repeat_enable, filter_linear_mipmap;
uniform float power = 0.0;

void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float r = length(p);
	float a = atan(p.y, p.x);
	float core = exp(-r * r * 26.0) * 1.6 + exp(-r * r * 5.0) * 0.38;
	float rays = texture(rock_noise, vec2(a / TAU * 3.0 + TIME * 0.004, 0.2)).r * texture(rock_noise, vec2(a / TAU * 5.0 - TIME * 0.006, 0.7)).r;
	rays = smoothstep(0.18, 0.42, rays) * exp(-r * 2.6) * 0.8;
	float ring = exp(-pow((r - 0.42) / 0.006, 2.0)) * 0.55 + exp(-pow((r - 0.60) / 0.004, 2.0)) * 0.3;
	float edge = smoothstep(1.0, 0.6, r);
	vec3 gold = mix(vec3(1.0, 0.42, 0.10), vec3(1.0, 0.86, 0.55), clamp(core, 0.0, 1.0));
	ALBEDO = gold * (core + rays + ring) * edge * power * (1.0 + pulse * 0.25);
	ALPHA = 1.0;
}
