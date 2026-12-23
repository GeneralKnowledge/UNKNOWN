shader_type spatial;
render_mode skip_vertex_transform, cull_back, diffuse_burley, specular_schlick_ggx;
// Skins one tube per instance to a joint chain stored in a float texture.
//
//   row 2i     texel j : joint j position, radius
//   row 2i + 1 texel 0 : pole (limbs) or up of joint 0 (trunks), seed
//              texel 1 : mode, upper length, lower length, joint count (limbs)
//              texel 2 : 1 for a leg, 0 for an arm (limbs)
//              texel j : up of joint j (trunks)
//
// mode 1 = the knee is solved here, from root, tip and pole alone. That is
// the cheap path for secondary limbs: the CPU only moves the two ends.

#include "flesh.gdshaderinc"
#include "haze.gdshaderinc"
#include "settled.gdshaderinc"

uniform sampler2D joints : filter_nearest, repeat_disable;
uniform bool trunk = false;
uniform int trunk_count = 2;
uniform float corner = 0.15;    // 0.5 = fully rounded spline, 0 = hard hinges
uniform float ribs = 0.0;
uniform float flatten = 0.0;
uniform float tip_cap = 0.04;

varying vec2 tissue;
varying float seed;
varying float crease;
varying float ending;

float hump(float x, float at, float wide) {
	x = (x - at) / wide;
	return exp(-x * x);
}

vec4 joint(int k, int row, float mode, vec2 lens) {
	if (mode < 0.5) {
		return texelFetch(joints, ivec2(k, row), 0);
	}
	vec4 a = texelFetch(joints, ivec2(0, row), 0);
	vec4 b = texelFetch(joints, ivec2(1, row), 0);
	if (k == 0) return a;
	if (k == 2) return b;
	vec3 pole = texelFetch(joints, ivec2(0, row + 1), 0).xyz;
	vec3 d = b.xyz - a.xyz;
	float len = max(length(d), 0.001);
	d /= len;
	float along = clamp((lens.x * lens.x - lens.y * lens.y + len * len) / (2.0 * len), -lens.x, lens.x);
	float h = sqrt(max(lens.x * lens.x - along * along, 0.0));
	vec3 side = normalize(pole - d * dot(pole, d) + vec3(1e-5));
	return vec4(a.xyz + d * along + side * h, mix(a.w, b.w, 0.45));
}

// Radius multiplier. ang: 0 = up/pole side. On a limb that is the side the
// elbow or the kneecap is on: triceps and thigh above, biceps and calf below.
float profile(float s, float ang, float n, float sd, float leg) {
	float f = fract(s);
	if (trunk) {
		float c = cos(ang);
		float body = 1.0 - flatten * abs(c) * 0.6;
		// Ribcages: hoops that fade towards the belly, one cage per segment.
		float cage = pow(abs(sin(s * 3.14159 * 5.0)), 0.7);
		float where = smoothstep(-0.65, 0.1, c) * smoothstep(1.0, 0.8, c);
		body += ribs * (cage - 0.5) * where;
		// Vertebrae.
		float ridge = pow(max(c, 0.0), 24.0);
		body += ridge * (0.10 + 0.14 * pow(abs(cos(s * 3.14159 * 2.0)), 3.0));
		// Waist between segments.
		body -= 0.20 * pow(abs(cos(s * 3.14159)), 6.0) * 0.5;
		body += 0.09 * sin(s * 1.7 + sd + 2.0 * ang) + 0.05 * sin(s * 5.3 + 3.0 * ang);
		float t = s / (n - 1.0);
		return body * sqrt(smoothstep(-0.004, 0.03, t)) * smoothstep(1.02, 0.7, t);
	}
	float c = cos(ang);
	float outer = max(c, 0.0);
	float inner = max(-c, 0.0);
	float across = 1.0 - c * c;
	float joint_at = abs(s - 1.0);
	float r = 0.90 + 0.03 * sin(ang * 3.0 + s * 4.0 + sd * 6.0);
	if (leg > 0.5) {
		if (s < 1.0) {
			r += 0.20 * hump(f, 0.38, 0.26) * (0.45 + 0.55 * c) + 0.20 * hump(f, 0.45, 0.24) * inner;
			r += 0.22 * hump(f, 0.0, 0.16) * inner;
			r -= 0.10 * hump(f, 0.86, 0.07) * inner;
		} else {
			r += 0.62 * hump(f, 0.27, 0.16) * inner + 0.12 * hump(f, 0.30, 0.20);
			r += 0.07 * outer * outer * outer * smoothstep(0.08, 0.2, f);
			r -= 0.16 * across * smoothstep(0.62, 0.85, f);
		}
		r += 0.20 * exp(-joint_at * joint_at * 260.0) * outer * outer;
	} else {
		if (s < 1.0) {
			r += 0.42 * hump(f, 0.07, 0.15) * (0.7 + 0.3 * c);
			r += 0.34 * hump(f, 0.55, 0.19) * inner + 0.22 * hump(f, 0.42, 0.22) * outer;
			r -= 0.06 * across * hump(f, 0.5, 0.2);
		} else {
			r += 0.40 * hump(f, 0.16, 0.17) * (0.75 + 0.25 * across);
			r += 0.22 * across * smoothstep(0.65, 0.97, f) - 0.12 * smoothstep(0.55, 0.9, f);
			r += 0.05 * inner * abs(sin(ang * 6.0)) * smoothstep(0.55, 0.8, f);
		}
		// Every further joint is another elbow.
		float hinge = min(f, 1.0 - f) * step(0.5, s);
		r += 0.26 * exp(-hinge * hinge * 420.0) * outer * outer * outer * step(s, n - 1.5);
	}
	// Down to the bone at the ankle and the wrist, to go into the foot.
	r *= 1.0 - (leg > 0.5 ? 0.34 : 0.16) * smoothstep(n - 1.38, n - 1.05, s);
	float t = s / (n - 1.0);
	return r * sqrt(clamp((1.0 - t) / tip_cap, 0.0, 1.0) * clamp(t / 0.03, 0.0, 1.0));
}

void vertex() {
	int row = INSTANCE_ID * 2;
	vec4 u0 = texelFetch(joints, ivec2(0, row + 1), 0);
	vec4 meta = texelFetch(joints, ivec2(1, row + 1), 0);
	seed = u0.w;
	float mode = trunk ? 0.0 : meta.x;
	int n = trunk ? trunk_count : int(meta.w + 0.5);
	float leg = texelFetch(joints, ivec2(2, row + 1), 0).x;
	if (n < 2) {
		VERTEX = vec3(0.0, -1000.0, 0.0);
	} else {
		float s = min(UV.y * float(n - 1), float(n - 1) - 0.0005);
		float ang = UV.x * TAU;
		int k = int(floor(s + 0.5));
		float u = s - float(k);
		vec3 p;
		vec3 tangent;
		float radius;
		if (k > 0 && k < n - 1 && abs(u) < corner) {
			vec4 b = joint(k, row, mode, meta.yz);
			vec4 a = mix(b, joint(k - 1, row, mode, meta.yz), corner);
			vec4 c = mix(b, joint(k + 1, row, mode, meta.yz), corner);
			float v = (u + corner) / (2.0 * corner);
			vec4 ab = mix(a, b, v);
			vec4 bc = mix(b, c, v);
			vec4 q = mix(ab, bc, v);
			p = q.xyz;
			radius = q.w;
			tangent = bc.xyz - ab.xyz;
		} else {
			int i = int(floor(s));
			vec4 a = joint(i, row, mode, meta.yz);
			vec4 b = joint(i + 1, row, mode, meta.yz);
			vec4 q = mix(a, b, s - float(i));
			p = q.xyz;
			radius = q.w;
			tangent = b.xyz - a.xyz;
		}
		tangent = normalize(tangent + vec3(0.0, 1e-5, 0.0));
		vec3 up = u0.xyz;
		if (trunk) {
			int i = int(floor(s));
			up = mix(texelFetch(joints, ivec2(i, row + 1), 0).xyz,
					texelFetch(joints, ivec2(i + 1, row + 1), 0).xyz, s - float(i));
		}
		vec3 side = normalize(cross(tangent, up) + vec3(1e-5, 0.0, 0.0));
		up = cross(side, tangent);
		float nf = float(n);
		float r = profile(s, ang, nf, seed, leg);
		float rs = (profile(min(s + 0.03, nf - 1.0), ang, nf, seed, leg) - r) / 0.03;
		float ra = (profile(s, ang + 0.05, nf, seed, leg) - r) / 0.05;
		vec3 radial = up * cos(ang) + side * sin(ang);
		vec3 around = side * cos(ang) - up * sin(ang);
		float seg = trunk ? 1.0 : max(length(joint(1, row, mode, meta.yz).xyz - joint(0, row, mode, meta.yz).xyz), 0.05);
		VERTEX = p + radial * r * radius;
		NORMAL = normalize(radial - around * (ra / max(r, 0.05)) - tangent * clamp(rs * radius / seg, -2.0, 2.0));
		TANGENT = around;
		BINORMAL = tangent;
		tissue = vec2(UV.x * TAU * radius * 1.3, s * seg);
		ending = trunk ? 0.0 : smoothstep(nf - 1.35, nf - 1.05, s);
		crease = clamp((0.95 - r) * (trunk ? 2.2 : 1.1), 0.0, 1.0);
	}
	// Creatures work in world space and sit at the origin; carvings do not.
	mat4 place = VIEW_MATRIX * MODEL_MATRIX;
	VERTEX = (place * vec4(VERTEX, 1.0)).xyz;
	NORMAL = mat3(place) * NORMAL;
	TANGENT = mat3(place) * TANGENT;
	BINORMAL = mat3(place) * BINORMAL;
}

void fragment() {
	Flesh f = flesh(tissue, seed, crease);
	ALBEDO = mix(f.albedo, pale * 0.92, ending * 0.75);
	ROUGHNESS = settled(f.roughness, NORMAL + f.bump * 1.8);
	SPECULAR = 0.55;
	NORMAL_MAP = f.bump;
	NORMAL_MAP_DEPTH = 0.9;
	SSS_STRENGTH = f.sss;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	FOG = surface_haze((INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, CAMERA_POSITION_WORLD, SCREEN_UV);
#endif
}
