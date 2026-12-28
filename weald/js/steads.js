// What people have put up in their clearings beyond houses: a chapel with a bell, a hall, a tree hung with offerings, charcoal clamps;
// and what stands about the forest from before them. The rest is base/homes.js and base/ruins.js.
import * as THREE from 'base/vendor/three.module.min.js';
import { Mason } from 'base/blocks.js';
import {
  Homes,
  STONE,
  DAUB,
  WOOD,
  THATCH,
  BURNT,
  GLOW,
  STRAW,
  IRON,
  EARTH,
  OLD,
  layOut,
  cloth,
} from 'base/homes.js';
import { Crops } from 'base/crops.js';
import { build } from 'base/ruins.js';
import { overgrow } from 'base/climbers.js';
import { hash, smooth } from 'base/random.js';
import { YEAR } from 'base/world.js';
import { sample, road, lived } from './land.js';
import { shiresNear } from './shire.js';

export const stead = (p, world, r) => {
  const h = {
    id: p.id,
    x: p.x,
    z: p.z,
    y: p.y,
    side: p.side,
    world,
    sort: r.folks[p.folk]?.sort,
    wild: p.folk ? 0 : 1,
    fields: p.fields.map(f => ({ ...f, used: false })),
  };
  h.spots = [{ x: 0, z: 0, r: 6 }];
  h.big =
    h.sort === 'brothers' || h.sort === 'hold'
      ? { x: -h.side * 17, z: 6, yaw: h.side * 1.45 }
      : { x: h.side * 13, z: -13, yaw: 0.6 };
  for (
    let k = 0;
    k < 40 &&
    (road(h.x + h.big.x, h.z + h.big.z) < 7.5 ||
      h.fields.some(f => Math.abs(h.big.x - f.x) < f.w + 6 && Math.abs(h.big.z - f.z) < f.d + 6));
    k++
  ) {
    const a = Math.atan2(h.big.z, h.big.x) + 0.35;
    h.big = { x: Math.cos(a) * 18, z: Math.sin(a) * 18, yaw: Math.atan2(Math.cos(a), Math.sin(a)) };
  }
  h.spots.push({ x: h.big.x, z: h.big.z, r: 7 });
  layOut(h, road, 9);
  return h;
};
const at = (b, p) => {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw);
  return (x, y, z, w, h, d, o = {}) =>
    b.block(p.x + x * c + z * s, y, p.z - x * s + z * c, w, h, d, { ...o, yaw: p.yaw + (o.yaw ?? 0) });
};
const roof = (b, p, w, d, y, r, o = {}) => {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw),
    P = (x, Y, z) => [p.x + x * c + z * s, Y, p.z - x * s + z * c],
    k = r / (w / 2),
    v = 0.6;
  for (const e of [-1, 1]) {
    const A = [
      P(e * (w / 2 + v), y - v * k, -d / 2 - 0.5),
      P(e * (w / 2 + v), y - v * k, d / 2 + 0.5),
      P(0, y + r, d / 2 + 0.5),
      P(0, y + r, -d / 2 - 0.5),
    ];
    b.hex([...A, ...A.map(q => [q[0], q[1] + 0.3, q[2]])], { mat: THATCH, solid: false, ...o });
  }
  b.solidOnly([
    P(-w / 2, y, -d / 2),
    P(w / 2, y, -d / 2),
    P(w / 2, y, d / 2),
    P(-w / 2, y, d / 2),
    P(-0.1, y + r, -d / 2),
    P(0.1, y + r, -d / 2),
    P(0.1, y + r, d / 2),
    P(-0.1, y + r, d / 2),
  ]);
};
const BIG = {
  // front to -z
  brothers(b, p) {
    const o = at(b, p);
    o(0, -1, 0, 6.2, 1.9, 11, { mat: OLD, course: 0.45 });
    o(0, 0.85, 0, 5.9, 2.7, 10.7, { mat: DAUB });
    for (const x of [-1, 1])
      for (let i = 0; i < 5; i++)
        o(x * 2.98, 0.8, -5.2 + i * 2.6, 0.24, 2.8, 0.24, { mat: WOOD, solid: false });
    roof(b, p, 5.9, 10.7, 3.5, 4.1);
    o(0, 3.5, 0, 5.7, 3.9, 10.5, { mat: DAUB, tx: 0.03, solid: false });
    o(0, -0.1, -5.4, 1.3, 2.3, 0.2, { mat: WOOD, solid: false });
    for (const x of [-1, 1])
      for (let i = 0; i < 3; i++)
        o(x * 2.98, 1.7, -2.6 + i * 2.9, 0.1, 1.2, 0.5, { mat: GLOW, solid: false });
    o(0, 3.6, -5.36, 0.55, 1.3, 0.1, { mat: GLOW, solid: false });
    o(0, -0.5, -7.4, 2.3, 8.6, 2.3, { mat: WOOD, tx: 0.86, tz: 0.86 });
    for (const x of [-1, 1])
      for (const z of [-1, 1]) o(x * 0.85, 8.1, -7.4 + z * 0.85, 0.2, 1.7, 0.2, { mat: WOOD, solid: false });
    o(0, 8.3, -7.4, 0.75, 0.85, 0.75, { mat: IRON, tx: 0.5, tz: 0.5, solid: false });
    o(0, 9.7, -7.4, 2.7, 2.6, 2.7, { mat: THATCH, tx: 0.03, tz: 0.03, solid: false });
    o(0, 12.2, -7.4, 0.1, 1.3, 0.1, { mat: WOOD, solid: false });
    o(0, 12.95, -7.4, 0.75, 0.1, 0.1, { mat: WOOD, solid: false });
  },
  hold(b, p, world, f) {
    const o = at(b, p),
      c = cloth(world, f);
    o(0, -1, 0, 7.6, 1.6, 14, { mat: STONE });
    o(0, 0.55, 0, 7.2, 2.4, 13.6, { mat: WOOD });
    for (const x of [-1, 1])
      for (let i = 0; i < 6; i++)
        o(x * 3.75, 0, -6.3 + i * 2.52, 0.34, 3.1, 0.34, { mat: WOOD, solid: false });
    roof(b, p, 7.4, 13.8, 2.9, 5.2);
    o(0, 2.9, 0, 7.0, 4.9, 13.4, { mat: WOOD, tx: 0.03, solid: false });
    o(0, -0.1, -6.9, 1.9, 2.5, 0.2, { mat: IRON, solid: false });
    for (const s of [-1, 1]) {
      o(s * 1.5, 0, -7.6, 0.35, 3.6, 0.35, { mat: WOOD, tx: 0.7, tz: 0.7 });
      o(s * 2.4, 1.2, -6.92, 0.95, 0.95, 0.12, { ...c, solid: false });
      o(s * 0.75, 7.7, -7.3, 0.18, 1.9, 0.18, { mat: WOOD, roll: s * 0.75, solid: false });
    }
    for (let i = 0; i < 3; i++) o(-3.68, 1.5, -4 + i * 4, 0.1, 0.55, 0.5, { mat: GLOW, solid: false });
  },
  wood(b, p, world, f) {
    const o = at(b, p),
      c = cloth(world, f);
    o(0, -0.6, 0, 1.5, 7, 1.5, { mat: WOOD, tx: 0.5, tz: 0.5, roll: 0.05 });
    o(0, 1.6, -0.62, 0.7, 0.95, 0.3, { mat: DAUB, tx: 0.8, solid: false });
    for (const s of [-1, 1]) o(s * 0.16, 2.15, -0.79, 0.12, 0.09, 0.05, { mat: BURNT, solid: false });
    o(0, 1.78, -0.79, 0.26, 0.07, 0.05, { mat: BURNT, solid: false });
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4,
        y = 3 + 0.33 * i;
      o(Math.cos(a) * 0.9, y, Math.sin(a) * 0.9, 1.7, 0.08, 0.08, {
        mat: WOOD,
        yaw: -a,
        roll: 0.3,
        solid: false,
      });
      o(Math.cos(a) * 1.6, y - 0.75, Math.sin(a) * 1.6, 0.14, 1.0, 0.02, {
        ...(i % 3 ? { mat: 10 + ((i * 5) % 16), glyph: -1 } : c),
        yaw: a,
        solid: false,
      });
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283;
      o(Math.cos(a) * 3.1, -0.3, Math.sin(a) * 3.1, 0.6, 0.7 + 0.5 * hash(i, 3, 931), 0.45, {
        mat: STONE,
        yaw: -a,
        tx: 0.7,
        tz: 0.7,
      });
    }
  },
  free(b, p) {
    const o = at(b, p);
    for (const [x, z, r] of [
      [-2.6, 0, 2],
      [2.4, 1.2, 1.6],
    ]) {
      for (let j = 0; j < 5; j++)
        o(x, j * 0.42 - 0.2, z, r * (2 - j * 0.34), 0.5, r * (2 - j * 0.34), {
          mat: j === 4 ? BURNT : EARTH,
          tx: 0.82,
          tz: 0.82,
          yaw: j * 0.6,
          solid: j < 3,
        });
      o(x + r * 0.9, 0.1, z - 0.4, 0.3, 0.25, 0.3, { mat: GLOW, solid: false });
    }
    for (let i = 0; i < 18; i++)
      o(-0.4 + (i % 6) * 0.3, Math.floor(i / 6) * 0.27, -4, 0.27, 0.25, 2.4, { mat: WOOD, solid: i < 6 });
    o(4.6, 0, -2.6, 0.7, 0.55, 0.7, { mat: WOOD, tx: 0.95 });
    o(4.6, 0.6, -2.6, 0.05, 0.7, 0.05, { mat: WOOD, roll: 0.5, solid: false });
  }, // where they burn charcoal
};
const MAKE = {
  stones(b, q, g) {
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * 6.283,
        h = hash(i, 1, Math.round(q.seed * 999)),
        x = Math.cos(a) * 12.5,
        z = Math.sin(a) * 12.5,
        down = h < 0.2;
      b.block(
        x,
        g(x, z) - 0.8,
        z,
        down ? 1.3 : 1.5 + 0.7 * h,
        down ? 1.5 : 2.8 + 2.3 * h,
        down ? 3.4 : 0.8 + 0.3 * h,
        {
          mat: STONE,
          course: -1,
          yaw: -a + Math.PI / 2 + 0.2 * (h - 0.5),
          roll: (h - 0.5) * 0.3,
          tx: 0.62 + 0.3 * h,
          tz: 0.7,
          glyph: h > 0.7 ? 1 : 0,
        },
      );
    }
    b.block(0, -0.5, 0, 2.9, 1.25, 1.6, { mat: STONE, course: -1, yaw: 0.4, tx: 0.95, tz: 0.9 });
    b.block(0.5, 0.74, 0.1, 0.32, 0.12, 0.32, { mat: EARTH, tx: 1.3, tz: 1.3, solid: false });
  },
  barrow(b, q, g) {
    for (const s of [-1, 1]) {
      b.block(s * 1.15, -0.6, 8.6, 0.75, 2.8, 2.2, { mat: STONE, course: -1, tx: 0.85, roll: s * 0.04 });
      b.block(s * 2.3, -0.6, 9.2, 1.4, 2.2, 0.7, { mat: STONE, course: -1, tx: 0.7, yaw: s * 0.3 });
    }
    b.block(0, 1.95, 8.4, 3.6, 0.75, 2.7, { mat: STONE, course: -1, tx: 0.9, tz: 0.85, yaw: 0.05 });
    b.box(-0.8, 0.8, -0.4, 2.0, 7.2, 7.5, { mat: BURNT });
    b.block(0.1, -0.3, 9.5, 1.5, 1.7, 0.45, { mat: STONE, course: -1, yaw: 0.25, roll: 0.1, tx: 0.9 });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283 + 0.2;
      if (Math.abs(Math.sin(a) - 1) < 0.12) continue;
      const x = Math.cos(a) * 12.4,
        z = Math.sin(a) * 12.4;
      b.block(x, g(x, z) - 0.4, z, 1.2, 0.95, 0.8, { mat: STONE, course: -1, yaw: -a, tx: 0.75, tz: 0.75 });
    }
  },
  // A gap between stones in the side of a hill. Front to -z.
  den(b, q, g) {
    const Z = -8.3,
      w = 0.95,
      dark = (...o) => b.box(...o, { mat: BURNT, seed: 0.2 });
    dark(-w - 0.5, -w, -0.6, 3.1, Z + 0.35, Z + 2.6);
    dark(w, w + 0.5, -0.6, 3.1, Z + 0.35, Z + 2.6);
    dark(-w, w, 2.6, 3.1, Z + 0.35, Z + 2.6);
    dark(-w, w, -0.4, 0.02, Z + 0.6, Z + 2.6);
    dark(-w, w, 0, 3, Z + 2.2, Z + 2.6);
    const s = { mat: STONE, course: -1 };
    b.block(-1.95, -1.5, Z + 1.5, 1.9, 5.4, 3.3, {
      ...s,
      tx: 0.6,
      tz: 0.7,
      dx: 0.45,
      yaw: 0.12,
      roll: -0.05,
      glyph: 1,
    });
    b.block(1.9, -1.5, Z + 1.3, 1.7, 4.8, 3.3, {
      ...s,
      tx: 0.75,
      tz: 0.7,
      dx: -0.2,
      yaw: -0.16,
      roll: 0.04,
      glyph: 1,
    });
    b.block(0.15, 2.6, Z + 1.4, 4.6, 1.3, 3.1, { ...s, tx: 0.55, tz: 0.6, dx: 0.4, roll: 0.09, yaw: 0.08 });
    for (const [x, z, a, h, y] of [
      [-3.7, 0.9, 2.3, 3.4, -0.4],
      [3.6, 1.0, 2.5, 3.9, 0.5],
      [-5.4, 1.9, 1.7, 2.0, -0.7],
      [5.5, 2.1, 1.9, 2.3, 0.8],
      [-0.9, 3.2, 2.7, 4.6, -0.3],
      [1.6, 3.9, 2.2, 4.4, 0.4],
    ])
      b.block(x, -1.2, Z + z, a, h + 1.2, a * 0.95, {
        ...s,
        yaw: y,
        tx: 0.55,
        tz: 0.6,
        roll: 0.05 * Math.sign(x),
      });
    for (const [x, z, k] of [
      [-2.7, -1.3, 0.7],
      [2.9, -1.6, 0.9],
      [-3.6, -3.4, 0.5],
      [2.2, -4.6, 0.45],
    ])
      b.block(x, g(x, Z + z) - 0.3 * k, Z + z, 1.3 * k, 0.9 * k, 1.1 * k, { ...s, yaw: x, tx: 0.7, tz: 0.7 });
    for (let i = 0; i < 7; i++)
      b.block(
        (i % 2 ? 1 : -1) * (1.15 + 0.1 * (i % 3)),
        0,
        Z - 0.1 - i * 0.16,
        0.06,
        0.1 + 0.05 * (i % 4),
        0.06,
        { mat: STRAW, solid: false },
      ); // candle ends
  },
};
export class Steads extends Homes {
  constructor(stage) {
    super(stage, { homes: [], sample, road });
    this.crops = new Crops(stage, () => this.list);
    this.ruins = new Map();
  }
  home(h, q, world, away) {
    super.home(h, q, world, away);
    const id = h.id + ':big',
      s = h.sort;
    this.drop(id);
    if (!s || !BIG[s] || (away >= 0 && !this.shown.has(h.id))) return;
    const b = new Mason(0.4 + hash(Math.round(h.x), 3, 932) * 0.4);
    BIG[s](b, h.big, world, q.folk ?? Object.keys(world.s.folks)[0]);
    this.thing(id, { x: h.x, y: h.y, z: h.z, yaw: 0 }, b, {
      reach: 34,
      green:
        away > 0.4
          ? overgrow(b.solids, {
              seed: 0.4,
              floor: (x, z) => sample(h.x + x, h.z + z) - h.y,
              strands: 40,
              ivy: 30,
              tufts: 50,
              long: 2.4,
            })
          : null,
    });
  }
  drop(id) {
    super.drop(id);
    if (this.shown.has(id + ':big')) super.drop(id + ':big');
  }
  also(dt, day) {
    if (this.list.length) this.crops.update(day);
  }
  // How the ground of each clearing stands: which fields are dug, how far the forest has it back. True if something has to be drawn afresh.
  ground() {
    let same = true;
    for (const h of this.list) {
      const { world } = h,
        q = world.s.places[h.id],
        w = q.folk ? 0 : q.left === null ? 1 : smooth(0.1, 2.2, (world.day - q.left) / YEAR),
        n = Math.ceil(world.at(h.id).filter(p => p.job === 'farmer').length / 3) || (q.folk ? 1 : 0),
        L = lived.get(h.id) ?? {};
      h.fields.forEach((f, i) => {
        f.used = q.folk ? i < Math.max(n, f.used ? 1 : 0) : f.used;
      });
      const used = h.fields.map(f => f.used);
      if (!L.used || Math.abs(L.wild - w) > 0.05 || used.some((u, i) => u !== L.used[i])) {
        h.wild = w;
        lived.set(h.id, { wild: w, used });
        if (Math.hypot(h.x - this.stage.eye.x, h.z - this.stage.eye.z) < 900) same = false;
      }
    }
    return !same;
  }
  // What was here before, one at a time as it comes into reach.
  old(all) {
    const { eye } = this.stage,
      R = 560,
      near = shiresNear(eye.x, eye.z, R)
        .flatMap(s => s.ruins)
        .filter(q => Math.hypot(q.x - eye.x, q.z - eye.z) < R),
      keep = new Set(near.map(q => 'old ' + q.id));
    for (const k of this.ruins.keys())
      if (!keep.has(k)) {
        this.drop(k);
        this.ruins.delete(k);
      }
    for (const q of near) {
      const id = 'old ' + q.id;
      if (this.ruins.has(id)) continue;
      const own = MAKE[q.type],
        c = Math.cos(q.yaw),
        s = Math.sin(q.yaw),
        g = (x, z) => sample(q.x + x * c + z * s, q.z - x * s + z * c) - q.y;
      let b;
      if (own) own((b = new Mason(q.seed)), q, g);
      else b = build(q, sample);
      const big = !['stones', 'barrow', 'den'].includes(q.type);
      this.thing(id, q, b, {
        reach: q.r + 14,
        green: overgrow(b.solids, {
          seed: q.seed,
          floor: g,
          strands: big ? 70 : 6,
          ivy: big ? 130 : 26,
          tufts: big ? 170 : 60,
          long: 3.2,
        }),
      });
      this.ruins.set(id, q);
      if (!all) return;
    }
  }
}
