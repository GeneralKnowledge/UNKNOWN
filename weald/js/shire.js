// The forest in squares of 2.56 km. Each square is a shire: which clearings people have made in it, who they are, the ways between them
// and what is left of those who were here before. All of it comes from the square's own numbers, so the forest has no edge.
import { hash, rng, noise, smooth, lerp } from 'base/random.js';
import { route } from 'base/lanes.js';
import { origin, fits, holds, where } from 'base/where.js';

export const SIZE = 2560;
const [OX, OZ] = origin('weald'),
  I0 = OX / SIZE,
  J0 = OZ / SIZE; // whole squares
const N = 32,
  CELL = SIZE / N,
  pick = (r, l) => l[Math.floor(r() * l.length)],
  cap = s => s[0].toUpperCase() + s.slice(1);

// ------------------------------------------------------------------ hills and brooks
const roll = (x, z) => (
    (x -= OX),
    (z -= OZ),
    58 * noise(x / 2300, z / 2300, 11) + 23 * noise(x / 790, z / 790, 12)
  ),
  line = (x, z) => (
    (x -= OX),
    (z -= OZ),
    noise(x / 640, z / 640, 15) + 0.22 * noise(x / 171, z / 171, 16) + 0.035 * noise(x / 37, z / 37, 19)
  );
// A brook runs wherever `line` crosses nothing. d: how far it is, level: how high it stands there, w: its half width.
// Meres: here and there a brook has been held up in a hollow and made a lake. At most one to a shire, well inside it, where the ground
// is gentle, so that no gate, road or neighbour ever has to know. { x, z, y: its level, r, wide, long, c, s }
const mires = new Map();
let mi = NaN,
  mj = NaN,
  last = null;
export function mereOf(i, j) {
  const key = i + ',' + j;
  let m = mires.get(key);
  if (m !== undefined) return m;
  if (mires.size > 4000) mires.clear();
  m = null;
  const a = i - I0,
    b = j - J0,
    first = !a && !b,
    was = { ...B }; // whoever asks may be in the middle of using B

  if (mine(i, j) && (first || hash(a, b, 320) < 0.72)) {
    const r = 58 + 62 * hash(a, b, 321);
    let best = 7;
    for (let k = 0; k < 70; k++) {
      const x = (i + 0.24 + 0.52 * hash(a * 71 + k, b, 322)) * SIZE,
        z = (j + 0.24 + 0.52 * hash(a, b * 71 + k, 323)) * SIZE,
        o = stream(x, z);
      if (o === far || o.w < 1) continue;
      const c = o.x,
        d = o.z,
        y = o.level;
      if (!fits('weald', c, d, r + 260) || where.taken?.(c, d, r + 160)) continue;
      let v = 0;
      for (let q = 0; q < 8; q++)
        v = Math.max(
          v,
          Math.abs(roll(c + Math.cos(q * 0.785) * (r + 60), d + Math.sin(q * 0.785) * (r + 60)) - 7 - y),
        );
      if (v < best) {
        best = v;
        const t = hash(a, b, 324) * 3.14,
          wide = 0.72 + 0.6 * hash(a, b, 325);
        m = {
          id: key,
          x: c,
          z: d,
          y: y - 0.3,
          r,
          wide,
          long: 1 / wide,
          c: Math.cos(t),
          s: Math.sin(t),
          seed: hash(a, b, 326),
        };
      }
    }
  }
  Object.assign(B, was);
  mires.set(key, m);
  return m;
}
// The mere that has a say at a place, if any, and how far out from its middle that is: at its own r it is the shore.
export const M = { m: null, e: 1e9 };
export function mere(x, z) {
  const i = Math.floor(x / SIZE),
    j = Math.floor(z / SIZE);
  if (i !== mi || j !== mj) {
    last = mereOf(i, j);
    mi = i;
    mj = j;
  }
  M.m = null;
  M.e = 1e9;
  const m = last;
  if (!m) return M;
  const dx = x - m.x,
    dz = z - m.z,
    q = 1.7 * (m.r + 190);
  if (dx * dx + dz * dz > q * q) return M;
  const u = (dx * m.c + dz * m.s) * m.wide,
    v = (dz * m.c - dx * m.s) * m.long,
    e = Math.hypot(u, v);
  M.e =
    e +
    smooth(0, m.r * 0.6, e) *
      (0.3 * m.r * noise(x / (m.r * 0.8), z / (m.r * 0.8), 327) + 5 * noise(x / 21, z / 21, 328));
  M.m = m;
  return M;
}
export const meresNear = (x, z, d) => {
  const l = [];
  for (let i = Math.floor((x - d) / SIZE); i <= Math.floor((x + d) / SIZE); i++)
    for (let j = Math.floor((z - d) / SIZE); j <= Math.floor((z + d) / SIZE); j++) {
      const m = mereOf(i, j);
      if (m && Math.hypot(m.x - x, m.z - z) < d + m.r * 1.3) l.push(m);
    }
  return l;
};
const far = { d: 1e9, level: 0, w: 0, x: 0, z: 0 },
  B = { d: 0, level: 0, w: 0, x: 0, z: 0 };
function stream(x, z) {
  const s = line(x, z);
  if (s > 0.36 || s < -0.36) return far;
  const e = 3,
    gx = (line(x + e, z) - s) / e,
    gz = (line(x, z + e) - s) / e,
    q = gx * gx + gz * gz + 2e-7,
    d = Math.abs(s) / Math.sqrt(q);
  if (d > 130) return far;
  B.d = d;
  B.x = x - (s * gx) / q;
  B.z = z - (s * gz) / q;
  B.level = roll(B.x, B.z) - 7;
  B.w = 2.3 + 1.3 * noise(B.x / 130, B.z / 130, 17);
  if (where.inner) {
    const k = where.inner('weald', B.x, B.z);
    if (k <= 0) return far;
    B.w *= k;
  }
  return B;
}
export function brook(x, z) {
  // it runs into a mere at the mere's own height, and there is no telling it from the rest of the water there
  const b = stream(x, z);
  if (b === far) return b;
  const { m, e } = mere(b.x, b.z);
  if (m && e < m.r + 190) {
    b.level = lerp(m.y, b.level, smooth(m.r, m.r + 190, e));
    b.w *= smooth(m.r - 26, m.r - 8, e);
  }
  return b;
}
export const bed = line;
export function raw(x, z) {
  let h = roll(x, z) + 8 * noise(x / 215, z / 215, 13) + 2.2 * noise(x / 63, z / 63, 14);
  const b = brook(x, z);
  if (b !== far) h = lerp(b.level + 0.75 + 0.02 * b.d, h, smooth(5, 105, b.d));
  const { m, e } = mere(x, z);
  if (m && e < m.r + 190)
    h = lerp(m.y + 0.6 + 0.03 * Math.max(0, e - m.r), h, smooth(m.r + 10, m.r + 190, e));
  return h;
}

// ------------------------------------------------------------------ names
const ON = [
  [
    'Aethel',
    'Wulf',
    'Os',
    'Ead',
    'Leof',
    'God',
    'Aelf',
    'Wine',
    'Hild',
    'Cuth',
    'Beorn',
    'Ida',
    'Tova',
    'Gunn',
    'Bur',
    'Ceol',
    'Mild',
    'Sige',
  ],
  ['ric', 'wen', 'stan', 'gifu', 'mund', 'a', 'wine', 'burh', 'red', 'helm', 'ild', 'gar', 'ulf', 'wig'],
];
const NEAR = [
    'Ash',
    'Oak',
    'Birch',
    'Wolf',
    'Hart',
    'Raven',
    'Black',
    'Stan',
    'Holl',
    'Mere',
    'Thorn',
    'Elm',
    'Crow',
    'Bever',
    'Lind',
    'Swin',
    'Hazel',
    'Rough',
    'Brock',
    'Eld',
  ],
  END = ['ley', 'den', 'hurst', 'holt', 'stead', 'wick', 'field', 'ham', 'ford', 'cote', 'shaw', 'worth'];
// Those who have made clearings. The hold keeps the deer for somebody else, the free cut where they like, the brothers pray, and the wood folk were here first.
const SORTS = {
  free: r => ({
    name: `the ${pick(r, ['Axe', 'Swine', 'Honey', 'Ash', 'Coal', 'Bark'])}-${pick(r, ['folk', 'men', 'kin'])} of ${pick(r, NEAR)}${pick(r, END)}`,
    chooses: 'esteem',
    wants: { free: 1, rule: 0.1 },
    arms: 0.35,
    dye: pick(r, [0, 10, 14, 9]),
    first: [
      'You came through the trees? On your own?',
      'If you want warming, there is a fire.',
      'Mind the pigs.',
      'We did not hear you. You walk like one of them.',
    ],
  }),
  hold: r => ({
    name: `${pick(r, ['Lord', 'Lady'])} ${pick(r, ON[0])}${pick(r, ON[1])}'s men`,
    chooses: 'strength',
    wants: { rule: 1 },
    arms: 0.85,
    dye: pick(r, [1, 3, 15]),
    first: [
      'Whose man are you?',
      'The deer are spoken for. So is the wood they stand in.',
      'Keep to the road and we will not have to speak again.',
    ],
  }),
  brothers: r => ({
    name: `the Brothers of ${pick(r, ['the Spring', 'the Bell', 'the Clearing', 'Saint Osgyth', 'the Ninth Hour'])}`,
    chooses: 'age',
    wants: { creed: 1, rule: 0.2 },
    hoods: true,
    arms: 0.05,
    dye: pick(r, [8, 5]),
    first: [
      'Peace. You will have heard the bell.',
      'There is soup, and there is work, in that order.',
      'We came here to be away from people. And yet.',
    ],
  }),
  wood: r => ({
    name: `the ${pick(r, ['Old Wood', 'Hollow', 'Moss', 'Under-leaf', 'Hart'])} people`,
    chooses: 'age',
    wants: { wood: 1, free: 0.3 },
    hoods: true,
    arms: 0.4,
    dye: pick(r, [2, 12]),
    first: [
      'You are louder than you think.',
      'Leave the big ones. The rest will grow again.',
      'We knew you were coming yesterday.',
    ],
  }),
  // Only where a map asks for them (where.more.weald.cult). They live as the rest do, but for one thing, which is under the hill.
  cult: r => ({
    name: `the Open Hand of ${pick(r, NEAR)}${pick(r, END)}`,
    chooses: 'age',
    wants: { wood: 0.4, held: 1 },
    hoods: true,
    robe: true,
    arms: 0.3,
    dye: 13,
    sign: 9,
    first: [
      'You look tired. Everybody does, before.',
      'We keep bees, and barley, and quiet.',
      'There is bread. You need not say anything for it.',
      'You have good hands.',
    ],
  }),
};
const PASSING = {
  outlaw: r => ({
    name: pick(r, ['the Wolfsheads', 'the Green Hoods', 'the Unforgiven', 'the Hungry Company']),
    chooses: 'strength',
    wants: {},
    arms: 0.8,
    few: 2,
    many: 6,
    you: -0.5,
    dye: 2,
    first: ['There is a toll on this road. We are it.'],
  }),
  pilgrim: r => ({
    name: pick(r, ['the walkers to the coast', 'the barefoot', 'the penitents']),
    chooses: 'age',
    wants: { creed: 0.6 },
    hoods: true,
    arms: 0.1,
    few: 4,
    many: 7,
    dye: 13,
    first: ['Is it far? Do not tell us if it is far.'],
  }),
  pedlar: r => ({
    name: pick(r, ['the needle sellers', 'the salt carriers', 'the pack men']),
    chooses: 'esteem',
    wants: { free: 1 },
    arms: 0.45,
    few: 2,
    many: 4,
    goods: true,
    dye: pick(r, [7, 9]),
    first: ['Needles, salt, news. The news is free.'],
  }),
  warden: r => ({
    name: pick(r, ['the verderers', "the king's foresters"]),
    chooses: 'strength',
    wants: { rule: 1 },
    arms: 0.9,
    few: 3,
    many: 5,
    dye: 3,
    first: ['Show me your hands. No blood? Go on, then.'],
  }),
  north: r => ({
    name: pick(r, ['the Northmen', 'the ship people']),
    chooses: 'strength',
    wants: { free: 0.5 },
    arms: 1,
    few: 4,
    many: 7,
    you: -0.35,
    dye: 1,
    names: [
      ['Tor', 'Ulf', 'Sig', 'Rag', 'Ey', 'Sve', 'Hal', 'As'],
      ['stein', 'na', 'ar', 'rid', 'vor', 'geir', 'und', 'a'],
    ],
    first: ['We are a long way from the boats.'],
  }),
};
// Where a hill can be that has a way down in it: a quarter of an hour from the clearing, off every road, with its mouth turned away. Nothing says that it is there.
function hide(p, ruins, places, lines, key) {
  let best = null,
    least = 1e9;
  for (let i = 0; i < 90; i++) {
    const a = i * 2.399963,
      d = 185 + 0.9 * i,
      x = p.x + Math.sin(a) * d,
      z = p.z + Math.cos(a) * d;
    if (
      brook(x, z).d < 40 ||
      !fits('weald', x, z, 40) ||
      places.some(q => q !== p && D(q, { x, z }) < 260) ||
      ruins.some(q => D(q, { x, z }) < q.r * 1.6 + 60)
    )
      continue;
    let road = 1e9;
    for (const l of lines) for (const q of l.way) road = Math.min(road, Math.hypot(q[0] - x, q[1] - z));
    if (road < 55) continue;
    let bad = 0;
    for (let k = 0; k < 6; k++)
      bad = Math.max(
        bad,
        Math.abs(raw(x + Math.sin(k * 1.05) * 18, z + Math.cos(k * 1.05) * 18) - raw(x, z)),
      );
    const t = i % 2 ? 1 : -1,
      f = a + t * 1.0,
      F = [Math.sin(f), Math.cos(f)],
      P = k => [
        p.x + (x - p.x) * k + Math.cos(a) * t * 26 * Math.sin(Math.PI * k),
        p.z + (z - p.z) * k - Math.sin(a) * t * 26 * Math.sin(Math.PI * k),
      ],
      S = [Math.sin(a) * 6 + Math.cos(a) * t * 17, Math.cos(a) * 6 - Math.sin(a) * t * 17],
      way = [
        [p.x, p.z],
        ...[0.12, 0.25, 0.4, 0.55, 0.7, 0.82].map(P),
        [x + S[0], z + S[1]],
        [x + F[0] * 18, z + F[1] * 18],
        [x + F[0] * 12.5, z + F[1] * 12.5],
        [x + F[0] * 8.3, z + F[1] * 8.3],
      ];
    let long = 0;
    for (let k = 1; k < way.length; k++) {
      const l = Math.hypot(way[k][0] - way[k - 1][0], way[k][1] - way[k - 1][1]);
      for (let m = 0; m < l; m += 4) {
        const X = way[k - 1][0] + ((way[k][0] - way[k - 1][0]) * m) / l,
          Z = way[k - 1][1] + ((way[k][1] - way[k - 1][1]) * m) / l;
        if (brook(X, Z).d < 7) bad += 99;
      }
      long += l;
    }
    if (bad < least) {
      least = bad;
      best = {
        type: 'den',
        hidden: true,
        x,
        z,
        r: 15,
        yaw: f + Math.PI,
        seed: 0.37,
        id: key + '/den',
        near: p,
        way,
        long,
      };
    }
  }
  if (best) best.y = mild(best.x, best.z, 14);
  return best && least < 50 ? best : null;
}
const cache = new Map(),
  gateX = (i, j) => ({ x: i * SIZE, z: (j + 0.3 + 0.4 * hash(i - I0, j - J0, 301)) * SIZE }),
  gateZ = (i, j) => ({ x: (i + 0.3 + 0.4 * hash(i - I0, j - J0, 302)) * SIZE, z: j * SIZE });
const mild = (x, z, r) => {
    let s = 0;
    for (let i = 0; i < 7; i++) {
      const d = i ? r : 0;
      s += raw(x + Math.cos(i * 1.05) * d, z + Math.sin(i * 1.05) * d);
    }
    return s / 7;
  },
  D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const WORDS = {
    hall: "the giants' hall",
    arches: 'the long arches',
    wall: "the giants' wall",
    gate: 'the gate in the trees',
    stair: 'the steps',
    tower: 'the broken tower',
    ring: 'the sunk ring',
    stones: 'the standing stones',
    barrow: 'the green barrow',
  },
  R = { hall: 30, wall: 34, arches: 40, stair: 22, gate: 16, tower: 13, ring: 46, stones: 17, barrow: 15 };

const cults = where.more.weald?.cult;
export function shire(i, j) {
  const key = i + ',' + j,
    was = cache.get(key);
  if (was) return was;
  if (cache.size > 260) cache.delete(cache.keys().next().value);
  const X = i * SIZE,
    Z = j * SIZE,
    r = rng(hash(i - I0, j - J0, 310)),
    first = i === I0 && j === J0,
    H = new Float32Array((N + 1) ** 2),
    W = new Float32Array((N + 1) ** 2);
  for (let v = 0; v <= N; v++)
    for (let u = 0; u <= N; u++) {
      const k = v * (N + 1) + u,
        x = X + u * CELL,
        z = Z + v * CELL;
      H[k] = raw(x, z);
      W[k] = brook(x, z).d;
    }
  const lake = mereOf(i, j),
    ashore = (x, z, d) => !lake || (mere(x, z).m ? M.e > lake.r + d : true);
  const at = (A, u, v) => A[Math.max(0, Math.min(N, v)) * (N + 1) + Math.max(0, Math.min(N, u))],
    steep = (u, v) => {
      let m = 0;
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        m = Math.max(m, Math.abs(at(H, u + a, v + b) - at(H, u, v)));
      return m;
    };
  const spots = [];
  for (let v = 6; v <= N - 6; v++)
    for (let u = 6; u <= N - 6; u++)
      if (at(W, u, v) > 85)
        spots.push([
          steep(u, v) +
            4 * r() +
            (at(W, u, v) > 200 ? 3 : 0) +
            (first ? Math.hypot(u - 16, v - 16) * 0.3 : 0) +
            (ashore(X + u * CELL, Z + v * CELL, 125) ? 0 : 1e3),
          u,
          v,
        ]);
  spots.sort((a, b) => a[0] - b[0]);
  const want = first ? 4 : 2 + Math.floor(2.6 * r()),
    places = [];
  for (const [, u, v] of spots) {
    if (places.length >= want) break;
    const p = { x: X + u * CELL, z: Z + v * CELL };
    if (places.every(q => D(p, q) > 720)) places.push(p);
  }
  while (places.length < 2) {
    const p = { x: X + (0.25 + 0.5 * r()) * SIZE, z: Z + (0.25 + 0.5 * r()) * SIZE };
    if (places.every(q => D(p, q) > 600) && ashore(p.x, p.z, 125)) places.push(p);
  }
  if (lake)
    for (let v = 0; v <= N; v++)
      for (let u = 0; u <= N; u++) if (!ashore(X + u * CELL, Z + v * CELL, 48)) H[v * (N + 1) + u] -= 90; // roads go round
  const sorts = first
      ? ['free', 'hold', 'brothers', 'wood']
      : ['free', 'hold', 'brothers', 'wood', 'free']
          .map(s => [r(), s])
          .sort((a, b) => a[0] - b[0])
          .map(q => q[1])
          .slice(0, places.length),
    folks = {};
  const held =
    cults?.(i - I0, j - J0, hash(i - I0, j - J0, 320)) && !first ? Math.min(1, sorts.length - 1) : -1;
  if (held >= 0) sorts[held] = 'cult';
  sorts.forEach((s, k) => {
    const f = SORTS[s](r),
      sign = Math.floor(r() * 9);
    f.sort = s;
    f.sign ??= sign;
    f.regard = {};
    folks[s[0] + k] = f;
  });
  const ids = Object.keys(folks);
  for (const a of ids)
    for (const b of ids)
      if (a !== b) {
        const [p, q] = [folks[a].sort, folks[b].sort],
          bad = (s, t) => (p === s && q === t) || (p === t && q === s);
        folks[a].regard[b] =
          (bad('hold', 'free')
            ? -0.25
            : bad('hold', 'wood')
              ? -0.45
              : bad('free', 'wood')
                ? -0.1
                : bad('brothers', 'wood')
                  ? -0.2
                  : bad('cult', 'brothers')
                    ? -0.55
                    : bad('cult', 'hold')
                      ? -0.35
                      : bad('cult', 'free')
                        ? -0.15
                        : 0.1) -
          0.3 * r();
      }
  const set = { key, names: ON, folks, places: {}, roads: [], ruins: {}, mouth: key + ':out', most: 44 };
  places.forEach((p, k) => {
    p.id = key + ':' + k;
    p.y = mild(p.x, p.z, 45);
    p.name = pick(r, NEAR) + pick(r, END);
    p.R = 42;
    p.folk = !first && k && r() < 0.18 && k !== held ? undefined : ids[k];
    p.side = r() < 0.5 ? 1 : -1;
    const s = folks[p.folk]?.sort,
      n = s === 'wood' ? 1 : s === 'free' ? 3 : 2,
      a0 = r() * 6.283;
    p.fields = Array.from({ length: n }, (_, q) => {
      const a = a0 + q * 1.15 + 0.2 * r(),
        d = 57 + 4 * r();
      return {
        x: Math.cos(a) * d,
        z: Math.sin(a) * d,
        w: 11 + 2 * r(),
        d: 13 + 3 * r(),
        c: Math.cos(a),
        s: Math.sin(a),
        used: !!p.folk,
      };
    });
    set.places[p.id] = {
      name: p.name,
      at: [p.x, p.z],
      folk: p.folk,
      people: p.folk ? 9 + Math.floor(8 * r()) + (k === held ? 7 : 0) : 0,
      soil: s === 'free' ? 0.95 : 0.55 + 0.35 * r(),
      woods: 1,
      herbs: s === 'wood' ? 1 : 0.6,
      fields: 4 + n * 2.5,
      room: k === held ? 26 : 20,
      forge: s === 'hold' ? 0.8 : 0.3,
    };
  });
  const gates = [gateX(i, j), gateX(i + 1, j), gateZ(i, j), gateZ(i, j + 1)],
    lines = [],
    join = (a, b, use) => {
      const way = route(H, N, CELL, X, Z, a, b);
      lines.push({ a, b, way, use });
      return way;
    };
  const inn = [places[0]],
    rest = places.slice(1);
  while (rest.length) {
    let b = null;
    for (const p of inn) for (const q of rest) if (!b || D(p, q) < b[0]) b = [D(p, q), p, q];
    const [, p, q] = b;
    rest.splice(rest.indexOf(q), 1);
    inn.push(q);
    set.roads.push({ id: `${p.id}>${q.id}`, a: p.id, b: q.id, way: join(p, q, 0.6 + 0.3 * r()) });
  }
  set.places[set.mouth] = {
    name: pick(r, ['the coast', "the king's town", 'the open country', 'the minster', 'beyond the trees']),
    at: null,
  };
  let m = 1e9;
  for (const g of gates) {
    const p = places.reduce((a, b) => (D(b, g) < D(a, g) ? b : a)),
      d = D(p, g),
      way = join(p, g, 0.7);
    if (d < m) {
      m = d;
      set.places[set.mouth].at = [g.x, g.z];
      set.roads = set.roads.filter(q => q.id !== 'out');
      set.roads.push({ id: 'out', a: p.id, b: set.mouth, way });
    }
  }
  // what stood here when all this was fields and there was a road from one sea to the other
  const ruins = [],
    clear = (x, z, d) =>
      brook(x, z).d > d * 0.6 + 8 &&
      ashore(x, z, d + 40) &&
      places.every(p => D(p, { x, z }) > d + 85) &&
      ruins.every(p => D(p, { x, z }) > p.r + d + 90),
    wild = [
      'stones',
      'hall',
      'arches',
      'barrow',
      'gate',
      'wall',
      'tower',
      'stair',
      'ring',
      'stones',
      'barrow',
      'hall',
      'wall',
    ],
    n = first ? 9 : 4 + Math.floor(4 * r());
  for (let k = 0, g = 0; k < n && g < 120; g++) {
    const type = first ? wild[k] : pick(r, wild),
      L = pick(r, lines).way,
      q = L[Math.floor(r() * L.length)],
      along = r() < 0.5,
      x = along ? q[0] + (r() - 0.5) * 150 : X + (0.05 + 0.9 * r()) * SIZE,
      z = along ? q[1] + (r() - 0.5) * 150 : Z + (0.05 + 0.9 * r()) * SIZE,
      e = R[type];
    if (
      !clear(x, z, e) ||
      !fits('weald', x, z, e) ||
      Math.abs(raw(x + e, z) - raw(x - e, z)) > e * 0.7 ||
      Math.abs(raw(x, z + e) - raw(x, z - e)) > e * 0.7
    )
      continue;
    const o = { type, x, z, r: e, yaw: r() * 6.283, seed: r(), id: key + '/' + k };
    o.near = places.reduce((a, b) => (D(b, o) < D(a, o) ? b : a));
    o.y = mild(x, z, e * 0.8);
    ruins.push(o);
    k++;
  }
  for (const q of ruins) set.ruins[q.id] = { at: [q.x, q.z], iron: 30 };
  set.words = {
    ruins: Object.fromEntries(ruins.map(q => [q.id, WORDS[q.type]])),
    stones: [
      'Giants made it. Ask anyone.',
      'My grandmother said there were roads then with no trees on them. Think of that.',
      'We had the hearth stone from there. It has writing on the underside.',
      'Whoever they were, the wood had them.',
    ],
  };
  const pass = first
    ? Object.keys(PASSING)
    : ['outlaw', ...['pilgrim', 'pedlar', 'warden', 'north'].filter(() => r() < 0.6)];
  for (const k of pass) {
    const f = PASSING[k](r),
      id = 'x' + k;
    f.sort = k;
    f.names ??= ON;
    f.sign = Math.floor(r() * 9);
    f.regard = {};
    for (const o in folks) {
      const s = folks[o].sort,
        v =
          k === 'outlaw'
            ? s === 'hold' || s === 'warden'
              ? -0.8
              : s === 'wood'
                ? 0.1
                : -0.35
            : k === 'north'
              ? s === 'brothers'
                ? -0.8
                : -0.5
              : k === 'warden'
                ? s === 'hold'
                  ? 0.5
                  : s === 'free' || s === 'wood'
                    ? -0.35
                    : 0
                : 0.15;
      f.regard[o] = v;
      folks[o].regard[id] = v;
    }
    folks[id] = f;
  }
  set.roam = {
    box: [X, Z, SIZE],
    folks: pass.map(k => 'x' + k),
    spots: [
      ...ruins.map(q => {
        const a = Math.atan2(q.near.x - q.x, q.near.z - q.z),
          d = q.r + 6;
        return [q.x + Math.sin(a) * d, q.z + Math.cos(a) * d];
      }),
      ...lines.flatMap(l => (l.way.length > 4 ? [l.way[l.way.length >> 1]] : [])),
    ],
    solid: [...ruins.map(q => [q.x, q.z, q.r + 4]), ...places.map(p => [p.x, p.z, 52])],
  };
  if (held >= 0) {
    const den = hide(places[held], ruins, places, lines, key);
    if (den) {
      ruins.push(den);
      folks[ids[held]].rite = {
        home: places[held].id,
        way: den.way,
        from: 0.655,
        until: 0.885,
        walk: den.long / 1.3 / 2100,
      };
    }
  }
  const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'],
    where = (a, b) => COMPASS[Math.round(Math.atan2(b.z - a.z, b.x - a.x) / 0.7854 + 8) % 8],
    ago = d => (d < 350 ? 'a short walk' : d < 1000 ? 'half a morning' : 'a long day');
  const den = ruins.find(q => q.hidden),
    HILL = [
      "The hill is not on anybody's way.",
      'We go when it is dark. You could go when it is dark.',
      'You have heard it, then. The singing. It is easier to hear from below.',
      'It has never hurt one of us.',
    ],
    TALE = n => [
      `I would not be in the wood by ${n} after dark. We found one shoe.`,
      `They are good neighbours, at ${n}. They never ask for help. They never ask where anybody went, either.`,
      `My sister heard singing under the ground, past ${n}. She does not talk about it now.`,
      `There is something in the trees by ${n} that walks on its hands.`,
    ];
  set.near = (w, p, h) => {
    const a = places.find(q => q.id === p.home);
    if (!a) return null;
    if (den && h(14, 5) < 0.4)
      return folks[p.folk]?.sort === 'cult'
        ? HILL[Math.floor(h(15, 1) * 4)]
        : TALE(den.near.name)[Math.floor(h(15, 1) * 4)];
    if (h(11, 2) < 0.5 && ruins.length) {
      const q = ruins[Math.floor(h(12, 3) * ruins.length)];
      return `${cap(set.words.ruins[q.id])}? ${cap(ago(D(a, q)))} to the ${where(a, q)}. ${['Go by day.', 'You will hear it before you see it. The birds stop.', 'My brother says there is a floor under the leaves with a face on it.', 'Leave something. Anything will do.'][Math.floor(h(13, 1) * 4)]}`;
    }
    const q = places[Math.floor(h(12, 3) * places.length)];
    if (q === a) return null;
    const f = w.s.places[q.id].folk;
    return f
      ? `${q.name} is ${ago(D(a, q))} to the ${where(a, q)}. That is ${w.def(f).name}.`
      : `Nobody is left at ${q.name}. The birches are in the houses.`;
  };
  const o = { i, j, key, X, Z, set, places, ruins, lines, folks };
  cache.set(key, o);
  return o;
}
const ours = new Map(),
  mine = (i, j) => {
    const k = i + ',' + j;
    let v = ours.get(k);
    if (v === undefined) {
      if (ours.size > 4000) ours.clear();
      ours.set(k, (v = holds('weald', i * SIZE, j * SIZE, SIZE)));
    }
    return v;
  };
export { mine, gateX, gateZ };
export const shiresNear = (x, z, d) => {
  const l = [];
  for (let i = Math.floor((x - d) / SIZE); i <= Math.floor((x + d) / SIZE); i++)
    for (let j = Math.floor((z - d) / SIZE); j <= Math.floor((z + d) / SIZE); j++)
      if (mine(i, j)) l.push(shire(i, j));
  return l;
};
