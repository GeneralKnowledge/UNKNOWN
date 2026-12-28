// What was built here, by the same people who built in the desert, when this was the middle of their world.
// Local space: y 0 is the ground, -z the front.
import * as THREE from 'base/vendor/three.module.min.js';
import { Mason, PALE, DARK, GREEN, ROCK } from 'base/blocks.js';
import { capsule as cap, egg, skin, all } from 'base/forms.js';
import { overgrow, leafMat, leafShade, bark } from 'base/climbers.js';
import { KINDS, grow, flesh } from 'base/trees.js';
import { hash, noise, smooth } from 'base/random.js';
import { sample, out, sites, half, floorWide, level, river, middle, SIDE, lived } from './land.js';

const steps = (b, x0, x1, z0, dz, y0, y1, n, o) => {
  for (let i = 0; i < n; i++)
    b.box(x0, x1, y0 - 3, y0 + ((y1 - y0) * (i + 1)) / n, z0 + (dz * i) / n, z0 + dz, { course: 0, ...o });
};
const BUILD = {
  gate(b, d, rest) {
    // where the walker starts: a paved landing over the valley, and a ring that once closed it
    b.box(-13, 13, -4, 0.35, -9, 9, { course: 0.9 });
    for (const s of [-1, 1]) {
      b.block(s * 8.2, 0, 4, 4.6, 11.5, 4.2, { tx: 0.8, tz: 0.8, course: 1.3 });
      b.block(s * 8.2, 11.5, 4, 4.6, 1.3, 4.2, { course: 0 });
    }
    b.ring(0, 13.4, 4, 7.4, 1.8, 1.8, { gap: 0.42, n: 30, course: 1.2, rough: 0.12, mat: GREEN });
    for (const [x, z, h] of [
      [-12, -7, 5.2],
      [12, -7, 2.1],
      [-12, 0, 1.2],
      [12, 1, 4.4],
    ])
      b.pillar(x, 0.35, z, 0.75, 0.6, h);
    b.block(9.5, 0.35, -3.4, 1.3, 1.2, 5.4, { yaw: 0.35, roll: 0.1, course: 0 });
    steps(b, -4, 4, -14.5, 5.6, -2.6, 0.3, 9);
    b.rubble(-15, 0, 6, 6, 9, 1.4, { rest });
    b.rubble(14, 0, -9, 7, 11, 1.2, { rest });
  },
  bridge(b, d, rest) {
    const hw = half(d.z) + 9,
      y = z => 1.1 + 3.6 * Math.cos((z / hw) * 1.45),
      n = 20;
    for (let i = 0; i < n; i++) {
      const z0 = -hw + (2 * hw * i) / n,
        z1 = z0 + (2 * hw) / n,
        a = y(z0),
        c = y(z1),
        w = 3.1;
      if (Math.abs(z0 + z1) / 2 < hw * 0.29) continue;
      b.hex(
        [
          [-w, a - 1.5, z0],
          [w, a - 1.5, z0],
          [w, c - 1.5, z1],
          [-w, c - 1.5, z1],
          [-w, a, z0],
          [w, a, z0],
          [w, c, z1],
          [-w, c, z1],
        ],
        { course: 0.8 },
      );
      if (![4, 5, 12].includes(i))
        b.box(-3.5, -2.8, Math.min(a, c) - 0.3, Math.max(a, c) + 0.85, z0, z1 - 0.1, { course: 0 });
      if (![2, 9, 10, 15].includes(i))
        b.box(2.8, 3.5, Math.min(a, c) - 0.3, Math.max(a, c) + 0.85, z0, z1 - 0.1, { course: 0 });
    }
    for (const z of [-hw * 0.36, hw * 0.36]) b.block(0, -4, z, 7.4, y(z) + 2.8, 3.2, { tz: 0.75, course: 1 });
    for (const s of [-1, 1]) {
      b.box(-4.2, 4.2, -5, y(hw) - 0.1, s > 0 ? hw - 1 : -hw - 7, s > 0 ? hw + 7 : -hw + 1, { course: 0.9 });
      steps(b, -3.2, 3.2, s * (hw + 11.5), -s * 5, -0.2, y(hw) - 0.1, 5);
      b.block(-3.9, 0, s * (hw + 1), 1.6, 5.6, 1.6, { tx: 0.8, tz: 0.8, course: 1 });
      if (s > 0) b.block(3.9, 0, s * (hw + 1), 1.6, 5.6, 1.6, { tx: 0.8, tz: 0.8, course: 1 });
    }
  },
  aqueduct(b, d, rest) {
    // it brought water across the whole valley, eighty metres up
    const W = floorWide(d.z) + 70,
      n = 13,
      s = (2 * W) / n,
      D = 74,
      rd = s * 0.4,
      gone = new Set([5, 6, 9]);
    const rx = river(d.z) - d.x;
    for (let i = 0; i <= n; i++) {
      let x = -W + i * s;
      if (Math.abs(x - rx) < 16) x = rx + 19 * Math.sign(x - rx || 1);
      const y = rest(x, 0),
        top = i === 6 ? 41 : D - rd - 4;
      if (y > top - 4) continue;
      b.block(x, y - 6, 0, 13.5, 22, 11.5, { tx: 0.86, tz: 0.86, course: 2.2 });
      b.block(x, y + 15.6, 0, 11.4, top - y - 15.6, 9.6, { tx: 0.88, tz: 0.84, course: 2.2 });
      b.block(x, y + 15, 0, 12.8, 1.6, 11, { course: 0 });
      if (i !== 6) b.block(x, top - 1.4, 0, 11.6, 1.8, 9.4, { course: 0 });
    }
    for (let i = 0; i < n; i++) {
      const x = -W + (i + 0.5) * s,
        half1 = gone.has(i),
        k = 16,
        y = D - rd - 3;
      for (let j = 0; j < k; j++) {
        const a = (Math.PI * j) / k,
          e = (Math.PI * (j + 1)) / k;
        if (half1 && (i === 9 ? j > 4 : i === 5 ? j < 11 : j > 2)) continue;
        const r0 = rd,
          r1 = rd + 3.4,
          p = (t, r, z) => [x + Math.cos(t) * r * 1.02, y + Math.sin(t) * r, z];
        b.hex(
          [
            p(a, r0, -3.4),
            p(e, r0, -3.4),
            p(e, r0, 3.4),
            p(a, r0, 3.4),
            p(a, r1, -3.4),
            p(e, r1, -3.4),
            p(e, r1, 3.4),
            p(a, r1, 3.4),
          ],
          { course: 0 },
        );
      }
      if (!half1) {
        b.box(x - s / 2, x + s / 2, D - 0.4, D + 2.2, -4, 4, { course: 1.6 });
        b.box(x - s / 2, x + s / 2, D + 2.2, D + 4.2, -4, -2.7, { course: 0 });
        b.box(x - s / 2, x + s / 2, D + 2.2, D + 4.2, 2.7, 4, { course: 0 });
      }
    }
    b.rubble(-W + 6 * s, 0, 4, 20, 16, 5, { rest });
    b.rubble(-W + 9.6 * s, 0, -2, 18, 14, 5.5, { rest });
  },
  temple(b, d, rest) {
    b.box(-31, 31, -6, 5, -26, 30, { course: 1.5 });
    b.box(-23, 23, 5, 10, -18, 26, { course: 1.5 });
    b.box(-16, 16, 10, 14.5, -11, 22, { course: 1.5 });
    steps(b, -5.5, 5.5, -41, 15.2, -0.5, 5, 16);
    steps(b, -5, 5, -24.6, 6.8, 5, 10, 14);
    steps(b, -4.5, 4.5, -16.6, 5.8, 10, 14.5, 13);
    for (const s of [-1, 1]) {
      b.block(s * 8.4, 0, -33, 3, 7.4, 3, { tx: 0.8, tz: 0.8, course: 1.2 });
      b.box(s * 7.2 - 1.2, s * 7.2 + 1.2, 5, 7.2, -26, -18, { course: 0 });
    }
    for (let i = 0; i < 5; i++)
      for (const s of [-1, 1]) {
        const z = -8 + i * 6.6,
          h = i === 3 && s > 0 ? 4 : i === 0 && s < 0 ? 6.5 : 11;
        b.pillar(s * 11.5, 14.5, z, 1.25, 1.05, h, { course: 1.6 });
        b.pillar(s * 5, 14.5, z, 1.1, 0.95, i === 2 && s > 0 ? 3 : 11, { course: 1.6 });
      }
    b.box(-13.5, -3, 25.5, 27.4, -10, 12, { course: 0 });
    b.box(-13.5, 13.5, 25.5, 27.4, 12, 21.5, { course: 0 });
    b.block(8, 14.5, 3, 9, 1.8, 8, { yaw: 0.2, roll: 0.42, course: 0 });
    b.box(-13, 13, 14.5, 26, 19.5, 21.5, { course: 1.6, glyph: 0 });
    b.ring(0, 20.6, 19, 3.9, 0.9, 0.9, { gap: 0.32, n: 30, mat: GREEN });
    b.block(0, 14.5, 14, 4, 1.5, 3, { mat: DARK });
    b.rubble(18, 5, -20, 6, 14, 1.8);
    b.rubble(-27, 0, -31, 9, 14, 1.8, { rest });
    b.rubble(26, 0, 34, 9, 12, 2, { rest });
  },
  head(b, d, rest) {
    for (const [x, z, r, h] of [
      [0, 0, 7.5, 9],
      [0, 8.5, 5, 6],
    ])
      (b.solidOnly([
        [-r, -3, -r + z],
        [r, -3, -r + z],
        [r, -3, r + z],
        [-r, -3, r + z],
        [-r * 0.6, h, -r * 0.6 + z],
        [r * 0.6, h, -r * 0.6 + z],
        [r * 0.6, h, r * 0.6 + z],
        [-r * 0.6, h, r * 0.6 + z],
      ]),
        (b.solids.at(-1).unseen = true));
    b.rubble(-9, 0, 10, 9, 14, 2.2, { rest });
    b.rubble(10, 0, -4, 6, 7, 1.6, { rest });
    b.block(-13, -1, 14, 5, 4, 11, { yaw: 0.6, roll: 0.25, course: 1.4 });
  },
  round(b, d, rest) {
    b.block(0, -3, 0, 40, 3.3, 40, { tx: 0.98, tz: 0.98, course: 1 });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.2832,
        x = Math.cos(a) * 15,
        z = Math.sin(a) * 15,
        h = [9, 9, 3.4, 9, 9, 6, 9, 1.6, 9, 9, 9, 4.6, 9, 9][i];
      b.pillar(x, 0.2, z, 1.05, 0.85, h, { course: 1.3 });
      if (h === 9 && [0, 3, 8, 9, 12].includes(i)) {
        const e = ((i + 0.5) / 14) * 6.2832;
        b.block(Math.cos(e) * 14.7, 9.2, Math.sin(e) * 14.7, 1.8, 1.5, 7.6, { yaw: -e, course: 0 });
      }
    }
    b.ring(0, 0.5, 0, 6.2, 1.3, 0.9, { pitch: Math.PI / 2, gap: 0, n: 32, mat: DARK });
    b.block(0, 0.2, 0, 1.6, 2.4, 1.6, { tx: 0.7, tz: 0.7, mat: DARK });
  },
  warden(b, d, rest) {
    b.block(0, -5, 0, 24, 10, 20, { tx: 0.9, tz: 0.9, course: 1.8 });
    b.solidOnly([
      [-7, 4, -5.5],
      [7, 4, -5.5],
      [7, 4, 5.5],
      [-7, 4, 5.5],
      [-5, 40, -4],
      [5, 40, -4],
      [5, 40, 4],
      [-5, 40, 4],
    ]);
    b.solids.at(-1).unseen = true;
    if (d.id === 'wardenA') b.ring(0, 52, 2.5, 8.5, 1.5, 1.5, { gap: 0.4, n: 34, mat: GREEN, rough: 0.1 });
    b.rubble(0, 0, -17, 14, 16, 2.6, { rest });
  },
  seat(b, d, rest) {
    b.box(-9, 9, -5, 0.4, -8, 8, { course: 1.1 });
    b.box(-4.2, 4.2, 0.4, 3, 1, 6, { course: 1 });
    b.box(-4.2, 4.2, 3, 11, 4.5, 6.4, { course: 1.2 });
    for (const s of [-1, 1]) b.box(s * 4.7 - 0.8, s * 4.7 + 0.8, 0.4, 5.2, 0.6, 6, { course: 1 });
    b.ring(0, 13, 5.4, 3.1, 0.8, 0.8, { gap: 0.35, n: 26, mat: GREEN });
    b.rubble(-9, 0, -8, 5, 9, 1.2, { rest });
    steps(b, -3, 3, -12, 4.2, -2.4, 0.3, 8);
  },
};
// The rounded things: a face that came to rest beside the river, and the two who stand before the great fall.
const FORMS = {
  head: {
    hollow: [
      [-2.4, 5.5, -7.0, 1.7, 1.5],
      [2.4, 5.5, -7.0, 1.7, 1.5],
      [-1.2, 1.1, -7.2, 0.7, 0.8],
      [0, 1.1, -7.3, 0.7, 0.8],
      [1.2, 1.1, -7.2, 0.7, 0.8],
      [0, 2.3, -7.2, 0.8, 0.5],
    ],
    cell: 0.34,
    melt: 0.9,
    parts: () => [
      egg([0, 5.6, 0.6], [6.2, 7.0, 7.0]),
      egg([0, 2.4, -1.0], [4.9, 6.2, 5.6]),
      cap([0, 7.4, -6.6], [0, 4.0, -8.3], 0.7, 1.2),
      egg([-0.95, 3.8, -7.0], [0.8, 0.6, 0.9]),
      egg([0.95, 3.8, -7.0], [0.8, 0.6, 0.9]),
      cap([-4.5, 7.2, -4.6], [-0.7, 7.9, -6.9], 0.8, 0.95),
      cap([0.7, 7.9, -6.9], [4.5, 7.2, -4.6], 0.95, 0.8),
      egg([-2.4, 5.5, -5.2], [1.35, 0.62, 0.9]),
      egg([2.4, 5.5, -5.2], [1.35, 0.62, 0.9]),
      egg([-3.4, 3.4, -4.4], [1.5, 1.7, 1.4]),
      egg([3.4, 3.4, -4.4], [1.5, 1.7, 1.4]),
      cap([-1.7, 1.55, -6.5], [1.7, 1.55, -6.5], 0.42),
      cap([-1.4, 0.65, -6.4], [1.4, 0.65, -6.4], 0.52),
      egg([0, -1.6, -5.4], [2.2, 1.5, 1.5]),
      egg([0, 9.6, 0.4], [6.7, 0.9, 7.3]),
      egg([0, 11.2, 0.6], [5.6, 1.6, 6.2]),
      cap([0, 1, 3], [0, -1, 14], 5.2, 5.6),
      egg([-6.4, 4.2, 0.4], [0.9, 2.2, 1.5]),
      egg([6.4, 4.2, 0.4], [0.9, 2.2, 1.5]),
    ],
    turn: [0.12, 0, 0.3],
    shift: [0, 0.4, 0],
  },
  warden: {
    cell: 1.05,
    melt: 3,
    parts: d => [
      cap([0, 6, 0], [0, 22, 0.6], 8.2, 6.2),
      cap([0, 22, 0.6], [0, 38, 0], 6.2, 5.8),
      cap([-6.4, 37.5, 0], [6.4, 37.5, 0], 3.1),
      cap([-7.4, 36, -0.5], [-7.8, 26, -2.5], 2.5, 2.1),
      cap([-7.8, 26, -2.5], [-1.2, 25.5, -6.8], 2.1, 1.7),
      cap([7.4, 36, -0.5], [7.8, 26, -2.5], 2.5, 2.1),
      cap([7.8, 26, -2.5], [1.2, 24, -6.8], 2.1, 1.7),
      ...(d.id === 'wardenA'
        ? [
            cap([0, 38, 0], [0, 44, -0.6], 2.6, 2.4),
            egg([0, 47.4, -1.2], [3.5, 4.6, 3.9]),
            cap([-3.2, 49.6, -2.6], [3.2, 49.6, -2.6], 1.1),
          ]
        : [cap([0, 38, 0], [0.4, 41, 0], 2.8, 1.8)]),
      ...[-3, -1, 1, 3].map(i =>
        cap([i * 1.9, 5, -7.4 + Math.abs(i) * 0.8], [i * 1.2, 23, -5.4 + Math.abs(i) * 0.5], 0.9, 0.5),
      ),
    ],
  },
};
export class Ruins {
  constructor(stage) {
    Object.assign(this, {
      stage,
      list: [],
      bits: new Map(),
      leaf: leafMat(stage),
      shade: leafShade(stage),
      queue: [],
    });
  }
  #thing(d, b, greens, reach) {
    const { stage } = this,
      e = { d, solids: b.solids, rooms: b.rooms, on: [], reach };
    const m = new THREE.Mesh(b.geometry(), stage.stone);
    m.rotation.y = d.yaw;
    m.renderOrder = 1;
    e.on.push(stage.put(m, d));
    for (const g of greens) if (g) this.#leaves(e, g, d);
    return e;
  }
  #leaves(e, g, d, mat = this.leaf) {
    const { stage } = this,
      m = new THREE.Mesh(g, mat);
    m.rotation.y = d.yaw;
    m.renderOrder = 1;
    e.on.push(stage.put(m, d, false));
    const s = new THREE.Mesh(g, this.shade);
    s.rotation.y = d.yaw;
    e.on.push(this.#cast(s, d));
  }
  #cast(object, at) {
    const e = { object, at };
    this.stage.shade.add(object);
    this.stage.placed.add(e);
    this.stage.dirty();
    return e;
  }
  *build() {
    // one place at a time
    for (const s of sites) {
      const d = s,
        c = Math.cos(d.yaw),
        q = Math.sin(d.yaw),
        rest = (x, z) => sample(d.x + x * c + z * q, d.z - x * q + z * c) - d.y,
        b = new Mason(0.1 + 0.07 * this.list.length);
      BUILD[s.type](b, d, rest);
      const n = b.solids.length;
      const green = overgrow(b.solids, {
        seed: 0.2 + 0.05 * this.list.length,
        floor: rest,
        strands: s.type === 'aqueduct' ? 330 : s.type === 'temple' ? 230 : Math.min(150, n * 2.2),
        ivy: s.type === 'temple' ? 90 : s.type === 'aqueduct' ? 80 : 26,
        tufts: s.type === 'aqueduct' ? 260 : 130,
        long: s.type === 'aqueduct' ? 24 : s.type === 'warden' ? 9 : 8,
      });
      let reach = 0;
      for (const h of b.solids)
        reach = Math.max(reach, Math.hypot(Math.max(-h.lo[0], h.hi[0]), Math.max(-h.lo[2], h.hi[2])));
      const e = this.#thing(d, b, [green], reach + 2);
      yield;
      const F = FORMS[s.type];
      if (F) {
        const { geometry: g } = all(
          skin({
            mark: p => ({ mat: PALE, u: p[0] + p[2] * 0.6, v: p[1] }),
            parts: F.parts(d),
            cell: F.cell,
            melt: F.melt,
            floor: s.type === 'warden' ? 3 : -9,
            most: F.hollow ? 1.8 : 0.5,
            rough: (x, y, z) =>
              (F.hollow ?? []).reduce(
                (a, [i, j, k, w, h]) =>
                  a + h * Math.exp(-((x - i) ** 2 + ((y - j) * 1.5) ** 2 + (z - k) ** 2) / (w * w)),
                0,
              ) +
              0.18 * Math.sin(x * 1.3 + z) * Math.sin(y * 1.7) +
              0.1 * Math.sin(x * 3.1) * Math.sin(z * 2.7 + y),
          }),
        );
        if (F.turn) {
          g.rotateX(F.turn[0]);
          g.rotateZ(F.turn[2]);
          g.translate(...F.shift);
          g.computeBoundingSphere();
        }
        if (s.type === 'head') this.face = g;
        const m = new THREE.Mesh(g, this.stage.stone);
        m.rotation.y = d.yaw;
        m.renderOrder = 1;
        e.on.push(this.stage.put(m, d));
        yield;
      }
      if (s.type === 'temple') {
        this.#hero(e, d, rest);
        yield;
      }
      this.list.push(e);
    }
  }
  // The great tree that has the temple in its hand.
  #hero(e, d, rest) {
    const at = [-13, 10.6, 21],
      k = {
        ...KINDS[0],
        high: 41,
        trunk: 2.4,
        limbs: 15,
        bare: 0.3,
        reach: 0.5,
        spray: 5.2,
        sprays: 9,
        out: [0.6, 1.25],
      },
      g = flesh(grow(k, 0.62), 1);
    g.translate(...at);
    this.#leaves(e, g, d);
    const P = [],
      r = (i, s) => hash(i, s, 71);
    for (let i = 0; i < 15; i++) {
      let a = (i / 15) * 6.283 + (r(i, 1) - 0.5) * 0.4,
        x = at[0] + Math.cos(a) * 1.4,
        z = at[2] + Math.sin(a) * 1.4,
        w = 0.62 + 0.55 * r(i, 2),
        y = at[1] + 1.8,
        p = [x, y, z];
      const top = (X, Z) => {
        let h = rest(X, Z);
        for (const [w0, w1, z0, z1, H] of [
          [-31, 31, -26, 30, 5],
          [-23, 23, -18, 26, 10],
          [-16, 16, -11, 22, 14.5],
        ])
          if (X > w0 && X < w1 && Z > z0 && Z < z1) h = H;
        return h;
      };
      for (let j = 0; j < 22 && w > 0.13; j++) {
        a += (r(i, 10 + j) - 0.5) * 0.7;
        const X = x + Math.cos(a) * 1.7,
          Z = z + Math.sin(a) * 1.7,
          h = top(X, Z),
          n = [X, h + w * 0.35, Z];
        if (h > p[1] + 1.4) {
          a += 0.9;
          continue;
        }
        if (p[1] - h > 2) {
          P.push(cap(p, [X, p[1] - 0.3, Z], w, w * 0.95));
          p = [X + Math.cos(a) * w * 0.8, p[1] - 0.3, Z + Math.sin(a) * w * 0.8];
          n[0] = p[0];
          n[2] = p[2];
        }
        P.push(cap(p, n, w, w * 0.92));
        p = n;
        x = n[0];
        z = n[2];
        w *= 0.925;
      }
    }
    P.push(cap([at[0], at[1] - 1, at[2]], [at[0], at[1] + 6, at[2]], 3.6, 2.3));
    const { geometry } = all(skin({ parts: P, cell: 0.36, melt: 0.7, most: 0.1 }));
    this.#leaves(e, bark(geometry), d);
    const s = 2.4;
    e.solids.push({
      planes: [
        [1, 0, 0, at[0] + s],
        [-1, 0, 0, s - at[0]],
        [0, 0, 1, at[2] + s],
        [0, 0, -1, s - at[2]],
        [0, 1, 0, 40],
        [0, -1, 0, -10],
      ],
      lo: [at[0] - s, 10, at[2] - s],
      hi: [at[0] + s, 40, at[2] + s],
    });
  }
  // Small things nobody would name: a few stones of a wall, one standing pillar. Made as the walker comes near.
  tend(st, all1) {
    const C = 84,
      R = 5,
      ci = Math.floor(st.x / C),
      cj = Math.floor(st.z / C);
    if (ci !== this.ci || cj !== this.cj) {
      this.ci = ci;
      this.cj = cj;
      for (const [k, e] of this.bits)
        if (Math.hypot(e.i - ci, e.j - cj) > R + 1.5) {
          for (const o of e.on ?? []) {
            o.object.removeFromParent();
            this.stage.placed.delete(o);
            o.object.geometry.dispose();
          }
          this.bits.delete(k);
          this.stage.dirty();
        }
      this.queue = [];
      for (let i = -R; i <= R; i++)
        for (let j = -R; j <= R; j++)
          if (Math.hypot(i, j) <= R && !this.bits.has(`${ci + i},${cj + j}`))
            this.queue.push([Math.hypot(i, j), ci + i, cj + j]);
      this.queue.sort((a, b) => b[0] - a[0]);
    }
    while (this.queue.length) {
      const [, i, j] = this.queue.pop(),
        e = this.#bit(i, j);
      this.bits.set(`${i},${j}`, e ?? { i, j });
      if (e && !all1) break;
    }
  }
  #bit(i, j) {
    const h = s => hash(i, j, 700 + s);
    if (h(0) > 0.44) return null;
    const x = (i + 0.15 + 0.7 * h(1)) * 84,
      z = (j + 0.15 + 0.7 * h(2)) * 84,
      y = sample(x, z),
      rock = out.rock;
    if (
      Math.abs(rock) > 0.05 ||
      Math.abs(x - river(z)) < half(z) + 9 ||
      Math.abs(x - middle(z)) > floorWide(z) + 420
    )
      return null;
    for (const s of sites)
      if (Math.hypot(x - s.x, z - s.z) < s.clear + 14 || (s.type === 'aqueduct' && Math.abs(z - s.z) < 16))
        return null;
    if (
      lived.homes.some(s => Math.hypot(x - s.x, z - s.z) < 95) ||
      lived.road(x, z) < 11 ||
      Math.hypot(x - SIDE.x, z - SIDE.z) < 60 ||
      Math.hypot(sample(x + 3, z) - y, sample(x, z + 3) - y) > 1.8
    )
      return null;
    const d = { x, y, z, yaw: h(3) * 6.283 },
      c = Math.cos(d.yaw),
      q = Math.sin(d.yaw),
      rest = (a, b) => sample(x + a * c + b * q, z - a * q + b * c) - y,
      b = new Mason(h(4)),
      k = h(5);
    if (k < 0.3) {
      const n = 2 + Math.floor(h(6) * 4);
      for (let t = 0; t < n; t++)
        b.pillar(
          t * 4.2 - n * 2,
          rest(t * 4.2 - n * 2, 0) - 0.6,
          0,
          0.8,
          0.65,
          1.5 + 6.5 * hash(i * 9 + t, j, 710),
        );
      b.rubble(0, 0, 3, 6, 6, 1.1, { rest });
    } else if (k < 0.58) {
      let w = -5;
      while (w < 5) {
        const l = 1.4 + 1.6 * b.r(),
          t = 0.7 + 3.4 * b.r() ** 1.5;
        b.block(w + l / 2, rest(w + l / 2, 0) - 0.8, 0, l, t + 0.8, 1.3, { course: 0.9 });
        w += l + 0.02;
      }
      b.rubble(2, 0, 2, 4, 6, 1, { rest });
    } else if (k < 0.75) {
      b.block(0, -1.2, 0, 3.4, 1.8, 3.4, { course: 0.8 });
      b.block(0, 0.6, 0, 1.7, 4.8 + 3 * h(7), 1.5, {
        tx: 0.7,
        tz: 0.7,
        course: 0,
        roll: (h(8) - 0.5) * 0.2,
        glyph: 0.8,
      });
    } else if (k < 0.88) {
      b.ring(0, 2.1 + h(7), 0, 3.6, 0.95, 0.9, { gap: 0.5, n: 24, roll: (h(8) - 0.5) * 1.2, lost: 0.08 });
      b.rubble(0, 0, 0, 4, 5, 0.9, { rest });
    } else {
      steps(b, -2.6, 2.6, -3, 5, 0, 3.6, 9);
      b.box(-3.6, 3.6, -1, 3.6, 2, 6, { course: 1 });
      b.pillar(-2.6, 3.6, 5, 0.6, 0.5, 3.4);
    }
    return Object.assign(
      this.#thing(
        d,
        b,
        [overgrow(b.solids, { seed: h(9), floor: rest, strands: 20, ivy: 12, tufts: 22, long: 3.5 })],
        12,
      ),
      { i, j },
    );
  }
  around(x, z, r) {
    const L = [];
    for (const e of this.list) if (Math.hypot(e.d.x - x, e.d.z - z) < r + e.reach) L.push(e);
    for (const e of this.bits.values())
      if (e.solids && Math.hypot(e.d.x - x, e.d.z - z) < r + e.reach) L.push(e);
    return L;
  }
}
