// What the rooms look like. Takes a record from the topology and draws up the room, the same way every time.
// It decides nothing about where doors lead, and the topology never asks what is in here.
import { Draft, DOOR } from 'base/draft.js';
import { M } from 'base/interior.js';
import { dice } from './topology.js';

const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const hex = (h, k = 1) => [h >> 16, (h >> 8) & 255, h & 255].map(v => lin(v / 255) * k);
const S = (m, c, s = 1, o) => ({ m, c: hex(c), s, ...o });
const CREAM = 0xe9dfc6,
  WHITE = 0xe8e8e2,
  IRON = 0x3b4043,
  STEEL = 0x9aa3a4;
// The lower half of a ward's walls. Each ward has its own, which is one way to know where you are.
const DADO = {
  offices: [0x2f6f5e, 0x28566f, 0x9c4a2c, 0x6d6a3a, 0x7b3140],
  lodgings: [0x5d2430, 0x2f4a3a, 0x8a6a2a, 0x37435f, 0x744a63],
  works: [0x37525c, 0x5c5f33, 0x6e3a25, 0x444a52, 0x7a5b1c],
  halls: [0x4b3426, 0x26413f, 0x532a2a, 0x3a3d52, 0x5b5133],
  bathhouse: [0x2f8a83, 0x3b6ea5, 0x8fb59a, 0xc98a7a, 0x4c8f63],
};

export function look(rec) {
  const t = rec.theme,
    r = dice((rec.ward % 4294967296) ^ 0x5bd1e995),
    dado = r.of(DADO[t]),
    own = dice(rec.seed ^ 77),
    dead = rec.kind !== 'landing' && !['turns', 'falling', 'loop'].includes(rec.oddity) && own() < 0.09; // no power: only what you carry
  const L = {
    offices: {
      floor: S(r.of([M.CARPET, M.CARPET, M.LINO]), r.of([0x5e6e6c, 0x6c6250, 0x4d5b70]), 1),
      up: S(M.PLASTER, r.of([CREAM, 0xdcdccb, 0xd9d2bd])),
      low: S(M.PLASTER, dado),
      ceil: S(M.CEIL, 0xdedbd0),
      wood: S(M.VENEER, 0x9a6a3e),
      light: [1, 0.95, 0.82],
      frame: S(M.METAL, 0x5a5f5c),
      leaf: S(M.VENEER, r.of([0x9a6a3e, 0xb08a5c, 0x6d4a30])),
      h: 2.85,
    },
    lodgings: {
      floor: S(M.CARPET, r.of([0x7a2f33, 0x3f5548, 0x6d5530, 0x3f4664])),
      up: S(M.PAPER, r.of([0xcdb98f, 0xb7bd9c, 0xc9a48c, 0xa9b3ad])),
      low: S(M.VENEER, r.of([0x5b3820, 0x74492a])),
      ceil: S(M.PLASTER, 0xdad0b8),
      wood: S(M.VENEER, 0x5b3820),
      light: [1, 0.7, 0.4],
      frame: S(M.VENEER, 0x4a3020),
      leaf: S(M.VENEER, r.of([0x5b3820, 0x74492a, 0x8a5a32])),
      h: 2.8,
    },
    works: {
      floor: S(M.CONCRETE, 0x8d8b84),
      up: S(M.CONCRETE, 0xa9a69c),
      low: S(M.PLASTER, dado),
      ceil: S(M.CONCRETE, 0x86837b),
      wood: S(M.METAL, 0x55606a),
      light: r.of([
        [1, 0.62, 0.26],
        [0.8, 0.95, 0.88],
      ]),
      frame: S(M.METAL, 0x3b4043),
      leaf: S(M.METAL, dado),
      h: 3.2,
    },
    halls: {
      floor: S(M.TERRAZZO, r.of([0xb9ad98, 0x9da69c, 0xb39a86])),
      up: S(M.PLASTER, r.of([0xd8cba9, 0xc9c6b4])),
      low: S(M.VENEER, r.of([0x6b4226, 0x4b2e1c])),
      ceil: S(M.PLASTER, 0xd8d0bb),
      wood: S(M.VENEER, 0x5a3820),
      light: [1, 0.8, 0.55],
      frame: S(M.VENEER, 0x3f2616),
      leaf: S(M.VENEER, 0x5a3820),
      h: 3.4,
    },
    bathhouse: {
      floor: S(M.TILE, r.of([0xd5d8cf, 0x9fb7b0, 0xc7bfae])),
      up: S(M.TILE, r.of([WHITE, 0xdfe6df])),
      low: S(M.TILE, dado),
      ceil: S(M.PLASTER, 0xdfe3da),
      wood: S(M.VENEER, 0x8a6a48),
      light: r.of([
        [0.78, 0.96, 1],
        [0.95, 1, 0.9],
      ]),
      frame: S(M.METAL, 0xd0d4cc),
      leaf: S(M.METAL, dado),
      h: 2.9,
    },
  }[t];
  L.dado = dado;
  L.dead = dead;
  L.theme = t;
  L.skirt = S(M.PLASTER, 0x2b2a27);
  return L;
}
// What an open archway lets through from the room beyond, known without drawing that room up.
export const glow = rec => {
  const L = look(rec);
  return L.light.map(v => v * (L.dead ? 0.02 : 0.9));
};

const bands = (L, dado = 1.15, skirt = 0.12) => [
  { to: skirt, ...L.skirt },
  { to: dado, ...L.low },
  { to: 99, ...L.up },
];
const plain = s => [{ to: 99, ...s }],
  G = (c, k = 1) => ({ m: M.LIGHT, c: c.map(v => v * k), s: 1, e: true });
const paint = c => S(M.PLASTER, c),
  metal = c => S(M.METAL, c),
  cloth = c => S(M.CLOTH, c),
  wood = c => S(M.VENEER, c);

// ---------------------------------------------------------------- lamps
function panel(d, L, x, y, z, w, l, k = 1) {
  const c = L.light,
    off = d.r() < 0.1;
  d.box(
    x - w / 2 - 0.05,
    x + w / 2 + 0.05,
    y - 0.05,
    y,
    z - l / 2 - 0.05,
    z + l / 2 + 0.05,
    metal(0xd8d8d0),
    { solid: false, shade: false, skip: 'Yy' },
  );
  d.box(x - w / 2, x + w / 2, y - 0.045, y, z - l / 2, z + l / 2, G(c, off ? 0.12 : 1), {
    solid: false,
    skip: 'YxXzZ',
  });
  if (!off)
    d.light(
      x,
      y - 0.06,
      z,
      [w / 2, 0, l / 2],
      [0, -1, 0],
      c.map(v => v * 15 * k),
    );
}
function pendant(d, L, x, top, y, z, k = 1, shade = 0x2f3b38) {
  d.box(x - 0.012, x + 0.012, y + 0.2, top, z - 0.012, z + 0.012, metal(0x22), {
    solid: false,
    shade: false,
    skip: 'yY',
  });
  d.tube('y', x, y + 0.02, z, 0.2, 0.24, metal(shade), { n: 12 });
  d.box(x - 0.13, x + 0.13, y - 0.03, y + 0.015, z - 0.13, z + 0.13, G(L.light), { solid: false, skip: 'Y' });
  d.light(
    x,
    y - 0.08,
    z,
    [0.12, 0, 0.12],
    [0, -1, 0],
    L.light.map(v => v * 95 * k),
  );
}
function sconce(d, L, k = 1) {
  d.box(-0.05, 0.05, 1.72, 1.95, 0, 0.09, metal(0x8a6a35), { solid: false, shade: false });
  d.box(-0.1, 0.1, 1.9, 2.12, 0.06, 0.24, G(L.light, 0.9), { solid: false });
  d.light(
    0,
    2.0,
    0.34,
    [0.06, 0.08, 0.02],
    null,
    L.light.map(v => v * 1.7 * k),
  );
}
function floorLamp(d, L, x, z, k = 1) {
  d.item('lamp', () => {
    d.tube('y', x, 0, z, 0.03, 0.16, metal(0x3b3024));
    d.box(x - 0.015, x + 0.015, 0, 1.4, z - 0.015, z + 0.015, metal(0x3b3024), {
      solid: false,
      shade: false,
    });
    d.box(x - 0.17, x + 0.17, 1.38, 1.68, z - 0.17, z + 0.17, G([1, 0.72, 0.42], 0.8), { solid: false });
    d.light(
      x,
      1.52,
      z,
      [0.1, 0.1, 0.1],
      null,
      [1, 0.68, 0.36].map(v => v * 2.6 * k),
    );
    d.solids.push(...post(d, x, z));
  });
}
const post = (d, x, z) => {
  const a = d.point(x, 0, z),
    lo = [a[0] - 0.1, a[1], a[2] - 0.1],
    hi = [a[0] + 0.1, a[1] + 1.7, a[2] + 0.1];
  return [
    {
      lo,
      hi,
      planes: [
        [1, 0, 0, hi[0]],
        [-1, 0, 0, -lo[0]],
        [0, 1, 0, hi[1]],
        [0, -1, 0, -lo[1]],
        [0, 0, 1, hi[2]],
        [0, 0, -1, -lo[2]],
      ],
    },
  ];
};
const ceilingGrid = (d, L, e, gap = 3, w = 1.2, l = 0.6, k = 1) => {
  const nx = Math.max(1, Math.round((e.x1 - e.x0) / gap)),
    nz = Math.max(1, Math.round((e.z1 - e.z0) / gap));
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++)
      panel(
        d,
        L,
        e.x0 + ((i + 0.5) * (e.x1 - e.x0)) / nx,
        e.y1,
        e.z0 + ((j + 0.5) * (e.z1 - e.z0)) / nz,
        w,
        l,
        k,
      );
};

// ---------------------------------------------------------------- furniture. Each stands with its back at z 0 and faces +z.
const F = {
  chair(d, c, wd) {
    const s = cloth(c);
    for (const x of [-0.2, 0.17])
      for (const z of [0.05, 0.42])
        d.box(x, x + 0.03, 0, 0.43, z, z + 0.03, wd, { solid: false, shade: false, skip: 'yY' });
    d.box(-0.22, 0.22, 0.43, 0.49, 0.02, 0.47, s, { solid: false });
    d.box(-0.22, 0.22, 0.56, 0.9, 0.02, 0.06, s, { solid: false });
  },
  desk(d, L, busy = true) {
    const t = L.wood;
    d.box(-0.75, 0.75, 0.7, 0.74, 0, 0.75, t);
    d.box(-0.73, -0.33, 0.06, 0.7, 0.04, 0.7, metal(0x7b8480), { skip: 'Y' });
    d.box(0.69, 0.73, 0, 0.7, 0.04, 0.7, metal(0x7b8480), { skip: 'yY' });
    if (!busy) return;
    if (d.r() < 0.55) {
      d.box(-0.05, 0.36, 0.74, 1.1, 0.12, 0.5, paint(0xb9b29c), { solid: false });
      d.box(0.0, 0.31, 0.8, 1.05, 0.5, 0.505, S(M.PLASTER, 0x16201d), {
        solid: false,
        shade: false,
        skip: 'xXyYz',
      });
      d.box(-0.05, 0.36, 0.74, 0.765, 0.54, 0.7, paint(0xa9a28c), { solid: false, shade: false });
    }
    for (let i = 0; i < 2; i++)
      if (d.r() < 0.6) {
        const x = -0.6 + i * 0.28,
          h = 0.02 + d.r() * 0.12;
        d.box(x, x + 0.22, 0.74, 0.74 + h, 0.2, 0.5, paint(d.r.of([0xe8e2cf, 0xd0b98a, 0xc9d2cc])), {
          solid: false,
          shade: false,
        });
      }
  },
  cabinet(d, L) {
    const n = 4,
      h = 1.32;
    d.box(-0.23, 0.23, 0, h, 0, 0.6, metal(0x74807a));
    for (let i = 0; i < n; i++) {
      d.box(-0.21, 0.21, 0.03 + (i * h) / n, (i * h) / n + h / n - 0.02, 0.6, 0.615, metal(0x86928c), {
        solid: false,
        shade: false,
        skip: 'z',
      });
      d.box(-0.05, 0.05, (i * h) / n + 0.2, (i * h) / n + 0.22, 0.615, 0.64, metal(0x2b2f2e), {
        solid: false,
        shade: false,
      });
    }
  },
  shelf(d, w, h, full, wd) {
    const n = Math.round(h / 0.38),
      lo = d.point(-w / 2, 0, 0),
      hi = d.point(w / 2, h, 0.27);
    d.blocks.push(...lo.map((v, i) => Math.min(v, hi[i])), ...lo.map((v, i) => Math.max(v, hi[i])));
    d.box(-w / 2, -w / 2 + 0.03, 0, h, 0, 0.34, wd, { shade: false });
    d.box(w / 2 - 0.03, w / 2, 0, h, 0, 0.34, wd, { shade: false });
    d.box(-w / 2, w / 2, 0, h, 0, 0.03, wd, { skip: 'xXyY', shade: false });
    for (let i = 0; i <= n; i++) {
      const y = (i * (h - 0.03)) / n;
      d.box(-w / 2 + 0.03, w / 2 - 0.03, y, y + 0.03, 0.03, 0.34, wd, {
        skip: 'xXz',
        solid: false,
        shade: false,
      });
      if (i < n && d.r() < full) {
        const a = -w / 2 + 0.04 + d.r() * w * 0.2,
          b = w / 2 - 0.04 - d.r() * w * 0.35;
        d.box(
          a,
          b,
          y + 0.03,
          y + 0.03 + 0.27,
          0.08,
          0.28,
          { m: M.BOOKS, c: [1, 1, 1], s: 1 },
          { solid: false, shade: false, skip: 'yz' },
        );
      }
    }
  },
  sofa(d, c) {
    const s = cloth(c);
    d.box(-1, 1, 0.08, 0.42, 0, 0.85, s);
    d.box(-1, 1, 0.42, 0.82, 0, 0.22, s);
    for (const q of [-1, 0.8]) d.box(q, q + 0.2, 0.42, 0.6, 0.22, 0.85, s);
    for (const q of [-0.78, 0.01]) d.box(q, q + 0.77, 0.42, 0.52, 0.24, 0.83, s, { solid: false });
  },
  armchair(d, c) {
    const s = cloth(c);
    d.box(-0.42, 0.42, 0.08, 0.42, 0, 0.8, s);
    d.box(-0.42, 0.42, 0.42, 0.86, 0, 0.18, s);
    for (const q of [-0.42, 0.27]) d.box(q, q + 0.15, 0.42, 0.6, 0.18, 0.8, s);
  },
  bed(d, c, wd) {
    d.box(-0.5, 0.5, 0, 0.95, 0, 0.05, wd);
    d.box(-0.5, 0.5, 0.15, 0.3, 0.05, 2.0, wd);
    d.box(-0.48, 0.48, 0.3, 0.5, 0.05, 1.98, cloth(0xd9d3c3));
    d.box(-0.51, 0.51, 0.26, 0.53, 0.65, 2.0, cloth(c), { solid: false });
    d.box(-0.34, 0.34, 0.5, 0.6, 0.1, 0.48, cloth(0xe9e4d6), { solid: false });
  },
  wardrobe(d, wd) {
    d.box(-0.6, 0.6, 0, 2, 0, 0.58, wd);
    for (const s of [-0.58, 0.01])
      d.box(s, s + 0.57, 0.08, 1.94, 0.58, 0.6, wd, { solid: false, shade: false });
    for (const s of [-0.06, 0.04])
      d.box(s, s + 0.02, 0.95, 1.1, 0.6, 0.63, metal(0x8a6a35), { solid: false, shade: false });
  },
  table(d, w, l, h, wd) {
    d.box(-w / 2, w / 2, h - 0.04, h, 0, l, wd);
    for (const x of [-w / 2 + 0.04, w / 2 - 0.1])
      for (const z of [0.04, l - 0.1])
        d.box(x, x + 0.06, 0, h - 0.04, z, z + 0.06, wd, { solid: false, skip: 'yY' });
  },
  radiator(d) {
    for (let i = 0; i < 9; i++)
      d.box(-0.5 + i * 0.112, -0.42 + i * 0.112, 0.12, 0.72, 0.05, 0.15, metal(0xcfc9b5), {
        solid: false,
        shade: i % 3 === 0,
      });
    d.box(-0.5, 0.5, 0.1, 0.72, 0.02, 0.14, metal(0xb5af9c), { shade: false });
  },
  locker(d, c) {
    for (let i = 0; i < 3; i++) {
      d.box(-0.45 + i * 0.3, -0.16 + i * 0.3, 0.08, 1.85, 0, 0.45, metal(c));
      d.box(-0.36 + i * 0.3, -0.25 + i * 0.3, 1.5, 1.7, 0.45, 0.455, metal(0x1d2223), {
        solid: false,
        shade: false,
      });
    }
  },
  crate(d, s, c = 0x9b7a4e) {
    d.box(-s / 2, s / 2, 0, s * 0.85, 0, s, wood(c));
  },
  clock(d) {
    d.tube('z', 0, 2.25, 0, 0.05, 0.22, paint(0xf1ecdc), { n: 16, caps: false });
    d.box(-0.155, 0.155, 2.095, 2.405, 0.045, 0.056, paint(0xf1ecdc), { solid: false, shade: false });
    d.box(-0.01, 0.01, 2.25, 2.39, 0.056, 0.062, paint(0x151515), { solid: false, shade: false });
    d.box(0, 0.1, 2.24, 2.26, 0.056, 0.062, paint(0x151515), { solid: false, shade: false });
  },
  picture(d, w, h) {
    d.box(-w / 2, w / 2, 1.35, 1.35 + h, 0, 0.03, wood(0x3a2515), { solid: false, shade: false });
    d.box(
      -w / 2 + 0.05,
      w / 2 - 0.05,
      1.4,
      1.3 + h,
      0.03,
      0.034,
      S(M.CONCRETE, d.r.of([0x6c7f73, 0x8a6a4a, 0x4d5f78, 0x9a8f70]), 2),
      { solid: false, shade: false },
    );
  },
  fern(d) {
    d.tube('y', 0, 0, 0.25, 0.32, 0.2, S(M.PLASTER, 0x9a5a3c), { solid: true });
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        r = 0.1 + 0.12 * d.r(),
        h = 0.5 + 0.55 * d.r(),
        x = Math.cos(a) * r,
        z = 0.25 + Math.sin(a) * r;
      d.box(x - 0.035, x + 0.035, 0.3, h, z - 0.012, z + 0.012, cloth(0x3f6b3a), {
        solid: false,
        shade: false,
      });
      d.box(x - 0.1, x + 0.1, h, h + 0.12, z - 0.07, z + 0.07, cloth(i % 2 ? 0x4b7a42 : 0x386035), {
        solid: false,
      });
    }
  },
  tent(d, c) {
    const s = cloth(c),
      side = (k, n) => {
        const p = (x, y, z) => d.point(x, y, z),
          o = p(k * 1.15, 0, 0),
          u = p(0, 1.62, 0).map((v, i) => v - o[i]),
          v = p(k * 1.15, 0, 2.3).map((q, i) => q - o[i]),
          m = p(k * 0.82 * n, 0.58 * n, 0),
          z = p(0, 0, 0);
        d.face(
          o,
          u,
          v,
          m.map((q, i) => q - z[i]),
          { ...s, round: true },
        );
      };
    for (const k of [-1, 1]) {
      side(k, 1);
      side(k, -1);
    } // cloth over a pole, open at both ends
    for (let i = 0; i < 5; i++) {
      const w = 1.05 - i * 0.21,
        y = i * 0.31;
      for (const k of [-1, 1]) {
        const a = d.point(k * w - 0.05, y, 0.03),
          b = d.point(k * w + 0.05, y + 0.27, 2.27),
          lo = a.map((v, j) => Math.min(v, b[j])),
          hi = a.map((v, j) => Math.max(v, b[j]));
        d.blocks.push(...lo, ...hi);
        if (i < 3) d.wallOff(lo, hi);
      }
    }
    for (const z of [0.02, 2.24])
      d.box(-0.02, 0.02, 0, 1.7, z, z + 0.04, wood(0x6b4526), { solid: false, shade: false });
    d.box(-0.42, 0.42, 0, 0.1, 0.2, 2.1, cloth(0x6b5a3f), { solid: false });
    d.box(-0.3, 0.3, 0.1, 0.2, 1.65, 2.0, cloth(0xd9d3c3), { solid: false });
    d.box(-0.44, 0.44, 0.06, 0.15, 0.2, 1.4, cloth(0x4b5f6b), { solid: false });
  },
};

for (const [k, f] of Object.entries(F)) F[k] = (d, ...a) => d.item(k, () => f(d, ...a)); // each is one thing, which can be taken apart

// ---------------------------------------------------------------- the rooms
const mid = (d, L, x0, x1, z0, z1, h, o) => {
  d.zone(x0, x1, z0, z1, 0, h, { floor: L.floor, ceil: L.ceil, wall: bands(L), ...o });
  return d.zones[d.zones.length - 1];
};
const rect = (d, L, w, l, h, o) => mid(d, L, -w / 2, w / 2, -l / 2, l / 2, h, o);
const wallThings = (d, L, e, n) => {
  for (let i = 0; i < n; i++) {
    const k = d.r();
    if (k < 0.25) d.against(e, 0.5, 0.65, () => F.cabinet(d, L));
    else if (k < 0.45) d.against(e, 1.05, 0.2, () => F.radiator(d));
    else if (k < 0.62) d.against(e, 0.9, 0.1, () => F.picture(d, 0.8, 0.6));
    else if (k < 0.8) d.against(e, 0.6, 0.55, () => F.fern(d));
    else d.against(e, 0.5, 0.55, () => F.chair(d, L.dado, L.wood));
  }
};
const PASS = 1.25; // room to walk between things

const DRAW = {
  corridor(d, L, n, rec) {
    const r = d.r,
      W = 2.3 + r() * 0.9,
      l = Math.max(rec.oddity === 'loop' ? 15 : 8, 4 + (n - 2) * 2.6, 7 + r() * 15),
      h = L.h - 0.05 + r() * 0.2,
      e = rect(d, L, W, l, h),
      T = L.theme;
    d.look.long = true;
    const side = [];
    for (let z = -l / 2 + 2.2; z <= l / 2 - 2.2; z += 1.3) side.push([W / 2, z, 1], [-W / 2, z, 3]);
    d.choose(
      n,
      [
        [0, -l / 2, 2],
        [0, l / 2, 0],
      ],
      side,
    );
    const k = Math.max(2, Math.round(l / 3.4));
    for (let i = 0; i < k; i++) {
      const z = -l / 2 + ((i + 0.5) * l) / k;
      if (T === 'lodgings') d.at(i % 2 ? W / 2 : -W / 2, 0, z, i % 2 ? 3 : 1, () => sconce(d, L, 1.4));
      else if (T === 'halls') pendant(d, L, 0, h, h - 0.75, z, 0.3);
      else panel(d, L, 0, h, z, T === 'works' ? 0.22 : 0.6, 1.2, T === 'works' ? 2.2 : 1);
    }
    for (let i = 1; i < k; i++) {
      const z = -l / 2 + (i * l) / k;
      if (T !== 'offices')
        d.box(-W / 2, W / 2, h - 0.16, h, z - 0.1, z + 0.1, T === 'works' ? L.ceil : L.wood, {
          solid: false,
          skip: 'xXY',
        });
    }
    if (T === 'works' || (T === 'bathhouse' && r() < 0.5))
      for (let i = 0; i < 3; i++)
        d.tube(
          'z',
          -W / 2 + 0.16 + i * 0.2,
          h - 0.32,
          -l / 2,
          l,
          0.045 + 0.03 * i,
          metal([0x8a4a2c, 0x7b868a, 0x5a6a55][i]),
          { n: 8, caps: false },
        );
    for (let i = 0; i < l / 5; i++)
      if (r() < 0.6) d.against(e, 1, 0.12, () => (r() < 0.5 ? F.picture(d, 0.7, 0.5) : F.radiator(d)));
    if (r() < 0.3) d.against(e, 0.5, 0.5, () => F.chair(d, L.dado, L.wood));
  },
  corner(d, L, n, rec) {
    // from door 0 to door 1 it always turns left
    const r = d.r,
      W = 2.6,
      a = rec.oddity ? 5.4 : 4.5 + r() * 6,
      b = rec.oddity ? 5.4 : 4.5 + r() * 6,
      h = L.h;
    mid(d, L, -W / 2, W / 2, 0, a, h);
    mid(d, L, W / 2, b, a - W, a, h);
    d.choose(
      n,
      [
        [0, 0, 2],
        [b, a - W / 2, 1],
      ],
      [
        [-W / 2, a - 2.3, 3],
        [0.6, a, 0],
        [b - 2.2, a, 0],
      ],
    );
    if (L.theme === 'lodgings') {
      d.at(-W / 2, 0, a * 0.35, 1, () => sconce(d, L, 1.8));
      d.at(b * 0.75, 0, a - W, 0, () => sconce(d, L, 1.8));
    } else {
      panel(d, L, 0, h, a * 0.42, 0.6, 1.2);
      panel(d, L, b * 0.62, h, a - W / 2, 1.2, 0.6);
    }
    if (d.fits(-W / 2 + 0.05, -W / 2 + 0.6, a - 0.6, a - 0.05))
      d.at(-W / 2 + 0.32, 0, a - 0.55, 0, () => F.fern(d));
  },
  junction(d, L, n) {
    const r = d.r,
      W = 2.8,
      a = 4 + r() * 3.5,
      h = L.h + 0.2;
    mid(d, L, -W / 2, W / 2, -a, a, h);
    mid(d, L, W / 2, a, -W / 2, W / 2, h);
    if (n > 3) mid(d, L, -a, -W / 2, -W / 2, W / 2, h);
    d.choose(
      n,
      [
        [0, a, 0],
        [0, -a, 2],
        [a, 0, 1],
        [-a, 0, 3],
      ],
      [],
    );
    panel(d, L, 0, h, 0, 1.2, 1.2, 0.9);
    for (const [x, z] of [[0, a * 0.68], [0, -a * 0.68], [a * 0.68, 0], ...(n > 3 ? [[-a * 0.68, 0]] : [])])
      panel(d, L, x, h, z, 0.6, 0.6, 1.2);
    if (n < 4) d.at(-W / 2, 0, 0, 1, () => (r() < 0.5 ? F.clock(d) : F.picture(d, 1.1, 0.8)));
  },
  stairs(d, L, n) {
    // down one storey and back under where you came in
    const W = 2.2,
      g = 0.12,
      drop = 1.7,
      N = 10,
      t = 0.29,
      z0 = 2.1,
      z1 = z0 + N * t,
      z2 = z1 + 2.1,
      top = 2.9,
      w = {
        floor: S(M.LINO, 0x7d7a6e),
        ceil: L.ceil,
        run: 1,
        wall: plain(L.up),
        riser: plain(S(M.CONCRETE, 0x8b8778)),
      },
      tread = S(M.CONCRETE, 0x99958a);
    d.zone(-W - g, -g, 0, z0, 0, top, w);
    d.zone(-W - g, W + g, z1, z2, -drop, top, w);
    d.zone(g, W + g, 0, z0, -2 * drop, top, w);
    for (let i = 0; i < N; i++) {
      d.zone(-W - g, -g, z0 + i * t, z0 + (i + 1) * t, (-(i + 1) * drop) / N, top, {
        ...w,
        floor: tread,
        base: -drop,
      });
      d.zone(g, W + g, z1 - (i + 1) * t, z1 - i * t, -drop - ((i + 1) * drop) / N, top, {
        ...w,
        floor: tread,
        base: -2 * drop,
      });
    }
    d.zone(-g, g, 0, z1, 0.95, top, { ...w, floor: L.wood, riser: plain(L.low) });
    d.choose(
      n,
      [
        [-W / 2 - g, 0, 2, 0],
        [W / 2 + g, 0, 2, -2 * drop],
      ],
      [
        [0, z2, 0, -drop],
        [W + g, z2 - 1.05, 1, -drop],
        [-W - g, z2 - 1.05, 3, -drop],
      ],
    );
    panel(d, L, -W / 2 - g, top, 1.4, 0.6, 1.2, 0.9);
    panel(d, L, W / 2 + g, top, 1.4, 0.6, 1.2, 1.4);
    panel(d, L, 0, top, z2 - 1.05, 1.2, 0.6, 1.4);
  },
  well(d, L, n) {
    // three flights round an open middle
    const a = 3.9,
      b = 1.85,
      N = 10,
      h = 1.7,
      D = 3 * h,
      t = (2 * b) / N,
      top = 3.1,
      w = {
        floor: S(M.LINO, 0x7d7a6e),
        ceil: L.ceil,
        run: 1,
        wall: plain(L.up),
        riser: plain(S(M.CONCRETE, 0x8b8778)),
      },
      tread = S(M.CONCRETE, 0x99958a),
      rail = L.wood;
    d.zone(-b, b, -a, b, -D, top, w);
    d.zone(-a, -b, -a, -b, 0, top, w);
    d.zone(-a, -b, b, a, -h, top, w);
    d.zone(b, a, b, a, -2 * h, top, w);
    d.zone(b, a, -a, -b, -D, top, w);
    for (let i = 0; i < N; i++) {
      const y = (-(i + 1) * h) / N;
      d.zone(-a, -b, -b + i * t, -b + (i + 1) * t, y, top, { ...w, floor: tread });
      d.zone(-b + i * t, -b + (i + 1) * t, b, a, y - h, top, { ...w, floor: tread });
      d.zone(b, a, b - (i + 1) * t, b - i * t, y - 2 * h, top, { ...w, floor: tread });
    }
    for (let i = 0; i < N; i++) {
      const y = (-(i + 1) * h) / N;
      d.box(-b, -b + 0.08, y - 0.2, y + 1, -b + i * t, -b + (i + 1) * t, rail);
      d.box(-b + i * t, -b + (i + 1) * t, y - h - 0.2, y - h + 1, b - 0.08, b, rail);
      if (i < 6) d.box(b - 0.08, b, y - 2 * h - 0.2, y - 2 * h + 1, b - (i + 1) * t, b - i * t, rail);
    }
    d.box(-b, -b + 0.08, -0.2, 1, -a, -b, rail);
    const c = -(a + b) / 2;
    d.choose(
      n,
      [
        [c, -a, 2, 0],
        [-c, -a, 2, -D],
        [c, a, 0, -h],
        [-c, a, 0, -2 * h],
      ],
      [],
    );
    for (const [x, z, y] of [
      [-0.5, 0.3, 1.2],
      [0.4, -0.4, -0.6],
      [0, 0.5, -2.6],
    ])
      pendant(d, L, x, top, y, z, 0.7);
    panel(d, L, c, top, c, 0.6, 0.6, 1.5);
    panel(d, L, -c, top, c, 0.6, 0.6, 2.5);
    panel(d, L, 0, top, -c, 1.2, 0.6, 1.5);
  },
  office(d, L, n) {
    const r = d.r,
      W = 8 + r() * 7,
      l = 7 + r() * 6,
      h = L.h,
      e = rect(d, L, W, l, h);
    d.choose(n, [], d.around(e.x0, e.x1, e.z0, e.z1));
    ceilingGrid(d, L, e, 3);
    if (W > 11)
      for (const s of [-1, 1])
        if (d.fits((s * W) / 5 - 0.25, (s * W) / 5 + 0.25, -0.25, 0.25))
          d.box((s * W) / 5 - 0.22, (s * W) / 5 + 0.22, 0, h, -0.22, 0.22, L.up, { skip: 'yY' });
    const cx = 1.6 + PASS,
      cz = 2.7 + 0.4;
    for (let x = e.x0 + 1.9; x < e.x1 - 1.6; x += cx)
      for (let z = e.z0 + 1.2; z < e.z1 - 2.6; z += cz)
        if (r() < 0.95 && d.fits(x - 0.8, x + 0.8, z, z + 1.45, 0.05)) {
          d.at(x, 0, z, 0, () => F.desk(d, L));
          if (r() < 0.85)
            d.at(x + 0.1 + (r() - 0.5) * 0.3, 0, z + 1.42, 2, () => F.chair(d, L.dado, metal(IRON)));
          if (r() < 0.4) d.box(x - 0.8, x + 0.8, 0, 1.35, z - 0.06, z - 0.01, cloth(L.dado));
        }
    for (let i = 0; i < 3; i++)
      d.against(e, 1.6, 1.45, () => {
        F.desk(d, L);
        d.at(...d.point(0.1, 0, 1.42), (d.T.q + 2) % 4, () => F.chair(d, L.dado, metal(IRON)));
      });
    wallThings(d, L, e, 6);
    d.against(e, 0.6, 0.1, () => F.clock(d));
  },
  waiting(d, L, n) {
    const r = d.r,
      W = 7 + r() * 4,
      l = 6.5 + r() * 4,
      h = L.h + 0.1,
      e = rect(d, L, W, l, h);
    d.choose(n, [], d.around(e.x0, e.x1, e.z0, e.z1));
    ceilingGrid(d, L, e, 3.2);
    d.against(e, 2.6, 0.9, () => {
      d.box(-1.3, 1.3, 0, 1.02, 0.45, 0.85, L.wood);
      d.box(-1.3, 1.3, 1.02, 1.07, 0.38, 0.92, L.low, { solid: false });
      d.box(-1.3, 1.3, 1.07, 2.1, 0.5, 0.52, S(M.PLASTER, 0x24302d), { shade: false });
    });
    const m = 3 + r.int(0, 2);
    for (const s of [-1, 1])
      if (d.fits(-m * 0.29, m * 0.29, s < 0 ? -1.0 : 0.02, s < 0 ? -0.02 : 1.0, 0))
        for (let i = 0; i < m; i++)
          d.at((i - (m - 1) / 2) * 0.56, 0, s * 0.04, s < 0 ? 2 : 0, () =>
            d.item('chair', () => {
              F.chair(d, L.dado, metal(IRON));
              const p = d.point(0, 0, 0.25);
              d.solids.push(...post({ point: () => p }, 0, 0));
            }),
          );
    if (d.fits(-0.6, 0.6, 1.9, 2.5, 0.3)) d.at(0, 0, 1.9, 0, () => F.table(d, 1.1, 0.55, 0.42, L.wood));
    d.against(e, 0.6, 0.55, () => F.fern(d));
    d.against(e, 0.6, 0.1, () => F.clock(d));
    wallThings(d, L, e, 3);
  },
  archive(d, L, n) {
    const r = d.r,
      W = 8 + r() * 7,
      l = 7.5 + r() * 6,
      h = L.theme === 'halls' ? 4.2 : 3,
      e = rect(d, L, W, l, h);
    d.choose(n, [], d.around(e.x0, e.x1, e.z0, e.z1));
    const wd = L.theme === 'offices' ? metal(0x7b8480) : L.wood,
      H = h > 4 ? 3 : 2.2;
    for (let x = e.x0 + 2.2; x < e.x1 - 1.6; x += 0.72 + PASS)
      for (let z = e.z0 + 1.9; z < e.z1 - 1.8; z += 1.62)
        if (r() < 0.93 && d.fits(x, x + 0.7, z, z + 1.6, 0)) {
          d.at(x + 0.35, 0, z + 0.8, 1, () => F.shelf(d, 1.6, H, 0.85, wd));
          d.at(x + 0.35, 0, z + 0.8, 3, () => F.shelf(d, 1.6, H, 0.85, wd));
        }
    if (h > 4)
      for (let x = e.x0 + 1.4; x < e.x1; x += 3.6)
        for (let z = e.z0 + 1.8; z < e.z1; z += 3.6) pendant(d, L, x, h, 3.3, z, 0.8);
    else ceilingGrid(d, L, e, 2.9, 0.3, 1.2, 1.5);
    d.against(e, 1.6, 0.9, () => {
      F.desk(d, L);
    });
    for (let i = 0; i < 4; i++) d.against(e, 1.6, 0.36, () => F.shelf(d, 1.6, H, 0.7, wd));
  },
  sitting(d, L, n) {
    const r = d.r,
      W = 5.6 + r() * 2.4,
      l = 5.2 + r() * 2.2,
      h = L.h + 0.1,
      e = rect(d, L, W, l, h, { floor: r() < 0.5 ? S(M.PARQUET, 0xa8743f) : L.floor });
    d.choose(n, [], d.around(e.x0, e.x1, e.z0, e.z1, 0, 1.8));
    const c = r.of([0x7a3b2e, 0x4f6048, 0x8f7434, 0x3f5470, 0x6e4760]);
    d.box(-1.2, 1.2, 0, 0.014, -0.9, 0.9, S(M.PAPER, r.of([0x8a3a30, 0x37506a, 0x7a6a3a]), 0.7), {
      solid: false,
      shade: false,
    });
    d.against(e, 2.05, 0.9, () => F.sofa(d, c), 0.05, 30);
    for (let i = 0; i < 2; i++) d.against(e, 0.9, 0.85, () => F.armchair(d, c), 0.05);
    if (d.fits(-0.55, 0.55, -0.3, 0.3)) d.at(0, 0, -0.27, 0, () => F.table(d, 1, 0.55, 0.4, L.wood));
    d.against(e, 0.5, 0.5, () => floorLamp(d, L, 0, 0.25, L.dead ? 0 : 1.5));
    d.against(e, 0.5, 0.5, () => floorLamp(d, L, 0, 0.25, L.dead ? 0 : 1.2));
    d.against(e, 1.3, 0.36, () => F.shelf(d, 1.2, 1.9, 0.7, L.wood));
    d.against(e, 1, 0.6, () =>
      d.item('television', () => {
        F.table(d, 0.8, 0.45, 0.5, L.wood);
        d.box(-0.32, 0.32, 0.5, 1, 0.03, 0.42, wood(0x5b3820));
        d.box(-0.26, 0.14, 0.56, 0.94, 0.42, 0.43, paint(0x1a2422), { solid: false, shade: false });
      }),
    );
    for (let i = 0; i < 3; i++) d.against(e, 0.9, 0.06, () => F.picture(d, 0.75, 0.55));
    pendant(d, L, 0, h, h - 0.7, 0, 0.5, 0x7a5a34);
  },
  bedroom(d, L, n) {
    const r = d.r,
      W = 4.4 + r() * 1.6,
      l = 4.6 + r() * 1.4,
      h = L.h,
      e = rect(d, L, W, l, h);
    d.choose(n, [], d.around(e.x0, e.x1, e.z0, e.z1, 0, 1));
    const c = r.of([0x7a3b2e, 0x4f6048, 0x37506a, 0x8f7434]);
    d.against(e, 1.1, 2.05, () => F.bed(d, c, L.wood), 0.05, 30);
    d.against(e, 1.25, 0.65, () => F.wardrobe(d, L.wood));
    d.against(e, 0.5, 0.45, () =>
      d.item('nightstand', () => {
        d.box(-0.2, 0.2, 0, 0.5, 0.02, 0.4, L.wood);
        d.box(-0.08, 0.08, 0.62, 0.8, 0.12, 0.28, G([1, 0.7, 0.4], L.dead ? 0.05 : 0.8), { solid: false });
        d.box(-0.02, 0.02, 0.5, 0.62, 0.18, 0.22, metal(0x6a5030), { solid: false });
        d.light(
          0,
          0.72,
          0.36,
          [0.05, 0.05, 0.05],
          null,
          [1, 0.68, 0.36].map(v => v * 2),
        );
      }),
    );
    d.against(e, 0.5, 0.5, () => F.chair(d, c, L.wood));
    d.against(e, 0.9, 0.06, () => F.picture(d, 0.7, 0.5));
    pendant(d, L, 0, h, h - 0.5, 0, 0.35, 0x7a5a34);
  },
  washroom(d, L, n) {
    const r = d.r,
      W = 4.6 + r() * 2,
      l = 5 + r() * 2,
      h = 2.85,
      white = S(M.TILE, 0xdfe2da),
      e = rect(d, L, W, l, h, {
        floor: S(M.TILE, 0x8f9a94, 1),
        wall: [
          { to: 1.5, ...S(M.TILE, L.dado) },
          { to: 99, ...white },
        ],
      });
    d.choose(n, [], d.around(e.x0, e.x1, e.z0, e.z1, 0, 1.2));
    const por = S(M.TERRAZZO, 0xf2f2ec);
    for (let i = 0; i < 3; i++)
      d.against(
        e,
        1.0,
        1.5,
        () => {
          d.box(-0.5, -0.46, 0.15, 2, 0, 1.5, metal(L.dado));
          d.box(0.46, 0.5, 0.15, 2, 0, 1.5, metal(L.dado));
          d.box(-0.18, 0.18, 0, 0.4, 0.25, 0.7, por);
          d.box(-0.22, 0.22, 0.4, 0.85, 0.02, 0.22, por);
        },
        0,
        24,
      );
    for (let i = 0; i < 3; i++)
      d.against(
        e,
        0.7,
        0.5,
        () => {
          d.box(-0.28, 0.28, 0.72, 0.88, 0, 0.45, por);
          d.box(-0.05, 0.05, 0, 0.72, 0.1, 0.2, por, { solid: false });
          d.box(-0.25, 0.25, 1.2, 1.85, 0, 0.015, S(M.PLASTER, 0x9fb0ae), { solid: false, shade: false });
          d.box(-0.015, 0.015, 0.88, 1.0, 0.05, 0.16, metal(STEEL), { solid: false, shade: false });
        },
        0,
        20,
      );
    ceilingGrid(d, L, e, 2.6, 0.2, 1.2, 1.6);
  },
  plant(d, L, n) {
    const r = d.r,
      W = 9 + r() * 6,
      l = 8 + r() * 6,
      h = 4.4 + r() * 1.6,
      e = rect(d, L, W, l, h);
    d.choose(n, [], d.around(e.x0, e.x1, e.z0, e.z1));
    const rust = r.of([0x8a4a2c, 0x5a6a55, 0x6f7a80]);
    for (let x = e.x0 + 3; x < e.x1 - 2.4; x += 2.3 + PASS)
      for (let z = e.z0 + 2.9; z < e.z1 - 2.6; z += 2.4 + PASS) {
        const k = r();
        if (k < 0.35 && d.fits(x - 1.05, x + 1.05, z - 1.05, z + 1.05)) {
          d.tube('y', x, 0, z, 2.7, 1, metal(rust), { n: 16, solid: true });
          d.tube('y', x, 0.5, z, 0.08, 1.04, metal(IRON), { n: 16, caps: false });
          d.tube('y', x, 2.0, z, 0.08, 1.04, metal(IRON), { n: 16, caps: false });
          d.tube('y', x, 2.7, z, h - 2.7, 0.18, metal(0x9a9a90));
        } else if (k < 0.75 && d.fits(x - 0.8, x + 0.8, z - 1.2, z + 1.2)) {
          d.box(x - 0.8, x + 0.8, 0, 0.2, z - 1.2, z + 1.2, L.floor);
          d.tube('z', x, 0.95, z - 1, 2, 0.6, metal(L.dado), { n: 14, solid: true, caps: false });
          d.box(x - 0.42, x + 0.42, 0.53, 1.37, z - 1.02, z + 1.02, metal(L.dado), {
            solid: false,
            skip: 'xXyY',
          });
          d.tube('y', x, 1.5, z + 0.4, h - 1.5, 0.12, metal(rust));
          d.box(x - 0.2, x + 0.2, 1.5, 1.8, z - 0.5, z - 0.2, metal(IRON), { solid: false });
        }
      }
    for (let i = 0; i < 5; i++) {
      const y = h - 0.4 - i * 0.24,
        a = 0.06 + r() * 0.13;
      if (i % 2)
        d.tube('x', e.x0, y, e.z0 + 0.4 + r() * (l - 0.8), W, a, metal(r.of([rust, 0x7b868a, 0x9a8a5a])), {
          n: 8,
          caps: false,
        });
      else
        d.tube('z', e.x0 + 0.4 + r() * (W - 0.8), y, e.z0, l, a, metal(r.of([rust, 0x7b868a, L.dado])), {
          n: 8,
          caps: false,
        });
    }
    const nx = Math.round(W / 4.5),
      nz = Math.round(l / 4.5);
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++)
        pendant(d, L, e.x0 + ((i + 0.5) * W) / nx, h, h - 1.1, e.z0 + ((j + 0.5) * l) / nz, 1.7);
    d.against(e, 1.3, 0.4, () =>
      d.item('switchboard', () => {
        d.box(-0.6, 0.6, 0.5, 2, 0, 0.3, metal(0x5f6a62));
        for (let i = 0; i < 6; i++)
          d.box(
            -0.5 + i * 0.17,
            -0.4 + i * 0.17,
            1.6,
            1.7,
            0.3,
            0.32,
            G(i % 3 ? [0.1, 0.5, 0.2] : [0.9, 0.15, 0.05], L.dead ? 0.02 : 1),
            { solid: false },
          );
      }),
    );
    d.against(e, 1, 0.5, () => F.locker(d, L.dado));
  },
  store(d, L, n) {
    const r = d.r,
      W = 9 + r() * 7,
      l = 9 + r() * 7,
      h = 4 + r() * 1.5,
      e = rect(d, L, W, l, h);
    d.choose(n, [], d.around(e.x0, e.x1, e.z0, e.z1));
    const orange = metal(r.of([0xb5532a, 0x3a5f86, 0x5f6a62])),
      beam = metal(0xc08a2e),
      box = () => paint(r.of([0xa9825a, 0xb8936a, 0x97744e, 0x8d8f86]));
    for (let x = e.x0 + 2.2; x < e.x1 - 2; x += 1.1 + PASS + 0.35)
      for (let z = e.z0 + 2; z < e.z1 - 2.5; z += 2.42)
        if (d.fits(x, x + 1.1, z, z + 2.4, 0)) {
          for (const [a, b] of [
            [0, 0],
            [1.02, 0],
            [0, 2.32],
            [1.02, 2.32],
          ])
            d.box(x + a, x + a + 0.08, 0, 3.1, z + b, z + b + 0.08, orange, { skip: 'yY' });
          for (const y of [0.12, 1.25, 2.4]) {
            d.box(x, x + 1.1, y, y + 0.09, z, z + 2.4, beam);
            for (let k = 0; k < 3; k++)
              if (r() < 0.72) {
                const w = 0.45 + r() * 0.3,
                  q = 0.35 + r() * 0.6;
                d.item('carton', () =>
                  d.box(
                    x + 0.14,
                    x + 0.96,
                    y + 0.09,
                    y + 0.09 + q,
                    z + 0.12 + k * 0.76,
                    z + 0.12 + k * 0.76 + w,
                    box(),
                    { solid: y < 1, skip: 'y' },
                  ),
                );
              }
          }
        }
    ceilingGrid(d, L, e, 3.8, 0.25, 1.5, 3);
    for (let i = 0; i < 4; i++)
      d.against(e, 1, 1, () =>
        d.item('crate', () => {
          F.crate(d, 0.9, 0x9b7a4e);
          if (r() < 0.6) d.box(-0.3, 0.3, 0.765, 1.3, 0.15, 0.7, box());
        }),
      );
  },
  baths(d, L, n) {
    const r = d.r,
      W = 10 + r() * 6,
      l = 10 + r() * 8,
      h = 4 + r() * 2.2,
      e = rect(d, L, W, l, h, {
        wall: [
          { to: 0.12, ...L.low },
          { to: 2.1, ...L.up },
          { to: 2.3, ...L.low },
          { to: 99, ...S(M.PLASTER, 0xdfe3da) },
        ],
      });
    d.choose(n, [], d.around(e.x0, e.x1, e.z0, e.z1));
    const deep = { ceil: L.ceil, wall: plain(L.up), riser: plain(L.low), floor: S(M.TILE, 0xb5d6cf) };
    for (let i = 0; i < 3; i++)
      d.zone(
        e.x0 + 2.3 + i * 0.4,
        e.x1 - 2.3 - i * 0.4,
        e.z0 + 2.3 + i * 0.4,
        e.z1 - 2.3 - i * 0.4,
        -(i + 1) * 0.38,
        h,
        deep,
      );
    d.keep(0, 0, W - 4.6, l - 4.6);
    d.box(
      e.x0 + 2.3,
      e.x1 - 2.3,
      -0.3,
      -0.24,
      e.z0 + 2.3,
      e.z1 - 2.3,
      { m: M.WATER, c: [0.12, 0.42, 0.42], s: 1 },
      { solid: false, shade: false, skip: 'xXyzZ' },
    );
    d.water = [-0.24, e.x0 + 2.3, e.x1 - 2.3, e.z0 + 2.3, e.z1 - 2.3];
    for (let z = e.z0 + 2.05; z < e.z1; z += (l - 4.1) / 3)
      for (const x of [e.x0 + 2.05, e.x1 - 2.05])
        if (h > 4.6) {
          if (d.fits(x - 0.2, x + 0.2, z - 0.2, z + 0.2))
            d.box(x - 0.2, x + 0.2, 0, h, z - 0.2, z + 0.2, L.low, { skip: 'yY' });
        }
    const nz = Math.round(l / 4);
    for (let j = 0; j < nz; j++) panel(d, L, 0, h, e.z0 + ((j + 0.5) * l) / nz, W * 0.45, 0.8, 1.1);
    for (let i = 0; i < 3; i++)
      d.against(e, 1.6, 0.45, () =>
        d.item('bench', () => {
          d.box(-0.8, 0.8, 0.4, 0.46, 0.03, 0.42, L.wood);
          for (const x of [-0.7, 0.6]) d.box(x, x + 0.1, 0, 0.4, 0.05, 0.4, L.low);
        }),
      );
  },
  hall(d, L, n) {
    const r = d.r,
      W = 13 + r() * 8,
      l = 15 + r() * 11,
      h = 6.5 + r() * 2.5,
      st = L.theme === 'works' ? L.floor : S(M.TERRAZZO, 0xa99f8c),
      e = rect(d, L, W, l, h, {
        floor: st,
        wall: [
          { to: 0.25, ...L.skirt },
          { to: 1.6, ...L.low },
          { to: 3.4, ...L.up },
          { to: 3.6, ...L.low },
          { to: 99, ...L.up },
        ],
      });
    d.choose(n, [], d.around(e.x0, e.x1, e.z0, e.z1, 0, 3));
    const cx = W / 2 - 2.8,
      m = Math.round(l / 4.4);
    for (let j = 0; j < m; j++)
      for (const s of [-1, 1]) {
        const z = e.z0 + ((j + 0.5) * l) / m;
        if (d.fits(s * cx - 0.4, s * cx + 0.4, z - 0.4, z + 0.4)) {
          d.box(s * cx - 0.4, s * cx + 0.4, 0, 0.5, z - 0.4, z + 0.4, L.low);
          d.tube('y', s * cx, 0.5, z, h - 0.5, 0.3, L.up, { n: 14, solid: true, caps: false });
          d.box(s * cx - 0.4, s * cx + 0.4, h - 0.4, h, z - 0.4, z + 0.4, L.low, { solid: false });
        }
      }
    for (let j = 0; j < m; j++) {
      const z = e.z0 + ((j + 0.5) * l) / m;
      panel(d, L, 0, h, z, W * 0.32, 1.1, 1.5);
      if (j)
        d.box(e.x0, e.x1, h - 0.45, h, z - l / m / 2 - 0.15, z - l / m / 2 + 0.15, L.up, {
          solid: false,
          skip: 'xXY',
        });
    }
    if (r() < 0.6) {
      if (d.fits(-1.6, 1.6, -1.6, 1.6)) {
        d.box(-1.6, 1.6, 0, 0.42, -1.6, 1.6, st);
        d.box(-1.2, 1.2, 0.42, 0.75, -1.2, 1.2, L.low);
        d.tube('y', 0, 0.75, 0, 1.8, 0.35, L.up, { solid: true });
        d.box(-0.5, 0.5, 2.55, 2.75, -0.5, 0.5, L.low);
      }
    }
    for (let i = 0; i < 6; i++)
      d.against(e, 1.9, 0.5, () =>
        d.item('bench', () => {
          d.box(-0.9, 0.9, 0.38, 0.46, 0.04, 0.46, L.wood);
          for (const x of [-0.8, 0.7]) d.box(x, x + 0.1, 0, 0.38, 0.06, 0.44, L.wood);
        }),
      );
  },
  // Where everyone starts: the one place people have made their own.
  landing(d, L) {
    const r = d.r,
      a = 8.5,
      h = 6.6,
      green = S(M.PLASTER, 0x2f6f5e),
      e = rect(d, L, 2 * a, 2 * a, h, {
        floor: S(M.TERRAZZO, 0xb3a78f),
        wall: [
          { to: 0.2, ...L.skirt },
          { to: 1.5, ...green },
          { to: 3.1, ...S(M.PLASTER, CREAM) },
          { to: 3.25, ...green },
          { to: 99, ...S(M.PLASTER, CREAM) },
        ],
        ceil: S(M.PLASTER, 0xd8d0bb),
      });
    L = { ...L, light: [1, 0.86, 0.64] };
    const g = 1.7;
    d.choose(
      8,
      [
        [-g, -a, 2],
        [g, -a, 2],
        [a, -g, 1],
        [a, g, 1],
        [g, a, 0],
        [-g, a, 0],
        [-a, g, 3],
        [-a, -g, 3],
      ],
      [],
    );
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        const X = x * 5.2,
          Z = z * 5.2;
        d.fits(X - 0.5, X + 0.5, Z - 0.5, Z + 0.5);
        d.box(X - 0.45, X + 0.45, 0, 0.6, Z - 0.45, Z + 0.45, green);
        d.tube('y', X, 0.6, Z, h - 0.6, 0.34, S(M.PLASTER, CREAM), { n: 16, solid: true, caps: false });
        d.box(X - 0.45, X + 0.45, h - 0.4, h, Z - 0.45, Z + 0.45, green, { solid: false });
      }
    panel(d, L, 0, h, 0, 5, 5, 0.34);
    for (const s of [-1, 1]) {
      panel(d, L, s * 6.8, h, 0, 1, 8, 0.55);
    }
    const tent = (x, z, q, c) => {
      d.fits(...(q % 2 ? [x - 1.3, x + 1.3, z - 1.3, z + 1.3] : [x - 1.3, x + 1.3, z - 1.3, z + 1.3]));
      d.at(x - [0, 1.15, 0, -1.15][q], 0, z - [1.15, 0, -1.15, 0][q], q, () => F.tent(d, c));
    };
    tent(-6.6, -6.6, 0, 0xb0562f);
    tent(6.7, 6.6, 2, 0x3f6f78);
    tent(-6.7, 6.5, 1, 0xa8893a);
    d.at(0, 0, -0.65, 0, () => {
      F.table(d, 2.4, 1.3, 0.78, wood(0x8a5f38));
      d.box(-1, 0.3, 0.78, 0.785, 0.15, 1.1, paint(0xe8dfc4), { solid: false, shade: false });
      d.box(0.45, 0.95, 0.78, 0.784, 0.3, 0.9, paint(0xd3c79f), { solid: false, shade: false });
      d.box(0.8, 0.95, 0.78, 1.02, 0.1, 0.25, metal(0x2f3b38), { solid: false });
      d.box(0.82, 0.93, 1.02, 1.14, 0.12, 0.23, G([1, 0.7, 0.36]), { solid: false });
      d.light(
        0.87,
        1.2,
        0.18,
        [0.05, 0.05, 0.05],
        null,
        [1, 0.66, 0.34].map(v => v * 2.6),
      );
    });
    d.fits(-1.2, 1.2, -0.7, 0.7);
    for (const [x, z, q] of [
      [-0.7, 1.35, 2],
      [0.6, 1.3, 2],
      [0.1, -1.4, 0],
    ])
      d.at(x, 0, z, q, () => F.chair(d, 0x9c4a2c, wood(0x6b4526)));
    for (const [x, z, s] of [
      [6.9, -6.9, 1],
      [5.9, -7.2, 0.8],
      [7.1, -5.9, 0.7],
    ])
      d.at(x, 0, z - s / 2, 0, () => F.crate(d, s));
    d.box(6.6, 7.1, 0.85, 1.25, -7.1, -6.6, paint(0xb8936a));
    for (const [x, z] of [
      [-4.9, -7.4],
      [5, 7.3],
      [-7.3, 4.6],
    ]) {
      d.box(x - 0.11, x + 0.11, 0, 0.3, z - 0.11, z + 0.11, metal(0x2f3b38), { solid: false });
      d.box(x - 0.08, x + 0.08, 0.05, 0.25, z - 0.115, z + 0.115, G([1, 0.7, 0.36]), { solid: false });
      d.light(
        x,
        0.45,
        z,
        [0.05, 0.05, 0.05],
        null,
        [1, 0.64, 0.32].map(v => v * 1.6),
      );
    }
    for (const q of [0, 2])
      d.at(0, 1.55, q ? a : -a, q, () => {
        d.tube('z', 0, 2.25, 0, 0.05, 0.62, paint(0xf1ecdc), { n: 24, caps: false });
        d.box(-0.44, 0.44, 1.81, 2.69, 0.04, 0.056, paint(0xf1ecdc), { solid: false, shade: false });
        d.box(-0.02, 0.02, 2.25, 2.62, 0.056, 0.07, paint(0x151515), { solid: false, shade: false });
        d.box(0, 0.28, 2.23, 2.27, 0.056, 0.07, paint(0x151515), { solid: false, shade: false });
      });
  },
};

// ---------------------------------------------------------------- what people build. All of it shares one cloth and one timber, so that it is
// known at a glance from what was here before. Each stands with its back at z 0 and faces +z.
const CANVAS = cloth(0xb0562f),
  TIMBER = wood(0x9b7446),
  STRAP = metal(0x3f474a);
export const THINGS = {
  lamp(d, L) {
    floorLamp(d, L, 0, 0.2, 1.9);
  },
  sign(d) {
    d.box(-0.46, 0.46, -0.19, 0.19, 0, 0.03, TIMBER, { solid: false, shade: false, skip: 'z' });
  },
  crate(d) {
    d.box(-0.4, 0.4, 0.04, 0.66, 0, 0.8, TIMBER);
    d.box(-0.42, 0.42, 0.66, 0.7, -0.02, 0.82, TIMBER, { solid: false });
    for (const x of [-0.3, 0.22])
      d.box(x, x + 0.08, 0, 0.71, -0.03, 0.83, STRAP, { solid: false, shade: false });
  },
  bed(d) {
    F.bed(d, 0xb0562f, TIMBER);
  },
  screen(d) {
    for (const x of [-0.65, -0.03, 0.59])
      d.box(x, x + 0.06, 0, 2, 0.17, 0.23, TIMBER, { solid: false, shade: false });
    for (const x of [-0.65, 0.59])
      d.box(x, x + 0.06, 0, 0.06, 0, 0.4, TIMBER, { solid: false, shade: false });
    d.box(-0.63, 0.63, 0.12, 1.94, 0.185, 0.215, CANVAS);
    d.box(-0.65, 0.65, 1.94, 2, 0.17, 0.23, TIMBER, { solid: false, shade: false });
  },
  table(d) {
    F.table(d, 1.2, 0.7, 0.75, TIMBER);
  },
  chair(d) {
    F.chair(d, 0xb0562f, TIMBER);
  },
};
// One of them on its own, to carry about; and the face of a sign, where its words go.
export const piece = k => {
  const d = new Draft(dice(3));
  THINGS[k](d, { light: [1, 0.8, 0.6] });
  return d.quads;
};
export const words = () => [
  {
    o: [-0.43, -0.16, 0.034],
    u: [0.86, 0, 0],
    v: [0, 0.32, 0],
    n: [0, 0, 1],
    m: M.SIGN,
    c: [1, 1, 1],
    s: 1,
    uv: [0, 0, 1, 1],
  },
];
// What is fitted to a doorway, seen from inside the room: z grows outward, and the wall is at -DOOR.deep.
function fittings(d, f, braced) {
  const w = DOOR.w / 2,
    z = -DOOR.deep - 0.035,
    flat = { solid: false, shade: false };
  if (f.bar) {
    for (const [y, a, b] of [
      [0.32, 0.22, 0.14],
      [0.86, 0.12, 0.24],
      [1.42, 0.24, 0.12],
      [1.96, 0.15, 0.2],
    ])
      d.box(-w - a, w + b, y, y + 0.19, z - 0.045, z, TIMBER, { solid: false });
    for (const x of [-0.42, 0.3])
      d.box(x, x + 0.12, 0.05, 2.25, z - 0.085, z - 0.045, TIMBER, { solid: false });
  }
  if (f.lock) {
    d.box(w - 0.02, w + 0.13, 0.98, 1.2, z - 0.05, z, STRAP, flat);
    if (f.lock === 1) d.box(w - 0.42, w + 0.05, 1.06, 1.12, z - 0.075, z - 0.03, metal(0xb59a5a), flat);
  }
  if (f.wedge) d.box(-w + 0.04, -w + 0.16, 0, 0.09, z - 0.3, z - 0.06, CANVAS, flat);
  if (braced) {
    for (const s of [-1, 1]) {
      d.box(s < 0 ? -w - 0.16 : w, s < 0 ? -w : w + 0.16, 0, DOOR.h + 0.02, z - 0.05, z, STRAP, flat);
      for (const y of [0.3, 1.2, 2.05])
        d.box(
          s < 0 ? -w - 0.12 : w + 0.04,
          s < 0 ? -w - 0.04 : w + 0.12,
          y,
          y + 0.08,
          z - 0.075,
          z - 0.05,
          metal(0xb59a5a),
          flat,
        );
    }
    d.box(-w - 0.16, w + 0.16, DOOR.h - 0.02, DOOR.h + 0.09, z - 0.05, z, STRAP, flat);
  }
}

// The whole room, ready to be lit, drawn and walked in. beyond(i): the record of the room behind door i, asked only for open archways.
// change: what people did here, { gone: [[place, kind]], put: [{ k, x, y, z, q }], doors: { i: fittings } }.
export function build(rec, beyond, change) {
  const L = look(rec),
    r = dice(rec.seed),
    d = new Draft(r);
  d.look = L;
  DRAW[rec.kind](d, L, rec.doors.length, rec);
  if (L.dead) {
    for (const l of d.lights) l.rgb = l.rgb.map(v => v * 0.03);
    for (const q of d.quads) if (q.e) q.c = q.c.map(v => v * 0.03);
  }
  if (change) {
    d.own = d.items.length;
    d.without(change.gone.filter(([i, k]) => d.items[i]?.k === k).map(([i]) => i));
    for (const t of change.put)
      d.at(t.x, t.y, t.z, t.q, () => d.item(t.k, () => THINGS[t.k](d, { light: [1, 0.8, 0.6] }), { own: t }));
  }
  rec.doors.forEach((to, i) => {
    // plates by each door, and the light that comes through an archway
    const p = d.doors[i];
    d.at(p.x, p.y, p.z, p.q, () => {
      if (change?.doors[i] || to.braced) fittings(d, change?.doors[i] ?? {}, to.braced);
      const y = DOOR.h + 0.11,
        z = -DOOR.deep - 0.03,
        w = 0.3,
        h = 0.135,
        ox = (i % 2) * 0.5,
        oy = 1 - ((i >> 1) + 1) * 0.15;
      d.box(-w, w, y, y + 2 * h, z, -DOOR.deep, L.frame, { solid: false, shade: false, skip: 'zZ' });
      sign(d, [w, y, z - 0.004], [-2 * w, 0, 0], [0, 2 * h, 0], [ox, oy, 0.5, 0.15], 0, i + 1);
      sign(
        d,
        [-DOOR.w / 2 - 0.2, 1.1, z + 0.015],
        [-0.62, 0, 0],
        [0, 0.62, 0],
        [(i % 4) * 0.25, 0.2 - (i >> 2) * 0.2, 0.25, 0.2],
        1,
        0,
      );
      if (to.open && beyond)
        d.light(
          0,
          1.15,
          -DOOR.deep - 0.02,
          [DOOR.w / 2, 1, 0],
          p.q === 0 ? [0, 0, -1] : p.q === 1 ? [-1, 0, 0] : p.q === 2 ? [0, 0, 1] : [1, 0, 0],
          glow(beyond(i)).map(v => v * 0.6),
        );
    });
  });
  d.finish({ frame: L.frame, sill: S(M.METAL, 0x6d6a60) });
  const x = d.zones,
    size = [
      Math.min(...x.map(z => z.x0)),
      Math.max(...x.map(z => z.x1)),
      Math.min(...x.map(z => z.z0)),
      Math.max(...x.map(z => z.z1)),
    ],
    tall = Math.max(...x.map(z => z.y1)) - Math.min(...x.map(z => z.y0));
  return {
    items: d.items,
    keep: d.doors.map(o => [o.x - Math.sin(o.yaw) * 1.1, o.z - Math.cos(o.yaw) * 1.1, o.y]),
    shell: d.shell,
    quads: d.quads,
    solids: d.solids,
    blocks: d.blocks,
    lights: d.lights,
    doors: d.doors,
    zones: d.zones,
    edges: d.edges,
    size,
    tall,
    look: L,
    water: d.water,
    soft: L.floor.m === M.CARPET,
  };
}
function sign(d, o, u, v, uv, chalk, way) {
  const a = d.point(...o),
    p = d.point(o[0] + u[0], o[1], o[2]),
    U = p.map((k, i) => k - a[i]),
    n = d.point(o[0], o[1], o[2] - 1).map((k, i) => k - a[i]);
  d.quads.push({ o: a, u: U, v, n, m: M.SIGN, c: [1, 1, 1], s: 1, uv, chalk, way });
}
// One door leaf, hung at its left edge and standing inside the room. mine and theirs: how it is painted on each side.
export function leaf(mine, theirs) {
  const d = new Draft(dice(1)),
    w = DOOR.w - 0.02,
    h = DOOR.h - 0.015,
    t = 0.045,
    knob = metal(0xb59a5a);
  d.box(0, w, 0.01, h, -t, 0, mine, { skip: 'Z' });
  d.face([0, 0.01, 0], [w, 0, 0], [0, h - 0.01, 0], [0, 0, 1], { ...theirs, back: 1 });
  for (const [z0, z1, s, back] of [
    [-t - 0.012, -t, mine, 0],
    [0, 0.012, theirs, 1],
  ]) {
    const from = d.quads.length;
    for (const [y0, y1] of [
      [0.22, 1.0],
      [1.2, 2.15],
    ])
      d.box(0.2, w - 0.2, y0, y1, z0, z1, { ...s, c: s.c.map(v => v * 0.86) }, { skip: back ? 'z' : 'Z' });
    d.box(w - 0.13, w - 0.07, 1.0, 1.14, back ? 0 : z0 - 0.045, back ? 0.055 : z1, knob);
    for (const q of d.quads.slice(from)) q.back = back;
  }
  return d.quads;
}
// Whoever is walking, as seen from behind down a corridor that comes back to itself.
export function figure() {
  const part = f => {
      const d = new Draft(dice(2));
      f(d);
      return d.quads;
    },
    coat = cloth(0x8a3b26),
    dark = cloth(0x2a2d33),
    skin = paint(0xc79a7a);
  return {
    body: part(d => {
      d.tube('y', 0, 0.62, 0, 0.42, 0.21, coat);
      d.tube('y', 0, 0.98, 0, 0.4, 0.185, coat);
      d.tube('x', -0.25, 1.35, 0, 0.5, 0.085, coat);
      d.tube('y', 0, 1.4, 0, 0.12, 0.055, skin);
      d.tube('y', 0, 1.49, 0, 0.13, 0.092, skin, { n: 12 });
      d.tube('y', 0, 1.6, 0.005, 0.13, 0.108, cloth(0x3b4a5a), { n: 12 });
      d.box(-0.16, 0.16, 0.92, 1.34, 0.15, 0.31, cloth(0x5c6137));
      d.tube('x', -0.19, 1.39, 0.23, 0.38, 0.065, cloth(0x8f7a4a));
    }),
    leg: part(d => {
      d.tube('y', 0, -0.8, 0, 0.8, 0.075, dark);
      d.box(-0.055, 0.055, -0.82, -0.74, -0.17, 0.08, cloth(0x1d1712));
    }),
    arm: part(d => {
      d.tube('y', 0, -0.52, 0, 0.52, 0.055, coat);
      d.tube('y', 0, -0.62, 0, 0.1, 0.042, skin);
    }),
  };
}
