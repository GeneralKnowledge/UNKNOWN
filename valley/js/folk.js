// Who lives in the valley and how it is laid out for them: the setting that base/world.js runs on. The names are starting points.
// Nobody here built the old stones, and nobody knows who did.
import { middle, river, half, sample, lived } from './land.js';
import { hash } from 'base/random.js';
import { layOut } from 'base/homes.js';
const E = (z, d = 0) => [river(z) + half(z) + d, z],
  W = (z, d = 0) => [river(z) - half(z) - d, z],
  road = (f, z0, z1, d, n = Math.ceil(Math.abs(z1 - z0) / 28)) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n,
        z = z0 + (z1 - z0) * t;
      return f(z, typeof d === 'function' ? d(t) : d);
    });
export const FORD = -225;
const at = {
  mouth: E(980, 70),
  oxlow: E(120, 95),
  bridgeend: W(372, 62),
  cinder: W(-395, 80),
  underbough: W(-845, 62),
  stair: E(-715, 88),
  bridge: E(318, 22),
  far: W(318, 22),
  ford: E(FORD, 20),
  fordfar: W(FORD, 20),
};
export const spots = at;
export const setting = {
  mouth: 'mouth',
  most: 50,
  words: {
    roads: { bridge: 'the bridge', ford: 'the ford' },
    ruins: {
      head: 'the great face by the river',
      aqueduct: 'the foot of the high arches',
      temple: 'the temple in the tree',
      round: 'the ring in the wood',
      gate: 'the old gate',
    },
    stones: [
      'The old stones? They were here before anyone. Nobody asks.',
      'My mother said the rings were wells. My father said doors. Neither of them looked very hard.',
      'I do not go up to the great face after dark. There is no reason. I just do not.',
      'Somebody built all that, and then there was nobody. That is all anyone can tell you.',
    ],
  },
  names: [
    [
      'As',
      'Bre',
      'Cael',
      'Do',
      'Ed',
      'Fen',
      'Ga',
      'Hal',
      'Is',
      'Jor',
      'Ka',
      'Lin',
      'Mer',
      'Nim',
      'Or',
      'Pell',
      'Ro',
      'Sa',
      'Tam',
      'Ur',
      'Ves',
      'Wil',
      'Yar',
      'Zel',
    ],
    ['a', 'an', 'en', 'eth', 'in', 'is', 'mund', 'na', 'or', 'ra', 'ric', 'rin', 'sa', 'ta', 'wen', 'wick'],
  ],
  folks: {
    freeholds: {
      name: 'the Freeholds',
      dye: 0,
      first: [
        'Morning. You are not from here.',
        'If you are selling, see whoever is by the store.',
        'Mind the rows.',
      ],
      chooses: 'esteem',
      wants: { free: 1, rule: 0.1 },
      regard: { compact: -0.05, covenant: 0.1 },
    }, // to be left alone, and to sell to anyone
    compact: {
      name: 'the Iron Compact',
      dye: 1,
      first: [
        'State your business. No? Then walk on the left.',
        'Keep to the road.',
        'You have no cart. Good. No toll on feet.',
      ],
      arms: 0.8,
      chooses: 'strength',
      wants: { rule: 1 },
      regard: { freeholds: 0.05, covenant: -0.1 },
    }, // roads that are kept and tolls that are paid
    covenant: {
      name: 'the Verdant Covenant',
      dye: 2,
      first: [
        'Go softly. Things are nesting.',
        'You came through the wood? Then you did it no harm, I hope.',
        'Sit, if you are tired. Leave it as you find it.',
      ],
      hoods: true,
      chooses: 'age',
      wants: { wood: 1, rule: 0.15, free: 0.2 },
      regard: { compact: -0.15, freeholds: 0.1 },
    }, // woods left standing, old stones left alone
  },
  places: {
    mouth: { name: 'the lower valley', at: at.mouth },
    oxlow: {
      name: 'Oxlow',
      at: at.oxlow,
      folk: 'freeholds',
      people: 16,
      soil: 1,
      woods: 0.6,
      herbs: 0.4,
      fields: 11,
      room: 22,
    },
    cinder: {
      name: 'Cinder',
      at: at.cinder,
      folk: 'compact',
      people: 14,
      soil: 0.32,
      woods: 0.9,
      herbs: 0.3,
      fields: 5,
      room: 20,
      forge: 1,
    },
    underbough: {
      name: 'Underbough',
      at: at.underbough,
      folk: 'covenant',
      people: 12,
      soil: 0.42,
      woods: 1,
      herbs: 1,
      fields: 5,
      room: 18,
      forge: 0.2,
    },
    bridgeend: {
      name: 'Bridge End',
      at: at.bridgeend,
      soil: 0.8,
      woods: 0.7,
      herbs: 0.5,
      fields: 6,
      room: 14,
      crossing: true,
      forge: 0.4,
    },
    stair: {
      name: 'the Stair',
      at: at.stair,
      soil: 0.6,
      woods: 0.9,
      herbs: 0.8,
      fields: 4,
      room: 12,
      forge: 0.4,
    },
  },
  roads: [
    {
      id: 'low',
      a: 'mouth',
      b: 'bridge',
      way: [at.mouth, ...road(E, 940, 345, t => 70 - 38 * t), at.bridge],
    },
    {
      id: 'meadow',
      a: 'bridge',
      b: 'oxlow',
      way: [at.bridge, ...road(E, 295, 150, t => 26 + 50 * t), at.oxlow],
    },
    {
      id: 'bridge',
      a: 'bridge',
      b: 'far',
      near: 'bridge',
      crossing: 'bridge',
      gate: E(318, 14),
      way: [at.bridge, E(318, 6), [river(318), 318], W(318, 6), at.far],
    },
    { id: 'end', a: 'far', b: 'bridgeend', way: [at.far, W(345, 40), at.bridgeend] },
    {
      id: 'west',
      a: 'far',
      b: 'fordfar',
      way: [at.far, ...road(W, 290, FORD + 25, t => 26 + 22 * Math.sin(Math.PI * t)), at.fordfar],
    },
    {
      id: 'east',
      a: 'oxlow',
      b: 'ford',
      way: [at.oxlow, ...road(E, 90, FORD + 25, t => 80 - 58 * t), at.ford],
    },
    {
      id: 'ford',
      a: 'ford',
      b: 'fordfar',
      near: 'ford',
      crossing: 'ford',
      weak: 0,
      rough: 6,
      gate: E(FORD, 10),
      way: [at.ford, [river(FORD), FORD], at.fordfar],
    },
    {
      id: 'works',
      a: 'fordfar',
      b: 'cinder',
      way: [at.fordfar, ...road(W, FORD - 25, -370, t => 24 + 46 * t), at.cinder],
    },
    {
      id: 'high',
      a: 'cinder',
      b: 'underbough',
      way: [at.cinder, ...road(W, -430, -815, t => 70 - 14 * t), at.underbough],
    },
    {
      id: 'stairway',
      a: 'ford',
      b: 'stair',
      way: [at.ford, ...road(E, FORD - 25, -685, t => 24 + 58 * t), at.stair],
    },
  ],
  ruins: {
    head: { at: [river(-610) + 74, -610], iron: 45 },
    aqueduct: { at: [middle(20) - 160, 20], iron: 70 },
    temple: { at: [middle(-270) - 215, -270], iron: 130 },
    round: { at: [middle(-800) - 150, -800], iron: 60 },
    gate: { at: [middle(560) + 150, 560], iron: 60 },
  },
};
// The ground they live on. side: which way is away from the river. Fields lie on that side, behind the houses.
const segs = new Map();
for (const r of setting.roads)
  if (!r.crossing)
    for (let i = 1; i < r.way.length; i++) {
      const [a, b] = [r.way[i - 1], r.way[i]];
      for (
        let k = Math.floor((Math.min(a[1], b[1]) - 8) / 16);
        k <= Math.floor((Math.max(a[1], b[1]) + 8) / 16);
        k++
      ) {
        if (!segs.has(k)) segs.set(k, []);
        segs
          .get(k)
          .push([a[0], a[1], b[0] - a[0], b[1] - a[1], 1 / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1)]);
      }
    }
lived.road = (x, z) => {
  const l = segs.get(Math.floor(z / 16));
  let best = 99;
  if (l)
    for (const [ax, az, vx, vz, o] of l) {
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) * o)),
        d = Math.hypot(x - ax - vx * t, z - az - vz * t);
      if (d < best) best = d;
    }
  return best;
};
export const homes = Object.entries(setting.places)
  .filter(([id]) => id !== setting.mouth)
  .map(([id, P]) => {
    const [x, z] = P.at,
      side = Math.sign(x - river(z)),
      n = Math.ceil(P.fields / 3),
      fields = Array.from({ length: n }, (_, i) => {
        const yaw = (hash(i, id.length, 801) - 0.5) * 0.25;
        return {
          x: side * (45 + 5 * hash(i, id.length, 802)),
          z: (i - (n - 1) / 2) * 31,
          yaw,
          c: Math.cos(yaw),
          s: Math.sin(yaw),
          w: 14 + 3 * hash(i, id.length, 803),
          d: 12.5,
          used: false,
        };
      });
    return { id, x, z, y: sample(x, z), side, pad: 44, soft: 34, wild: 1, fields };
  });
for (const h of homes) layOut(h, lived.road);
lived.homes.push(...homes);
lived.ford = FORD;
