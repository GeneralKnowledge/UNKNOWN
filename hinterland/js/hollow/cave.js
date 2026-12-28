// The cave the robed people go down to. It is one long living throat, then a gate of arms, then the room where the Great One is.
// It lies along +z with its floor falling; everything is worked out from four lines (middle, floor, width, height), so whoever walks,
// climbs, looks or is lit there asks the same sums. Nothing here knows about the world outside.
import * as THREE from 'base/vendor/three.module.min.js';
import {
  Mould,
  Limbs,
  Parts,
  head,
  trunk,
  frame,
  reach,
  add,
  sub,
  dot,
  cross,
  unit,
  mix,
  len,
  ARM,
} from 'base/flesh.js';
import { partV, fleshF } from 'base/glsl-flesh.js';
import { Climber, Hands, heads } from 'base/creatures.js';
import { Mason } from 'base/blocks.js';
import { hash, noise, smooth, lerp } from 'base/random.js';

export const GATE = 70,
  END = 112,
  DEEP = 14,
  ONE = [0, -DEEP + 9.4, 104],
  KNEEL = 91; // KNEEL: from here on somebody kneeling is before it
export const CHAMBER = [31, 45],
  TAU = 6.2831853,
  clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const middle = z => mid(z);
const mid = z => 5.2 * Math.sin(z / 9.5) * smooth(2, 16, z) * (1 - smooth(48, 66, z)),
  low = z => -DEEP * smooth(3, 67, z);
const room = z => smooth(CHAMBER[0], CHAMBER[0] + 5, z) * (1 - smooth(CHAMBER[1] - 5, CHAMBER[1], z)),
  hall = z => smooth(71.6, 80, z) * Math.sqrt(clamp((END - z) / 9, 0, 1)),
  gate = z => Math.exp(-(((z - GATE) / 2.2) ** 2));
const wide = z =>
    lerp(1.45 + 0.28 * Math.sin(z * 0.41) + 1.9 * room(z) - 0.58 * gate(z), 9.6, z > 71.6 ? hall(z) : 0) *
    (z > 80 ? clamp((END - z) / 2, 0.02, 1) : 1),
  tall = z =>
    lerp(3.0 + 0.35 * Math.sin(z * 0.23 + 1) + 2.2 * room(z) - 0.25 * gate(z), 17.4, z > 71.6 ? hall(z) : 0);
// How far the wall comes in at an angle round (0 is the middle of the floor), as a share of the way across: ribs, folds and swellings.
function fold(z, v) {
  const c = -Math.cos(v),
    k = smooth(-0.62, 0.05, c),
    big = z > 74 ? 0.55 : 1,
    s = z * 0.62 + 0.5 * noise(z * 0.21, 1.2 * Math.cos(v), 71),
    f = s - Math.floor(s),
    rib = Math.exp(-(((f - 0.5) / 0.19) ** 2));
  return (
    k *
      big *
      (0.13 * rib +
        0.1 * noise(z * 0.33 + 1.3 * Math.sin(v), 1.6 * Math.cos(v) + 5, 72) +
        0.05 * noise(z * 1.25 + 3 * Math.sin(v), 3 * Math.cos(v), 73)) +
    (k > 0.02 ? 0.012 * k * noise(z * 4, v * 5, 74) : 0)
  );
}
export function skin(z, v, bare) {
  const w = wide(z),
    h = tall(z),
    up = Math.cos(v) < 0,
    H = up ? h * 0.58 : h * 0.42,
    s = Math.abs(Math.sin(v)) / w,
    c = Math.abs(Math.cos(v)) / H,
    r = (up ? 1 / Math.hypot(s, c) : 1 / (s ** 4 + c ** 4) ** 0.25) * (bare ? 1 : 1 - fold(z, v));
  return [mid(z) + Math.sin(v) * r, low(z) + h * 0.42 - Math.cos(v) * r, z];
}
export function floor(x, z) {
  const d = clamp(Math.abs(x - mid(z)) / wide(z), 0, 0.97);
  return low(z) + tall(z) * 0.42 * (1 - (1 - d ** 4) ** 0.25);
}
function out(z, v) {
  const e = 0.05,
    a = sub(skin(z + e, v), skin(z - e, v)),
    b = sub(skin(z, v + e / 2), skin(z, v - e / 2)),
    t = unit(b),
    n = unit(cross(a, b));
  return [n, a, t];
}
// What the climbing things ask (base/creatures.js): u is how far in, v the angle round.
export const surface = {
  wide: z => (wide(z) + tall(z) * 0.5) / 2,
  at(z, v) {
    const [n, a, t] = out(z, v),
      s = unit(add(a, n, -dot(a, n)));
    return { p: skin(z, v), n, s, t };
  },
  find(p) {
    const z = clamp(p[2], 0.5, END - 0.6),
      h = tall(z) * 0.42;
    return [z, Math.atan2(p[0] - mid(z), -(p[1] - low(z) - h))];
  },
};

// ------------------------------------------------------------------ candles, and the light they give
const CANDLES = (() => {
  const l = [];
  const at = (z, side, n, r = 0.28, y = 0) => {
    const w = wide(z),
      x = mid(z) + side * w;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + z,
        d = r * Math.sqrt(i / n),
        X = x + Math.cos(a) * d,
        Z = z + Math.sin(a) * d * 1.5;
      l.push({
        p: [X, floor(X, Z) + y, Z],
        h: 0.06 + 0.17 * hash(i, Math.round(z * 7), 5),
        g: Math.round(z * 10) + side,
      });
    }
  };
  for (const [z, s, n] of [
    [7, 1, 3],
    [14.5, -1, 4],
    [22, 1, 4],
    [30, -1, 3],
    [34.5, 1, 9],
    [38.5, -1, 8],
    [42, 1, 9],
    [49, 1, 4],
    [56, -1, 5],
    [62, 1, 5],
    [66.5, -1, 6],
    [66.5, 1, 6],
  ])
    at(z, s * 0.76, n); // on the ledge where the wall begins
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) at(78 + i * 2.9, s * (0.7 + 0.03 * (i % 2)), 5, 0.45);
  for (let i = 0; i < 9; i++) at(96.2 + 0.9 * Math.abs(i - 4) ** 1.3 * 0.5, (i - 4) * 0.105, 7, 0.5);
  return l;
})();
const PILES = (() => {
  const m = new Map();
  for (const c of CANDLES) {
    const q = m.get(c.g) ?? { p: [0, 0, 0], n: 0 };
    q.p = add(q.p, [c.p[0], c.p[1] + c.h + 0.25, c.p[2]]);
    q.n++;
    m.set(c.g, q);
  }
  return [...m.values()].map(q => ({
    p: q.p.map(v => v / q.n),
    n: q.n,
    r: q.p[2] / q.n > 72 ? 1.6 : 1.2,
    k: 0.4 + 0.07 * q.n,
  }));
})();
const GLORY = { p: [0, ONE[1] + 0.9, 106.6], r: 3.4, k: 1.15 },
  WARM = [1.0, 0.58, 0.29],
  GOLD = [1.0, 0.7, 0.4];
function light(p, front) {
  let c = [0, 0, 0],
    d = [0, 0, 0],
    sum = 0;
  const take = (q, r, k, C, past) => {
    const v = sub(q, p),
      r2 = dot(v, v),
      f = (k / (1 + r2 / (r * r))) * past;
    if (f < 1e-3) return;
    const w = f;
    c = add(c, C, f);
    d = add(d, unit(v), w);
    sum += w;
  };
  for (const q of PILES) {
    const far = Math.abs(q.p[2] - p[2]),
      hid = q.p[2] < 71 ? 1 - smooth(7, 13, far) : p[2] < 71 ? 1 - smooth(5, 12, far) : 1;
    if (hid > 0) take(q.p, q.r, q.k, WARM, hid);
  }
  if (p[2] > 66 && front !== true) take(GLORY.p, GLORY.r, GLORY.k, GOLD, smooth(66, 76, p[2]));
  const l = Math.hypot(...d);
  return { c, d: l > 1e-6 ? d.map(v => v / l) : [0, 1, 0], k: sum ? Math.min(0.9, l / sum) : 0 };
}

// ------------------------------------------------------------------ the shell
function shell(z0, z1, step, round) {
  const Z = [];
  for (let z = z0; z < z1 - 1e-6;) {
    Z.push(z);
    z += step(z);
  }
  Z.push(z1);
  const P = [],
    N = [],
    L = [],
    G = [],
    F = [],
    I = [],
    m = round + 1;
  for (const z of Z)
    for (let i = 0; i <= round; i++) {
      const v = (i / round) * TAU,
        p = skin(z, v),
        [n] = out(z, v),
        f = fold(z, v),
        k = smooth(-0.6, 0.1, -Math.cos(v)),
        q = light(add(p, n, 0.12)),
        e = 0.22,
        about = (fold(z + e, v) + fold(z - e, v) + fold(z, v + 0.09) + fold(z, v - 0.09)) / 4;
      P.push(...p);
      N.push(...n);
      L.push(clamp(0.78 + (f - about) * 9, 0.12, 1) * (0.72 + 0.28 * Math.abs(Math.cos(v)) ** 0.5), k);
      G.push(...q.c);
      F.push(...q.d, q.k);
    }
  for (let j = 0; j < Z.length - 1; j++)
    for (let i = 0; i < round; i++) {
      const a = j * m + i,
        b = a + m;
      I.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new THREE.BufferGeometry(),
    put = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  put('position', P, 3);
  put('normal', N, 3);
  put('aLook', L, 2);
  put('aGlow', G, 3);
  put('aFrom', F, 4);
  g.setIndex(I);
  g.computeBoundingSphere();
  g.boundingSphere.radius += 0.5;
  return g;
}
// What is bumped into: slabs down both sides, over the top and just under the floor. Nobody sees them.
function solids() {
  const b = new Mason(3),
    S = [];
  for (let z = -6; z < END; z += z > 70 && z < 82 ? 1 : 2) S.push(z);
  S.push(END);
  for (let i = 0; i < S.length - 1; i++) {
    const a = S[i],
      c = S[i + 1],
      e = z => {
        const q = Math.max(z, 0.01),
          big = smooth(72, 80, q);
        return { x: mid(q), w: wide(q) * lerp(0.93, 0.84, big), y: low(q), h: tall(q) };
      },
      A = e(a),
      C = e(c);
    for (const s of [-1, 1]) {
      const x0 = A.x + s * A.w,
        x1 = C.x + s * C.w,
        X0 = x0 + s * 1.2,
        X1 = x1 + s * 1.2,
        y = Math.min(A.y, C.y) - 1;
      const q =
        s > 0
          ? [
              [x0, a],
              [X0, a],
              [X1, c],
              [x1, c],
            ]
          : [
              [X0, a],
              [x0, a],
              [x1, c],
              [X1, c],
            ];
      b.solidOnly([
        ...q.map(([x, z]) => [x, y, z]),
        ...q.map(([x, z]) => [x, y + Math.max(A.h, C.h) + 2, z]),
      ]);
    }
    const l = Math.min(A.x - A.w, C.x - C.w) - 1,
      r = Math.max(A.x + A.w, C.x + C.w) + 1,
      slab = (y0, y1, t) =>
        b.solidOnly([
          [l, y0, a],
          [r, y0, a],
          [r, y1, c],
          [l, y1, c],
          [l, y0 + t, a],
          [r, y0 + t, a],
          [r, y1 + t, c],
          [l, y1 + t, c],
        ]);
    slab(A.y + A.h * 0.9, C.y + C.h * 0.9, 1);
    slab(A.y - 1.05, C.y - 1.05, 1);
  }
  const y = -DEEP;
  b.solidOnly([
    [-3.4, y, 99.2],
    [3.4, y, 99.2],
    [6.5, y, 111],
    [-6.5, y, 111],
    [-2, y + 9, 101],
    [2, y + 9, 101],
    [3, y + 9, 111],
    [-3, y + 9, 111],
  ]);
  return b.solids;
}

// ------------------------------------------------------------------ people on their knees
function kneeler(bowed) {
  const m = new Mould([-0.48, -0.02, -0.62], [0.48, 1.22, 1.0], 0.034),
    down = [0, -1, 0];
  m.egg([0, 0.1, -0.1], [0.33, 0.2, 0.46], 0.06);
  m.egg([0, 0.27, -0.16], [0.25, 0.2, 0.3], 0.1); // the robe on the ground, over the heels
  if (!bowed) {
    m.bone([0, 0.35, -0.12], [0, 0.8, 0.02], 0.195, 0.165, 0.1);
    m.bone([-0.15, 0.83, 0.01], [0.15, 0.83, 0.01], 0.085, 0.085, 0.06);
    for (const s of [-1, 1]) {
      m.bone([s * 0.2, 0.8, 0.02], [s * 0.24, 0.55, 0.12], 0.075, 0.085, 0.04);
      m.bone([s * 0.24, 0.55, 0.12], [s * 0.045, 0.7, 0.36], 0.085, 0.06, 0.03);
      m.bone([s * 0.04, 0.7, 0.37], [s * 0.022, 0.86, 0.43], 0.028, 0.016, 0.01);
    }
    m.egg([0, 1.0, 0.08], [0.125, 0.155, 0.15], 0.05);
    m.egg([0, 0.965, 0.235], [0.085, 0.115, 0.085], 0.02, null, true);
    m.egg([0, 0.97, 0.135], [0.07, 0.09, 0.075], 0.01);
  } else {
    m.bone([0, 0.34, -0.1], [0, 0.3, 0.36], 0.2, 0.155, 0.1);
    m.bone([-0.14, 0.27, 0.38], [0.14, 0.27, 0.38], 0.08, 0.08, 0.05);
    for (const s of [-1, 1]) {
      m.bone([s * 0.19, 0.24, 0.38], [s * 0.2, 0.07, 0.66], 0.075, 0.075, 0.04);
      m.bone([s * 0.2, 0.06, 0.66], [s * 0.16, 0.03, 0.88], 0.045, 0.03, 0.02);
    }
    m.egg([0, 0.17, 0.56], [0.115, 0.13, 0.15], 0.05);
  }
  return m.geometry(0.05);
}
const PLACES = (() => {
  const l = [];
  for (let r = 0; r < 5; r++) {
    const n = 7 + r * 2;
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * (0.185 - 0.014 * r),
        R = 9.0 + r * 1.7,
        x = Math.sin(a) * R + 0.3 * (hash(r, i, 41) - 0.5),
        z = 104 - Math.cos(a) * R;
      if (Math.abs(x) < 0.95 || Math.abs(x) > 6.4) continue;
      l.push({
        x,
        z,
        a: Math.atan2(-x, 103 - z),
        bowed: hash(r, i, 42) < 0.34,
        k: 0.94 + 0.12 * hash(r, i, 43),
        near: r + hash(r, i, 44),
      });
    }
  }
  return l.sort((a, b) => a.near - b.near);
})();
export const SEATS = PLACES.length;

// ------------------------------------------------------------------ all of it, made once
const flameV = `uniform float uTime,uPx;attribute float aSeed;varying float vS,vD;void main(){vS=aSeed;vec4 v=modelViewMatrix*vec4(position,1.);vD=-v.z;v.xyz*=1.-.05/max(.2,length(v.xyz));gl_Position=projectionMatrix*v;gl_PointSize=min(400.,uPx*.62/max(.25,-v.z));}`;
const flameF = `precision highp float;uniform float uTime;varying float vS,vD;void main(){vec2 p=(gl_PointCoord-.5)*vec2(2.,-2.);float t=uTime*(3.+fract(vS*7.)*2.)+vS*40.,b=1.+.08*sin(t*2.1)+.06*sin(t*3.7);vec2 q=p*3.4;q.x+=.10*sin(t)*max(0.,q.y+.3);float w=.30*sqrt(max(0.,1.-q.y/(1.05*b)))*smoothstep(-.42,-.05,q.y);float f=smoothstep(.10,-.10,abs(q.x)-w)*step(q.y,1.05*b)*step(-.42,q.y);float h=exp(-dot(p,p)*5.)*(1.-smoothstep(.7,1.,length(p)));vec3 c=mix(vec3(1.,.45,.10),vec3(1.,.86,.52),smoothstep(.25,-.05,abs(q.x)))*f*1.0+vec3(1.,.42,.12)*h*.16*b;gl_FragColor=vec4(c*exp(-vD*.016),0.);}`;

export class Cave {
  // slap(p, loud): a hand comes down on the wall at p.
  constructor(stage, { dye = 0x5a1a20, slap = () => {}, plenty = 1 } = {}) {
    this.stage = stage;
    this.group = new THREE.Group();
    this.uKindle = { value: 1 };
    this.uEye = { value: 0 };
    this.uGilt = { value: 0.62 };
    this.uBreath = { value: new THREE.Vector3(0.045, 0.85, 0) };
    this.t = 0;
    this.eye = 0;
    this.open = 0;
    this.solids = solids();
    this.lamps = [
      { at: [0, 0, 0], c: [2, 1, 0.34], r: 1.6, flicker: 0.09, on: null },
      { at: [...GLORY.p], c: [0, 0, 0], r: 6, flicker: 0.02 },
    ];
    this.making = this.#make(dye, slap, plenty);
  }
  // Works on it for about ms thousandths of a second; true when it is all there.
  build(ms = 1e9) {
    const t = performance.now();
    while (this.making) {
      if (this.making.next().done) this.making = null;
      if (performance.now() - t > ms) break;
    }
    return !this.making;
  }
  *#make(dye, slap, plenty) {
    const { stage } = this;
    const own = { uKindle: this.uKindle, uEye: this.uEye, uBreath: this.uBreath },
      mat =
        (d, u = {}, o = {}) =>
        (v, f, more = {}) =>
          stage.mat(
            v,
            f,
            { ...stage.deepU, uSkin: { value: 0 }, ...own, ...u },
            { ...o, defines: { DEEP: 1, ...d, ...more } },
          ),
      add1 = (m, cull) => {
        m.frustumCulled = !!cull;
        this.group.add(m);
        return m;
      };
    // walls
    const wall = mat(
        { GLOW: 1, BREATHE: 1, GRAIN: '2.3', WET: '1.5', PALE: '1.', COLD: 'vec3(.62,.92,1.08)' },
        {},
        { side: THREE.DoubleSide },
      )(partV, fleshF),
      fine = z => 0.2;
    for (const [a, b] of [
      [-3.8, 18],
      [18, 36],
      [36, 54],
      [54, 72.2],
    ]) {
      add1(new THREE.Mesh(shell(a, b, fine, 44), wall), true);
      yield;
    }
    add1(
      new THREE.Mesh(
        shell(72.2, END - 0.05, z => (z < 80 || z > 107 ? 0.25 : 0.4), 84),
        wall,
      ),
      true,
    );
    yield;
    {
      const g = new THREE.CircleGeometry(4, 12).rotateX(Math.PI),
        n = g.attributes.position.count;
      g.translate(0, 1.4, -3.7);
      g.deleteAttribute('uv');
      g.setAttribute('aLook', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('aFrom', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
      add1(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide })), true);
    } // the dark behind the way out
    // who is in the walls: more of them the further down one goes
    const still = { still: true, defines: { GLOW: 1 } },
      S = [],
      T = [],
      K = [];
    for (let i = 0; i < 420 && S.length < 150; i++) {
      const z = 9 + 60 * hash(i, 1, 51) ** 0.62,
        v = 1.25 + (TAU - 2.5) * hash(i, 2, 51),
        g = surface.at(z, v),
        a = TAU * hash(i, 3, 51),
        F = unit(
          add(
            g.s.map(q => q * Math.cos(a)),
            g.t,
            Math.sin(a),
          ),
        ),
        W = cross(g.n, F),
        k = 0.95 + 0.2 * hash(i, 4, 51);
      if (gate(z) > 0.2) continue;
      if (hash(i, 5, 51) < 0.24) {
        T.push([
          add(g.p, g.n, 0.005 + 0.05 * hash(i, 6, 51)),
          frame(F, unit(add(g.n, F, 0.4 * (hash(i, 7, 51) - 0.5)))),
          1.05 * k,
        ]);
        continue;
      } // lying along the wall, or reaching a little way out of it
      const s = add(g.p, unit([g.p[0] - mid(z), g.p[1] - low(z) - 0.42 * tall(z), 0]), 0.24),
        lift = hash(i, 8, 51) ** 3 * 0.3,
        E0 = surface.at(...surface.find(add(add(g.p, F, 0.26 * k), W, 0.08 * (hash(i, 9, 51) - 0.5)))),
        e = add(E0.p, E0.n, 0.015 + lift * 0.7),
        G = surface.at(...surface.find(add(e, F, 0.26 * k))),
        w = add(G.p, G.n, 0.04 + lift),
        under = q => {
          const c = [mid(q[2]), low(q[2]) + 0.42 * tall(q[2]), q[2]],
            [Z, V] = surface.find(q);
          return len(sub(q, c)) > len(sub(skin(Z, V), c)) + 0.05;
        };
      if (!under(s) || !under(add(s, sub(e, s), -0.2))) continue;
      S.push([
        s,
        e,
        w,
        G.n,
        unit(add(unit(sub(w, e)), G.n, lift - 0.12)),
        {
          size: k,
          side: hash(i, 10, 51) < 0.5 ? -1 : 1,
          curl: 0.1 + 0.4 * hash(i, 11, 51),
          seed: hash(i, 12, 51),
          stir: lift > 0.12 ? 0.35 : 0,
        },
      ]);
    }
    // round the Great One: everybody who was ever given to it, holding it up
    const heap = [];
    for (let i = 0; i < 190; i++) {
      const a = -Math.PI * hash(i, 1, 61),
        u = hash(i, 2, 61),
        r = 3.9 - 2.0 * u,
        p = [Math.cos(a) * r, -DEEP + 0.1 + 3.6 * u, ONE[2] + 0.4 + Math.sin(a) * r * 0.85],
        O = unit([Math.cos(a), 0.55 + 0.6 * u, Math.sin(a)]),
        k = 1.05 + 0.35 * hash(i, 3, 61);
      heap.push({ p, O, k, u });
      if (i % 3 === 0) {
        T.push([
          add(p, O, 0.02),
          frame([0.5 * (hash(i, 4, 61) - 0.5), 1, 0], unit(add(O, [0, 0.5, 0]))),
          k * 1.15,
        ]);
        continue;
      }
      const to = add(p, unit(add(O, [0, 0.9, -0.15])), 0.5 * k),
        [e, w] = reach(add(p, O, -0.12), to, ARM[0] * k, ARM[1] * k, [hash(i, 5, 61) - 0.5, -0.4, -0.6]);
      S.push([
        add(p, O, -0.12),
        e,
        w,
        unit([-O[0], 0.2, 1]),
        unit(add([0, 1, 0], O, 0.25)),
        {
          size: k,
          side: p[0] < 0 ? 1 : -1,
          curl: 0.12 + 0.2 * hash(i, 6, 61),
          seed: hash(i, 7, 61),
          stir: 0.25,
        },
      ]);
    }
    {
      const g = new THREE.SphereGeometry(1, 40, 20, 0, TAU, 0, Math.PI / 2),
        P = g.attributes.position;
      g.deleteAttribute('uv');
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i),
          y = P.getY(i),
          z = P.getZ(i),
          k = 0.93 + 0.13 * noise(x * 4 + 9, z * 4 + y * 3, 77);
        P.setXYZ(i, x * 3.75 * k, -DEEP + y * 3.7 * k, ONE[2] + 0.4 + z * 3.1 * k);
      }
      g.computeVertexNormals();
      this.#bright(g);
      add1(new THREE.Mesh(g, mat({ GLOW: 1, GRAIN: '2.', PALE: '.5' })(partV, fleshF)), true);
    }
    yield;
    // the wheels behind its head
    const wheel = (n, r, size, turn, y = ONE[1] + 0.9) => {
      for (let i = 0; i < n; i++) {
        const a = ((i + turn) / n) * TAU,
          d = [Math.cos(a), Math.sin(a), 0],
          side = [-d[1], d[0], 0],
          at = (q, s, b = 0) => [d[0] * q + side[0] * s, y + d[1] * q + side[1] * s, ONE[2] + 1.7 + b];
        if (d[1] < -0.8) continue;
        const l = (ARM[0] + ARM[1]) * size;
        K.push([
          at(r, 0),
          at(r + ARM[0] * size * 0.97, 0.12 * size, -0.05 * size),
          at(r + l * 0.96, 0, -0.1),
          [0, 0, 1],
          d,
          { size, side: 1, curl: 0.05, seed: hash(i, n, 62), stir: 0.12 },
        ]);
      }
    };
    wheel(30, 1.6, 2.6, 0);
    wheel(44, 3.55, 2.9, 0.5);
    const lay = (list, rough, make, pale) => {
      const L = new Limbs(mat({ WET: '.8', PALE: pale }, make), list.length, { ...still, rough });
      list.forEach((q, i) => L.set(i, ...q));
      L.show(list.length);
      L.lend(list.length, light);
      add1(L.mesh);
      return L;
    };
    lay(S, true, {}, '.45');
    lay(K, true, { uSkin: this.uGilt }, '.0');
    const Face = new Parts(mat({ GLOW: 1, PALE: '.45' }), heads(), T.length);
    T.forEach((q, i) => Face.put(i, ...q));
    Face.lend(light);
    add1(Face.mesh);
    yield;
    this.#one(mat, add1);
    yield;
    this.#gate(mat, add1);
    yield;
    // those who came down to pray
    this.robe = { value: new THREE.Color(dye) };
    const cloth = mat(
        { GLOW: 1, TINT: 'uTint', ROBE: '.68', SWAY: '.030', WET: '.06' },
        { uTint: this.robe },
      ),
      decl = f => f.replace('uniform float uSkin;', 'uniform float uSkin;uniform vec3 uTint;');
    this.flock = [false, true].map(b => {
      const l = PLACES.filter(p => p.bowed === b),
        P = new Parts((v, f, d) => cloth(v, decl(f), d), kneeler(b), l.length);
      l.forEach((p, i) =>
        P.put(
          i,
          [p.x, floor(p.x, p.z), p.z],
          [
            [Math.cos(p.a), 0, -Math.sin(p.a)],
            [0, 1, 0],
            [Math.sin(p.a), 0, Math.cos(p.a)],
          ].map((q, i) => (i ? q : q)),
          p.k,
        ),
      );
      P.lend(light, 0.5);
      add1(P.mesh);
      P.places = l;
      return P;
    });
    yield;
    // candles
    {
      const w = new THREE.CylinderGeometry(0.019, 0.024, 1, 7, 1).translate(0, 0.5, 0),
        n = w.attributes.position.count;
      w.deleteAttribute('uv');
      w.setAttribute('aLook', new THREE.BufferAttribute(new Float32Array(n * 2).fill(1), 2));
      const W = new Parts(mat({ TINT: 'vec3(.62,.53,.37)' }), w, CANDLES.length),
        m = new THREE.Matrix4();
      CANDLES.forEach((c, i) => {
        W.put(i, c.p, frame([0, 1, 0], [0, 0, 1]));
        W.mesh.setMatrixAt(i, m.makeScale(1, c.h, 1).setPosition(...c.p));
      });
      W.mesh.material = mat({ GLOW: 1, TINT: 'vec3(.62,.53,.37)', WET: '.2' })(partV, fleshF);
      W.lend(light, 0.2);
      add1(W.mesh);
      const g = new THREE.BufferGeometry();
      g.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          CANDLES.flatMap(c => [c.p[0], c.p[1] + c.h + 0.035, c.p[2]]),
          3,
        ),
      );
      g.setAttribute(
        'aSeed',
        new THREE.Float32BufferAttribute(
          CANDLES.map((c, i) => hash(i, 3, 9)),
          1,
        ),
      );
      this.uPx = { value: 900 };
      const f = add1(
        new THREE.Points(
          g,
          new THREE.ShaderMaterial({
            vertexShader: flameV,
            fragmentShader: flameF,
            uniforms: { uTime: stage.U.uTime, uPx: this.uPx },
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            premultipliedAlpha: true,
          }),
        ),
      );
      f.renderOrder = 9;
    }
    yield;
    // what goes about on the walls
    this.climber = new Climber(mat({ WET: '.8', PALE: '.35', GLOW: 1 }), surface, { slap, light });
    this.climber.meshes.forEach(m => add1(m));
    this.climber.put(38, 2.6, 0);
    this.hands = [
      new Hands(mat({ WET: '.5', PALE: '.5', GLOW: 1 }), surface, Math.round(34 * plenty), {
        light,
        spread: [
          [10, 30],
          [0.9, TAU - 0.9],
        ],
      }),
      new Hands(mat({ WET: '.5', PALE: '.5', GLOW: 1 }), surface, Math.round(40 * plenty), {
        light,
        spread: [
          [46, 67],
          [0.9, TAU - 0.9],
        ],
      }),
    ];
    for (const h of this.hands) add1(h.mesh);
    this.group.updateMatrixWorld(true);
  }
  // Light for a shape that stays where it is, worked out at every point of it.
  #bright(g, m = new THREE.Matrix4(), front) {
    const P = g.attributes.position,
      n = P.count,
      G = [],
      F = [],
      v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const q = light(v.fromBufferAttribute(P, i).applyMatrix4(m).toArray(), front);
      G.push(...q.c);
      F.push(...q.d, q.k);
    }
    if (!g.attributes.aLook)
      g.setAttribute(
        'aLook',
        new THREE.Float32BufferAttribute(
          new Array(n * 2).fill(0).map((_, i) => (i % 2 ? 0 : 0.8)),
          2,
        ),
      );
    g.setAttribute('aGlow', new THREE.Float32BufferAttribute(G, 3));
    g.setAttribute('aFrom', new THREE.Float32BufferAttribute(F, 4));
  }
  #one(mat, add1) {
    const [x, y, z] = ONE,
      k = 11,
      s = 8,
      look = [0, -0.1, -1],
      F = frame([0, 1, 0], look),
      m = new Mould([-0.12, -0.24, -0.14], [0.12, 0.15, 0.15], 0.0052);
    head(m, [0, 0, 0], frame([0, 1, 0], [0, 0, 1]), 1, { mouth: 0.1, neck: 0.14, lids: false });
    const gilt = { uSkin: this.uGilt },
      big = mat({ GRAIN: '6.', WET: '.9', GLOW: 1, LAMPS: '1.' }, gilt),
      lit = P => {
        const M = new THREE.Matrix4();
        P.mesh.getMatrixAt(0, M);
        this.#bright(P.mesh.geometry, M, true);
      };
    const H = new Parts(big, m.geometry(0.014), 1);
    H.put(0, [x, y, z], F, k);
    lit(H);
    add1(H.mesh);
    const t = new Mould([-0.34, -0.72, -0.2], [0.34, 0.12, 0.2], 0.0125);
    trunk(t, [0, 0, 0], frame([0, 1, 0], [0, 0, 1]), 1, { ribs: 1.3 });
    t.bone([0, -0.02, 0], [0, 0.09, -0.02], 0.055, 0.052, 0.04);
    const B = new Parts(big, t.geometry(0.03), 1);
    B.put(0, [x, y - 1.95, z + 0.55], frame([0, 1, 0], [0, -0.04, -1]), s);
    lit(B);
    add1(B.mesh);
    const ball = new THREE.SphereGeometry(1, 24, 18);
    ball.deleteAttribute('uv');
    ball.setAttribute(
      'aLook',
      new THREE.BufferAttribute(new Float32Array(ball.attributes.position.count * 2).fill(1), 2),
    );
    const E = new Parts(mat({ EYE: 1, GRAIN: '.6', WET: '1.4', GLOW: 1, LAMPS: '1.' }, gilt), ball, 2);
    for (const e of [-1, 1])
      E.put(
        (e + 1) / 2,
        add(add(add([x, y, z], F[0], e * 0.031 * k), F[1], 0.0035 * k), F[2], 0.064 * k),
        F,
        0.0185 * k,
      );
    E.lend(p => light(p, true));
    add1(E.mesh);
    this.arms = new Limbs(big, 6);
    add1(this.arms.mesh);
    this.#arms(0);
    this.arms.lend(6, p => light(p, true));
  }
  // Six arms: two pressed together, two that offer, two raised. They have not moved for longer than there have been people here. They can.
  #arms(o) {
    const [x, y, z] = ONE,
      s = 8,
      S = (e, a, b, c = 0.55) => [x + e * a * s, y - 1.95 - b * s, z + c],
      breath = 0.05 * Math.sin(this.t * 0.45);
    let i = 0;
    for (const e of [-1, 1]) {
      const put = (a, c, pole, up, to, curl) => {
        const [b, w] = reach(a, c, ARM[0] * s, ARM[1] * s, pole);
        this.arms.set(i, a, b, w, up, to, { size: s, side: e, curl, seed: 0.2 + i * 0.11, stir: 0 });
        i++;
      };
      put(
        S(e, 0.12, 0.1, 0.1),
        [x + e * 0.2 * s * 0.13, y - 4.3 + breath, z - 2.5],
        [e, -0.8, 0.2],
        [e, 0, -0.15],
        unit([-e * 0.06, 1, -0.16]),
        0.02,
      );
      put(
        S(e, 0.17, 0.045),
        [x + e * lerp(2.9, 2.2, o), y - 5.1 + 0.9 * o + breath, z - lerp(3.6, 4.4, o)],
        [e * 0.9, -0.7, 0.3],
        unit([e * 0.25, -1, 0.35]),
        unit([e * 0.15, 0.1, -1]),
        lerp(0.16, 0.05, o),
      );
      put(
        S(e, 0.18, 0.0, 0.8),
        [x + e * lerp(4.0, 4.5, o), y + lerp(1.1, 1.9, o) + breath, z + 0.2],
        [e * 0.6, -1, 0.35],
        unit([e * 0.1, 0.05, 1]),
        unit([e * 0.16, 1, 0.02]),
        lerp(0.1, 0.03, o),
      );
    }
    this.arms.show(6);
  }
  // The gate: arms from both sides of the narrow place, each holding the wrist of the one that comes to meet it.
  #gate(mat, add1) {
    this.bars = [];
    for (let i = 0; i < 17; i++)
      for (const e of [-1, 1])
        for (const b of [0, 1])
          this.bars.push({
            e,
            y: 0.1 + i * 0.165 + 0.03 * e,
            z: GATE + (b ? 0.28 : -0.02) + 0.1 * hash(i, e + 2, 81),
            i,
            wait: 0.55 * hash(i, e + b * 3 + 5, 82),
            k: 1.05 + 0.14 * hash(i, e, 83),
          });
    this.doors = new Limbs(mat({ WET: '.8', GLOW: 1, PALE: '.4' }), this.bars.length);
    add1(this.doors.mesh);
    this.#bars();
    this.doors.lend(this.bars.length, p => light(add(p, [0, 0, -1.2])));
  }
  #bars() {
    this.bars.forEach((q, i) => {
      const { e, y, z, k } = q,
        o = smooth(q.wait, q.wait + 0.45, this.open),
        Y = low(z) + y,
        h = clamp((y - 1.2) / 1.75, -1, 1),
        wall = wide(z) * Math.sqrt(1 - Math.abs(h) ** (h < 0 ? 4 : 2) * 0.97) + 0.02,
        a = [mid(z) + e * (wall + 0.05), Y, z],
        shut = [
          mid(z) - e * 0.1 + e * 0.02 * Math.sin(this.t * 0.8 + i),
          Y + 0.05 * Math.sin(i * 1.7),
          z - 0.03,
        ],
        away = [mid(z) + e * (wall - 0.05), Y + 0.16, z + 0.5 * k],
        c = mix(shut, away, o),
        [b, w] = reach(a, add(c, [e * 0.0, 0, -0.12 * Math.sin(Math.PI * o)]), ARM[0] * k, ARM[1] * k, [
          e * (1 - 2 * o),
          0.15 - 0.6 * (1 - o),
          -0.8 + 0.5 * o,
        ]);
      this.doors.set(
        i,
        a,
        b,
        w,
        unit([0, 0.35, -1]),
        unit(mix([-e, 0.02 * (i % 5), 0.1], [-e * 0.1, 0.3, 1], o)),
        { size: k, side: e, curl: lerp(0.42, 0.12, o), seed: hash(i, 1, 84), stir: 0 },
      );
    });
    this.doors.show(this.bars.length);
  }
  // How many are here, 0 to 1: the nearest places fill first.
  fill(k) {
    const n = Math.round(k * SEATS),
      last = PLACES[Math.max(0, n - 1)]?.near ?? -1;
    for (const P of this.flock) {
      let i = 0;
      for (const p of P.places) if (n && p.near <= last) i++;
      P.mesh.count = i;
    }
    this.many = n;
  }
  // p: where the visitor is, in here. one: they are one of the robed. kneeling: 0 to 1. Returns { taken } while something has hold of them.
  update(dt, p, { h = 0, one = false, kneeling = 0, eye = p }) {
    this.t += dt;
    const { climber: C, stage } = this,
      z = p[2];
    this.uKindle.value = 1 + 0.05 * Math.sin(this.t * 7.3) + 0.04 * Math.sin(this.t * 11.9 + 1);
    this.uPx.value =
      ((stage.fixed?.h ?? stage.size.h) * (stage.fixed?.px ?? stage.size.px)) /
      (2 * Math.tan((stage.cam.fov * Math.PI) / 360));
    // the light that is worked out as it goes: the nearest candles, and what burns behind the Great One
    {
      const l = this.lamps[0];
      let best = l.on,
        d = best ? Math.hypot(...sub(best.p, p)) - 1.2 : 1e9;
      for (const q of PILES) {
        const e = Math.hypot(...sub(q.p, p));
        if (e < d) {
          d = e;
          best = q;
        }
      }
      if (best !== l.on) {
        if (!l.on) {
          l.at = [...best.p];
          l.k = 1;
        }
        l.on = best;
      }
      const k = 1 - Math.exp(-dt * 2.5);
      l.at = mix(l.at, l.on.p, k);
      l.r += (l.on.r - l.r) * k;
      const c = l.on.k * 1.15;
      l.c = WARM.map(v => v * c);
      const g = this.lamps[1],
        a = smooth(66, 80, z) * GLORY.k * (1 + 0.9 * this.eye);
      g.c = GOLD.map(v => v * a);
    }
    const want = z > GATE - 5 && z < GATE + 4 ? 1 : 0;
    if (this.open !== want) {
      this.open = clamp(this.open + (Math.sign(want - this.open) * dt) / 2.6, 0, 1);
      this.#bars();
    }
    const e0 = this.eye;
    this.eye += ((kneeling > 0.5 && z > KNEEL - 6 ? 1 : 0) - this.eye) * (1 - Math.exp(-dt * 0.55));
    if (this.eye < 0.002) this.eye = 0;
    this.uEye.value = smooth(0.15, 1, this.eye);
    if (z > 68) this.#arms(smooth(0, 1, this.eye));
    const who = { u: z, v: surface.find(add(p, [0, 0.4, 0]))[1], h: h };
    if (z < 34) this.hands[0].update(dt, who, one);
    if (z > 40 && z < 74) this.hands[1].update(dt, who, one);
    this.hands[0].mesh.visible = z < 34 + 6;
    this.hands[1].mesh.visible = z > 38;
    let taken = false;
    if (z < 76) {
      const [a, b] = CHAMBER,
        chest = add(p, [0, 1.2, 0]),
        here = z > a - 9 && z < b + 14,
        d = Math.hypot(...sub(chest, C.p));
      C.mood ??= { wait: 3, to: [38, 2.6] };
      let to = C.mood.to,
        speed = 0;
      if (here && !one) {
        const v = surface.find(p);
        to = [clamp(z, a - 6, b + 12), z > a - 9 ? 0 : v[1]];
        const du = to[0] - C.u,
          dv = (to[1] - C.v - TAU * Math.round((to[1] - C.v) / TAU)) * surface.wide(C.u),
          far = Math.hypot(du, dv);
        if (z > a - 2 || C.mood.angry) {
          C.mood.angry = true;
          speed = far < 1.0 ? 0 : 2.5;
        }
        if (d < 1.55) taken = true;
      } // it waits until they are inside
      else {
        C.mood.angry = false;
        if ((C.mood.wait -= dt) < 0) {
          C.mood.wait = 9 + 10 * Math.random();
          C.mood.to =
            one && z > a - 6 && z < b + 6
              ? [clamp(z + 2.5, a + 1, b - 1), Math.PI + (Math.random() - 0.5) * 1.4]
              : [lerp(a + 2, b - 2, Math.random()), 1.5 + 3.2 * Math.random()];
        }
        to = C.mood.to;
        speed = 0.75;
      }
      const du = to[0] - C.u,
        dv = (to[1] - C.v - TAU * Math.round((to[1] - C.v) / TAU)) * surface.wide(C.u),
        far = Math.hypot(du, dv);
      if (far < 0.5) speed = 0;
      C.update(dt, Math.atan2(dv, du), speed, here ? add(p, [0, 1.6, 0]) : null);
    }
    return { taken, near: Math.max(0, 1 - Math.hypot(...sub(p, C.p)) / 9) };
  }
}
