// The desert in squares of 3.2 km. Each square is a realm: who lives in it, where, what roads they have worn and what stood there before
// them. All of it comes from the square's own numbers, so there is no edge, and going back finds the same realm.
// realm(i, j) is the lie of the land and is cheap enough to ask for the neighbours too. What has happened to the people is in base/world.js.
import { hash, rng } from 'base/random.js';
import { bare } from 'base/dunes.js';
import { route } from 'base/lanes.js';
import { origin, fits, holds } from 'base/where.js';

export const SIZE = 3200;
const cache = new Map(),
  N = 32,
  CELL = SIZE / N,
  pick = (r, l) => l[Math.floor(r() * l.length)],
  cap = s => s[0].toUpperCase() + s.slice(1);
const [OX, OZ] = origin('ashlar'),
  I0 = OX / SIZE,
  J0 = OZ / SIZE; // whole squares
export const raw = (x, z) => bare(x - OX, z - OZ, 0, 0.35, 0.42); // lower and gentler dunes than Erg's: people have to live here

// ------------------------------------------------------------------ names
const ON = ['b', 'd', 'g', 'h', 'k', 'm', 'n', 'r', 's', 't', 'v', 'z', 'sh', 'th', 'kh', 'dr', 'br', 'st'],
  VO = ['a', 'e', 'i', 'o', 'u', 'a', 'e', 'aa', 'ai', 'ou'],
  EN = ['', 'n', 'r', 'l', 's', 'm', 'sh', 'th', 'k', 'd'];
const word = (r, n, t) => {
  let s = '';
  for (let i = 0; i < n; i++) s += pick(r, t.on) + pick(r, t.vo) + (i === n - 1 ? pick(r, t.en) : '');
  return cap(s);
};
const tongue = r => ({
  on: Array.from({ length: 7 }, () => pick(r, ON)),
  vo: Array.from({ length: 4 }, () => pick(r, VO)),
  en: Array.from({ length: 4 }, () => pick(r, EN)),
}); // each people has only some of the sounds there are
const parts = (r, t) => [
  Array.from({ length: 14 }, () => word(r, 1, { ...t, en: [''] })),
  Array.from({ length: 12 }, () => pick(r, t.on) + pick(r, t.vo) + pick(r, t.en)),
];
const PLACE = [
  [
    'Salt',
    'Low',
    'Dry',
    'Red',
    'Long',
    'Nine',
    'Broken',
    'Far',
    'Old',
    'Lee',
    'Cold',
    'Bone',
    'Kiln',
    'Sour',
  ],
  ['well', 'gate', 'stairs', 'steps', 'yard', 'cistern', 'corner', 'arch', 'market', 'wall', 'halt', 'shade'],
];
// The four sorts of people there are, and how one of each is made up.
const SORTS = {
  human(r) {
    const t = tongue(r),
      a = word(r, 2, t),
      rule = r(),
      free = r() < 0.5 ? 0.6 + 0.4 * r() : 0.1,
      name = pick(r, [
        `the ${pick(r, ['Salt', 'Well', 'Rope', 'Lamp', 'Brick', 'Water', 'Goat', 'Knife'])}-${pick(r, ['Keepers', 'Brothers', 'Sellers', 'Wives', 'Carriers', 'Cousins'])}`,
        `the House of ${a}`,
        `the ${pick(r, ['Low', 'Red', 'Second', 'Slow', 'Open', 'Tithe'])} ${pick(r, ['Caravan', 'Company', 'Hand', 'Council', 'Household'])}`,
        `the ${a}`,
      ]);
    return {
      name,
      tongue: t,
      chooses: pick(r, ['esteem', 'strength', 'age']),
      wants: { rule: free > 0.5 ? 0.2 : rule, free },
      arms: 0.25 + 0.65 * r(),
      hoods: r() < 0.4,
    };
  },
  machine(r) {
    const n = pick(r, [
        'the Second Shift',
        'the Foundry',
        'the Assembly',
        'the Standing Order',
        'the Remainder',
        'the Night Works',
        'Line Four',
        'the Maintenance',
      ]),
      A = [
        'One',
        'Two',
        'Three',
        'Five',
        'Six',
        'Seven',
        'Eleven',
        'Forty',
        'Ninth',
        'Last',
        'Spare',
        'Left',
      ],
      B = [
        ' of Nine',
        ' Lathe',
        ' Kettle',
        ' of Many',
        ' Gantry',
        ' Hinge',
        ' Valve',
        ' of None',
        ' Clock',
        ' Press',
        ' Lamp',
        ' Axle',
      ];
    return {
      name: n,
      kin: 'machine',
      chooses: pick(r, ['age', 'strength']),
      wants: { rule: 0.5 + 0.5 * r() },
      arms: 0.35,
      names: [A, B],
    };
  },
  zealot(r) {
    const t = tongue(r);
    return {
      name: pick(r, [
        'the Listeners',
        'the Unlit',
        'the Bare Hands',
        'the Quiet Congregation',
        'the Seventh Silence',
        'the Buried Lamp',
        'the Children of the Hum',
        'the Kneeling',
      ]),
      tongue: t,
      chooses: 'age',
      wants: { creed: 1, rule: 0.45 * r() },
      arms: 0.3 + 0.3 * r(),
      hoods: true,
    };
  },
  old(r) {
    const t = {
      on: ['m', 'l', 'n', 'v', 'y', 'u', 's'],
      vo: ['a', 'e', 'ae', 'io', 'uu'],
      en: ['r', 'l', 'n', 'm', 'th'],
    };
    return {
      name: pick(r, [
        `the Last of ${word(r, 2, t)}`,
        'the Sleepless',
        `Those Who Stayed`,
        'the Remembering',
        `the Seat of ${word(r, 2, t)}`,
      ]),
      tongue: t,
      kin: 'old',
      chooses: 'age',
      wants: { apart: 1 },
      arms: 0.7,
      hoods: false,
    };
  },
};

// ------------------------------------------------------------------ the lie of the land
// Where one realm's roads meet the next one's: the same answer from both sides.
export const gateX = (i, j) => ({ x: i * SIZE, z: (j + 0.3 + 0.4 * hash(i - I0, j - J0, 301)) * SIZE }),
  gateZ = (i, j) => ({ x: (i + 0.3 + 0.4 * hash(i - I0, j - J0, 302)) * SIZE, z: j * SIZE });
const mild = (x, z, r) => {
  let s = 0;
  for (let i = 0; i < 7; i++) {
    const d = i ? r : 0;
    s += raw(x + Math.cos(i * 1.05) * d, z + Math.sin(i * 1.05) * d);
  }
  return s / 7;
};

// Those who live nowhere, and cross. few, many: how many go together. you: what they think of a stranger before they have met.
const PASSING = {
  outlaw: r => ({
    name: pick(r, ['the Dry Hands', 'the Takers', 'the Long Thirst', 'the Unpaid']),
    chooses: 'strength',
    wants: {},
    arms: 0.75,
    few: 2,
    many: 5,
    you: -0.5,
    dye: pick(r, [11, 1, 8]),
    first: ['Put down what you are carrying.'],
  }),
  pilgrim: r => ({
    name: pick(r, ['the Walkers', 'the Barefoot', 'the Ones Who Heard']),
    chooses: 'age',
    wants: { creed: 0.6 },
    hoods: true,
    arms: 0.1,
    few: 4,
    many: 7,
    dye: pick(r, [13, 5]),
    first: ['Walk with us as far as you like.'],
  }),
  trader: r => ({
    name: pick(r, ['the Far Carts', 'the Salt People', 'the Slow Company']),
    chooses: 'esteem',
    wants: { free: 1 },
    arms: 0.45,
    few: 3,
    many: 6,
    goods: true,
    dye: pick(r, [2, 7, 9]),
    first: ['We only stop where there is water.'],
  }),
  lost: r => ({
    name: pick(r, ['the Ones Left On', 'the Recalled', 'the Third Shift']),
    kin: 'machine',
    chooses: 'age',
    wants: {},
    arms: 0.5,
    few: 2,
    many: 4,
    dye: 8,
    first: ['WE ARE LOOKING FOR WHERE WE WORK.'],
    names: [
      ['UNIT ', 'ARM ', 'LAMP ', 'HAUL '],
      ['1', '4', '9', '12', '30', '77'],
    ],
  }),
  picker: r => ({
    name: pick(r, ['the Bolt Counters', 'the Strippers', 'the Iron Pickers']),
    chooses: 'strength',
    wants: { rule: 0.3 },
    arms: 0.6,
    few: 3,
    many: 5,
    dye: pick(r, [6, 10, 12]),
    first: ['If it is metal and it is not moving, it is ours.'],
  }),
};
export function realm(i, j) {
  const key = i + ',' + j,
    was = cache.get(key);
  if (was) return was;
  if (cache.size > 260) cache.delete(cache.keys().next().value);
  const X = i * SIZE,
    Z = j * SIZE,
    a = i - I0,
    b = j - J0,
    r = rng(hash(a, b, 300)),
    first = a === 0 && b === 0,
    H = new Float32Array((N + 1) ** 2);
  for (let v = 0; v <= N; v++)
    for (let u = 0; u <= N; u++) H[v * (N + 1) + u] = raw(X + u * CELL, Z + v * CELL);
  const h = (u, v) => H[Math.max(0, Math.min(N, v)) * (N + 1) + Math.max(0, Math.min(N, u))],
    steep = (u, v) => {
      let m = 0;
      for (const [a, b] of [
        [2, 0],
        [-2, 0],
        [0, 2],
        [0, -2],
        [1, 1],
        [-1, -1],
      ])
        m = Math.max(m, Math.abs(h(u + a, v + b) - h(u, v)));
      return m;
    };
  // places: the flattest spots, well apart
  const spots = [];
  for (let v = 6; v <= N - 6; v += 1)
    for (let u = 6; u <= N - 6; u += 1)
      spots.push([steep(u, v) + 5 * r() + (first ? Math.hypot(u - 16, v - 16) * 0.2 : 0), u, v]);
  spots.sort((a, b) => a[0] - b[0]);
  const want = first ? 6 : 4 + Math.floor(3 * r()),
    places = [];
  for (const [s, u, v] of spots) {
    if (places.length >= want) break;
    if (s > 34 && places.length > 2) break;
    const x = X + u * CELL + 30 * (r() - 0.5),
      z = Z + v * CELL + 30 * (r() - 0.5);
    if (places.every(p => Math.hypot(p.x - x, p.z - z) > 640)) places.push({ x, z });
  }
  while (places.length < 3) {
    const x = X + (0.25 + 0.5 * r()) * SIZE,
      z = Z + (0.25 + 0.5 * r()) * SIZE;
    if (places.every(p => Math.hypot(p.x - x, p.z - z) > 500)) places.push({ x, z });
  }
  // who: people always, and then whoever else has ended up here. The first realm has one of each.
  const sorts = first
    ? ['human', 'zealot', 'machine', 'old']
    : ['human', ...['machine', 'zealot', 'human', 'old'].filter((s, k) => r() < [0.5, 0.5, 0.45, 0.4][k])];
  if (sorts.length < 2) sorts.push(pick(r, ['zealot', 'machine', 'human']));
  while (sorts.length > places.length) sorts.pop();
  const mid = {
    x: places.reduce((a, p) => a + p.x, 0) / places.length,
    z: places.reduce((a, p) => a + p.z, 0) / places.length,
  };
  if (sorts.includes('old')) {
    const f = places.reduce((a, b) =>
      Math.hypot(b.x - mid.x, b.z - mid.z) > Math.hypot(a.x - mid.x, a.z - mid.z) ? b : a,
    );
    f.old = true;
  } // they live as far from the rest as they can
  const folks = {},
    taken = new Set(),
    dyes = [];
  sorts.forEach((s, k) => {
    const f = SORTS[s](r);
    let g = 0;
    while (taken.has(f.name) && g++ < 8) f.name = SORTS[s](r).name;
    taken.add(f.name);
    do
      f.dye =
        s === 'machine'
          ? pick(r, [8, 11, 15, 1])
          : s === 'old'
            ? pick(r, [5, 6, 13])
            : s === 'zealot'
              ? pick(r, [3, 13, 5, 4, 14])
              : Math.floor(r() * 15);
    while (dyes.includes(f.dye));
    dyes.push(f.dye);
    f.sign = Math.floor(r() * 9);
    if (f.tongue) f.names = parts(r, f.tongue);
    f.sort = s;
    f.regard = {};
    folks[s[0] + k] = f;
  });
  const ids = Object.keys(folks);
  for (const a of ids)
    for (const b of ids)
      if (a !== b)
        folks[a].regard[b] =
          (folks[a].wants.creed && folks[b].kin === 'machine' ? -0.42 : 0) +
          (folks[a].kin === 'old' || folks[b].kin === 'old' ? 0 : -0.62 * r() ** 1.3 + 0.08);
  const set = {
      key,
      names: parts(r, tongue(r)),
      folks,
      places: {},
      roads: [],
      ruins: {},
      mouth: key + ':out',
      most: 46,
    },
    rest = places.filter(p => !p.old);
  rest.forEach((p, k) => {
    p.folk =
      k < ids.filter(f => folks[f].kin !== 'old').length
        ? ids.filter(f => folks[f].kin !== 'old')[k]
        : r() < 0.4
          ? ids.find(f => folks[f].sort === 'human')
          : null;
  });
  const old = places.find(p => p.old);
  if (old) old.folk = ids.find(f => folks[f].kin === 'old');
  places.forEach((p, k) => {
    const f = folks[p.folk],
      s = f?.sort;
    p.id = key + ':' + k;
    p.y = mild(p.x, p.z, 60);
    p.name =
      s === 'old'
        ? word(r, 2, f.tongue)
        : r() < 0.55 && f?.tongue
          ? word(r, 2, f.tongue)
          : pick(r, PLACE[0]) + ' ' + cap(pick(r, PLACE[1]));
    p.R = s === 'old' ? 34 : 46;
    const human = !s || s === 'human' || s === 'zealot';
    p.fields = human ? 1 + Math.floor(3 * r()) : 0;
    set.places[p.id] = {
      name: p.name,
      at: [p.x, p.z],
      folk: p.folk ?? undefined,
      people: p.folk
        ? s === 'old'
          ? 3 + Math.floor(3 * r())
          : s === 'machine'
            ? 8 + Math.floor(6 * r())
            : 11 + Math.floor(9 * r())
        : 0,
      soil: k === 0 ? 0.95 : 0.5 + 0.45 * r(),
      woods: 0.45 + 0.4 * r(),
      herbs: 0.3 + 0.6 * r(),
      fields: 5 + p.fields * 3,
      room: s === 'old' ? 6 : 22,
      forge: s === 'machine' ? 1 : 0.35,
    };
  });
  // roads: the shortest net that joins everybody, one loop more, and a way out on every side
  const gates = [gateX(i, j), gateX(i + 1, j), gateZ(i, j), gateZ(i, j + 1)],
    lines = [],
    D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
    join = (a, b, use) => {
      const way = route(H, N, CELL, X, Z, a, b);
      lines.push({ a, b, way, use });
      return way;
    };
  const inn = [places[0]],
    out = places.slice(1);
  while (out.length) {
    let b = null;
    for (const p of inn)
      for (const q of out) {
        const d = D(p, q) * (q.old ? 1.4 : 1);
        if (!b || d < b[0]) b = [d, p, q];
      }
    const [, p, q] = b;
    out.splice(out.indexOf(q), 1);
    inn.push(q);
    const use = q.old || !p.folk || !q.folk ? 0.4 : 0.75 + 0.25 * r();
    set.roads.push({ id: `${p.id}>${q.id}`, a: p.id, b: q.id, way: join(p, q, use) });
  }
  const loop = places
    .flatMap((p, a) =>
      places
        .slice(a + 1)
        .filter(
          q =>
            !p.old &&
            !q.old &&
            !set.roads.some(l => (l.a === p.id && l.b === q.id) || (l.b === p.id && l.a === q.id)),
        )
        .map(q => [D(p, q), p, q]),
    )
    .sort((a, b) => a[0] - b[0])[0];
  if (loop)
    set.roads.push({
      id: `${loop[1].id}>${loop[2].id}`,
      a: loop[1].id,
      b: loop[2].id,
      way: join(loop[1], loop[2], 0.55),
    });
  set.places[set.mouth] = {
    name: pick(r, ['the coast', 'the cities', 'the south', 'the far wells', 'over the ridge']),
    at: null,
  };
  let m = 1e9;
  gates.forEach((g, k) => {
    const p = places.filter(p => !p.old).reduce((a, b) => (D(b, g) < D(a, g) ? b : a)),
      d = D(p, g),
      way = join(p, g, 0.8);
    if (d < m) {
      m = d;
      set.places[set.mouth].at = [g.x, g.z];
      set.roads = set.roads.filter(q => q.id !== 'out');
      set.roads.push({ id: 'out', a: p.id, b: set.mouth, way });
    }
  });
  // what stood here before. One great thing for each realm, close to a town that has been taking it apart, and smaller ones along the roads and by themselves
  const ruins = [],
    far = (x, z, d) =>
      places.every(p => D(p, { x, z }) > d) && ruins.every(p => D(p, { x, z }) > (p.r ?? 20) + 110),
    add = (type, x, z, o = {}) => {
      const q = { type, x, z, yaw: r() * 6.283, seed: r(), ...o };
      q.near = places.reduce((a, b) => (D(b, q) < D(a, q) ? b : a));
      q.y = mild(x, z, (q.r ?? 12) * 0.8);
      q.id = key + '/' + ruins.length;
      ruins.push(q);
      return q;
    };
  const T = rest.find(p => p.folk && folks[p.folk].sort !== 'machine') ?? rest[0];
  for (let k = 0; k < 30; k++) {
    const a = r() * 6.283,
      d = 175 + 40 * r() + k * 3,
      x = T.x + Math.cos(a) * d,
      z = T.z + Math.sin(a) * d;
    if (Math.abs(mild(x, z, 60) - T.y) < 9 || k === 29) {
      add(first || r() < 0.55 ? 'ring' : 'hall', x, z, { r: 46, yaw: Math.atan2(T.x - x, T.z - z) });
      break;
    }
  }
  const wild = [
      'wall',
      'gate',
      'stair',
      'tower',
      'hall',
      'arches',
      'wall',
      'gate',
      'stair',
      'colossus',
      'engine',
      'tower',
    ],
    n = 11 + Math.floor(6 * r());
  for (let k = 0, g = 0; k < n && g < 90; g++) {
    const type = first && k < wild.length ? wild[k] : pick(r, wild),
      L = pick(r, lines).way,
      q = L[Math.floor(r() * L.length)],
      along = r() < 0.6,
      x = along ? q[0] + (r() - 0.5) * 130 : X + (0.05 + 0.9 * r()) * SIZE,
      z = along ? q[1] + (r() - 0.5) * 130 : Z + (0.05 + 0.9 * r()) * SIZE,
      R = { hall: 30, wall: 34, arches: 40, colossus: 16, engine: 18, stair: 22, gate: 16, tower: 13 }[type];
    if (!far(x, z, 150 + R) || !fits('ashlar', x, z, R) || Math.abs(raw(x + R, z) - raw(x - R, z)) > R * 0.6)
      continue;
    add(type, x, z, { r: R });
    k++;
  }
  ruins.forEach(q => {
    set.ruins[q.id] = { at: [q.x, q.z], iron: q.type === 'engine' ? 110 : 35 };
  });
  set.words = {
    dry: true,
    ruins: Object.fromEntries(
      ruins.map(q => [
        q.id,
        {
          ring: 'the great ring',
          hall: 'the hall with no roof',
          wall: 'the long wall',
          gate: 'the gate that goes nowhere',
          stair: 'the stairs',
          tower: 'the tower',
          arches: 'the arches',
          colossus: 'the one lying down',
          engine: 'the engine',
        }[q.type],
      ]),
    ),
  };
  const pass = first
    ? ['outlaw', 'pilgrim', 'trader', 'lost', 'picker']
    : ['outlaw', ...['pilgrim', 'trader', 'lost', 'picker'].filter(() => r() < 0.6)];
  for (const k of pass) {
    const f = PASSING[k](r),
      id = 'x' + k;
    f.sort = k;
    f.names ??= parts(r, tongue(r));
    f.sign = Math.floor(r() * 9);
    f.regard = {};
    for (const o in folks) {
      const v =
        k === 'outlaw'
          ? -0.6
          : k === 'pilgrim'
            ? folks[o].kin === 'machine'
              ? -0.35
              : 0.1
            : k === 'picker'
              ? folks[o].kin === 'machine'
                ? -0.6
                : -0.05
              : k === 'lost'
                ? folks[o].wants.creed
                  ? -0.55
                  : folks[o].kin === 'machine'
                    ? 0.4
                    : -0.12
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
          d = (q.r ?? 12) + 7;
        return [q.x + Math.sin(a) * d, q.z + Math.cos(a) * d];
      }),
      ...lines.flatMap(l => (l.way.length > 4 ? [l.way[l.way.length >> 1]] : [])),
    ],
    solid: [...ruins.map(q => [q.x, q.z, (q.r ?? 12) + 5]), ...places.map(p => [p.x, p.z, 56])],
  };
  const t = 0.55 * hash(a, b, 303) + 0.25;
  const o = {
    i,
    j,
    key,
    X,
    Z,
    set,
    places,
    ruins,
    lines,
    folks,
    old: [0.3 + 0.12 * t, 0.2 + 0.09 * hash(a, b, 304), 0.105 + 0.075 * hash(a, b, 304)],
  };
  const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'],
    where = (a, b) => COMPASS[Math.round(Math.atan2(b.z - a.z, b.x - a.x) / 0.7854 + 8) % 8],
    ago = d => (d < 350 ? 'just' : d < 1100 ? 'a way' : 'a long way');
  set.near = (w, p, h) => {
    const a = places.find(q => q.id === p.home);
    if (!a) return null;
    const k = h(11, 2);
    if (k < 0.55) {
      const q = ruins[Math.floor(h(12, 3) * ruins.length)],
        n = set.words.ruins[q.id];
      return cap(
        `${n} is ${ago(D(a, q))} to the ${where(a, q)}. ${D(a, q) < 350 ? 'This house was part of it.' : ['Nobody goes there on purpose.', 'People have been taking it home a stone at a time.', 'I was told not to, so I went. It is only stones.', 'There is writing on it. Most of it is rude.'][Math.floor(h(13, 1) * 4)]}`,
      );
    }
    const q = places[Math.floor(h(12, 3) * places.length)];
    if (q === a) return null;
    const f = w.s.places[q.id].folk;
    return f
      ? `${q.name} is ${ago(D(a, q))} to the ${where(a, q)}. ${w.def(f).kin === 'machine' ? 'They are not alive, there. They are polite about it.' : w.def(f).kin === 'old' ? 'Do not. They have been there since before the roads, and they want to be left alone.' : w.def(f).wants.creed ? 'If they ask you to sit down and listen, you have somewhere to be.' : `That is ${w.def(f).name}.`}`
      : `Nobody lives at ${q.name}. ${cap(where(a, q))}, if you want to look.`;
  };
  cache.set(key, o);
  return o;
}
const ours = new Map(),
  mine = (i, j) => {
    const k = i + ',' + j;
    let v = ours.get(k);
    if (v === undefined) {
      if (ours.size > 4000) ours.clear();
      ours.set(k, (v = holds('ashlar', i * SIZE, j * SIZE, SIZE)));
    }
    return v;
  };
export { mine };
export const realmsNear = (x, z, r) => {
  const l = [];
  for (let i = Math.floor((x - r) / SIZE); i <= Math.floor((x + r) / SIZE); i++)
    for (let j = Math.floor((z - r) / SIZE); j <= Math.floor((z + r) / SIZE); j++)
      if (mine(i, j)) l.push(realm(i, j));
  return l;
};
