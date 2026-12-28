// Rounded, worn shapes too big for blocks: bodies, boulders, roots. Described as capsules and
// ellipsoids melted together, then skinned. The skin can be walked on, over and under.
import * as THREE from 'base/vendor/three.module.min.js';
import { ROCK } from './blocks.js';

// Each part: { d(x, y, z), c, r }: how far a point is from it, and a ball round it that holds all of it.
export const capsule = (a, b, r0, r1 = r0) => {
  const v = b.map((q, i) => q - a[i]),
    l = v[0] * v[0] + v[1] * v[1] + v[2] * v[2] || 1e-9,
    len = Math.sqrt(l);
  return {
    c: a.map((q, i) => (q + b[i]) / 2),
    r: len / 2 + Math.max(r0, r1),
    d(x, y, z) {
      const p = x - a[0],
        q = y - a[1],
        s = z - a[2],
        t = Math.max(0, Math.min(1, (p * v[0] + q * v[1] + s * v[2]) / l)),
        i = p - v[0] * t,
        j = q - v[1] * t,
        k = s - v[2] * t;
      return Math.sqrt(i * i + j * j + k * k) - (r0 + (r1 - r0) * t);
    },
  };
};
export const egg = (c, r) => ({
  c,
  r: Math.max(...r),
  d(x, y, z) {
    const a = (x - c[0]) / r[0],
      b = (y - c[1]) / r[1],
      e = (z - c[2]) / r[2],
      k = Math.sqrt(a * a + b * b + e * e),
      i = a / r[0],
      j = b / r[1],
      l = e / r[2],
      g = Math.sqrt(i * i + j * j + l * l);
    return g < 1e-9 ? -Math.min(...r) : (k * (k - 1)) / g;
  },
});

const E = [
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
  ],
  B = 8;
// parts melted by `melt` metres; rough(x, y, z) is added to the distance (up to `most`). cell: size of the skin's squares.
// mark(p, n) may return { mat, u, v, glyph, live } for a point. Runs a little at a time: next() until done, or all(). Gives { geometry, tris }.
export function* skin({
  parts,
  melt = 6,
  rough = () => 0,
  most = 4,
  cell = 4,
  floor = -1e9,
  mark = () => null,
  seed = 0.4,
}) {
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], p.c[i] - p.r - most - cell * 2);
      hi[i] = Math.max(hi[i], p.c[i] + p.r + most + cell * 2);
    }
  lo[1] = Math.max(lo[1], floor);
  const size = B * cell,
    n = lo.map((v, i) => Math.ceil((hi[i] - v) / size)),
    nx = n[0] * B + 2,
    ny = n[1] * B + 2,
    w = B + 1,
    at = new Map(),
    blocks = [],
    P = [],
    N = [],
    F = [],
    M = [],
    S = [],
    I = [],
    reach = size * 0.867 + most + melt,
    key = (i, j, k) => i + 1 + nx * (j + 1 + ny * (k + 1));
  const field = (L, x, y, z) => {
    let d = 1e9;
    for (let i = 0; i < L.length; i++) {
      const e = L[i].d(x, y, z),
        h = Math.max(melt - Math.abs(d - e), 0) / melt;
      d = Math.min(d, e) - h * h * melt * 0.25;
    }
    return d + rough(x, y, z);
  };
  for (let c = 0; c < n[2]; c++)
    for (let b = 0; b < n[1]; b++)
      for (let a = 0; a < n[0]; a++) {
        const x0 = lo[0] + a * size,
          y0 = lo[1] + b * size,
          z0 = lo[2] + c * size,
          mx = x0 + size / 2,
          my = y0 + size / 2,
          mz = z0 + size / 2,
          L = parts.filter(
            p => Math.hypot(p.c[0] - mx, p.c[1] - my, p.c[2] - mz) < p.r + reach && p.d(mx, my, mz) < reach,
          );
        if (!L.length) continue;
        let any = 0;
        const V = new Float32Array(w * w * w);
        for (let k = 0, q = 0; k < w; k++)
          for (let j = 0; j < w; j++)
            for (let i = 0; i < w; i++)
              any |= (V[q++] = field(L, x0 + i * cell, y0 + j * cell, z0 + k * cell)) < 0 ? 1 : 2;
        yield;
        if (any !== 3) continue;
        blocks.push([a * B, b * B, c * B, V]);
        for (let k = 0; k < B; k++)
          for (let j = 0; j < B; j++)
            for (let i = 0; i < B; i++) {
              const v = e => V[i + (e & 1) + w * (j + ((e >> 1) & 1) + w * (k + (e >> 2)))];
              let m = 0,
                X = 0,
                Y = 0,
                Z = 0;
              for (const [e, f] of E) {
                const p = v(e),
                  r = v(f);
                if (p < 0 === r < 0) continue;
                const t = p / (p - r);
                X += (e & 1) + ((f & 1) - (e & 1)) * t;
                Y += ((e >> 1) & 1) + (((f >> 1) & 1) - ((e >> 1) & 1)) * t;
                Z += (e >> 2) + ((f >> 2) - (e >> 2)) * t;
                m++;
              }
              if (!m) continue;
              const x = x0 + (i + X / m) * cell,
                y = y0 + (j + Y / m) * cell,
                z = z0 + (k + Z / m) * cell,
                s = cell * 0.35,
                g = [
                  field(L, x + s, y, z) - field(L, x - s, y, z),
                  field(L, x, y + s, z) - field(L, x, y - s, z),
                  field(L, x, y, z + s) - field(L, x, y, z - s),
                ],
                l = Math.hypot(...g) || 1,
                nn = g.map(q => q / l),
                o = mark([x, y, z], nn) ?? {};
              at.set(key(a * B + i, b * B + j, c * B + k), P.length / 3);
              P.push(x, y, z);
              N.push(...nn);
              F.push(o.u ?? x, o.v ?? y, 90, 90);
              M.push(o.mat ?? ROCK, 0, seed, o.glyph ?? 0);
              S.push(o.live ?? 0);
            }
        yield;
      }
  let done = 0;
  for (const [a, b, c, V] of blocks) {
    for (let k = 0; k < B; k++)
      for (let j = 0; j < B; j++)
        for (let i = 0; i < B; i++) {
          const q = i + w * (j + w * k),
            s = V[q] < 0,
            G = (x, y, z) => at.get(key(a + i + x, b + j + y, c + k + z)),
            quad = (p, r, t, u) => {
              if (p === undefined || r === undefined || t === undefined || u === undefined) return;
              if (s) I.push(p, r, t, p, t, u);
              else I.push(p, t, r, p, u, t);
            };
          if (s !== V[q + 1] < 0) quad(G(0, -1, -1), G(0, 0, -1), G(0, 0, 0), G(0, -1, 0));
          if (s !== V[q + w] < 0) quad(G(-1, 0, -1), G(-1, 0, 0), G(0, 0, 0), G(0, 0, -1));
          if (s !== V[q + w * w] < 0) quad(G(-1, -1, 0), G(0, -1, 0), G(0, 0, 0), G(-1, 0, 0));
        }
    if (++done % 6 === 0) yield;
  }
  const g = new THREE.BufferGeometry(),
    f = (d, k) => new THREE.BufferAttribute(new Float32Array(d), k);
  g.setAttribute('position', f(P, 3));
  g.setAttribute('normal', f(N, 3));
  g.setAttribute('aFace', f(F, 4));
  g.setAttribute('aMat', f(M, 4));
  g.setAttribute('aLive', f(S, 1));
  g.setIndex(I);
  g.computeBoundingSphere();
  return { geometry: g, tris: I.length / 3 };
}
export function all(gen) {
  for (;;) {
    const r = gen.next();
    if (r.done) return r.value;
  }
}

// Standing on a skin. Its triangles are kept by the square of ground they lie over.
export class Footing {
  constructor(geometry, size = 6) {
    this.size = size;
    this.p = geometry.attributes.position.array;
    this.ix = geometry.index.array;
    this.map = new Map();
    const { p, ix } = this;
    for (let t = 0; t < ix.length; t += 3) {
      const X = [0, 1, 2].map(i => p[ix[t + i] * 3]),
        Z = [0, 1, 2].map(i => p[ix[t + i] * 3 + 2]);
      for (let i = Math.floor(Math.min(...X) / size); i <= Math.floor(Math.max(...X) / size); i++)
        for (let j = Math.floor(Math.min(...Z) / size); j <= Math.floor(Math.max(...Z) / size); j++) {
          const k = i * 65536 + j,
            l = this.map.get(k);
          if (l) l.push(t);
          else this.map.set(k, [t]);
        }
    }
  }
  // The height to stand at over (x, z) for someone whose feet are near y: the highest skin within a step up,
  // or, from inside the body, the way out above. -Infinity where there is none.
  h(x, z, y) {
    const l = this.map.get(Math.floor(x / this.size) * 65536 + Math.floor(z / this.size));
    if (!l) return -Infinity;
    const { p, ix } = this;
    let below = -Infinity,
      above = Infinity,
      out = false;
    const top = y + 0.7;
    for (const t of l) {
      const a = ix[t] * 3,
        b = ix[t + 1] * 3,
        c = ix[t + 2] * 3,
        ax = p[a],
        az = p[a + 2],
        ux = p[b] - ax,
        uz = p[b + 2] - az,
        vx = p[c] - ax,
        vz = p[c + 2] - az,
        D = ux * vz - uz * vx;
      if (Math.abs(D) < 1e-9) continue;
      const s = ((x - ax) * vz - (z - az) * vx) / D,
        r = ((z - az) * ux - (x - ax) * uz) / D;
      if (s < 0 || r < 0 || s + r > 1) continue;
      const q = p[a + 1] + (p[b + 1] - p[a + 1]) * s + (p[c + 1] - p[a + 1]) * r;
      if (q <= top) {
        if (D < 0 && q > below) below = q;
      } else if (q < above) {
        above = q;
        out = D < 0;
      } // D < 0: this side faces up
    }
    return out ? above : below;
  }
}
