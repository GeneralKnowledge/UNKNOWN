// What the vanished people built. Everything is made of blocks with six flat
// sides, so the same list of blocks is both what you see and what you bump into.
// Local space: y 0 is the ground the thing was placed on, -z is its front.
import * as THREE from '../vendor/three.module.min.js';
import { rng, sample, localToWorld, worldToLocal, builtNear } from './world.js';

const PALE = 0, DARK = 1, VOID = 2, GREEN = 3, ROCK = 4;
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), eu = new THREE.Euler(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
const FACES = [[1, 0, 4, 5], [3, 2, 6, 7], [0, 3, 7, 4], [2, 1, 5, 6], [7, 6, 5, 4], [0, 1, 2, 3]];

export class Mason {
  constructor(seed) { this.r = rng(seed); this.p = []; this.n = []; this.f = []; this.m = []; this.solids = []; this.rooms = []; }
  // Eight corners: four below, four above, each going round the same way.
  hex(c, o = {}) {
    const { mat = PALE, course = 0, glyph = 0, solid = true } = o, seed = o.seed ?? this.r();
    const planes = [];
    let cx = 0, cy = 0, cz = 0; for (const p of c) { cx += p[0] / 8; cy += p[1] / 8; cz += p[2] / 8; }
    let k = 0;
    for (const F of FACES) {
      const [a, b, d, e] = F.map(i => c[i]); // a,b along the bottom; d above b... kept in order round the face
      let nx = 0, ny = 0, nz = 0; const L = [a, b, d, e];
      for (let i = 0; i < 4; i++) { const p = L[i], q = L[(i + 1) % 4]; nx += (p[1] - q[1]) * (p[2] + q[2]); ny += (p[2] - q[2]) * (p[0] + q[0]); nz += (p[0] - q[0]) * (p[1] + q[1]); }
      const len = Math.hypot(nx, ny, nz); if (len < 1e-6) { k++; continue; }
      nx /= len; ny /= len; nz /= len;
      const mx = (a[0] + b[0] + d[0] + e[0]) / 4, my = (a[1] + b[1] + d[1] + e[1]) / 4, mz = (a[2] + b[2] + d[2] + e[2]) / 4;
      let flip = false;
      if ((mx - cx) * nx + (my - cy) * ny + (mz - cz) * nz < 0) { nx = -nx; ny = -ny; nz = -nz; flip = true; }
      planes.push([nx, ny, nz, nx * mx + ny * my + nz * mz]);
      const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      const wb = dist(a, b) / 2, wt = dist(d, e) / 2, h = Math.hypot((d[0] + e[0] - a[0] - b[0]) / 2, (d[1] + e[1] - a[1] - b[1]) / 2, (d[2] + e[2] - a[2] - b[2]) / 2);
      const P = [[a, -wb, 0, wb], [b, wb, 0, wb], [d, wt, h, wt], [e, -wt, h, wt]], T = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
      for (const i of T) {
        const q = P[i]; this.p.push(q[0][0], q[0][1], q[0][2]); this.n.push(nx, ny, nz); this.f.push(q[1], q[2], q[3], h);
        this.m.push(mat, course, seed, k < 4 ? glyph : 0);
      }
      k++;
    }
    if (solid) {
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const p of c) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
      this.solids.push({ planes, lo, hi });
    }
    return this;
  }
  // A block standing on (x, y, z). tx and tz narrow its top; dx and dz push the top sideways.
  block(x, y, z, w, h, d, o = {}) {
    const { yaw = 0, pitch = 0, roll = 0, tx = 1, tz = 1, dx = 0, dz = 0 } = o, a = w / 2, b = d / 2;
    m4.compose(v3.set(x, y, z), q4.setFromEuler(eu.set(pitch, yaw, roll, 'YXZ')), one);
    const c = [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], [-a * tx + dx, h, -b * tz + dz], [a * tx + dx, h, -b * tz + dz], [a * tx + dx, h, b * tz + dz], [-a * tx + dx, h, b * tz + dz]];
    return this.hex(c.map(p => v3.set(...p).applyMatrix4(m4).toArray()), o);
  }
  box(x0, x1, y0, y1, z0, z1, o) { return this.block((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, o); }
  // Their ring is never closed: there is always a gap at the bottom, or where it broke.
  ring(x, y, z, R, t, d, o = {}) {
    const { n = 40, gap = 0.12, yaw = 0, pitch = 0, roll = 0, from = -Math.PI / 2 } = o;
    m4.compose(v3.set(x, y, z), q4.setFromEuler(eu.set(pitch, yaw, roll, 'YXZ')), one);
    const M = m4.clone(), a0 = from + gap, a1 = from + Math.PI * 2 - gap;
    for (let i = 0; i < n; i++) {
      const p = a0 + (a1 - a0) * i / n, q = a0 + (a1 - a0) * (i + 1) / n, j = 1 + (o.rough ?? 0) * (this.r() - 0.5);
      if (o.lost && this.r() < o.lost) continue;
      const at = (a, r, zz) => v3.set(Math.cos(a) * r, Math.sin(a) * r, zz).applyMatrix4(M).toArray();
      const r0 = R - t / 2 * j, r1 = R + t / 2 * j, dd = d / 2 * j;
      this.hex([at(p, r0, -dd), at(q, r0, -dd), at(q, r0, dd), at(p, r0, dd), at(p, r1, -dd), at(q, r1, -dd), at(q, r1, dd), at(p, r1, dd)], o);
    }
    return this;
  }
  // Seven-sided pillar.
  pillar(x, y, z, r0, r1, h, o = {}) {
    const n = 7, l = o.lean ?? 0, la = o.leanTo ?? 0, dx = Math.cos(la) * l, dz = Math.sin(la) * l, a0 = this.r() * 6;
    for (let i = 0; i < n; i++) { // wedges, so each face keeps its own courses
      const a = a0 + i / n * 6.28319, b = a0 + (i + 1) / n * 6.28319, c = (a + b) / 2;
      const g = (r, aa, yy, k) => [x + Math.cos(aa) * r + dx * k, yy, z + Math.sin(aa) * r + dz * k];
      this.hex([g(0.02, c, y, 0), g(r0, a, y, 0), g(r0, b, y, 0), g(0.03, c, y, 0), g(0.02, c, y + h, 1), g(r1, a, y + h, 1), g(r1, b, y + h, 1), g(0.03, c, y + h, 1)], { course: 1.1, ...o, solid: false });
    }
    const s = 0.86; const k0 = r0 * s, k1 = r1 * s;
    const c = [[-k0, 0, -k0], [k0, 0, -k0], [k0, 0, k0], [-k0, 0, k0], [-k1, h, -k1], [k1, h, -k1], [k1, h, k1], [-k1, h, k1]].map(p => [p[0] + x + (p[1] ? dx : 0), p[1] + y, p[2] + z + (p[1] ? dz : 0)]);
    this.solidOnly(c); return this;
  }
  solidOnly(c) { const { p, n, f, m } = this, k = [p.length, n.length, f.length, m.length]; this.hex(c); p.length = k[0]; n.length = k[1]; f.length = k[2]; m.length = k[3]; }
  rubble(x, y, z, r, n, s, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = this.r() * 6.283, d = r * Math.sqrt(this.r()), k = s * (0.35 + this.r() * 0.9);
      this.block(x + Math.cos(a) * d, y - k * 0.35, z + Math.sin(a) * d, k * 1.6, k * (0.6 + this.r() * 0.4), k * (0.8 + this.r() * 0.5),
        { yaw: this.r() * 6.28, pitch: (this.r() - 0.5) * 0.6, roll: (this.r() - 0.5) * 0.6, tx: 0.86, tz: 0.88, ...o });
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(), a = (d, n) => new THREE.BufferAttribute(new Float32Array(d), n);
    g.setAttribute('position', a(this.p, 3)); g.setAttribute('normal', a(this.n, 3)); g.setAttribute('aFace', a(this.f, 4)); g.setAttribute('aMat', a(this.m, 4));
    g.computeBoundingSphere();
    return g;
  }
}

// A watcher. No face: where a head should be, a broken ring.
function watcher(b, k, x = 0, y = 0, z = 0, o = {}) {
  const c = 1.1 * Math.max(1, k * 0.8), S = (px, py, pz, w, h, d, q) => b.block(x + px * k, y + py * k, z + pz * k, w * k, h * k, d * k, { course: c, ...o, ...q });
  S(0, -1.5, 0, 4.6, 9.2, 3.8, { tx: 0.8, tz: 0.74 });
  S(0, 7.7, 0, 3.7, 4.2, 2.8, { tx: 1.36, tz: 1.02 });
  S(0, 11.9, 0, 5.0, 0.9, 2.86, { tx: 0.5, tz: 0.8, mat: DARK });
  S(-1.75, 3.2, -1.75, 1.0, 7.2, 0.9, { dx: 0.5, dz: 0.35 }); S(1.75, 3.2, -1.75, 1.0, 7.2, 0.9, { dx: -0.5, dz: 0.35 });
  S(0, 2.5, -2.2, 3.4, 0.8, 1.2, { mat: DARK, course: 0 });
  S(0, 12.6, 0, 1.2, 0.9, 1.1, {});
  b.ring(x, y + 15.3 * k, z, 1.75 * k, 0.62 * k, 0.8 * k, { n: 22, gap: 0.3, from: Math.PI / 2, course: 0, solid: k > 1.5, ...o });
}

const BUILD = {
  temple(b, d) {
    const xo = (y, s) => s * (69 - 7 * (y + 12) / 26), zo = (y, s) => s * (89 - 7 * (y + 12) / 26);
    // 'o' sides follow the slope of the outside wall
    const part = (x0, x1, y0, y1, z0, z1, e = {}, o = {}) => {
      const X = (v, y, k) => e[k] ? xo(y, Math.sign(v)) : v, Z = (v, y, k) => e[k] ? zo(y, Math.sign(v)) : v;
      const c = []; for (const y of [y0, y1]) c.push([X(x0, y, 'l'), y, Z(z0, y, 'f')], [X(x1, y, 'r'), y, Z(z0, y, 'f')], [X(x1, y, 'r'), y, Z(z1, y, 'b')], [X(x0, y, 'l'), y, Z(z1, y, 'b')]);
      b.hex(c, { course: 2.2, ...o });
    };
    part(-65, 28, -12, 14, -85, 85, { l: 1, f: 1, b: 1 });
    part(28, 65, -12, 14, -85, -12, { r: 1, f: 1 }); part(28, 65, -12, 14, 12, 85, { r: 1, b: 1 });
    part(28, 65, 4, 14, -12, 12, { r: 1 }); part(28, 65, -12, -6, -12, 12, { r: 1 });
    part(58, 65, -6, 4, -12, -2.2, { r: 1 }); part(58, 65, -6, 4, 2.2, 12, { r: 1 }); part(58, 65, 0.9, 4, -2.2, 2.2, { r: 1 }, { mat: DARK, course: 0 });
    // the stair, too high in the step for people like us
    for (let i = 0; i < 31; i++) b.box(-22, 22, i < 6 ? -4 : i * 0.48 - 3, 14 - (30 - i) * 0.48, -111 + i * 0.95, -80, { course: 0, seed: 0.3 });
    for (const s of [-1, 1]) {
      b.block(s * 25, -6, -96, 6, 20.6, 34, { course: 2, tx: 0.7 });
      watcher(b, 1.75, s * 25, 14.6, -104, {});
      // the two blades
      const X = q => q * s, c = [[2.6, 14, -72], [45, 14, -72], [45, 14, -54], [2.6, 14, -54], [2.6, 92, -66], [19, 88, -66], [19, 88, -58], [2.6, 92, -58]].map(p => [X(p[0]), p[1], p[2]]);
      b.hex(c, { course: 2.6 });
      b.hex([[2.5, 40, -70.2], [36.5, 40, -70.2], [36.5, 40, -55.8], [2.5, 40, -55.8], [2.5, 45, -69.9], [34.8, 45, -69.9], [34.8, 45, -56.1], [2.5, 45, -56.1]].map(p => [X(p[0]), p[1], p[2]]), { mat: DARK, glyph: 4.6, course: 0 });
      // court walls, fallen in places
      for (let i = 0; i < 7; i++) { const h = [12, 12, 9.5, 5, 11, 12, 12][s < 0 ? i : 6 - i]; b.box(s * 50 - 2, s * 50 + 2, 14, 14 + h, -54 + i * 8, -46.02 + i * 8, { course: 1.4, glyph: 0 }); }
      for (const cx of [17, 33]) for (let i = 0; i < 5; i++) {
        const z = -46 + i * 10.5, brk = b.r() < 0.3 && !(cx === 17 && i > 2), h = brk ? 5 + 9 * b.r() : 21;
        b.block(s * cx, 14, z, 4.4, 1, 4.4, { course: 0, mat: DARK }); b.pillar(s * cx, 15, z, 1.25, brk ? 1.25 + h * 0.045 : 2.2, h, { course: 1.5 });
        if (!brk) b.block(s * cx, 36, z, 4.8, 1.1, 4.8, { course: 0 }); else b.rubble(s * (cx + 3), 14.4, z + 2, 4, 5, 1.6);
      }
      b.box(s * 17 - 1.9, s * 17 + 1.9, 37.1, 40, -26.9, -1.8, { course: 0, glyph: 2.6 });
      // the hall
      b.box(s > 0 ? 29 : -34, s > 0 ? 34 : -29, 14, 40, 2, 62, { course: 2.2 });
      b.box(s > 0 ? 3.6 : -34, s > 0 ? 34 : -3.6, 14, 40, -2, 3, { course: 2.2, glyph: 0 });
      b.box(s * 5.2 - 1.6, s * 5.2 + 1.6, 14, 33.4, -2.7, -1.9, { mat: DARK, course: 0, glyph: 2.4 });
      for (let i = 0; i < 4; i++) { b.block(s * 15, 14, 12 + i * 13, 4.6, 0.9, 4.6, { mat: DARK }); b.pillar(s * 15, 14.9, 12 + i * 13, 1.4, 2.3, 25.1, { course: 1.6 }); }
      b.box(s > 0 ? 2.9 : -34, s > 0 ? 34 : -2.9, 40, 43, -2, 66, { course: 2.4 });
    }
    b.box(-3.6, 3.6, 33, 40, -2, 3, { course: 0, mat: DARK, glyph: 3.4 });
    b.box(-3.4, 3.4, 39.9, 42.9, -2.1, 35, { course: 2.4 }); b.box(-3.4, 3.4, 39.9, 42.9, 41, 66.1, { course: 2.4 }); // open to the sky over the basin
    b.box(-34, 34, 14, 40, 62, 66, { course: 2.2 });
    b.ring(0, 27.5, 61.2, 8.5, 2, 1.4, { mat: GREEN, n: 44, gap: 0.2, course: 0 });
    for (const s of [-1, 1]) for (let j = 0; j < 3; j++) b.box(s * 20 - 5.5, s * 20 + 5.5, 16.5 + j * 6.4, 21.9 + j * 6.4, 61.6, 62.01, { mat: DARK, glyph: 1.35 });
    b.block(0, 14, 38, 8, 0.55, 8, { mat: DARK }); b.block(0, 14.55, 38, 5.6, 0.5, 5.6, { mat: PALE, tx: 0.9, tz: 0.9 });
    // lines in the floor, each pointing at something a long way off
    const all = builtNear(0, 0, 3300, 6000).filter(p => p.type !== 'temple' && ['ring', 'door', 'mountain', 'needle', 'village', 'statue', 'vault', 'blades'].includes(p.type)).slice(0, 9);
    for (const p of all) {
      const [lx, lz] = worldToLocal(d, p.x, p.z), a = Math.atan2(lx, -lz), L = p.type === 'mountain' ? 20 : 11 + 5 * b.r();
      b.block(Math.sin(a) * (5 + L / 2), 14.0, 38 - Math.cos(a) * (5 + L / 2), 0.34, 0.035, L, { yaw: -a, mat: GREEN, solid: false });
      b.ring(Math.sin(a) * (5.8 + L), 14.02, 38 - Math.cos(a) * (5.8 + L), p.type === 'mountain' ? 1.3 : 0.6, 0.2, 0.05, { n: 16, pitch: Math.PI / 2, mat: GREEN, solid: false });
    }
    // the great broken ring behind it all, that can be seen for miles
    b.ring(0, 58, 76, 40, 7.5, 6, { n: 56, gap: 0.42, from: 1.05, course: 2.4, rough: 0.05 });
    b.block(-18, 14, 76, 13, 12, 10, { course: 2.2, tx: 0.7 }); b.block(18, 14, 76, 13, 12, 10, { course: 2.2, tx: 0.7 });
    b.rubble(-26, 14.3, -40, 16, 16, 2.4, { course: 0 }); b.rubble(36, 14.3, -20, 12, 10, 2); b.rubble(-74, 0, -40, 22, 14, 4); b.rubble(30, 0.4, -118, 30, 12, 3);
    b.rubble(28, 14.5, 80, 10, 9, 4.5);
    // the room under the podium: seven seats, one of them swept clean
    b.block(43, -6, 0, 5, 0.5, 5, { mat: DARK }); b.ring(43, -2.6, 0, 1.9, 0.42, 0.4, { mat: GREEN, n: 28, gap: 0.3, yaw: Math.PI / 2 });
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.42 + Math.PI; b.block(43 + Math.cos(a) * 10, -6, Math.sin(a) * 9.4, 1.5, 1.1, 1.5, { yaw: -a, mat: i === 5 ? DARK : PALE }); b.block(43 + Math.cos(a) * 10.9, -6, Math.sin(a) * 10.2, 0.4, 2.7, 1.5, { yaw: -a, mat: i === 5 ? DARK : PALE }); }
    b.box(28.0, 28.3, -5, 3, -9, 9, { mat: DARK, glyph: 1.3 });
    b.box(30, 56, -5, 3, 11.7, 12, { glyph: 1.6 }); b.box(30, 56, -5, 3, -12, -11.7, { glyph: 1.6 });
    b.rooms.push({ c: [0, 27, 32.5], h: [29, 13.05, 29.6], d: [0, 24, 2], k: 260 }, { c: [43, -1, 0], h: [15.05, 5.05, 12.05], d: [60, -3, 0], k: 70 });
    b.rooms[0].sky = true;
  },
  ring(b, d) {
    const R = d.seed === 0.31 ? 44 : 14 + 34 * b.r(), roll = (b.r() - 0.5) * 0.5;
    b.ring(0, R * 0.78, 0, R, R * 0.16, R * 0.15, { n: 46, ...(d.seed === 0.31 ? { gap: 0.24, from: 0.75 } : { gap: 0.3 + 0.35 * b.r(), from: 0.4 + b.r() * 1.7 }), roll, pitch: 0.08 - 0.16 * b.r(), course: R * 0.05, rough: 0.05, glyph: R * 0.09 });
    b.rubble(R * 0.7, 7, 6, R * 0.35, 9, R * 0.07);
    b.block(0, 4, 0, R * 0.34, 5.6 + R * 0.02, R * 0.34, { mat: DARK, glyph: 1.8 });
  },
  blades(b) {
    const n = 5 + (b.r() * 5 | 0), up = b.r() < 0.5;
    for (let i = 0; i < n; i++) {
      const h = 16 + 34 * (up ? i / n : 1 - i / n) + 5 * b.r(), bk = b.r() < 0.18;
      b.block((i - n / 2) * 11, -4, Math.sin(i * 0.5) * 6, 3.2, bk ? h * 0.4 : h, 15, { tz: bk ? 0.85 : 0.3, tx: 0.7, dz: bk ? 0 : 3.5, roll: (b.r() - 0.5) * 0.09, pitch: (b.r() - 0.5) * 0.08, course: 1.6, mat: i === (n >> 1) ? DARK : PALE, glyph: i === (n >> 1) ? 2.4 : 0 });
      if (bk) b.block((i - n / 2) * 11 + 6, 3, 9, 3, h * 0.55, 11, { pitch: 1.35, yaw: 0.5, tz: 0.35, course: 1.6 });
    }
  },
  stair(b) { // it climbs, and stops
    const n = 34 + (b.r() * 26 | 0);
    for (let i = 0; i < n; i++) b.box(-5, 5, i * 0.46 - (i < 12 ? 8 : 3.4), i * 0.46 + 0.46, -n * 0.45 + i * 0.95, -n * 0.45 + i * 0.95 + 1.02, { course: 0 });
    for (let i = 4; i < n; i += 9) b.block(0, -6, -n * 0.45 + i * 0.95 + 2, 6.5, i * 0.46 + 4, 2.6, { course: 1.4 });
    const e = n * 0.5; b.rubble(3, 1.4, e + 6, 7, 8, 2);
    b.box(-5, 5, n * 0.46 - 1, n * 0.46 + 0.46, e, e + 5, { course: 0, mat: DARK });
  },
  statue(b, d) { watcher(b, d.k); b.rubble(5 * d.k, d.sink, -3 * d.k, 4 * d.k, 7, 0.7 * d.k); },
  needle(b) {
    const h = 120 + 95 * b.r(), l = 9 * b.r();
    b.block(0, -8, 0, 15, 15, 15, { mat: DARK, tx: 0.85, tz: 0.85, glyph: 2.2 });
    b.block(0, 6, 0, 9.5, h, 9.5, { tx: 0.24, tz: 0.24, dx: l, course: 2.4 });
    b.ring(l * 1.05, h + 10, 0, 5.4, 1.1, 1.1, { n: 26, gap: 0.35, mat: DARK });
  },
  door(b) {
    // From a mile away, a small black mark. The opening is fifty metres high.
    b.box(-31, -13, -6, 66, -4, 30, { course: 3, tx: 0.94 }); b.box(13, 31, -6, 66, -4, 30, { course: 3, tx: 0.94 });
    b.box(-31, 31, 56, 74, -4, 30, { course: 3, glyph: 7 }); b.box(-13, 13, -2, 56, 26, 30, { mat: VOID, solid: true });
    b.box(-13.2, -13, 5, 56, 3, 26, { mat: VOID }); b.box(13, 13.2, 5, 56, 3, 26, { mat: VOID }); b.box(-13, 13, 55.6, 56, 3, 26, { mat: VOID }); b.box(-13, 13, 5.5, 5.72, 3, 26, { mat: VOID });
    b.box(-36, 36, -4, 5.72, -14, 3, { course: 0 });
    for (let i = 0; i < 7; i++) b.box(-30, 30, -4, 5.4 - i * 0.45, -15.2 - i * 1.2, -13.9, { course: 0, seed: 0.4 });
    for (const s of [-1, 1]) watcher(b, 0.8, s * 21, 6.9, -9.5, { mat: DARK });
    b.rubble(-38, 7, -8, 9, 8, 3);
  },
  village(b, d) {
    const n = 7 + (b.r() * 6 | 0);
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + b.r() * 0.5, R = 12 + 24 * b.r(), cx = Math.cos(a) * R, cz = Math.sin(a) * R, w = 5 + 4 * b.r(), l = 5 + 5 * b.r(), yaw = b.r() * 6.28, c = Math.cos(yaw), s = Math.sin(yaw);
      const at = (x, z) => [cx + x * c + z * s, cz - x * s + z * c];
      const wall = (x0, z0, x1, z1) => {
        const L = Math.hypot(x1 - x0, z1 - z0), m = Math.ceil(L / 1.4);
        for (let j = 0; j < m; j++) { const t = (j + 0.5) / m, h = Math.max(0, 0.4 + 2.5 * (0.5 + 0.5 * Math.sin(j * 0.9 + i * 7)) * b.r() ** 0.4); if (b.r() < 0.1) continue; const [x, z] = at(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t); b.block(x, -1.2, z, L / m + 0.02, h + 1.2, 0.55, { yaw: yaw + Math.atan2(-(z1 - z0), x1 - x0), course: 0.34, tz: 0.85, mat: PALE }); }
      };
      wall(-w / 2, -l / 2, w / 2, -l / 2); wall(w / 2, -l / 2, w / 2, l / 2); wall(-w / 2, l / 2, w / 2, l / 2); wall(-w / 2, -l / 2, -w / 2, -l * 0.02); wall(-w / 2, l * 0.2, -w / 2, l / 2);
      // a hearth, a bench, a bed, jars: and always one bowl left out, right way up
      const [hx, hz] = at(0.4, 0.3); for (let k = 0; k < 7; k++) b.block(hx + Math.cos(k * 0.9) * 0.55, -0.12, hz + Math.sin(k * 0.9) * 0.55, 0.32, 0.3, 0.24, { yaw: -k * 0.9 + 1.57, mat: DARK });
      const [bx, bz] = at(w / 2 - 0.9, -l / 2 + 1.4); b.block(bx, -0.3, bz, 0.9, 0.72, 2.1, { yaw, course: 0.3 });
      for (let k = 0; k < 4; k++) { const [jx, jz] = at(-w / 2 + 0.7 + k * 0.62, l / 2 - 0.75 - 0.2 * b.r()); const t = b.r() < 0.3; b.pillar(jx, -0.1, jz, 0.15, 0.24, t ? 0.35 : 0.52, { course: 0, mat: ROCK }); if (!t) b.pillar(jx, 0.42, jz, 0.24, 0.1, 0.2, { course: 0, mat: ROCK }); }
    }
    b.block(0, -1, 0, 2.4, 2.1, 2.4, { mat: DARK, glyph: 0.9, tx: 0.9, tz: 0.9 });
    b.ring(0, 2.6, 0, 1.2, 0.3, 0.3, { mat: GREEN, n: 22, gap: 0.3 });
  },
  vault(b) { // a room under the sand, its roof level with the ground
    b.box(-9.5, 9.5, -8, -7, -9.5, 9.5, { course: 0 });
    for (const s of [-1, 1]) { b.box(s > 0 ? 8.2 : -10.4, s > 0 ? 10.4 : -8.2, -8, 0.7, -10.4, 10.4, { course: 1.2 }); b.box(s > 0 ? 1.7 : -8.2, s > 0 ? 8.2 : -1.7, -8, 0.7, -10.4, -8.2, { course: 1.2 }); b.box(s > 0 ? 1.7 : -3.3, s > 0 ? 3.3 : -1.7, -8, 0.9, -24.6, -10.4, { course: 1.2 }); }
    b.box(-8.2, 8.2, -8, 0.7, 8.2, 10.4, { course: 1.2 }); b.box(-1.7, 1.7, -2.6, 0.7, -10.4, -8.2, { mat: DARK });
    b.box(-10.4, 10.4, 0.7, 1.7, -10.4, -1.1, { course: 2 }); b.box(-10.4, 10.4, 0.7, 1.7, 1.1, 10.4, { course: 2 }); b.box(-10.4, -1.1, 0.7, 1.7, -1.1, 1.1, { course: 2 }); b.box(1.1, 10.4, 0.7, 1.7, -1.1, 1.1, { course: 2 });
    for (let i = 0; i < 16; i++) b.box(-1.7, 1.7, -8, -0.1 - i * 0.44, -24.4 + i * 0.86, -23.5 + i * 0.86, { course: 0 });
    b.block(0, -7, 0, 2.6, 0.9, 2.6, { mat: DARK }); b.block(0, -6.1, 0, 0.7, 1.9, 0.7, { mat: GREEN, tx: 0.5, tz: 0.5 });
    for (const s of [-1, 1]) { b.box(s * 8.05 - 0.15, s * 8.05 + 0.15, -6.2, -1, -6, 6, { mat: DARK, glyph: 1.25 }); b.pillar(s * 4.6, -7, 4.6, 0.5, 0.8, 7.7, {}); b.pillar(s * 4.6, -7, -4.6, 0.5, 0.8, 7.7, {}); }
    b.rooms.push({ c: [0, -3.2, 0], h: [8.25, 3.95, 8.3], d: [0, 0.7, 0], k: 10 });
  },
  bowl(b) { // rows of seats looking down at nothing
    for (let r = 0; r < 6; r++) { const R = 11 + r * 3.9, n = 14 + r * 4; for (let i = 0; i < n; i++) { const a = i / n * 6.283; if (Math.abs(((a + 1.571) % 6.283) - 3.1416) > 2.9 || b.r() < 0.12) continue; const y = -11 * (1 - (R / 34) ** 2); b.block(Math.cos(a) * R, y - 1, Math.sin(a) * R, 1.3, 1.9, 6.283 * R / n * 0.93, { yaw: -a, course: 0 }); } }
    b.block(0, -11.4, 0, 5, 1.2, 5, { mat: DARK }); b.block(0, -10.2, 0, 0.9, 3.4, 0.9, { mat: DARK, tx: 0.6, tz: 0.6 });
    for (const s of [-1, 1]) b.block(s * 7, -4, -37, 3.4, 19, 4, { tx: 0.6, course: 1.4 });
  },
  dusk(b) { for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; b.block(Math.cos(a) * 26, -4, Math.sin(a) * 26, 3, 46 + 9 * b.r(), 3, { yaw: -a, tx: 0.45, tz: 0.45, course: 0, glyph: 2, mat: DARK }); } b.ring(0, 0.4, 0, 9, 1.2, 0.7, { pitch: Math.PI / 2, n: 32, gap: 0.3, mat: GREEN }); },
  pillars(b) {
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { if (b.r() < 0.28) continue; const br = b.r() < 0.55, h = br ? 2 + 9 * b.r() : 19; b.pillar(i * 9 + b.r(), -4, j * 9 + b.r(), 1.1, br ? 1.4 : 2, h + 4, { course: 1.5, lean: br ? 0 : 3 * b.r() ** 3, leanTo: b.r() * 6 }); if (br && b.r() < 0.4) b.block(i * 9 + 3, 0.4, j * 9 + 1, 2.4, 8, 2.4, { pitch: 1.5, yaw: b.r() * 6, course: 1.5 }); }
    b.block(18, 14.6, 0, 4, 1.6, 40, { course: 0 });
  },
  arch(b) { // only stone and wind did this one
    const n = 15, R = 13 + 13 * b.r(), t = R * 0.42, sq = 0.8 + 0.5 * b.r(), pr = [];
    for (let i = 0; i <= n; i++) { const a = -0.25 + (Math.PI + 0.5) * i / n, e = 1 + 1.1 * Math.abs(i / n - 0.5) ** 1.5 * 2; pr.push([Math.cos(a) * R * (1 + 0.1 * b.r()), Math.sin(a) * R * sq, (b.r() - 0.5) * 4, a, t * e * (0.75 + 0.5 * b.r())]); }
    for (let i = 0; i < n; i++) { const e = q => { const c = Math.cos(q[3]) * q[4] / 2, s = Math.sin(q[3]) * q[4] / 2, w = q[4] * 0.55; return [[q[0] - c, q[1] - s, q[2] - w], [q[0] + c, q[1] + s, q[2] - w * 0.8], [q[0] + c, q[1] + s, q[2] + w * 0.8], [q[0] - c, q[1] - s, q[2] + w]]; }; b.hex([...e(pr[i]), ...e(pr[i + 1])], { mat: ROCK }); }
    b.rubble(0, 1.5, 0, R * 1.9, 16, R * 0.17, { mat: ROCK });
    for (let i = 0; i < 3; i++) { const a = b.r() * 6.28, q = R * (1.7 + b.r()), h = 5 + 12 * b.r(); let y = -3, w = 5 + 3 * b.r(); while (y < h) { const s = 1.5 + 2.5 * b.r(); b.block(Math.cos(a) * q, y, Math.sin(a) * q, w * (0.7 + 0.5 * b.r()), s, w * (0.7 + 0.5 * b.r()), { yaw: b.r() * 6, mat: ROCK, tx: 0.86, tz: 0.9 }); y += s * 0.96; } }
  },
  mountain(b) {
    // Buttress against buttress along a crooked ridge, until the outline is a mountain's.
    const peaks = [[-90 + 180 * b.r(), 400 + 70 * b.r(), 300], [-420 + 120 * b.r(), 210 + 70 * b.r(), 240], [360 + 130 * b.r(), 240 + 90 * b.r(), 260]];
    const top = x => Math.max(...peaks.map(p => p[1] * Math.max(0, 1 - Math.abs(x - p[0]) / (p[2] * 2.1)) ** 0.85));
    const N = 46;
    for (let i = 0; i < N; i++) {
      const x = -640 + 1280 * (i + b.r()) / N, z = (b.r() - 0.5) * 330 * (0.35 + top(x) / 420), f = Math.max(0.25, 1 - Math.abs(z) / 330), h = Math.max(34, top(x) * f * (0.72 + 0.36 * b.r()));
      const w = 90 + h * 0.52, l = 100 + h * 0.6, k = 0.02 + 0.13 * b.r();
      b.block(x, -40, z, w, h + 40, l, { tx: k, tz: k + 0.1 * b.r(), dx: (b.r() - 0.5) * w * 0.35, dz: (b.r() - 0.5) * l * 0.3, yaw: (b.r() - 0.5) * 0.5, course: 6 + 3 * b.r(), mat: b.r() < 0.16 ? DARK : PALE });
    }
    // doors along the foot and above, each as high as a cathedral
    for (let j = 0; j < 7; j++) { const px = -430 + j * 140, z = -235 - 30 * Math.cos((j - 3) * 0.6); b.block(px, -30, z + 60, 74, 150, 150, { tx: 0.7, tz: 0.6, course: 6 }); b.block(px, 26, z + 6, 34, 62, 44, { mat: DARK, tx: 0.8, course: 0, glyph: 9 }); b.block(px, 22, z - 1, 17, 52, 44, { mat: VOID, tx: 0.8 }); }
    b.ring(peaks[0][0], 95, -262, 34, 8, 12, { n: 40, gap: 0.5, from: 0.7, course: 0, mat: DARK, pitch: 0.35 });
    b.rubble(0, 24, -420, 330, 22, 22, { course: 5 });
  },
};

export function build(d) {
  const b = new Mason(d.seed);
  BUILD[d.type](b, d);
  return b;
}

// ------------------------------------------------------------------ bumping into things
const STEP = 0.62;
// Highest thing underfoot at a local point, looking down from just above step height.
export function floorAt(solids, x, y, z) {
  let best = -1e9; const y0 = y + STEP;
  for (const s of solids) {
    if (x < s.lo[0] || x > s.hi[0] || z < s.lo[2] || z > s.hi[2] || s.lo[1] > y0 || s.hi[1] < best) continue;
    let a = -1e9, b = 1e9; // heights at which the upright line is inside
    for (const p of s.planes) { const c = p[3] - p[0] * x - p[2] * z; if (Math.abs(p[1]) < 1e-6) { if (c < 0) { b = -1e9; break; } } else if (p[1] > 0) b = Math.min(b, c / p[1]); else a = Math.max(a, c / p[1]); }
    if (b > a && b <= y0 && b > best) best = b;
  }
  return best;
}
export function push(solids, p, r) { // p: feet. Moves it out of walls. True if it touched one.
  let hit = false;
  for (let it = 0; it < 3; it++) for (const s of solids) {
    if (p.x < s.lo[0] - r || p.x > s.hi[0] + r || p.z < s.lo[2] - r || p.z > s.hi[2] + r || p.y + STEP > s.hi[1] || p.y + 1.8 < s.lo[1]) continue;
    for (const cy of [p.y + STEP + r * 0.6, p.y + 1.5]) {
      let m = -1e9, n = null;
      for (const q of s.planes) { const e = q[0] * p.x + q[1] * cy + q[2] * p.z - q[3]; if (e > m) { m = e; n = q; } }
      if (m < r && n) {
        const h = Math.hypot(n[0], n[2]); if (h < 0.3) continue;
        const k = (r - m) / h; p.x += n[0] / h * k; p.z += n[2] / h * k; hit = true;
      }
    }
  }
  return hit;
}
