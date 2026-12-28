// The ground of the whole map: the four games' own grounds, run into each other at the borders, with the lake and the roads between them.
import './lands.js';
import { where } from 'base/where.js';
import { noise, smooth, lerp } from 'base/random.js';
import { Lanes } from 'base/lanes.js';
import * as erg from 'desert/js/world.js';
import * as ashlar from 'ashlar/js/land.js';
import * as verdure from 'valley/js/land.js';
import * as weald from 'weald/js/land.js';
import { gateX as sandX, gateZ as sandZ, mine as realmAt, realm, SIZE as REALM } from 'ashlar/js/realm.js';
import { gateX as woodX, gateZ as woodZ, mine as shireAt, shire, SIZE as SHIRE } from 'weald/js/shire.js';
import { spots } from 'valley/js/folk.js';
import { shares, reach, bend, LAKE, RING, CITIES, rise, ERG, ASHLAR, VERDURE, WEALD } from './lands.js';
import { lived, L as lone, ask } from './lone.js';

// out.hue: above 0 how thick the wood is; below 0 there is sand, all of it from -1 on, and beyond that how red it is.
// out.rock: as each land has it.
export const out = { h: 0, rock: 0, hue: 0 },
  clock = { T: 0 }; // T: the day the old desert's dunes are drawn for
LAKE.y = verdure.level(LAKE.z - 200);
function valley(x, z) {
  let h = verdure.own(x, z);
  const o = verdure.out,
    d = Math.hypot(x - LAKE.x, z - LAKE.z);
  if (d > LAKE.r + 260) return h;
  const e = d + 26 * noise(x / 95, z / 95, 711) + 6 * noise(x / 21, z / 21, 712),
    r = LAKE.r,
    k = 1 - smooth(r + 14, r + 190, e);
  if (k > 0 && o.rock > -0.3) h = lerp(h, LAKE.y + 0.7 + 0.022 * Math.max(0, e - r), k);
  if (e < r + 9) {
    h = lerp(h, LAKE.y - 0.4 - 7 * smooth(r - 2, r * 0.35, e), smooth(r + 8, r - 3, e));
    const wet = smooth(r + 9, r - 1, e);
    o.rock = Math.min(o.rock, 0) * (1 - wet) - wet;
  }
  o.hue *= smooth(r + 10, r + 70, e);
  return (o.h = h);
}
const S = { h: 0, rock: 0, wood: 0, sand: 0, red: 0 };
// The land without the roads that join one part to another.
function land(x, z, T) {
  const w = [...shares(x, z)];
  let h = 0,
    rock = 0,
    wood = 0,
    red = 0;
  const s = w[ERG] + w[ASHLAR];
  if (w[ERG] > 0) {
    h += w[ERG] * erg.own(x, z, T);
    rock += w[ERG] * erg.out.rock;
    red += w[ERG] * erg.out.hue;
  }
  if (w[ASHLAR] > 0) {
    h += w[ASHLAR] * ashlar.own(x, z);
    rock += w[ASHLAR] * ashlar.out.rock;
    red += w[ASHLAR] * ashlar.out.hue;
  }
  if (w[VERDURE] > 0) {
    h += w[VERDURE] * valley(x, z);
    rock += w[VERDURE] * verdure.out.rock;
    wood += w[VERDURE] * verdure.out.hue;
  }
  if (w[WEALD] > 0) {
    h += w[WEALD] * weald.own(x, z);
    rock += w[WEALD] * weald.out.rock;
    wood += w[WEALD] * weald.out.hue;
  }
  S.h = h;
  S.rock = rock;
  S.wood = s < 1 ? wood / (1 - s) : 0;
  S.red = s > 0 ? red / s : 0;
  S.sand = s;
  return S;
}

// ------------------------------------------------------------------ the roads between
// Out of the valley and round the lake: one way into the forest, one to the towns in the sand, and one to where the old desert has covered it.
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  line = (use, ...p) => ({
    a: { x: p[0][0], z: p[0][1] },
    b: { x: p.at(-1)[0], z: p.at(-1)[1] },
    way: soft(p),
    use,
  });
function soft(p) {
  let l = [];
  p.forEach((q, i) => {
    const o = p[i + 1];
    l.push(q);
    if (o) {
      const n = Math.max(1, Math.round(Math.hypot(o[0] - q[0], o[1] - q[1]) / 90));
      for (let k = 1; k < n; k++) l.push([lerp(q[0], o[0], k / n), lerp(q[1], o[1], k / n)]);
    }
  });
  for (let k = 0; k < 5; k++)
    l = l.map((q, i) =>
      i && i < l.length - 1
        ? [(l[i - 1][0] + 2 * q[0] + l[i + 1][0]) / 4, (l[i - 1][1] + 2 * q[1] + l[i + 1][1]) / 4]
        : q,
    );
  return l;
}
// From a gate on inwards along its own country's road, as far as that country still shares the ground with another.
function inward(o, land, g) {
  const l = o.lines.find(l => Math.hypot(l.b.x - g.x, l.b.z - g.z) < 1);
  if (!l) return [];
  const w = [...l.way].reverse(),
    n = w.findIndex(q => shares(q[0], q[1])[land] > 0.995);
  return w.slice(1, n < 0 ? 2 : n + 2);
}
const g = o => [o.x, o.z],
  E = (z, d) => [verdure.river(z) + verdure.half(z) + d, z],
  fork = [LAKE.x + 262, LAKE.z - 40],
  toSand = g(sandZ(0, 1)),
  toWood = g(woodZ(-1, 1));
// The King's Road joins the two cities, and from their other gates there are roads to whoever lives nearest on that side.
const [SAND, WOOD] = CITIES;
function cityRoads(C, { places, set }, sides) {
  const l = [];
  set.roam.solid.push([C.x, C.z, 262]);
  for (const [x, z] of sides) {
    let b = null,
      e = 0;
    for (const p of places) {
      if (p.old) continue;
      const u = p.x - C.x,
        v = p.z - C.z,
        d = Math.hypot(u, v),
        c = (u * x + v * z) / d,
        k = c / (300 + d);
      if (d > 500 && c > 0.45 && k > e) {
        e = k;
        b = p;
      }
    }
    if (b)
      l.push(
        line(
          0.7,
          [C.x + x * 236, C.z + z * 236],
          [C.x + x * 330, C.z + z * 330],
          [lerp(C.x + x * 330, b.x, 0.5) + 60 * z, lerp(C.z + z * 330, b.z, 0.5) + 60 * x],
          [b.x - 50 * Math.sign(b.x - C.x), b.z],
        ),
      );
  }
  return l;
}
export const FORK = fork,
  home = {
    lines: [
      line(0.9, spots.mouth, E(1200, 62), E(1500, 66), E(1800, 74), [LAKE.x + 215, LAKE.z - 190], fork),
      line(
        0.85,
        fork,
        [LAKE.x + 300, LAKE.z + 170],
        [LAKE.x + 420, LAKE.z + 460],
        [toSand[0] - 260, toSand[1] - 330],
        toSand,
        ...inward(realm(0, 1), ASHLAR, sandZ(0, 1)),
      ),
      line(
        0.75,
        [LAKE.x + 300, LAKE.z + 170],
        [LAKE.x + 90, LAKE.z + 262],
        [LAKE.x - 190, LAKE.z + 300],
        [toWood[0] + 330, toWood[1] - 60],
        toWood,
        ...inward(shire(-1, 1), WEALD, woodZ(-1, 1)),
      ),
      line(
        0.85,
        toSand,
        [lerp(toSand[0], SAND.x, 0.5), 3420],
        [SAND.x, SAND.z - 330],
        [SAND.x, SAND.z - 236],
      ),
      line(
        0.85,
        [toWood[0] + 330, toWood[1] - 60],
        [lerp(toWood[0] + 330, WOOD.x + 330, 0.5), WOOD.z - 50],
        [WOOD.x + 330, WOOD.z],
        [WOOD.x + 236, WOOD.z],
      ),
      ...cityRoads(SAND, realm(0, 1), [
        [1, 0],
        [0, 1],
        [-1, 0],
      ]),
      ...cityRoads(WOOD, shire(-1, 1), [
        [0, 1],
        [-1, 0],
      ]),
      line(0.4, fork, [980, 1960], [1750, 1690], [2700, 1330], [3700, 900], [4900, 480]),
    ],
  };
// Where people of one land have their edge towards the other's, each gate is joined to the nearest one across the border.
const joined = new Map();
export function across(i, j) {
  const key = i + ',' + j,
    was = joined.get(key);
  if (was) return was;
  const lines = [],
    sides = [
      [i - 1, j, sandX(i, j)],
      [i + 1, j, sandX(i + 1, j)],
      [i, j - 1, sandZ(i, j)],
      [i, j + 1, sandZ(i, j + 1)],
    ];
  for (const [a, b, p] of sides) {
    if (realmAt(a, b)) continue;
    let best = null,
      d = 2300;
    const u = Math.floor(p.x / SHIRE),
      v = Math.floor(p.z / SHIRE);
    for (let m = u - 1; m <= u + 1; m++)
      for (let n = v - 1; n <= v + 1; n++)
        if (shireAt(m, n))
          for (const [c, e, q] of [
            [m - 1, n, woodX(m, n)],
            [m + 1, n, woodX(m + 1, n)],
            [m, n - 1, woodZ(m, n)],
            [m, n + 1, woodZ(m, n + 1)],
          ])
            if (!shireAt(c, e) && D(p, q) < d) {
              d = D(p, q);
              best = [q, m, n];
            }
    if (best) {
      const [q, m, n] = best;
      lines.push(
        line(
          0.7,
          ...inward(realm(i, j), ASHLAR, p).reverse(),
          g(p),
          [lerp(p.x, q.x, 0.5) + 30, lerp(p.z, q.z, 0.5) - 30],
          g(q),
          ...inward(shire(m, n), WEALD, q),
        ),
      );
    }
  }
  const o = { lines };
  if (joined.size > 400) joined.clear();
  joined.set(key, o);
  return o;
}
const links = new Lanes({
  raw: (x, z) => land(x, z, 0).h,
  near(x, z, r) {
    const l = x > -3000 && x < 5600 && z > 700 && z < 6700 ? [home] : [];
    if (border(x, z, r + 2300))
      for (let i = Math.floor((x - r - 2300) / REALM); i <= Math.floor((x + r + 2300) / REALM); i++)
        for (let j = Math.floor((z - r - 2300) / REALM); j <= Math.floor((z + r + 2300) / REALM); j++)
          if (realmAt(i, j)) l.push(across(i, j));
    return l;
  },
});
const border = (x, z, r) => {
    const { U, V } = bend(x, z);
    r *= 1.9;
    return Math.abs(U - 12800 * Math.round(U / 12800)) < r || Math.abs(V - 12800 * Math.round(V / 12800)) < r;
  }, // bent as much as this, a border may be nearer than it counts
  linked = (x, z) => border(x, z, 1300) || (x > -2700 && x < 5300 && z > 900 && z < 6500); // where any can be
export const linkWays = (x, z, r) => (linked(x, z) ? links.ways(x, z, r) : []);
export const linkRoad = (x, z) => (linked(x, z) ? links.road(x, z) : 99);
const L = { k: 0, worn: 0, off: 99 };
function road(x, z, h, sand) {
  // a height with the road worn into it
  L.worn = 0;
  L.off = 99;
  if (!linked(x, z)) return h;
  let best = 99,
    y = 0,
    use = 0;
  for (const p of links.at(x, z).ways) {
    const m = Math.max(0, Math.min(1, ((x - p.a[0]) * p.dx + (z - p.a[1]) * p.dz) * p.o)),
      d = Math.hypot(x - p.a[0] - p.dx * m, z - p.a[1] - p.dz * m);
    if (d < best) {
      best = d;
      y = p.y0 + p.dy * m;
      use = p.use;
    }
  }
  L.off = best;
  if (best > 20) return h;
  const n = noise(x / 5, z / 5, 713),
    k = smooth(2.1, 0.7, best + 0.7 * n) * (0.55 + 0.45 * use);
  L.worn = k;
  return lerp(h, y, 1 - smooth(2.4, 20, best)) - 0.09 * k;
}

// The level ground the storm circle stands on, swept bare: nothing grows there.
let pad = null;
const bare = { k: 0 };
function town(CITY, x, z, h) {
  // the ground of a city, which nothing grows on either
  const dx = x - CITY.x,
    dz = z - CITY.z,
    d = Math.hypot(dx, dz);
  if (d >= CITY.wide) return h;
  if (CITY.y === null) {
    let y = 0;
    for (let i = 0; i < 60; i++)
      y +=
        land(
          CITY.x + Math.cos(i * 2.4) * 32 * Math.sqrt(i),
          CITY.z + Math.sin(i * 2.4) * 32 * Math.sqrt(i),
          0,
        ).h / 60;
    CITY.y = y + 3;
  }
  bare.k = 1 - smooth(CITY.flat - 20, CITY.flat + 30, d + 9 * noise(x / 14, z / 14, 717));
  bare.paved = d < 250;
  return d < 180 ? CITY.y + rise(d, Math.atan2(dz, dx)) : lerp(CITY.y, h, smooth(CITY.flat, CITY.wide, d));
}
function level(x, z, h) {
  bare.k = 0;
  bare.paved = false;
  for (const c of CITIES)
    if (Math.abs(x - c.x) < c.wide && Math.abs(z - c.z) < c.wide) return town(c, x, z, h);
  const dx = x - RING.x,
    dz = z - RING.z;
  if (Math.abs(dx) > RING.wide || Math.abs(dz) > RING.wide) return h;
  const d = Math.hypot(dx, dz);
  if (d >= RING.wide) return h;
  if (pad === null) {
    pad = 0;
    for (let i = 0; i < 24; i++)
      pad += land(RING.x + Math.cos(i) * 5 * Math.sqrt(i), RING.z + Math.sin(i) * 5 * Math.sqrt(i), 0).h / 24;
  }
  bare.k = 1 - smooth(RING.flat, RING.flat + 22, d + 5 * noise(x / 9, z / 9, 717));
  return lerp(pad, h, smooth(RING.flat, RING.wide, d));
}
level(RING.x, RING.z, 0);
for (const c of CITIES) level(c.x, c.z, 0);

// ------------------------------------------------------------------ all of it
export function sample(x, z, T = clock.T) {
  const s = land(x, z, T);
  let { h, rock, wood, sand } = s;
  const w0 = 1 - sand;
  h = road(x, z, h, sand);
  if (L.worn > 0) rock = lerp(rock, lerp(0.24, 0.13, sand), L.worn);
  if (L.off < 8) wood *= smooth(2, 7, L.off);
  if (sand <= 0) {
    const k = dry(x, z);
    out.hue = Math.max(0, k > 0 ? wood * thin(x, z, k) : wood);
  } // the trees thin out before the sand begins
  else {
    let q = sand;
    if (q < 1)
      q = smooth(
        0.12,
        0.88,
        q + (0.34 * noise(x / 58, z / 58, 714) + 0.16 * noise(x / 15, z / 15, 715)) * 4 * q * (1 - q),
      );
    const red = Math.max(0, Math.min(1, s.red));
    out.hue = wood * thin(x, z, 0.5) * (1 - smooth(0, 0.3, q)) - q * (1 + red * q);
  }
  h = level(x, z, h);
  if (bare.k > 0) {
    if (out.hue > 0) out.hue *= 1 - bare.k;
    rock = lerp(rock, bare.paved ? 0.32 : 0.13, bare.k);
  }
  if (w0 > 0) {
    h = lived(x, z, h);
    if (lone.worn > 0 && rock > -0.05) rock = lerp(rock, 0.24, lone.worn);
    if (out.hue > 0) out.hue *= 1 - lone.clear;
  }
  out.rock = rock;
  return (out.h = h);
}
const dry = (x, z) => {
    const d = reach(x, z);
    return d[ERG] + d[ASHLAR];
  },
  thin = (x, z, k) =>
    1 - smooth(0.03, 0.42, k) * (0.72 + 0.28 * smooth(-0.2, 0.3, noise(x / 85, z / 85, 716)));
// One land's own height, told what the ground really is there: where another land or a road runs into it, theirs counts too.
where.over = (game, x, z, h, T) => {
  const w = [...shares(x, z)],
    g = game === 'erg' ? ERG : game === 'ashlar' ? ASHLAR : game === 'verdure' ? VERDURE : WEALD,
    near = g === VERDURE && z > LAKE.z - 700;
  const o = g < 2 ? erg.out : g === VERDURE ? verdure.out : weald.out;
  if (w[g] >= 1 && !near && !linked(x, z)) return home1(o, x, z, h, g);
  const { rock, hue } = o;
  let y = h;
  if (w[g] < 1 || near) y = land(x, z, T ?? clock.T).h;
  y = road(x, z, y, w[ERG] + w[ASHLAR]);
  if (!near) {
    o.rock = rock;
    o.hue = hue;
  }
  if (g > 1) {
    o.hue *= smooth(2, 7, L.off) * thin(x, z, dry(x, z));
    if (L.worn > 0) o.rock = lerp(o.rock, 0.24, L.worn);
  }
  y = level(x, z, y);
  if (bare.k > 0) {
    if (o.hue > 0) o.hue *= 1 - bare.k;
    if (!near) o.rock = lerp(o.rock, bare.paved ? 0.32 : 0.13, bare.k);
  }
  return (o.h = home1(o, x, z, y, g));
};
// Where somebody lives alone, in the woods or by a lake.
function home1(o, x, z, y, g) {
  if (g < 2) return y;
  y = lived(x, z, y);
  if (lone.worn > 0 && o.rock > -0.05) o.rock = lerp(o.rock, 0.24, lone.worn);
  if (lone.clear > 0 && o.hue > 0) o.hue *= 1 - lone.clear;
  return y;
}
// The ground before they came, for whoever is looking for a place to live.
const before = (x, z) => level(x, z, road(x, z, land(x, z, 0).h, S.sand));
Object.assign(ask, {
  ground: before,
  wood: (x, z) => {
    land(x, z, 0);
    return S.sand > 0 ? 0 : S.wood;
  },
  water: (x, z) => water(x, z),
  road: (x, z) => {
    const w = [...shares(x, z)];
    return Math.min(
      linkRoad(x, z),
      w[WEALD] > 0 ? weald.road(x, z) : 99,
      w[VERDURE] > 0 ? verdure.lived.road(x, z) : 99,
    );
  },
  ways: (x, z, r) => weald.waysNear(x, z, r).concat(linkWays(x, z, r)),
  apart: (x, z) =>
    Math.min(
      Math.hypot(x - RING.x, z - RING.z) - RING.wide,
      ...CITIES.map(c => Math.hypot(x - c.x, z - c.z) - c.wide),
    ),
});
export function water(x, z) {
  const w = shares(x, z);
  if (w[VERDURE] > 0.5) {
    const d = Math.hypot(x - LAKE.x, z - LAKE.z);
    if (d < LAKE.r + 45) return LAKE.y;
    return verdure.water(x, z);
  }
  if (w[WEALD] > 0.99) return weald.water(x, z);
  return -Infinity;
}
