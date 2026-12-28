shader_type spatial;
render_mode diffuse_burley;
// Hide, scale, shell and horn, on bones. The mesh is in the pose it was made in;
// `bones` takes each point from there to where it is now.

#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

const int MOST = 58;

uniform sampler2D skin_noise : repeat_enable, filter_linear_mipmap;
uniform sampler2D skin_bump : hint_normal, repeat_enable, filter_linear_mipmap;
uniform vec4 bones[174];         // three rows for each
uniform vec3 dark : source_color = vec3(0.05, 0.06, 0.08);
uniform vec3 pale : source_color = vec3(0.25, 0.28, 0.30);
uniform vec3 horn : source_color = vec3(0.3, 0.27, 0.2);
uniform vec3 gleam : source_color = vec3(0.4, 0.8, 1.0);
uniform float scales = 1.0;
uniform float plates = 0.0;
uniform float bands = 0.0;
uniform float wet = 0.4;
uniform float gore = 0.0;        // what it has been doing
uniform float eyes = 1.0;        // 0 shut

varying vec3 rest;
varying vec3 wp;
varying flat float what;
varying float back;

void vertex() {
	rest = VERTEX;
	int a = int(CUSTOM0.x + 0.5) * 3;
	int b = int(CUSTOM0.y + 0.5) * 3;
	float w = CUSTOM0.z;
	vec4 r0 = mix(bones[a], bones[b], w);
	vec4 r1 = mix(bones[a + 1], bones[b + 1], w);
	vec4 r2 = mix(bones[a + 2], bones[b + 2], w);
	vec4 p = vec4(VERTEX, 1.0);
	back = NORMAL.y;
	VERTEX = vec3(dot(r0, p), dot(r1, p), dot(r2, p));
	NORMAL = normalize(vec3(dot(r0.xyz, NORMAL), dot(r1.xyz, NORMAL), dot(r2.xyz, NORMAL)));
	what = CUSTOM0.w;
	wp = VERTEX;
}

void fragment() {
	vec2 uv = vec2(UV.x, UV.y * 1.6) * (2.2 / scales);
	float broad = texture(skin_noise, rest.zy * 0.32 + rest.x * 0.2).r;
	float fine = texture(skin_noise, uv * 0.9).r;
	vec3 cell = texture(skin_bump, uv * mix(1.0, 0.42, plates)).xyz * 2.0 - 1.0;
	vec3 c;
	float rough;
	vec3 lit = vec3(0.0);
	if (what > 1.5 && what < 2.5) {
		// Eyes. A slit, and light behind it.
		float iris = smoothstep(0.55, 0.95, UV.x);
		c = vec3(0.01);
		rough = 0.15;
		lit = gleam * (0.25 + 1.6 * iris) * eyes;
	} else if (what > 2.5) {
		c = mix(vec3(0.20, 0.03, 0.035), vec3(0.05, 0.01, 0.02), fine);
		rough = 0.3;
	} else if (what > 0.5) {
		c = horn * (0.35 + 0.8 * texture(skin_noise, vec2(UV.x * 0.5, UV.y * 5.0)).r);
		rough = 0.42;
	} else {
		float under = smoothstep(0.1, -0.75, back);
		c = mix(dark, pale, clamp(under * 0.8 + smoothstep(0.52, 0.72, broad) * 0.35, 0.0, 1.0));
		float band = smoothstep(0.35, 0.65, sin(rest.z * 7.0 + broad * 5.0) * 0.5 + 0.5);
		c = mix(c, dark * 0.35, band * bands * (1.0 - under));
		// Between the scales it is another colour.
		float gap = smoothstep(0.25, 0.75, length(cell.xy));
		c *= mix(1.15, 0.38, gap) * (0.7 + 0.6 * fine);
		rough = mix(0.82, 0.38, clamp(wet * 0.7 + plates * 0.3, 0.0, 1.0)) + gap * 0.2;
	}
	if (gore > 0.0 && what != 2.0) {
		float g = smoothstep(1.0 - gore * 0.62, 1.05 - gore * 0.55, texture(skin_noise, rest.zy * 0.8 + 0.3).r + smoothstep(-0.4, -1.4, rest.z) * 0.12);
		c = mix(c, vec3(0.13, 0.006, 0.004), g);
		rough = mix(rough, 0.22, g);
	}
	vec3 side = normalize(cross(NORMAL, vec3(0.13, 0.97, 0.21)));
	vec3 up = cross(side, NORMAL);
	float deep = what < 0.5 ? mix(0.55, 0.85, plates) : 0.0;
	NORMAL = normalize(NORMAL + (side * cell.x + up * cell.y) * deep);
	ALBEDO = c;
	ROUGHNESS = settled(clamp(rough, 0.1, 1.0), NORMAL);
	SPECULAR = 0.5;
	EMISSION = lit;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze(wp, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
