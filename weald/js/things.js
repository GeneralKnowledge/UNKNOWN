// What lies about under the trees: what fell, what people left, what they were doing before they stopped. The same thing always lies in
// the same place, until somebody picks it up.
import { Things as Any } from 'base/things.js';
import { STONE, DAUB, WOOD, BURNT, STRAW, IRON, EARTH, OLD, cart } from 'base/homes.js';
import { hash } from 'base/random.js';
import { sample, out, road, waysNear, glade } from './land.js';
import { shiresNear, brook, mere } from './shire.js';

const no = { solid: false },
  W = { mat: WOOD },
  w = { mat: WOOD, ...no },
  S = { mat: STONE, course: -1 },
  I = { mat: IRON, ...no },
  bone = { mat: DAUB, ...no };
// A trunk lying down, in eight-sided lengths: thick at -z, thin at +z, sunk a little.
const log = (b, L, r0, r1, y = 0, x = 0, o = {}) => {
  const n = Math.max(2, Math.round(L / 2));
  for (let i = 0; i < n; i++) {
    const a = r0 + ((r1 - r0) * i) / n,
      c = r0 + ((r1 - r0) * (i + 1)) / n,
      z0 = -L / 2 + (L * i) / n,
      z1 = z0 + L / n;
    for (const q of [0, 0.785]) {
      const P = (r, z) =>
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([u, v]) => {
          const X = u * r * 0.76,
            Y = v * r * 0.76,
            C = Math.cos(q),
            D = Math.sin(q);
          return [x + X * C - Y * D, y + r * 0.7 + X * D + Y * C, z];
        });
      b.hex([...P(a, z0), ...P(c, z1)], { ...W, seed: 0.3, solid: q === 0, ...o });
    }
  }
};
const skull = (b, x, y, z, yaw) =>
  b
    .block(x, y, z, 0.15, 0.15, 0.19, { ...bone, yaw, tx: 0.8, tz: 0.8 })
    .block(x + 0.09 * Math.sin(yaw), y - 0.03, z + 0.09 * Math.cos(yaw), 0.09, 0.08, 0.08, { ...bone, yaw });
const KINDS = {
  fallen: {
    far: 1,
    make: b => {
      log(b, 15, 0.5, 0.2);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * 6.283;
        b.block(Math.cos(a) * 0.7, 0.35 + Math.sin(a) * 0.7, -7.8, 0.16, 1.2, 0.2, {
          ...w,
          roll: -a + Math.PI / 2,
          tx: 0.3,
          tz: 0.4,
          yaw: 0,
        });
      }
      for (let i = 0; i < 5; i++)
        b.block(
          (hash(i, 1, 948) - 0.5) * 1.1,
          -0.5 + 0.25 * i,
          -7.75 - 0.1 * (i % 2),
          1.7 - 0.2 * i,
          0.9,
          0.5,
          { mat: EARTH, tx: 0.65, tz: 0.7, roll: 0.5 * (hash(i, 2, 948) - 0.5), solid: i < 3 },
        );
      for (let i = 0; i < 6; i++)
        b.block(0, 0.3, 1 + i * 1.0, 0.13, 1.5 - i * 0.12, 0.13, {
          ...w,
          roll: (i % 2 ? 1 : -1) * (0.9 + 0.1 * i),
          pitch: 0.5,
          tx: 0.3,
          tz: 0.3,
        });
    },
  },
  fallen2: {
    far: 1,
    make: b => {
      log(b, 9, 0.34, 0.24, 0.1);
      log(b, 5, 0.2, 0.12, 0, 1.5);
    },
  },
  rotten: {
    make: b => {
      log(b, 4.5, 0.42, 0.38, -0.25);
      for (let i = 0; i < 8; i++)
        b.block(0.36 - 0.1 * (i % 3), 0.1 + 0.07 * (i % 4), -1.6 + i * 0.45, 0.24, 0.035, 0.2, {
          mat: STRAW,
          ...no,
          tx: 0.7,
          tz: 0.7,
        });
    },
  },
  stump: {
    make: b => {
      b.block(0, -0.3, 0, 0.95, 0.85, 0.95, { ...W, tx: 0.86, tz: 0.86 }).block(
        0,
        -0.3,
        0,
        0.95,
        0.84,
        0.95,
        { ...W, yaw: 0.785, tx: 0.86, tz: 0.86 },
      );
      for (let i = 0; i < 5; i++)
        b.block(Math.cos(i * 1.26) * 0.6, -0.15, Math.sin(i * 1.26) * 0.6, 0.6, 0.3, 0.22, {
          ...w,
          yaw: -i * 1.26,
          tx: 0.5,
        });
    },
  },
  axed: {
    make: b => {
      b.block(0, -0.3, 0, 0.8, 0.8, 0.8, { ...W, tx: 0.9, tz: 0.9 })
        .block(0.05, 0.44, 0, 0.05, 0.75, 0.05, { ...w, roll: -0.6 })
        .block(0.02, 0.45, 0, 0.2, 0.17, 0.04, { ...I, roll: -0.6 });
      for (let i = 0; i < 14; i++)
        b.block((hash(i, 1, 941) - 0.5) * 2.4, -0.02, (hash(i, 2, 941) - 0.5) * 2.4, 0.17, 0.04, 0.09, {
          mat: STRAW,
          ...no,
          yaw: i,
        });
    },
  },
  boulder: {
    far: 1,
    make: b =>
      b
        .block(0, -0.7, 0, 2.7, 1.9, 2.1, { ...S, tx: 0.55, tz: 0.6, yaw: 0.3, roll: 0.08 })
        .block(1.4, -0.5, 0.8, 1.2, 1.0, 1.1, { ...S, tx: 0.6, tz: 0.6, yaw: 1.1 })
        .block(-0.4, 0.5, 0.2, 1.6, 0.85, 1.3, { ...S, tx: 0.5, tz: 0.5, yaw: -0.4 }),
  },
  stones: {
    make: b => {
      for (let i = 0; i < 6; i++)
        b.block(
          (hash(i, 1, 942) - 0.5) * 2.6,
          -0.2,
          (hash(i, 2, 942) - 0.5) * 2.6,
          0.4 + 0.5 * hash(i, 3, 942),
          0.45,
          0.45,
          { ...S, solid: i < 2, yaw: i, tx: 0.6, tz: 0.6 },
        );
    },
  },
  ring: {
    make: b => {
      for (let i = 0; i < 17; i++) {
        const a = (i / 17) * 6.283 + 0.1 * hash(i, 1, 943),
          h = 0.07 + 0.09 * hash(i, 2, 943),
          x = Math.cos(a) * 1.5,
          z = Math.sin(a) * 1.5;
        b.block(x, -0.02, z, 0.025, h, 0.025, bone).block(
          x,
          h - 0.03,
          z,
          0.1 + h * 0.4,
          0.05,
          0.1 + h * 0.4,
          { mat: 13, glyph: -1, ...no, tx: 0.4, tz: 0.4 },
        );
      }
    },
  }, // toadstools
  cross: {
    far: 1,
    make: b =>
      b
        .block(0, -0.5, 0, 0.42, 2.9, 0.28, { mat: OLD, course: 0, glyph: 1, tx: 0.8, roll: 0.05 })
        .block(-0.08, 1.55, 0, 1.15, 0.34, 0.26, { mat: OLD, course: 0, roll: 0.05 })
        .block(0, -0.3, 0, 0.95, 0.55, 0.85, { mat: OLD, course: 0, tx: 0.9 }),
  },
  mile: {
    far: 1,
    make: b =>
      b.block(0, -0.5, 0, 0.55, 2.0, 0.5, {
        mat: OLD,
        course: 0,
        glyph: 1,
        tx: 0.86,
        tz: 0.9,
        seed: 0.13,
        roll: 0.09,
      }),
  },
  paving: {
    far: 1,
    make: b => {
      for (let i = 0; i < 26; i++)
        if (hash(i, 1, 944) > 0.3)
          b.block(
            ((i % 4) - 1.5) * 0.92,
            -0.28,
            (Math.floor(i / 4) - 3) * 0.85,
            0.85,
            0.32 + 0.09 * hash(i, 2, 944),
            0.8,
            {
              mat: OLD,
              course: 0,
              seed: hash(i, 3, 944),
              yaw: 0.1 * (hash(i, 4, 944) - 0.5),
              roll: 0.12 * (hash(i, 5, 944) - 0.5),
              ...no,
            },
          );
    },
  },
  grave: {
    make: b =>
      b
        .block(0, -0.2, 0, 0.75, 0.34, 1.7, { mat: EARTH, tx: 0.7, tz: 0.85, ...no })
        .block(0, -0.2, -0.95, 0.07, 1.15, 0.07, w)
        .block(0, 0.6, -0.95, 0.55, 0.07, 0.06, w),
  },
  camp: {
    make: b => {
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785;
        b.block(Math.cos(a) * 0.55, -0.08, Math.sin(a) * 0.55, 0.3, 0.24, 0.24, {
          ...S,
          yaw: -a,
          tx: 0.8,
          tz: 0.8,
          ...no,
        });
      }
      b.block(0, 0, 0, 0.6, 0.06, 0.1, { mat: BURNT, ...no }).block(0, 0.03, 0, 0.1, 0.06, 0.55, {
        mat: BURNT,
        ...no,
      });
      for (let i = 0; i < 7; i++)
        b.block(1.7 + 0.1 * i, -0.1, -1.1 + i * 0.36, 0.05, 1.75, 0.05, { ...w, roll: 0.85 });
      b.hex(
        [
          [1.2, -0.05, -1.3],
          [2.5, -0.05, -1.3],
          [2.5, -0.05, 1.3],
          [1.2, -0.05, 1.3],
          [1.3, 0.08, -1.2],
          [2.4, 0.08, -1.2],
          [2.4, 0.08, 1.2],
          [1.3, 0.08, 1.2],
        ],
        { mat: STRAW, ...no },
      );
    },
  },
  bower: {
    far: 1,
    make: b => {
      for (let i = 0; i < 11; i++)
        for (const s of [-1, 1])
          b.block(s * 1.25, -0.1, -1.6 + i * 0.32, 0.09, 2.15, 0.12, { ...w, roll: s * 0.6 });
      b.hex(
        [
          [-1.45, -0.1, -1.7],
          [-1.35, -0.1, -1.7],
          [-1.35, -0.1, 1.8],
          [-1.45, -0.1, 1.8],
          [-0.12, 1.75, -1.7],
          [0.0, 1.85, -1.7],
          [0.0, 1.85, 1.8],
          [-0.12, 1.75, 1.8],
        ],
        { mat: STRAW, ...no },
      ).hex(
        [
          [1.35, -0.1, -1.7],
          [1.45, -0.1, -1.7],
          [1.45, -0.1, 1.8],
          [1.35, -0.1, 1.8],
          [0.0, 1.85, -1.7],
          [0.12, 1.75, -1.7],
          [0.12, 1.75, 1.8],
          [0.0, 1.85, 1.8],
        ],
        { mat: STRAW, ...no },
      );
    },
  }, // somebody lives here, or did
  cart: { far: 1, make: b => cart(b, 0, 0, 0, 0, { broken: true }) },
  cords: {
    far: 1,
    make: b => {
      for (let i = 0; i < 24; i++) {
        const r = Math.floor(i / 8);
        b.block(((i % 8) - 3.5) * 0.27 + r * 0.05, r * 0.25 - 0.05, 0, 0.26, 0.24, 1.3, {
          ...w,
          seed: hash(i, 1, 945),
        });
      }
      for (const s of [-1, 1]) b.block(s * 1.2, -0.2, 0, 0.09, 1.3, 0.09, W);
      b.solidOnly([
        [-1.2, -0.1, -0.65],
        [1.2, -0.1, -0.65],
        [1.2, -0.1, 0.65],
        [-1.2, -0.1, 0.65],
        [-1.2, 0.72, -0.65],
        [1.2, 0.72, -0.65],
        [1.2, 0.72, 0.65],
        [-1.2, 0.72, 0.65],
      ]);
    },
  },
  clamp: {
    far: 1,
    make: b => {
      for (let j = 0; j < 5; j++)
        b.block(0, j * 0.42 - 0.25, 0, 3.6 - j * 0.68, 0.5, 3.6 - j * 0.68, {
          mat: j > 2 ? BURNT : EARTH,
          tx: 0.82,
          tz: 0.82,
          yaw: j * 0.6,
          solid: j < 3,
        });
      b.block(2.6, -0.1, 0.5, 0.05, 1.5, 0.05, { ...w, roll: 0.3 }).block(-2.4, -0.05, 1, 1.1, 0.35, 0.9, {
        mat: BURNT,
        ...no,
        tx: 0.5,
        tz: 0.5,
      });
    },
  },
  hives: {
    make: b => {
      b.block(0, 0.35, 0, 2.1, 0.08, 0.5, w);
      for (const s of [-1, 1]) b.block(s * 0.9, -0.3, 0, 0.1, 0.7, 0.1, w);
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++)
          b.block((i - 1) * 0.66, 0.42 + j * 0.15, 0, 0.46 - j * 0.09, 0.17, 0.46 - j * 0.09, {
            mat: STRAW,
            ...no,
            yaw: j,
            tx: 0.86,
            tz: 0.86,
          });
    },
  },
  snare: {
    make: b =>
      b
        .block(-0.5, -0.1, 0, 0.05, 0.75, 0.05, w)
        .block(0.5, -0.1, 0, 0.05, 0.75, 0.05, w)
        .block(0, 0.6, 0, 1.1, 0.045, 0.045, w)
        .block(0, 0.2, 0, 0.02, 0.42, 0.02, { mat: STRAW, ...no }),
  },
  antler: {
    make: b => {
      for (let i = 0; i < 4; i++)
        b.block(0.1 * i, 0.0, 0.16 * i - 0.3, 0.035, 0.28 - 0.03 * i, 0.035, {
          ...bone,
          roll: 0.5,
          pitch: 0.7,
          tx: 0.4,
          tz: 0.4,
        }).block(0.1 * i, 0, 0.16 * i - 0.3, 0.04, 0.04, 0.22, { ...bone, yaw: 0.55 });
    },
  },
  bones: {
    make: b => {
      skull(b, 0, 0, -0.7, 0.4);
      for (let i = 0; i < 6; i++)
        for (const e of [-1, 1])
          b.block(e * 0.14, -0.06, -0.3 + i * 0.13, 0.025, 0.3, 0.03, { ...bone, roll: e * 0.5, tx: 0.6 });
      b.block(0.4, -0.02, 0.6, 0.05, 0.05, 0.42, { ...bone, yaw: 1 }).block(
        -0.3,
        -0.02,
        0.7,
        0.05,
        0.05,
        0.4,
        { ...bone, yaw: 0.2 },
      );
    },
  },
  hung: {
    far: 1,
    make: b => {
      b.block(-1.1, -0.5, 0, 0.2, 4.4, 0.2, W)
        .block(1.1, -0.5, 0, 0.2, 4.4, 0.2, W)
        .block(0, 3.75, 0, 2.7, 0.18, 0.18, w)
        .block(0.3, 2.4, 0, 0.03, 1.4, 0.03, { mat: STRAW, ...no });
    },
  }, // the hold keeps it in good order
  stakes: {
    far: 1,
    make: b => {
      for (let i = 0; i < 9; i++)
        b.block((i - 4) * 0.42, -0.3, 0.1 * Math.sin(i * 2), 0.12, 1.75 + 0.2 * hash(i, 1, 946), 0.12, {
          ...W,
          solid: i % 2 === 0,
          tx: 0.2,
          tz: 0.2,
          pitch: 0.35,
        });
      b.block(0, 0.55, 0.15, 3.7, 0.08, 0.08, w);
    },
  },
  sword: {
    can: 'sword',
    make: b => {
      const o = { ...I, yaw: 0.4, pitch: 3.0 };
      b.block(0, 0.62, 0, 0.055, 0.85, 0.012, { ...o, tx: 0.6 })
        .block(0, 0.59, 0, 0.24, 0.03, 0.035, o)
        .block(0, 0.42, 0, 0.03, 0.19, 0.03, { ...w, yaw: 0.4, pitch: 3.0 });
    },
  },
  helmet: {
    can: 'helmet',
    make: b =>
      b
        .block(0, -0.05, 0, 0.27, 0.22, 0.31, { ...I, roll: 0.5, tx: 0.72, tz: 0.72 })
        .block(0.05, 0.09, 0, 0.18, 0.09, 0.2, { ...I, roll: 0.5, tx: 0.2, tz: 0.2 }),
  },
  arrows: {
    make: b => {
      for (let i = 0; i < 5; i++)
        b.block(hash(i, 1, 947) * 1.8 - 0.9, -0.1, hash(i, 2, 947) * 1.8 - 0.9, 0.014, 0.62, 0.014, {
          ...w,
          pitch: 0.35,
          roll: 0.3 * hash(i, 3, 947),
        });
    },
  },
  head: {
    far: 1,
    make: b =>
      b
        .block(0, -0.7, 0, 1.4, 1.9, 1.6, { mat: OLD, course: 0, tx: 0.84, tz: 0.8, roll: 0.35 })
        .block(0.2, 0.2, -0.75, 0.3, 0.55, 0.3, { mat: OLD, course: 0, tx: 0.6, roll: 0.35 })
        .block(0.05, 0.75, -0.7, 1.1, 0.2, 0.3, { mat: OLD, course: 0, roll: 0.35 }),
  },
  column: {
    far: 1,
    make: b => {
      for (let i = 0; i < 3; i++)
        for (const y of [0, 0.785])
          b.block(i * 1.45 - 1.5, 0.3, 0.1 * Math.sin(i * 3), 0.95, 1.3, 0.95, {
            mat: OLD,
            course: 0,
            roll: 1.57,
            pitch: y,
            seed: 0.1 + 0.2 * i,
            dz: 0,
          });
    },
  },
  ribbons: {
    make: b => {
      b.block(0, -0.3, 0, 0.09, 2.2, 0.09, { ...w, roll: 0.08 });
      for (let i = 0; i < 6; i++)
        b.block(0.1, 0.9 + i * 0.16, 0, 0.42, 0.09, 0.015, {
          mat: 10 + ((i * 5) % 16),
          glyph: -1,
          ...no,
          yaw: i * 1.05,
          roll: -0.5,
        });
      b.block(0.3, -0.05, 0.3, 0.2, 0.1, 0.2, { mat: EARTH, ...no, tx: 1.3, tz: 1.3 });
    },
  },
};
const DEEP = [
    'fallen',
    'fallen',
    'fallen2',
    'fallen2',
    'rotten',
    'rotten',
    'stump',
    'boulder',
    'boulder',
    'stones',
    'stones',
    'ring',
    'antler',
    'bones',
    'fallen',
  ],
  ODD = [
    'ribbons',
    'head',
    'column',
    'paving',
    'bower',
    'grave',
    'sword',
    'helmet',
    'arrows',
    'camp',
    'snare',
    'mile',
    'bones',
    'clamp',
    'column',
  ],
  ROAD = [
    'cross',
    'mile',
    'paving',
    'paving',
    'camp',
    'cart',
    'grave',
    'stump',
    'axed',
    'cords',
    'ribbons',
    'hung',
    'stones',
    'bones',
    'fallen2',
  ],
  NEAR = ['stump', 'stump', 'axed', 'cords', 'cords', 'clamp', 'hives', 'snare', 'stakes', 'fallen2', 'cart'];
function choose(i, j, x, z) {
  let near = 1e9,
    ruin = 1e9;
  for (const o of shiresNear(x, z, 160)) {
    for (const p of o.places) near = Math.min(near, Math.hypot(p.x - x, p.z - z));
    for (const q of o.ruins) ruin = Math.min(ruin, Math.hypot(q.x - x, q.z - z) - q.r);
  }
  if (near < 48 || ruin < 3 || brook(x, z).d < 9) return null;
  {
    const { m, e } = mere(x, z);
    if (m && e < m.r + 14) return null;
  }
  const r = road(x, z),
    n = hash(i, j, 781) < (near < 150 ? 0.7 : 0.8) ? 1 + (hash(i, j, 782) < 0.42) : 0;
  return [
    n,
    h => {
      const l = near < 150 ? NEAR : r < 15 && h(1) < 0.6 ? ROAD : h(1) > 0.88 ? ODD : DEEP;
      return l[Math.floor(h(2) * l.length)];
    },
  ];
}
export class Things extends Any {
  constructor(stage, mat, taken) {
    super(stage, mat, taken, { kinds: KINDS, choose, sample, road, waysNear });
  }
}
