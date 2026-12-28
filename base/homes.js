// What people have built, drawn from how their world (world.js) stands: houses, stores, fields, graves, banners, the span over the bridge, and
// what is left lying about when things have gone badly. Nothing here decides anything. It reads the world and shows it.
import * as THREE from './vendor/three.module.min.js';
import { Mason } from './blocks.js';
import { homeV, homeF, glowV, glowF } from './glsl-folk.js';
import { overgrow, leafMat, leafShade } from './climbers.js';
import { Puffs } from './water.js';
import { hash, smooth } from './random.js';
import { YEAR } from './world.js';

export const STONE = 0,
  DAUB = 1,
  WOOD = 2,
  THATCH = 3,
  BURNT = 4,
  GLOW = 5,
  STRAW = 6,
  IRON = 7,
  EARTH = 8,
  OLD = 9;
// Dyes there are to be had: ochre, slate, moss, madder, indigo, bone, plum, teal, soot, clay, olive, rust, ash blue, wine, straw, black.
export const DYES = [
  0x85693a, 0x4a5058, 0x2f4a26, 0x6e2a1f, 0x262f52, 0xa39a84, 0x4a2a44, 0x1f4c4a, 0x2c2a28, 0x9a5f45,
  0x55562a, 0x7c3f1c, 0x5d7280, 0x481a24, 0xa08a50, 0x16151a,
];
// Which dye and which sign a people goes by. A setting may say (dye, sign); peoples that come to be later take whatever is to hand.
export function colours(world, f) {
  const d = world.def(f),
    k = d?.colour ?? 0;
  return { dye: d?.dye ?? 3 + (k % 13), sign: d?.sign ?? d?.dye ?? 3 + (Math.floor(k / 13) % 6) };
}
export const cloth = (world, f) => {
  const c = colours(world, f);
  return { mat: 10 + c.dye, glyph: c.sign + 1 };
};
const turn = (d, x, z) => {
  const c = Math.cos(d.yaw),
    s = Math.sin(d.yaw);
  return [d.x + x * c + z * s, d.z - x * s + z * c];
};
// Where each house of a place stands, the same however many there are: the first are nearest the fire.
export function plots(h, road, most = 10) {
  const l = [],
    k = h.id.length * 7 + 3,
    clear = (x, z, r) =>
      road(h.x + x, h.z + z) > r - 1.2 &&
      h.fields.every(f => Math.abs(x - f.x) > f.w + r - 2 || Math.abs(z - f.z) > f.d + r - 2) &&
      l.every(p => Math.hypot(p.x - x, p.z - z) > r + p.r);
  let i = 0;
  while (l.length < most && i < 400) {
    const r = 13.5 + i * 0.06 + 3 * hash(i, k, 811),
      a = i * 2.399 + hash(i, k, 812),
      x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      big = l.length === 0 ? 5.6 : 4.4;
    i++;
    if (r < 41 && clear(x, z, big))
      l.push({
        x,
        z,
        r: big,
        yaw: Math.atan2(x, z) + (hash(i, k, 813) - 0.5) * 0.5,
        w: l.length ? 5 + 1.6 * hash(i, k, 814) : 8.6,
        d: l.length ? 4 + 0.7 * hash(i, k, 815) : 5.2,
        h: l.length ? 1.95 + 0.3 * hash(i, k, 816) : 2.5,
        seed: hash(i, k, 817),
      });
  }
  return l;
}
// Everything a place needs room for, once: h has { id, x, z, y, side, fields }. road(x, z): how far the nearest road is.
export function layOut(h, road, most) {
  h.plots = plots(h, road, most);
  h.yaw = 0;
  const free = (r0, r, k) => {
    for (let i = 0; i < 90; i++) {
      const a = i * 2.399 + k,
        q = r0 + i * 0.12,
        x = Math.cos(a) * q,
        z = Math.sin(a) * q;
      if (
        road(h.x + x, h.z + z) > r + 1.5 &&
        h.plots.every(p => Math.hypot(p.x - x, p.z - z) > p.r + r) &&
        h.fields.every(f => Math.abs(x - f.x) > f.w + r || Math.abs(z - f.z) > f.d + r) &&
        (h.spots ?? []).every(p => Math.hypot(p.x - x, p.z - z) > p.r + r)
      )
        return ((h.spots ??= []).push({ x, z, r }), { x, z });
    }
    return { x: 20, z: 20 };
  };
  h.store = free(11, 3, 1);
  h.pile = free(12, 2.6, 3);
  h.dig = free(20, 3.5, 5);
  h.graves = free(33, 6, 2);
  h.pole = { x: 3.4 * -h.side, z: 3.4 };
}

export function house(b, p, o) {
  // local frame of the place, y 0 the yard
  const { w, d, h, yaw, seed } = p,
    c = Math.cos(yaw),
    s = Math.sin(yaw),
    at = (x, y, z, W, H, D, m = {}) =>
      b.block(p.x + x * c + z * s, y, p.z - x * s + z * c, W, H, D, { ...m, yaw: yaw + (m.yaw ?? 0) }),
    t = 0.36,
    r = d * (0.52 + 0.12 * seed),
    door = (seed - 0.5) * w * 0.35,
    gone = o.gone ?? 0; // front is towards the fire: +z in its own frame turned round
  const wall = o.burnt ? 0.4 + 0.7 * seed : h * (gone > 0.75 ? 0.75 : 1),
    foot = Math.min(wall, 0.85);
  at(0, -1, 0, w, foot + 1, d, { mat: STONE, tx: 0.985, tz: 0.98 });
  if (o.burnt) {
    for (const [x, z] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
      [0, -1],
    ])
      if (hash(Math.round(seed * 999), x * 3 + z, 821) > 0.2)
        at(
          x * (w / 2 - 0.2),
          0,
          z * (d / 2 - 0.2),
          0.2,
          1 + 1.9 * hash(Math.round(seed * 999), x + z * 5, 822),
          0.2,
          { mat: BURNT, pitch: 0.12 * z, roll: 0.14 * x, solid: false },
        );
    at(0.3, wall - 0.3, 0.2, w * 0.7, 0.24, 0.22, { mat: BURNT, yaw: 0.6, roll: 0.25, solid: false });
    at(-0.6, 0, 0, w * 0.6, wall * 0.45, d * 0.6, { mat: BURNT, tx: 0.6, tz: 0.5, solid: false });
    return;
  }
  at(0, foot, 0, w - 0.1, wall - foot, d - 0.1, { mat: DAUB });
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      at(x * (w / 2 - 0.06), foot - 0.1, z * (d / 2 - 0.06), 0.2, wall - foot + 0.15, 0.2, {
        mat: WOOD,
        solid: false,
      });
  at(0, wall - 0.1, d / 2, w + 0.1, 0.18, 0.14, { mat: WOOD, solid: false });
  at(0, wall - 0.1, -d / 2, w + 0.1, 0.18, 0.14, { mat: WOOD, solid: false });
  if (gone < 0.75) at(0, wall, 0, w - 0.16, r, d - 0.1, { mat: DAUB, tz: 0.02, solid: false });
  at(door, -0.05, -d / 2 - 0.02, 0.98, 1.72, 0.14, { mat: WOOD, solid: false });
  at(door, 1.62, -d / 2 - 0.04, 1.3, 0.16, 0.2, { mat: WOOD, solid: false });
  if (!gone)
    for (const x of [door + 1.35, door - 1.5])
      if (Math.abs(x) < w / 2 - 0.5) {
        at(x, 1.05, -d / 2 - 0.0, 0.42, 0.42, 0.12, { mat: GLOW, solid: false });
        at(x, 1.24, -d / 2 - 0.03, 0.46, 0.05, 0.14, { mat: WOOD, solid: false });
      }
  const ridge = wall + r,
    over = 0.55,
    P = (x, y, z) => [p.x + x * c + z * s, y, p.z - x * s + z * c],
    k = r / (d / 2),
    th = 0.34;
  for (const z of [-1, 1]) {
    const parts = gone ? 4 : 1;
    for (let i = 0; i < parts; i++) {
      if (gone && hash(Math.round(seed * 999) + i, z + 2, 823) < gone) continue;
      const x0 = -w / 2 - 0.4 + ((w + 0.8) * i) / parts,
        x1 = x0 + (w + 0.8) / parts,
        y0 = wall - over * k,
        z0 = z * (d / 2 + over),
        A = [P(x0, y0, z0), P(x1, y0, z0), P(x1, ridge, 0), P(x0, ridge, 0)];
      b.hex([...A, ...A.map(q => [q[0], q[1] + th, q[2]])], {
        mat: THATCH,
        solid: false,
        seed: seed * 0.9 + i * 0.02,
      });
    }
    if (gone)
      for (let i = 0; i < 6; i++) {
        const x = -w / 2 + 0.2 + ((w - 0.4) * i) / 5;
        if (hash(i, Math.round(seed * 999), 824) > gone * 0.8)
          b.hex(
            [
              P(x - 0.06, wall, (z * d) / 2),
              P(x + 0.06, wall, (z * d) / 2),
              P(x + 0.06, ridge, 0),
              P(x - 0.06, ridge, 0),
              P(x - 0.06, wall + 0.14, (z * d) / 2),
              P(x + 0.06, wall + 0.14, (z * d) / 2),
              P(x + 0.06, ridge + 0.14, 0),
              P(x - 0.06, ridge + 0.14, 0),
            ],
            { mat: WOOD, solid: false },
          );
      }
  }
  if (!gone) at(0, ridge + th - 0.12, 0, w + 0.9, 0.2, 0.36, { mat: STRAW, solid: false });
  b.solidOnly(
    [
      [-w / 2, wall, -d / 2],
      [w / 2, wall, -d / 2],
      [w / 2, wall, d / 2],
      [-w / 2, wall, d / 2],
      [-w / 2, ridge, -0.1],
      [w / 2, ridge, -0.1],
      [w / 2, ridge, 0.1],
      [-w / 2, ridge, 0.1],
    ].map(q => P(...q)),
  );
}
export function cart(b, x, y, z, yaw, { broken, load = 0 } = {}) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    at = (u, v, w, W, H, D, m = {}) =>
      b.block(x + u * c + w * s, y + v, z - u * s + w * c, W, H, D, {
        ...m,
        yaw: yaw + (m.yaw ?? 0),
        solid: false,
      }),
    tip = broken ? 0.42 : 0;
  at(0, broken ? 0.12 : 0.55, 0, 0.95, 0.08, 1.5, { mat: WOOD, roll: tip });
  for (const u of [-1, 1])
    at(u * 0.46, (broken ? 0.2 : 0.62) - u * tip * 0.4, 0, 0.05, 0.3, 1.5, { mat: WOOD, roll: tip });
  for (const u of [-1, 1])
    if (broken && u > 0) at(1.5, 0.02, 0.6, 0.09, 0.9, 0.9, { mat: WOOD, roll: 1.45 });
    else
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4;
        b.hex(
          [
            [-0.05, -0.12],
            [0.05, -0.12],
            [0.05, 0.12],
            [-0.05, 0.12],
          ]
            .flatMap(([p, q]) => [[p, q, -0.46]])
            .concat(
              [
                [-0.05, -0.12],
                [0.05, -0.12],
                [0.05, 0.12],
                [-0.05, 0.12],
              ].map(([p, q]) => [p, q, 0.46]),
            )
            .map(([p, q, r]) => {
              const Y = q * Math.cos(a) - r * Math.sin(a),
                Z = q * Math.sin(a) + r * Math.cos(a),
                U = u * 0.54 + p;
              return [x + U * c + Z * s, y + 0.47 + Y, z - U * s + Z * c];
            }),
          { mat: WOOD, solid: false, course: 0 },
        );
      }
  for (const u of [-1, 1])
    at(u * 0.36, broken ? 0.1 : 0.72, -1.35, 0.05, 0.05, 1.4, { mat: WOOD, pitch: broken ? 0.1 : 0.05 });
  for (let i = 0; i < load; i++)
    at(
      ((i % 2) - 0.5) * 0.42,
      0.62 + Math.floor(i / 4) * 0.3,
      ((Math.floor(i / 2) % 2) - 0.5) * 0.66,
      0.42,
      0.34,
      0.6,
      { mat: STRAW, tx: 0.75, tz: 0.8 },
    );
}

export class Homes {
  // land: { homes, road(x, z), sample(x, z), dry(x, z) }. Each home carries its own world, so there can be many worlds side by side.
  constructor(stage, land) {
    this.stage = stage;
    this.land = land;
    this.list = land.homes;
    this.U = {
      uFolk: { value: DYES.map(c => new THREE.Color(c)) },
      uOld: { value: new THREE.Color(0x8c7a5e) },
      uDaub: { value: new THREE.Color(land.daub ?? 0xaa9a80) },
      uBare: { value: land.bare ?? 0 },
      uBounce: { value: new THREE.Vector3(...(land.bounce ?? [0.035, 0.035, 0.035])) },
      uFire: { value: new THREE.Vector4(0, 0, 0, 0) },
      uHome: { value: 0 },
    };
    this.mat = stage.mat(homeV, homeF, this.U, { defines: { FOLKS: 16 } });
    this.flag = stage.mat(homeV, homeF, this.U, { side: THREE.DoubleSide, defines: { FLAG: 1, FOLKS: 16 } });
    this.leaf = leafMat(stage);
    this.shade = leafShade(stage);
    this.shown = new Map();
    this.fires = [];
    this.carts = [];
    this.thin = land.smoke ?? 1;
    this.smoke = new Puffs(stage, 36, 9);
    this.smoke.list = this.puffs = Array.from({ length: 30 }, (_, i) => ({
      i,
      x: 0,
      y: -999,
      z: 0,
      w: 1,
      h: 1,
      thick: 0,
      climb: 0,
      seed: hash(i, 7, 831),
    }));
    const g = (this.glow = new THREE.InstancedBufferGeometry());
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aAt', (this.glowAt = new THREE.InstancedBufferAttribute(new Float32Array(16 * 4), 4)));
    g.setAttribute('aSeed', (this.glowHow = new THREE.InstancedBufferAttribute(new Float32Array(16), 1)));
    g.instanceCount = 0;
    this.from = { value: new THREE.Vector3() };
    const m = new THREE.Mesh(
      g,
      stage.mat(
        glowV,
        glowF,
        { uFrom: this.from },
        { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true },
      ),
    );
    m.frustumCulled = false;
    m.renderOrder = 12;
    stage.scene.add(m);
    stage.before.push(() => {
      this.from.value.set(0, 0, 0);
      this.#lights();
    });
    for (let i = 0; i < 10; i++) {
      const b = new Mason(0.3 + i * 0.05);
      cart(b, 0, 0, 0, 0, { load: 4 + (i % 4) });
      const o = new THREE.Mesh(b.geometry(), this.mat),
        at = { x: 0, y: -999, z: 0 };
      o.visible = false;
      stage.put(o, at);
      this.carts.push({ o, at });
    }
  }
  drop(id) {
    const e = this.shown.get(id);
    if (!e) return;
    for (const p of e.on) {
      this.stage.take(p);
      p.object.geometry.dispose();
    }
    this.shown.delete(id);
  }
  thing(id, d, b, { flags = [], green, reach }) {
    this.drop(id);
    const { stage } = this,
      on = [],
      m = new THREE.Mesh(b.geometry(), this.mat);
    m.rotation.y = d.yaw ?? 0;
    m.renderOrder = 1;
    if (b.p.length) on.push(stage.put(m, d));
    if (green) {
      const l = new THREE.Mesh(green, this.leaf);
      l.rotation.y = d.yaw ?? 0;
      on.push(stage.put(l, d, false));
    }
    for (const f of flags) {
      const c = new Mason(f.seed ?? 0.4),
        n = 6;
      for (let i = 0; i < n; i++)
        c.box(-f.w / 2, f.w / 2, (-f.h * (i + 1)) / n, (-f.h * i) / n, -0.01, 0.01, {
          ...cloth(f.world, f.folk),
          seed: 0.4,
        });
      const o = new THREE.Mesh(c.geometry(), this.flag);
      o.rotation.y = f.yaw;
      o.renderOrder = 1;
      on.push(stage.put(o, f.at));
    }
    const e = { d: { ...d, yaw: d.yaw ?? 0 }, solids: b.solids, rooms: [], on, reach };
    this.shown.set(id, e);
    return e;
  }
  // Brings everything into line with the world. all: also what someone standing there would see jump.
  tend(eye, all, far = 1e9) {
    let left = all ? 99 : 1;
    const worlds = (this.worlds = [...new Set(this.list.map(h => h.world))]);
    for (const h of this.list) {
      const { world } = h,
        q = world.s.places[h.id],
        D = Math.hypot(eye.x - h.x, eye.z - h.z);
      if (D > far) {
        if (h.sig) {
          this.drop(h.id);
          h.sig = null;
        }
        continue;
      }
      const near = !all && D < 150,
        away = q.folk ? 0 : q.left === null ? -1 : (world.day - q.left) / YEAR,
        n = q.folk ? 1 : 0,
        sig = [
          q.folk,
          near && h.sig
            ? h.sig[1]
            : [
                q.houses,
                q.burnt,
                q.wall,
                Math.min(26, q.graves),
                Math.min(6, Math.round(world.days(h.id) / 14)) * n,
                Math.min(5, Math.round(q.stock.timber / 14)) * n,
                away < 0 ? -1 : Math.min(8, Math.ceil(away * 5)),
                !!q.dig * n,
              ].join(),
        ];
      if ((h.sig && h.sig[0] === sig[0] && h.sig[1] === sig[1]) || left < 1) continue;
      left--;
      h.sig = sig;
      this.home(h, q, world, away);
    }
    this.more?.(all, () => left-- > 0);
    const marks = worlds
        .flatMap(w => w.s.marks.slice(-24).map(m => ({ ...m, world: w })))
        .filter(m => Math.hypot(m.at[0] - eye.x, m.at[1] - eye.z) < far),
      sig = marks.map(m => m.kind[0] + m.day + Math.round(m.at[0])).join();
    if (sig !== this.markSig && left > 0) {
      this.markSig = sig;
      for (const k of [...this.shown.keys()]) if (k.startsWith('mark')) this.drop(k);
      marks.forEach((m, i) => this.mark(m, i));
    }
  }
  home(h, q, world, away) {
    const b = new Mason(hash(h.id.length, 3, 841)),
      d = { x: h.x, y: h.y, z: h.z, yaw: 0 },
      on = q.folk,
      gone = away > 0 ? Math.min(0.95, 0.15 + away * 0.4) : 0,
      flags = [];
    if (away < 0 && !q.burnt) {
      this.drop(h.id);
      return;
    }
    const g = (x, z) => this.land.sample(h.x + x, h.z + z) - h.y;
    h.plots.forEach((p, i) => {
      if (i < q.houses) house(b, p, { gone });
      else if (i < q.houses + q.burnt) house(b, p, { burnt: true });
    });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283;
      b.block(Math.cos(a) * 0.85, -0.1, Math.sin(a) * 0.85, 0.42, 0.34, 0.32, {
        mat: STONE,
        yaw: -a,
        tx: 0.8,
        tz: 0.8,
        solid: false,
      });
    }
    if (on) {
      for (let i = 0; i < 4; i++)
        b.block(0, 0.05 + i * 0.06, 0, 0.9, 0.12, 0.14, {
          mat: i % 2 ? GLOW : BURNT,
          yaw: i * 0.9,
          solid: false,
        });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * 6.283 + 0.5;
        b.block(Math.cos(a) * 2.7, -0.05, Math.sin(a) * 2.7, 1.5, 0.4, 0.38, {
          mat: WOOD,
          yaw: -a + Math.PI / 2,
          tx: 0.98,
          tz: 0.8,
        });
      }
    }
    if (on) {
      // what they have in store, for anyone to see
      const { store: s, pile: t } = h,
        stacks = Math.min(6, Math.round(world.days(h.id) / 14)),
        logs = Math.min(5, Math.round(q.stock.timber / 14));
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          b.block(s.x + x * 1.3, -0.2, s.z + z * 1.3, 0.3, 0.75, 0.3, { mat: STONE, tx: 0.7, tz: 0.7 });
      b.block(s.x, 0.5, s.z, 3.1, 1.5, 3.1, { mat: WOOD });
      b.block(s.x, 2, s.z, 3.9, 1.7, 3.9, { mat: THATCH, tx: 0.05, tz: 0.05, solid: false });
      for (let i = 0; i < stacks; i++) {
        const a = i * 1.05 + 0.6,
          x = s.x + Math.cos(a) * 3.3,
          z = s.z + Math.sin(a) * 3.3;
        b.block(x, -0.1, z, 1.3, 1.15, 1.3, { mat: STRAW, tx: 0.9, tz: 0.9, yaw: a });
        b.block(x, 1.05, z, 1.4, 0.8, 1.4, { mat: STRAW, tx: 0.08, tz: 0.08, yaw: a, solid: false });
      }
      for (let i = 0; i < logs * 3; i++) {
        const row = i % 5,
          up = Math.floor(i / 5);
        b.block(t.x + (row - 2 + up * 0.5) * 0.36, up * 0.3, t.z, 0.32, 0.3, 3.2, {
          mat: WOOD,
          tx: 0.8,
          solid: i < 5,
        });
      }
      if (q.dig) {
        for (let i = 0; i < 7; i++)
          b.block(
            h.dig.x + (hash(i, 1, 851) - 0.5) * 4,
            -0.2,
            h.dig.z + (hash(i, 2, 851) - 0.5) * 4,
            0.6 + hash(i, 3, 851),
            0.3 + 0.5 * hash(i, 4, 851),
            0.6,
            { mat: i % 3 ? EARTH : IRON, yaw: i, tx: 0.7, tz: 0.7, solid: false },
          );
        b.block(h.dig.x, -0.2, h.dig.z + 2.6, 1.5, 1.3, 1.3, { mat: STONE, tx: 0.7, tz: 0.7 });
        b.block(h.dig.x, 0.3, h.dig.z + 1.92, 0.5, 0.45, 0.12, { mat: GLOW, solid: false });
      }
      const p = h.pole;
      b.block(p.x, -0.4, p.z, 0.16, 6.6, 0.16, { mat: WOOD, tx: 0.7, tz: 0.7 });
      b.block(p.x, 5.75, p.z, 1.5, 0.09, 0.09, { mat: WOOD, solid: false });
      flags.push({
        at: { x: h.x + p.x, y: h.y + 5.74, z: h.z + p.z + 0.07 },
        w: 1.2,
        h: 2.5,
        yaw: h.side > 0 ? 0.6 : -0.6,
        folk: on,
        world,
      });
      const m = h.plots[0],
        c = Math.cos(m.yaw),
        S = Math.sin(m.yaw);
      flags.push({
        at: {
          x: h.x + m.x - (m.d / 2 + 0.75) * S + 1.9 * c,
          y: h.y + m.h + 0.2,
          z: h.z + m.z - (m.d / 2 + 0.75) * c - 1.9 * S,
        },
        w: 0.8,
        h: 1.4,
        yaw: m.yaw,
        folk: on,
        world,
      });
      if (q.unrest > 0.5) flags.length = 1;
    }
    const e = h.graves;
    for (let i = 0; i < Math.min(26, q.graves); i++) {
      const x = e.x + ((i % 6) - 2.5) * 1.5 + 0.4 * hash(i, 1, 852),
        z = e.z + (Math.floor(i / 6) - 1.5) * 2.1 + 0.3 * hash(i, 2, 852),
        y = g(x, z);
      b.block(x, y - 0.3, z, 0.42, 0.75 + 0.35 * hash(i, 3, 852), 0.2, {
        mat: STONE,
        yaw: (hash(i, 4, 852) - 0.5) * 0.5,
        roll: (hash(i, 5, 852) - 0.5) * (0.15 + gone * 0.5),
        tx: 0.8,
      });
      b.block(x, y - 0.12, z + 0.75, 0.7, 0.24, 1.3, { mat: EARTH, tx: 0.6, tz: 0.8, solid: false });
    }
    if (q.wall)
      for (let i = 0, n = 150; i < n; i++) {
        const a = (i / n) * 6.283,
          R = 43,
          x = Math.cos(a) * R,
          z = Math.sin(a) * R;
        if (
          hash(Math.floor(i / 10), h.id.length, 853) > [0, 0.45, 0.8, 1.1][q.wall] ||
          this.land.road(h.x + x, h.z + z) < 4 ||
          h.fields.some(f => Math.abs(x - f.x) < f.w + 1 && Math.abs(z - f.z) < f.d + 1) ||
          (gone && hash(i, 7, 854) < gone)
        )
          continue;
        const y = g(x, z),
          H = 1.7 + 0.35 * q.wall + 0.35 * hash(i, 1, 855);
        b.block(x, y - 0.6, z, 0.26, H + 0.6, 0.26, { mat: WOOD, yaw: a, solid: i % 2 === 0 });
        b.block(x, y + H, z, 0.26, 0.3, 0.26, { mat: WOOD, tx: 0.1, tz: 0.1, yaw: a, solid: false });
        const a1 = a + 6.283 / n,
          X = Math.cos(a1) * R,
          Z = Math.sin(a1) * R,
          Y = g(X, Z);
        for (const u of [0.45, 0.95, 1.4].slice(0, q.wall))
          b.hex(
            [
              [x, y + u, z],
              [X, Y + u, Z],
              [X * 1.002, Y + u, Z * 1.002],
              [x * 1.002, y + u, z * 1.002],
              [x, y + u + 0.13, z],
              [X, Y + u + 0.13, Z],
              [X * 1.002, Y + u + 0.13, Z * 1.002],
              [x * 1.002, y + u + 0.13, z * 1.002],
            ],
            { mat: WOOD, solid: u < 0.5 },
          );
      }
    const green =
      gone > 0.2
        ? overgrow(b.solids, {
            seed: 0.3 + h.id.length * 0.05,
            floor: g,
            strands: Math.round(90 * gone),
            ivy: Math.round(40 * gone),
            tufts: Math.round(130 * gone),
            long: 2.6,
          })
        : null;
    this.thing(h.id, d, b, { flags, green, reach: 75 });
  }
  mark(m, i) {
    const side = hash(m.day, i, 871) > 0.5 ? 1 : -1;
    const at = [m.at[0] + side * 3.2, m.at[1] + 2],
      [x, z] = this.land.dry?.(...at) ?? at,
      y = this.land.sample(x, z),
      b = new Mason(hash(m.day, 1, 872)),
      age = (m.world.day - m.day) / YEAR;
    if (m.kind === 'wreck') cart(b, 0, 0, 0, hash(m.day, 2, 872) * 6, { broken: true });
    else {
      for (let k = 0; k < 16; k++) {
        const a = k * 2.4,
          r = 0.75 * Math.sqrt(1 - k / 17);
        b.block(Math.cos(a) * r, -0.1 + k * 0.06, Math.sin(a) * r, 0.5, 0.3, 0.4, {
          mat: STONE,
          yaw: a,
          tx: 0.8,
          tz: 0.8,
          roll: 0.1,
          solid: k < 4,
        });
      }
      for (let k = 0; k < (m.n ?? 1); k++)
        b.block((k - ((m.n ?? 1) - 1) / 2) * 0.55, 0.4, -0.15, 0.06, 1.5, 0.06, {
          mat: WOOD,
          roll: (hash(k, m.day, 873) - 0.5) * 0.3,
          solid: false,
        });
    }
    const green =
      age > 0.7
        ? overgrow(b.solids.length ? b.solids : new Mason(0.4).block(0, 0, 0, 1.6, 0.5, 1.6).solids, {
            seed: hash(m.day, 3, 872),
            floor: () => 0,
            strands: 6,
            ivy: 5,
            tufts: 14,
            long: 1,
          })
        : null;
    this.thing('mark' + i, { x, y, z, yaw: 0 }, b, { green, reach: 4 });
  }
  around(x, z, r) {
    const l = [];
    for (const e of this.shown.values()) if (Math.hypot(e.d.x - x, e.d.z - z) < r + e.reach) l.push(e);
    return l;
  }
  // Smoke by day, firelight by night, crops by the season, and carts where their people are. fires: camps on the road.
  update(dt, day, carts, camps, wind) {
    const { eye, U } = this.stage,
      dark = (this.dark = smooth(0.12, -0.05, this.stage.sky.sun.y)),
      part = day - Math.floor(day),
      lamps = (this.lamps = []),
      near = [];
    for (const h of this.list) {
      const e = Math.hypot(h.x - eye.x, h.z - eye.z),
        on = h.world.s.places[h.id].folk;
      if (e > 900) continue;
      if (on && h.fire !== false) {
        lamps.push([h.x, h.y + 0.55, h.z, 1.7, 0.35 + 0.9 * dark]);
        for (const l of h.lamps ?? [])
          lamps.push([h.x + l[0], h.y + l[1], h.z + l[2], l[3] ?? 0.8, (0.2 + 0.7 * dark) * (l[4] ?? 1)]);
        near.push([e, h]);
      }
    }
    for (const c of camps) lamps.push([c.x, c.y + 0.35, c.z, 1.2, 0.9]);
    near.sort((a, b) => a[0] - b[0]);
    const ask = lamps.map(l => [Math.hypot(l[0] - eye.x, l[2] - eye.z), l]).sort((a, b) => a[0] - b[0])[0];
    this.fire = ask && ask[0] < 160 ? ask[1] : null;
    this.U.uHome.value = 0.12 + dark * (part > 0.74 && part < 0.97 ? 0.35 : 1.4);
    for (const p of this.puffs) {
      const h = near[Math.floor(p.i / 5)]?.[1];
      if (!h) {
        p.thick = 0;
        p.y = -999;
        continue;
      }
      const t = (U.uTime.value * 0.05 + (p.i % 5) / 5) % 1,
        up = 1.4 + t * 15;
      p.x = h.x + wind.x * t * t * 26 + Math.sin(p.i * 2 + t * 5) * 0.7;
      p.z = h.z + wind.y * t * t * 26;
      p.y = h.y + up;
      p.w = 0.7 + t * 4.2;
      p.h = 0.8 + t * 3;
      p.thick = 0.55 * this.thin * smooth(0, 0.12, t) * (1 - t) * (part > 0.7 ? 0.35 : 1);
    }
    this.carts.forEach((c, i) => {
      const w = carts[i];
      c.o.visible = !!w;
      if (w) {
        c.at.x = w.x;
        c.at.y = w.y;
        c.at.z = w.z;
        c.o.rotation.y = w.yaw;
      }
    });
    this.also?.(dt, day);
  }
  #lights() {
    const { eye } = this.stage,
      l = this.lamps ?? [];
    let n = 0;
    for (const [x, y, z, w, k] of l) {
      if (n >= 16) break;
      if (Math.hypot(x - eye.x, z - eye.z) > 900) continue;
      this.glowAt.setXYZW(n, x - eye.x, y - eye.y, z - eye.z, w);
      this.glowHow.setX(n, k);
      n++;
    }
    this.glow.instanceCount = n;
    this.glowAt.needsUpdate = this.glowHow.needsUpdate = true;
    const f = this.fire,
      U = this.U.uFire.value;
    if (f)
      U.set(
        f[0] - eye.x,
        f[1] + 0.3 - eye.y,
        f[2] - eye.z,
        (0.1 + 0.55 * (this.dark ?? 0)) * (this.warm ?? 1),
      );
    else U.set(0, 0, 0, 0);
  }
}
