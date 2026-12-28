// Things built from six-sided blocks: the same list is what you see and what you
// bump into. A game describes its places with a Mason and hands the result to the stage.
import * as THREE from 'base/vendor/three.module.min.js';
import { rng } from 'base/random.js';

export const PALE = 0,
  DARK = 1,
  VOID = 2,
  GREEN = 3,
  ROCK = 4,
  STRAW = 5,
  SAND = 6,
  IRON = 7; // SAND only shows in rooms drawn by their own lamps
const m4 = new THREE.Matrix4(),
  q4 = new THREE.Quaternion(),
  eu = new THREE.Euler(),
  v3 = new THREE.Vector3(),
  one = new THREE.Vector3(1, 1, 1);
const FACES = [
  [1, 0, 4, 5],
  [3, 2, 6, 7],
  [0, 3, 7, 4],
  [2, 1, 5, 6],
  [7, 6, 5, 4],
  [0, 1, 2, 3],
];

export class Mason {
  constructor(seed) {
    this.r = rng(seed);
    this.p = [];
    this.n = [];
    this.f = [];
    this.m = [];
    this.solids = [];
    this.rooms = [];
    this.gates = [];
  } // gates: doorways that lead somewhere else
  // Eight corners: four below, four above, each going round the same way.
  hex(c, o = {}) {
    const { mat = PALE, course = 0, glyph = 0, solid = true } = o,
      seed = o.seed ?? this.r();
    const planes = [];
    let cx = 0,
      cy = 0,
      cz = 0;
    for (const p of c) {
      cx += p[0] / 8;
      cy += p[1] / 8;
      cz += p[2] / 8;
    }
    let k = 0;
    for (const F of FACES) {
      const [a, b, d, e] = F.map(i => c[i]); // a,b along the bottom; d above b... kept in order round the face
      let nx = 0,
        ny = 0,
        nz = 0;
      const L = [a, b, d, e];
      for (let i = 0; i < 4; i++) {
        const p = L[i],
          q = L[(i + 1) % 4];
        nx += (p[1] - q[1]) * (p[2] + q[2]);
        ny += (p[2] - q[2]) * (p[0] + q[0]);
        nz += (p[0] - q[0]) * (p[1] + q[1]);
      }
      const len = Math.hypot(nx, ny, nz);
      if (len < 1e-6) {
        k++;
        continue;
      }
      nx /= len;
      ny /= len;
      nz /= len;
      const mx = (a[0] + b[0] + d[0] + e[0]) / 4,
        my = (a[1] + b[1] + d[1] + e[1]) / 4,
        mz = (a[2] + b[2] + d[2] + e[2]) / 4;
      let flip = false;
      if ((mx - cx) * nx + (my - cy) * ny + (mz - cz) * nz < 0) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
        flip = true;
      }
      planes.push([nx, ny, nz, nx * mx + ny * my + nz * mz]);
      const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      const wb = dist(a, b) / 2,
        wt = dist(d, e) / 2,
        h = Math.hypot(
          (d[0] + e[0] - a[0] - b[0]) / 2,
          (d[1] + e[1] - a[1] - b[1]) / 2,
          (d[2] + e[2] - a[2] - b[2]) / 2,
        );
      const P = [
          [a, -wb, 0, wb],
          [b, wb, 0, wb],
          [d, wt, h, wt],
          [e, -wt, h, wt],
        ],
        T = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
      for (const i of T) {
        const q = P[i];
        this.p.push(q[0][0], q[0][1], q[0][2]);
        this.n.push(nx, ny, nz);
        this.f.push(q[1], q[2], q[3], h);
        this.m.push(mat, course, seed, k < 4 ? glyph : 0);
      }
      k++;
    }
    if (solid) {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const p of c)
        for (let i = 0; i < 3; i++) {
          lo[i] = Math.min(lo[i], p[i]);
          hi[i] = Math.max(hi[i], p[i]);
        }
      this.solids.push({ planes, lo, hi, mat });
    }
    return this;
  }
  // Ground made small, as on a table: (n + 1)^2 points, and at(i, j) gives [x, y, z] for each.
  terrain(n, at, mat = SAND) {
    const P = (i, j) => at(Math.max(0, Math.min(n, i)), Math.max(0, Math.min(n, j)));
    const normal = (i, j) => {
      const a = P(i - 1, j),
        b = P(i + 1, j),
        c = P(i, j - 1),
        d = P(i, j + 1),
        u = b.map((v, k) => v - a[k]),
        w = d.map((v, k) => v - c[k]),
        q = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
        l = Math.hypot(...q) * (q[1] < 0 ? -1 : 1);
      return q.map(v => v / l);
    };
    const all = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) all.push([at(i, j), normal(i, j)]);
    const up = (all[1][0][0] - all[0][0][0]) * (all[n + 1][0][2] - all[0][0][2]) < 0; // which way round the points go
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const k = j * (n + 1) + i,
          a = k,
          b = k + 1,
          c = k + n + 2,
          d = k + n + 1;
        for (const v of up ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) {
          const [p, q] = all[v];
          this.p.push(...p);
          this.n.push(...q);
          this.f.push(p[0], p[2], 90, 90);
          this.m.push(mat, 0, 0.37, 0);
        }
      }
    return this;
  }
  // A block standing on (x, y, z). tx and tz narrow its top; dx and dz push the top sideways.
  block(x, y, z, w, h, d, o = {}) {
    const { yaw = 0, pitch = 0, roll = 0, tx = 1, tz = 1, dx = 0, dz = 0 } = o,
      a = w / 2,
      b = d / 2;
    m4.compose(v3.set(x, y, z), q4.setFromEuler(eu.set(pitch, yaw, roll, 'YXZ')), one);
    const c = [
      [-a, 0, -b],
      [a, 0, -b],
      [a, 0, b],
      [-a, 0, b],
      [-a * tx + dx, h, -b * tz + dz],
      [a * tx + dx, h, -b * tz + dz],
      [a * tx + dx, h, b * tz + dz],
      [-a * tx + dx, h, b * tz + dz],
    ];
    return this.hex(
      c.map(p =>
        v3
          .set(...p)
          .applyMatrix4(m4)
          .toArray(),
      ),
      o,
    );
  }
  box(x0, x1, y0, y1, z0, z1, o) {
    return this.block((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, o);
  }
  // Their ring is never closed: there is always a gap at the bottom, or where it broke.
  ring(x, y, z, R, t, d, o = {}) {
    const { n = 40, gap = 0.12, yaw = 0, pitch = 0, roll = 0, from = -Math.PI / 2 } = o;
    m4.compose(v3.set(x, y, z), q4.setFromEuler(eu.set(pitch, yaw, roll, 'YXZ')), one);
    const M = m4.clone(),
      a0 = from + gap,
      a1 = from + Math.PI * 2 - gap;
    for (let i = 0; i < n; i++) {
      const p = a0 + ((a1 - a0) * i) / n,
        q = a0 + ((a1 - a0) * (i + 1)) / n,
        j = 1 + (o.rough ?? 0) * (this.r() - 0.5);
      if (o.lost && this.r() < o.lost) continue;
      const at = (a, r, zz) =>
        v3
          .set(Math.cos(a) * r, Math.sin(a) * r, zz)
          .applyMatrix4(M)
          .toArray();
      const r0 = R - (t / 2) * j,
        r1 = R + (t / 2) * j,
        dd = (d / 2) * j;
      this.hex(
        [
          at(p, r0, -dd),
          at(q, r0, -dd),
          at(q, r0, dd),
          at(p, r0, dd),
          at(p, r1, -dd),
          at(q, r1, -dd),
          at(q, r1, dd),
          at(p, r1, dd),
        ],
        o,
      );
    }
    return this;
  }
  // Stones standing proud of a wall face, so that it casts its own small shadows.
  // The face goes a, b along the bottom and c, d back along the top. from is a point behind it.
  relief(a, b, c, d, from, { course = 2, density = 0.16, depth = 0.3, ...o } = {}) {
    const S = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t),
      at = (u, v) => S(S(a, b, u), S(d, c, u), v),
      sub = (p, q) => p.map((v, i) => v - q[i]),
      len = p => Math.hypot(...p);
    const U = sub(b, a),
      V = sub(d, a);
    let n = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
    const l =
      len(n) * (n[0] * (a[0] - from[0]) + n[1] * (a[1] - from[1]) + n[2] * (a[2] - from[2]) < 0 ? -1 : 1);
    n = n.map(v => v / l);
    const rows = Math.max(1, Math.round(len(V) / course)),
      w = len(U);
    for (let j = 0; j < rows; j++)
      for (let x = this.r() * course; x < w - course * 2;) {
        const s = course * (1.1 + 1.5 * this.r());
        if (this.r() < density) {
          const u0 = x / w,
            u1 = Math.min(1, (x + s) / w),
            v0 = j / rows,
            v1 = (j + 1) / rows,
            k = depth * (0.25 + 0.75 * this.r()),
            g = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)],
            f = (p, e) => p.map((q, i) => q + n[i] * e);
          this.hex(
            [
              f(g[0], k),
              f(g[1], k),
              f(g[1], -0.2),
              f(g[0], -0.2),
              f(g[3], k * 0.9),
              f(g[2], k * 0.9),
              f(g[2], -0.2),
              f(g[3], -0.2),
            ],
            { solid: false, course: 0, ...o },
          );
        }
        x += s;
      }
    return this;
  }
  // Seven-sided pillar.
  pillar(x, y, z, r0, r1, h, o = {}) {
    const n = 7,
      l = o.lean ?? 0,
      la = o.leanTo ?? 0,
      dx = Math.cos(la) * l,
      dz = Math.sin(la) * l,
      a0 = this.r() * 6;
    for (let i = 0; i < n; i++) {
      // wedges, so each face keeps its own courses
      const a = a0 + (i / n) * 6.28319,
        b = a0 + ((i + 1) / n) * 6.28319,
        c = (a + b) / 2;
      const g = (r, aa, yy, k) => [x + Math.cos(aa) * r + dx * k, yy, z + Math.sin(aa) * r + dz * k];
      this.hex(
        [
          g(0.02, c, y, 0),
          g(r0, a, y, 0),
          g(r0, b, y, 0),
          g(0.03, c, y, 0),
          g(0.02, c, y + h, 1),
          g(r1, a, y + h, 1),
          g(r1, b, y + h, 1),
          g(0.03, c, y + h, 1),
        ],
        { course: 1.1, ...o, solid: false },
      );
    }
    const s = 0.86;
    const k0 = r0 * s,
      k1 = r1 * s;
    const c = [
      [-k0, 0, -k0],
      [k0, 0, -k0],
      [k0, 0, k0],
      [-k0, 0, k0],
      [-k1, h, -k1],
      [k1, h, -k1],
      [k1, h, k1],
      [-k1, h, k1],
    ].map(p => [p[0] + x + (p[1] ? dx : 0), p[1] + y, p[2] + z + (p[1] ? dz : 0)]);
    this.solidOnly(c, o.mat);
    return this;
  }
  solidOnly(c, mat) {
    const { p, n, f, m } = this,
      k = [p.length, n.length, f.length, m.length];
    this.hex(c, { mat });
    p.length = k[0];
    n.length = k[1];
    f.length = k[2];
    m.length = k[3];
  }
  // Something from forms.js, drawn with the rest. What it is bumped into as is up to whoever puts it there (solidOnly).
  skin(g) {
    const { position: p, normal: n, aFace: f, aMat: m } = g.attributes;
    for (const i of g.index.array) {
      this.p.push(p.getX(i), p.getY(i), p.getZ(i));
      this.n.push(n.getX(i), n.getY(i), n.getZ(i));
      this.f.push(f.getX(i), f.getY(i), f.getZ(i), f.getW(i));
      this.m.push(m.getX(i), m.getY(i), m.getZ(i), m.getW(i));
    }
    g.dispose();
    return this;
  }
  // rest(x, z): the height of the ground there, for stones lying on sand rather than on a floor
  rubble(x, y, z, r, n, s, { rest, ...o } = {}) {
    for (let i = 0; i < n; i++) {
      const a = this.r() * 6.283,
        d = r * Math.sqrt(this.r()),
        k = s * (0.35 + this.r() * 0.9),
        X = x + Math.cos(a) * d,
        Z = z + Math.sin(a) * d;
      this.block(
        X,
        (rest ? rest(X, Z) : y) - k * 0.35,
        Z,
        k * 1.6,
        k * (0.6 + this.r() * 0.4),
        k * (0.8 + this.r() * 0.5),
        {
          yaw: this.r() * 6.28,
          pitch: (this.r() - 0.5) * 0.6,
          roll: (this.r() - 0.5) * 0.6,
          tx: 0.86,
          tz: 0.88,
          ...o,
        },
      );
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(),
      a = (d, n) => new THREE.BufferAttribute(new Float32Array(d), n);
    g.setAttribute('position', a(this.p, 3));
    g.setAttribute('normal', a(this.n, 3));
    g.setAttribute('aFace', a(this.f, 4));
    g.setAttribute('aMat', a(this.m, 4));
    g.computeBoundingSphere();
    return g;
  }
}

// ------------------------------------------------------------------ bumping into things
const STEP = 0.62;
// Highest thing underfoot at a local point, looking down from just above step height.
export function floorAt(solids, x, y, z) {
  let best = -1e9;
  const y0 = y + STEP;
  for (const s of solids) {
    if (x < s.lo[0] || x > s.hi[0] || z < s.lo[2] || z > s.hi[2] || s.lo[1] > y0 || s.hi[1] < best) continue;
    let a = -1e9,
      b = 1e9; // heights at which the upright line is inside
    for (const p of s.planes) {
      const c = p[3] - p[0] * x - p[2] * z;
      if (Math.abs(p[1]) < 1e-6) {
        if (c < 0) {
          b = -1e9;
          break;
        }
      } else if (p[1] > 0) b = Math.min(b, c / p[1]);
      else a = Math.max(a, c / p[1]);
    }
    if (b > a && b <= y0 && b > best) best = b;
  }
  return best;
}
export function push(solids, p, r) {
  // p: feet. Moves it out of walls. True if it touched one.
  let hit = false;
  for (let it = 0; it < 3; it++)
    for (const s of solids) {
      if (
        p.x < s.lo[0] - r ||
        p.x > s.hi[0] + r ||
        p.z < s.lo[2] - r ||
        p.z > s.hi[2] + r ||
        p.y + STEP > s.hi[1] ||
        p.y + 1.8 < s.lo[1]
      )
        continue;
      for (const cy of [p.y + STEP + r * 0.6, p.y + 1.5]) {
        let m = -1e9,
          n = null;
        for (const q of s.planes) {
          const e = q[0] * p.x + q[1] * cy + q[2] * p.z - q[3];
          if (e > m) {
            m = e;
            n = q;
          }
        }
        if (m < r && n) {
          const h = Math.hypot(n[0], n[2]);
          if (h < 0.3) continue;
          const k = (r - m) / h;
          p.x += (n[0] / h) * k;
          p.z += (n[2] / h) * k;
          hit = true;
        }
      }
    }
  return hit;
}
