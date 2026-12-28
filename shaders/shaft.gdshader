shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, shadows_disabled, fog_disabled, cull_back;
// Light with dust in it. A hollow cone, thickest where most of it is looked
// through, streaked by whatever it squeezed past on the way in.

uniform sampler2D rock_noise : repeat_enable, filter_linear_mipmap;
uniform vec3 colour = vec3(1.0);
uniform float power = 1.0;
uniform float streaks = 0.6;     // how unevenly it comes through
uniform float dies = 1.3;        // how soon it gives out along the way
uniform float seed = 0.0;

varying vec3 wp;
varying float soft;

void vertex() {
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	// Nothing to walk into: it thins out as you come up to it.
	soft = smoothstep(0.4, 3.5, distance(wp, CAMERA_POSITION_WORLD)) * smoothstep(60.0, 25.0, distance(wp, CAMERA_POSITION_WORLD));
}

void fragment() {
	float thick = clamp(dot(normalize(NORMAL), normalize(VIEW)), 0.0, 1.0);
	thick = thick * thick * thick;
	float along = UV.y;
	float ray = texture(rock_noise, vec2(UV.x * 2.0 + seed, 0.03 * along + TIME * 0.006 + seed)).r;
	float fine = texture(rock_noise, vec2(UV.x * 5.0 - seed, 0.05 * along - TIME * 0.009)).r;
	float dust = texture(rock_noise, wp.xy * 0.11 + wp.z * 0.07 + vec2(TIME * 0.011, TIME * 0.017)).r;
	float through = mix(1.0, smoothstep(0.30, 0.72, ray * 0.6 + fine * 0.4) * 1.7, streaks);
	float fade = pow(1.0 - along, dies) * smoothstep(0.0, 0.04, along);
	ALBEDO = colour * power * thick * through * (0.55 + 0.9 * dust) * fade * soft;
}
