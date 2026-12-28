// The great cities, Meridian at the edge of the sand and Hartholm in the forest, each on its own hill of three terraces and each
// with about a thousand people in it. None of them is
// simulated from day to day as villagers are (base/world.js): where each one is follows from who they are and what hour it is, so a thousand
// cost less than one village, and only what has been done to them is remembered. Those near by are full people (base/people.js) who talk,
// flee and fight; the rest are drawn by a Throng (base/crowd.js).
// Everything in it is given as r and a: how far from the middle, and in which direction.
import * as THREE from 'base/vendor/three.module.min.js';
import { Mason } from 'base/blocks.js';
import { Homes, STONE, DAUB, WOOD, GLOW, IRON, STRAW, OLD, THATCH } from 'base/homes.js';
import { People } from 'base/people.js';
import { Throng, GEAR, WEAR } from 'base/crowd.js';
import { bearing } from 'base/world.js';
import { hash, smooth, lerp } from 'base/random.js';
import { CITIES, rise } from './lands.js';

const TAU = Math.PI * 2,
  wrap = a => a - TAU * Math.round(a / TAU),
  WALL = 232,
  INNER = 140,
  HIGH = 70,
  STREETS = [82, 97, 128, 150, 186, 219],
  LANES = 16;
let CLOTHS;
const X = (r, a) => Math.cos(a) * r,
  Z = (r, a) => Math.sin(a) * r,
  out = a => Math.PI / 2 - a; // out: the yaw that turns +z outwards
const FOLK = 'city';
// What sets one apart from the other. gable: pitched roofs. first: what is said about the place itself.
const KINDS = {
  meridian: {
    name: 'Meridian',
    def: { name: 'the Throne of Meridian', throne: true, wants: { rule: 1 }, arms: 0.9, dye: 13, sign: 4 },
    daub: 0xc9a77c,
    old: 0xc2a87c,
    dyes: [0, 2, 3, 4, 6, 7, 9, 11, 12, 13],
    look: 500,
    rival: 'Hartholm',
  },
  hartholm: {
    name: 'Hartholm',
    def: {
      name: 'the Commons of Hartholm',
      commons: true,
      wants: { free: 1, rule: 0.2 },
      arms: 0.75,
      dye: 2,
      sign: 6,
    },
    daub: 0xcfc3a4,
    old: 0x8f8e84,
    dyes: [0, 1, 2, 7, 9, 10, 11, 12, 14, 5],
    gable: true,
    look: 900,
    rival: 'Meridian',
  },
};
const near16 = a => (Math.round((a / TAU) * LANES) * TAU) / LANES,
  near8 = a => (Math.round((a / TAU) * 8) * TAU) / 8,
  zone = r => (r > INNER ? 0 : r > HIGH ? 1 : 2);

// ------------------------------------------------------------------ building it
// A house of one to three floors, front towards -z.
function house(b, w, d, h, k, grand, gable) {
  const q = i => hash(k, i, 941),
    floors = Math.max(1, Math.round(h / 3)),
    door = (q(1) - 0.5) * w * 0.4,
    mat = q(2) < (grand ? 0.75 : 0.28) ? OLD : DAUB,
    seed = q(3);
  b.block(0, -1.5, 0, w, 2.2, d, { mat: OLD, seed, course: 0.5 });
  let y = 0.7,
    W = w - 0.15,
    D = d - 0.15;
  for (let f = 0; f < floors; f++) {
    const H = (h - 0.7) / floors,
      over = f && q(4 + f) < 0.4 ? 0.7 : 0;
    b.block(0, y, -over / 2, W, H, D + over, {
      mat: f && q(9) < 0.4 ? DAUB : mat,
      seed: seed + f * 0.13,
      tx: 0.985,
      tz: 0.985,
    });
    if (f) {
      b.block(0, y - 0.14, -over / 2, W + 0.24, 0.2, D + over + 0.24, { mat: WOOD, solid: false });
    }
    for (let i = -1; i <= 1; i++) {
      const x = i * w * 0.29;
      if (!f && Math.abs(x - door) < 1.2) continue;
      const gone = q(20 + f * 3 + i) < 0.25;
      if (!gone) {
        b.block(x, y + (f ? H * 0.36 : H * 0.42), -D / 2 - over - 0.01, 0.62, 0.95, 0.12, {
          mat: GLOW,
          solid: false,
        });
        b.block(x, y + (f ? H * 0.36 : H * 0.42) - 0.12, -D / 2 - over - 0.08, 0.9, 0.12, 0.3, {
          mat: WOOD,
          solid: false,
        });
      }
    }
    y += H;
    if (q(11) < 0.3 && f === floors - 2) {
      W *= 0.72;
      D *= 0.8;
    }
  }
  if (gable) {
    b.block(0, y - 0.1, 0, W + 0.9, D * 0.62, D + 1.1, {
      mat: THATCH,
      tz: 0.03,
      tx: q(12) < 0.5 ? 1 : 0.8,
      seed: q(13),
    });
    if (q(14) < 0.6) b.block(W * 0.32, y, D * 0.12, 0.9, D * 0.62 + 0.9, 0.9, { mat: STONE, solid: false });
  } else
    for (const [x, z, a, c] of [
      [0, -D / 2 + 0.15, W, 0.3],
      [0, D / 2 - 0.15, W, 0.3],
      [-W / 2 + 0.15, 0, 0.3, D],
      [W / 2 - 0.15, 0, 0.3, D],
    ])
      b.block(x, y - 0.02, z, a, 0.6, c, { mat, seed, solid: false });
  b.block(door, 0, -d / 2 - 0.02, 1.15, 2.15, 0.2, { mat: WOOD, solid: false });
  b.block(door, 2.1, -d / 2 - 0.1, 1.7, 0.22, 0.4, { mat: OLD, solid: false });
  b.block(door, -0.4, -d / 2 - 0.45, 1.5, 0.55, 0.9, { mat: OLD });
  const top = gable ? 1 : q(12);
  if (top < 0.16) {
    b.block(0, y, 0, W * 0.62, 1.1, D * 0.62, { mat, seed });
    for (let i = 0; i < 3; i++)
      b.block(0, y + 1.1 + i * 0.75, 0, W * [0.6, 0.5, 0.3][i], 0.76, D * [0.6, 0.5, 0.3][i], {
        mat: DAUB,
        tx: [0.83, 0.6, 0.1][i],
        tz: [0.83, 0.6, 0.1][i],
        seed: 0.2,
        solid: false,
        big: true,
      });
  } // a dome
  else if (top < 0.42)
    b.block(W * (q(13) - 0.5) * 0.4, y, D * 0.16, W * 0.45, 2.2, D * 0.5, { mat, seed: seed + 0.2 });
  else if (top < 0.56) {
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        b.block(x * W * 0.36, y, z * D * 0.3, 0.12, 2.1, 0.12, { mat: WOOD, solid: false });
    b.block(0, y + 2.1, 0, W * 0.86, 0.08, D * 0.76, {
      mat: 10 + CLOTHS[Math.floor(q(14) * CLOTHS.length)],
      solid: false,
      roll: 0.03,
    });
  } // a room, or a shade, on the roof
  if (q(15) < 0.38) {
    const g = 10 + CLOTHS[Math.floor(q(16) * CLOTHS.length)];
    b.block(door, 2.55, -d / 2 - 0.95, 2.6, 0.07, 1.9, { mat: g, solid: false, pitch: -0.22 });
    for (const x of [-1.2, 1.2])
      b.block(door + x, 0, -d / 2 - 1.8, 0.09, 2.4, 0.09, { mat: WOOD, solid: false });
  }
  if (q(17) < 0.3)
    for (let i = 0; i < 3; i++)
      b.block(door + 1.6 + i * 0.55, -0.1, -d / 2 - 0.5 - 0.3 * (i % 2), 0.45, 0.6 + 0.3 * q(18 + i), 0.45, {
        mat: i % 2 ? WOOD : STRAW,
        yaw: i,
        solid: false,
      });
  return door;
}
function stall(b, k) {
  const g = 10 + CLOTHS[Math.floor(hash(k, 1, 942) * CLOTHS.length)];
  b.block(0, 0, 0, 2.6, 0.85, 1.1, { mat: WOOD });
  for (const x of [-1.35, 1.35])
    for (const z of [-0.9, 0.9]) b.block(x, 0, z, 0.09, z < 0 ? 2.2 : 2.6, 0.09, { mat: WOOD, solid: false });
  b.block(0, 2.35, 0, 3.1, 0.07, 2.4, { mat: g, solid: false, pitch: 0.17 });
  for (let i = 0; i < 5; i++)
    b.block(-1 + i * 0.5, 0.85, ((i % 2) - 0.5) * 0.4, 0.42, 0.16 + 0.25 * hash(k, i, 943), 0.4, {
      mat: [STRAW, 10 + CLOTHS[(k + i) % CLOTHS.length], WOOD][i % 3],
      solid: false,
      tx: 0.8,
      tz: 0.8,
    });
}
// All of it, some at a time: yields between parts so that a frame is never held up.
function* build(list, CITY, kind) {
  const {
    gable,
    def: { dye: FLAG, sign },
  } = kind;
  CLOTHS = kind.dyes;
  const S = Array.from({ length: LANES }, () => ({
      near: new Mason(0.5),
      far: new Mason(0.4),
      fine: new Mason(0.3),
    })),
    doors = [],
    sector = a => S[((Math.floor((a / TAU) * LANES) % LANES) + LANES) % LANES];
  const thing = (r, a, yaw, y, make, o = {}) => {
    const b = new Mason(hash(list.length, 1, 944)),
      small = new Mason(0.6),
      { block } = b;
    if (o.fine)
      b.block = (...p) => {
        if (p[6]?.solid === false && !p[6].big) small.block(...p);
        else block.apply(b, p);
        return b;
      };
    const got = make(b),
      d = { x: CITY.x + X(r, a), z: CITY.z + Z(r, a), y: CITY.y + y, yaw },
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      big = b,
      main = o.into ?? sector(a).near,
      x = X(r, a),
      z = Z(r, a);
    for (const [b, g] of o.fine
      ? [
          [big, main],
          [small, sector(a).fine],
        ]
      : [[big, main]]) {
      for (let i = 0; i < b.p.length; i += 3) {
        const u = b.p[i],
          w = b.p[i + 2],
          n = b.n[i],
          m = b.n[i + 2];
        g.p.push(x + u * c + w * s, y + b.p[i + 1], z - u * s + w * c);
        g.n.push(n * c + m * s, b.n[i + 1], -n * s + m * c);
      }
      for (const v of b.f) g.f.push(v);
      for (const v of b.m) g.m.push(v);
    }
    let R = 0;
    for (const h of b.solids)
      R = Math.max(
        R,
        Math.hypot(h.lo[0], h.lo[2]),
        Math.hypot(h.hi[0], h.hi[2]),
        Math.hypot(h.lo[0], h.hi[2]),
        Math.hypot(h.hi[0], h.lo[2]),
      );
    if (b.solids.length) list.push({ d, solids: b.solids, rooms: [], R, reach: R });
    return got;
  };
  // Rows of houses along the streets. in: whether they face the middle.
  let k = 0;
  for (const [r, dep, wide, tall, inward, street, grand] of [
    [160.5, 9.5, 10, 6.5, true, 150, 0],
    [175, 9.5, 9.5, 6, false, 186, 0],
    [197, 10, 9, 5, true, 186, 0],
    [209, 8.5, 8.5, 4.2, false, 219, 0],
    [118, 10, 12.5, 9, false, 128, 1],
    [107.5, 9, 12, 8.5, true, 97, 1],
  ]) {
    for (let l = 0; l < LANES; l++) {
      const a0 = (l * TAU) / LANES,
        a1 = a0 + TAU / LANES,
        g = i => (i % 4 === 0 ? 10.5 : i % 2 === 0 ? 6 : 2.4) / r;
      let a = a0 + g(l);
      const end = a1 - g(l + 1),
        n = Math.max(1, Math.round(((end - a) * r) / wide)),
        w = (end - a) / n;
      for (let i = 0; i < n; i++, k++) {
        const at = a + w * (i + 0.5);
        if (!grand && hash(k, 2, 945) < 0.05) continue;
        const h = tall * (0.6 + 0.85 * hash(k, 3, 945)),
          W = w * r * (0.9 + 0.08 * hash(k, 4, 945)),
          yaw = out(at) + (inward ? 0 : Math.PI),
          dx = thing(r, at, yaw, rise(r, at), b => house(b, W, dep, h, k + kind.look, grand, gable), {
            fine: true,
          }),
          f = inward ? -1 : 1;
        doors.push({ r: r + f * (dep / 2 + 0.9), a: at + (((inward ? 1 : -1) * dx) / r) * -1, street, i: k });
      }
    }
    yield;
  }
  // What everybody shares: eight great halls round the inside of the market.
  for (let l = 0; l < 8; l++) {
    const a = ((l + 0.5) * TAU) / 8;
    thing(
      84.5 - 9,
      a,
      out(a) + Math.PI,
      rise(80, a),
      b => {
        const n = 6;
        b.block(0, -1, 0, 26, 2, 11, { mat: OLD, course: 0.6 });
        b.block(0, 1, 1.4, 24, 9, 7.6, { mat: OLD, course: 0.7 });
        for (let i = 0; i < n; i++) b.pillar(-11 + (i * 22) / (n - 1), 1, -4.4, 0.75, 0.6, 7.2, { mat: OLD });
        b.block(0, 8.2, -1.2, 26, 1.5, 11, { mat: OLD, course: 0.5 });
        if (l % 2) {
          for (let i = 0; i < 4; i++)
            b.block(0, 9.7 + i * 1.7, 0.6, [13, 12, 9.4, 5.4][i], 1.72, [9.6, 9, 7, 4][i], {
              mat: OLD,
              tx: [0.93, 0.79, 0.57, 0.1][i],
              tz: [0.93, 0.79, 0.57, 0.1][i],
              solid: i < 2,
            });
        } else b.block(0, 9.7, -0.6, 25, 4, 10, { mat: THATCH, tz: 0.03 });
        for (const x of [-6.6, 6.6])
          b.block(x, 2.4, -4.4 + 0.75, 2.4, 5, 0.08, {
            mat: 10 + [3, 4, 7, 13][l % 4],
            glyph: 1 + l,
            solid: false,
          });
        b.block(0, 1, -2.42, 3, 4.6, 0.12, { mat: GLOW, solid: false });
      },
      {},
    );
  }
  yield;
  for (let i = 0; i < 44; i++) {
    const a = ((i + 0.5) * TAU) / 44;
    if (Math.abs(wrap(a - near8(a))) * 97 < 7) continue;
    const r = 97 + (i % 2 ? 1.3 : -1.3);
    thing(r, a, out(a) + (i % 2 ? Math.PI : 0), rise(r, a), b => stall(b, i), { fine: true });
  }
  // The two walls of the terraces, with a way up in eight places.
  for (const [R, n, gap] of [
    [INNER, 96, [8.4, 4.6]],
    [HIGH, 56, [8.4, 4.6]],
  ])
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) * TAU) / n,
        v = Math.abs(wrap(a - near8(a))) * R,
        half = (Math.PI * R) / n,
        big = Math.round((near8(a) / TAU) * 8) % 2 === 0;
      if (v - half < gap[big ? 0 : 1] - 1) continue;
      const lo = rise(R + 4, a + 0),
        hi = rise(R - 4, a);
      thing(R + 0.4, a, out(a), lo, b => {
        b.block(0, -1.5, 0, half * 2 + 0.25, hi - lo + 2.5, 2.4, { mat: OLD, course: 0.8, tz: 0.8 });
        if (i % 4 === 0) b.block(0, -1.5, 1.2, 1.8, hi - lo + 1.7, 1.9, { mat: OLD, course: 0.8, tz: 0.5 });
      });
    }
  for (let l = 0; l < 8; l++) {
    const a = (l * TAU) / 8,
      w = l % 2 ? 4 : 8;
    for (const [R, L] of [
      [INNER, 32],
      [HIGH, 28],
    ])
      for (const s of [-1, 1])
        for (let i = 0; i < 7; i++) {
          const r = R + ((i + 0.5) * L) / 7 - 1.5,
            y = rise(r, a),
            A = a + (s * (w + 0.45)) / r;
          if (y - rise(r, a + (s * (w + 6)) / r) < 0.2) continue;
          thing(r, A, out(a), y, b =>
            b.block(0, -y - 1 + rise(R + 40, a), 0, 0.9, y - rise(R + 40, a) + 1.9, L / 7 + 0.1, {
              mat: OLD,
              course: 0.7,
            }),
          );
        }
  }
  yield;
  // The city wall, its towers and four gates.
  const n = 72;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * TAU) / n,
      half = (Math.PI * WALL) / n,
      v = Math.abs(wrap(a - (Math.round(a / (TAU / 4)) * TAU) / 4)) * WALL;
    if (v < half + 5) continue;
    thing(
      WALL,
      a,
      out(a),
      rise(WALL, a),
      b => {
        b.block(0, -3, 0, half * 2 + 0.4, 15.5, 4.6, { mat: OLD, course: 1.1, tz: 0.86 });
        b.block(0, 12.5, 1.7, half * 2 + 0.3, 1.1, 0.7, { mat: OLD, solid: false });
        for (let j = 0; j < 5; j++)
          b.block(-half + (j + 0.5) * half * 0.4, 13.6, 1.7, half * 0.22, 1, 0.7, { mat: OLD, solid: false });
      },
      { into: sector(a).far },
    );
    if (i % 3 === 1)
      thing(
        WALL + 1.6,
        a + half / WALL,
        out(a + half / WALL),
        0,
        b => {
          b.block(0, -3, 0, 8.4, 22, 8.4, { mat: OLD, course: 1.1, tx: 0.88, tz: 0.88 });
          b.block(0, 19, 0, 8.8, 1.6, 8.8, { mat: OLD, solid: false });
          for (let j = 0; j < 8; j++)
            b.block(X(4, (j * TAU) / 8) * 0.98, 20.6, Z(4, (j * TAU) / 8) * 0.98, 1.4, 1.1, 1.4, {
              mat: OLD,
              solid: false,
            });
          b.block(0, 8, 4.0, 1.7, 7, 0.06, { mat: 10 + FLAG, glyph: sign + 1, solid: false });
        },
        { into: sector(a).far },
      );
  }
  for (let g = 0; g < 4; g++) {
    const a = (g * TAU) / 4;
    thing(
      WALL,
      a,
      out(a),
      0,
      b => {
        for (const s of [-1, 1]) {
          b.block(s * 11.2, -3, 0.6, 11.5, 33, 13, { mat: OLD, course: 1.2, tx: 0.84, tz: 0.84 });
          b.block(s * 11.2, 30, 0.6, 11.2, 2, 12.4, { mat: OLD, solid: false });
          for (let j = 0; j < 8; j++)
            b.block(s * 11.2 + X(5, (j * TAU) / 8), 32, 0.6 + Z(5.4, (j * TAU) / 8), 1.8, 1.5, 1.8, {
              mat: OLD,
              solid: false,
            });
          b.block(s * 11.2, 12, 6.7, 3.4, 13, 0.1, { mat: 10 + FLAG, glyph: sign + 1, solid: false });
          b.block(s * 11.2, 34.2 - 1.2, 0.6, 2.2, 1.4, 2.2, { mat: GLOW, solid: false });
          b.block(s * 5.1, -1, 0.6, 1.2, 11, 11, { mat: OLD, course: 0.9 });
        }
        b.block(0, 10, 0.6, 11.4, 9, 10.4, { mat: OLD, course: 1.1 });
        b.block(0, 19, 0.6, 11.6, 1.2, 11, { mat: OLD, solid: false });
        b.ring(0, 25, 3, 5, 0.9, 0.9, { mat: OLD, gap: 0.2, n: 20, solid: false });
      },
      { into: sector(a + 0.01).far },
    );
  }
  yield;
  // In the middle: the seat of the throne, and over it the ring the city is named for.
  const C = new Mason(0.7);
  thing(
    0,
    0,
    Math.PI / 8,
    rise(0, 0),
    b => {
      for (let i = 0; i < 3; i++)
        b.block(0, -1 + i * 1.1, 0, 52 - i * 5, 1.12, 52 - i * 5, { mat: OLD, course: 0.6 });
      let y = 2.3;
      for (const [w, h] of [
        [34, 16],
        [27, 18],
        [20, 22],
        [13.5, 26],
      ]) {
        b.block(0, y, 0, w, h, w, { mat: OLD, course: 1.3, tx: 0.9, tz: 0.9 });
        b.block(0, y + h - 0.6, 0, w * 0.96, 1.4, w * 0.96, { mat: OLD, solid: false });
        for (let s = 0; s < 4; s++) {
          const a = (s * TAU) / 4,
            c = Math.cos(a),
            q = Math.sin(a);
          for (const u of [-0.42, 0.42])
            b.block(c * w * 0.47 - q * u * w, y, q * w * 0.47 + c * u * w, 2.4, h + 3.5, 2.4, {
              mat: OLD,
              course: 1.1,
              tx: 0.7,
              tz: 0.7,
              yaw: -a,
              solid: false,
            });
          for (let j = -1; j <= 1; j++)
            b.block(
              c * w * 0.478 - q * j * w * 0.2,
              y + h * 0.3,
              q * w * 0.478 + c * j * w * 0.2,
              0.3,
              h * 0.42,
              1.5,
              { mat: GLOW, yaw: -a, solid: false },
            );
          b.block(c * w * 0.49, y + h * 0.25, q * w * 0.49, 0.1, h * 0.55, w * 0.09, {
            mat: 10 + FLAG,
            glyph: sign + 1,
            yaw: -a,
            solid: false,
          });
        }
        y += h;
      }
      b.ring(0, y + 15, 0, 15, 2.2, 2.2, { mat: OLD, gap: 0.16, n: 56, solid: false });
      b.block(0, y - 1, 0, 3, 5, 3, { mat: OLD, tx: 0.5, tz: 0.5 });
      b.block(0, y + 4, 0, 1.6, 1.6, 1.6, { mat: GLOW, solid: false });
    },
    { into: C },
  );
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) * TAU) / 24;
    thing(
      58,
      a,
      out(a),
      rise(58, a),
      b => {
        b.pillar(0, -0.5, 0, 1.15, 0.9, 13, { mat: OLD });
        b.block(0, 12.5, 0, 3, 1.1, 3, { mat: OLD });
        if (i % 3 === 1) {
          b.block(0, 13.6, 0, 1.5, 3.2, 1.2, { mat: OLD, tx: 0.75 });
          b.block(0, 16.8, 0, 0.8, 1.0, 0.8, { mat: OLD });
        } else b.block(0, 13.6, 0, 0.9, 0.9, 0.9, { mat: GLOW, solid: false });
      },
      { into: C },
    );
  }
  return { sectors: S, middle: C, doors };
}

// ------------------------------------------------------------------ who lives there
const A = [
    'Ser',
    'Mar',
    'Il',
    'Dav',
    'Oth',
    'Cal',
    'Ven',
    'Tam',
    'Ros',
    'Hel',
    'Bas',
    'Nur',
    'Per',
    'Lio',
    'Ang',
    'Zev',
  ],
  B = ['ana', 'ek', 'is', 'ou', 'eth', 'ian', 'or', 'a', 'ina', 'us', 'el', 'ara', 'im', 'ede'];
const SAY = {
  guard: [
    'Keep to the right on the ramps.',
    'Nine hundred and some behind these walls, and every one of them has lost something.',
    'If you mean trouble, mean it somewhere else.',
    'We shut the gate on people we know. We do not shut it on people we do not.',
  ],
  trader: [
    "Everything here came down the King's Road on somebody's back.",
    'You can look. Looking has been free since spring.',
    'Iron from the ruins? I do not ask, and it does not say.',
  ],
  maker: [
    'Third ring today that will not sit straight.',
    'They want it by dark. They always want it by dark.',
    'My mother cut the stones on the second ramp. Look for a small bird.',
  ],
  faithful: [
    'I come up here to put things down.',
    'You can hear the whole city from here, if you stop talking.',
  ],
  carrier: [
    'Mind your back!',
    'Up the ramp loaded, down the ramp empty. Twelve times.',
    'Outer street to the granary. You get to know the cobbles.',
  ],
  child: [
    'I can get to the top without going through a gate. I will not say how.',
    'Is it true there are trees that go on for ever?',
    'You have sand in your hair.',
  ],
  townsman: [
    'You will want the market. It is up one ramp and round.',
    'My window looks at the wall. I have learned to like the wall.',
    'There are more of us every year. Nobody is ever seen arriving.',
    'Quiet, the outer street. That is why I live there.',
    'If you are friendly with the Takers, do not say so here.',
  ],
};
const MORE = {
  meridian: {
    faithful: [
      'At noon the sun stands inside the ring. Some days.',
      'It was here when they dug the first well. We only built the rest around it.',
      'Nobody knows who made the ring. Everybody will tell you.',
    ],
    townsman: ['They say Hartholm would have our gates off, if it could agree who goes first.'],
    trader: ['The forest sends honey, the desert sends salt, and I stand in the middle.'],
  },
  hartholm: {
    faithful: [
      'We put the ring up because Meridian has one. Do not tell anybody I said so.',
      'The bell is for the ones still in the trees after dark.',
    ],
    townsman: [
      'Nobody rules here. It takes a great many meetings.',
      'Meridian counts its people. We just have dinner.',
    ],
    trader: ['Timber, honey, iron. The sand has none of it and pays for all of it.'],
    guard: ['Nobody gave me this spear. We drew lots.'],
  },
};
const CLIPS = [
  'idle-a',
  'idle-subtle',
  'idle-foldarms',
  'idle-talking',
  'idle-listening',
  'walk',
  'walk-relaxed',
  'walk-female',
  'walk-formal',
  'walk-carry',
  'sprint',
  'hammering',
  'fixing-kneeling',
  'sit-ground-idle',
  'pray',
  'clapping',
  'drumming',
  'guitar-playing',
  'dance-simple',
  'singing',
  'farm-watering',
  'shovel-dig',
];
const SLOT = 0.06,
  PEOPLE = 1000;
// Each one: { p, tall, home (a door), job, spot(k) } where a spot is { r, a, street, act, yaw, gear, in }.
function* settle(doors, kind) {
  const { dyes, look } = kind;
  const l = [];
  for (let i = 0; i < PEOPLE; i++) {
    const q = n => hash(i + look, n, 946),
      home = doors[(i * 7 + Math.floor(q(1) * 5)) % doors.length],
      job =
        i < 104 || i >= 990
          ? 'guard'
          : i < 200
            ? 'trader'
            : i < 330
              ? 'maker'
              : i < 420
                ? 'faithful'
                : i < 520
                  ? 'carrier'
                  : i < 640
                    ? 'child'
                    : 'townsman',
      child = job === 'child',
      dye = job === 'guard' ? kind.def.dye : job === 'faithful' ? 5 : dyes[Math.floor(q(2) * dyes.length)];
    l.push({
      i,
      job,
      home,
      q,
      tall: child ? 0.6 + 0.25 * q(3) : 0.93 + 0.13 * q(3),
      gear: GEAR.none,
      pace: (child ? 1.7 : 1.2) + 0.35 * q(4),
      role: ROLES[i],
      p: {
        id: i + 1,
        name: A[Math.floor(q(5) * A.length)] + B[Math.floor(q(6) * B.length)],
        folk: FOLK,
        job: job === 'guard' ? 'guard' : 'townsman',
        home: 'city',
        health: 1,
        bold: job === 'guard' ? 1 : 0.2 * q(7),
        born: child ? -9 : -30 - 30 * q(8),
        dye,
        grudge: {},
        parents: [],
      },
      k: NaN,
      way: null,
      tone: q(9),
      hood: job === 'faithful' ? 1 : +(q(10) < 0.25),
    });
    if (i % 250 === 249) yield;
  }
  return l;
}
const at = (r, a, act, o = {}) => ({
  r,
  a,
  act,
  yaw: undefined,
  gear: GEAR.none,
  street: STREETS.reduce(
    (b, s) =>
      (zone(s) === zone(r) && Math.abs(s - r) < Math.abs(b - r)) ||
      (zone(b) !== zone(r) && zone(s) === zone(r))
        ? s
        : b,
    r < HIGH ? 62 : 82,
  ),
  ...o,
});
// Where somebody is during one stretch of the day.
function spot(m, k) {
  if (m.role) return office(m, k);
  const { q, home, job, i } = m,
    h = n => hash(i, k, 950 + n),
    part = (((k * SLOT) % 1) + 1) % 1,
    night = part > 0.68 && part < 0.965,
    a0 = home.a;
  if (job === 'guard') {
    if (i < 32) {
      const g = i >> 3,
        j = i & 7,
        a = (g * TAU) / 4,
        s = j & 1 ? 1 : -1,
        row = j >> 1,
        r = [WALL + 8.5, WALL + 8.5, WALL - 8, WALL - 14][row],
        v = s * [3.2, 6.2, 4.4, 4.6][row];
      return at(r, a + v / r, 'idle-a', {
        yaw: out(a) + (row < 2 ? Math.PI : 0) + 0.25 * s,
        gear: GEAR.spear,
        street: 219,
        post: g,
      });
    }
    if (i < 64) {
      const j = i - 32,
        a = ((j >> 2) * TAU) / 8,
        s = j & 1 ? 1 : -1,
        up = j & 2,
        r = up ? HIGH - 3.5 : INNER - 3.5,
        w = (j >> 2) % 2 ? 3.2 : 7;
      return at(r, a + (s * w) / r, 'idle-a', {
        yaw: out(a) + Math.PI,
        gear: GEAR.spear,
        street: up ? 62 : 128,
      });
    }
    const s = [219, 186, 150, 128, 97, 62][i % 6];
    return at(s, i * 0.777 + (i & 1 ? 1 : -1) * k * (118 / s), 'idle-a', { gear: GEAR.spear, march: true }); // round and round
  }
  if ((night && h(0) < 0.93) || h(1) < 0.1)
    return at(home.r, home.a, 'in', { street: home.street, in: true });
  const wander = (w, n = 2) => a0 + (h(n) - 0.5) * w,
    stand = ['idle-a', 'idle-subtle', 'idle-foldarms', 'idle-listening'][Math.floor(h(3) * 4)];
  if (job === 'trader') {
    const n = (i * 5) % 44,
      a = ((n + 0.5) * TAU) / 44,
      side = n % 2 ? 1 : -1;
    return at(97 + side * 2.6, a + ((q(12) - 0.5) * 1.6) / 97, h(4) < 0.4 ? 'idle-talking' : stand, {
      yaw: out(a) + (n % 2 ? 0 : Math.PI),
      street: 97,
    });
  }
  if (job === 'maker') {
    if (h(4) < 0.25) return at(97 + (h(5) - 0.5) * 7, wander(1), stand, { street: 97 });
    return at(home.r, home.a + 2.2 / home.r, q(13) < 0.55 ? 'hammering' : 'fixing-kneeling', {
      street: home.street,
      gear: q(13) < 0.55 ? GEAR.tool : GEAR.none,
      yaw: h(6) * TAU,
    });
  }
  if (job === 'faithful') {
    const row = i % 6,
      a = ((i * 0.618) % 1) * TAU,
      r = 34 + row * 3;
    return h(4) < 0.7
      ? at(r, a, ['pray', 'pray', 'sit-ground-idle', 'singing'][Math.floor(h(5) * 4)], {
          yaw: out(a),
          street: 62,
        })
      : at(62 - 6 * h(6), a + (h(7) - 0.5) * 1.5, stand, { street: 62 });
  }
  if (job === 'carrier') {
    const up = k % 2;
    return at(
      up ? 97 + (h(5) - 0.5) * 6 : 219 - 2 + 3 * h(5),
      a0 + (h(6) - 0.5) * 0.5,
      up ? 'interact' : 'idle-subtle',
      { street: up ? 97 : 219, gear: GEAR.basket },
    );
  }
  if (job === 'child')
    return at(
      home.street + (h(5) - 0.5) * 4,
      a0 + ((h(6) - 0.5) * 80) / home.street,
      h(7) < 0.3 ? 'sit-ground-idle' : h(7) < 0.5 ? 'dance-simple' : 'idle-subtle',
      { street: home.street },
    );
  // two by two, talking; round the players in the four squares; or just about
  const w = h(4);
  if (w < 0.34) {
    const c = i >> 1,
      s = i & 1 ? 1 : -1,
      H = n => hash(c, k, 960 + n),
      S = STREETS[1 + Math.floor(H(1) * 5)],
      a = H(2) * 0.9 - 0.45 + a0,
      A2 = (i & 1 ? (m.pair ?? a0) : a0) + (H(2) - 0.5) * 0.9;
    return at(
      S + (H(3) - 0.5) * 4,
      A2 + (s * 0.55) / S,
      (i + Math.floor(k)) & 1 ? 'idle-talking' : 'idle-listening',
      { yaw: out(A2) + (s * Math.PI) / 2, street: S },
    );
    void a;
  }
  if (w < 0.56) {
    const g = Math.floor((a0 / TAU) * 4 + 4.5) % 4,
      c = ((g + 0.5) * TAU) / 4 + 0.13,
      j = i % 40,
      play = j < 3,
      ring = 2.6 + 1.5 * h(5) + (j > 20 ? 1.4 : 0),
      b = play ? j * 2.1 : h(6) * TAU,
      x = X(97, c) + X(play ? 0.9 : ring, b),
      z = Z(97, c) + Z(play ? 0.9 : ring, b);
    return at(
      Math.hypot(x, z),
      Math.atan2(z, x),
      play
        ? ['drumming', 'guitar-playing', 'singing'][j]
        : h(7) < 0.3
          ? 'dance-simple'
          : h(7) < 0.65
            ? 'clapping'
            : 'idle-listening',
      { street: 97, yaw: play ? Math.atan2(-X(1, b), -Z(1, b)) : Math.atan2(X(1, b), Z(1, b)) },
    );
  }
  const S = STREETS[Math.floor(h(8) * 6)];
  return at(S + (h(9) - 0.5) * 4, wander(1.3), h(3) < 0.15 ? 'sit-ground-idle' : stand, {
    street: S,
    yaw: h(5) * TAU,
  });
}
// The way from one spot to another by the streets: legs of [r, a] to [r, a], each straight in both.
function path(m, A, B) {
  const off = (m.q(20) - 0.5) * 3.4,
    W = [[A.r, A.a]];
  let a = A.a;
  const go = (r, b) => {
      b = a + wrap(b - a);
      W.push([r, b]);
      a = b;
    },
    s = A.street + off,
    t = B.street + off;
  go(s, a);
  if (Math.abs(A.street - B.street) > 1) {
    const same = zone(A.street) === zone(B.street),
      mid = a + wrap(B.a - a) * 0.5,
      l = (same ? near16 : near8)(mid) + 0;
    const v = off * (same ? 0.35 : 0.8);
    go(s, l + v / s);
    go(t, l + v / t);
  }
  go(t, B.a);
  go(B.r, B.a);
  const L = [];
  let d = 0;
  for (let i = 1; i < W.length; i++) {
    const p = W[i - 1],
      q = W[i],
      e = Math.hypot(q[0] - p[0], ((q[1] - p[1]) * (p[0] + q[0])) / 2);
    if (e < 0.01) continue;
    L.push([p[0], p[1], q[0], q[1], d, e]);
    d += e;
  }
  return { L, long: d };
}
// Who rules, who leads the guards, and those who stand by them: the last few of the thousand. By day the ruler sits before the seat and walks
// the top terrace; the commander keeps to the armoury, which is the hall behind the market at STORE.
const ROLES = { 999: 'ruler', 998: 'commander' },
  STORE = (2.5 * TAU) / 8,
  SEAT = TAU / 8;
for (let i = 0; i < 4; i++) {
  ROLES[990 + i] = 'by the ruler';
  ROLES[994 + i] = 'by the armoury';
}
function office(m, k) {
  const part = (((k * SLOT) % 1) + 1) % 1,
    night = part > 0.66 && part < 0.97,
    j = m.i & 1 ? 1 : -1,
    back = m.i % 4 > 1,
    guard = { gear: GEAR.spear },
    a = SEAT + (part > 0.3 && part < 0.5 ? 0.9 * ((Math.floor(k) % 3) - 1) : 0),
    sits = a === SEAT;
  if (m.role === 'ruler')
    return night
      ? at(30.5, SEAT, 'in', { in: true, street: 40 })
      : at(sits ? 31 : 44, a, sits ? 'sitting-idle' : 'idle-foldarms', {
          yaw: out(a) + Math.PI,
          street: 40,
          dais: sits,
        });
  if (m.role === 'by the ruler')
    return at(night ? 32 : sits ? 33 - (back ? 2.5 : 0) : 46, a + (j * (back ? 3.4 : 2.3)) / 33, 'idle-a', {
      yaw: out(a) + Math.PI,
      street: 40,
      ...guard,
    });
  if (m.role === 'commander')
    return night
      ? at(76.6, STORE + 0.1, 'in', { in: true, street: 82 })
      : k % 3 === 0
        ? at(INNER - 3, STORE, 'idle-foldarms', { yaw: out(STORE) + Math.PI, street: 128, gear: GEAR.sword })
        : at(83.4, STORE + 1.5 / 83, 'idle-foldarms', {
            yaw: out(STORE) + Math.PI,
            street: 82,
            gear: GEAR.sword,
          });
  return at(back ? 84.5 : 82.6, STORE + (j * (back ? 6 : 2.4)) / 83, night && back ? 'in' : 'idle-a', {
    yaw: out(STORE) + Math.PI,
    street: 82,
    in: night && back,
    ...guard,
  });
}
const DAYLIGHT = p => smooth(-0.02, 0.03, p) * (1 - smooth(0.62, 0.68, p));

export class City {
  constructor(g, { day, id }) {
    const CITY = (this.at = CITIES.find(c => c.id === id)),
      kind = (this.kind = KINDS[id]),
      DEF = (this.def = { kin: 'human', first: [], ...kind.def });
    this.g = g;
    this.secs = day;
    const stage = (this.stage = g.stage.part());
    this.name = id;
    this.title = kind.name;
    this.eye = stage.eye;
    this.things = [];
    this.grid = new Map();
    this.ready = false;
    this.folk = [];
    this.alert = 0;
    this.gates = [0, 1, 2, 3].map(i => ({ a: (i * TAU) / 4, shut: 0, want: 0, told: 0 }));
    const world = (this.world = {
      tag: 901 + CITIES.indexOf(CITY),
      s: {
        people: {},
        folks: { [FOLK]: { leader: null, regard: {} } },
        parties: [],
        log: [],
        marks: [],
        places: { city: { folk: FOLK, houses: 0 } },
        roads: {},
        you: {},
        hour: 0,
      },
      set: { folks: {} },
      at: () => [],
      abroad: () => true,
      kin: () => 'human',
      age: p => -p.born,
      def: () => DEF,
      leader: () => null,
      fighters: () => [],
      own: f => world.s.you[f] ?? 0,
      you: f => Math.max(-1, Math.min(1, world.own(f) + (bearing.of?.sway(DEF) ?? 0))),
      wrong: (f, by) => {
        world.s.you[FOLK] = Math.max(-1, Math.min(1, world.own(FOLK) + by));
        bearing.of?.done(DEF, by);
      },
      talk: (o, n) => this.#say(o, n),
      strike: (p, hurt) => {
        const fresh = p.health,
          armed = p.job === 'guard';
        p.health -= hurt;
        if (fresh > 0) world.wrong(FOLK, armed ? -0.3 : -0.35);
        if (!armed && world.you(FOLK) > -0.95) bearing.of?.wicked(p.health < 0.05 ? 0.25 : 0.06);
        this.alert = 40;
        if (p.health > 0.05) return false;
        world.wrong(FOLK, -0.4);
        p.dead = true;
        this.dead[p.id - 1] = this.now;
        this.#killed(this.folk[p.id - 1]);
        return true;
      },
    });
    this.homes = new Homes(stage, {
      homes: [{ id: 'city', x: CITY.x, y: CITY.y, z: CITY.z, world, fire: false, lamps: [] }],
      road: () => 99,
      sample: () => CITY.y,
      daub: kind.daub,
      smoke: 0,
    });
    this.homes.U.uOld.value.set(kind.old);
    this.people = new People(
      stage,
      this.homes,
      { up: (x, z) => this.up(x, z), clear: () => true },
      { day, max: 80 },
    );
    this.people.more = (add, now) => this.#near(add, now);
    this.throng = new Throng(stage, g.stage.moves, CLIPS, {
      max: PEOPLE,
      uFolk: this.homes.U.uFolk,
      uFire: this.homes.U.uFire,
      uBounce: this.homes.U.uBounce,
    });
    this.lamps = [];
    for (const [r, n] of [
      [186, 32],
      [150, 24],
      [128, 20],
      [97, 22],
      [62, 16],
      [219, 32],
    ])
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.3) * TAU) / n;
        this.lamps.push([X(r, a), rise(r, a) + 3.4, Z(r, a), 0.9, 0.9]);
      }
    this.lamps.push([0, rise(0, 0) + 90, 0, 9, 2]);
  }
  get dead() {
    return ((this.g.st.cityDead ??= {})[this.name] ??= {});
  }
  up(x, z) {
    const CITY = this.at;
    const r = Math.hypot(x - CITY.x, z - CITY.z);
    return r < WALL + 20 ? CITY.y + rise(r, Math.atan2(z - CITY.z, x - CITY.x)) : this.stage.clip.h(x, z);
  }
  *build() {
    const b = yield* build(this.things, this.at, this.kind),
      CITY = this.at;
    this.doors = b.doors;
    const put = (m, casts = true) => {
      const o = new THREE.Mesh(m.geometry(), this.homes.mat);
      o.renderOrder = 1;
      this.stage.put(o, CITY, casts);
      return o;
    };
    for (const s of b.sectors) {
      put(s.near);
      put(s.far);
      const o = put(s.fine, false),
        g = o.geometry.boundingSphere;
      (this.fine ??= []).push([o, CITY.x + g.center.x, CITY.z + g.center.z, g.radius]);
      yield;
    }
    put(b.middle);
    this.#grilles();
    for (const t of this.things) {
      const C = 24,
        r = t.R + 2;
      for (let i = Math.floor((t.d.x - r) / C); i <= Math.floor((t.d.x + r) / C); i++)
        for (let j = Math.floor((t.d.z - r) / C); j <= Math.floor((t.d.z + r) / C); j++) {
          const k = i * 4096 + j;
          let l = this.grid.get(k);
          if (!l) this.grid.set(k, (l = []));
          l.push(t);
        }
    }
    this.folk = yield* settle(this.doors, this.kind);
    for (const m of this.folk) {
      if (m.i & 1) m.pair = this.folk[m.i - 1].home.a;
      this.world.s.people[m.p.id] = m.p;
    }
    this.ready = true;
  }
  #grilles() {
    // iron, let down between the towers when somebody is not wanted
    const CITY = this.at;
    for (const g of this.gates) {
      const b = new Mason(0.3);
      for (let i = 0; i < 12; i++)
        b.block(-4.4 + i * 0.8, 0, 0, 0.16, 10.4, 0.16, { mat: IRON, solid: false });
      for (let i = 0; i < 9; i++) b.block(0, 0.7 + i * 1.15, 0, 9.4, 0.16, 0.2, { mat: IRON, solid: false });
      b.solidOnly(
        [
          [-5, -1, -0.4],
          [5, -1, -0.4],
          [5, -1, 0.4],
          [-5, -1, 0.4],
          [-5, 10, -0.4],
          [5, 10, -0.4],
          [5, 10, 0.4],
          [-5, 10, 0.4],
        ],
        IRON,
      );
      const o = new THREE.Mesh(b.geometry(), this.homes.mat),
        r = WALL + 3;
      o.rotation.y = out(g.a);
      g.at = { x: CITY.x + X(r, g.a), y: CITY.y + 10, z: CITY.z + Z(r, g.a) };
      this.stage.put(o, g.at, false);
      g.thing = {
        d: { x: g.at.x, z: g.at.z, y: CITY.y, yaw: out(g.a) },
        solids: b.solids,
        rooms: [],
        R: 6,
        reach: 6,
      };
    }
  }
  around(x, z, r) {
    const C = 24,
      l = this.grid.get(Math.floor(x / C) * 4096 + Math.floor(z / C)) ?? [],
      o = l.filter(t => Math.hypot(t.d.x - x, t.d.z - z) < r + t.R);
    for (const g of this.gates)
      if (g.shut > 0.5 && g.thing && Math.hypot(g.at.x - x, g.at.z - z) < r + 6) o.push(g.thing);
    return o;
  }
  // Where somebody is now. Their way through a stretch of the day is worked out once, when it begins.
  where(m, day, o) {
    const CITY = this.at;
    const off = m.q(21) * SLOT,
      k = Math.floor((day + off) / SLOT);
    if (m.k !== k) {
      m.k = k;
      m.A = spot(m, k - 1);
      m.B = spot(m, k);
      m.way = path(m, m.A, m.B);
    }
    const { way, B } = m,
      gone = (day + off - k * SLOT) * this.secs,
      v = Math.max(m.pace, way.long / (SLOT * this.secs * 0.9)),
      d = gone * v;
    let r = B.r,
      a = B.a,
      go = 0,
      yaw = B.yaw;
    if (d < way.long) {
      const L = way.L;
      let i = 0;
      while (i < L.length - 1 && d > L[i + 1][4]) i++;
      const [r0, a0, r1, a1, s, e] = L[i],
        u = Math.min(1, (d - s) / e);
      r = lerp(r0, r1, u);
      a = lerp(a0, a1, u);
      go = v;
      const dr = r1 - r0,
        da = (a1 - a0) * r,
        dx = Math.cos(a) * dr - Math.sin(a) * da,
        dz = Math.sin(a) * dr + Math.cos(a) * da;
      yaw = Math.atan2(-dx, -dz);
    }
    o.x = CITY.x + Math.cos(a) * r;
    o.z = CITY.z + Math.sin(a) * r;
    o.y = CITY.y + rise(r, a);
    o.yaw = yaw ?? m.q(22) * TAU;
    o.go = go;
    o.act = go ? null : B.act;
    o.gear = go || B.act !== 'in' ? B.gear : GEAR.none;
    o.hid = !go && B.in;
    return o;
  }
  // The nearest are full people; the others are only seen.
  #near(add, day) {
    const { eye, throng, people } = this,
      o = (this.o ??= {}),
      CITY = this.at,
      near = (this.close ??= []),
      T = this.stage.U.uTime.value;
    near.length = 0;
    throng.begin();
    if (!this.ready || this.asleep) {
      throng.end();
      return;
    }
    const { fray } = people,
      W = this.world,
      far = Math.hypot(eye.x - CITY.x, eye.z - CITY.z),
      see = far > 700 ? 0 : 460,
      fx = -Math.sin(eye.yaw),
      fz = -Math.cos(eye.yaw);
    let seen = 0;
    for (const m of this.folk) {
      if (m.p.dead) {
        if (
          m.role === 'ruler' || m.role === 'commander'
            ? this.office(m.role) && this.office(m.role).since > (this.dead[m.i] ?? 0)
            : day - (this.dead[m.i] ?? 0) > 25
        ) {
          m.p.dead = false;
          m.p.health = 1;
          delete this.dead[m.i];
        } else continue;
      } else if (m.p.health < 1) m.p.health = Math.min(1, m.p.health + 0.00004);
      this.where(m, day, o);
      const dx = o.x - eye.x,
        dz = o.z - eye.z,
        d = Math.hypot(dx, dz),
        id = W.tag * 1e5 + m.p.id,
        busy = fray.has(id);
      if (o.hid && !busy) continue;
      if (d > see) continue;
      seen++;
      if (d < 46 || busy)
        near.push([
          busy ? -1 : d,
          m,
          { x: o.x, z: o.z, y: o.y, yaw: o.yaw, act: o.act, gear: o.gear, go: o.go, doing: 'city' },
        ]);
      else if (d < 70 || dx * fx + dz * fz > 0) this.#afar(m, o, T);
    }
    near.sort((a, b) => a[0] - b[0]);
    near.forEach(([, m, q], i) => {
      if (i < 78)
        add(W, m.p, {
          ...q,
          act: q.act ?? undefined,
          armed: m.job === 'guard',
          hood: undefined,
          wear: m.role === 'ruler' ? undefined : q.wear,
        });
      else this.#afar(m, q, T);
    });
    this.seen = seen;
    throng.end();
  }
  // The city as the trade of the whole map knows it: its ruler and commander, how many men it has, and what is in its armoury.
  get trade() {
    return this.g.roads?.trade;
  }
  get side() {
    return this.name === 'meridian' ? 'throne' : 'free';
  }
  get books() {
    return this.trade?.s.sides[this.side];
  }
  office(what) {
    return this.books?.[what];
  }
  #killed(m) {
    const { trade, side, at: C } = this;
    if (!trade) return;
    const seen = this.people.list.some(o => !o.dead && o.p !== m.p && o.d < 45),
      e =
        m.role === 'ruler' || m.role === 'commander'
          ? trade.fell(side, m.role, 'you')
          : this.g.ledger.note('murdered', Math.floor(this.now), C.x, C.z, {
              by: 'you',
              to: side,
              name: m.p.name,
              w: 1,
            });
    void e;
    if (seen)
      trade.want(
        side,
        'you',
        { ruler: 9, commander: 5 }[m.role] ?? (m.job === 'guard' ? 1.2 : 1.5),
        this.g.st.x,
        this.g.st.z,
      );
    if (m.role) this.onFell?.(m.role, m.p.name, this);
  }
  // The armoury, for whoever gets as far as its racks: [{ d, label, act }]
  hands(st) {
    const l = [],
      B = this.books;
    if (!this.ready || !B) return l;
    const x = this.at.x + X(82, STORE),
      z = this.at.z + Z(82, STORE),
      d = Math.hypot(x - st.x, z - st.z);
    if (d > 6 || B.arms < 4) return l;
    const caught = w => {
      const g = this.people.list.filter(o => o.p.job === 'guard' && !o.dead && o.d < 32);
      if (!g.length) return this.onNews?.('Nobody saw you. In the morning they will count.');
      this.world.wrong(FOLK, -w);
      this.alert = 60;
      this.trade.want(this.side, 'you', 5 * w, st.x, st.z);
      for (const o of g) this.people.rouse(o, 'fight');
    };
    if (st.sword === 2 && B.arms > 8)
      l.push({
        d: d * 0.3 + 0.1,
        label: 'Set fire to the armoury',
        act: () => {
          this.trade.plunder(this.side, B.arms * 0.85, 'you', true);
          this.burning = this.now;
          bearing.of?.wicked(0.08);
          caught(0.8);
        },
      });
    else
      l.push({
        d: d * 0.3,
        label: 'Take arms from the racks',
        act: () => {
          this.trade.plunder(this.side, 16, 'you');
          st.sword ||= 1;
          st.wear |= WEAR.helmet | WEAR.plates;
          st.bag.coin += 6;
          caught(0.5);
        },
      });
    return l;
  }
  #afar(m, o, T) {
    const c = o.go
      ? o.go > 2.6
        ? 'sprint'
        : o.gear === GEAR.basket
          ? 'walk-carry'
          : m.job === 'guard'
            ? 'walk-formal'
            : ['walk', 'walk-relaxed', 'walk-female'][m.i % 3]
      : CLIPS.includes(o.act)
        ? o.act
        : 'idle-a';
    this.throng.add(
      o.x,
      o.y,
      o.z,
      o.yaw,
      m.tall,
      c,
      T * (o.go ? o.go / (this.g.stage.moves.pace(c) * 1.25 * m.tall) : 1) + m.i * 0.37,
      m.p.dye,
      m.tone,
      m.hood,
      m.job === 'guard' ? GEAR.spear + WEAR.helmet : -1,
    );
  }
  #say(o, n) {
    const m = this.folk[o.p.id - 1],
      T = this.#hears(m, n);
    if (T) return T;
    const v = this.world.you(FOLK),
      any = l => l[Math.floor(hash(m.i, n, 947) * l.length)];
    if (v < -0.4)
      return any(['Guards! Guards!', 'Please. I have not done anything.', 'It is them. It is them!']);
    if (v < -0.15)
      return m.job === 'guard'
        ? 'You have been let in. Do not make me sorry.'
        : any(['I would rather not be seen with you.', 'I have heard about you.']);
    if (v > 0.45 && n === 0)
      return any(['You! They talk about you at the well.', 'Go where you like. Everyone knows you here.']);
    return any(SAY[m.job].concat(MORE[this.name][m.job] ?? []));
  }
  // What the people of a city talk about, when there is something to talk about.
  #hears(m, n) {
    const { books: B, trade } = this;
    if (!B || this.world.you(FOLK) < -0.15) return null;
    const other = this.kind.rival,
      war = trade.atWar('throne', 'free'),
      R = B.ruler,
      one = l => l[Math.floor(hash(m.i, n, 948) * l.length)];
    if (m.role === 'ruler')
      return n
        ? one([
            'You may go down the way you came up.',
            B.uproar > 0.3
              ? 'I have not been doing this long. Nor will I, if they have their way.'
              : 'Nine hundred people, and each of them wants the road to be safe.',
          ])
        : R.just > 0.62
          ? 'You came all the way up. Say what you need, if I can give it.'
          : R.just < 0.33
            ? 'Who let this up here?'
            : 'Speak, then. Briefly.';
    if (m.role === 'commander')
      return n
        ? `I have ${Math.round(B.men)} who can stand in a line, and arms for ${Math.round(B.arms / 1)}.`
        : war
          ? `If you are for ${other}, say it now and save us both the walk.`
          : B.arms < 25
            ? 'Do not look in there. There is nothing in there. That is the trouble.'
            : 'The racks are counted every morning.';
    if (m.role) return null;
    if (!R && hash(m.i, 5, 949) < 0.7)
      return one([
        'Have you heard? Dead. Up there, in front of everybody.',
        'Who gives the orders now? Nobody will say.',
        'My brother is on the gate. He says none of them know what to do.',
      ]);
    if (B.uproar > 0.4 && n % 2 === 0)
      return `${R?.name ?? 'Nobody'}. That is who we have now. ${R?.just > 0.62 ? 'It could be worse.' : R?.just < 0.33 ? 'It could not be worse.' : 'We will see.'}`;
    if (war && hash(m.i, n, 951) < 0.4)
      return one([
        `My son has gone to fight ${other}.`,
        `They say ${other} started it.`,
        'Bread is up again. It is always up, in a war.',
      ]);
    if (n % 3 === 1 && hash(m.i, 6, 949) < 0.6) return this.g.roads.news(m.i % 7);
    return null;
  }
  tend(dt, all) {
    if (!this.work && !this.ready) this.work = this.build();
    if (this.work) {
      do {
        if (this.work.next().done) {
          this.work = null;
          break;
        }
      } while (all);
    }
  }
  update(dt, { day, playing }) {
    this.now = day;
    const { st } = this.g,
      { eye, at: CITY } = this,
      far = Math.hypot(st.x - CITY.x, st.z - CITY.z);
    this.asleep = far > 900;
    if (!this.ready) return;
    this.world.s.hour = day * 24;
    const you = this.world.you(FOLK);
    this.alert = Math.max(0, this.alert - dt);
    if ((this.lit = (this.lit ?? 0) - dt) < 0) {
      this.lit = 0.4;
      const h = this.homes.list[0];
      h.lamps =
        this.homes.stage.sky.sun.y > 0.1
          ? []
          : this.lamps
              .map(l => [Math.hypot(l[0] + CITY.x - eye.x, l[2] + CITY.z - eye.z) - (l[3] > 5 ? 1e4 : 0), l])
              .sort((a, b) => a[0] - b[0])
              .slice(0, 14)
              .map(l => l[1]);
    }
    if (this.fine && (this.sort = (this.sort ?? 0) - dt) < 0) {
      this.sort = 0.3;
      for (const [o, x, z, r] of this.fine)
        o.visible = Math.hypot(x - eye.x, z - eye.z, eye.y - CITY.y) < r + 130;
    }
    for (const what of ['ruler', 'commander']) {
      const p = this.office(what),
        m = this.folk[what === 'ruler' ? 999 : 998];
      if (p && !m.p.dead && m.p.name !== p.name) {
        m.p.name = p.name;
        m.p.health = 1;
        m.p.dye = what === 'ruler' ? 3 : this.kind.def.dye;
        m.p.born = -p.age;
      }
    }
    this.#gate(dt, st, you, playing, far);
    this.people.update(dt, day, st, playing);
    this.homes.update(dt, day, [], [], { x: 0, y: 0 });
    if (playing && you < -0.45 && far < WALL && !st.out)
      for (const o of this.people.list)
        if (o.p.job === 'guard' && !o.dead && o.d < (this.alert ? 46 : 30)) this.people.rouse(o, 'fight'); // inside the walls and not wanted
  }
  // Who may come in. Guards on the gate look at whoever walks up: friends pass, strangers pass, those with a bad name find the grille down, and enemies are attacked.
  #gate(dt, st, you, playing, far) {
    const CITY = this.at;
    for (const g of this.gates) {
      const x = st.x - g.at.x,
        z = st.z - g.at.z,
        d = Math.hypot(x, z),
        outside = far > WALL + 3;
      g.want = you < -0.15 && d < 60 && (outside || you < -0.45) ? 1 : 0;
      g.shut += Math.max(-dt * 0.5, Math.min(dt * 1.4, g.want - g.shut));
      g.at.y = CITY.y + 10.2 * (1 - g.shut);
      g.told = Math.max(0, g.told - dt);
      if (!playing || g.told > 0 || !outside || d > 26) continue;
      g.told = 60;
      this.onGate?.(you < -0.45 ? 'enemy' : you < -0.15 ? 'barred' : you > 0.45 ? 'friend' : 'stranger', g);
      if (you < -0.45) this.alert = 30;
    }
  }
  sound() {
    return null;
  }
  advance() {}
  clear() {
    this.people.fray.clear();
    this.people.lying.length = 0;
  }
  amount() {}
  save() {
    return { ...this.world.s.you };
  }
  load(y) {
    this.world.s.you = y ?? {};
    for (const i in this.dead) if (this.folk[i]) this.folk[i].p.dead = true;
  }
  // Outside the nearest gate: where somebody who was thrown out wakes up.
  outside(x, z) {
    const C = this.at,
      g = (Math.round(Math.atan2(z - C.z, x - C.x) / (TAU / 4)) * TAU) / 4,
      r = WALL + 62;
    return Math.hypot(x - C.x, z - C.z) > WALL + 40
      ? null
      : { x: C.x + X(r, g + 0.02), z: C.z + Z(r, g + 0.02), yaw: out(g), pitch: 0 };
  }
  front(k) {
    const C = this.at,
      [r, a, to = 0, y] = {
        gate: [WALL + 46, 0.03, 0],
        market: [97, 0.1, 97, 0.9],
        seat: [47, SEAT, 0],
        armoury: [94, STORE, 70],
      }[k],
      x = C.x + X(r, a),
      z = C.z + Z(r, a),
      tx = C.x + X(to, y ?? a),
      tz = C.z + Z(to, y ?? a);
    return { x, z, y: this.up(x, z), yaw: Math.atan2(x - tx, z - tz), pitch: k === 'gate' ? 0.16 : 0.05 };
  }
}
