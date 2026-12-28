// The beach itself: its shape, what lies on it, and how the sea moves. The server and every player's page work
// from this one file, so none of it is ever sent. One unit is about the length of a hatchling, five centimetres.
// The sea is towards +x, where the sun comes up. The waterline is x = 0, nests are inland, safety is out at x = HOME.
import { noise, rng, smooth, lerp } from 'base/random.js';

export const HOME = 180,
  SIDE = 196,
  NESTS = [-292, -246],
  BACK = -318;
const TAU = Math.PI * 2;

// Someone walked here yesterday. To a hatchling each step is a crater.
const TRAILS = [
  [-250, -150, 0.35, 15],
  [-60, -190, 1.45, 16],
  [-150, 20, 2.75, 15],
  [-215, 90, 0.95, 14.5],
  [-40, 60, 1.62, 16.5],
  [-120, -90, -0.5, 13],
].map(([x, z, a, step]) => ({ x, z, c: Math.cos(a), s: Math.sin(a), step }));
function craters(x, z) {
  let h = 0;
  for (const t of TRAILS) {
    const a = x - t.x,
      b = z - t.z,
      u = a * t.c + b * t.s;
    let v = b * t.c - a * t.s - 5 * Math.sin(u / 47);
    if (v > 7 || v < -7) continue;
    const n = Math.round(u / t.step),
      side = n & 1 ? 1 : -1,
      p = (u - n * t.step) / 3.1;
    v = (v - side * 2.1 - 0.35 * p * side) / (1.25 + 0.25 * p);
    const d = Math.sqrt(p * p + v * v);
    if (d < 1.7)
      h += -0.85 * (1 - smooth(0.55, 1.05, d)) + 0.22 * smooth(0.8, 1.15, d) * (1 - smooth(1.15, 1.7, d));
  }
  return h;
}
// Pools the tide left behind.
export const POOLS = [
  { x: -92, z: -48, r: 15 },
  { x: -70, z: 92, r: 19 },
  { x: -138, z: 138, r: 12 },
  { x: -118, z: -142, r: 17 },
  { x: -58, z: 14, r: 10 },
];
const plain = x =>
  x < 0
    ? 0.042 * Math.min(-x, 150) + 8.5 * smooth(120, 300, -x) + 26 * smooth(305, 430, -x)
    : -0.05 * Math.min(x, 16) - 15 * smooth(8, 112, x) - 5 * smooth(110, 230, x) - 14 * smooth(230, 600, x);
for (const p of POOLS) p.y = plain(p.x) - 0.45;

export const out = { h: 0, rock: 0, hue: 0.05 };
export function sample(x, z) {
  const inland = -x,
    w = Math.abs(z) + 9 * noise(x / 40, z / 40, 11);
  let h = plain(x);
  if (inland > 24) {
    const a = smooth(30, 170, inland);
    h += a * (3.1 * noise(x / 47, z / 61, 2) + 1.3 * noise(x / 19, z / 23, 3));
    h += smooth(20, 60, inland) * 0.22 * noise(x / 5.5, z / 5, 4);
  }
  h += 1.15 * smooth(-2.2, 2.2, inland - 47 - 11 * noise(z / 38, 0.5, 5)) - 0.6 * smooth(20, 44, inland); // the little cliff the last high tide cut
  if (inland > 26 && inland < 330) h += craters(x, z);
  for (const p of POOLS) {
    const d = Math.hypot(x - p.x, z - p.z) / p.r;
    if (d < 1.5)
      h = lerp(h, p.y - 1.5 * (1 - smooth(0.2, 1, d)) + 0.5 * smooth(0.9, 1.3, d), 1 - smooth(0.95, 1.5, d));
  }
  if (x > 60) h += 1.6 * smooth(60, 120, x) * noise(x / 33, z / 33, 6);
  // rocks shut the beach in at both ends and run out to sea
  let rock = 0;
  if (w > 196) {
    const e = smooth(200, 246, w) * (1 - smooth(230, 420, x));
    rock = smooth(0.02, 0.2, e);
    h = lerp(h, 34 + 13 * noise(x / 26, z / 26, 8) + 5 * noise(x / 9, z / 9, 9), e);
  }
  out.rock = rock;
  out.hue = 0.06 + 0.05 * noise(x / 80, z / 80, 7);
  return (out.h = h);
}

// The same ground, remembered every half unit and straight in between. Bodies stand on this one: it is much quicker, and
// server and page must agree to the last digit.
const GX = 700,
  GZ = 520,
  known = new Float32Array((GX * 2 + 1) * (GZ * 2 + 1)).fill(NaN),
  post = (i, j) => {
    const k = j * (GX * 2 + 1) + i;
    let h = known[k];
    if (h !== h) h = known[k] = sample(i / 2 - 390, j / 2 - GZ / 2);
    return h;
  };
export function ground(x, z) {
  const a = (x + 390) * 2,
    b = (z + GZ / 2) * 2,
    i = Math.floor(a),
    j = Math.floor(b);
  if (i < 0 || j < 0 || i >= GX * 2 || j >= GZ * 2) return sample(x, z);
  const u = a - i,
    v = b - j;
  return (
    (post(i, j) * (1 - u) + post(i + 1, j) * u) * (1 - v) +
    (post(i, j + 1) * (1 - u) + post(i + 1, j + 1) * u) * v
  );
}

// The sea. A wave every PERIOD seconds; it breaks near x = 40, then its water runs up the sand and drains back.
// The same words are written for the graphics card in sea.js: change both.
export const PERIOD = 11,
  LONG = 70;
export const beat = now => (now / PERIOD) % 64;
const size = n => 0.75 + 0.3 * Math.sin(n * 2.1) + 0.15 * Math.sin(n * 0.9 + 1);
const skew = z => 0.1 * Math.sin(z * 0.021) + 0.05 * Math.sin(z * 0.052 + 1),
  wrap64 = n => ((n % 64) + 64) % 64;
const RUN = 1.05; // how high up the sand a full wave reaches
export function swash(z, b) {
  const f = b + skew(z),
    n = Math.floor(f),
    g = f - n;
  return 0.04 + RUN * size(wrap64(n)) * smooth(0, 0.26, g) * (1 - smooth(0.32, 0.96, g));
}
const swell = { c: 0, k: 0 };
function crest(x, z, b) {
  const f = b + skew(z) + x / LONG,
    n = Math.floor(f + 0.5),
    c = f - n,
    p = 0.5 + 0.5 * Math.cos(TAU * c),
    E = 1.9 * smooth(-3, 26, x) * (1 - 0.62 * smooth(60, 150, x));
  swell.c = c;
  swell.k = size(wrap64(n)) * p * p * p * p;
  return E * swell.k;
}
export function sea(x, z, b) {
  return swash(z, b) * (1 - smooth(0, 40, x)) + (x > -3 ? crest(x, z, b) : 0);
}
// The height of whatever water stands here, or -99 where there is none.
export function waterAt(x, z, b) {
  if (x > -46) return sea(x, z, b);
  for (const p of POOLS) if (Math.hypot(x - p.x, z - p.z) < p.r * 1.25) return p.y;
  return -99;
}
// How the water carries a small body: out.x is towards the sea.
export function flow(x, z, b, under, o) {
  o.x = o.z = 0;
  if (x < -46) return o;
  if (x < 24) {
    const e = 0.02,
      v = (swash(z, b + e) - swash(z, b - e)) / (2 * e * PERIOD);
    o.x -= v * (v > 0 ? 6 : 24) * (1 - smooth(4, 24, x));
  }
  if (x > 4) {
    crest(x, z, b);
    const c = swell.c;
    if (c > -0.16 && c < 0.1)
      o.x -= (under ? 0.5 : 4.4) * swell.k * smooth(4, 20, x) * (1 - smooth(66, 95, x));
    o.z += 1.1 * Math.sin(x / 37 + 2 * Math.sin(z / 60)) * smooth(20, 60, x);
  }
  return o;
}

// What lies about. Every thing is a line with a thickness, { ax, az, bx, bz, r, h }: h is how tall it stands.
export const THINGS = (() => {
  const r = rng(0.7123),
    L = [],
    far = (x, z, d) =>
      L.every(t => Math.hypot((t.ax + t.bx) / 2 - x, (t.az + t.bz) / 2 - z) > d) &&
      POOLS.every(p => Math.hypot(p.x - x, p.z - z) > p.r + d * 0.6);
  const put = (kind, x, z, yaw, len, rad, h) =>
    L.push({
      kind,
      x,
      z,
      yaw,
      seed: r(),
      ax: x - (Math.cos(yaw) * len) / 2,
      az: z + (Math.sin(yaw) * len) / 2,
      bx: x + (Math.cos(yaw) * len) / 2,
      bz: z - (Math.sin(yaw) * len) / 2,
      r: rad,
      h,
      len,
    });
  put('castle', -168, -28, 0.4, 0, 9.5, 9);
  put('bucket', -152, -13, 0.7, 5.5, 2.6, 5);
  put('sandal', -196, 52, 2.1, 4.2, 1.6, 1.2);
  put('sandal', -186, 61, 0.5, 4.2, 1.6, 1.2);
  put('ball', -108, 62, 1, 0, 4.4, 9);
  put('bottle', -128, -100, 1.9, 4.6, 0.95, 1.9);
  put('bottle', -72, -120, 0.3, 4.6, 0.95, 1.9);
  const some = (kind, n, x0, x1, gap, f) => {
    for (let i = 0, t = 0; i < n && t < 400; t++) {
      const x = lerp(x0, x1, r()),
        z = lerp(-SIDE + 14, SIDE - 14, r());
      if (!far(x, z, gap)) continue;
      f(kind, x, z, r() * TAU);
      i++;
    }
  };
  some('log', 9, -225, -52, 34, (k, x, z, a) => {
    const q = r();
    put(k, x, z, a, 18 + 24 * q, 1.5 + 1.3 * q, 3.4 + 2 * q);
  });
  some('rock', 13, -235, -30, 20, (k, x, z, a) => {
    const q = 2.4 + 4.6 * r() ** 2;
    put(k, x, z, a, q * 0.7, q * 1.25, q * 1.35);
  });
  some('rock', 9, 14, 170, 26, (k, x, z, a) => {
    const q = 4 + 5 * r();
    put(k, x, z, a, q * 0.7, q * 1.25, q * 1.45);
  });
  some('shell', 26, -230, -14, 11, (k, x, z, a) => put(k, x, z, a, 0, 0.9 + 0.9 * r(), 1.1));
  some('weed', 20, -80, -20, 9, (k, x, z, a) => put(k, x, z, a, 5, 1.8, 0));
  // No pockets: a rock that leaves too narrow a way past something else is taken off the beach.
  const from = (t, x, z) => {
    const vx = t.bx - t.ax,
      vz = t.bz - t.az,
      l = vx * vx + vz * vz,
      k = l ? Math.max(0, Math.min(1, ((x - t.ax) * vx + (z - t.az) * vz) / l)) : 0;
    return Math.hypot(x - t.ax - vx * k, z - t.az - vz * k) - t.r;
  };
  return L.filter(
    q =>
      q.kind !== 'rock' ||
      L.every(
        t =>
          t === q ||
          t.kind === 'weed' ||
          t.kind === 'shell' ||
          (t.kind === 'rock' && L.indexOf(t) > L.indexOf(q)) ||
          Math.min(from(t, q.ax, q.az), from(t, q.x, q.z), from(t, q.bx, q.bz)) - q.r > 2.5,
      ),
  );
})();
// Kelp stands in the sea in clumps. Whoever keeps inside one is hard for a seal to see.
export const KELP = [
  [58, -64, 13],
  [64, 26, 12],
  [84, 88, 15],
  [92, -26, 14],
  [96, -124, 15],
  [118, 46, 14],
  [124, -84, 13],
  [142, 4, 13],
  [150, 96, 15],
  [156, -46, 12],
].map(([x, z, r]) => ({ x, z, r }));
export const inKelp = (x, z) => {
  for (const k of KELP) if ((x - k.x) ** 2 + (z - k.z) ** 2 < k.r * k.r) return true;
  return false;
};
const CELL = 24,
  grid = new Map(),
  key = (i, j) => i * 4096 + j;
for (const t of THINGS) {
  const m = t.r + 5;
  for (
    let i = Math.floor((Math.min(t.ax, t.bx) - m) / CELL);
    i <= Math.floor((Math.max(t.ax, t.bx) + m) / CELL);
    i++
  )
    for (
      let j = Math.floor((Math.min(t.az, t.bz) - m) / CELL);
      j <= Math.floor((Math.max(t.az, t.bz) + m) / CELL);
      j++
    ) {
      const k = key(i, j);
      grid.has(k) ? grid.get(k).push(t) : grid.set(k, [t]);
    }
}
const NONE = [];
export const thingsAt = (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? NONE;
// How far from the side of a thing, and which way out: leaves nx, nz in it.
export const gap = { nx: 0, nz: 0 };
export function away(t, x, z) {
  const vx = t.bx - t.ax,
    vz = t.bz - t.az,
    l = vx * vx + vz * vz,
    k = l ? Math.max(0, Math.min(1, ((x - t.ax) * vx + (z - t.az) * vz) / l)) : 0,
    dx = x - t.ax - vx * k,
    dz = z - t.az - vz * k,
    d = Math.hypot(dx, dz) || 1e-6;
  gap.nx = dx / d;
  gap.nz = dz / d;
  return d - t.r;
}
// Close in beside something tall enough: a gull cannot get at you.
export function covered(x, z) {
  for (const t of thingsAt(x, z)) if (t.h > 1.8 && away(t, x, z) < 1.7) return true;
  return false;
}
// Nest i of n, in rows along the top of the beach.
export function nest(i) {
  const r = rng(0.31 + (i % 997) * 0.000977);
  return {
    x: lerp(NESTS[0], NESTS[1], r()),
    z: (((i * 0.6180339 + 0.5) % 1) - 0.5) * 2 * 62 + (r() - 0.5) * 8,
    yaw: -Math.PI / 2 + (r() - 0.5) * 2.4,
  };
}
