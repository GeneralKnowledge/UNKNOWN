// The insides of buildings: a set of textures painted by the graphics card at the start, and the one shader every
// room is drawn with. A room brings its own light map (bake.js).
export const M = {
  PLASTER: 0,
  CARPET: 1,
  CEIL: 2,
  LINO: 3,
  CONCRETE: 4,
  PAPER: 5,
  PARQUET: 6,
  VENEER: 7,
  TILE: 8,
  METAL: 9,
  TERRAZZO: 10,
  CLOTH: 11,
  BOOKS: 12,
  LIGHT: 13,
  WATER: 14,
  SIGN: 15,
};
export const LAYERS = 13;
// Metres one texture covers, how shiny it is, how blurred what it mirrors is.
export const SURFACE = [
  [3, 0.06, 0.5],
  [2, 0, 1],
  [2.4, 0, 1],
  [2.4, 0.5, 0.1],
  [4, 0.05, 0.6],
  [1.2, 0.04, 0.5],
  [2, 0.42, 0.16],
  [1.6, 0.25, 0.22],
  [1.2, 0.6, 0.06],
  [2, 0.3, 0.25],
  [2, 0.6, 0.07],
  [1, 0, 1],
  [1.6, 0.05, 0.5],
  [1, 0, 1],
  [1, 1, 0.03],
  [1, 0.1, 0.4],
];
// Average colour of each texture before it is tinted, for light that bounces.
export const ALBEDO = [
  0.85, 0.7, 0.8, 0.75, 0.7, 0.8, 0.65, 0.7, 0.8, 0.8, 0.75, 0.75, 0.25, 0, 0.1, 0.5,
].map(v => [v, v, v]);

export const paintV = `out vec2 p; void main() { p = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
// rgb: the colour before tinting. a: height, for bumps and wear.
export const paintF = `precision highp float; precision highp int; in vec2 p; uniform int uL; out vec4 o;
float h(vec2 i, float n, float s) { i = mod(i, n); uvec3 q = uvec3(uint(i.x) + 17u, uint(i.y) + 59u, uint(s) + 7u) * uvec3(1597334677u, 3812015801u, 2912667907u); uint k = (q.x ^ q.y ^ q.z) * 1597334677u; k = (k ^ (k >> 15)) * 2246822519u; return float(k ^ (k >> 13)) / 4294967295.; }
float N(vec2 u, float n, float s) { u *= n; vec2 i = floor(u), f = fract(u); f = f * f * (3. - 2. * f); return mix(mix(h(i, n, s), h(i + vec2(1, 0), n, s), f.x), mix(h(i + vec2(0, 1), n, s), h(i + 1., n, s), f.x), f.y); }
float fbm(vec2 u, float n, float s) { float a = 0., w = .5; for (int i = 0; i < 5; i++) { a += w * N(u, n, s + float(i)); n *= 2.; w *= .5; } return a / .97; }
float line(float x, float w) { x = abs(fract(x) - .5); return smoothstep(.5 - w, .5 - w * .4, x); }
void main() { vec3 c = vec3(.85); float a = .5, f = fbm(p, 4., 3.), g = N(p, 256., 9.);
  if (uL == 0) { float d = smoothstep(.62, .8, fbm(p, 6., 21.)); c = vec3(.80 + .10 * f + .04 * (g - .5)) * mix(vec3(1), vec3(.90, .86, .78), d * .6); a = .5 + .25 * (N(p, 90., 5.) - .5) + .2 * f; }
  else if (uL == 1) { float t = N(p, 256., 2.) * .6 + N(p, 128., 4.) * .4; c = vec3(.52 + .36 * t) * (.9 + .2 * f); a = t; }
  else if (uL == 2) { vec2 q = p * 4.; float l = max(line(q.x, .018), line(q.y, .018)), k = step(.80, N(p, 128., 6.)) * step(.4, h(floor(q * 26.), 104., 5.)); float st = smoothstep(.72, .80, fbm(p, 3., 40.)); c = vec3(.86 - .22 * k) * (.95 + .1 * h(floor(q), 4., 8.)); c = mix(c, c * vec3(.80, .68, .48), st * .7); c = mix(c, vec3(.74), l); a = .6 - .4 * l - .3 * k; }
  else if (uL == 3) { vec2 q = p * 8.; float ch = mod(floor(q.x) + floor(q.y), 2.), l = max(line(q.x, .012), line(q.y, .012)), v = fbm(p + .1 * h(floor(q), 8., 1.), 24., 5.); c = vec3(mix(.60, .92, ch)) * (.82 + .3 * v) * (.95 + .1 * h(floor(q), 8., 3.)); c *= 1. - .5 * l; a = .7 - .5 * l; }
  else if (uL == 4) { float b = N(p, 32., 7.), l = max(line(p.y * 4., .006), line(p.x * 2., .003)), d = smoothstep(.55, .8, fbm(p, 5., 33.)); c = vec3(.60 + .28 * f + .10 * (b - .5) + .08 * (g - .5)); c *= 1. - .30 * d; c *= 1. - .35 * l; float hole = 1. - smoothstep(.02, .03, length((fract(p * vec2(4., 4.)) - vec2(.5, .5)) * vec2(1.))); c *= 1. - .55 * hole; a = .6 * f + .2 * b - .3 * l - .4 * hole; }
  else if (uL == 5) { vec2 q = p * vec2(6., 4.); q.y += .5 * mod(floor(q.x), 2.); vec2 e = fract(q) - .5; float r = length(e * vec2(1., .8)), t = atan(e.y, e.x), m = smoothstep(.02, 0., abs(r - .26 - .07 * cos(4. * t)) - .025) + smoothstep(.02, 0., r - .08 - .03 * cos(6. * t)); float s = step(.5, fract(p.x * 12.)); c = vec3(.86 - .06 * s) - .20 * m; c *= .92 + .16 * f; a = .5 + .2 * m; }
  else if (uL == 6) { vec2 q = p * vec2(4., 4.); float b = mod(floor(q.x) + floor(q.y), 2.); vec2 e = b > .5 ? fract(q) : fract(q).yx; float k = floor(e.x * 5.), id = h(floor(q) * 5. + k, 20., 3.), l = max(line(e.x * 5. + .5, .03), line(e.y + .5, .008)); float gr = N(vec2(e.x * .3 + id, e.y * .05 + id), 180., 3.); c = vec3(.66, .62, .58) * (.72 + .45 * id) * (.85 + .3 * gr); c *= 1. - .6 * l; a = .6 - .5 * l; }
  else if (uL == 7) { float w = fbm(vec2(p.x, p.y * .125 + .02 * sin(p.x * 12.566)), 8., 3.), r = .5 + .5 * sin(75.4 * (p.x + .10 * w + .04 * sin(6.2832 * p.y))); float gr = N(vec2(p.x, p.y * .03125), 256., 2.); c = vec3(.82, .79, .75) * (.70 + .22 * r * w * 1.6 + .22 * gr); a = .5 + .15 * gr; }
  else if (uL == 8) { vec2 q = p * 12.; float l = max(line(q.x, .035), line(q.y, .035)), id = h(floor(q), 12., 4.); c = vec3(.84 + .14 * id) * (.96 + .06 * f); c = mix(c, vec3(.46, .44, .40), l); a = .8 - .6 * l + .06 * id; }
  else if (uL == 9) { float s = N(vec2(p.x, p.y), 200., 4.), ch = smoothstep(.77, .82, fbm(p, 12., 50.)); c = vec3(.82 + .08 * f + .04 * (s - .5)); c = mix(c, vec3(.42, .30, .22), ch * .8); a = .6 - .3 * ch; }
  else if (uL == 10) { vec2 q = p * 48.; vec3 k = vec3(.80); for (int i = 0; i < 2; i++) { vec2 u = q * (i == 0 ? 1. : 2.), b = floor(u); float n = i == 0 ? 48. : 96.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 e = b + vec2(x, y); float r = h(e, n, 3.), d = length(u - e - .5 - .5 * (vec2(h(e, n, 1.), h(e, n, 2.)) - .5)); if (d < .16 + .30 * r) k = mix(vec3(.45, .40, .36), vec3(1., .97, .92), h(e, n, 5.)); } } c = k * (.92 + .12 * f); float l = max(line(p.x * 2., .003), line(p.y * 2., .003)); c = mix(c, vec3(.55, .45, .25), l); a = .6; }
  else if (uL == 11) { vec2 q = p * 96.; float w = mod(floor(q.x) + floor(q.y), 2.); c = vec3(.66 + .16 * w + .14 * (g - .5)) * (.88 + .24 * f); a = .4 + .4 * w; }
  else { float x = p.x * 44., y = fract(p.y), i = floor(x), t = h(vec2(i, 1.), 44., 2.), e = fract(x); vec3 A = vec3(h(vec2(i, 2.), 44., 1.), h(vec2(i, 3.), 44., 1.), h(vec2(i, 4.), 44., 1.)); c = mix(vec3(.30, .10, .07), vec3(.10, .16, .15), step(.4, A.x)); c = mix(c, vec3(.42, .33, .18), step(.7, A.x)); c = mix(c, vec3(.55, .50, .40), step(.88, A.x)); c *= .6 + .7 * A.y; c *= .45 + .75 * smoothstep(0., .22, e) * smoothstep(1., .78, e); c = mix(c, vec3(.60, .48, .22), step(.72, y) * step(y, .75) * step(.4, A.z)); a = .5; }
  o = vec4(clamp(c, 0., 1.), clamp(a, 0., 1.)); }`;

export const roomV = `in vec2 aUV; in vec2 aLM; in vec4 aMat; in vec3 aTint; out vec2 vUV; out vec2 vLM; flat out vec4 vMat; out vec3 vTint; out vec3 vP; out vec3 vN; uniform mat4 uSwing; uniform float uWay;
void main() { vUV = aUV; vLM = aLM; vMat = aMat; vMat.y = aMat.y > .5 && abs(aMat.y - uWay) < .1 ? 1. : 0.; vTint = aTint; vec4 w = uSwing * vec4(position, 1.); vP = w.xyz; vN = mat3(uSwing) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const roomF = `precision highp float; precision highp sampler2DArray; in vec2 vUV; in vec2 vLM; flat in vec4 vMat; in vec3 vTint; in vec3 vP; in vec3 vN; out vec4 o;
uniform sampler2DArray tM; uniform sampler2D tL, tS; uniform vec4 uSurf[16]; uniform vec3 uFlat, uBack, uFog; uniform float uThick, uOn, uTorch, uTime, uExp; uniform vec4 uLa[LAMPS]; uniform vec4 uLb[LAMPS]; uniform vec3 uFace;
vec3 out3(vec3 c) { c *= uExp; c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main() {
  vec3 E = cameraPosition - vP; float d = length(E); vec3 V = E / d, N = normalize(vN), c; int m = int(vMat.x + .5); vec4 S = uSurf[m];
  vec3 L = uFlat.x < 0. ? texture(tL, vLM).rgb * uOn : (vMat.w > .5 ? uBack : uFlat) * uOn;
  if (m == 13) { c = vTint * (uOn * 2.6 + .02); }
  else {
    vec4 t; float gloss = S.y; vec3 bump = vec3(0);
    if (m == 15) { t = texture(tS, vUV); if (vMat.z > .5) { if (t.a < .25) discard; gloss = 0.; t.rgb *= .9; } if (vMat.y > .5) { c = t.rgb * vec3(1.6, 1.35, .75); o = vec4(out3(c), 1.); return; } }
    else if (m == 14) { t = vec4(1); vec2 q = vP.xz * 1.7; bump = .035 * vec3(sin(q.x * 2.1 + uTime * .9 + sin(q.y * 1.3)) + .6 * sin(q.x * 4.3 - q.y * 3.1 - uTime * 1.3), 0., cos(q.y * 2.4 - uTime * .8 + sin(q.x * 1.7)) + .6 * cos(q.y * 5.1 + q.x * 2.2 + uTime)); L = max(L, vec3(.02)); vec2 g = abs(fract(vP.xz / .4 + bump.xz * 5.) - .5); t.rgb *= 1. - .22 * smoothstep(.45, .48, max(g.x, g.y)); t.rgb += .35 * pow(max(0., 1. - abs(bump.x * 14. + bump.z * 11.)), 6.); }
    else { t = texture(tM, vec3(vUV / S.x, float(m))); float w = texture(tM, vec3(vUV / 11.3 + .37, 0.)).a; t.rgb *= .80 + .40 * w; gloss *= .55 + .9 * w * t.a;
      float hx = dFdx(t.a), hy = dFdy(t.a); vec3 px = dFdx(vP), py = dFdy(vP), r1 = cross(py, N), r2 = cross(N, px); float q = dot(px, r1); bump = -(sign(q) * (hx * r1 + hy * r2)) * .012 / max(abs(q), 1e-7); bump *= smoothstep(7., 1.5, d); bump = clamp(bump, -.35, .35); bump *= 1. - .75 * min(1., gloss * 2.); }
    vec3 K = t.rgb * vTint, B = normalize(N + bump); c = K * L;
    // The torch: a cone from the eye.
    if (uTorch > 0.) { float a = dot(-V, uFace), s = smoothstep(.80, .97, a) * .85 + .15 * smoothstep(.3, .9, a); c += K * vec3(1., .90, .74) * uTorch * s * max(dot(B, V), 0.) * 5.5 / (1.2 + d * d) ; }
    // Lamps mirrored in what is polished.
    if (gloss > .02) { vec3 R = reflect(-V, B); float F = gloss * (.05 + .95 * pow(1. - max(dot(B, V), 0.), 5.)); vec3 s = vec3(0); for (int i = 0; i < LAMPS; i++) { if (uLb[i].w <= 0.) break; float y = uLa[i].y - vP.y, k = y / (R.y == 0. ? 1e-5 : R.y); if (k <= 0. || uLa[i].w < 0.) continue; vec2 e = max(abs(vP.xz + R.xz * k - uLa[i].xz) - vec2(uLa[i].w, uLb[i].w), 0.); float b = .02 + S.z * k, a = uLa[i].w * uLb[i].w; s += uLb[i].rgb * exp(-dot(e, e) / (b * b)) * a / (a + b * b); } c += s * F * uOn + L * F * .5; }
  }
  c = mix(uFog * uOn, c, exp(-d * uThick)); c = out3(c); float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); o = vec4(c + (n - .5) / 255., 1.); }`;
export const maskV = `uniform float uFar; void main() { gl_Position = uFar > .5 ? vec4(position.xy * 2., 1., 1.) : projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }`;
export const maskF = `precision mediump float; uniform vec3 uC; out vec4 o; void main() { o = vec4(uC, 1.); }`;
