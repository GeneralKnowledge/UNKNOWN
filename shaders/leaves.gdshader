shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, cull_disabled;
// Leaves, ferns and grass: cards with the light coming through them.

#include "grove.gdshaderinc"

uniform sampler2D sprig : filter_linear_mipmap, repeat_disable;
uniform float stands = 0.0;      // 1: rooted at the bottom, 0: hung in the air
uniform vec3 fresh = vec3(0.150, 0.215, 0.034);
uniform vec3 old = vec3(0.050, 0.100, 0.022);

varying vec3 wp;
varying float who;

void vertex() {
	vec3 at = MODEL_MATRIX[3].xyz;
	who = speck(at.xz + at.y);
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float free = mix(1.0, UV.y < 0.5 ? 1.0 : 0.0, stands);
	wp += vec3(sin(TIME * 0.9 + who * 40.0 + wp.x), 0.4 * sin(TIME * 1.3 + who * 20.0), cos(TIME * 0.7 + who * 30.0)) * 0.05 * free;
	POSITION = PROJECTION_MATRIX * (VIEW_MATRIX * vec4(wp, 1.0));
	wp -= vec3(0.0, 500.0, 0.0);
}

void fragment() {
	vec4 s = texture(sprig, UV);
	// It goes from the edges in, one twig after another.
	float gone = truth * 1.7 - 0.55 - who * 0.55;
	float left = s.b - gone;
	if (s.a < 0.5 || left < 0.0) {
		discard;
	}
	vec3 eye = CAMERA_POSITION_WORLD - vec3(0.0, 500.0, 0.0);
	vec3 v = normalize(wp - eye);
	float to = max(dot(v, normalize(SUN)), 0.0);
	vec3 c = mix(old, fresh, s.g * 0.7 + who * 0.3);
	vec3 autumn = mix(vec3(0.30, 0.10, 0.012), vec3(0.42, 0.22, 0.02), s.g);
	c = mix(c, autumn, smoothstep(0.1, 0.6, truth + (who - 0.5) * 0.3));
	float lit = mix(0.55 + 0.45 * smoothstep(3.0, 12.0, wp.y), dapple(wp), stands);
	c *= mix(vec3(0.55, 0.62, 0.45), vec3(0.45, 0.22, 0.14), truth) + mix(vec3(2.6, 2.3, 1.1), vec3(2.6, 1.0, 0.25), truth) * lit * (0.35 + 1.5 * to * to);
	c *= 0.55 + 0.6 * s.r;
	c += vec3(1.6, 0.45, 0.05) * smoothstep(0.16, 0.0, left) * smoothstep(0.2, 0.5, truth);
	ALBEDO = through_air(c, wp, eye);
}
