// Everyday things, built with a Mason in the stuff of homes.js: what people use, drop, lose and leave lying, and the few plain buildings
// of those who live by themselves. None of it is worth anything. It is there because somebody was.
import { hash } from './random.js';
import { STONE, DAUB, WOOD, BURNT, GLOW, STRAW, IRON, EARTH } from './homes.js';

const no = { solid: false },
  w = { mat: WOOD, ...no },
  W = { mat: WOOD },
  S = { mat: STONE, course: -1 },
  s = { ...S, ...no },
  I = { mat: IRON, ...no },
  T = { mat: STRAW, ...no },
  E = { mat: EARTH, ...no },
  B = { mat: DAUB, ...no };
export const rag = (dye, o) => ({ mat: 10 + dye, glyph: -1, ...no, ...o });
// The same Mason with everything moved to (x, y, z) and turned. Goods can then be put down anywhere in something larger.
export function put(b, x, y, z, yaw = 0) {
  const c = Math.cos(yaw),
    n = Math.sin(yaw),
    P = (u, v, t) => [x + u * c + t * n, y + v, z - u * n + t * c],
    o = {
      block(u, v, t, a, h, d, m = {}) {
        b.block(...P(u, v, t), a, h, d, { ...m, yaw: yaw + (m.yaw ?? 0) });
        return o;
      },
      hex(q, m) {
        b.hex(
          q.map(p => P(...p)),
          m,
        );
        return o;
      },
      solidOnly(q) {
        b.solidOnly(q.map(p => P(...p)));
        return o;
      },
    };
  return o;
}
const put2 = (b, x, z) => put(b, x, 0, z);
// A straight stick from one point to another, r thick.
export function stick(b, p, q, r = 0.03, o = w) {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
    l = Math.hypot(...d) || 1,
    flat = Math.hypot(d[0], d[2]) / l,
    u = flat > 0.05 ? [-d[2] / l / flat, 0, d[0] / l / flat] : [1, 0, 0],
    v = [u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]].map(k => k / l);
  const at = (e, a, c, k) => e.map((m, i) => m + (u[i] * a + v[i] * c) * r * k);
  b.hex(
    [
      ...[
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([a, c]) => at(p, a, c, 1)),
      ...[
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([a, c]) => at(q, a, c, o.thin ?? 0.8)),
    ],
    o,
  );
  return b;
}

// ------------------------------------------------------------------ single things
// A wagon wheel standing at (x, y, z) and leaning: roll 0 upright, 1.5 flat on its side. gone: which share of it has rotted away.
export function wheel(b, R = 0.5, roll = 0.25, gone = 0) {
  const n = 12,
    C = Math.cos(roll),
    D = Math.sin(roll),
    P = (r, a, x) => {
      const y = Math.cos(a) * r + R,
        z = Math.sin(a) * r;
      return [x * C + y * D, y * C - x * D, z];
    };
  for (let i = 0; i < n * (1 - gone); i++) {
    const a = (i / n) * 6.283 + 2.2,
      c = ((i + 1) / n) * 6.283 + 2.2;
    b.hex(
      [
        P(R * 0.86, a, -0.035),
        P(R * 0.86, c, -0.035),
        P(R * 0.86, c, 0.035),
        P(R * 0.86, a, 0.035),
        P(R, a, -0.035),
        P(R, c, -0.035),
        P(R, c, 0.035),
        P(R, a, 0.035),
      ],
      { ...w, seed: 0.4 },
    );
    if (i % 2 === 0) stick(b, P(0.05, a, 0), P(R * 0.88, a, 0), 0.02);
  }
  for (const a of [0, 0.785])
    b.hex(
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]
        .map(([u, v]) => P(0.085 * Math.SQRT2, Math.atan2(v, u) + a, -0.09))
        .concat(
          [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ].map(([u, v]) => P(0.085 * Math.SQRT2, Math.atan2(v, u) + a, 0.09)),
        ),
      w,
    );
}
export const barrel = (b, solid = true) => {
  for (const yaw of [0, 0.785])
    b.block(0, 0, 0, 0.46, 0.42, 0.46, { ...W, solid: solid && !yaw, yaw, tx: 1.22, tz: 1.22 }).block(
      0,
      0.42,
      0,
      0.56,
      0.42,
      0.56,
      { ...w, yaw, tx: 0.82, tz: 0.82 },
    );
  for (const y of [0.16, 0.62])
    for (const yaw of [0, 0.785]) b.block(0, y, 0, 0.54, 0.05, 0.54, { ...I, yaw });
};
export const bucket = (b, tip) => {
  if (tip) b.block(0, 0.13, 0, 0.26, 0.28, 0.26, { ...w, roll: 1.45, tx: 1.2, tz: 1.2 });
  else {
    b.block(0, 0, 0, 0.24, 0.28, 0.24, { ...w, tx: 1.25, tz: 1.25 });
    stick(b, [-0.14, 0.27, 0], [0, 0.45, 0.02], 0.008, I);
    stick(b, [0.14, 0.27, 0], [0, 0.45, 0.02], 0.008, I);
  }
};
export const basket = b =>
  b
    .block(0, 0, 0, 0.36, 0.22, 0.36, { ...T, tx: 1.25, tz: 1.25 })
    .block(0, 0.22, 0, 0.5, 0.05, 0.5, { ...w, yaw: 0.4 });
export const sack = (b, dye = 14) =>
  b
    .block(0, -0.02, 0, 0.42, 0.34, 0.34, { ...T, tx: 0.86, tz: 0.8 })
    .block(0.02, 0.3, 0, 0.32, 0.16, 0.24, { ...T, tx: 0.4, tz: 0.4 })
    .block(0.02, 0.42, 0, 0.1, 0.03, 0.1, rag(dye));
export const stool = b => {
  b.block(0, 0.36, 0, 0.38, 0.06, 0.34, w);
  for (const [x, z] of [
    [-1, -1],
    [1, -1],
    [0, 1],
  ])
    stick(b, [x * 0.17, -0.05, z * 0.14], [x * 0.11, 0.38, z * 0.09], 0.024);
};
export const bench = b => {
  b.block(0, 0.36, 0, 1.5, 0.08, 0.32, w);
  for (const x of [-0.55, 0.55]) b.block(x, -0.1, 0, 0.1, 0.48, 0.26, W);
};
// Blown down and trodden on. thick: how much stouter than twigs, where grass would hide them.
export const twigs = (b, n = 9, r = 0.7, k = 0, thick = 1.25) => {
  for (let i = 0; i < n; i++) {
    const h = q => hash(i, q, 1201 + k),
      a = h(1) * 6.283,
      l = 0.16 + 0.4 * h(2),
      x = (h(3) - 0.5) * 2 * r,
      z = (h(4) - 0.5) * 2 * r,
      c = Math.cos(a) * l,
      d = Math.sin(a) * l;
    stick(b, [x - c, 0.015, z - d], [x + c, 0.03 + 0.05 * h(5), z + d], (0.011 + 0.01 * h(6)) * thick);
    if (h(7) > 0.5)
      stick(b, [x, 0.03, z], [x + d * 0.6 + c * 0.4, 0.08 * thick, z - c * 0.6 + d * 0.4], 0.008 * thick);
  }
};
export const billets = (b, n = 5, r = 0.5, k = 0) => {
  for (let i = 0; i < n; i++) {
    const h = q => hash(i, q, 1211 + k);
    b.block((h(1) - 0.5) * 2 * r, 0, (h(2) - 0.5) * 2 * r, 0.12, 0.11, 0.42, {
      ...w,
      yaw: h(3) * 3.1,
      tx: 0.6,
      seed: h(4),
    });
  }
};
export const chips = (b, n = 12, r = 0.8, k = 0) => {
  for (let i = 0; i < n; i++)
    b.block(
      (hash(i, 1, 1221 + k) - 0.5) * 2 * r,
      -0.01,
      (hash(i, 2, 1221 + k) - 0.5) * 2 * r,
      0.12,
      0.03,
      0.06,
      { ...T, yaw: i },
    );
};
// A row of split logs, stacked to dry against something: L long, H high, with a post at each end.
export function stacked(b, L = 2, H = 0.9) {
  for (let j = 0; j * 0.17 < H; j++)
    for (let i = 0; i * 0.19 < L; i++) {
      const k = hash(i, j, 1231);
      if (j * 0.17 > H - 0.4 && k < 0.35) continue;
      b.block(-L / 2 + 0.1 + i * 0.19 + 0.08 * (j % 2), j * 0.165, 0.05 * (k - 0.5), 0.17, 0.16, 0.44, {
        ...w,
        tx: 0.75,
        seed: k,
      });
    }
  for (const x of [-1, 1]) b.block(x * (L / 2 + 0.08), -0.15, 0, 0.08, H + 0.35, 0.08, w);
  b.solidOnly([
    [-L / 2, 0, -0.22],
    [L / 2, 0, -0.22],
    [L / 2, 0, 0.22],
    [-L / 2, 0, 0.22],
    [-L / 2, H, -0.22],
    [L / 2, H, -0.22],
    [L / 2, H, 0.22],
    [-L / 2, H, 0.22],
  ]);
}
export function axe(b, x = 0, y = 0, z = 0, lean = -0.6) {
  const c = Math.cos(lean),
    n = Math.sin(lean);
  stick(b, [x, y, z], [x - n * 0.72, y + c * 0.72, z], 0.018);
  b.block(x, y - 0.03, z, 0.17, 0.13, 0.035, { ...I, roll: lean, tx: 0.8 });
}
export const chopping = b => {
  for (const yaw of [0, 0.785])
    b.block(0, -0.15, 0, 0.52, 0.62, 0.52, { ...W, solid: !yaw, yaw, tx: 0.95, tz: 0.95 });
  axe(b, 0.06, 0.5, 0);
  chips(b, 16, 0.9);
  billets(b, 5, 0.9);
};
export const horse = b => {
  for (const x of [-0.6, 0.6])
    for (const e of [-1, 1]) stick(b, [x, -0.05, e * 0.32], [x, 0.95, -e * 0.24], 0.035, W);
  b.block(0, 0.62, 0, 1.6, 0.18, 0.18, w);
  stick(b, [0.1, 0.8, -0.5], [0.1, 0.92, 0.5], 0.014, I);
  b.block(0.1, 0.76, 0, 0.012, 0.13, 0.85, I);
  chips(b, 10, 0.6, 3);
}; // sawhorse, with the saw left in the log
export const hide = b => {
  for (const x of [-0.75, 0.75]) b.block(x, -0.2, 0, 0.07, 2.1, 0.07, w);
  for (const y of [0.25, 1.7]) b.block(0, y, 0, 1.7, 0.06, 0.06, w);
  const flap = (x, y, X, Y, a, c, m = E, z = 0) =>
    b.hex(
      [
        [x - a, y, z],
        [x + a, y, z],
        [x + a, y, z + 0.02],
        [x - a, y, z + 0.02],
        [X - c, Y, z],
        [X + c, Y, z],
        [X + c, Y, z + 0.02],
        [X - c, Y, z + 0.02],
      ],
      m,
    );
  flap(0, 0.62, 0, 1.05, 0.3, 0.44);
  flap(0, 1.05, 0, 1.38, 0.44, 0.36);
  flap(0, 1.38, 0, 1.62, 0.2, 0.1);
  flap(0, 0.42, 0, 0.62, 0.05, 0.12);
  for (const e of [-1, 1]) {
    flap(e * 0.52, 0.42, e * 0.24, 0.7, 0.05, 0.13);
    flap(e * 0.3, 1.25, e * 0.56, 1.52, 0.12, 0.05);
  }
  flap(0, 0.66, 0, 0.95, 0.1, 0.24, { ...T, seed: 0.3 }, -0.012);
  flap(0, 0.95, 0, 1.3, 0.24, 0.12, { ...T, seed: 0.3 }, -0.012); // the skin of a deer, legs and all, and a paler belly
  for (const [x, y] of [
    [-0.5, 0.45],
    [0.5, 0.45],
    [-0.55, 1.5],
    [0.55, 1.5],
  ])
    stick(b, [x, y, 0.01], [x * 1.45, y + (y > 1 ? 0.18 : -0.18), 0], 0.007, T);
};
export const skull = b =>
  b
    .block(0, 0, 0, 0.15, 0.15, 0.19, { ...B, tx: 0.8, tz: 0.8 })
    .block(0, -0.02, -0.13, 0.09, 0.09, 0.12, { ...B, tx: 0.8 });
export const antlers = (b, x, y, z) => {
  for (const e of [-1, 1]) {
    const o = { ...B, thin: 0.5 };
    stick(b, [x + e * 0.05, y, z], [x + e * 0.28, y + 0.3, z - 0.12], 0.018, o);
    stick(b, [x + e * 0.28, y + 0.3, z - 0.12], [x + e * 0.24, y + 0.58, z - 0.1], 0.014, o);
    stick(b, [x + e * 0.17, y + 0.16, z - 0.06], [x + e * 0.12, y + 0.4, z - 0.18], 0.012, o);
    stick(b, [x + e * 0.28, y + 0.3, z - 0.12], [x + e * 0.46, y + 0.46, z - 0.14], 0.012, o);
  }
  put(b, x, y - 0.12, z - 0.02).block(0, 0, 0, 0.13, 0.17, 0.1, { ...B, tx: 1.1 });
};
export const spade = (b, lean = 0.2) => {
  stick(b, [0, 0, 0], [0, 1.25, lean], 0.017);
  b.block(0, -0.12, -0.02, 0.2, 0.3, 0.02, { ...I, pitch: lean * 0.8 });
};
export const rock = (b, r, k, solid = r > 0.35) => {
  const h = q => hash(k, q, 1241);
  b.block(0, -r * 0.45, 0, r * 2, r * (1 + 0.5 * h(1)), r * 1.6, {
    ...S,
    solid,
    tx: 0.45 + 0.25 * h(2),
    tz: 0.5 + 0.2 * h(3),
    roll: 0.2 * (h(4) - 0.5),
    seed: h(5),
  }).block(r * 0.5 * (h(6) - 0.5), -r * 0.4, r * 0.3, r * 1.5, r * (0.9 + 0.6 * h(7)), r * 1.7, {
    ...s,
    yaw: 0.8 + h(8),
    tx: 0.5,
    tz: 0.45,
    seed: h(5),
  });
};
const boot = (b, x, z, yaw, down) =>
  put(b, x, 0, z, yaw)
    .block(0, 0, -0.06, 0.1, 0.08, 0.27, { mat: BURNT, ...no, tx: 0.85 })
    .block(0, down ? 0.02 : 0.06, 0.05, 0.1, 0.2, 0.11, { mat: BURNT, ...no, pitch: down ? 1.2 : 0.1 });
const crate = (b, x = 0, y = 0, z = 0, yaw = 0, k = 0.55) => {
  const o = put(b, x, y, z, yaw);
  o.block(0, 0, 0, k, k * 0.8, k, W);
  for (const e of [-1, 1])
    for (const f of [-1, 1]) o.block(e * k * 0.48, -0.01, f * k * 0.48, 0.07, k * 0.83, 0.07, w);
};

// ------------------------------------------------------------------ what lies about, in the form things.js wants it
export const KINDS = {
  wheel: { make: b => wheel(b, 0.52, 1.42) },
  wheel2: {
    make: b => {
      b.block(0.72, -0.4, 0, 0.6, 0.95, 0.7, { ...S, tx: 0.6, tz: 0.6 });
      wheel(b, 0.55, 0.32);
    },
  },
  wheel3: {
    make: b => {
      wheel(b, 0.5, 1.46, 0.45);
      for (let i = 0; i < 4; i++)
        stick(b, [0.7 + 0.1 * i, 0.02, 0.3 * i - 0.5], [1.05 - 0.1 * i, 0.04, 0.3 * i - 0.2], 0.02);
    },
  },
  axle: {
    make: b => {
      stick(b, [-0.8, 0.06, 0], [0.8, 0.12, 0.1], 0.055);
      stick(b, [0.5, 0.03, -0.5], [0.9, 0.05, 0.9], 0.03);
      b.block(-0.75, 0, -0.3, 0.2, 0.04, 0.2, I);
    },
  },
  planks: {
    make: b => {
      for (let i = 0; i < 5; i++)
        b.block(
          (hash(i, 1, 1251) - 0.5) * 1.2,
          0.01 + i * 0.012,
          (hash(i, 2, 1251) - 0.5) * 0.9,
          0.17,
          0.035,
          1.1 + 0.8 * hash(i, 3, 1251),
          { ...w, yaw: 1.2 * hash(i, 4, 1251), roll: 0.05 * i, seed: hash(i, 5, 1251) },
        );
    },
  },
  crate: {
    make: b => {
      crate(b);
      b.block(0.6, 0, 0.35, 0.5, 0.03, 0.12, { ...w, yaw: 0.5 }).block(0.5, 0, -0.4, 0.45, 0.03, 0.1, {
        ...w,
        yaw: -0.8,
      });
      b.block(0, 0.42, 0, 0.42, 0.05, 0.42, { ...T, yaw: 0.2 });
    },
  },
  smashed: {
    make: b => {
      for (let i = 0; i < 8; i++)
        b.block((hash(i, 1, 1252) - 0.5) * 1.5, 0, (hash(i, 2, 1252) - 0.5) * 1.5, 0.5, 0.025, 0.1, {
          ...w,
          yaw: i * 1.3,
          pitch: 0.12 * hash(i, 3, 1252),
        });
      chips(b, 8, 0.6, 5);
      b.block(0.1, -0.03, 0.1, 0.5, 0.14, 0.5, { ...T, tx: 0.4, tz: 0.4 });
    },
  },
  barrel: { make: b => barrel(b) },
  staves: {
    make: b => {
      for (let i = 0; i < 7; i++)
        b.block(0.15 * (i - 3), 0.02, 0.1 * Math.sin(i * 2), 0.09, 0.03, 0.8, {
          ...w,
          yaw: 0.35 * (hash(i, 1, 1253) - 0.5),
          roll: 0.2,
        });
      for (let i = 0; i < 10; i++) {
        const a = i * 0.628,
          c = a + 0.628;
        stick(
          b,
          [0.7 + Math.cos(a) * 0.27, 0.02, Math.sin(a) * 0.27],
          [0.7 + Math.cos(c) * 0.27, 0.02, Math.sin(c) * 0.27],
          0.012,
          { ...I, thin: 1 },
        );
      }
    },
  },
  sack: {
    make: b => {
      sack(b);
      b.block(0.36, -0.02, 0.1, 0.42, 0.05, 0.3, { ...T, tx: 0.4, tz: 0.4 });
    },
  },
  sacks: {
    make: b => {
      sack(b);
      sack(put2(b, 0.5, 0.25), 11);
      b.block(0.2, 0.28, 0.12, 0.44, 0.24, 0.3, { ...T, yaw: 0.7, tx: 0.8, tz: 0.7 });
    },
  },
  rope: {
    make: b => {
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * 6.283,
            c = ((i + 1) / 9) * 6.283,
            r = 0.24 - 0.02 * j;
          stick(
            b,
            [Math.cos(a) * r, 0.02 + j * 0.035, Math.sin(a) * r],
            [Math.cos(c) * r, 0.02 + j * 0.035, Math.sin(c) * r],
            0.018,
            { ...T, thin: 1 },
          );
        }
      stick(b, [0.24, 0.02, 0], [0.75, 0.02, 0.3], 0.016, { ...T, thin: 1 });
    },
  },
  shoe: {
    make: b => {
      for (let i = 0; i < 7; i++) {
        const a = 0.6 + i * 0.72,
          c = a + 0.72;
        stick(
          b,
          [Math.sin(a) * 0.07, 0.012, Math.cos(a) * 0.08],
          [Math.sin(c) * 0.07, 0.012, Math.cos(c) * 0.08],
          0.013,
          { ...I, thin: 1 },
        );
      }
    },
  },
  boots: {
    make: b => {
      boot(b, 0, 0, 0.3);
      boot(b, 0.32, 0.14, 1.9, true);
    },
  },
  boot: { make: b => boot(b, 0, 0, 0.4, true) },
  bucket: { make: b => bucket(b, true) },
  basket: {
    make: b => {
      basket(b);
      for (let i = 0; i < 5; i++)
        b.block(0.4 + 0.25 * hash(i, 1, 1254), 0, (hash(i, 2, 1254) - 0.5) * 0.6, 0.07, 0.06, 0.07, {
          ...rag(3),
          yaw: i,
        });
    },
  },
  jug: {
    make: b =>
      b
        .block(0, 0.1, 0, 0.18, 0.2, 0.18, { ...E, roll: 1.5, tx: 1.3, tz: 1.3 })
        .block(-0.2, 0.09, 0, 0.23, 0.12, 0.23, { ...E, roll: 1.5, tx: 0.5, tz: 0.5 })
        .block(0.3, 0, 0.12, 0.14, 0.02, 0.1, { ...E, yaw: 1 })
        .block(0.24, 0, -0.16, 0.1, 0.02, 0.1, { ...E, yaw: 0.3 }),
  },
  rag: {
    make: b =>
      b
        .block(0, 0.005, 0, 0.6, 0.04, 0.36, { ...rag(12), tx: 0.8, tz: 0.7 })
        .block(0.2, 0.02, 0.1, 0.3, 0.05, 0.25, { ...rag(12), yaw: 0.7, tx: 0.6 }),
  },
  hat: {
    make: b => {
      for (const yaw of [0, 0.785]) b.block(0, 0.01, 0, 0.34, 0.02, 0.34, { ...T, yaw });
      b.block(0, 0.02, 0, 0.19, 0.13, 0.19, { ...T, tx: 0.7, tz: 0.7 });
    },
  },
  dung: {
    make: b => {
      for (let i = 0; i < 8; i++)
        b.block((hash(i, 1, 1255) - 0.5) * 0.36, -0.01, (hash(i, 2, 1255) - 0.5) * 0.36, 0.09, 0.07, 0.08, {
          mat: BURNT,
          ...no,
          yaw: i,
          tx: 0.7,
          tz: 0.7,
        });
    },
  },
  dung2: {
    make: b => {
      for (let k = 0; k < 3; k++)
        for (let i = 0; i < 5; i++)
          b.block(
            (hash(i, k, 1256) - 0.5) * 0.3 + 0.1 * k,
            -0.01,
            (hash(i, k, 1257) - 0.5) * 0.26 + 0.75 * (k - 1),
            0.08,
            0.06,
            0.08,
            { ...E, yaw: i, tx: 0.7, tz: 0.7 },
          );
    },
  },
  post: {
    far: 1,
    make: b => {
      b.block(0, -0.5, 0, 0.13, 2.7, 0.13, { ...W, roll: 0.05 });
      b.block(0.32, 1.75, -0.02, 0.95, 0.22, 0.05, { ...w, roll: 0.04 }).block(
        -0.3,
        1.42,
        0.02,
        0.8,
        0.2,
        0.05,
        { ...w, yaw: 0.8, roll: -0.05 },
      );
      for (let i = 0; i < 4; i++) {
        const a = i * 1.7;
        b.block(Math.cos(a) * 0.22, -0.1, Math.sin(a) * 0.22, 0.24, 0.24, 0.2, {
          ...s,
          yaw: a,
          tx: 0.7,
          tz: 0.7,
        });
      }
    },
  },
  seat: {
    make: b => {
      bench(b);
      stick(b, [0.95, 0, 0.2], [0.75, 1.15, -0.06], 0.017);
    },
  }, // somewhere to sit half way, and a stick somebody forgot
  marker: {
    make: b => {
      for (let i = 0; i < 6; i++)
        b.block(
          0.03 * Math.sin(i * 2),
          i * 0.11 - 0.04,
          0.03 * Math.cos(i * 3),
          0.46 - i * 0.06,
          0.12,
          0.38 - i * 0.05,
          { ...s, yaw: i * 0.9, tx: 0.9, tz: 0.9, seed: hash(i, 1, 1258) },
        );
    },
  },
  fence: {
    far: 1,
    make: b => {
      for (let i = 0; i < 4; i++)
        b.block((i - 1.5) * 1.3, -0.3, 0, 0.1, 1.25, 0.1, {
          ...W,
          roll: 0.13 * (hash(i, 1, 1259) - 0.5) + (i === 3 ? 0.5 : 0),
        });
      stick(b, [-2.1, 0.75, 0.05], [0.8, 0.7, 0.05], 0.04);
      stick(b, [-2.05, 0.38, 0.05], [0.75, 0.42, 0.05], 0.04);
      stick(b, [0.7, 0.7, 0.05], [2.2, 0.03, 0.5], 0.04);
    },
  },
  yoke: {
    make: b => {
      b.block(0, 0.02, 0, 1.2, 0.12, 0.15, { ...w, roll: 0.06, tx: 0.9 });
      for (const x of [-0.35, 0.35])
        for (const e of [-0.12, 0.12]) stick(b, [x + e, 0.08, 0], [x + e * 0.9, 0.06, 0.42], 0.016);
    },
  },
  spade: {
    make: b => {
      stick(b, [0, 0.03, -0.6], [0.1, 0.05, 0.55], 0.017);
      b.block(0, 0.01, -0.78, 0.2, 0.02, 0.3, I);
    },
  },
  rock1: { make: b => rock(b, 0.42, 1) },
  rock2: {
    make: b => {
      rock(b, 0.24, 2);
      for (let i = 0; i < 4; i++)
        b.block(0.5 * Math.cos(i * 1.9), -0.05, 0.6 * Math.sin(i * 1.9), 0.2, 0.15, 0.17, {
          ...s,
          yaw: i,
          tx: 0.6,
          tz: 0.6,
        });
    },
  },
  rock3: { far: 1, make: b => rock(b, 0.95, 5) },
  pebbles: {
    make: b => {
      for (let i = 0; i < 11; i++) {
        const r = 0.05 + 0.09 * hash(i, 3, 1261);
        b.block(
          (hash(i, 1, 1261) - 0.5) * 1.7,
          -r * 0.4,
          (hash(i, 2, 1261) - 0.5) * 1.7,
          r * 2,
          r * 1.3,
          r * 1.7,
          { ...s, yaw: i, tx: 0.6, tz: 0.65 },
        );
      }
    },
  },
  twigs: { make: b => twigs(b, 11, 0.9) },
  twigs2: { make: b => twigs(b, 7, 0.55, 40) },
  branch: {
    make: b => {
      stick(b, [-1.3, 0.05, 0], [0.4, 0.12, 0.15], 0.055);
      stick(b, [0.4, 0.12, 0.15], [1.5, 0.2, -0.1], 0.04);
      for (let i = 0; i < 6; i++) {
        const x = -0.7 + i * 0.4,
          e = i % 2 ? 1 : -1;
        stick(
          b,
          [x, 0.08, 0.05],
          [x + 0.45, 0.16 + 0.1 * hash(i, 1, 1262), e * (0.45 + 0.2 * hash(i, 2, 1262))],
          0.02,
        );
      }
    },
  },
  log: {
    far: 1,
    make: b => {
      stick(b, [-2.2, 0.16, 0], [0.3, 0.2, 0.1], 0.24, { ...W, thin: 0.92 });
      stick(b, [0.3, 0.2, 0.1], [2.5, 0.2, 0], 0.22, { ...W, thin: 0.75 });
      for (let i = 0; i < 4; i++) {
        const x = -1.2 + i * 0.95,
          e = i % 2 ? 1 : -1;
        stick(
          b,
          [x, 0.2, 0.05],
          [x + 0.35, 0.5 + 0.35 * hash(i, 1, 1273), e * (0.5 + 0.3 * hash(i, 2, 1273))],
          0.05,
        );
      }
      twigs(b, 8, 1.3, 77, 1.6);
    },
  }, // down for years, with its bark gone
  faggot: {
    make: b => {
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4,
          r = 0.05 * Math.sqrt(i);
        stick(
          b,
          [Math.cos(a) * r, 0.17 + Math.sin(a) * r, -0.6 - 0.15 * hash(i, 1, 1263)],
          [Math.cos(a) * r * 1.2, 0.17 + Math.sin(a) * r, 0.6 + 0.15 * hash(i, 2, 1263)],
          0.02,
        );
      }
      for (const z of [-0.25, 0.25]) b.block(0, 0, z, 0.36, 0.34, 0.03, { ...T, tx: 0.95 });
    },
  }, // sticks tied in a bundle, and then left
  billets: {
    make: b => {
      billets(b, 6, 0.5);
      chips(b, 8, 0.7, 9);
    },
  },
  mushrooms: {
    make: b => {
      for (let i = 0; i < 8; i++) {
        const x = (hash(i, 1, 1264) - 0.5) * 0.7,
          z = (hash(i, 2, 1264) - 0.5) * 0.7,
          h = 0.05 + 0.08 * hash(i, 3, 1264);
        b.block(x, 0, z, 0.02, h, 0.02, B).block(x, h - 0.015, z, 0.07 + h * 0.4, 0.04, 0.07 + h * 0.4, {
          ...(i % 3 ? E : B),
          tx: 0.4,
          tz: 0.4,
        });
      }
    },
  },
  cones: {
    make: b => {
      for (let i = 0; i < 7; i++)
        b.block((hash(i, 1, 1265) - 0.5) * 1.3, 0, (hash(i, 2, 1265) - 0.5) * 1.3, 0.06, 0.06, 0.12, {
          ...w,
          yaw: i * 2,
          tx: 0.7,
          tz: 0.6,
        });
    },
  },
  feathers: {
    make: b => {
      for (let i = 0; i < 9; i++)
        b.block((hash(i, 1, 1266) - 0.5) * 0.8, 0.005, (hash(i, 2, 1266) - 0.5) * 0.8, 0.035, 0.008, 0.17, {
          ...(i % 3 ? B : rag(8)),
          yaw: i * 1.7,
          tz: 0.7,
        });
    },
  },
  bones: {
    make: b => {
      for (let i = 0; i < 6; i++)
        stick(
          b,
          [(hash(i, 1, 1267) - 0.5) * 0.9, 0.02, (hash(i, 2, 1267) - 0.5) * 0.9],
          [
            (hash(i, 1, 1267) - 0.5) * 0.9 + 0.2 * Math.cos(i),
            0.03,
            (hash(i, 2, 1267) - 0.5) * 0.9 + 0.2 * Math.sin(i),
          ],
          0.014,
          { ...B, thin: 1 },
        );
      skull(b);
    },
  },
  arrow: {
    make: b => {
      stick(b, [0, -0.06, 0], [0.16, 0.6, 0.06], 0.009);
      b.block(0.145, 0.5, 0.055, 0.05, 0.12, 0.006, { ...rag(5), roll: -0.24 });
    },
  },
  shards: {
    make: b => {
      for (let i = 0; i < 9; i++)
        b.block(
          (hash(i, 1, 1268) - 0.5) * 0.9,
          -0.02,
          (hash(i, 2, 1268) - 0.5) * 0.9,
          0.07 + 0.13 * hash(i, 3, 1268),
          0.09,
          0.02,
          { ...E, yaw: i * 2, pitch: 1.3 * hash(i, 4, 1268), tx: 0.6 },
        );
    },
  },
  drybush: {
    make: b => {
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4,
          u = 0.25 + 0.75 * hash(i, 1, 1269),
          l = 0.3 + 0.35 * hash(i, 2, 1269);
        stick(b, [0, -0.03, 0], [Math.cos(a) * u * l, l * (1.2 - 0.7 * u), Math.sin(a) * u * l], 0.014, {
          ...w,
          thin: 0.3,
        });
      }
    },
  },
  deadwood: {
    far: 1,
    make: b => {
      stick(b, [-0.2, -0.3, 0], [0.15, 1.1, 0.1], 0.13, W);
      stick(b, [0.15, 1.05, 0.1], [0.75, 1.9, 0.3], 0.07);
      stick(b, [0.1, 0.9, 0.1], [-0.6, 1.6, -0.15], 0.055);
      stick(b, [0.5, 1.5, 0.2], [0.65, 2.2, -0.1], 0.035);
      stick(b, [-0.35, 1.3, -0.05], [-0.4, 1.95, 0.2], 0.03);
      for (let i = 0; i < 4; i++)
        stick(b, [0, 0.02, 0], [Math.cos(i * 1.6) * 0.6, -0.12, Math.sin(i * 1.6) * 0.6], 0.06);
    },
  }, // a tree that died standing
};

// The same where it never rains: bare stone, and no wood that is still green.
const bare = make => ({
  make: b =>
    make({
      block(x, y, z, w, h, d, m = {}) {
        b.block(x, y, z, w, h, d, m.mat === STONE ? { ...m, course: -2 } : m);
        return this;
      },
      hex(q, m) {
        b.hex(q, m);
        return this;
      },
      solidOnly(q) {
        b.solidOnly(q);
        return this;
      },
    }),
});
// Several things that lie together because one thing happened there. wide: they need room, further from the road.
const at = (b, k, x, z, yaw = 0, y = 0) => KINDS[k].make(put(b, x, y, z, yaw));
Object.assign(KINDS, {
  spill: {
    far: 1,
    wide: 1,
    make: b => {
      at(b, 'wheel2', -1.7, 0.4, 0.5);
      at(b, 'smashed', 0.2, 0.9);
      at(b, 'planks', 1.7, -0.3, 0.8);
      at(b, 'sacks', 0.4, -1.1, 0.4);
      at(b, 'crate', -0.9, -1.4, 0.3);
      stick(b, [-0.2, 0.05, 2.2], [2.6, 0.5, 1.5], 0.05);
    },
  }, // where a cart gave out, and what was not worth going back for
  stop: {
    far: 1,
    wide: 1,
    make: b => {
      for (let i = 0; i < 9; i++) {
        const a = i * 0.698;
        b.block(Math.cos(a) * 0.62, -0.06, Math.sin(a) * 0.62, 0.3, 0.26, 0.24, {
          ...s,
          yaw: -a,
          tx: 0.75,
          tz: 0.75,
          seed: hash(i, 1, 1274),
        });
      }
      for (let i = 0; i < 5; i++)
        stick(
          b,
          [0.45 * Math.cos(i * 1.3), 0.04, 0.45 * Math.sin(i * 1.3)],
          [-0.2 * Math.cos(i * 1.3), 0.12, -0.2 * Math.sin(i * 1.3)],
          0.045,
          { mat: BURNT, ...no },
        );
      stick(b, [-1.1, 0.17, -1.5], [1.2, 0.2, -1.7], 0.2, { ...W, thin: 0.9 });
      stick(b, [1.7, 0.15, -0.8], [1.9, 0.17, 0.9], 0.18, { ...W, thin: 0.9 });
      at(b, 'jug', -1.2, 0.6);
      at(b, 'bones', 0.9, 1.3);
      at(b, 'billets', -1.7, -0.5);
    },
  }, // everybody stops at the same place, because everybody did before
  heap: {
    far: 1,
    wide: 1,
    make: b => {
      at(b, 'barrel', -0.7, 0);
      at(b, 'staves', 0.6, 0.7, 0.4);
      put(b, 0.4, 0.27, -0.6, 0.5).block(0, 0, 0, 0.5, 0.52, 0.5, { ...w, roll: 1.5 });
      at(b, 'crate', -0.4, 0.9, 0.5);
      at(b, 'rope', 1.3, -0.7);
      at(b, 'wheel3', -1.6, -1.1);
    },
  },
  outcrop: {
    far: 1,
    wide: 1,
    make: b => {
      rock(b, 1.25, 11);
      rock(put(b, 1.9, 0, 0.5, 1.2), 0.8, 12);
      rock(put(b, -1.2, 0, 1.4, 2), 0.6, 13);
      rock(put(b, 0.6, 0, -1.7, 0.4), 0.42, 14);
      at(b, 'pebbles', 1.4, 1.8);
    },
  },
  windfall: {
    far: 1,
    wide: 1,
    make: b => {
      stick(b, [-3.4, 0.55, 0], [1.4, 0.42, 0.2], 0.36, { ...W, thin: 0.85 });
      stick(b, [1.4, 0.42, 0.2], [5.2, 0.3, 0], 0.3, { ...W, thin: 0.55 });
      for (let i = 0; i < 11; i++) {
        const a = i * 0.571,
          r = 0.9 + 0.6 * hash(i, 1, 1275);
        stick(
          b,
          [-3.35, 0.55, 0],
          [-3.7 - 0.4 * hash(i, 2, 1275), Math.max(-0.1, 0.6 + Math.cos(a) * r), Math.sin(a) * r],
          0.09,
          { ...w, thin: 0.35 },
        );
      }
      for (let i = 0; i < 11; i++) {
        const a = i * 2.4,
          r = 0.28 * Math.sqrt(i),
          k = 0.45 + 0.3 * hash(i, 6, 1275);
        b.block(
          -3.62 + 0.18 * hash(i, 5, 1275),
          0.4 + Math.cos(a) * r - k / 2,
          Math.sin(a) * r,
          0.5,
          k,
          k * 1.15,
          { ...E, pitch: a, tx: 0.55, tz: 0.6 },
        );
      }
      for (let i = 0; i < 6; i++) {
        const x = 0.4 + i * 0.8,
          e = i % 2 ? 1 : -1;
        stick(
          b,
          [x, 0.4, 0.1],
          [x + 0.7, 0.7 + 0.8 * hash(i, 3, 1275), e * (0.7 + 0.7 * hash(i, 4, 1275))],
          0.06,
          { ...w, thin: 0.4 },
        );
      }
      at(b, 'branch', 3.2, 1.9, 0.5);
    },
  }, // a whole tree gone over, root and all
});
for (const k of ['dung', 'dung2', 'shards', 'shoe', 'pebbles', 'rag', 'boot', 'twigs2', 'feathers', 'cones'])
  KINDS[k].low = true;
for (const k of [
  'rock1',
  'rock2',
  'rock3',
  'pebbles',
  'marker',
  'wheel2',
  'spill',
  'stop',
  'heap',
  'outcrop',
])
  KINDS[k + ' dry'] = { far: KINDS[k].far, low: KINDS[k].low, wide: KINDS[k].wide, ...bare(KINDS[k].make) };

// ------------------------------------------------------------------ beside a house
// What a household keeps against its walls and in its yard. at: put() of that house (front to -z), w and d its size.
const AGAINST = [
  (b, L) => stacked(b, Math.min(L, 2.2), 0.95),
  b => {
    barrel(b);
  },
  b => {
    bucket(b);
    stool(put2(b, 0.6, 0));
  },
  b => {
    basket(b);
    basket(put2(b, 0.55, 0.1));
  },
  b => {
    sack(b);
    sack(put2(b, 0.48, 0.05), 3);
  },
  b => spade(b, 0.3),
  b => bench(b),
  b => {
    crate(b);
    crate(b, 0.15, 0.44, 0.02, 0.3, 0.42);
  },
  b => wheel(b, 0.5, 0.2),
  b => {
    b.block(0, 0, 0, 1.3, 0.42, 0.5, W).block(0, 0.36, 0, 1.12, 0.08, 0.34, { mat: BURNT, ...no });
  }, // a trough
  b => {
    stick(b, [0, 0, 0], [0.1, 1.3, 0.28], 0.014);
    b.block(0, -0.02, -0.02, 0.24, 0.26, 0.07, { ...T, pitch: 0.2, tx: 0.4 });
  },
  b => {
    for (let i = 0; i < 3; i++)
      b.block(i * 0.36, 0, 0.08 * (i % 2), 0.24, 0.32, 0.24, { ...E, tx: 1.25, tz: 1.25 });
  },
];
const YARD = [
  chopping,
  b => {
    twigs(b, 14, 1.2);
    billets(b, 3, 0.8, 4);
  },
  b => {
    stool(b);
    basket(put2(b, 0.6, 0.3));
  },
  horse,
  b => {
    bucket(b, true);
  },
  KINDS.wheel.make,
  KINDS.planks.make,
  (b, k) => {
    for (const x of [-1.7, 1.7]) b.block(x, -0.3, 0, 0.08, 2.2, 0.08, w);
    stick(b, [-1.7, 1.82, 0], [0, 1.7, 0], 0.008, { ...T, thin: 1 });
    stick(b, [0, 1.7, 0], [1.7, 1.82, 0], 0.008, { ...T, thin: 1 });
    for (let i = 0; i < 4; i++) {
      const h = 0.5 + 0.35 * hash(i, 1, 1271 + k);
      b.block(-1.2 + i * 0.72, 1.72 - h, 0, 0.5, h, 0.018, rag([0, 5, 12, 14, 3, 6][(i + k) % 6]));
    }
  }, // washing
  b => {
    for (let i = 0; i < 7; i++)
      b.block((hash(i, 1, 1272) - 0.5) * 1.6, 0, (hash(i, 2, 1272) - 0.5) * 1.6, 0.3, 0.1, 0.25, {
        ...T,
        tx: 0.4,
        tz: 0.4,
        yaw: i,
      });
  },
];
export function household(b, x, y, z, yaw, p, k) {
  const h = q => hash(k, q, 1281),
    side = h(1) < 0.5 ? -1 : 1,
    n = 2 + Math.floor(2.6 * h(2));
  for (let i = 0; i < n; i++) {
    const f = AGAINST[Math.floor(h(3 + i) * AGAINST.length)],
      e = i % 2 ? -side : side,
      c = Math.cos(yaw),
      q = Math.sin(yaw),
      u = e * (p.w / 2 + 0.34),
      v = (h(6 + i) - 0.4) * p.d * 0.45;
    f(
      put(b, x + u * c + v * q, y(x + u * c + v * q, z - u * q + v * c), z - u * q + v * c, yaw + e * 1.5708),
      p.d * 0.7,
    );
  }
  return n;
}
export const yard = (b, x, y, z, k) =>
  YARD[Math.floor(hash(k, 1, 1282) * YARD.length)](put(b, x, y, z, hash(k, 2, 1282) * 6.283), k);
