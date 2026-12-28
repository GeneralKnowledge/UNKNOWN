// The plain buildings of people who live by themselves: a fisherman's hut with its landing stage, nets and boats, and a hunter's log
// cabin with everything a hunter leaves round it. Each is drawn in its own frame, front to -z, the yard at y 0.
// g(x, z): how high the ground is there, from the yard.
import { hash } from './random.js';
import { STONE, DAUB, WOOD, BURNT, GLOW, STRAW, IRON, EARTH, THATCH } from './homes.js';
import {
  put,
  stick,
  stacked,
  chopping,
  horse,
  hide,
  antlers,
  barrel,
  bucket,
  basket,
  stool,
  bench,
  twigs,
  billets,
  chips,
  skull,
  spade,
  rag,
  wheel,
  rock,
} from './goods.js';

const no = { solid: false },
  w = { mat: WOOD, ...no },
  W = { mat: WOOD },
  T = { mat: STRAW, ...no },
  I = { mat: IRON, ...no },
  B = { mat: DAUB, ...no };
// Two slopes from eaves to ridge, of boards or of thatch. Their eaves run along x.
function roof(b, W1, D, y, r, o = {}) {
  const { over = 0.45, th = 0.16, mat = WOOD, boards = 1 } = o,
    k = r / (D / 2);
  for (const e of [-1, 1])
    for (let i = 0; i < boards; i++) {
      const L = W1 + 2 * over,
        x0 = -L / 2 + (L * i) / boards,
        x1 = x0 + L / boards - (boards > 1 ? 0.015 : 0),
        up = boards > 1 ? 0.03 * hash(i, e + 2, 1301) : 0,
        A = [
          [x0, y - over * k + up, e * (D / 2 + over)],
          [x1, y - over * k + up, e * (D / 2 + over)],
          [x1, y + r + up, 0],
          [x0, y + r + up, 0],
        ];
      b.hex([...A, ...A.map(q => [q[0], q[1] + th, q[2]])], { mat, ...no, seed: hash(i, e + 5, 1301) });
    }
  b.solidOnly([
    [-W1 / 2, y, -D / 2],
    [W1 / 2, y, -D / 2],
    [W1 / 2, y, D / 2],
    [-W1 / 2, y, D / 2],
    [-W1 / 2, y + r, -0.1],
    [W1 / 2, y + r, -0.1],
    [W1 / 2, y + r, 0.1],
    [-W1 / 2, y + r, 0.1],
  ]);
}
const door = (b, x, z, h = 1.75) => {
  b.block(x, 0, z, 0.86, h, 0.1, w);
  for (const y of [0.35, 1.3]) b.block(x, y, z - 0.05, 0.8, 0.09, 0.05, w);
  b.block(x + 0.3, 0.85, z - 0.08, 0.05, 0.14, 0.05, I);
  for (const e of [-1, 1]) b.block(x + e * 0.5, 0, z, 0.13, h + 0.1, 0.16, w);
  b.block(x, h + 0.02, z, 1.2, 0.14, 0.18, w);
};
const pane = (b, x, y, z, s = 0.42) => {
  b.block(x, y, z, s, s, 0.08, { mat: GLOW, ...no });
  b.block(x, y + s / 2 - 0.02, z - 0.02, s + 0.04, 0.04, 0.1, w);
  b.block(x, y, z - 0.02, 0.04, s, 0.1, w);
  b.block(x, y - 0.07, z - 0.03, s + 0.2, 0.07, 0.16, w);
};
const fish = (b, x, y, z, l = 0.26) => {
  b.block(x, y - l, z, 0.03, l, 0.085, { ...B, tz: 0.5 });
  b.block(x, y - l - 0.07, z, 0.015, 0.08, 0.1, { ...B, tz: 0.4 });
};
const ladder = (b, x, z, h, lean) => {
  for (const e of [-0.2, 0.2]) stick(b, [x + e, 0, z], [x + e, h, z + lean], 0.028);
  for (let i = 1; i < h / 0.34; i++) {
    const t = (i * 0.34) / h;
    stick(b, [x - 0.2, t * h, z + lean * t], [x + 0.2, t * h, z + lean * t], 0.018);
  }
};

// ------------------------------------------------------------------ by the water
// A net hung up to dry: poles along x, L long, the net sagging between them. One sees through it because it is only its cords.
function net(b, L, g) {
  const n = Math.max(1, Math.round(L / 2.2)),
    top = x => 1.62 - 0.22 * Math.sin(((x / L + 0.5) * n * Math.PI) % Math.PI);
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + (L * i) / n;
    b.block(x, g(x, 0) - 0.3, 0, 0.09, 2.05 - g(x, 0) * 0, 0.09, { ...W, roll: 0.05 * (i % 2 ? 1 : -1) });
  }
  const m = Math.round(L / 0.24),
    o = { ...T, thin: 1 },
    at = (i, j) => {
      const x = -L / 2 + (L * i) / m;
      return [x, top(x) - j * 0.24 + 0.03 * Math.sin(i * 1.3 + j), 0.06 * Math.sin(i * 0.7 + j * 0.9)];
    };
  for (let i = 0; i < m; i++) {
    stick(b, at(i, 0), at(i + 1, 0), 0.012, o);
    for (let j = 0; j < 5; j++) {
      if (hash(i, j, 1303) < 0.05) continue;
      stick(b, at(i, j), at(i + 1, j + 1), 0.0055, o);
      stick(b, at(i + 1, j), at(i, j + 1), 0.0055, o);
    }
    if (i % 4 === 2) {
      const p = at(i, 0);
      b.block(p[0], p[1] - 0.03, 0, 0.07, 0.07, 0.07, w);
    }
  }
}
// Fish split and hung on poles over the smoke.
const drying = (b, k) => {
  for (const x of [-1.1, 1.1])
    for (const e of [-1, 1]) stick(b, [x, -0.1, e * 0.55], [x, 1.75, -e * 0.08], 0.035, W);
  for (const [y, z] of [
    [1.6, 0],
    [1.15, 0.2],
    [1.15, -0.2],
  ]) {
    stick(b, [-1.25, y, z], [1.25, y, z], 0.022, { ...w, thin: 1 });
    for (let i = 0; i < 9; i++)
      if (hash(i, Math.round(y * 9 + z * 5) + k, 1304) > 0.25)
        fish(b, -1 + i * 0.25, y, z, 0.2 + 0.12 * hash(i, k, 1305));
  }
};
const pots = b => {
  for (let i = 0; i < 4; i++) {
    const x = i < 3 ? i * 0.5 : 0.28,
      y = i < 3 ? 0 : 0.36,
      z = 0.08 * (i % 2);
    for (const e of [0, 1, 2])
      b.block(x, y + e * 0.13, z, 0.42 - e * 0.05, 0.03, 0.42 - e * 0.05, { ...w, yaw: i * 0.3 });
    for (let j = 0; j < 6; j++) {
      const a = j * 1.047 + i;
      stick(
        b,
        [x + Math.cos(a) * 0.2, y, z + Math.sin(a) * 0.2],
        [x + Math.cos(a) * 0.15, y + 0.34, z + Math.sin(a) * 0.15],
        0.011,
      );
    }
  }
}; // eel pots, woven

// shore: how far in front the water begins; level: how high it stands; k: which of them this is.
export function fisherman(b, { g, shore, level, k = 0, landing = true }) {
  const h = q => hash(k, q, 1310),
    L = 4.2 + 0.8 * h(1),
    D = 3.3,
    H = 1.95,
    low = Math.min(g(-L / 2, -D / 2), g(L / 2, -D / 2), g(-L / 2, D / 2), g(L / 2, D / 2)),
    o = b; // boards on short posts, clear of the wet
  for (const x of [-L / 2 + 0.2, 0, L / 2 - 0.2])
    for (const z of [-D / 2 + 0.2, D / 2 - 0.2]) o.block(x, low - 0.6, z, 0.26, 0.95 - low, 0.26, W);
  o.block(0, 0.2, 0, L + 0.2, 0.14, D + 0.2, W);
  o.block(0, 0.2, -D / 2 - 0.65, L + 0.2, 0.12, 1.3, W);
  o.block(-L * 0.18, -0.2, -D / 2 - 1.5, 1.1, 0.42, 0.4, W);
  const n = 15;
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + (L * (i + 0.5)) / n;
    for (const z of [-D / 2, D / 2])
      o.block(x, 0.34, z, L / n - 0.012, H + 0.03 * h(20 + i), 0.09, {
        ...w,
        seed: h(40 + i + (z > 0 ? 20 : 0)),
      });
  }
  for (const e of [-1, 1])
    for (let i = 0; i < 11; i++) {
      const z = -D / 2 + (D * (i + 0.5)) / 11,
        up = 1.25 * (1 - Math.abs(z) / (D / 2));
      o.block((e * L) / 2, 0.34, z, 0.09, H + up, D / 11 - 0.012, { ...w, seed: h(80 + i) });
    }
  o.solidOnly([
    [-L / 2, 0, -D / 2],
    [L / 2, 0, -D / 2],
    [L / 2, 0, D / 2],
    [-L / 2, 0, D / 2],
    [-L / 2, 2.3, -D / 2],
    [L / 2, 2.3, -D / 2],
    [L / 2, 2.3, D / 2],
    [-L / 2, 2.3, D / 2],
  ]);
  roof(put(o, 0, 0.34, 0), L, D, H, 1.3, {
    mat: h(2) < 0.5 ? THATCH : WOOD,
    th: h(2) < 0.5 ? 0.26 : 0.05,
    boards: h(2) < 0.5 ? 1 : 17,
  });
  door(put(o, 0, 0.34, 0), -L * 0.18, -D / 2 - 0.05);
  pane(put(o, 0, 0.34, 0), L * 0.27, 0.95, -D / 2 - 0.05);
  o.block(L * 0.36, 2.3, D * 0.2, 0.34, 1.35, 0.34, { mat: STONE, ...no });
  for (const e of [-1, 1])
    stick(o, [(e * L) / 2, 0.3, -D / 2 - 1.2], [(e * L) / 2, 2.1, -D / 2 - 0.3], 0.045);
  stick(o, [L / 2 + 0.12, 1.5, -1.2], [L / 2 + 0.12, 1.55, 1.3], 0.02);
  stick(o, [L / 2 + 0.13, 0.2, 0.7], [L / 2 + 0.2, 2.5, -1.5], 0.016);
  for (let i = 0; i < 4; i++) o.block(L / 2 + 0.13, 1.2, -0.8 + i * 0.5, 0.09, 0.28, 0.12, i % 2 ? T : w); // rods, floats and coils along the wall
  const Q = (x, z, yaw = 0) => put(b, x, g(x, z), z, yaw),
    side = h(3) < 0.5 ? -1 : 1;
  net(Q(side * (L / 2 + 3.2), -1.6, 0.35 * side), 4.4, () => 0);
  drying(Q(-side * (L / 2 + 2.5), -0.4, 1.2), k);
  pots(Q(side * (L / 2 + 0.8), 1.2, 0.6));
  barrel(Q(-side * (L / 2 + 0.5), 1.1));
  bucket(Q(-L * 0.18 + 0.95, -D / 2 - 1.7));
  basket(Q(-side * (L / 2 + 1.6), -2.2));
  bench(Q(L * 0.2, -D / 2 - 1.75));
  const home = {
    half: L / 2,
    deep: D / 2,
    deck: [-D / 2 - 1.3, D / 2],
    door: [-L * 0.18, -D / 2 - 0.6],
    seat: [L * 0.2 - 0.35, -D / 2 - 1.75],
    netAt: [side * (L / 2 + 3.2), -1.6],
    net: [side * (L / 2 + 2.6), -2.5],
    rackAt: [-side * (L / 2 + 2.5), -0.4],
    rack: [-side * (L / 2 + 1.7), -1.7],
    wood: [0.9, D / 2 + 1.6],
    pipe: [L * 0.36, 3.7, D * 0.2],
  }; // where whoever lives here stands and sits if (h(4) < 0.6) stacked(Q(0.2, D / 2 + 0.4), 2.2, 0.8); chips(Q(1.6, D / 2 + 1.1), 9, 0.7, k); twigs(Q(-1.2, D / 2 + 1.7), 9, 0.9, k); for (let i = 0; i < 4; i++) { const x = (h(60 + i) - 0.5) * 9, z = -2.6 - 2.5 * h(64 + i); rock(Q(x, z, i), 0.14 + 0.18 * h(68 + i), i + k * 7, false); }
  for (let i = 0; i < 3; i++)
    fish(put(Q(-side * (L / 2 + 1.6), -2.2), 0, 0.3, 0, i), 0.1 * i - 0.1, 0.22, 0.02, 0.2);
  if (!landing) return home;
  // the landing stage: out to where a boat floats. One of its planks has always gone.
  const z0 = -shore + 1.6,
    z1 = -shore - 8.5 - 3 * h(5),
    y = level + 0.42,
    m = Math.round((z0 - z1) / 0.27),
    X = -L * 0.18;
  for (let i = 0; i < m; i++) {
    if (hash(i, k, 1306) < 0.05 && i > 3) continue;
    b.block(
      X + 0.05 * (hash(i, k, 1307) - 0.5),
      y,
      z0 - i * 0.27,
      1.25 + 0.12 * hash(i, k, 1308),
      0.05,
      0.24,
      {
        ...w,
        roll: 0.03 * (hash(i, k, 1309) - 0.5),
        yaw: 0.05 * (hash(i, k, 1311) - 0.5),
        seed: hash(i, k, 1312),
      },
    );
  }
  for (const e of [-0.5, 0.5]) b.block(X + e, y - 0.13, (z0 + z1) / 2, 0.1, 0.13, z0 - z1, w);
  for (let z = z0; z > z1 - 0.1; z -= 2.1)
    for (const e of [-1, 1]) {
      const f = g(X, z);
      b.block(
        X + e * 0.66,
        f - 0.8,
        z,
        0.14,
        y - f + 0.8 + (hash(Math.round(-z), e + 2, 1313) < 0.45 ? 0.55 : 0.02),
        0.14,
        w,
      );
    }
  b.solidOnly([
    [X - 0.68, y - 0.6, z1],
    [X + 0.68, y - 0.6, z1],
    [X + 0.68, y - 0.6, z0],
    [X - 0.68, y - 0.6, z0],
    [X - 0.68, y + 0.05, z1],
    [X + 0.68, y + 0.05, z1],
    [X + 0.68, y + 0.05, z0],
    [X - 0.68, y + 0.05, z0],
  ]);
  b.solidOnly([
    [X - 0.68, y - 0.8, z0],
    [X + 0.68, y - 0.8, z0],
    [X + 0.68, y - 0.8, z0 + 1.4],
    [X - 0.68, y - 0.8, z0 + 1.4],
    [X - 0.68, y + 0.04, z0],
    [X + 0.68, y + 0.04, z0],
    [X + 0.68, y - 0.35, z0 + 1.4],
    [X - 0.68, y - 0.35, z0 + 1.4],
  ]);
  b.hex(
    [
      [X - 0.55, y - 0.4, z0 + 1.4],
      [X + 0.55, y - 0.4, z0 + 1.4],
      [X + 0.55, y - 0.03, z0],
      [X - 0.55, y - 0.03, z0],
      [X - 0.55, y - 0.35, z0 + 1.4],
      [X + 0.55, y - 0.35, z0 + 1.4],
      [X + 0.55, y + 0.04, z0],
      [X - 0.55, y + 0.04, z0],
    ],
    w,
  );
  bucket(put(b, X + 0.38, y + 0.05, z1 + 1.1));
  basket(put(b, X - 0.36, y + 0.05, z1 + 2.7));
  const E = { ...T, thin: 1 };
  for (let i = 0; i < 8; i++) {
    const a = i * 0.785;
    stick(
      b,
      [X + 0.35 + Math.cos(a) * 0.17, y + 0.07, z1 + 4 + Math.sin(a) * 0.17],
      [X + 0.35 + Math.cos(a + 0.785) * 0.17, y + 0.07, z1 + 4 + Math.sin(a + 0.785) * 0.17],
      0.02,
      E,
    );
  } // a coil of rope
  return { ...home, x: X, z: z1, y: y + 0.05, top: z0 }; // where one stands at the end of it
}
// A rowing boat, bow to -z, floating with y 0 at the water. out: with a rod over the side; otherwise its oars are laid in it.
export function boat(b, { out = false, k = 0 } = {}) {
  const R = [
      [-2.25, 0.05, 0.1, 0.74],
      [-1.65, 0.3, 0.4, 0.6],
      [-0.7, 0.45, 0.62, 0.51],
      [0.4, 0.47, 0.66, 0.48],
      [1.3, 0.4, 0.58, 0.51],
      [1.95, 0.3, 0.46, 0.58],
    ],
    base = i => (i === 0 ? 0.12 : -0.12);
  for (let i = 0; i < R.length - 1; i++) {
    const [z0, a0, t0, y0] = R[i],
      [z1, a1, t1, y1] = R[i + 1],
      b0 = base(i),
      b1 = base(i + 1);
    b.hex(
      [
        [-a0, b0, z0],
        [a0, b0, z0],
        [a1, b1, z1],
        [-a1, b1, z1],
        [-a0 * 1.12, b0 + 0.26, z0],
        [a0 * 1.12, b0 + 0.26, z0],
        [a1 * 1.12, 0.14, z1],
        [-a1 * 1.12, 0.14, z1],
      ],
      { ...w, seed: 0.21 },
    );
    for (const e of [-1, 1])
      for (let j = 0; j < 3; j++) {
        const f = (a, t, lo, y, u) => [e * (a + (t - a) * u), lo + (y - lo) * u],
          u0 = j / 3 - 0.02,
          u1 = (j + 1) / 3,
          P = f(a0, t0, b0, y0, u0),
          Q = f(a0, t0, b0, y0, u1),
          P1 = f(a1, t1, b1, y1, u0),
          Q1 = f(a1, t1, b1, y1, u1),
          th = 0.045;
        b.hex(
          [
            [P[0], P[1], z0],
            [P1[0], P1[1], z1],
            [P1[0] - e * th, P1[1], z1],
            [P[0] - e * th, P[1], z0],
            [Q[0] + e * 0.012, Q[1], z0],
            [Q1[0] + e * 0.012, Q1[1], z1],
            [Q1[0] - e * th, Q1[1], z1],
            [Q[0] - e * th, Q[1], z0],
          ],
          { ...w, seed: 0.3 + 0.13 * j + 0.01 * k },
        );
      }
    for (const e of [-1, 1])
      stick(b, [e * t0, y0 + 0.01, z0], [e * t1, y1 + 0.01, z1], 0.028, { ...w, thin: 1, seed: 0.8 });
  }
  b.block(0, -0.1, 1.95, 0.78, 0.68, 0.05, { ...w, tx: 1.16 });
  for (const [z, a] of [
    [-0.95, 0.56],
    [0.25, 0.63],
    [1.45, 0.52],
  ])
    b.block(0, 0.36, z, a * 2, 0.045, 0.24, w);
  stick(b, [0, 0.0, -2.2], [0, 0.86, -2.36], 0.04);
  b.block(-0.2, 0.15, 0.85, 0.5, 0.12, 0.4, { ...T, tx: 0.7, tz: 0.7 });
  basket(put(b, 0.18, 0.15, -0.5));
  bucket(put(b, -0.22, 0.15, -1.35));
  if (out) {
    stick(b, [0.5, 0.5, -0.15], [2.6, 1.65, -0.55], 0.016, { ...w, thin: 0.35 });
    stick(b, [2.6, 1.65, -0.55], [2.95, -0.02, -0.6], 0.003, { ...T, thin: 1 });
    b.block(2.95, -0.02, -0.6, 0.06, 0.07, 0.06, rag(3));
    for (const e of [-1, 1]) stick(b, [e * 0.52, 0.52, 0.75], [e * 0.95, 0.2, 2.7], 0.02);
  } else
    for (const e of [-1, 1]) {
      stick(b, [e * 0.2, 0.44, 1.7], [e * 0.13, 0.46, -0.9], 0.021);
      b.block(e * 0.12, 0.45, -1.15, 0.13, 0.025, 0.55, w);
    }
  b.solidOnly([
    [-0.4, -0.2, -2],
    [0.4, -0.2, -2],
    [0.5, -0.2, 1.95],
    [-0.5, -0.2, 1.95],
    [-0.55, 0.36, -1.7],
    [0.55, 0.36, -1.7],
    [0.6, 0.36, 1.95],
    [-0.6, 0.36, 1.95],
  ]);
}

// ------------------------------------------------------------------ in the woods
export function hunter(b, { g, k = 0 }) {
  const h = q => hash(k, q, 1320),
    L = 5.2 + 0.9 * h(1),
    D = 4.1,
    r = 0.15,
    rows = 8,
    c = put(b, 0, 0, 0),
    low = Math.min(g(-L / 2, -D / 2), g(L / 2, -D / 2), g(-L / 2, D / 2), g(L / 2, D / 2));
  c.block(0, low - 0.6, 0, L + 0.25, 0.68 - low, D + 0.25, { mat: STONE });
  for (let j = 0; j < rows; j++)
    for (const e of [-1, 1]) {
      const y = 0.22 + j * 0.265;
      for (const [p, q] of [
        [
          [-L / 2 - 0.32, y, (e * D) / 2],
          [L / 2 + 0.32, y, (e * D) / 2],
        ],
        [
          [(e * L) / 2, y + 0.13, -D / 2 - 0.32],
          [(e * L) / 2, y + 0.13, D / 2 + 0.32],
        ],
      ])
        stick(c, p, q, r, { ...w, thin: 0.94, seed: hash(j, e + 3 + k, 1321) });
    }
  const H = 0.22 + rows * 0.265 - 0.02;
  c.solidOnly([
    [-L / 2 - 0.1, 0, -D / 2 - 0.1],
    [L / 2 + 0.1, 0, -D / 2 - 0.1],
    [L / 2 + 0.1, 0, D / 2 + 0.1],
    [-L / 2 - 0.1, 0, D / 2 + 0.1],
    [-L / 2 - 0.1, H, -D / 2 - 0.1],
    [L / 2 + 0.1, H, -D / 2 - 0.1],
    [L / 2 + 0.1, H, D / 2 + 0.1],
    [-L / 2 - 0.1, H, D / 2 + 0.1],
  ]);
  for (const e of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const y = H + i * 0.27,
        z = (D / 2) * (1 - (i + 0.5) / 6);
      stick(c, [(e * L) / 2, y, -z], [(e * L) / 2, y, z], r * 0.92, { ...w, thin: 1, seed: h(30 + i) });
    }
  roof(c, L, D, H, 1.62, { over: 0.7, th: 0.07, boards: 19 });
  for (let i = 0; i < 9; i++) {
    const t = h(50 + i),
      e = i % 2 ? 1 : -1,
      z = e * (0.4 + 1.6 * h(60 + i));
    c.block((t - 0.5) * L, H + 1.62 * (1 - Math.abs(z) / (D / 2)) + 0.05, z, 0.9 + 0.5 * t, 0.09, 0.6, {
      mat: EARTH,
      ...no,
      pitch: e * 0.67,
      tx: 0.7,
      tz: 0.7,
    });
  } // sods where it leaked
  const X = -L * 0.2,
    F = -D / 2 - r - 0.02;
  door(put(c, 0, 0.08, 0), X, F);
  pane(c, L * 0.24, 1.0, F, 0.44);
  antlers(put(c, -L / 2 - 0.2, 0, 0, Math.PI / 2), 0, 2.75, -0.06);
  c.block(X, -0.2, F - 0.5, 1.3, 0.28, 0.6, W);
  const C = L / 2 + 0.5;
  c.block(C, -0.6, 0.2, 0.95, 2.6, 1.3, { mat: STONE, course: 0.3, tx: 0.72, tz: 0.72 }).block(
    C - 0.06,
    1.95,
    0.2,
    0.62,
    2.35,
    0.7,
    { mat: STONE, course: 0.3, tx: 0.92, tz: 0.92 },
  ); // the chimney
  const Q = (x, z, yaw = 0) => put(b, x, g(x, z), z, yaw),
    e = h(3) < 0.5 ? -1 : 1;
  stacked(Q(-L / 2 - 0.62, 0.1, 1.5708), 3.0, 1.3);
  const lean = [
    [-L / 2 - 0.1, 1.95, -1.9],
    [-L / 2 - 1.35, 1.6, -1.9],
    [-L / 2 - 1.35, 1.6, 2],
    [-L / 2 - 0.1, 1.95, 2],
  ];
  b.hex([...lean, ...lean.map(p => [p[0], p[1] + 0.06, p[2]])], w);
  for (const z of [-1.8, 1.9])
    b.block(-L / 2 - 1.28, g(-L / 2 - 1.28, z) - 0.3, z, 0.1, 1.95 - g(-L / 2 - 1.28, z), 0.1, W);
  chopping(Q(-L / 2 - 1.2, -4.1, 0.5));
  billets(Q(-L / 2 - 0.1, -4.6), 7, 0.9, k);
  horse(Q(-L / 2 - 3.6, -1.2, 1.1));
  hide(Q(L / 2 + 1.2, -3.6, -0.5));
  hide(Q(L / 2 + 3.3, -2.9, -0.8));
  bench(Q(L * 0.24, F - 0.35));
  barrel(Q(L / 2 - 0.1, F - 0.5));
  bucket(Q(L / 2 - 0.75, F - 0.75));
  spade(Q(X - 0.85, F - 0.12), 0.1);
  stool(Q(0.3, -5.2, 0.6));
  {
    const f = Q(L * 0.42 + 1.4, 3.6, 0.3);
    for (const x of [-0.95, 0.95]) f.block(x, -0.3, 0, 0.09, 2.45, 0.09, W);
    stick(f, [-1.1, 2.05, 0], [1.1, 2.05, 0], 0.03);
    for (let i = 0; i < 5; i++) {
      const x = -0.75 + i * 0.37,
        l = 0.3 + 0.3 * h(70 + i);
      stick(f, [x, 2.05, 0], [x, 1.9, 0], 0.006, T);
      f.block(x, 1.9 - l, 0, 0.13, l, 0.08, { ...rag(i % 2 ? 13 : 3), tx: 0.5 });
    }
  } // meat hung where the foxes can't reach it
  {
    const f = Q(e * 7.5, 7, 0.4 * e);
    f.block(0, 0, 0, 1.0, 1.15, 0.45, { mat: STRAW });
    f.block(0, 0.42, -0.24, 0.34, 0.34, 0.02, rag(8));
    for (let i = 0; i < 3; i++)
      stick(f, [0.12 * i - 0.1, 0.5 + 0.13 * i, -0.2], [0.12 * i - 0.06, 0.56 + 0.13 * i, -0.85], 0.008);
  } // something to shoot at
  for (let i = 0; i < 3; i++)
    stick(b, [L / 2 + 0.16, 0.5 + 0.35 * i, -1.7], [L / 2 + 0.18, 0.55 + 0.35 * i, -0.8], 0.014);
  for (let i = 0; i < 4; i++) {
    const p = Q(L / 2 + 1.7 + 0.35 * h(80 + i), 2.3 + 0.9 * h(84 + i), i * 2);
    if (i < 2) skull(p);
    else stick(p, [-0.15, 0.02, 0], [0.16, 0.03, 0.05], 0.015, B);
  }
  for (let i = 0; i < 9; i++) {
    const a = h(90 + i) * 6.283,
      q = 5 + 7 * h(100 + i);
    (i % 3 === 2 ? billets : twigs)(Q(Math.cos(a) * q, Math.sin(a) * q), i % 3 === 2 ? 2 : 8, 0.9, i + k);
  }
  if (h(4) < 0.4) wheel(Q(L / 2 + 1.05, 1.5, 0), 0.45, 0.35);
  return {
    half: L / 2,
    deep: D / 2,
    door: [X, F - 0.6],
    seat: [L * 0.24, F - 0.35],
    chopAt: [-L / 2 - 1.2, -4.1],
    chop: [-L / 2 - 0.9, -5.0],
    hideAt: [L / 2 + 1.2, -3.6],
    hide: [L / 2 + 0.75, -4.4],
    pipe: [C, 4.35, 0.2],
  }; // where whoever lives here stands and sits
}
