shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;
// Candle flames: upright cards that turn to the viewer.

void vertex() {
	vec3 at = MODEL_MATRIX[3].xyz;
	float who = fract(sin(dot(at.xz, vec2(12.9, 78.2))) * 4375.5) * 40.0;
	vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), CAMERA_POSITION_WORLD - at));
	float flick = sin(TIME * 9.0 + who) * 0.10 + sin(TIME * 14.3 + who * 2.0) * 0.07;
	vec3 p = at + side * (VERTEX.x + flick * VERTEX.y * VERTEX.y * 1.5) + vec3(0.0, VERTEX.y * (1.0 + flick), 0.0);
	POSITION = PROJECTION_MATRIX * VIEW_MATRIX * vec4(p, 1.0);
}

void fragment() {
	vec2 p = vec2(UV.x * 2.0 - 1.0, 1.0 - UV.y);
	float w = 0.30 * sqrt(clamp(p.y * 5.0, 0.0, 1.0)) * (1.0 - p.y);
	float body = smoothstep(w + 0.10, w * 0.4, abs(p.x)) * step(0.02, p.y);
	float halo = exp(-dot(p - vec2(0.0, 0.3), p - vec2(0.0, 0.3)) * 5.0) * 0.16;
	ALBEDO = vec3(1.0, 0.62, 0.22) * body * 1.8 + vec3(1.0, 0.45, 0.14) * halo;
}
