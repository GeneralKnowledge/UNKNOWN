// The valley itself: one function of place gives the ground, and everything else (drawing, walking, planting) asks it.
// Units are metres. The river runs towards +z, so upstream is the way the walker first faces.
import { hash, noise, smooth, lerp } from 'base/random.js';
import { laid, where } from 'base/where.js';
const { end = Infinity, open } = where.more.verdure ?? {}; // on a larger map: where the river ends, and between which two lines the sides of the valley come down
export const END = end;

// out.rock: above 0 bare stone, below 0 wet ground and gravel. out.hue: how thickly the forest stands there.
export const out = { h: 0, rock: 0, hue: 0 };
export const FALLS = [
  [-1250, 64],
  [-470, 9],
  [590, 6],
]; // where the river drops, and how far
export const middle = z => 190 * Math.sin(z / 790 + 0.3) + 70 * Math.sin(z / 311 + 1); // the line the valley follows
export const river = z =>
  middle(z) + 105 * Math.sin(z / 176) * smooth(-1300, -1050, z) + 34 * Math.sin(z / 71 + 2);
export const half = z => {
  let w = 10 + 3.5 * Math.sin(z / 93);
  for (const [f, h] of FALLS)
    w +=
      (h > 20 ? 30 : 9) * Math.exp(-(((z - f - (h > 20 ? 42 : 16)) / (h > 20 ? 42 : 17)) ** 2)) +
      (h > 20 ? 20 * Math.exp(-(((z - f) / 30) ** 2)) : 0);
  return w;
}; // the river's half width
export const floorWide = z => 250 + 80 * Math.sin(z / 530 + 2);
export const lip = (f, h, dx) =>
  f - (h > 20 ? 26 * (1 - Math.min(1, (dx / 46) ** 2)) : 3 * (1 - Math.min(1, (dx / 14) ** 2))); // the edge a fall goes over bends upstream in the middle
export function level(z, dx = 0) {
  let l = -0.006 * z;
  for (const [f, h] of FALLS) {
    const e = lip(f, h, dx);
    l += h * smooth(e + 1.5, e - 1.5, z);
  }
  return l;
}

// A stream off the western cliff: it falls into a pool, and a brook takes it to the river.
export const SIDE = { z: 170, high: 118 };
SIDE.x = middle(SIDE.z) - floorWide(SIDE.z) - 26;
SIDE.pool = level(SIDE.z) + 6;
SIDE.r = 25;
const BROOK = (() => {
  const p = [[SIDE.x + 24, SIDE.z, SIDE.pool, 4]],
    ex = river(SIDE.z + 120),
    n = 14;
  for (let i = 1; i <= n; i++) {
    const t = i / n,
      z = SIDE.z + 120 * t;
    p.push([
      lerp(SIDE.x + 24, ex, t) + 0 * z,
      z + 14 * Math.sin(t * 9) * (1 - t),
      lerp(SIDE.pool, level(SIDE.z + 120) + 0.02, t ** 0.8),
      2.6 + 1.2 * t,
    ]);
  }
  return p;
})();
export const brook = BROOK;
function near(path, x, z) {
  // the closest point of a stream: how far, its level, its half width
  let best = 1e9,
    l = 0,
    w = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      vx = b[0] - a[0],
      vz = b[1] - a[1],
      t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz))),
      d = Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t);
    if (d < best) {
      best = d;
      l = lerp(a[2], b[2], t);
      w = lerp(a[3], b[3], t);
    }
  }
  return [best, l, w];
}

// Places that were built. pad: how far the ground is level round them; lift: how high they stand over the floor.
export const sites = [
  {
    id: 'gate',
    type: 'gate',
    x: middle(560) + 150,
    z: 560,
    yaw: 0.25,
    pad: 24,
    soft: 40,
    lift: 9,
    clear: 70,
    dip: 1,
  },
  {
    id: 'bridge',
    type: 'bridge',
    x: river(318),
    z: 318,
    yaw: Math.PI / 2 + 0.05,
    pad: 0,
    soft: 1,
    lift: 0,
    clear: 34,
  },
  { id: 'aqueduct', type: 'aqueduct', x: middle(20), z: 20, yaw: 0, pad: 0, soft: 1, lift: 0, clear: 26 },
  {
    id: 'temple',
    type: 'temple',
    x: middle(-270) - 215,
    z: -270,
    yaw: 3.78,
    pad: 46,
    soft: 34,
    lift: 4,
    clear: 64,
  },
  {
    id: 'head',
    type: 'head',
    x: river(-610) + 74,
    z: -610,
    yaw: -0.7,
    pad: 14,
    soft: 26,
    lift: 1.2,
    clear: 40,
  },
  {
    id: 'round',
    type: 'round',
    x: middle(-800) - 150,
    z: -800,
    yaw: 0.2,
    pad: 24,
    soft: 22,
    lift: 2,
    clear: 36,
    dip: 1,
  },
  {
    id: 'wardenA',
    type: 'warden',
    x: middle(-1165) - 122,
    z: -1160,
    yaw: 0.12,
    pad: 20,
    soft: 26,
    lift: 3,
    clear: 44,
  },
  {
    id: 'wardenB',
    type: 'warden',
    x: middle(-1165) + 128,
    z: -1172,
    yaw: -0.12,
    pad: 20,
    soft: 26,
    lift: 3,
    clear: 44,
  },
  {
    id: 'seat',
    type: 'seat',
    x: middle(-120) + floorWide(-120) + 150,
    z: -120,
    yaw: Math.PI / 2 - 0.35,
    pad: 17,
    soft: 24,
    lift: null,
    clear: 36,
  },
];
const ridge = (x, z, s) => 1 - Math.abs(noise(x, z, s));

function bare(x, z) {
  const cx = middle(z),
    d = Math.abs(x - cx),
    w = floorWide(z),
    rx = river(z),
    dr = Math.abs(x - rx),
    hw = half(z),
    R = level(z, x - rx);
  // the floor of the valley, stepping up where the river does
  let floor = -0.006 * z;
  const bankNear = 1 - smooth(hw + 6, hw + 46, dr);
  for (const [f, h] of FALLS) {
    const big = h > 20,
      wob = big
        ? 34 * noise(x / 74, 3.3, 11) * (1 - bankNear) + 12 * noise(x / 17, z / 40, 12) * (1 - bankNear)
        : 0,
      e = lip(f, h, x - rx) + wob,
      s = big ? 5 + 9 * (1 - bankNear) + 1.3 * Math.max(0, d - w + 20) : 90;
    floor += h * smooth(e + s, e - s, z);
  }
  const far = smooth(hw, hw + 140, dr);
  floor =
    Math.max(
      floor + 1.5 + 3.2 * far + (2.2 + 4 * far) * (noise(x / 128, z / 128, 1) * 0.5 + 0.3),
      R + 0.9 - 0.22 * Math.max(0, dr - hw - 24),
    ) +
    0.7 * noise(x / 31, z / 31, 2) * smooth(hw, hw + 20, dr);
  // the sides: green slopes, broken by bands of cliff
  const u = Math.max(0, d - w),
    lump = noise(x / 410, z / 410, 4),
    t = u * (1 + 0.45 * lump);
  let wall = 0,
    crag = 0;
  if (t > 0) {
    const s = 580 * (1 - Math.exp(-t / 620)) * smooth(0, 120, t),
      k = s / 92 + 0.55 * noise(x / 260, z / 260, 5) + 0.18 * noise(x / 60, z / 60, 6),
      i = Math.floor(k),
      g = k - i,
      on = 0.25 + 0.75 * smooth(-0.35, 0.35, noise(x / 330 + 7, z / 330, 7));
    wall =
      lerp(s, (i + smooth(0.3, 0.62, g) + (k - i > 1 ? 1 : 0)) * 92 - (k * 92 - s), on) * smooth(0, 160, t);
    crag = on * smooth(0.27, 0.36, g) * (1 - smooth(0.6, 0.7, g)) * smooth(60, 160, t);
    const peak = smooth(500, 2600, t);
    if (peak > 0) {
      const r1 = ridge(x / 1900, z / 1900, 8),
        r2 = ridge(x / 720, z / 720, 9),
        r3 = ridge(x / 250, z / 250, 10);
      wall += peak * (780 * r1 * r1 + 330 * r2 * r2 * r1 + 95 * r3 * r3 * r1);
    }
    wall += (7 * noise(x / 47, z / 47, 13) + 2 * noise(x / 13, z / 13, 14)) * smooth(20, 200, t);
    if (open) {
      const k = 1 - smooth(...open, z);
      wall *= k;
      crag *= k;
    }
  }
  let h = floor + Math.max(0, wall),
    rock = crag * 0.9,
    wet = 0;
  // the cliff behind the high fall
  const sz = Math.abs(z - SIDE.z);
  if (sz < 190 && x < cx && x > SIDE.x - 330) {
    const k =
        (1 - smooth(70, 190, sz + 14 * noise(z / 23, x / 60, 15))) * smooth(SIDE.x - 320, SIDE.x - 120, x),
      over = SIDE.x - 10 + 9 * noise(z / 19, 0.5, 16) * smooth(6, 22, sz) - x,
      c = smooth(-7, 7, over),
      notch = 5 * (1 - smooth(3, 9, sz)),
      top = SIDE.pool + SIDE.high - notch + Math.max(0, over) * 0.05 + 3 * noise(x / 30, z / 30, 17);
    h = lerp(h, lerp(floor, Math.max(top, over > 60 ? Math.min(h, top + (over - 60) * 1.1) : top), c), k);
    rock = lerp(rock, c * (1 - smooth(14, 40, over)), k);
  }
  // forest: thick on the flanks and in patches on the floor, thin by the water and on stone
  const rel = h + 0.006 * z;
  let wood = smooth(
    -0.25,
    0.42,
    noise((x * 0.8 + z * 0.6) / 250, (z * 0.8 - x * 0.6) / 250, 20) +
      0.55 * noise((x * 0.6 - z * 0.8) / 97, (z * 0.6 + x * 0.8) / 97, 21) +
      0.2 * noise(x / 33, z / 33, 22) +
      0.35 * smooth(-60, 120, d - w),
  );
  wood *= smooth(hw + 5, hw + 26, dr) * (1 - smooth(620, 800, rel)) * (1 - rock);
  return { h, rock, wood, rx, dr, hw, R, floor };
}
const heights = new Map();
for (const s of sites) {
  const b = bare(s.x, s.z);
  s.y = s.lift === null ? b.h : Math.max(b.floor + s.lift, 0 * b.h);
  if (s.type === 'bridge') s.y = b.R;
  if (s.type === 'aqueduct') s.y = b.floor;
  heights.set(s.id, s.y);
}
// Where people live now, filled in by folk.js: level yards, the earth they have trodden bare or dug over, and their roads.
export const lived = { homes: [], ford: null, road: () => 99 };
const FIELD = 0.16,
  TROD = 0.24; // how bare: the shader draws the first as a field, the second as a path
export const sample = (x, z) => laid('verdure', x, z, own(x, z));
export function own(x, z) {
  const b = bare(x, z);
  let { h, rock, wood } = b,
    worn = 0;
  const { dr, hw, R } = b;
  for (const s of lived.homes) {
    const dx = x - s.x,
      dz = z - s.z,
      e = Math.hypot(dx, dz);
    if (e > 125) continue;
    const k = 1 - smooth(s.pad, s.pad + s.soft, e + 5 * noise(x / 14, z / 14, 30));
    h = lerp(h, s.y, k * 0.88);
    rock *= 1 - k;
    const wild = s.wild;
    wood *= lerp(smooth(44, 86, e + 14 * noise(x / 23, z / 23, 41)), 1, wild * 0.8);
    if (wild < 1) {
      const u = 6 * noise(x / 7, z / 7, 42);
      worn = Math.max(worn, TROD * smooth(24, 13, e + u) * (1 - wild));
      for (const f of s.fields) {
        const a = (dx - f.x) * f.c - (dz - f.z) * f.s,
          q = (dx - f.x) * f.s + (dz - f.z) * f.c,
          i = Math.min(f.w - Math.abs(a), f.d - Math.abs(q));
        if (i > -6) {
          wood *= smooth(0, -6, i);
          if (i > 0 && f.used) worn = Math.max(worn, FIELD * smooth(0, 1.2, i + 0.1 * u) * (1 - wild));
        }
      }
    }
  }
  {
    const q = lived.road(x, z);
    if (q < 7) {
      const n = noise(x / 5, z / 5, 43),
        k = smooth(2.1, 0.7, q + 0.7 * n) * (0.75 + 0.25 * noise(x / 19, z / 19, 44));
      worn = Math.max(worn, TROD * k);
      h -= 0.07 * k;
      wood *= smooth(2.5, 6.5, q);
    }
  }
  for (const s of sites) {
    const e = Math.hypot(x - s.x, z - s.z);
    if (e > s.clear + 30) continue;
    if (s.pad) {
      const k = 1 - smooth(s.pad, s.pad + s.soft, e + 5 * noise(x / 14, z / 14, 30));
      h = lerp(h, s.y - (s.dip ? 0.75 * (1 - smooth(s.pad * 0.3, s.pad * 0.62, e)) : 0), k);
      rock *= 1 - k;
    }
    wood *= smooth(s.clear * 0.75, s.clear + 24, e);
  }
  // small shapes
  h +=
    0.16 * noise(x / 6.1, z / 6.1, 31) * (1 + 2 * rock) +
    (rock > 0.05 ? rock * 1.6 * noise(x / 3.7, z / 3.7, 32) : 0);
  // pool and brook
  let wet = 0;
  const px = x - SIDE.x - 6,
    pz = z - SIDE.z;
  if (px > -60 && px < 420 && pz > -60 && pz < 190) {
    const e = Math.hypot(px, pz) + 4 * noise(x / 9, z / 9, 33),
      k = smooth(SIDE.r + 9, SIDE.r - 1, e);
    if (k > 0) {
      h = lerp(h, SIDE.pool + 0.5 - 3.6 * smooth(SIDE.r, SIDE.r * 0.45, e), k * (px > -20 ? 1 : 0.3));
      rock *= 1 - k;
    }
    wet = Math.max(wet, smooth(SIDE.r + 7, SIDE.r - 1, e));
    wood *= smooth(SIDE.r + 4, SIDE.r + 22, e);
    const [q, l, w] = near(BROOK, x, z);
    if (q < w + 14) {
      h = lerp(h, l + 0.45, 1 - smooth(w, w + 13, q));
      h = lerp(h, l - 0.75, 1 - smooth(w * 0.35, w + 0.8, q));
      wet = Math.max(wet, 1 - smooth(w - 0.5, w + 2.5, q));
      wood *= smooth(w + 2, w + 9, q);
    }
  }
  // the river
  if (dr < hw + 24 && z < END + 60) {
    const bank = smooth(hw - 1, hw + 22, dr + 2.5 * noise(x / 11, z / 11, 34));
    h = lerp(Math.min(h, R + 0.55), h, bank);
    const deep = smooth(hw + 0.8, hw * 0.35, dr + 1.6 * noise(x / 5, z / 5, 35));
    if (deep > 0) h = lerp(h, R - 0.5 - 1.7 * deep, smooth(0, 0.35, deep));
    if (lived.ford !== null) {
      const k = Math.exp(-(((z - lived.ford) / 8) ** 2));
      if (h < R - 0.4) h = lerp(h, R - 0.38 + 0.14 * noise(x / 3, z / 3, 45), k);
    }
    wet = Math.max(wet, smooth(hw + 5, hw - 0.5, dr + 2 * noise(x / 7, z / 7, 36)));
    rock *= 1 - wet * 0.6;
    for (const [f, d] of FALLS)
      if (d > 20 && Math.abs(z - lip(f, d, x - b.rx)) < 7) {
        rock = Math.max(rock, 0.9);
        wet = 0;
      }
  }
  worn *= 1 - wet;
  if (worn > rock) rock = worn;
  out.rock = rock > 0.02 && rock > wet ? rock : -wet;
  out.hue = Math.max(0, wood);
  return (out.h = h);
}
// How high the water stands at a place, or -Infinity where there is none.
export function water(x, z) {
  if (z > END) return -Infinity;
  const rx = river(z),
    dr = Math.abs(x - rx);
  if (dr < half(z) + 3) return level(z, x - rx);
  const px = x - SIDE.x - 6,
    pz = z - SIDE.z;
  if (Math.hypot(px, pz) < SIDE.r + 3) return SIDE.pool;
  if (px > 0 && px < 420 && pz > -30 && pz < 150) {
    const [q, l, w] = near(BROOK, x, z);
    if (q < w + 1) return l;
  }
  return -Infinity;
}
export { hash };
