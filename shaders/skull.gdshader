shader_type spatial;
render_mode diffuse_burley;
// They are only bone. They turn when nobody is looking, all of them a little.

#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

uniform sampler2D rock_noise : repeat_enable, filter_linear_mipmap;
uniform float heed = 0.0;        // 0..1, how far round to you

varying vec3 wp;
varying vec3 lp;
varying float who;
varying float hollow;    // UV.x: this is a hole

void vertex() {
	vec3 at = MODEL_MATRIX[3].xyz;
	lp = VERTEX;
	hollow = UV.x;
	who = fract(sin(dot(vec2(mod(at.x + 0.01, 8.0), at.y * 3.0 + at.z), vec2(12.99, 78.2))) * 4375.5);
	vec3 v = mat3(MODEL_MATRIX) * VERTEX;
	vec3 n = mat3(MODEL_MATRIX) * NORMAL;
	vec3 out_of = normalize(MODEL_MATRIX[2].xyz);
	vec3 to = CAMERA_POSITION_WORLD - at;
	float turn = atan(to.x, to.z) - atan(out_of.x, out_of.z);
	turn = clamp(mod(turn + 3.14159, 6.28318) - 3.14159, -1.1, 1.1) * heed * smoothstep(0.0, 0.3, heed * 1.4 - who * 0.4);
	mat2 m = mat2(vec2(cos(turn), -sin(turn)), vec2(sin(turn), cos(turn)));
	v.xz = m * v.xz;
	n.xz = m * n.xz;
	wp = at + v;
	VERTEX = (inverse(MODEL_MATRIX) * vec4(wp, 1.0)).xyz;
	NORMAL = normalize(inverse(mat3(MODEL_MATRIX)) * n);
}

void fragment() {
	float a = texture(rock_noise, lp.xy * 2.1 + who * 7.0).r;
	float b = texture(rock_noise, lp.zy * 6.0 + who * 3.0).r;
	vec3 c = mix(vec3(0.33, 0.26, 0.16), vec3(0.54, 0.48, 0.37), who);
	c = mix(c, vec3(0.13, 0.08, 0.045), smoothstep(0.48, 0.66, a) * 0.8) * (0.6 + 0.7 * b);
	// Nothing in the sockets, or behind the nose.
	c *= 1.0 - 0.94 * hollow;
	ALBEDO = c;
	ROUGHNESS = settled(0.7, NORMAL);
	SPECULAR = 0.3 * (1.0 - hollow);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
