// What makes the country between the places look lived in: what lies beside the roads, more of it the busier the road is; what the woods and
// the sand leave about by themselves; what each household keeps in its yard; and those who live alone, by a lake or deep in the woods.
// It belongs to no one land, so it is a part of its own.
import * as THREE from 'base/vendor/three.module.min.js';
import { Mason } from 'base/blocks.js';
import { Homes } from 'base/homes.js';
import { Things } from 'base/things.js';
import { KINDS, household, yard } from 'base/goods.js';
import { fisherman, hunter, boat } from 'base/cabins.js';
import { TOUCH } from 'base/stage.js';
import { hash, smooth, lerp } from 'base/random.js';
import { setting } from 'valley/js/folk.js';
import { road as sandRoad, waysNear as sandWays } from 'ashlar/js/land.js';
import { realmsNear } from 'ashlar/js/realm.js';
import { road as woodRoad, waysNear as woodWays } from 'weald/js/land.js';
import { shiresNear } from 'weald/js/shire.js';
import { lived } from 'valley/js/land.js';
import { shares, ERG, ASHLAR, VERDURE, WEALD, LAKE, RING } from './lands.js';
import { sample, out, water, linkRoad, linkWays } from './map.js';
import { loneNear } from './lone.js';
import { Loners } from './loners.js';

// ------------------------------------------------------------------ every road there is, whoever's land it runs through
const valeRows = setting.roads.flatMap(r => {
  let u = 0;
  return r.crossing
    ? []
    : r.way.slice(1).map((b, i) => {
        const a = r.way[i],
          o = [a[0], a[1], b[0], b[1], 2.3, 0.9, u];
        u += Math.hypot(b[0] - a[0], b[1] - a[1]);
        return o;
      });
});
const off = (s, x, z) => {
  const vx = s[2] - s[0],
    vz = s[3] - s[1],
    t = Math.max(0, Math.min(1, ((x - s[0]) * vx + (z - s[1]) * vz) / (vx * vx + vz * vz || 1)));
  return Math.hypot(x - s[0] - vx * t, z - s[1] - vz * t);
};
export function waysNear(x, z, r) {
  const w = [...shares(x, z)],
    l = linkWays(x, z, r);
  if (w[ASHLAR] > 0) l.push(...sandWays(x, z, r).filter(s => !s[7]));
  if (w[WEALD] > 0) l.push(...woodWays(x, z, r));
  if (w[VERDURE] > 0) l.push(...valeRows.filter(s => off(s, x, z) < r));
  return l;
}
export const road = (x, z) => {
  const w = [...shares(x, z)];
  return Math.min(
    linkRoad(x, z),
    w[ASHLAR] > 0 ? sandRoad(x, z) : 99,
    w[WEALD] > 0 ? woodRoad(x, z) : 99,
    w[VERDURE] > 0 ? lived.road(x, z) : 99,
  );
};

// ------------------------------------------------------------------ what lies about
// How often each thing turns up beside a road, and away from one.
const often = o => Object.entries(o).flatMap(([k, n]) => Array(n).fill(k));
const bare = o => often(o).map(k => (KINDS[k + ' dry'] ? k + ' dry' : k)); // where it never rains no moss grows
const BESIDE = {
  pebbles: 9,
  rock2: 5,
  dung: 8,
  dung2: 8,
  wheel: 3,
  wheel2: 2,
  wheel3: 3,
  axle: 2,
  planks: 4,
  smashed: 3,
  crate: 2,
  barrel: 1,
  staves: 2,
  sack: 2,
  sacks: 1,
  rope: 3,
  shoe: 4,
  boots: 1,
  boot: 3,
  bucket: 2,
  basket: 1,
  jug: 3,
  shards: 4,
  rag: 4,
  hat: 2,
  post: 2,
  seat: 2,
  marker: 3,
  yoke: 1,
  spade: 1,
  bones: 2,
  spill: 7,
  stop: 6,
  heap: 5,
};
const LISTS = {
  busy: often(BESIDE),
  green: often({
    ...BESIDE,
    twigs: 5,
    twigs2: 3,
    branch: 5,
    log: 1,
    faggot: 3,
    fence: 3,
    billets: 2,
    feathers: 1,
  }),
  dry: bare({ ...BESIDE, drybush: 6, shards: 7, jug: 5, bones: 4, deadwood: 1 }),
  wood: often({
    windfall: 9,
    outcrop: 7,
    stop: 1,
    twigs: 10,
    twigs2: 5,
    branch: 13,
    log: 7,
    rock1: 7,
    rock2: 8,
    rock3: 4,
    pebbles: 5,
    mushrooms: 9,
    cones: 7,
    feathers: 4,
    deadwood: 3,
    faggot: 1,
    arrow: 1,
    bones: 2,
    boot: 1,
    marker: 1,
  }),
  meadow: often({
    outcrop: 5,
    rock1: 6,
    rock2: 7,
    rock3: 4,
    pebbles: 6,
    twigs2: 4,
    feathers: 3,
    bones: 1,
    mushrooms: 2,
    deadwood: 1,
    marker: 1,
    hat: 1,
  }),
  sand: bare({
    outcrop: 6,
    pebbles: 9,
    rock1: 7,
    rock2: 8,
    rock3: 5,
    drybush: 9,
    deadwood: 3,
    bones: 3,
    shards: 3,
    marker: 1,
    jug: 1,
    rag: 1,
  }),
  waste: bare({ outcrop: 3, pebbles: 7, rock1: 5, rock2: 5, rock3: 4, drybush: 4, deadwood: 2, bones: 1 }), // nobody has dropped anything in the old desert
};
const settled = (x, z, r) =>
  [...realmsNear(x, z, r), ...shiresNear(x, z, r)].some(
    o =>
      o.places.some(p => Math.hypot(p.x - x, p.z - z) < r) ||
      o.ruins.some(q => Math.hypot(q.x - x, q.z - z) < q.r + 3),
  ) || lived.homes.some(h => Math.hypot(h.x - x, h.z - z) < r);
export const nobody = { test: () => false }; // a place where somebody else has things of their own: main.js may say
function choose(i, j, x, z) {
  if (Math.hypot(x - RING.x, z - RING.z) < RING.flat + 18 || settled(x, z, 46) || nobody.test(x, z))
    return null;
  const w = [...shares(x, z)],
    sand = w[ERG] + w[ASHLAR],
    a = hash(i, j, 1501),
    c = hash(i, j, 1502);
  let near = null,
    d = 15;
  if (w[ERG] < 0.9)
    for (const s of waysNear(x, z, 15)) {
      const q = off(s, x, z);
      if (q < d) {
        d = q;
        near = s;
      }
    }
  if (near) {
    const use = Math.max(0, Math.min(1, (near[5] - 0.45) / 0.55)),
      n = Math.floor(0.6 + 2 * use + 4.4 * use * a),
      l = sand > 0.5 ? LISTS.dry : LISTS.green;
    return n ? [n, h => l[Math.floor(h(2) * l.length)]] : null;
  }
  sample(x, z);
  const wood = out.hue,
    l = w[ERG] > 0.6 ? LISTS.waste : sand > 0.5 ? LISTS.sand : wood > 0.45 ? LISTS.wood : LISTS.meadow,
    k = w[ERG] > 0.6 ? 0.13 : sand > 0.5 ? 0.5 : wood > 0.45 ? 1 : 0.6;
  return a < k
    ? [(wood > 0.45 ? 2 : 1) + (c < 0.5) + (c < 0.25) + (c < 0.08), h => l[Math.floor(h(2) * l.length)]]
    : null;
}
class Litter extends Things {
  constructor(stage, mat) {
    super(
      stage,
      mat,
      {},
      {
        kinds: KINDS,
        choose,
        sample,
        road,
        waysNear,
        verge: 0.75,
        ok: (x, z) => sample(x, z) > water(x, z) + 0.12 && loneNear(x, z, 9).length === 0,
      },
    );
  }
}

// ------------------------------------------------------------------ those who live alone, and everybody's yards
const SEEN = TOUCH ? 420 : 560,
  YARDS = TOUCH ? 170 : 230;
export class Outskirts {
  // homes(): every village there is now, whichever land it is in. day: how many seconds one lasts.
  constructor(g, homes, day) {
    const stage = (this.stage = g.stage.part());
    this.g = g;
    this.name = 'outskirts';
    this.eye = stage.eye;
    this.villages = homes;
    this.homes = new Homes(stage, { homes: [], sample, road });
    this.things = new Litter(stage, this.homes.mat);
    this.lone = new Map();
    this.yards = new Map();
    this.looking = 0;
    this.boats = this.#boats(9);
    this.loners = new Loners(g, this, day);
    this.people = this.loners.people;
    this.homes.also = () => this.#smoke();
  }
  near(x, z, r) {
    return loneNear(x, z, r);
  } // where anybody lives alone
  get ready() {
    return true;
  }
  advance() {}
  sound() {
    return null;
  }
  #boats(n) {
    const make = (o, k) => {
        const b = new Mason(0.4);
        boat(b, { ...o, k });
        return b;
      },
      kinds = [make({ out: true }, 0), make({}, 1)];
    this.hull = kinds[1].solids;
    const geometries = kinds.map(b => b.geometry());
    return Array.from({ length: n }, () => {
      const at = { x: 0, y: -999, z: 0 },
        on = geometries.map(g => {
          const m = new THREE.Mesh(g, this.homes.mat);
          m.visible = false;
          m.renderOrder = 1;
          m.rotation.order = 'YXZ';
          this.stage.put(m, at);
          return m;
        });
      return { at, on };
    });
  }
  #build(o) {
    const b = new Mason(hash(o.k, 1, 1511)),
      c = Math.cos(o.yaw),
      s = Math.sin(o.yaw),
      g = (x, z) => sample(o.x + x * c + z * s, o.z - x * s + z * c) - o.y,
      e = { o, at: null };
    if (o.kind === 'fish') e.end = fisherman(b, { g, shore: o.shore, level: o.level - o.y, k: o.k });
    else e.stack = hunter(b, { g, k: o.k });
    e.to = (x, z) => [o.x + x * c + z * s, o.z - x * s + z * c];
    e.from = (x, z) => [(x - o.x) * c - (z - o.z) * s, (x - o.x) * s + (z - o.z) * c];
    e.yawTo = (p, q) => {
      const [x, z] = e.to(...q);
      return Math.atan2(p[0] - x, p[1] - z);
    };
    this.homes.thing(o.id, o, b, { reach: 24 });
    return e;
  }
  // The yard of a village: something against the walls of most of its houses, and something in the open between them.
  #yard(h) {
    const q = h.world.s.places[h.id],
      b = new Mason(0.37),
      n = q.folk ? Math.min(q.houses, h.plots.length) : 0,
      y = (x, z) => sample(h.x + x, h.z + z) - h.y,
      K = Math.round(Math.abs(h.x) + Math.abs(h.z));
    if (!n || h.sort === 'old' || h.sort === 'machine') return b;
    h.plots.slice(0, n).forEach((p, i) => {
      if (hash(K, i, 1512) < 0.8) household(b, p.x, y, p.z, p.yaw, p, K + i * 13);
    });
    for (let i = 0, k = 0; i < 40 && k < 5 + n; i++) {
      const a = hash(K, i, 1513) * 6.283,
        r = 9 + 25 * hash(K, i, 1514),
        x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      if (
        h.plots.some(p => Math.hypot(p.x - x, p.z - z) < p.r + 1.6) ||
        h.fields.some(f => Math.hypot(f.x - x, f.z - z) < Math.max(f.w, f.d) + 2) ||
        (h.spots ?? []).some(p => Math.hypot(p.x - x, p.z - z) < p.r + 1.6) ||
        road(h.x + x, h.z + z) < 4.5 ||
        Math.hypot(h.pole.x - x, h.pole.z - z) < 2.5 ||
        (h.well && Math.hypot(h.well.x - x, h.well.z - z) < 4)
      )
        continue;
      yard(b, x, y(x, z), z, K + i * 17);
      k++;
    }
    return b;
  }
  tend(dt, all) {
    const { eye, lone, homes, yards } = this;
    this.things.update(all);
    if ((this.looking -= dt) > 0 && !all) return;
    this.looking = 0.4;
    let left = all ? 99 : 1;
    const near = loneNear(eye.x, eye.z, SEEN),
      keep = new Set(near.map(o => o.id));
    for (const [id, e] of lone)
      if (!keep.has(id) && Math.hypot(e.o.x - eye.x, e.o.z - eye.z) > SEEN + 60) {
        homes.drop(id);
        lone.delete(id);
      }
    for (const o of near)
      if (!lone.has(o.id) && left > 0) {
        lone.set(o.id, this.#build(o));
        left--;
      }
    const here = this.villages().filter(h => Math.hypot(h.x - eye.x, h.z - eye.z) < YARDS + 45),
      ids = new Set(here.map(h => h.id));
    for (const [id, e] of yards)
      if (!ids.has(id) && Math.hypot(e.x - eye.x, e.z - eye.z) > YARDS + 90) {
        homes.drop('yard ' + id);
        yards.delete(id);
      }
    for (const h of here) {
      const q = h.world.s.places[h.id],
        sig = `${q.folk ? Math.min(q.houses, h.plots.length) : 0},${h.world.tag ?? 0}`;
      if (yards.get(h.id)?.sig === sig || left < 1) continue;
      left--;
      yards.set(h.id, { x: h.x, z: h.z, sig });
      homes.thing('yard ' + h.id, { x: h.x, y: h.y, z: h.z, yaw: 0 }, this.#yard(h), { reach: 62 });
    }
  }
  around(x, z, r) {
    const l = this.things.around(x, z, r).concat(this.homes.around(x, z, r));
    for (const b of this.boats)
      if (b.at.y > -900 && Math.hypot(b.at.x - x, b.at.z - z) < r + 4)
        l.push({ d: { ...b.at, yaw: b.on[0].rotation.y }, solids: this.hull, rooms: [] });
    return l;
  }
  // When it is untied, reaches its first place, leaves that, reaches the second, leaves that, and is tied up again: as shares of a day.
  hours(e, date) {
    const h = (q, d = 0) => hash(e.o.k, q + 10 * d, 1521),
      a = 0.015 + 0.03 * h(1),
      b = 0.27 + 0.05 * h(2),
      c = 0.5 + 0.05 * h(3);
    void date;
    return [a, a + 0.022, b, b + 0.018, c, c + 0.024];
  }
  // Where a fisherman's boat is at this time of day: out at first light, over to another place later on, home in the afternoon.
  boatAt(e, day) {
    const { o, to } = e,
      l = o.lake,
      h = (q, d = 0) => hash(o.k, q + 10 * d, 1521),
      part = day - Math.floor(day),
      date = Math.floor(day),
      end = to(e.end.x + 1.55, e.end.z + 1.6),
      spot = i => {
        for (let t = 0; t < 12; t++) {
          const a = Math.atan2(o.z - l.z, o.x - l.x) + (h(i + t * 3, date % 50) - 0.5) * 2.2,
            r = l.r * (0.1 + 0.62 * h(i + 1 + t * 3, date % 50)),
            p = [l.x + Math.cos(a) * r, l.z + Math.sin(a) * r];
          if (
            [0.15, 0.4, 0.7, 1].every(u => {
              const x = lerp(end[0], p[0], u),
                z = lerp(end[1], p[1], u);
              return sample(x, z) < l.y - 0.45;
            })
          )
            return p;
        }
        return end;
      };
    const moor = { x: end[0], z: end[1], yaw: o.yaw, out: false, go: 0 },
      [t0, t1, t2, t3, t4, t5] = this.hours(e, date);
    if (part < t0 || part > t5 || !this.loners.rows(e, day)) return moor;
    if (e.date !== date) {
      e.date = date;
      e.A = spot(2);
      e.B = spot(5);
    }
    const { A, B } = e;
    const row = (p, q, a, b) => {
        const u = smooth(a, b, part);
        return {
          x: lerp(p[0], q[0], u),
          z: lerp(p[1], q[1], u),
          yaw: Math.atan2(p[0] - q[0], p[1] - q[1]),
          out: true,
          go: 1,
        };
      },
      still = (p, from, k) => ({
        x: p[0] + 1.4 * Math.sin(day * 190 + k),
        z: p[1] + 1.4 * Math.sin(day * 143 + k * 2),
        yaw: Math.atan2(from[0] - p[0], from[1] - p[1]) + 0.5 * Math.sin(day * 97 + k),
        out: true,
        go: 0,
      });
    return part < t1
      ? row(end, A, t0, t1)
      : part < t2
        ? still(A, end, o.k)
        : part < t3
          ? row(A, B, t2, t3)
          : part < t4
            ? still(B, A, o.k + 3)
            : row(B, end, t4, t5);
  }
  // From the chimneys of those who are in, and from the others a little, because a fire is kept in.
  #smoke() {
    const t = this.stage.U.uTime.value,
      l = this.near4;
    for (const p of this.homes.puffs) {
      const e = l?.[Math.floor(p.i / 7)];
      if (!e) {
        p.thick = 0;
        p.y = -999;
        continue;
      }
      const q = (e.end ?? e.stack).pipe,
        [X, Z] = e.to(q[0], q[2]),
        u = (t * 0.045 + (p.i % 7) / 7) % 1;
      p.x = X + 9 * u * u + 0.4 * Math.sin(p.i * 2 + u * 5);
      p.z = Z + 4 * u * u;
      p.y = e.o.y + q[1] + u * 11;
      p.w = 0.4 + u * 3;
      p.h = 0.5 + u * 2.4;
      p.thick = (e.home ? 0.5 : 0.16) * smooth(0, 0.1, u) * (1 - u);
    }
  }
  update(dt, { day, playing }) {
    const t = this.stage.U.uTime.value,
      { eye } = this,
      all = [...this.lone.values()].sort(
        (a, b) => Math.hypot(a.o.x - eye.x, a.o.z - eye.z) - Math.hypot(b.o.x - eye.x, b.o.z - eye.z),
      );
    this.near4 = all.slice(0, 4);
    let n = 0;
    const show = (x, z, y, yaw, out, k) => {
      const b = this.boats[n++];
      if (!b) return;
      b.at.x = x;
      b.at.z = z;
      b.at.y = y + 0.03 * Math.sin(t * 1.1 + k);
      b.on.forEach((m, i) => {
        m.visible = !!out === (i === 0);
        m.rotation.set(
          0.018 * Math.sin(t * 0.9 + k),
          yaw + 0.03 * Math.sin(t * 0.31 + k),
          0.03 * Math.sin(t * 1.3 + k * 2),
        );
      });
    };
    for (const e of all)
      if (e.o.kind === 'fish') {
        const b = (e.boat = this.boatAt(e, day)),
          y = (b.y = e.o.level + 0.01);
        show(b.x, b.z, y, b.yaw, b.out, e.o.k % 7);
        if (hash(e.o.k, 1, 1522) < 0.6) {
          const [x, z] = e.to(e.end.x - 1.6, e.end.z + 3.4);
          show(x, z, y, e.o.yaw + Math.PI + 0.12, false, (e.o.k % 5) + 2);
        }
      }
    for (; n < this.boats.length; n++) {
      this.boats[n].at.y = -999;
      for (const m of this.boats[n].on) m.visible = false;
    }
    this.loners.update(dt, day, this.g.st, playing);
    this.homes.update(dt, day, [], this.#lit(day), { x: 0.5, y: 0.2 });
  }
  // Light in the windows of those who are still up.
  #lit(day) {
    const part = day % 1,
      l = [];
    if (part < 0.6 || part > 0.86) return l;
    for (const e of this.near4 ?? [])
      if (e.home) {
        const q = e.end ?? e.stack,
          [x, z] = e.to(q.half * 0.5, -q.deep - 0.4);
        l.push({ x, y: e.o.y + 1.1, z });
      }
    return l;
  }
  amount(v) {
    this.things.amount = 0.35 + 0.65 * v;
  }
}
