// What the high fall hides. Nothing points to it: a line of flat stones at the water's edge goes further round than it needs to.
// Behind the cliff is where the face by the river was made. They tried it small first, and then less small.
import { Mason, PALE, DARK, VOID, ROCK, GREEN } from 'base/blocks.js';
import { stair } from 'base/worn.js';
import { hash, noise } from 'base/random.js';
import { sample, SIDE } from './land.js';

const S = SIDE,
  FACE = -Math.PI / 2; // both doors look out over the valley
const topX = S.x - 44,
  topZ = S.z + 17;
export const mouth = { x: S.x - 11.3, y: S.pool + 0.24, z: S.z + 0.5, yaw: FACE, z0: 0.5, w: 0.95, tall: 3 };
export const head = { x: topX, y: sample(topX, topZ) + 0.1, z: topZ, yaw: FACE, z0: 0.5, w: 0.95, tall: 3 };

// A doorway into blackness: rough stones leaning on each other below, a dressed frame above ground.
function doorway(b, rough) {
  const w = 0.95,
    dark = o => b.box(...o, { mat: VOID, course: 0 });
  dark([-w - 0.3, -w, -0.4, 3.1, 0.35, 2.4]);
  dark([w, w + 0.3, -0.4, 3.1, 0.35, 2.4]);
  dark([-w, w, 2.7, 3.1, 0.35, 2.4]);
  dark([-w, w, -0.4, 0.004, 0.35, 2.4]);
  dark([-w, w, 0, 3, 2.1, 2.4]);
  if (rough) {
    // fallen slabs that happen to leave a gap
    b.block(-1.9, -3, 1.5, 2.0, 7.4, 3.4, {
      mat: ROCK,
      tx: 0.55,
      tz: 0.7,
      dx: 0.5,
      course: 0,
      yaw: 0.1,
      roll: -0.04,
    });
    b.block(1.85, -3, 1.3, 1.7, 6.0, 3.4, { mat: ROCK, tx: 0.8, tz: 0.7, course: 0, yaw: -0.16, roll: 0.03 });
    b.block(0.5, 2.7, 1.5, 5.2, 1.5, 3.4, {
      mat: ROCK,
      tx: 0.5,
      tz: 0.6,
      dx: 0.7,
      roll: 0.14,
      yaw: 0.1,
      course: 0,
    });
    b.block(3.6, -3, 1.4, 2.6, 4.6, 2.8, { mat: ROCK, tx: 0.4, tz: 0.5, course: 0, yaw: 0.5 });
    b.block(-3.9, -3, 1.8, 2.4, 4.2, 2.6, { mat: ROCK, tx: 0.5, tz: 0.4, course: 0, yaw: -0.4 });
    b.block(-1.3, 3.9, 2.2, 2.8, 2.4, 2.2, { mat: ROCK, tx: 0.3, tz: 0.5, course: 0, yaw: -0.3 });
    return;
  }
  for (const s of [-1, 1]) {
    b.block(s * 1.6, -2, 1.3, 1.25, 5, 3.4, { course: 0.7, tx: 0.95 });
  }
  b.block(0, 2.8, 1.3, 4.7, 0.8, 3.6, { course: 0, tx: 0.96 });
  b.block(0.1, 3.55, 1.5, 3.7, 0.5, 2.8, { course: 0, yaw: 0.03 });
  b.block(0, -2, 3.6, 4.4, 5.3, 1.6, { course: 0.7, tx: 0.96, tz: 0.8 });
}
// The stones round the edge of the pool, and both doorways. Returns what the walker can bump into.
export function outside(stage) {
  const list = [],
    put = (b, d) => {
      stage.mesh(b, d).object.rotation.y = d.yaw;
      list.push({ d, solids: b.solids, r: 26 });
    };
  const b = new Mason(5),
    at = { x: S.x - 10.2, y: S.pool, z: S.z, yaw: 0 };
  let z = -10.5;
  for (let i = 0; z < 1.6; i++) {
    const l = 1.5 + 0.8 * hash(i, 1, 5),
      x = 0.5 * noise(i * 0.7, 3, 5);
    b.block(x, -2.6, z + l / 2, 3.2 + 0.7 * hash(i, 2, 5), 2.76 + 0.09 * hash(i, 3, 5), l - 0.07, {
      mat: hash(i, 4, 5) < 0.3 ? PALE : ROCK,
      tx: 0.93,
      tz: 0.95,
      course: 0,
      yaw: 0.12 * (hash(i, 5, 5) - 0.5),
    });
    z += l;
  }
  b.solidOnly([
    [-1.5, -3, -10.4],
    [1.5, -3, -10.4],
    [1.5, -3, z],
    [-1.5, -3, z],
    [-1.5, 0.17, -10.4],
    [1.5, 0.17, -10.4],
    [1.5, 0.17, z],
    [-1.5, 0.17, z],
  ]); // no foot goes down between them
  put(b, at);
  const m = new Mason(6);
  doorway(m, true);
  put(m, mouth);
  const t = new Mason(7);
  doorway(t, false);
  t.box(-1.9, 1.9, -2, 0.06, -2.6, 0.4, { course: 0 });
  put(t, head);
  return list;
}
// The workshop. face: the shape of the face by the river, looking to -z, about 14 wide.
export function hollow(face) {
  const b = new Mason(8),
    W = 9,
    A = 8,
    L = 40,
    H = 17,
    up = 10.88,
    more = [],
    sx = 6.7;
  const wall = (...o) => b.box(...o, { course: 1.4 });
  // the way in: water made it, and somebody has made it wider
  b.box(-1.6, 1.6, -1, 0, -1, A, { mat: ROCK, course: 0 });
  for (let i = 0; i < 5; i++)
    for (const s of [-1, 1])
      b.block(s * (1.95 + 0.2 * hash(i, s + 2, 9)), -0.5, i * 1.85, 1.5, 4.4, 1.95, {
        mat: ROCK,
        tx: 1.25,
        tz: 1.02,
        yaw: 0.16 * (hash(i, s + 5, 9) - 0.5),
        course: 0,
      });
  b.box(-2.6, 2.6, 3.3, 4.3, -1, A, { mat: ROCK, course: 0 });
  const dark = (x, y, w, z0, z1, end) => {
    for (const s of [-1, 1])
      b.box(x + (s > 0 ? w : -w - 0.3), x + (s > 0 ? w + 0.3 : -w), y, y + 3, z0, z1, { mat: VOID });
    b.box(x - w, x + w, y + 3, y + 3.3, z0, z1, { mat: VOID });
    b.box(x - w, x + w, y - 0.3, y + 0.004, z0, z1, { mat: VOID });
    b.box(x - w, x + w, y, y + 3, end, end + 0.3, { mat: VOID });
  };
  dark(0, 0, 1.1, -4, -0.8, -4.3);
  dark(sx, up, 1.1, L + 0.8, L + 4, L + 4);
  // the hall
  b.box(-W, W, -1, 0, A, L, { course: 0, mat: DARK });
  b.box(-W, W, H, H + 1, A, L, { course: 2.6 });
  for (const s of [-1, 1]) wall(s > 0 ? W : -W - 1, s > 0 ? W + 1 : -W, -1, H + 1, A, L);
  for (const s of [-1, 1]) wall(s > 0 ? 1.3 : -W, s > 0 ? W : -1.3, 0, H, A - 1, A);
  wall(-1.3, 1.3, 3.2, H, A - 1, A);
  wall(-W, sx - 1.1, 0, H, L, L + 1);
  wall(sx + 1.1, W, 0, H, L, L + 1);
  wall(sx - 1.1, sx + 1.1, 0, up, L, L + 1);
  wall(sx - 1.1, sx + 1.1, up + 3, H, L, L + 1);
  // up and out, worn by everyone who carried stone
  stair(b, sx - 2.1, W, 0, up, 14, 35, 34, { use: 0.9, keep: 0.4, mat: PALE, under: 0.6 });
  b.box(sx - 2.1, W, -0.5, up, 35, L, { course: 1.4 });
  b.hex(
    [
      [sx - 2.6, 0, 14.6],
      [sx - 2.1, 0, 14.6],
      [sx - 2.1, 0, 35],
      [sx - 2.6, 0, 35],
      [sx - 2.6, 0.5, 14.6],
      [sx - 2.1, 0.5, 14.6],
      [sx - 2.1, up + 0.35, 35],
      [sx - 2.6, up + 0.35, 35],
    ],
    { course: 1.4 },
  );
  b.box(sx - 2.6, sx - 2.1, 0, up + 0.35, 35, L, { course: 1.4 });
  // the same face, again and again. The first would sit in a hand
  const show = (x, y, z, k, yaw, stand) => {
    more.push({ geometry: face, at: [x, y, z], yaw, size: k });
    if (stand)
      b.block(x, 0, z, 13 * k + 0.35, y + 0.05 * k, 14 * k + 0.35, {
        yaw,
        tx: 0.94,
        tz: 0.94,
        course: y > 0.8 ? 0.6 : 0,
      });
    const r = 6.4 * k;
    b.solidOnly([
      [x - r, y, z - r],
      [x + r, y, z - r],
      [x + r, y, z + r],
      [x - r, y, z + r],
      [x - r * 0.7, y + 12 * k, z - r * 0.7],
      [x + r * 0.7, y + 12 * k, z - r * 0.7],
      [x + r * 0.7, y + 12 * k, z + r * 0.7],
      [x - r * 0.7, y + 12 * k, z + r * 0.7],
    ]);
  };
  [
    [11, 0.016, 1.15],
    [13.1, 0.034, 1.1],
    [15.9, 0.075, 1.0],
    [19.6, 0.14, 0.8],
    [24.6, 0.24, 0.5],
  ].forEach(([z, k, y], i) =>
    show(-W + 1.5 + 6.5 * k, y, z, k, -Math.PI / 2 - 0.12 * (i % 2 ? 1 : -1), true),
  );
  show(-2.3, 0.9, L - 3.6, 0.66, 0, false);
  b.box(-7.6, 3.2, 0, 1, L - 7.6, L, { course: 0.5 }); // the last of them never left the wall
  // chips, and what they stood on to reach
  for (let i = 0; i < 80; i++) {
    const u = hash(i, 1, 11),
      v = hash(i, 2, 11),
      z = L - 8 - 5 * v * v,
      x = -8 + 11 * u,
      q = 0.08 + 0.3 * hash(i, 3, 11) ** 2;
    b.block(x, -0.03, z, q * 1.6, q, q * 1.2, {
      mat: hash(i, 4, 11) < 0.7 ? PALE : ROCK,
      yaw: 6 * hash(i, 5, 11),
      roll: 0.4 * hash(i, 6, 11),
      course: 0,
      tx: 0.7,
      tz: 0.6,
      solid: false,
    });
  }
  for (const x of [-6.6, 2.4]) {
    for (const z of [L - 8.4, L - 7.2])
      b.block(x, 0, z, 0.2, 8.6, 0.2, { mat: DARK, course: 0, roll: 0.02, solid: false });
    for (let i = 0; i < 9; i++)
      b.block(x, 0.8 + i * 0.85, L - 7.8, 0.1, 0.08, 1.3, { mat: DARK, course: 0, solid: false });
  }
  b.block(-2.1, 6.9, L - 7.8, 9.8, 0.12, 0.9, { mat: DARK, course: 0, roll: 0.012, solid: false });
  b.block(2.4, 0, 20, 2.6, 0.75, 1.3, { mat: PALE, course: 0, yaw: 0.2 });
  b.block(2.1, 0.74, 20.1, 0.34, 0.07, 0.07, { mat: DARK, yaw: 0.7, solid: false });
  b.block(2.7, 0.74, 19.8, 0.4, 0.05, 0.05, { mat: DARK, yaw: -0.4, solid: false }); // two chisels where they were put down
  return {
    b,
    more,
    kept: [face],
    near: { x: 0, y: 0, z: 0, w: 1.1 },
    far: { x: sx, y: up, z: L, w: 1.1 },
    ambient: [0.02, 0.026, 0.026],
    fog: [0.006, 0.01, 0.01],
    thick: 0.008,
    lamps: [
      { at: [sx - 0.6, up + 3.6, L - 1.8], c: [1.9, 2.05, 1.9], r: 5.5 },
      { at: [0, 2.3, A + 0.2], c: [0.16, 0.42, 0.4], r: 4.5 },
      { at: [-3.5, 14.5, 23], c: [0.42, 0.52, 0.52], r: 6 },
    ],
  };
}
