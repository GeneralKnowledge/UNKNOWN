// What the map shows and what the signs in the air say: the four lands as they are, with whoever lives there, their roads and what stands there.
// Nothing that is meant to be found is on it. For now all the rest is there from the start; one day it could fill in as somebody finds it.
import { far } from 'base/lanes.js';
import { DYES } from 'base/homes.js';
import { smooth } from 'base/random.js';
import { builtNear } from 'desert/js/world.js';
import { mine as realmAt, realm, SIZE as REALM } from 'ashlar/js/realm.js';
import { mine as shireAt, shire, SIZE as SHIRE } from 'weald/js/shire.js';
import { sites, river, level, FALLS, SIDE, END } from 'valley/js/land.js';
import { setting, homes as villages } from 'valley/js/folk.js';
import { CITIES, LAKE, RING, shares, most, ERG, ASHLAR, VERDURE, WEALD } from './lands.js';
import { sample, out, water, home, across } from './map.js';

const mix = (a, b, k) => a + (b - a) * k,
  put = (c, r, g, b, k) => {
    c[0] = mix(c[0], r, k);
    c[1] = mix(c[1], g, k);
    c[2] = mix(c[2], b, k);
  };
export function paint(x, z, m, c) {
  far.on = true;
  const h = sample(x, z, 0);
  far.on = false;
  const { hue, rock } = out,
    sand = hue < 0 ? Math.min(1, -hue) : 0; // roads are drawn over it, as lines
  c[0] = 142;
  c[1] = 152;
  c[2] = 82;
  if (hue > 0) put(c, 50, 78, 40, Math.min(1, hue * 1.05));
  if (rock > 0.3) put(c, 138, 130, 118, smooth(0.3, 0.6, rock) * (1 - sand));
  if (h > 640 && !sand) put(c, 212, 216, 222, smooth(700, 900, h));
  if (sand) {
    const w = shares(x, z),
      old = w[ERG] / (w[ERG] + w[ASHLAR] + 1e-6),
      red = hue < -1 ? -hue - 1 : 0;
    put(c, mix(208, 226, old) - 8 * red, mix(164, 194, old) - 34 * red, mix(112, 140, old) - 34 * red, sand);
    if (rock > 0.15) put(c, 150, 118, 92, sand * smooth(0.15, 0.7, rock) * 0.8);
  }
  c.flat = false;
  if (rock < -0.1 || m < 14) {
    const w = water(x, z);
    if (w > h) {
      put(c, 62, 112, 138, 0.94);
      c.flat = true;
      return w;
    }
  }
  return h;
}

// ------------------------------------------------------------------ what there is, a square of country at a time
const dye = n => '#' + DYES[n].toString(16).padStart(6, '0'),
  light = n => {
    const v = DYES[n],
      q = s =>
        Math.min(255, Math.round(((v >> s) & 255) * 1.35 + 38))
          .toString(16)
          .padStart(2, '0');
    return '#' + q(16) + q(8) + q(0);
  },
  cap = s => s[0].toUpperCase() + s.slice(1);
const town = (p, folks) => {
    const f = folks[p.folk];
    return {
      x: p.x,
      z: p.z,
      name: p.name,
      mark: 'town',
      colour: f ? light(f.dye) : undefined,
      tint: !!f,
      note: f ? `Held by ${f.name}` : 'Empty when it all began',
      m: 13,
      dot: 34,
    };
  },
  ruin = (q, words) => ({
    x: q.x,
    z: q.z,
    name: cap(words[q.id] ?? q.type),
    mark: 'ruin',
    note: 'Older than anybody here',
    m: 4.5,
    dot: 11,
  });
const squares = new Map(),
  kinds = { a: [REALM, realmAt, realm], w: [SHIRE, shireAt, shire] };
function square(k, i, j) {
  const [, , make] = kinds[k],
    r = make(i, j),
    lines = r.lines.map(l => ({ way: l.way, use: l.use, m: 34 }));
  if (k === 'a') for (const l of across(i, j).lines) lines.push({ way: l.way, use: l.use, m: 34 });
  return {
    lines,
    places: [
      ...r.places.map(p => town(p, r.folks)),
      ...r.ruins.filter(q => !q.hidden).map(q => ruin(q, r.set.words?.ruins ?? {})),
    ],
  };
}
const WONDER = {
    temple: 'The temple',
    ring: 'A broken ring',
    blades: 'The blades',
    village: 'A buried village',
    stair: 'A stair to nothing',
    statue: 'A watcher',
    door: 'The door',
    vault: 'A vault',
    needle: 'The needle',
    mountain: 'The mountain that is not one',
    giant: 'The buried one',
    span: 'The broken road',
    arena: 'The arena',
    bowl: 'The bowl',
  },
  GREAT = new Set(['temple', 'mountain', 'giant', 'span', 'arena', 'needle', 'door']);
const cells = new Map(),
  CELL = 3800; // the old desert, in squares of its own
function wonders(i, j) {
  const k = i + ',' + j;
  let l = cells.get(k);
  if (!l) {
    if (cells.size > 900) cells.clear();
    cells.set(
      k,
      (l = builtNear((i + 0.5) * CELL, (j + 0.5) * CELL, CELL * 0.71)
        .filter(
          d =>
            WONDER[d.type] &&
            d.type !== 'dusk' &&
            Math.floor(d.x / CELL) === i &&
            Math.floor(d.z / CELL) === j,
        )
        .map(d => {
          const great = GREAT.has(d.type);
          return {
            x: d.x,
            z: d.z,
            y: d.y,
            name: WONDER[d.type],
            mark: great ? 'wonder' : 'ruin',
            note: 'Nobody knows who built it',
            m: great ? 18 : 6,
            dot: great ? 46 : 16,
          };
        })),
    );
  }
  return l;
}
const SITE = {
  gate: 'The old gate',
  bridge: 'The bridge',
  aqueduct: 'The high arches',
  temple: 'The temple in the tree',
  head: 'The great face',
  round: 'The ring in the wood',
  wardenA: 'The wardens',
  seat: 'The seat',
};
const vale = (() => {
  const z = [];
  for (let q = -5600; q <= END; q += 40) z.push([river(q), q]);
  const f = setting.folks;
  return {
    lines: [
      { way: z, use: 1, m: 90, colour: '#5b8ea6', wide: 24 },
      ...setting.roads.map(r => ({ way: r.way, use: 0.6, m: 26 })),
      ...home.lines.map(l => ({ way: l.way, use: l.use, m: 60 })),
    ],
    places: [
      ...villages.map(h => {
        const p = setting.places[h.id];
        return town({ x: h.x, z: h.z, name: cap(p.name), folk: p.folk }, f);
      }),
      ...sites
        .filter(s => SITE[s.id])
        .map(s => ({
          x: s.x,
          z: s.z,
          y: s.y,
          name: SITE[s.id],
          mark: 'ruin',
          note: 'Older than anybody here',
          m: 4.5,
          dot: 11,
        })),
      {
        x: river(FALLS[0][0]),
        z: FALLS[0][0],
        name: 'The great fall',
        mark: 'wonder',
        note: 'Heard from a long way off',
        m: 14,
        dot: 30,
      },
      {
        x: SIDE.x,
        z: SIDE.z,
        name: 'The high fall',
        mark: 'ruin',
        note: 'Off the western cliff',
        m: 4.5,
        dot: 11,
      },
      ...CITIES.map(c => ({
        x: c.x,
        z: c.z,
        name: cap(c.id),
        mark: 'wonder',
        note: `A city of nearly a thousand, held by ${c.id === 'meridian' ? 'the Throne' : 'the Commons'}`,
        m: 60,
        dot: 110,
      })),
      {
        x: LAKE.x,
        z: LAKE.z,
        name: 'The lake',
        mark: 'wonder',
        bare: true,
        note: 'Where the roads part',
        m: 40,
        dot: 90,
      },
      {
        x: RING.x,
        z: RING.z,
        name: 'The storm circle',
        mark: 'wonder',
        note: 'The lightning there never stops',
        m: 24,
        dot: 60,
      },
    ],
  };
})();
export const LANDS = {
  [ERG]: 'the old desert',
  [ASHLAR]: 'the desert with towns',
  [VERDURE]: 'the mountains',
  [WEALD]: 'the forest',
};
const names = [
  [-3400, 5400, 'The forest', 0],
  [5600, 7200, 'The desert with towns', 0],
  [7600, -4300, 'The old desert', 0],
  [0, -3000, 'The mountains', 0],
].map(([x, z, name]) => ({ x, z, name, mark: 'land', m: 70, from: 9 }));
// Everything inside a box. At most one new square of country is worked out for each call, so that nothing has to wait for it.
export function things([x0, z0, x1, z1], m, fresh = 1) {
  const lines = [...vale.lines],
    places = [...names, ...vale.places];
  let more = false;
  if (m > 46) return { lines, places, more };
  if (m <= 34)
    for (const k in kinds) {
      const [S, mine] = kinds[k],
        got = [];
      for (let i = Math.floor(x0 / S); i <= Math.floor(x1 / S); i++)
        for (let j = Math.floor(z0 / S); j <= Math.floor(z1 / S); j++) {
          if (!mine(i, j)) continue;
          const id = k + i + ',' + j,
            q = squares.get(id);
          if (q) {
            lines.push(...q.lines);
            places.push(...q.places);
          } else
            got.push([Math.hypot((i + 0.5) * S - (x0 + x1) / 2, (j + 0.5) * S - (z0 + z1) / 2), i, j, id]);
        }
      if (!got.length) continue;
      more = true;
      if (fresh-- <= 0) continue;
      const [, i, j, id] = got.sort((a, b) => a[0] - b[0])[0],
        q = square(k, i, j);
      if (squares.size > 700) squares.delete(squares.keys().next().value);
      squares.set(id, q);
      lines.push(...q.lines);
      places.push(...q.places);
    }
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
    for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++)
      for (const p of wonders(i, j)) if (m < 14 || p.mark === 'wonder') places.push(p);
  return { lines, places, more };
}
// Names for somebody in the air, `lift` metres up: the nearer and the greater, the sooner.
export function signs(eye, lift) {
  const r = Math.min(9000, 1500 + lift * 4),
    { places } = things([eye.x - r, eye.z - r, eye.x + r, eye.z + r], 10),
    l = [];
  for (const p of places) {
    if (p.mark === 'land') continue;
    const d = Math.hypot(p.x - eye.x, p.z - eye.z);
    if (d > r * (p.mark === 'ruin' ? 0.3 : 1)) continue;
    p.y ??= Math.max(sample(p.x, p.z, 0), water(p.x, p.z));
    p.top ??= p.y + (p.mark === 'town' ? 14 : 34);
    l.push([d * { wonder: 0.6, town: 0.8, ruin: 2.4 }[p.mark], p]);
  }
  return l
    .sort((a, b) => a[0] - b[0])
    .slice(0, 40)
    .map(([, p]) => ({ x: p.x, y: p.top, z: p.z, name: p.name, big: p.mark !== 'ruin' }));
}
export const about = (x, z) => {
  const w = shares(x, z),
    k = most(x, z);
  return water(x, z) > sample(x, z, 0) ? 'Water' : w[k] < 0.9 ? 'The edge of two lands' : cap(LANDS[k]);
};
