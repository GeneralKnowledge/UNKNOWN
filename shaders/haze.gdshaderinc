// The air. A coarse map of the cave says, for every place, how thick the fog
// is, where the floor is, how much mist lies on it, and how far the growths
// have got. Forward+ feeds it to volumetric fog. The browser renderer has none
// of that, so there it is worked out in a small picture (haze_atlas) and every
// surface looks up how much of it lies in front.

global uniform sampler3D haze_map;
global uniform sampler3D haze_noise;
global uniform vec3 haze_origin;
global uniform vec3 haze_extent;
global uniform vec3 torch_at;
global uniform vec3 torch_to;
global uniform float torch_power;
global uniform sampler2D haze_atlas : filter_linear, repeat_disable;
global uniform int haze_steps;
global uniform float pulse;         // the heartbeat, 1 on the beat and fading
global uniform vec4 glow_at_0;      // position, radius
global uniform vec4 glow_at_1;
global uniform vec4 glow_at_2;
global uniform vec4 glow_at_3;
global uniform vec4 glow_color_0;   // colour * strength
global uniform vec4 glow_color_1;
global uniform vec4 glow_color_2;
global uniform vec4 glow_color_3;

const float AIR_REACH = 55.0;       // metres the atlas covers
const float AIR_GROWN = 1.04;       // each tile sees a little past the edges

vec4 air_at(vec3 p) {
	return textureLod(haze_map, (p - haze_origin) / haze_extent, 0.0);
}

// Extinction per metre.
float thickness(vec3 p, vec4 air, float time) {
	vec3 q = p * vec3(0.055, 0.085, 0.055) + vec3(time * 0.006, -time * 0.002, time * 0.004);
	float n = textureLod(haze_noise, q, 0.0).r;
	float drift = smoothstep(0.30, 0.72, n);
	float h = max(p.y - (air.g * haze_extent.y + haze_origin.y), 0.0);
	float low = textureLod(haze_noise, p * vec3(0.16, 0.30, 0.16) + vec3(-time * 0.012, 0.0, time * 0.009), 0.0).r;
	float mist = air.b * exp(-h * 1.5) * smoothstep(0.28, 0.65, low) * 0.42;
	return air.r * (0.025 + 0.13 * drift) + mist;
}

vec3 air_colour(float growth) {
	return mix(vec3(0.55, 0.66, 0.74), vec3(0.60, 0.66, 0.40), growth);
}

vec3 glow(vec4 at, vec4 colour, vec3 p) {
	vec3 d = at.xyz - p;
	float f = max(1.0 - dot(d, d) / (at.w * at.w), 0.0);
	return colour.rgb * f * f / (1.0 + dot(d, d) * 0.08);
}

// The edge of somebody dark with a light behind them.
vec3 edge_light(vec3 p, vec3 normal, vec3 view) {
	float turned = 1.0 - clamp(dot(normal, view), 0.0, 1.0);
	return turned * turned * turned * (glow(glow_at_0, glow_color_0, p) + glow(glow_at_1, glow_color_1, p) + glow(glow_at_2, glow_color_2, p));
}

float torch_on(vec3 p) {
	vec3 d = p - torch_at;
	float len = length(d);
	float c = dot(d / max(len, 0.01), torch_to);
	return torch_power * smoothstep(0.86, 0.985, c) / (1.0 + len * len * 0.045) * smoothstep(0.0, 1.2, len);
}

vec3 light_in(vec3 p) {
	return vec3(0.007, 0.011, 0.014) + vec3(0.10) * torch_on(p)
			+ glow(glow_at_0, glow_color_0, p) + glow(glow_at_1, glow_color_1, p)
			+ glow(glow_at_2, glow_color_2, p) + glow(glow_at_3, glow_color_3, p);
}

// rgb: light arriving from the air along the ray. a: how much is hidden by it.
vec4 haze(vec3 from, vec3 dir, float dist, float jitter, float time) {
	float reach = min(dist, 55.0);
	float through = 1.0;
	vec3 light = vec3(0.0);
	float last = 0.0;
	for (int i = 0; i < haze_steps; i++) {
		// Steps lengthen with distance, where less can be made out.
		float f = (float(i) + jitter) / float(haze_steps);
		float next = reach * (float(i) + 1.0) * (float(i) + 1.0) / float(haze_steps * haze_steps);
		vec3 p = from + dir * reach * f * f;
		vec4 air = air_at(p);
		float seg = 1.0 - exp(-thickness(p, air, time) * (next - last));
		last = next;
		light += through * seg * light_in(p) * air_colour(air.a);
		through *= 1.0 - seg;
	}
	return vec4(light, 1.0 - through);
}

// Where the walls are alive they breathe. A slow wave of tightening runs along
// the passage towards the hall. The floor keeps still enough to walk on.
vec3 breathe(vec3 p, vec3 n, float growth, float time) {
	float alive = smoothstep(0.42, 0.95, growth) * (1.0 - smoothstep(0.35, 0.8, n.y));
	float s = sin(dot(p, vec3(0.10, 0.05, 0.24)) + time * 1.05);
	float squeeze = s * 0.5 + 0.5;
	vec3 off = n * alive * (squeeze * squeeze * 0.42 - 0.12 + pulse * 0.05);
	// A surface can be drawn several times over, by programs that round their sums
	// differently, and whatever lands behind the first drawing is thrown away. In
	// half millimetres they agree, and rock that does not breathe is not moved.
	return floor(off * 2048.0 + 0.5) / 2048.0;
}

float grain(vec2 pixel) {
	return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
}

// Assign to FOG in a fragment shader, browser renderer only.
vec4 surface_haze(vec3 world, vec3 eye, vec2 screen) {
	float at = sqrt(min(distance(world, eye) / AIR_REACH, 1.0)) * 16.0 - 1.0;
	float slice = floor(at);
	vec2 uv = (screen - 0.5) / AIR_GROWN + 0.5;
	vec4 a = slice < 0.0 ? vec4(0.0) : textureLod(haze_atlas, (uv + vec2(mod(slice, 4.0), floor(slice * 0.25))) * 0.25, 0.0);
	float after = min(slice + 1.0, 15.0);
	vec4 b = textureLod(haze_atlas, (uv + vec2(mod(after, 4.0), floor(after * 0.25))) * 0.25, 0.0);
	vec4 h = mix(vec4(a.rgb * a.rgb, a.a), vec4(b.rgb * b.rgb, b.a), at - slice);
	return vec4(h.rgb / max(h.a, 0.001), h.a);
}
