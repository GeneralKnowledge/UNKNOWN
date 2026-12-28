// The setting for trade (base/trade.js): which villages, farms and cities there are round the two great cities, and the roads that join them,
// made into one net out of the roads each land has for itself.
import { CITIES, LAKE, shares, ERG, WEALD } from './lands.js'; // first, because it tells the lands where they lie
import { hash } from 'base/random.js';
import { realm } from 'ashlar/js/realm.js';
import { shire, meresNear } from 'weald/js/shire.js';
import { setting as vale, homes as villages } from 'valley/js/folk.js';
import { sample, out, water, home } from './map.js';

const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
  NAMES = [
    [
      'Ald',
      'Bren',
      'Cor',
      'Dag',
      'Edda',
      'Fenn',
      'Gar',
      'Hild',
      'Isk',
      'Jor',
      'Kett',
      'Lorn',
      'Mard',
      'Nev',
      'Orr',
      'Pell',
      'Rusk',
      'Sig',
      'Tor',
      'Wen',
    ],
    ['a', 'an', 'ek', 'en', 'eth', 'ic', 'ild', 'in', 'is', 'o', 'ow', 'ra', 'ric', 'wen'],
  ];
const cap = s => s[0].toUpperCase() + s.slice(1);
// Where water runs over a trade road, and which way the road goes there: places for a bridge, all in the forest's near corner.
export const FORDS = [
  { id: 'a', x: -775, z: 4055, long: 9 },
  { id: 'b', x: -960, z: 4756, long: 8 },
];
export function net() {
  const places = [],
    lines = home.lines.map((l, i) => ({ way: l.way, king: i === 3 || i === 4 }));
  for (const c of CITIES)
    places.push({
      id: c.id,
      name: cap(c.id),
      kind: 'city',
      x: c.x,
      z: c.z,
      side: c.id === 'meridian' ? 'throne' : 'free',
      r: 300,
    });
  for (const [land, R] of [
    ['sand', realm(0, 1)],
    ['wood', shire(-1, 1)],
  ]) {
    for (const p of R.places)
      places.push({
        id: land + ':' + p.id,
        home: p.id,
        name: cap(p.name),
        kind: 'town',
        land,
        x: p.x,
        z: p.z,
        craft: land === 'sand' ? 'iron' : 'wood',
        r: 130,
      });
    for (const l of R.lines) lines.push({ way: l.way });
  }
  for (const h of villages)
    places.push({
      id: 'vale:' + h.id,
      home: h.id,
      name: cap(vale.places[h.id].name),
      kind: 'town',
      land: 'vale',
      x: h.x,
      z: h.z,
      craft: 'wood',
      r: 110,
    });
  for (const r of vale.roads) lines.push({ way: r.way });
  // Where lines cross, begin or end, one point of the net. A line is cut wherever another comes to it.
  const points = places.map(p => ({ id: p.id, at: [p.x, p.z], r: p.r })),
    point = q => {
      let b = null,
        e = 1e9;
      for (const p of points) {
        const d = D(p.at, q);
        if (d < p.r && d - p.r < e) {
          e = d - p.r;
          b = p;
        }
      }
      if (!b) points.push((b = { id: 'x' + points.length, at: q, r: 70 }));
      return b;
    };
  for (const l of lines) {
    point(l.way[0]);
    point(l.way.at(-1));
  }
  const roads = [],
    seen = new Set();
  for (const l of lines) {
    let from = null,
      way = [];
    l.way.forEach((q, i) => {
      way.push(q);
      let hit = null,
        e = 1e9;
      for (const p of points) {
        const d = D(p.at, q);
        if (d < (p.id[0] === 'x' && !p.id.includes(':') ? 48 : p.r) && d < e) {
          e = d;
          hit = p;
        }
      }
      if (i === 0 || i === l.way.length - 1) hit = point(q);
      if (!hit) return;
      if (from && hit !== from && way.length > 1) {
        const k = [from.id, hit.id].sort().join() + Math.round(way.length / 6);
        if (!seen.has(k)) {
          seen.add(k);
          roads.push({ a: from.id, b: hit.id, way: [...way], king: l.king });
        }
      }
      from = hit;
      way = [q];
    });
  }
  // Only what can be reached from a city.
  const reach = new Set([CITIES[0].id]);
  for (let k = 0; k < 60; k++)
    for (const r of roads)
      if (reach.has(r.a) || reach.has(r.b)) {
        reach.add(r.a);
        reach.add(r.b);
      }
  const kept = roads.filter(r => reach.has(r.a)),
    towns = places.filter(p => p.kind === 'town' && reach.has(p.id));
  const long = w => w.reduce((v, q, i) => v + (i ? D(q, w[i - 1]) : 0), 0),
    dist = from => {
      const d = { [from]: 0 };
      for (let k = 0; k < 60; k++)
        for (const r of kept) {
          const l = (r.long ??= long(r.way));
          if (d[r.a] !== undefined && d[r.a] + l < (d[r.b] ?? 1e9)) d[r.b] = d[r.a] + l;
          if (d[r.b] !== undefined && d[r.b] + l < (d[r.a] ?? 1e9)) d[r.a] = d[r.b] + l;
        }
      return d;
    },
    dm = dist('meridian'),
    dh = dist('hartholm');
  for (const t of towns) {
    t.side = dm[t.id] < dh[t.id] ? 'throne' : 'free';
    t.far = Math.min(dm[t.id], dh[t.id]);
  }
  const near = towns
      .filter(t => t.far < 6500)
      .sort((a, b) => a.far - b.far)
      .slice(0, 14),
    nodes = [...places.filter(p => p.kind === 'city' && reach.has(p.id)), ...near];
  // A farm or two for each town, beside the road that leads to it, where the ground is fairly level and dry. A road is cut in two where the way to a farm leaves it.
  const level = (x, z) => {
    const h = sample(x, z);
    let v = 0;
    for (const [a, b] of [
      [14, 0],
      [-14, 0],
      [0, 14],
      [0, -14],
    ])
      v = Math.max(
        v,
        Math.abs(sample(x + a, z + b) - h),
        water(x + a, z + b) > sample(x + a, z + b) - 0.5 ? 99 : 0,
      );
    return v;
  };
  for (const t of near)
    for (let f = 0; f < 2; f++) {
      let best = null,
        e = 1e9;
      for (let k = 0; k < 40; k++) {
        const l = kept.filter(r => r.a === t.id || r.b === t.id),
          r = l[Math.floor(hash(k, f, 731 + t.x) * l.length)];
        if (!r) break;
        const w = r.a === t.id ? r.way : [...r.way].reverse();
        let want = 260 + 420 * hash(k, f, 732 + t.z),
          i = 1;
        while (i < w.length - 2 && want > 0) {
          want -= D(w[i], w[i - 1]);
          i++;
        }
        if (i < 2 || i > w.length - 3) continue;
        const q = w[i],
          n = w[i + 1],
          L = D(q, n) || 1,
          s = hash(k, f, 733) < 0.5 ? 1 : -1,
          off = 46,
          x = q[0] - ((n[1] - q[1]) / L) * off * s,
          z = q[1] + ((n[0] - q[0]) / L) * off * s;
        if (
          nodes.some(
            o => Math.hypot(o.x - x, o.z - z) < (o.kind === 'city' ? 330 : o.kind === 'farm' ? 180 : 190),
          ) ||
          kept.some(o => o !== r && o.way.some(p => D(p, [x, z]) < 40))
        )
          continue;
        const v = level(x, z) + (shares(x, z)[ERG] > 0.2 ? 50 : 0) + 0.004 * k;
        if (v < e) {
          e = v;
          best = { r, q, x, z };
        }
      }
      if (!best || e > 5) continue;
      const id = t.id + ':farm' + f,
        { r, q, x, z } = best,
        i = r.way.indexOf(q);
      kept.splice(
        kept.indexOf(r),
        1,
        { a: r.a, b: id + '+', way: r.way.slice(0, i + 1), king: r.king },
        { a: id + '+', b: r.b, way: r.way.slice(i), king: r.king },
        { a: id + '+', b: id, way: [q, [x + (q[0] - x) * 0.35, z + (q[1] - z) * 0.35]], lane: true },
      );
      nodes.push({
        id,
        name: `a farm by ${t.name}`,
        kind: 'farm',
        land: t.land,
        x,
        z,
        side: t.side,
        to: t.id,
        yaw: Math.atan2(q[0] - x, q[1] - z),
      });
    }
  // Deep in the trees, or among the rocks, well away from any road or house, but not so far that they could not get at one.
  const lairs = [];
  for (let k = 0; k < 900 && lairs.length < 26; k++) {
    const t = nodes[k % nodes.length],
      a = hash(k, 1, 734) * 6.283,
      d = 420 + 700 * hash(k, 2, 734),
      x = t.x + Math.sin(a) * d,
      z = t.z + Math.cos(a) * d;
    if (
      nodes.some(o => Math.hypot(o.x - x, o.z - z) < 300) ||
      lairs.some(l => D(l, [x, z]) < 420) ||
      Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 60
    )
      continue;
    let e = 1e9;
    for (const r of kept) for (const p of r.way) e = Math.min(e, D(p, [x, z]));
    if (e < 130 || e > 520 || level(x, z) > 3.2) continue;
    sample(x, z);
    if (shares(x, z)[WEALD] > 0.5 && out.hue < 0.55) continue;
    lairs.push([Math.round(x), Math.round(z)]);
  }
  return {
    fords: FORDS,
    sides: { throne: { name: 'Meridian', seat: 'meridian' }, free: { name: 'Hartholm', seat: 'hartholm' } },
    nodes,
    roads: kept,
    lairs,
    solid: [
      [LAKE.x, LAKE.z, LAKE.r + 20],
      ...meresNear(0, 3000, 6000).map(m => [m.x, m.z, m.r + 14]),
      ...CITIES.map(c => [c.x, c.z, 255]),
    ],
    names: NAMES,
  };
}
