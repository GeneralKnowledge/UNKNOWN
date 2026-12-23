shader_type spatial;
// The floor and walls of the laboratory in studio light: plain, dry, and
// ruled in metres so that sizes can be read off it.

varying vec3 at;

void vertex() {
	at = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

float rule(vec2 p, float every, float thick) {
	vec2 q = p / every;
	vec2 w = max(fwidth(q), vec2(1e-4));
	vec2 d = abs(fract(q - 0.5) - 0.5);
	vec2 l = 1.0 - smoothstep(vec2(thick / every), vec2(thick / every) + w * 1.5, d);
	// Lines closer together than pixels become a tone, not a flicker.
	return max(l.x, l.y) * (1.0 - smoothstep(0.15, 0.5, max(w.x, w.y)));
}

void fragment() {
	vec3 n = normalize(cross(dFdx(at), dFdy(at)));
	vec2 p = abs(n.y) > 0.6 ? at.xz : (abs(n.x) > abs(n.z) ? at.zy : at.xy);
	float line = rule(p, 1.0, 0.006) * 0.55 + rule(p, 0.25, 0.002) * 0.14;
	ALBEDO = mix(vec3(0.145, 0.135, 0.128), vec3(0.36, 0.33, 0.30), line);
	ROUGHNESS = 0.92;
	SPECULAR = 0.2;
}
