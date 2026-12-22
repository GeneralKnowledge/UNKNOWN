shader_type spatial;
render_mode blend_mix, depth_draw_never, shadows_disabled;
// Blood on a floor: a wet centre and what it threw out.


void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float r = length(p);
	float a = atan(p.y, p.x) + COLOR.r * 40.0;
	float edge = 0.42 + 0.10 * sin(a * 5.0) + 0.09 * sin(a * 11.0 + 1.0) + 0.05 * sin(a * 23.0);
	float in_it = smoothstep(edge, edge - 0.08, r);
	ALBEDO = mix(vec3(0.045, 0.002, 0.002), vec3(0.09, 0.004, 0.003), smoothstep(0.0, edge, r));
	ROUGHNESS = 0.08;
	SPECULAR = 0.7;
	ALPHA = in_it * 0.92;
}
