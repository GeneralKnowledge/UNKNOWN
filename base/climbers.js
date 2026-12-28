// What grows over things that were built: strands that hang from edges, ivy that climbs from the ground, tufts along the tops,
// and roots that find their way down between the stones. One mesh for each place, bending in the same wind as the trees.
import * as THREE from 'base/vendor/three.module.min.js';
import * as G from './glsl-green.js';
import { IVY, FINE, WILLOW } from './plants.js';
import { rng } from './random.js';

const inside = (s, p, skip, e = 0.02) => {
  for (const q of s.planes)
    if (q !== skip && q[0] * p[0] + q[1] * p[1] + q[2] * p[2] > q[3] + e) return false;
  return true;
};
class Leaves {
  constructor(r) {
    this.r = r;
    this.P = [];
    this.N = [];
    this.F = [];
    this.T = [];
    this.I = [];
  }
  // A spray lying against a surface that faces n, size s, turned by a. sway: how far it swings.
  card(p, n, s, a, layer, sway, deep, tall = 1, up = null) {
    const { r } = this,
      N = new THREE.Vector3(...n)
        .add(new THREE.Vector3(r() - 0.5, r() * 0.5, r() - 0.5).multiplyScalar(0.8))
        .normalize(),
      X = new THREE.Vector3(N.z, 0, -N.x);
    if (X.lengthSq() < 0.01) X.set(1, 0, 0);
    X.normalize();
    const Y = up ? new THREE.Vector3(...up) : N.clone().cross(X).negate();
    if (!up && Y.y < 0) Y.negate();
    const c = Math.cos(a),
      q = Math.sin(a),
      b = this.P.length / 3;
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const i = ((u * c - v * q) * s) / 2,
        j = (((u * q + v * c) * s) / 2) * tall;
      this.P.push(p[0] + X.x * i + Y.x * j, p[1] + X.y * i + Y.y * j, p[2] + X.z * i + Y.z * j);
      this.N.push(n[0] * 0.8 + N.x * 0.4, n[1] * 0.8 + N.y * 0.4 + 0.25, n[2] * 0.8 + N.z * 0.4);
      this.F.push(u * 0.5 + 0.5, v * 0.5 + 0.5, layer, sway);
      this.T.push(deep, r());
    }
    this.I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  geometry() {
    const g = new THREE.BufferGeometry(),
      f = (d, n) => new THREE.BufferAttribute(new Float32Array(d), n);
    g.setAttribute('position', f(this.P, 3));
    g.setAttribute('normal', f(this.N, 3));
    g.setAttribute('aLeaf', f(this.F, 4));
    g.setAttribute('aTone', f(this.T, 2));
    g.setIndex(this.I);
    g.computeBoundingSphere();
    return g;
  }
}
// solids: as a Mason leaves them. floor(x, z): height of the ground there. strands, ivy, tufts: how many of each.
export function overgrow(
  solids,
  { seed = 0.4, floor = () => 0, strands = 60, ivy = 20, tufts = 40, long = 9 } = {},
) {
  const r = rng(seed),
    L = new Leaves(r),
    big = solids.filter(
      s => !s.unseen && s.hi[1] - s.lo[1] > 0.7 && Math.max(s.hi[0] - s.lo[0], s.hi[2] - s.lo[2]) > 0.9,
    );
  if (!big.length) return null;
  const area = big.map(
      s =>
        Math.min(
          400,
          (s.hi[1] - Math.max(s.lo[1], floor((s.lo[0] + s.hi[0]) / 2, (s.lo[2] + s.hi[2]) / 2))) *
            (s.hi[0] - s.lo[0] + s.hi[2] - s.lo[2]),
        ) ** 0.6,
    ),
    sum = area.reduce((a, b) => a + Math.max(0, b), 0);
  const pick = () => {
    let t = r() * sum;
    for (let i = 0; i < big.length; i++) if ((t -= Math.max(0, area[i])) <= 0) return big[i];
    return big[0];
  };
  const face = s => {
    const w = s.planes.filter(q => Math.abs(q[1]) < 0.45);
    return w[Math.floor(r() * w.length)];
  };
  const on = (s, f, y) => {
    for (let i = 0; i < 6; i++) {
      const x = s.lo[0] + (s.hi[0] - s.lo[0]) * r(),
        z = s.lo[2] + (s.hi[2] - s.lo[2]) * r(),
        h = Math.hypot(f[0], f[2]),
        k = (f[3] - f[0] * x - f[1] * y - f[2] * z) / (h * h),
        p = [x + f[0] * k, y, z + f[2] * k];
      if (inside(s, p, f)) return p;
    }
    return null;
  };
  const slide = (f, p, y) => {
    const h = f[0] * f[0] + f[2] * f[2],
      k = (f[3] - f[0] * p[0] - f[1] * y - f[2] * p[2]) / h;
    return [p[0] + f[0] * k, y, p[2] + f[2] * k];
  };
  for (let i = 0; i < strands; i++) {
    const s = pick(),
      f = face(s);
    if (!f) continue;
    let y = s.hi[1] - 0.04,
      p = on(s, f, y);
    if (!p) continue;
    const len = long * (0.25 + 0.75 * r() * r()),
      tx = f[2],
      tz = -f[0],
      drift = (r() - 0.5) * 0.3,
      n = [f[0], f[1], f[2]];
    let free = 0,
      was = p;
    for (let q = 0; q < 3; q++)
      L.card(
        [p[0] - n[0] * 0.25 * q, y + 0.1, p[2] - n[2] * 0.25 * q],
        [n[0] * 0.4, 0.9, n[2] * 0.4],
        0.8,
        r() * 6,
        IVY,
        0.02,
        1,
      );
    for (let d = 0; d < len; d += 0.3) {
      y -= 0.3;
      if (y < floor(p[0], p[2]) + 0.1) break;
      const w = Math.sin(d * 1.1 + i) * 0.09 + drift * 0.3;
      let c = [p[0] + tx * w, y, p[2] + tz * w];
      if (!free) {
        const e = slide(f, c, y);
        if (inside(s, e, f, 0.05)) c = e;
        else free = 0.01;
      }
      if (free) free += 0.3;
      p = c;
      const small = 1 - (0.55 * d) / len;
      L.card(
        [p[0] + n[0] * 0.07, y, p[2] + n[2] * 0.07],
        n,
        0.62 * small + 0.12,
        r() * 6,
        IVY,
        0.015 + Math.min(0.5, free * 0.05),
        0.55 + 0.4 * r(),
      );
      if (r() < 0.1)
        L.card(
          [p[0] + n[0] * 0.15, y - 0.5, p[2] + n[2] * 0.15],
          n,
          1.0,
          0,
          WILLOW,
          0.05 + free * 0.05,
          0.6,
          1.5,
          [0, -1, 0],
        );
      was = p;
    }
  }
  for (let i = 0; i < ivy; i++) {
    // from the foot, fanning out as it climbs
    const s = pick(),
      f = face(s);
    if (!f) continue;
    const y0 = Math.max(s.lo[1], floor((s.lo[0] + s.hi[0]) / 2, (s.lo[2] + s.hi[2]) / 2)) + 0.1,
      top = Math.min(s.hi[1], y0 + long * (0.3 + 0.8 * r())),
      p0 = on(s, f, y0 + 0.2);
    if (!p0 || top < y0 + 0.8) continue;
    const n = [f[0], f[1], f[2]],
      tx = f[2],
      tz = -f[0];
    for (let k = 0; k < 5; k++) {
      let w = 0,
        y = y0;
      const lean = (k - 2) * 0.16 + (r() - 0.5) * 0.15;
      while (y < top * (0.6 + 0.4 * r()) + 0.3) {
        y += 0.26;
        w += lean * 0.26 + (r() - 0.5) * 0.12;
        const c = slide(f, [p0[0] + tx * w, y, p0[2] + tz * w], y);
        if (!inside(s, c, f, 0.05)) break;
        L.card(
          [c[0] + n[0] * 0.06, y, c[2] + n[2] * 0.06],
          n,
          0.45 + 0.35 * r(),
          r() * 6,
          IVY,
          0.015,
          0.45 + 0.5 * r(),
        );
      }
    }
  }
  for (let i = 0; i < tufts; i++) {
    const s = big[Math.floor(r() * big.length)],
      t = s.planes.find(q => q[1] > 0.9);
    if (!t) continue;
    const e = r() < 0.5 ? 0.06 : r(),
      side = r() < 0.5,
      x = s.lo[0] + (s.hi[0] - s.lo[0]) * (side ? e : r()),
      z = s.lo[2] + (s.hi[2] - s.lo[2]) * (side ? r() : e),
      y = (t[3] - t[0] * x - t[2] * z) / t[1];
    if (y > 1e4 || !inside(s, [x, y, z], t)) continue;
    const k = r() < 0.3 ? IVY : FINE,
      z0 = 0.4 + 0.6 * r();
    for (let q = 0; q < 4; q++) {
      const a = q * 1.6 + r(),
        n = [Math.cos(a), 0.5, Math.sin(a)];
      L.card(
        [x + n[0] * z0 * 0.22, y + z0 * 0.28, z + n[2] * z0 * 0.22],
        n,
        z0,
        r() * 6,
        k,
        0.06,
        0.6 + 0.4 * r(),
      );
    }
  }
  return L.I.length ? L.geometry() : null;
}
// Paint for climbers and for single great trees (their mesh comes from trees.js flesh()).
export function leafMat(stage, a = 0x14250f, b = 0x567a30) {
  return stage.mat(
    G.treeV,
    G.treeF,
    { uTintA: { value: new THREE.Color(a) }, uTintB: { value: new THREE.Color(b) } },
    { side: THREE.DoubleSide },
  );
}
export function leafShade(stage) {
  return stage.mat(G.treeShadeV, G.treeShadeF, {}, { side: THREE.DoubleSide });
}
// A skin from forms.js given bark.
export function bark(g) {
  const p = g.attributes.position,
    n = p.count,
    F = new Float32Array(n * 4),
    T = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    F[i * 4] = (p.getX(i) + p.getZ(i) * 0.7) * 0.35;
    F[i * 4 + 2] = -1;
    T[i * 2] = 0.8;
  }
  g.setAttribute('aLeaf', new THREE.BufferAttribute(F, 4));
  g.setAttribute('aTone', new THREE.BufferAttribute(T, 2));
  return g;
}
