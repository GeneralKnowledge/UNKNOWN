shader_type canvas_item;
render_mode blend_disabled, unshaded;
// Browser renderer. The air in front of the camera, worked out once for a
// coarse grid of directions and sixteen depths, laid out as tiles. Surfaces
// then look the air up instead of each marching through it.

#include "haze.gdshaderinc"

uniform mat4 view_to_world;
uniform vec2 half_view = vec2(1.0);       // tangents of half the view angles

void fragment() {
	vec2 at = UV * 4.0;
	vec2 tile = floor(at);
	int slice = int(tile.y * 4.0 + tile.x + 0.5);
	vec2 uv = (at - tile - 0.5) * AIR_GROWN + 0.5;
	vec3 ray = vec3((uv.x * 2.0 - 1.0) * half_view.x, (1.0 - uv.y * 2.0) * half_view.y, -1.0);
	vec3 dir = normalize(mat3(view_to_world) * ray);
	vec3 from = view_to_world[3].xyz;
	float jitter = grain(floor(uv * 160.0));
	float through = 1.0;
	vec3 light = vec3(0.0);
	float last = 0.0;
	if (haze_steps > 0) {
		for (int i = 0; i <= slice; i++) {
			float f = float(i + 1) / 16.0;
			float next = AIR_REACH * f * f;
			vec3 p = from + dir * mix(last, next, 0.2 + 0.6 * jitter);
			vec4 air = air_at(p);
			float seg = 1.0 - exp(-thickness(p, air, TIME) * (next - last));
			last = next;
			light += through * seg * light_in(p) * air_colour(air.a);
			through *= 1.0 - seg;
		}
	}
	// Eight bits, most of them for the dark.
	COLOR = vec4(sqrt(clamp(light, 0.0, 1.0)) + (grain(floor(uv * 160.0).yx) - 0.5) / 255.0, 1.0 - through);
}
