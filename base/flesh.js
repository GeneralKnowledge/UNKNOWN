// Bodies that are not anybody's: shapes run together out of rounded parts, and human arms and hands placed wherever a creature needs them.
// Everything is made here from human measure, whatever its number. A game says where a limb begins, bends and ends; this draws it.
import * as THREE from './vendor/three.module.min.js';
import { limbV, partV, fleshF } from './glsl-flesh.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len = a => Math.hypot(a[0], a[1], a[2]),
  unit = a => {
    const l = len(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ------------------------------------------------------------------ shapes that run into each other
// A block of space that knows how far it is to the nearest skin. Parts are put in one after another and melt together over `k` metres.
export class Mould {
  constructor(lo, hi, cell) {
    this.lo = lo;
    this.cell = cell;
    this.n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1);
    this.d = new Float32Array(this.n[0] * this.n[1] * this.n[2]).fill(9);
  }
  // f(x, y, z): distance to the part. box: [lo, hi] round it. cut: take it away instead.
  put(f, [a, b], k, cut) {
    const { lo, cell: s, n, d } = this,
      m = k + s * 2,
      i0 = [0, 1, 2].map(i => Math.max(0, Math.floor((a[i] - m - lo[i]) / s))),
      i1 = [0, 1, 2].map(i => Math.min(n[i] - 1, Math.ceil((b[i] + m - lo[i]) / s)));
    for (let z = i0[2]; z <= i1[2]; z++)
      for (let y = i0[1]; y <= i1[1]; y++) {
        let q = (z * n[1] + y) * n[0] + i0[0];
        for (let x = i0[0]; x <= i1[0]; x++, q++) {
          const v = f(lo[0] + x * s, lo[1] + y * s, lo[2] + z * s),
            o = d[q];
          if (cut) {
            const h = Math.max(k - Math.abs(o + v), 0) / k;
            d[q] = Math.max(o, -v) + h * h * k * 0.25;
          } else {
            const h = Math.max(k - Math.abs(o - v), 0) / k;
            d[q] = Math.min(o, v) - h * h * k * 0.25;
          }
        }
      }
    return this;
  }
  bone(a, b, ra, rb = ra, k = 0.02, cut) {
    const v = sub(b, a),
      l2 = dot(v, v) || 1e-9,
      R = Math.max(ra, rb);
    return this.put(
      (x, y, z) => {
        const px = x - a[0],
          py = y - a[1],
          pz = z - a[2],
          t = clamp((px * v[0] + py * v[1] + pz * v[2]) / l2, 0, 1),
          dx = px - v[0] * t,
          dy = py - v[1] * t,
          dz = pz - v[2] * t;
        return Math.sqrt(dx * dx + dy * dy + dz * dz) - ra - (rb - ra) * t;
      },
      [a.map((q, i) => Math.min(q, b[i]) - R), a.map((q, i) => Math.max(q, b[i]) + R)],
      k,
      cut,
    );
  }
  // An egg: c its middle, r its three half widths along the axes of F (see frame), k as above.
  egg(c, r, k = 0.02, F = null, cut = false) {
    const m = Math.max(...r),
      least = Math.min(...r);
    return this.put(
      (x, y, z) => {
        let a = x - c[0],
          b = y - c[1],
          e = z - c[2];
        if (F) {
          const u = a * F[0][0] + b * F[0][1] + e * F[0][2],
            v = a * F[1][0] + b * F[1][1] + e * F[1][2];
          e = a * F[2][0] + b * F[2][1] + e * F[2][2];
          a = u;
          b = v;
        }
        const p = Math.sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (e / r[2]) ** 2),
          q = Math.sqrt((a / r[0] ** 2) ** 2 + (b / r[1] ** 2) ** 2 + (e / r[2] ** 2) ** 2);
        return p < 1e-4 ? -least : (p * (p - 1)) / q;
      },
      [c.map(v => v - m), c.map(v => v + m)],
      k,
      cut,
    );
  }
  at(x, y, z) {
    const { lo, cell: s, n, d } = this,
      X = clamp((x - lo[0]) / s, 0, n[0] - 1.001),
      Y = clamp((y - lo[1]) / s, 0, n[1] - 1.001),
      Z = clamp((z - lo[2]) / s, 0, n[2] - 1.001),
      i = X | 0,
      j = Y | 0,
      k = Z | 0,
      u = X - i,
      v = Y - j,
      w = Z - k,
      q = (k * n[1] + j) * n[0] + i,
      a = n[0],
      b = n[0] * n[1],
      L = (p, r, t) => p + (r - p) * t;
    return L(
      L(L(d[q], d[q + 1], u), L(d[q + a], d[q + a + 1], u), v),
      L(L(d[q + b], d[q + b + 1], u), L(d[q + a + b], d[q + a + b + 1], u), v),
      w,
    );
  }
  // The skin, as a mesh: one point in every cell it passes through. aLook.x: how open to the air a point is, 0 in a fold.
  geometry(fold = 0.03) {
    const { n, d, lo, cell: s } = this,
      [X, Y, Z] = n,
      id = new Int32Array(X * Y * Z).fill(-1),
      P = [],
      I = [],
      O = [0, 1, X, X + 1, X * Y, X * Y + 1, X * Y + X, X * Y + X + 1],
      E = [
        [0, 1],
        [2, 3],
        [4, 5],
        [6, 7],
        [0, 2],
        [1, 3],
        [4, 6],
        [5, 7],
        [0, 4],
        [1, 5],
        [2, 6],
        [3, 7],
      ];
    for (let z = 0; z < Z - 1; z++)
      for (let y = 0; y < Y - 1; y++)
        for (let x = 0; x < X - 1; x++) {
          const q = (z * Y + y) * X + x;
          let m = 0;
          for (let i = 0; i < 8; i++) if (d[q + O[i]] < 0) m |= 1 << i;
          if (m === 0 || m === 255) continue;
          let a = 0,
            b = 0,
            c = 0,
            k = 0;
          for (const [i, j] of E) {
            if (((m >> i) & 1) === ((m >> j) & 1)) continue;
            const p = d[q + O[i]],
              t = p / (p - d[q + O[j]]),
              D = j - i;
            a += (i & 1) + (D === 1 ? t : 0);
            b += ((i >> 1) & 1) + (D === 2 ? t : 0);
            c += ((i >> 2) & 1) + (D === 4 ? t : 0);
            k++;
          }
          id[q] = P.length / 3;
          P.push(lo[0] + (x + a / k) * s, lo[1] + (y + b / k) * s, lo[2] + (z + c / k) * s);
        }
    const quad = (a, b, c, e, flip) => {
      if (a < 0 || b < 0 || c < 0 || e < 0) return;
      if (flip) I.push(a, c, b, b, c, e);
      else I.push(a, b, c, b, e, c);
    };
    for (let z = 1; z < Z - 1; z++)
      for (let y = 1; y < Y - 1; y++)
        for (let x = 1; x < X - 1; x++) {
          const q = (z * Y + y) * X + x,
            a = d[q] < 0;
          if (a !== d[q + 1] < 0) quad(id[q - X - X * Y], id[q - X * Y], id[q - X], id[q], !a);
          if (a !== d[q + X] < 0) quad(id[q - 1 - X * Y], id[q - X * Y], id[q - 1], id[q], a);
          if (a !== d[q + X * Y] < 0) quad(id[q - 1 - X], id[q - X], id[q - 1], id[q], !a);
        }
    const N = new Float32Array(P.length),
      L = new Float32Array((P.length / 3) * 2);
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i],
        y = P[i + 1],
        z = P[i + 2],
        e = s * 0.8,
        g = unit([
          this.at(x + e, y, z) - this.at(x - e, y, z),
          this.at(x, y + e, z) - this.at(x, y - e, z),
          this.at(x, y, z + e) - this.at(x, y, z - e),
        ]);
      N.set(g, i);
      let o = 0;
      for (const h of [1, 2.5])
        o +=
          clamp(this.at(x + g[0] * fold * h, y + g[1] * fold * h, z + g[2] * fold * h) / (fold * h), 0, 1) /
          2;
      L[(i / 3) * 2] = o;
    }
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    G.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    G.setAttribute('aLook', new THREE.BufferAttribute(L, 2));
    G.setIndex(I);
    return G;
  }
}

// Which way a part lies: [its right, its up, the way it faces].
export function frame(up, face) {
  const u = unit(up),
    r = unit(cross(u, face));
  return [r, u, cross(r, u)];
}
const into = (F, c, s) => (x, y, z) =>
  [0, 1, 2].map(i => c[i] + s * (F[0][i] * x + F[1][i] * y + F[2][i] * z));
// A human head, s times life size (0.24 m from chin to crown), its middle at c. lids: the eyes are shut. mouth: how far open.
export function head(m, c, F, s = 1, { mouth = 0, lids = true, neck = 0.1, ears = true } = {}) {
  const P = into(F, c, s),
    k = 0.022 * s,
    egg = (p, r, q = k, cut) =>
      m.egg(
        P(...p),
        r.map(v => v * s),
        q,
        F,
        cut,
      ),
    bone = (a, b, ra, rb, q = k, cut) => m.bone(P(...a), P(...b), ra * s, rb * s, q, cut);
  egg([0, 0.03, -0.018], [0.073, 0.088, 0.094]);
  egg([0, -0.045, 0.022], [0.054, 0.06, 0.058], 0.04 * s);
  for (const e of [-1, 1]) {
    egg([e * 0.043, -0.012, 0.05], [0.024, 0.018, 0.022]);
    bone([e * 0.066, -0.03, -0.005], [e * 0.03, -0.088, 0.045], 0.015, 0.013, 0.03 * s);
  }
  bone([-0.04, 0.03, 0.066], [0.04, 0.03, 0.066], 0.013, 0.013);
  egg([0, -0.09, 0.056], [0.021, 0.016, 0.016], 0.025 * s);
  for (const e of [-1, 1]) egg([e * 0.031, 0.004, 0.09], [0.021, 0.014, 0.018], 0.014 * s, true);
  bone([0, 0.024, 0.078], [0, -0.022, 0.098], 0.0065, 0.0105, 0.014 * s);
  for (const e of [-1, 1]) egg([e * 0.012, -0.026, 0.087], [0.0085, 0.007, 0.01], 0.008 * s);
  if (lids) for (const e of [-1, 1]) egg([e * 0.031, 0.004, 0.0655], [0.0185, 0.0145, 0.0165], 0.006 * s);
  if (mouth > 0) {
    egg([0, -0.056 - 0.012 * mouth, 0.08], [0.021, 0.007 + 0.022 * mouth, 0.03], 0.01 * s, true);
  }
  for (const [y, r] of [
    [-0.049, 0.0058],
    [-0.061 - 0.03 * mouth, 0.0068],
  ]) {
    bone(
      [-0.021, y - 0.002 + (y < -0.055 ? 0.003 + 0.012 * mouth : -0.004 * mouth), 0.069],
      [0, y, 0.081],
      r * 0.6,
      r,
      0.007 * s,
    );
    bone(
      [0.021, y - 0.002 + (y < -0.055 ? 0.003 + 0.012 * mouth : -0.004 * mouth), 0.069],
      [0, y, 0.081],
      r * 0.6,
      r,
      0.007 * s,
    );
  }
  if (ears)
    for (const e of [-1, 1]) {
      egg([e * 0.076, -0.004, -0.012], [0.008, 0.03, 0.018], 0.01 * s);
      egg([e * 0.084, -0.002, -0.006], [0.006, 0.017, 0.009], 0.006 * s, true);
    }
  if (neck) bone([0, -0.05, -0.026], [0, -0.07 - neck, -0.036], 0.05, 0.054, 0.035 * s);
  return m;
}
// Chest, belly and hips, s times life size, from the pit of the neck at c down. ribs: how starved.
export function trunk(m, c, F, s = 1, { ribs = 1 } = {}) {
  const P = into(F, c, s),
    k = 0.05 * s,
    egg = (p, r, q = k, cut) =>
      m.egg(
        P(...p),
        r.map(v => v * s),
        q,
        F,
        cut,
      ),
    bone = (a, b, ra, rb, q = k, cut) => m.bone(P(...a), P(...b), ra * s, rb * s, q, cut);
  egg([0, -0.17, 0], [0.15, 0.185, 0.105]);
  egg([0, -0.36, 0.0], [0.115, 0.13, 0.082]);
  egg([0, -0.5, -0.005], [0.15, 0.095, 0.1]);
  for (const e of [-1, 1]) {
    bone([0, -0.03, 0.02], [e * 0.165, -0.035, -0.005], 0.03, 0.045);
    egg([e * 0.075, -0.13, 0.075], [0.075, 0.055, 0.035], 0.04 * s);
    egg([e * 0.08, -0.12, -0.085], [0.055, 0.09, 0.025], 0.04 * s);
    egg([e * 0.1, -0.53, 0], [0.075, 0.075, 0.08]);
    bone([e * 0.015, -0.028, 0.072], [e * 0.15, -0.012, 0.045], 0.009, 0.009, 0.012 * s);
  }
  if (ribs)
    for (let i = 0; i < 6; i++)
      for (const e of [-1, 1]) {
        const y = -0.14 - i * 0.032;
        bone(
          [e * 0.03, y - 0.012, 0.1 - 0.004 * i],
          [e * 0.128, y + 0.02, 0.045],
          0.0065 * ribs,
          0.0065 * ribs,
          0.013 * s,
        );
        bone(
          [e * 0.128, y + 0.02, 0.045],
          [e * 0.135, y + 0.045, -0.045],
          0.0065 * ribs,
          0.0065 * ribs,
          0.013 * s,
        );
      }
  bone([0, -0.02, -0.095], [0, -0.45, -0.09], 0.012, 0.014, 0.02 * s);
  return m;
}

// ------------------------------------------------------------------ arms and legs
export const ARM = [0.31, 0.27],
  LEG = [0.45, 0.43];
const GIRTH = [
  [
    [-0.2, 0.004],
    [-0.15, 0.036],
    [0, 0.058],
    [0.12, 0.06],
    [0.45, 0.046],
    [0.85, 0.038],
    [1, 0.041],
    [1.18, 0.045],
    [1.45, 0.037],
    [1.8, 0.026],
    [2, 0.0245],
  ],
  [
    [-0.16, 0.004],
    [-0.12, 0.06],
    [0, 0.098],
    [0.25, 0.088],
    [0.6, 0.068],
    [0.92, 0.054],
    [1, 0.057],
    [1.12, 0.053],
    [1.35, 0.06],
    [1.7, 0.04],
    [2, 0.036],
  ],
];
let palms = null;
function palm(rough) {
  // wrist at the origin, fingers along +y, the back of the hand towards +z
  palms ??= {};
  if (palms[rough]) return palms[rough];
  const m = new Mould([-0.075, -0.066, -0.04], [0.085, 0.215, 0.035], rough ? 0.0085 : 0.0052),
    t = rough ? 1.22 : 1;
  m.egg([0, 0.055, 0], [0.041, 0.052, 0.0155], 0.02);
  m.bone([0, -0.02, 0], [0, 0.02, 0], 0.0235, 0.026, 0.02);
  [
    [-0.032, 0.15, 0.0072],
    [-0.0115, 0.182, 0.008],
    [0.01, 0.19, 0.0083],
    [0.031, 0.176, 0.008],
  ].forEach(([x, y, r]) => {
    const mid = 0.088 + (y - 0.088) * 0.48;
    m.bone([x * 0.85, 0.045, 0.004], [x, 0.088, 0.003], r * t, r * 1.2 * t, 0.012);
    m.bone([x, 0.088, 0.003], [x * 1.12, mid, 0], r * 1.15 * t, r * 1.05 * t, 0.005);
    m.bone([x * 1.12, mid, 0], [x * 1.2, y, -0.002], r * 1.08 * t, r * 0.72 * t, 0.004);
  });
  m.bone([0.028, 0.022, -0.004], [0.056, 0.066, -0.008], 0.0145, 0.0112, 0.014);
  m.bone([0.056, 0.066, -0.008], [0.069, 0.104, -0.01], 0.0105 * t, 0.0078 * t, 0.006);
  return (palms[rough] = m.geometry(0.008));
}
let soles = null;
function sole() {
  if (soles) return soles;
  const m = new Mould([-0.07, -0.09, -0.05], [0.07, 0.24, 0.08], 0.0088);
  m.bone([0, -0.045, -0.018], [0, 0.03, -0.005], 0.03, 0.03, 0.03);
  m.bone([0, 0.0, 0.03], [0, 0, 0.0], 0.034, 0.034, 0.03);
  m.egg([0, 0.1, -0.012], [0.043, 0.075, 0.022], 0.03);
  for (let i = 0; i < 5; i++)
    m.bone(
      [-0.034 + i * 0.0165, 0.15 - 0.006 * (4 - i), -0.016],
      [-0.037 + i * 0.0175, 0.176 + 0.006 * i, -0.02],
      0.0095,
      0.0085 + (i === 4 ? 0.004 : 0),
      0.005,
    );
  return (soles = m.geometry(0.01));
}
function limb(leg, rough, loose, seg = 9) {
  // loose: only the hand
  const T = [],
    N = [],
    I = [],
    G = GIRTH[+leg],
    at = t => {
      let i = 1;
      while (i < G.length - 1 && G[i][0] < t) i++;
      const [a, p] = G[i - 1],
        [b, q] = G[i],
        k = clamp((t - a) / (b - a), 0, 1);
      return p + (q - p) * k * k * (3 - 2 * k);
    },
    R = loose
      ? []
      : rough
        ? [-0.2, -0.1, 0.05, 0.3, 0.7, 0.9, 1.1, 1.4, 2]
        : [-0.2, -0.16, -0.1, 0, 0.12, 0.3, 0.5, 0.7, 0.82, 0.91, 1, 1.09, 1.18, 1.32, 1.5, 1.75, 2.02];
  for (const t of R)
    for (let i = 0; i <= seg; i++) {
      T.push(0, t, (i / seg) * 6.2831853, at(Math.min(2, t)));
      N.push(0, 0, 1, 1);
    }
  for (let j = 0; j < R.length - 1; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i,
        c = a + seg + 1;
      I.push(a, a + 1, c, a + 1, c + 1, c);
    }
  const h = leg ? sole() : palm(rough),
    b = T.length / 4,
    p = h.attributes.position,
    n = h.attributes.normal,
    l = h.attributes.aLook;
  for (let i = 0; i < p.count; i++) {
    T.push(1 + +leg, p.getX(i), p.getY(i), p.getZ(i));
    N.push(n.getX(i), n.getY(i), n.getZ(i), l.getX(i));
  }
  for (const i of h.index.array) I.push(b + i);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((T.length / 4) * 3), 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 4));
  g.setAttribute('aN', new THREE.Float32BufferAttribute(N, 4));
  g.setIndex(I);
  return g;
}
const KEYS = ['iA', 'iB', 'iC', 'iU', 'iF'];
// Many arms (or legs) at once. In one another's company they cost one drawing. rough: for those seen only from some way off.
export class Limbs {
  // mat(vertex, fragment, defines): makes the material, so that a game can say where they are lit.
  constructor(mat, max, { leg = false, rough = false, still = false, loose = false, defines } = {}) {
    this.max = max;
    this.g = limb(leg, rough, loose);
    this.a = {};
    for (const k of KEYS)
      this.g.setAttribute(
        k,
        (this.a[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(
          still ? THREE.StaticDrawUsage : THREE.DynamicDrawUsage,
        )),
      );
    this.g.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.g, mat(limbV, fleshF, defines));
    this.mesh.material.side = THREE.DoubleSide;
    /* a left hand is a right hand turned inside out */ this.mesh.frustumCulled = false;
  }
  // a: shoulder, b: elbow, c: wrist; up: the way the back of the hand faces; to: the way the fingers point; curl: 0 flat, 1 a fist; size: times life; side: -1 a left hand
  set(i, a, b, c, up, to, { size = 1, side = 1, curl = 0.15, seed = i * 0.37, stir = 0 } = {}) {
    const { iA: A, iB: B, iC: C, iU: U, iF: F } = this.a;
    A.setXYZW(i, a[0], a[1], a[2], size);
    B.setXYZW(i, b[0], b[1], b[2], side);
    C.setXYZW(i, c[0], c[1], c[2], seed % 1);
    U.setXYZW(i, up[0], up[1], up[2], stir);
    F.setXYZW(i, to[0], to[1], to[2], curl);
  }
  // light(p): { c, d, k } the light at a place, worked out once: for limbs that stay where they are (defines: GLOW)
  lend(n, light) {
    const { iA: A, iC: C } = this.a;
    lend(
      this.g,
      n,
      i => mix([A.getX(i), A.getY(i), A.getZ(i)], [C.getX(i), C.getY(i), C.getZ(i)], 0.6),
      light,
    );
  }
  relight(i, { c, d, k }) {
    const { aGlow: G, aFrom: F } = this.g.attributes;
    G.setXYZ(i, ...c);
    F.setXYZW(i, ...d, k);
    G.needsUpdate = F.needsUpdate = true;
  }
  show(n) {
    this.g.instanceCount = Math.min(n, this.max);
    for (const k of KEYS) this.a[k].needsUpdate = true;
  }
}
// Where an elbow or a knee goes: from a towards c with bones l1 and l2, bending towards pole. [joint, end], the end nearer if it is out of reach.
export function reach(a, c, l1, l2, pole) {
  let v = sub(c, a),
    d = len(v) || 1e-6;
  const far = (l1 + l2) * 0.995;
  if (d > far) {
    c = add(a, v, far / d);
    d = far;
  }
  const u = unit(v),
    k = clamp((l1 * l1 - l2 * l2 + d * d) / (2 * d), -l1, l1),
    p = unit(add(pole, u, -dot(pole, u)));
  return [add(add(a, u, k), p, Math.sqrt(Math.max(0, l1 * l1 - k * k))), c];
}
const lend = (g, n, at, light) => {
  const G = new Float32Array(n * 3),
    D = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const { c, d, k } = light(at(i));
    G.set(c, i * 3);
    D.set([...d, k], i * 4);
  }
  g.setAttribute('aGlow', new THREE.InstancedBufferAttribute(G, 3));
  g.setAttribute('aFrom', new THREE.InstancedBufferAttribute(D, 4));
};
// Heads, trunks and whatever else came out of a Mould, many times over. put(i, c, F, size)
export class Parts {
  constructor(mat, geometry, max, defines) {
    this.mesh = new THREE.InstancedMesh(geometry, mat(partV, fleshF, defines), max);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.m = new THREE.Matrix4();
  }
  put(i, c, F, s = 1) {
    const [r, u, f] = F;
    this.m.set(
      r[0] * s,
      u[0] * s,
      f[0] * s,
      c[0],
      r[1] * s,
      u[1] * s,
      f[1] * s,
      c[1],
      r[2] * s,
      u[2] * s,
      f[2] * s,
      c[2],
      0,
      0,
      0,
      1,
    );
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  relight(i, { c, d, k }) {
    const { aGlow: G, aFrom: F } = this.mesh.geometry.attributes;
    G.setXYZ(i, ...c);
    F.setXYZW(i, ...d, k);
    G.needsUpdate = F.needsUpdate = true;
  }
  lend(light, up = 0) {
    this.mesh.geometry = this.mesh.geometry.clone();
    const e = this.mesh.instanceMatrix.array;
    lend(
      this.mesh.geometry,
      this.mesh.count,
      i => [e[i * 16 + 12], e[i * 16 + 13] + up, e[i * 16 + 14]],
      light,
    );
  }
}
