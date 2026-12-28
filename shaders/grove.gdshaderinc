// A wood in the morning. It has nothing to do with the cave, and shares none of
// its air. All of its light is painted: there is one sun, and it never moves.

uniform float truth = 0.0;       // 0: a wood in the morning. 1: what it is
uniform sampler2D rock_noise : repeat_enable, filter_linear_mipmap;

const vec3 SUN = vec3(0.22, 0.60, -0.77);

float speck(vec2 p) {
	return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

// What is behind everything, that way.
vec3 beyond(vec3 dir) {
	float to = max(dot(dir, normalize(SUN)), 0.0);
	vec3 day = mix(vec3(0.56, 0.62, 0.38), vec3(0.50, 0.68, 0.80), smoothstep(0.05, 0.75, dir.y));
	day += vec3(1.0, 0.80, 0.42) * (0.40 * pow(to, 3.0) + 0.5 * pow(to, 24.0));
	float lick = texture(rock_noise, vec2(atan(dir.x, dir.z) * 1.3, dir.y * 0.7 - TIME * 0.09)).r;
	vec3 fire = mix(vec3(0.75, 0.20, 0.03), vec3(0.10, 0.012, 0.004), smoothstep(-0.1, 0.8, dir.y + (lick - 0.5) * 0.7));
	fire += vec3(1.0, 0.45, 0.10) * (0.3 * pow(to, 3.0) + 0.6 * pow(to, 30.0));
	return mix(day, fire, truth);
}

vec3 through_air(vec3 c, vec3 p, vec3 eye) {
	vec3 d = p - eye;
	float far = length(d);
	return mix(beyond(d / max(far, 0.01)), c, exp(-max(far - 3.0, 0.0) * 0.030));
}

// Sun on the ground between the leaves, 0..1. Slides, a little.
float dapple(vec3 p) {
	vec2 q = p.xz - SUN.xz / SUN.y * p.y;
	q += vec2(sin(TIME * 0.5 + q.y), cos(TIME * 0.4 + q.x)) * 0.05;
	float n = texture(rock_noise, q * 0.11).r * 0.6 + texture(rock_noise, q * 0.31 + 0.4).r * 0.4;
	// Nothing stands in its way over the clearing.
	float open = smoothstep(7.5, 3.0, distance(p.xz, vec2(0.0, -24.0)));
	return max(smoothstep(0.47, 0.62, n), open);
}
