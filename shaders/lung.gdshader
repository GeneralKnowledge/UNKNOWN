shader_type spatial;
render_mode diffuse_burley;
// Something that fills, and is let go. It is the same all the way up.

#include "flesh.gdshaderinc"
#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

uniform float full = 0.0;        // 0 let out, 1 as much as it will hold
uniform float swell = 0.12;
uniform float soot = 0.0;

varying vec3 rest;
varying vec3 wp;

void vertex() {
	rest = VERTEX;
	// The lobes of it, and it fills from the top.
	float crease = pow(abs(sin(VERTEX.y * 2.3 + VERTEX.x * 1.1 + 0.6)), 0.35);
	VERTEX *= mix(0.88, 1.0, crease);
	float on = smoothstep(0.0, 1.0, full * 1.35 - 0.35 * (0.5 - 0.5 * VERTEX.y));
	VERTEX += NORMAL * on * swell;
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	// From whichever side it is flattest.
	vec3 side = pow(abs(normalize(rest * vec3(1.4, 1.0, 1.1))), vec3(4.0));
	side /= side.x + side.y + side.z;
	float cells = dot(side, vec3(texture(skin_noise, rest.zy * 1.9).r, texture(skin_noise, rest.xz * 1.9).r, texture(skin_noise, rest.xy * 1.9).r));
	float patchy = dot(side, vec3(texture(skin_noise, rest.zy * 0.33 + 0.3).r, texture(skin_noise, rest.xz * 0.33 + 0.3).r, texture(skin_noise, rest.xy * 0.33 + 0.3).r));
	float line = dot(side, vec3(abs(texture(skin_noise, rest.zy * 0.45 + 0.7).r * 2.0 - 1.0), abs(texture(skin_noise, rest.xz * 0.45 + 0.7).r * 2.0 - 1.0), abs(texture(skin_noise, rest.xy * 0.45 + 0.7).r * 2.0 - 1.0)));
	float vein = smoothstep(0.12, 0.02, line);
	float crease = pow(abs(sin(rest.y * 2.3 + rest.x * 1.1 + 0.6)), 0.35);
	vec3 c = mix(vec3(0.27, 0.105, 0.095), vec3(0.46, 0.25, 0.21), cells);
	c = mix(c, vec3(0.17, 0.10, 0.115), smoothstep(0.50, 0.68, patchy) * 0.75);
	c = mix(c, vec3(0.13, 0.018, 0.03), vein * 0.8);
	c = mix(c, vec3(0.028, 0.022, 0.020), clamp(soot * (0.55 + 0.9 * patchy), 0.0, 0.94));
	c *= mix(0.25, 1.0, crease) * mix(0.82, 1.08, full);
	vec3 b = (side.x > 0.5 ? texture(skin_bump, rest.zy * 1.6) : (side.y > 0.5 ? texture(skin_bump, rest.xz * 1.6) : texture(skin_bump, rest.xy * 1.6))).xyz * 2.0 - 1.0;
	vec3 around = normalize(vec3(-rest.z, 0.001, rest.x));
	NORMAL = normalize(NORMAL + mat3(VIEW_MATRIX) * (around * b.x + vec3(0.0, 1.0, 0.0) * b.y) * 0.6);
	ALBEDO = c;
	ROUGHNESS = settled(mix(0.36, 0.60, cells), NORMAL);
	SPECULAR = 0.5;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
