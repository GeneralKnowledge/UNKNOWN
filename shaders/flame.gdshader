shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;
// Candle flames: upright cards that turn to the viewer.

uniform vec3 core : source_color = vec3(1.0, 0.81, 0.51);
uniform vec3 halo_colour : source_color = vec3(1.0, 0.70, 0.41);
uniform float walking = 0.0;
uniform float sway = 1.0;
uniform float wild = 0.0;        // 1: a fire, not a candle

varying float whose;
varying float seen;

void vertex() {
	vec3 at = MODEL_MATRIX[3].xyz;
	float who = mix(fract(sin(dot(at.xz, vec2(12.9, 78.2))) * 4375.5), walking > 1.5 ? INSTANCE_CUSTOM.x : fract(float(INSTANCE_ID) * 0.618), min(walking, 1.0)) * 40.0;
	// One that has been pinched out has no height left.
	float lit = length(MODEL_MATRIX[1].xyz);
	vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), CAMERA_POSITION_WORLD - at));
	float flick = sin(TIME * 9.0 + who) * 0.10 + sin(TIME * 14.3 + who * 2.0) * 0.07;
	flick *= sway;
	whose = who;
	// From the inside there is less of it than you would think.
	seen = mix(1.0, mix(0.16, 1.0, smoothstep(0.7, 2.4, distance(at, CAMERA_POSITION_WORLD))), wild);
	vec3 p = at + side * (VERTEX.x + flick * VERTEX.y * VERTEX.y * 1.5) * lit + vec3(0.0, VERTEX.y * (1.0 + flick) * lit, 0.0);
	POSITION = PROJECTION_MATRIX * VIEW_MATRIX * vec4(p, 1.0);
}

void fragment() {
	vec2 p = vec2(UV.x * 2.0 - 1.0, 1.0 - UV.y);
	if (wild > 0.0) {
		// It tears itself up as it climbs.
		float t = TIME * 2.6 + whose;
		p.x += wild * p.y * (0.30 * sin(p.y * 5.0 - t * 1.9) + 0.18 * sin(p.y * 11.0 - t * 3.1 + 1.7));
		p.y /= 0.82 + 0.18 * sin(t * 1.7) * sin(t * 0.83 + 2.0);
		p.y = min(p.y, 1.0);
	}
	float w = 0.30 * sqrt(clamp(p.y * 5.0, 0.0, 1.0)) * (1.0 - p.y);
	float body = smoothstep(w + 0.10, w * 0.4, abs(p.x)) * mix(step(0.02, p.y), smoothstep(0.0, 0.22, p.y), min(wild, 1.0));
	float halo = exp(-dot(p - vec2(0.0, 0.3), p - vec2(0.0, 0.3)) * 5.0) * 0.16;
	body *= mix(1.0, (0.35 + 0.65 * (1.0 - p.y)) * (0.75 + 0.25 * sin(p.x * 14.0 + p.y * 17.0 - TIME * 9.0 + whose)), wild);
	ALBEDO = (core * body * 1.8 + halo_colour * halo) * seen;
}
