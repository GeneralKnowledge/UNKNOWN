shader_type spatial;
render_mode skip_vertex_transform, diffuse_burley, specular_schlick_ggx;
// A dense sphere skinned to a coarse cage of simulated points.
// Phong tessellation keeps the cage's facets from showing; anatomy (ribs,
// spines, buried limbs) is a height field sculpted onto the rest shape, with
// its slope stored along two cage edges so it stays right under deformation.

#include "flesh.gdshaderinc"
#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

const int CAGE = 162;
uniform vec4 cage_pos[162];     // xyz, strain
uniform vec4 cage_nrm[162];
uniform float relief = 1.0;
uniform float seed_offset = 0.0;

varying vec3 tissue;
varying float crease;
varying float strain;

void vertex() {
	tissue = VERTEX;
	int a = int(CUSTOM0.x + 0.5);
	int b = int(CUSTOM0.y + 0.5);
	int c = int(CUSTOM0.z + 0.5);
	vec3 w = CUSTOM1.xyz;
	vec3 pa = cage_pos[a].xyz, pb = cage_pos[b].xyz, pc = cage_pos[c].xyz;
	vec3 na = cage_nrm[a].xyz, nb = cage_nrm[b].xyz, nc = cage_nrm[c].xyz;
	vec3 flat_p = pa * w.x + pb * w.y + pc * w.z;
	vec3 round_p = w.x * (flat_p - na * dot(flat_p - pa, na))
			+ w.y * (flat_p - nb * dot(flat_p - pb, nb))
			+ w.z * (flat_p - nc * dot(flat_p - pc, nc));
	vec3 n = normalize(na * w.x + nb * w.y + nc * w.z);
	vec3 p = mix(flat_p, round_p, 0.75);
	strain = cage_pos[a].w * w.x + cage_pos[b].w * w.y + cage_pos[c].w * w.z;

	float h = CUSTOM2.x * relief;
	vec3 e1 = pb - pa;
	vec3 e2 = pc - pa;
	vec3 cr = cross(e1, e2);
	float area = max(dot(cr, cr), 1e-5);
	vec3 dual1 = cross(e2, cr) / area;
	vec3 dual2 = cross(cr, e1) / area;
	vec3 slope = (dual1 * CUSTOM2.y + dual2 * CUSTOM2.z) * relief;
	VERTEX = p + n * h;
	NORMAL = normalize(n - (slope - n * dot(slope, n)));
	TANGENT = normalize(e1 - NORMAL * dot(e1, NORMAL));
	BINORMAL = cross(NORMAL, TANGENT);
	crease = CUSTOM2.w;
	VERTEX = (VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz;
	NORMAL = mat3(VIEW_MATRIX) * NORMAL;
	TANGENT = mat3(VIEW_MATRIX) * TANGENT;
	BINORMAL = mat3(VIEW_MATRIX) * BINORMAL;
}

void fragment() {
	// Two projections of the resting shape, each used where the other smears.
	vec3 q = tissue + 0.03 * sin(tissue.yzx * 4.0);
	Flesh f = flesh(q.xy + q.z * vec2(0.30, -0.22), seed_offset, crease);
	Flesh g = flesh(q.zy + q.x * vec2(-0.22, 0.30), seed_offset + 0.6, crease);
	vec3 way = abs(normalize(tissue));
	float side = smoothstep(-0.15, 0.15, way.x - way.z);
	f.albedo = mix(f.albedo, g.albedo, side);
	f.roughness = mix(f.roughness, g.roughness, side);
	f.bump = mix(f.bump, g.bump, side);
	// Stretched skin blanches, compressed skin floods with blood.
	f.albedo = mix(f.albedo, pale * 1.15, clamp(strain * 1.6, 0.0, 0.5));
	f.albedo = mix(f.albedo, raw, clamp(-strain * 2.0, 0.0, 0.6));
	ALBEDO = f.albedo;
	ROUGHNESS = settled(f.roughness, NORMAL + f.bump * 2.0);
	SPECULAR = 0.55;
	NORMAL_MAP = f.bump;
	NORMAL_MAP_DEPTH = 1.0;
	SSS_STRENGTH = f.sss;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze((INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
