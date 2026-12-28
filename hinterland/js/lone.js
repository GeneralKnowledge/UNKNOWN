// Where those live who live by themselves: fishermen round every lake, hunters off in the woods with a path of their own to the road.
// Only where, and how the ground is there: outskirts.js builds them and says what they do all day. The ground asks this file (map.js), and
// this file asks the ground as it was before anybody lived there, through `ask`, so neither has to wait for the other.
import { far } from 'base/lanes.js';
import { hash, noise, smooth, lerp } from 'base/random.js';
import { shire, mereOf, mere, mine, brook, SIZE } from 'weald/js/shire.js';
import { LAKE } from './lands.js';

export const ask = { ground: null, water: null, road: null, ways: null, wood: null, apart: null }; // map.js fills this in
const D = (a, b, x, z) => Math.hypot(a - x, b - z),
  dry = (x, z, by = 0.45) => ask.ground(x, z) > ask.water(x, z) + by;

// A place on the shore of a lake { x, z, y, r }, looking for one from angle a on: how far from the middle the water ends, and room for a hut behind it.
function shore(l, a, k, taken) {
  for (let t = 0; t < 40; t++) {
    const b = a + 0.11 * t * (t % 2 ? 1 : -1),
      c = Math.cos(b),
      s = Math.sin(b);
    let R = l.r * 0.45;
    while (R < l.r * 2 && ask.ground(l.x + c * R, l.z + s * R) < l.y) R += 0.5;
    if (R > l.r * 1.9) continue;
    const back = 6.5,
      x = l.x + c * (R + back),
      z = l.z + s * (R + back),
      y = ask.ground(x, z);
    if (y < l.y + 0.45 || y > l.y + 2.6 || ask.road(x, z) < 13 || taken.some(o => D(o.x, o.z, x, z) < 70))
      continue;
    let ok = true;
    for (let q = 0; q < 8 && ok; q++) {
      const X = x + 6 * Math.cos(q * 0.785),
        Z = z + 6 * Math.sin(q * 0.785),
        e = (X - x) * c + (Z - z) * s;
      if (e > -1 && (!dry(X, Z, 0.3) || Math.abs(ask.ground(X, Z) - y) > 1.5)) ok = false;
    }
    if (!ok) continue;
    for (let q = 4; q < 15 && ok; q += 2)
      if (ask.ground(l.x + c * (R - q), l.z + s * (R - q)) > l.y - 0.2) ok = false;
    if (!ok) continue; // water all the way out along the landing stage
    return {
      id: `fish ${l.id} ${k}`,
      kind: 'fish',
      x,
      z,
      y,
      yaw: Math.atan2(c, s),
      shore: back,
      level: l.y,
      lake: l,
      k: Math.floor(1e4 * hash(Math.round(x), Math.round(z), 1401)),
      clear: 11,
      trod: 5,
      flat: 0,
      trail: null,
    };
  }
  return null;
}
const first = { ...LAKE, id: 'lake' };
let round = null;
export const byLake = () => {
  if (!round) {
    first.y = LAKE.y;
    round = [];
    for (const [k, a] of [-0.62, 2.35, 3.5, 1.05].entries()) {
      const o = shore(first, a, k, round);
      if (o) round.push(o);
    }
  }
  return round;
};

const known = new Map();
function within(i, j) {
  const key = i + ',' + j;
  let l = known.get(key);
  if (l) return l;
  if (known.size > 500) known.clear();
  l = [];
  if (!mine(i, j)) {
    known.set(key, l);
    return l;
  }
  const o = shire(i, j),
    m = mereOf(i, j),
    n = `${i},${j}`;
  if (m) {
    const many = hash(i, j, 1402) < 0.12 ? 0 : m.r > 84 ? 2 : 1;
    for (let k = 0; k < many; k++) {
      const e = shore(m, 6.283 * hash(i, j, 1403 + k), n + ' ' + k, l);
      if (e) l.push(e);
    }
  }
  const want = 1 + (hash(i, j, 1405) < 0.65);
  for (let t = 0, k = 0; t < 60 && k < want; t++) {
    // a hunter wants thick wood, level ground, water not far off, and nobody
    const x = (i + 0.08 + 0.84 * hash(i * 61 + t, j, 1406)) * SIZE,
      z = (j + 0.08 + 0.84 * hash(i, j * 61 + t, 1407)) * SIZE,
      r = ask.road(x, z);
    if (
      r < 34 ||
      o.places.some(p => D(p.x, p.z, x, z) < 210) ||
      o.ruins.some(q => D(q.x, q.z, x, z) < q.r + 45) ||
      l.some(e => D(e.x, e.z, x, z) < 420) ||
      brook(x, z).d < 30 ||
      ask.apart(x, z) < 60
    )
      continue;
    {
      const { m: at, e } = mere(x, z);
      if (at && e < at.r + 45) continue;
    }
    if (ask.wood(x, z) < 0.8) continue;
    const y = ask.ground(x, z);
    let rough = 0;
    for (let q = 0; q < 8; q++)
      rough = Math.max(
        rough,
        Math.abs(ask.ground(x + 9 * Math.cos(q * 0.785), z + 9 * Math.sin(q * 0.785)) - y),
      );
    if (rough > 2.2) continue;
    const c = {
      id: `hunt ${n} ${k}`,
      kind: 'hunt',
      x,
      z,
      y,
      yaw: 6.283 * hash(i, j, 1408 + k),
      k: Math.floor(1e4 * hash(Math.round(x), Math.round(z), 1409)),
      clear: 13,
      trod: 6,
      flat: 8.5,
      trail: null,
    };
    trail(c);
    l.push(c);
    k++;
  }
  known.set(key, l);
  return l;
}
// The way feet have made from the door to the nearest road, if that is not too far and there is no water between.
function trail(c) {
  let best = null,
    d = 330;
  for (const s of ask.ways(c.x, c.z, 330)) {
    const vx = s[2] - s[0],
      vz = s[3] - s[1],
      t = Math.max(0, Math.min(1, ((c.x - s[0]) * vx + (c.z - s[1]) * vz) / (vx * vx + vz * vz || 1))),
      x = s[0] + vx * t,
      z = s[1] + vz * t,
      q = D(c.x, c.z, x, z);
    if (q < d) {
      d = q;
      best = [x, z];
    }
  }
  if (!best) return;
  const ux = (best[0] - c.x) / d,
    uz = (best[1] - c.z) / d,
    n = Math.ceil(d / 12),
    l = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      side = Math.sin(t * Math.PI) * 14 * noise((t * d) / 55, c.k, 1411),
      x = c.x + ux * d * t - uz * side,
      z = c.z + uz * d * t + ux * side;
    if (!dry(x, z, 0.2)) return;
    l.push([x, z]);
  }
  c.trail = l;
  c.yaw = Math.atan2(-ux, -uz) + 0.3 * (hash(c.k, 1, 1412) - 0.5); // its door is on that side
}
export function loneNear(x, z, r) {
  const l = [];
  if (D(x, z, LAKE.x, LAKE.z) < r + LAKE.r + 60)
    for (const o of byLake()) if (D(o.x, o.z, x, z) < r) l.push(o);
  for (let i = Math.floor((x - r) / SIZE); i <= Math.floor((x + r) / SIZE); i++)
    for (let j = Math.floor((z - r) / SIZE); j <= Math.floor((z + r) / SIZE); j++)
      for (const o of within(i, j)) if (D(o.x, o.z, x, z) < r) l.push(o);
  return l;
}

// ------------------------------------------------------------------ what it does to the ground
const TILE = 128,
  tiles = new Map(),
  NONE = [];
let tx = NaN,
  tz = NaN,
  now = NONE,
  busy = false;
export const L = { clear: 0, worn: 0 };
function tile(i, j) {
  const key = i + ',' + j;
  let l = tiles.get(key);
  if (l) return l;
  if (tiles.size > 6000) tiles.clear();
  const x = (i + 0.5) * TILE,
    z = (j + 0.5) * TILE;
  busy = true;
  try {
    l = loneNear(x, z, 460).flatMap(o => {
      const near = D(o.x, o.z, x, z) < 125,
        t = [];
      if (o.trail)
        for (let k = 1; k < o.trail.length; k++) {
          const [a, b] = [o.trail[k - 1], o.trail[k]];
          if (Math.min(D(...a, x, z), D(...b, x, z)) < 112) t.push([a[0], a[1], b[0] - a[0], b[1] - a[1]]);
        }
      return near || t.length ? [{ o: near ? o : null, t }] : [];
    });
  } finally {
    busy = false;
  }
  if (!l.length) l = NONE;
  tiles.set(key, l);
  return l;
}
// The height with somebody living there, and in L how far the trees have been cleared and how bare it is trodden.
export function lived(x, z, h) {
  L.clear = L.worn = 0;
  if (busy || far.on) return h;
  const i = Math.floor(x / TILE),
    j = Math.floor(z / TILE);
  if (i !== tx || j !== tz) {
    now = tile(i, j);
    tx = i;
    tz = j;
  }
  if (now === NONE) return h;
  const n = noise(x / 5, z / 5, 1413);
  for (const { o, t } of now) {
    if (o) {
      const d = D(o.x, o.z, x, z);
      if (d < o.clear + 16) {
        if (o.flat) h = lerp(h, o.y, 0.96 * (1 - smooth(o.flat, o.flat + 13, d)));
        L.clear = Math.max(L.clear, 1 - smooth(o.clear, o.clear + 7, d + 2 * n));
        L.worn = Math.max(L.worn, 0.85 * (1 - smooth(o.trod, o.trod + 4, d + 2.4 * n)));
      }
    }
    for (const [ax, az, vx, vz] of t) {
      const u = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))),
        d = D(ax + vx * u, az + vz * u, x, z);
      if (d < 5) {
        L.clear = Math.max(L.clear, 1 - smooth(1.1, 3.2, d));
        L.worn = Math.max(L.worn, 0.55 * smooth(0.95, 0.35, d + 0.35 * n));
      }
    }
  }
  return h;
}
