shader_type canvas_item;
// What it looks like from the middle. It comes in slowly from the edges, it
// turns slowly, and nothing in it ever flashes.

uniform sampler2D screen : hint_screen_texture, repeat_disable, filter_linear;
uniform float amount = 0.0;      // 0..1
uniform float turned = 0.0;      // radians
uniform float folds = 6.0;
uniform vec2 shape = vec2(1.6, 1.0);

void fragment() {
	vec2 p = (SCREEN_UV - 0.5) * shape;
	float r = length(p);
	float part = 6.28318 / folds;
	float a = atan(p.y, p.x) + turned;
	a = abs(mod(a, part) - part * 0.5) - turned * 0.4;
	// It is deep as well as round.
	float deep = mix(r, 0.12 + 0.30 * abs(fract(log(r + 0.02) * 0.55 + turned * 0.35) * 2.0 - 1.0), smoothstep(0.55, 1.0, amount));
	vec2 q = vec2(cos(a), sin(a)) * deep / shape + 0.5;
	float in_it = smoothstep(0.0, 0.18, r - mix(1.15, -0.2, amount));
	vec3 was = textureLod(screen, SCREEN_UV, 0.0).rgb;
	vec3 now = textureLod(screen, clamp(q, 0.002, 0.998), 0.0).rgb;
	COLOR = vec4(mix(was, now * (1.0 + 0.35 * amount), in_it), 1.0);
}
