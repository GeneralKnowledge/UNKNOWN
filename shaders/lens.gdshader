shader_type canvas_item;
// A cheap camera on somebody's helmet: grain, and dark at the edges.

uniform float fear = 0.0;

void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float r = dot(p, p);
	float shade = smoothstep(0.35 - fear * 0.25, 2.1 - fear * 0.6, r) * (0.75 + fear * 0.2);
	float g = fract(sin(dot(floor(FRAGCOORD.xy * 0.75) + fract(TIME * 7.3) * 91.0, vec2(12.9898, 78.233))) * 43758.5453);
	COLOR = vec4(vec3(g * 0.10), clamp(shade + 0.055 * (0.3 + g), 0.0, 1.0));
}
