// What people have dropped, buried, broken, left as an offering or simply put down, all over the desert: the same thing always lies in
// the same place, until somebody picks it up. More of it along the roads and near the towns, and thick on the ground where there was fighting.
import { Things as Any } from 'base/things.js';
import { Mason } from 'base/blocks.js';
import { DAUB, WOOD, BURNT, STRAW, IRON, EARTH, OLD, cart } from 'base/homes.js';
import { hash } from 'base/random.js';
import { sample, road, field, waysNear } from './land.js';
import { realmsNear } from './realm.js';

const BONE = DAUB,
  lie = { solid: false },
  I = { mat: IRON, ...lie },
  W = { mat: WOOD, ...lie },
  S = { mat: OLD, course: 0 },
  V = { ...S, glyph: 1 };
const sword = (b, x, y, z, yaw, pitch, L = 0.85) => {
  const o = { ...I, yaw, pitch };
  b.block(x, y, z, 0.055, L, 0.012, { ...o, tx: 0.6 })
    .block(x, y - 0.03, z, 0.24, 0.03, 0.035, o)
    .block(x, y - 0.2, z, 0.03, 0.19, 0.03, { mat: WOOD, ...lie, yaw, pitch });
};
const skull = (b, x, y, z, yaw) =>
  b
    .block(x, y, z, 0.15, 0.15, 0.19, { mat: BONE, yaw, tx: 0.8, tz: 0.8, ...lie })
    .block(x + 0.09 * Math.sin(yaw), y - 0.03, z + 0.09 * Math.cos(yaw), 0.09, 0.08, 0.08, {
      mat: BONE,
      yaw,
      ...lie,
    });
const ribs = (b, s, n) => {
  for (let i = 0; i < n; i++)
    for (const e of [-1, 1]) {
      const z = (i - n / 2) * 0.17 * s,
        h = (0.5 - 0.06 * Math.abs(i - n * 0.4)) * s;
      b.block(e * 0.21 * s, -0.08, z, 0.035 * s, h, 0.045 * s, {
        mat: BONE,
        roll: e * 0.35,
        tx: 0.6,
        ...lie,
      }).block(e * (0.21 * s - h * 0.34), h * 0.88 - 0.08, z, 0.03 * s, h * 0.45, 0.04 * s, {
        mat: BONE,
        roll: e * 1.05,
        tx: 0.5,
        ...lie,
      });
    }
  b.block(0, 0.42 * s, 0, 0.05 * s, 0.05 * s, n * 0.17 * s, { mat: BONE, ...lie });
};
const wheel = (b, x, y, z, R, yaw, roll) => {
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283;
    b.block(x, y, z, 0.07, 0.09, R * 0.54, { ...W });
    const q = b.p.length - 108;
    for (let k = q; k < b.p.length; k += 3) {
      let v = b.p[k + 1] - y + R - 0.09,
        u = b.p[k + 2] - z,
        w = b.p[k] - x;
      [v, u] = [v * Math.cos(a) - u * Math.sin(a), v * Math.sin(a) + u * Math.cos(a)];
      [v, w] = [v * Math.cos(roll) - w * Math.sin(roll), v * Math.sin(roll) + w * Math.cos(roll)];
      b.p[k] = x + w * Math.cos(yaw) + u * Math.sin(yaw);
      b.p[k + 1] = y + v;
      b.p[k + 2] = z - w * Math.sin(yaw) + u * Math.cos(yaw);
    }
  }
};
const head = b => {
  b.block(0, 0, 0, 0.62, 0.8, 0.7, { ...S, tx: 0.86, tz: 0.8 })
    .block(0, 0.3, -0.36, 0.13, 0.26, 0.12, { ...S, tx: 0.6 })
    .block(0, 0.55, -0.32, 0.5, 0.1, 0.12, S);
};
// name: { how big a circle it takes, how far it is seen, can: what one can take it as, make }
const KINDS = {
  sword: { can: 'sword', make: b => sword(b, 0, 0.62, 0, 0.4, 3.05) },
  sword2: { can: 'sword', make: b => sword(b, 0, 0.05, 0, 0, 1.52) },
  helmet: {
    can: 'helmet',
    make: b =>
      b
        .block(0, -0.05, 0, 0.27, 0.22, 0.31, { ...I, roll: 0.5, tx: 0.72, tz: 0.72 })
        .block(0.05, 0.09, 0, 0.18, 0.09, 0.2, { ...I, roll: 0.5, tx: 0.2, tz: 0.2 })
        .block(-0.06, -0.04, -0.15, 0.05, 0.2, 0.03, { ...I, roll: 0.5 }),
  },
  plates: {
    can: 'armour',
    make: b =>
      b
        .block(0, -0.05, 0, 0.46, 0.5, 0.22, { ...I, pitch: -1.2, tx: 0.8, tz: 0.6 })
        .block(-0.34, -0.03, 0.1, 0.2, 0.14, 0.22, { ...I, tx: 0.5, tz: 0.6, yaw: 0.4 })
        .block(0.36, -0.04, 0.3, 0.2, 0.13, 0.2, { ...I, tx: 0.5, tz: 0.6, yaw: 1 }),
  },
  shield: {
    make: b =>
      b
        .block(0, -0.1, 0, 0.9, 0.05, 0.9, { ...W, roll: 0.25, yaw: 0.7 })
        .block(0, -0.02, 0, 0.2, 0.1, 0.2, { ...I, roll: 0.25, tx: 0.5, tz: 0.5 }),
  },
  arrows: {
    make: b => {
      for (let i = 0; i < 7; i++) {
        const x = hash(i, 1, 771) * 1.8 - 0.9,
          z = hash(i, 2, 771) * 1.8 - 0.9;
        b.block(x, -0.1, z, 0.014, 0.62, 0.014, {
          ...W,
          pitch: 0.35 + 0.3 * hash(i, 3, 771),
          roll: 0.2,
        }).block(x + 0.1, 0.4, z + 0.2, 0.05, 0.12, 0.006, { mat: BONE, pitch: 0.5, ...lie });
      }
    },
  },
  spears: {
    make: b => {
      for (let i = 0; i < 3; i++)
        b.block(i * 0.4 - 0.4, -0.2, 0.2 * i, 0.03, 1.5 + 0.4 * i, 0.03, {
          ...W,
          roll: 0.3 - 0.25 * i,
          pitch: 0.2 * i,
        });
    },
  },
  skull: {
    make: b => {
      skull(b, 0, 0, 0, 0.5);
      b.block(0.3, -0.02, 0.1, 0.05, 0.05, 0.42, { mat: BONE, yaw: 1, ...lie }).block(
        -0.2,
        -0.02,
        0.24,
        0.05,
        0.05,
        0.36,
        { mat: BONE, yaw: 0.2, ...lie },
      );
    },
  },
  someone: {
    make: b => {
      ribs(b, 0.62, 7);
      skull(b, 0, 0, -0.62, 3);
      for (const e of [-1, 1])
        b.block(e * 0.1, -0.02, 0.75, 0.05, 0.05, 0.8, { mat: BONE, yaw: e * 0.12, ...lie }).block(
          e * 0.33,
          -0.02,
          -0.05,
          0.04,
          0.04,
          0.6,
          { mat: BONE, yaw: e * 0.4, ...lie },
        );
      b.block(0.42, -0.02, 0.35, 0.34, 0.22, 0.26, { mat: EARTH, tx: 0.8, tz: 0.7, yaw: 0.4, ...lie });
    },
  },
  beast: {
    far: 1,
    make: b => {
      ribs(b, 2.2, 9);
      b.block(0, 0.1, -2.3, 0.4, 0.42, 0.95, { mat: BONE, tz: 0.7, tx: 0.7, pitch: 0.2, ...lie });
      for (const e of [-1, 1])
        b.block(e * 0.3, 0.42, -2.2, 0.09, 0.9, 0.09, {
          mat: BONE,
          roll: -e * 0.9,
          tx: 0.3,
          tz: 0.3,
          ...lie,
        });
    },
  },
  pot: {
    make: b =>
      b
        .block(0, -0.12, 0, 0.42, 0.3, 0.42, { mat: EARTH, tx: 1.3, tz: 1.3, ...lie })
        .block(0, 0.18, 0, 0.54, 0.24, 0.54, { mat: EARTH, tx: 0.45, tz: 0.45, ...lie })
        .block(0, 0.42, 0, 0.24, 0.1, 0.24, { mat: EARTH, tx: 1.2, tz: 1.2, ...lie }),
  },
  shards: {
    make: b => {
      for (let i = 0; i < 9; i++)
        b.block(
          hash(i, 1, 772) - 0.5,
          -0.04,
          hash(i, 2, 772) - 0.5,
          0.2 * hash(i, 3, 772) + 0.06,
          0.13,
          0.025,
          { mat: EARTH, yaw: i * 2, pitch: 1.2 * hash(i, 4, 772), tx: 0.6, ...lie },
        );
      b.block(0.1, -0.1, 0, 0.36, 0.26, 0.36, { mat: EARTH, roll: 0.7, tx: 1.2, tz: 1.2, ...lie });
    },
  },
  wheel: {
    make: b => {
      wheel(b, 0, 0.42, 0, 0.55, 0.3, 0.22);
    },
  },
  cart: { far: 1, make: b => cart(b, 0, 0, 0, 0, { broken: true }) },
  mile: {
    far: 1,
    make: b =>
      b
        .block(0, -0.5, 0, 0.55, 1.75, 0.34, { ...V, tx: 0.86, tz: 0.9, seed: 0.13 })
        .block(0, -0.2, 0, 0.8, 0.34, 0.6, { ...S, tx: 0.9, tz: 0.9 }),
  },
  mile2: {
    far: 1,
    make: b => b.block(0, -0.4, 0, 0.5, 1.5, 0.32, { ...V, roll: 0.42, tx: 0.86, seed: 0.77 }),
  },
  cairn: {
    make: b => {
      for (let i = 0; i < 13; i++) {
        const a = i * 2.4,
          r = 0.62 * Math.sqrt(1 - i / 14);
        b.block(Math.cos(a) * r, -0.08 + i * 0.075, Math.sin(a) * r, 0.42, 0.24, 0.34, {
          ...S,
          yaw: a,
          tx: 0.82,
          tz: 0.82,
          roll: 0.1,
          ...lie,
        });
      }
      b.block(0, 0.8, 0, 0.035, 0.95, 0.035, W).block(0.17, 1.42, 0, 0.32, 0.24, 0.02, {
        mat: 13,
        glyph: -1,
        ...lie,
      });
    },
  },
  shrine: {
    far: 1,
    make: b => {
      b.block(0, -0.3, 0, 1.15, 0.95, 0.9, { ...V, seed: 0.31 })
        .block(0, 0.65, 0.2, 1.1, 0.75, 0.4, { ...V, seed: 0.55 })
        .block(0, 1.4, 0.02, 1.4, 0.2, 0.95, S)
        .block(0, 0.65, -0.12, 0.16, 0.4, 0.14, { mat: EARTH, tx: 0.7, ...lie });
      for (let i = 0; i < 5; i++)
        b.block(-0.4 + i * 0.2, 0.65, -0.3 + 0.1 * (i % 2), 0.06, 0.08 + 0.1 * hash(i, 1, 773), 0.06, {
          mat: i % 2 ? DAUB : EARTH,
          ...lie,
        });
      for (let i = 0; i < 4; i++)
        b.block(-0.55 + i * 0.36, 0.95, -0.46, 0.1, 0.46, 0.015, { mat: 10 + i * 3, glyph: -1, ...lie });
    },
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
          ...lie,
        });
      }
      b.block(0, 0, 0, 0.6, 0.06, 0.1, { mat: BURNT, ...lie })
        .block(0, 0.03, 0, 0.1, 0.06, 0.55, { mat: BURNT, ...lie })
        .block(1.6, -0.04, 0.3, 0.7, 0.1, 1.8, { mat: 15, glyph: -1, yaw: 0.3, tx: 0.95, ...lie })
        .block(1.4, 0.02, -0.6, 0.4, 0.2, 0.26, { mat: STRAW, yaw: 0.3, tx: 0.8, tz: 0.7, ...lie })
        .block(-0.8, -0.05, 0.7, 0.2, 0.2, 0.2, { mat: IRON, ...lie });
    },
  },
  tent: {
    far: 1,
    make: b => {
      for (const s of [-1, 1]) b.block(0, -0.2, s * 1.3, 0.07, 2.1, 0.07, { ...W, roll: 0.12 * s });
      b.hex(
        [
          [-1.7, 0.02, -1.4],
          [-1.7, 0.02, 1.4],
          [0.1, 1.8, 1.3],
          [-0.1, 1.8, -1.3],
          [-1.67, 0.05, -1.4],
          [-1.67, 0.05, 1.4],
          [0.13, 1.83, 1.3],
          [-0.07, 1.83, -1.3],
        ],
        { mat: 15, glyph: -1, ...lie },
      ).hex(
        [
          [1.6, -0.05, -1.4],
          [1.2, 0.02, 0.2],
          [0.05, 1.8, 0],
          [-0.1, 1.8, -1.3],
          [1.57, -0.02, -1.4],
          [1.17, 0.05, 0.2],
          [0.02, 1.83, 0],
          [-0.13, 1.83, -1.3],
        ],
        { mat: 15, glyph: -1, ...lie },
      );
    },
  },
  chest: {
    make: b =>
      b
        .block(0, -0.1, 0, 0.85, 0.42, 0.48, W)
        .block(0, 0.3, 0.3, 0.86, 0.08, 0.5, { ...W, pitch: -1.1 })
        .block(0.3, -0.06, -0.5, 0.1, 0.1, 0.1, I),
  },
  bricks: {
    far: 1,
    make: b => {
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 5 - j; i++)
          b.block((i - (4 - j) / 2) * 0.5, j * 0.27 - 0.06, 0.05 * hash(i, j, 774), 0.47, 0.26, 0.4, {
            ...S,
            yaw: 0.12 * (hash(j, i, 774) - 0.5),
            seed: hash(i, j, 775),
          });
      b.block(1.8, -0.1, 0.5, 0.5, 0.26, 0.4, { ...S, yaw: 0.8 });
    },
  },
  drum: {
    far: 1,
    make: b => {
      for (const y of [0, 0.52, 1.05])
        b.block(0, -0.35, 0, 1.5, 1.1, 1.5, { ...V, yaw: y, tx: 0.98, tz: 0.98, seed: 0.2 + y * 0.3 });
    },
  },
  drums: {
    far: 1,
    make: b => {
      for (let i = 0; i < 4; i++)
        for (const y of [0, 0.785])
          b.block(i * 1.55 - 2.3, 0.42, 0.12 * Math.sin(i * 3), 1.15, 1.35, 1.15, {
            ...S,
            roll: 1.57,
            pitch: y,
            seed: 0.1 + 0.2 * i,
            dz: 0,
          });
    },
  },
  block: {
    far: 1,
    make: b => b.block(0, -0.3, 0, 1.9, 1.15, 1.2, { ...V, roll: 0.16, tx: 0.96, tz: 0.95, seed: 0.44 }),
  },
  stub: {
    far: 1,
    make: b => {
      for (let i = 0; i < 6; i++) {
        const h = 0.5 + 1.7 * hash(i, 1, 776);
        b.block((i - 2.5) * 1.05, -0.6, 0, 1.04, 0.6 + h, 0.7, {
          mat: OLD,
          course: 0.45,
          glyph: 1,
          seed: hash(i, 2, 776),
        });
      }
      b.block(1.2, -0.1, 1.4, 0.7, 0.4, 0.5, { ...S, yaw: 0.7, roll: 0.2 });
    },
  },
  corner: {
    far: 1,
    make: b => {
      for (let i = 0; i < 4; i++) {
        b.block(i * 1.0, -0.6, 0, 1.02, 2.4 - 0.5 * i, 0.6, {
          mat: OLD,
          course: 0.45,
          glyph: 1,
          seed: 0.2 * i,
        }).block(-0.25, -0.6, i * 1.0 + 0.6, 0.6, 2.2 - 0.55 * i, 1.02, {
          mat: OLD,
          course: 0.45,
          glyph: 1,
          seed: 0.1 + 0.2 * i,
        });
      }
    },
  },
  steps: {
    far: 1,
    make: b => {
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 4; j++) {
          const dip = 0.09 * Math.exp(-(((j - 2.1) / 0.8) ** 2));
          b.block((j - 1.5) * 0.6, -0.6, i * 0.36, 0.6, 0.6 + (i + 1) * 0.2 - dip, 0.38, {
            ...S,
            seed: hash(i, 1, 777),
            dz: 0,
          });
        }
    },
  },
  face: {
    far: 1,
    make: b => {
      b.r();
      const h = new Mason(0.3);
      head(h);
      for (let i = 0; i < h.p.length; i += 3) {
        const x = h.p[i] * 2.2,
          y = h.p[i + 1] * 2.2 - 0.6,
          z = h.p[i + 2] * 2.2,
          c = Math.cos(0.4),
          s = Math.sin(0.4),
          nx = h.n[i],
          ny = h.n[i + 1];
        b.p.push(x * c - y * s, x * s + y * c, z);
        b.n.push(nx * c - ny * s, nx * s + ny * c, h.n[i + 2]);
      }
      b.f.push(...h.f.map(v => v * 2.2));
      b.m.push(...h.m);
    },
  },
  hand: {
    far: 1,
    make: b => {
      b.block(0, -0.7, 0, 0.75, 1.5, 0.42, { ...S, tx: 1.2 });
      for (let i = 0; i < 4; i++)
        b.block(-0.34 + i * 0.23, 0.78, 0, 0.19, 0.75 - 0.12 * Math.abs(i - 1.4), 0.24, {
          ...S,
          tx: 0.8,
          pitch: i === 3 ? 0.7 : 0.05,
          seed: 0.3,
        });
      b.block(0.5, 0.1, 0, 0.22, 0.75, 0.26, { ...S, roll: -0.55, tx: 0.8 });
    },
  },
  robot: {
    make: b => {
      b.block(0, -0.15, 0, 0.42, 0.62, 0.28, { ...I, pitch: -0.9, tx: 1.15 })
        .block(0, 0.12, -0.46, 0.2, 0.24, 0.22, { ...I, pitch: -0.7, tx: 0.8 })
        .block(0.45, -0.05, -0.1, 0.1, 0.1, 0.62, { ...I, yaw: 0.6 })
        .block(0.72, -0.02, 0.24, 0.05, 0.05, 0.26, { ...I, yaw: 0.2 })
        .block(-0.4, -0.06, 0.2, 0.1, 0.1, 0.66, { ...I, yaw: -0.4 });
      for (const s of [-1, 1]) b.block(s * 0.13, -0.06, 0.75, 0.12, 0.12, 0.85, { ...I, yaw: s * 0.12 });
    },
  },
  arm: {
    make: b => {
      b.block(0, -0.3, 0, 0.12, 0.85, 0.12, { ...I, roll: 0.15 }).block(0, 0.5, 0, 0.15, 0.16, 0.08, I);
      for (let i = 0; i < 4; i++)
        b.block(-0.06 + i * 0.04, 0.64, 0, 0.028, 0.16, 0.03, { ...I, pitch: 0.4 * hash(i, 1, 778) });
    },
  },
  gears: {
    make: b => {
      for (const [x, z, r, t] of [
        [0, 0, 0.5, 0.15],
        [0.7, 0.3, 0.3, 0.5],
        [-0.4, 0.7, 0.22, 0],
      ])
        for (let i = 0; i < 4; i++)
          b.block(x, -0.05, z, r * 2, 0.09, r * 0.62, { ...I, yaw: i * 0.785, roll: t });
    },
  },
  mast: {
    far: 1,
    make: b => {
      b.block(0, -0.6, 0, 0.3, 7.5, 0.3, { ...I, tx: 0.4, tz: 0.4, roll: 0.09 });
      for (let i = 0; i < 4; i++)
        b.block(-0.1 * i, 2.4 + i * 1.2, 0, 1.6 - 0.3 * i, 0.07, 0.07, { ...I, yaw: i * 0.8 });
    },
  },
  scarf: {
    make: b =>
      b
        .block(0, -0.3, 0, 0.05, 1.7, 0.05, { ...W, roll: 0.16 })
        .block(0.05, 1.02, 0, 0.62, 0.3, 0.02, { mat: 14, glyph: -1, ...lie, yaw: 0.2 })
        .block(-0.14, 0.8, 0.02, 0.2, 0.34, 0.02, { mat: 13, glyph: -1, ...lie }),
  },
  ladder: {
    make: b => {
      for (const s of [-1, 1]) b.block(s * 0.24, -0.02, 0, 0.06, 0.06, 2.6, { ...W, yaw: 0.02 * s });
      for (let i = 0; i < 6; i++) if (i !== 2) b.block(0, 0, -1.1 + i * 0.44, 0.5, 0.04, 0.05, W);
    },
  },
  stool: {
    make: b => {
      b.block(0, 0.34, 0, 0.42, 0.07, 0.36, { ...W, roll: 0.05 });
      for (const [x, z] of [
        [-1, -1],
        [1, -1],
        [1, 1],
      ])
        b.block(x * 0.16, -0.08, z * 0.13, 0.05, 0.44, 0.05, W);
      b.block(0.5, -0.06, 0.2, 0.18, 0.16, 0.18, { mat: EARTH, tx: 1.2, tz: 1.2, ...lie });
    },
  },
  grave: {
    make: b =>
      b
        .block(0, -0.14, 0.7, 0.75, 0.34, 1.6, { mat: 0, tx: 0.6, tz: 0.85, ...lie })
        .block(0, -0.3, -0.2, 0.42, 1.15, 0.16, { ...V, roll: 0.13, tx: 0.8 }),
  },
};
const ROAD = [
    'wheel',
    'mile',
    'mile2',
    'cairn',
    'shrine',
    'camp',
    'pot',
    'shards',
    'cart',
    'skull',
    'scarf',
    'beast',
    'stool',
    'chest',
    'grave',
    'shards',
    'block',
    'ladder',
  ],
  WILD = [
    'someone',
    'drum',
    'drums',
    'block',
    'stub',
    'corner',
    'steps',
    'face',
    'hand',
    'robot',
    'arm',
    'gears',
    'mast',
    'beast',
    'tent',
    'camp',
    'grave',
    'cairn',
    'sword',
    'shards',
    'helmet',
    'scarf',
    'skull',
    'stub',
    'block',
  ],
  WAR = [
    'sword2',
    'sword',
    'helmet',
    'plates',
    'shield',
    'arrows',
    'arrows',
    'spears',
    'skull',
    'someone',
    'someone',
    'scarf',
    'robot',
    'grave',
    'helmet',
    'arm',
  ],
  TOWN = [
    'bricks',
    'pot',
    'shards',
    'stool',
    'ladder',
    'bricks',
    'chest',
    'wheel',
    'block',
    'pot',
    'drum',
    'gears',
    'steps',
  ];
// What lies in one square: nothing, one thing, or a few.
function choose(i, j, mx, mz) {
  const war = field(mx, mz),
    r = road(mx, mz);
  let near = 1e9,
    ruin = 1e9;
  for (const o of realmsNear(mx, mz, 160)) {
    for (const p of o.places) near = Math.min(near, Math.hypot(p.x - mx, p.z - mz));
    for (const q of o.ruins) ruin = Math.min(ruin, Math.hypot(q.x - mx, q.z - mz) - q.r);
  }
  if (near < 50 || ruin < 4) return null;
  const town = near < 130,
    n =
      war > 0.4
        ? 2 + Math.floor(3 * hash(i, j, 781))
        : hash(i, j, 782) < (town ? 0.8 : r < 26 ? 0.72 : ruin < 60 ? 0.78 : 0.54)
          ? 1 + (hash(i, j, 783) < 0.3)
          : 0;
  return [
    n,
    h => {
      const l = war > 0.4 && h(1) < 0.86 ? WAR : town ? TOWN : r < 26 ? ROAD : WILD;
      return l[Math.floor(h(2) * l.length)];
    },
  ];
}
export class Things extends Any {
  constructor(stage, mat, taken) {
    super(stage, mat, taken, { kinds: KINDS, choose, sample, road, waysNear });
  }
}
