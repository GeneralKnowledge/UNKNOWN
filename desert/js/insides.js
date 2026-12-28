// What is inside the ruins. Each is a room of its own, kept far under the place it belongs to and
// reached by walking into the dark of a doorway. +z leads in; the way back is always at z 0.
// Nothing here is explained, and nothing here wants anything.
import { Mason, PALE, DARK, VOID, GREEN, ROCK } from 'base/blocks.js';
import * as THREE from 'base/vendor/three.module.min.js';
import { all, skin, capsule as cap, egg, Footing } from 'base/forms.js';
import { noise } from 'base/random.js';
import { sample, builtNear, placedType } from './world.js';
import { watcher, mark } from './places.js';

// A shell to stand in: floor, walls, roof, and a black passage at the near end. back: whether another leads on.
function shell(
  b,
  w,
  l,
  h,
  { course = 1.2, roof = true, on = false, door = 1.3, tall = 3, floor = PALE } = {},
) {
  b.box(-w, w, -1, 0, 0, l, { course: 0, mat: floor });
  if (roof) b.box(-w, w, h, h + 1, 0, l, { course: 2.4 });
  for (const s of [-1, 1]) b.box(s > 0 ? w : -w - 1, s > 0 ? w + 1 : -w, -1, h + 1, 0, l, { course });
  const end = (z0, z1, open) => {
    if (!open) return b.box(-w, w, 0, h, z0, z1, { course });
    for (const s of [-1, 1]) b.box(s > 0 ? door : -w, s > 0 ? w : -door, 0, h, z0, z1, { course });
    b.box(-door, door, tall, h, z0, z1, { course });
  };
  end(-1, 0, true);
  end(l, l + 1, on);
  const dark = (z0, z1, zb) => {
    for (const s of [-1, 1])
      b.box(s > 0 ? door : -door - 0.3, s > 0 ? door + 0.3 : -door, 0, tall, z0, z1, { mat: VOID });
    b.box(-door, door, tall, tall + 0.3, z0, z1, { mat: VOID });
    b.box(-door, door, -0.3, 0.004, z0, z1, { mat: VOID });
    b.box(-door, door, 0, tall, zb, zb + 0.3, { mat: VOID });
  };
  dark(-4, -0.7, -4.3);
  if (on) dark(l + 0.7, l + 4, l + 4);
}
const bowl = (b, x, y, z) => {
  b.pillar(x, y, z, 0.07, 0.15, 0.09, { course: 0, mat: ROCK });
};

export const INSIDE = {
  // One room, and through it the same room again, with a little less in it.
  village(d, st, n = 0) {
    const b = new Mason(d.seed),
      left = 7 - n,
      on = n < 7;
    shell(b, 3.4, 8.4, 2.9, { course: 0.42, on, door: 0.8, tall: 2.2 });
    for (let i = 0; i < 5; i++)
      b.box(-3.4, 3.4, 2.62, 2.9, 0.7 + i * 1.7, 0.95 + i * 1.7, { course: 0, mat: DARK });
    b.box(-3, -1.7, 0, 0.62, 1.6, 7.2, { course: 0, mat: DARK });
    b.box(-3.35, -3.1, 0, 0.42, 1.6, 7.2, { course: 0.3 }); // the long table
    for (let i = 0; i < left; i++) bowl(b, -2.3 + 0.12 * Math.sin(i * 2.1), 0.62, 2.0 + i * 0.8);
    for (let i = 0; i < left; i++)
      b.block(-1.2, 0, 2.0 + i * 0.8, 0.42, 0.36, 0.42, { yaw: 0.3 * Math.sin(i * 5), course: 0 });
    for (let k = 0; k < 9; k++)
      b.block(1.7 + Math.cos(k * 0.698) * 0.62, 0, 4.2 + Math.sin(k * 0.698) * 0.62, 0.34, 0.3, 0.26, {
        yaw: -k * 0.698 + 1.57,
        mat: DARK,
      });
    if (left > 0)
      for (let k = 0; k < 4; k++)
        b.block(1.7, 0.04 + k * 0.05, 4.2, 0.1, 0.1, 0.7, {
          yaw: k * 0.8,
          pitch: 0.12,
          mat: ROCK,
          solid: false,
        });
    for (let i = 0; i < Math.max(0, 4 - (n >> 1)); i++)
      b.block(2.7, 0, 6.3 + i * 0.5, 0.36, 0.5, 0.36, { mat: ROCK, tx: 0.7, tz: 0.7 });
    if (!left) {
      b.block(0, 0, 7.4, 1.0, 0.45, 0.8, { mat: DARK });
      watcher(b, 0.11, 0, 0.6, 7.4, { course: 0 });
    }
    const k = left / 7,
      warm = [2.6 * k + 0.16, 1.15 * k + 0.34, 0.36 * k + 0.46];
    return {
      b,
      w: 0.8,
      on: on && 8.4,
      next: n + 1,
      ambient: [0.012 + 0.02 * k, 0.012 + 0.012 * k, 0.018],
      lamps: [
        {
          at: left ? [1.7, 0.55, 4.2] : [0, 2.5, 6.0],
          c: warm,
          r: left ? 2.6 : 2.8,
          flicker: left ? 0.16 : 0,
        },
      ],
      fog: [0, 0, 0],
      thick: 0.004,
    };
  },
  // A table with the whole desert on it, as it lies today.
  vault(d, st) {
    const b = new Mason(d.seed),
      W = 9,
      L = 19,
      N = 84,
      far = Math.hypot(d.x, d.z) > 4500,
      ox = far ? d.x : -900,
      oz = far ? d.z : 500,
      R = 4900,
      C = [0, 10],
      S = 5.4 / R;
    shell(b, W, L, 7.5, { floor: DARK });
    b.box(-5.7, 5.7, 0, 0.62, C[1] - 5.7, C[1] + 5.7, { course: 0, mat: DARK });
    for (const [x, z, w, l] of [
      [0, -5.6, 11.4, 0.2],
      [0, 5.6, 11.4, 0.2],
      [-5.6, 0, 0.2, 11],
      [5.6, 0, 0.2, 11],
    ])
      b.box(x - w / 2, x + w / 2, 0.62, 0.95, C[1] + z - l / 2, C[1] + z + l / 2, { course: 0 });
    const up = y => 0.68 + Math.max(0, y + 40) * S * 2.6,
      H = [];
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++)
        H.push(up(sample(ox - ((i / N) * 2 - 1) * R, oz - ((j / N) * 2 - 1) * R, st.T)));
    b.terrain(N, (i, j) => [((i / N) * 2 - 1) * 5.4, H[j * (N + 1) + i], C[1] + ((j / N) * 2 - 1) * 5.4]);
    const on = (x, z) => [(ox - x) * S, C[1] - (z - oz) * S],
      pin = (x, z, h, w, mat) => {
        const [a, c] = on(x, z);
        if (Math.abs(a) < 5.3 && Math.abs(c - C[1]) < 5.3)
          b.block(a, up(sample(x, z, st.T)) - 0.03, c, w, h + 0.03, w, {
            mat,
            tx: 0.55,
            tz: 0.55,
            solid: false,
          });
      };
    const T = {
      temple: [0.3, 0.19],
      mountain: [0.55, 0.7],
      needle: [0.34, 0.03],
      ring: [0.13, 0.08],
      door: [0.16, 0.09],
      blades: [0.12, 0.06],
    };
    for (const p of builtNear(ox, oz, R * 1.4)) {
      const [h, w] = T[p.type] ?? [0.06, 0.05];
      if (p.type !== 'dusk' && p.type !== 'shaft') pin(p.x, p.z, h, w, st.seen[p.id] ? GREEN : PALE);
    } // where you have been is lit
    pin(d.x, d.z, 0.62, 0.028, GREEN); // you. And someone else, who was further off the last time.
    const v = (st.maps = (st.maps ?? 0) + 1),
      a = d.seed * 6.28 + v * 0.35,
      r = 3300 * 0.66 ** (v - 1);
    pin(d.x + Math.cos(a) * r - (far ? 0 : r * 0.4), d.z + Math.sin(a) * r, 0.62, 0.028, GREEN);
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        b.pillar(s * 7.4, 0, 4 + i * 6, 0.5, 0.7, 7.5);
        b.box(s > 0 ? 8.85 : -9.02, s > 0 ? 9.02 : -8.85, 1.2, 5.6, 5 + i * 6, 9 + i * 6 - 0.1, {
          mat: DARK,
          glyph: 1.1,
        });
      }
    b.ring(0, 6.6, C[1], 1.5, 0.28, 0.28, { pitch: Math.PI / 2, mat: GREEN, n: 30, gap: 0.3, solid: false });
    return {
      b,
      w: 1.3,
      ambient: [0.022, 0.026, 0.034],
      lamps: [
        { at: [2.4, 5.6, C[1] + 3.0], c: [2.2, 1.9, 1.45], r: 5.2 },
        { at: [0, 4.6, 1.6], c: [0.1, 0.24, 0.3], r: 3 },
      ],
      fog: [0.004, 0.006, 0.009],
      thick: 0.006,
    };
  },
  // A well, and night at the top of it, whatever the hour outside.
  needle(d) {
    const b = new Mason(d.seed),
      R = 8,
      n = 18,
      h = 30,
      c = [0, R + 1];
    b.box(-R - 3, R + 3, -1, 0, -1, 2 * R + 4, { course: 0, mat: DARK });
    const door = 1.25;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28319,
        w = 2 * (R + 1.4) * Math.tan(Math.PI / n) + 0.1,
        x = Math.sin(a) * (R + 0.7),
        z = c[1] - Math.cos(a) * (R + 0.7);
      b.block(x, i === 0 ? 3 : 0, z, w, h - (i === 0 ? 3 : 0) + 5 * b.r(), 1.4, {
        yaw: -a,
        course: 1.5,
        glyph: i % 3 === 1 ? 2.1 : 0,
        dx: 0,
        dz: 0,
        tx: 1.02,
      });
    }
    for (const s of [-1, 1]) b.box(s > 0 ? door : -4, s > 0 ? 4 : -door, 0, 3.4, -0.6, 0.6, { course: 1.2 });
    b.box(-4, 4, 3, 6, -0.6, 0.6, { course: 1.2 });
    for (const s of [-1, 1])
      b.box(s > 0 ? door : -door - 0.3, s > 0 ? door + 0.3 : -door, 0, 3, -4, 0, { mat: VOID });
    b.box(-door, door, 3, 3.3, -4, 0, { mat: VOID });
    b.box(-door, door, 0, 3, -4.3, -4, { mat: VOID });
    b.box(-door, door, -0.3, 0.004, -4, 0, { mat: VOID });
    for (let i = 0; i < 40; i++) {
      const a = 0.6 + i * 0.29,
        y = 0.3 + i * 0.62;
      b.block(Math.sin(a) * (R - 0.6), y, c[1] - Math.cos(a) * (R - 0.6), 1.9, 0.35, 1.5, {
        yaw: -a,
        course: 0,
        mat: DARK,
        solid: false,
      });
    } // a stair for something with a longer step
    b.ring(0, 0.02, c[1], 3.4, 0.5, 0.12, { pitch: Math.PI / 2, n: 44, gap: 0.22, mat: GREEN, solid: false });
    b.block(0, 0, c[1], 1.5, 0.42, 1.5, { mat: PALE });
    if (d.id === placedType('needle').id) mark(b, d, 0, 0.03, c[1], 5.4, { middle: false });
    return {
      b,
      w: door,
      sky: true,
      ambient: [0.01, 0.014, 0.024],
      lamps: [
        { at: [0, 0.8, c[1]], c: [0.1, 0.42, 0.36], r: 2.8 },
        { at: [0, 27, c[1]], c: [0.3, 0.42, 0.72], r: 10 },
      ],
      fog: [0.0, 0.0, 0.0],
      thick: 0.0,
    };
  },
  // A hall as long as the mountain is deep. They stand along it, and they are polite enough not to move while watched.
  mountain(d) {
    const b = new Mason(d.seed),
      W = 23,
      L = 168,
      H = 50;
    shell(b, W, L, H, { course: 3.2, door: 5, tall: 14, floor: DARK });
    for (const s of [-1, 1])
      for (let i = 0; i < 9; i++) {
        b.block(s * 13, 0, 12 + i * 17, 6, 1.4, 6, { mat: DARK });
        b.pillar(s * 13, 1.4, 12 + i * 17, 2.3, 3.1, H - 1.4, { course: 3 });
        b.box(s > 0 ? 13 : -W, s > 0 ? W : -13, 34, 37, 10.5 + i * 17, 13.5 + i * 17, { course: 0 });
      }
    for (let i = 0; i < 6; i++)
      b.box(-W + 3, W - 3, 0, 0.42 * (i + 1), 134 + i * 1.5, L, { course: 0, seed: 0.3 });
    b.ring(0, 25, 163, 15, 2.6, 2, { n: 64, gap: 0.26, mat: GREEN });
    watcher(b, 1.5, 0, 2.52, 152, { yaw: Math.PI, course: 1.6 }); // the greatest has its back to the door
    const stand = [];
    for (const s of [-1, 1])
      for (let i = 0; i < 7; i++) stand.push([s * 13, 20.5 + i * 17, s > 0 ? Math.PI / 2 : -Math.PI / 2]);
    return {
      b,
      w: 5,
      stand,
      ambient: [0.016, 0.022, 0.03],
      lamps: [
        { at: [0, 25, 150], c: [0.9, 2.1, 2.0], r: 26 },
        { at: [0, 34, 66], c: [0.46, 0.5, 0.6], r: 22 },
        { at: [0, 5, 10], c: [0.42, 0.33, 0.22], r: 9 },
      ],
      fog: [0.02, 0.042, 0.046],
      thick: 0.0075,
    };
  },
  // Under the middle of the three. A hand, up to the wrist in the floor. It is the same hand.
  shaft(d) {
    const b = new Mason(d.seed),
      R = 33,
      n = 40,
      H = 62,
      C = R + 1,
      z1 = 2 * R + 2,
      door = 1.25;
    b.box(-R - 4, R + 4, -1, 0, -1, z1 + 1, { course: 0, mat: DARK });
    b.box(-R - 4, R + 4, H, H + 1, -1, z1 + 1, { course: 0, mat: DARK });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28319,
        w = 2 * (R + 1.6) * Math.tan(Math.PI / n) + 0.1,
        gap = i === 0 || i === n / 2 ? 3 : 0;
      b.block(Math.sin(a) * (R + 0.8), gap, C - Math.cos(a) * (R + 0.8), w, H - gap, 1.6, {
        yaw: -a,
        course: 2.6,
        tx: 1.02,
        glyph: i % 5 === 2 ? 3.4 : 0,
      });
      if (i % 5 === 0 && gap === 0)
        b.block(Math.sin(a) * (R - 0.6), 0, C - Math.cos(a) * (R - 0.6), 3.4, H, 2.6, {
          yaw: -a,
          course: 2.6,
          tz: 0.6,
        });
    }
    for (const [z, s] of [
      [0, 1],
      [z1, -1],
    ]) {
      for (const q of [-1, 1]) {
        b.box(q > 0 ? door : -4, q > 0 ? 4 : -door, 0, 3.4, z - 0.7, z + 0.7, { course: 1.2 });
        b.box(
          q > 0 ? door : -door - 0.3,
          q > 0 ? door + 0.3 : -door,
          0,
          3,
          Math.min(z - s * 4, z),
          Math.max(z - s * 4, z),
          { mat: VOID },
        );
      }
      b.box(-4, 4, 3, 6, z - 0.7, z + 0.7, { course: 1.2 });
      const a = Math.min(z - s * 4, z),
        e = Math.max(z - s * 4, z);
      b.box(-door, door, 3, 3.3, a, e, { mat: VOID });
      b.box(-door, door, -0.3, 0.004, a, e, { mat: VOID });
      b.box(-door, door, 0, 3, z - s * 4.3 - 0.15, z - s * 4.3 + 0.15, { mat: VOID });
      b.ring(0, 1.45, z + s * 0.95, 1.95, 0.4, 0.5, { mat: DARK, n: 34, gap: 0.62, course: 0, solid: false });
    }
    mark(b, d, 0, 0.03, C, 24, { self: 'all', middle: false, thick: 0.1 });
    // wrist, palm and fingers of the one outside, stood on end; its palm is towards the door it is reached by
    const K = 0.35,
      h = (x, y, z) => [(x + 139) * K, (z - 352) * K, C + 1 - (y - 8) * K],
      parts = [
        cap(h(-150, 4, 330), h(-144, 6, 362), 13.5 * K, 12 * K),
        egg(h(-139, 8, 378), [21 * K, 25 * K, 10 * K]),
        cap(h(-120, 9, 366), h(-94, 20, 388), 7 * K, 5.6 * K),
        cap(h(-94, 20, 388), h(-92, 32, 408), 5.6 * K, 4.4 * K),
      ];
    for (let i = 0; i < 4; i++) {
      const x = -155 + i * 11,
        l = [40, 47, 45, 36][i],
        k = h(x - 3 + i * 2, 12 + i, 398 + l * 0.55),
        t = h(x - 3 + i * 2.4, 25 + i * 2, 398 + l);
      parts.push(cap(h(x, 9, 394), k, 6.6 * K, 5.6 * K), cap(k, t, 5.6 * K, 4.2 * K));
    }
    const g = all(
        skin({
          parts,
          rough: (x, y, z) =>
            0.38 * noise(x / 4.5, (y + z) / 6, 71) + 0.16 * noise((x + z) / 1.6, y / 1.6, 72),
          most: 0.7,
          cell: 0.55,
          melt: 1.8,
          floor: -2,
        }),
      ).geometry,
      solid = [
        [-4.8, 0, C - 4],
        [4.8, 0, C - 4],
        [4.8, 0, C + 5],
        [-4.8, 0, C + 5],
        [-7, 14, C - 3.4],
        [7, 14, C - 3.4],
        [7, 14, C + 4],
        [-7, 14, C + 4],
      ];
    b.solidOnly(solid);
    b.ring(-2.5, 1.6, C + 1, 6.4, 1.1, 1.7, {
      pitch: Math.PI / 2,
      n: 40,
      gap: 0.12,
      from: 2.2,
      course: 0,
      mat: DARK,
      rough: 0.05,
      glyph: 1.3,
    });
    for (let i = 0; i < 5; i++)
      b.ring(6 + i * 3.3, 1.5 - i * 0.12, C + 1 + i * 0.5, 2.1, 0.6, 0.6, {
        n: 20,
        gap: 0,
        pitch: i % 2 ? Math.PI / 2 : 0.25,
        course: 0,
        mat: DARK,
      });
    b.block(0, 0, C - 11, 1.5, 1.1, 1.5, { mat: DARK });
    b.block(0, 0, C - 10.3, 1.5, 2.7, 0.4, { mat: DARK }); // a seat. The dust on it has been disturbed
    return {
      b,
      w: door,
      more: [g],
      on: z1,
      leads: 'giant',
      ambient: [0.01, 0.013, 0.018],
      lamps: [
        { at: [4, 9, C - 19], c: [0.95, 0.78, 0.55], r: 17 },
        { at: [-12, 34, C + 15], c: [0.4, 0.95, 1.0], r: 24 },
        { at: [0, 3.5, 5], c: [0.24, 0.2, 0.15], r: 6 },
      ],
      fog: [0.008, 0.014, 0.017],
      thick: 0.007,
    };
  },
  // Inside the one that was buried. It has seven seats too, as the room under the temple has. Six are taken.
  giant(d) {
    const own = d.id === placedType('giant').id,
      b = new Mason(d.seed),
      W = 12,
      L = 31,
      H = 13,
      M = 15;
    shell(b, W, L, H, { course: 0, on: own, door: 1.25, tall: 3, floor: DARK });
    for (let i = 0; i < 8; i++) {
      const z = 1.6 + i * 3.9,
        r = 12.4 - 0.05 * (z - M) ** 2 * 0.25;
      b.ring(0, 1.4, z, r, 1.5, 1.1, { mat: ROCK, n: 34, gap: 0.62, course: 0, rough: 0.12, solid: false });
    }
    b.block(0, 11.6, 0.4, 2.2, 1.6, L - 0.8, { mat: ROCK, course: 0, solid: false });
    b.block(0, 0, M, 5, 0.5, 5, { mat: DARK });
    b.ring(0, 3.4, M, 1.9, 0.42, 0.4, { mat: GREEN, n: 28, gap: 0.3 });
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.42,
        x = -Math.sin(a) * 9.6,
        z = M + Math.cos(a) * 9.4,
        m = i === 5 ? DARK : PALE;
      b.block(x, 0, z, 1.5, 1.1, 1.5, { yaw: -a, mat: m });
      b.block(-Math.sin(a) * 10.5, 0, M + Math.cos(a) * 10.2, 1.5, 2.7, 0.4, { yaw: -a, mat: m });
      if (i !== 5) watcher(b, 0.17, x, 1.32, z - 0.1, { course: 0, yaw: 0 });
    }
    if (own)
      for (const z of [1.1, L - 1.1])
        b.ring(0, 1.45, z, 1.95, 0.4, 0.5, { mat: DARK, n: 34, gap: 0.62, course: 0, solid: false });
    return {
      b,
      w: 1.25,
      on: own && L,
      leads: 'shaft',
      beat: 0,
      ambient: [0.02, 0.013, 0.012],
      lamps: [
        { at: [0, 3.4, M - 0.9], c: [0.9, 0.34, 0.2], r: 7, flicker: 1e-6 },
        { at: [0, 8.5, M + 4], c: [0.2, 0.1, 0.08], r: 11, flicker: 1e-6 },
        { at: [0, 2.5, 2.4], c: [0.1, 0.08, 0.07], r: 4 },
      ],
      fog: [0.012, 0.006, 0.005],
      thick: 0.012,
    };
  },
};
