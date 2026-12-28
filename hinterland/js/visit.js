// Places to go to, the views that are timed and looked at, and what the test that plays by itself goes through. Most of the places are
// each land's own; what is added here is what lies between them.
import { HOME, builtNear } from 'desert/js/world.js';
import { stops as ergStops } from 'desert/js/visit.js';
import { stops as realmStops } from 'ashlar/js/visit.js';
import { stops as shireStops } from 'weald/js/visit.js';
import { realm, SIZE as REALM } from 'ashlar/js/realm.js';
import { shire, SIZE as SHIRE } from 'weald/js/shire.js';
import { sites, river, middle, SIDE } from 'valley/js/land.js';
import { setting, homes as villages } from 'valley/js/folk.js';
import { mouth, head } from 'valley/js/hollow.js';
import { LAKE, RING, AT, shares, ERG, ASHLAR, WEALD } from './lands.js';
import { FORK, sample, out } from './map.js';
import { loneNear } from './lone.js';

const facing = (x, z, tx, tz, pitch = 0.02) => ({ x, z, yaw: Math.atan2(x - tx, z - tz), pitch });
export const START = () => facing(FORK[0] + 6, FORK[1] + 34, LAKE.x - 20, LAKE.z - 260, 0.05);
const site =
  (id, a, b, turn = 0, pitch = 0.08) =>
  () => {
    const s = sites.find(q => q.id === id),
      c = Math.cos(s.yaw),
      q = Math.sin(s.yaw);
    return { x: s.x + a * c + b * q, z: s.z - a * q + b * c, yaw: s.yaw + Math.PI + turn, pitch };
  };
// Where one land gives way to another, going from a to b: just before the middle of the border.
const border = (a, b, one, other) => () => {
  let best = 0,
    d = 9;
  for (let k = 0; k <= 400; k++) {
    const x = a[0] + ((b[0] - a[0]) * k) / 400,
      z = a[1] + ((b[1] - a[1]) * k) / 400,
      w = shares(x, z),
      e = Math.abs(w[one] - w[other]) + Math.abs(1 - w[one] - w[other]);
    if (e < d) {
      d = e;
      best = k / 400;
    }
  }
  const q = Math.max(0, best - 0.004);
  return facing(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, ...b);
};
// In front of somebody's door, or beside it: the first who lives alone of that kind that suits. a: from which side, d: how far off.
const lone =
  (kind, fits, a, d, pitch = 0) =>
  () => {
    const l = loneNear(-1500, 3200, 6500).filter(o => o.kind === kind && fits(o)),
      o = l[0] ?? loneNear(0, 2200, 9000).find(o => o.kind === kind),
      b = o.yaw + a;
    return facing(o.x - Math.sin(b) * d, o.z - Math.cos(b) * d, o.x, o.z, pitch);
  };
export function stops({ st, deer, meeting, sands, woods, cities, roads, errands, cult }) {
  const cart = () => {
      roads.advance();
      const l = roads.trade.s.parties
        .filter(p => p.kind === 'cart' && p.legs && !p.camp && !p.fight)
        .map(p => [p, roads.trade.where(p, roads.trade.day)])
        .sort((a, b) => Math.hypot(a[1].x - st.x, a[1].z - st.z) - Math.hypot(b[1].x - st.x, b[1].z - st.z));
      if (!l.length) return START();
      const { x, z, yaw } = l[0][1];
      return {
        x: x - Math.sin(yaw) * 12 + 3,
        z: z - Math.cos(yaw) * 12,
        yaw: Math.atan2(3 - Math.sin(yaw) * 12, -Math.cos(yaw) * 12),
        pitch: 0,
      };
    },
    lair = () => {
      const g = [...roads.trade.s.gangs].sort(
        (a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z),
      )[0];
      return g ? facing(g.x + 30, g.z + 24, g.x, g.z) : START();
    };
  const home = builtNear(...HOME, 10, 10)[0],
    R = realm(AT.ashlar[0] / REALM, AT.ashlar[1] / REALM),
    S = shire(AT.weald[0] / SHIRE, AT.weald[1] / SHIRE),
    inTemple = () => ({ x: HOME[0] + 27, z: HOME[1], y: home.y + 14, yaw: Math.PI / 2, pitch: 0.02 }),
    by = { x: mouth.x + 1, z: mouth.z - 10, yaw: Math.PI * 1.02, pitch: 0.06 };
  const all = [
    [
      'lakes',
      'where the lands meet',
      [
        ['The lake, where the roads part', START],
        ["A fisherman's hut", lone('fish', o => o.lake.id === 'lake', 2.4, 15)],
        ['The storm circle', () => facing(RING.x - 74, RING.z - 22, RING.x, RING.z, 0.16)],
        [
          'The storm circle, in the middle',
          () => facing(RING.x - 1.5, RING.z, RING.x + 20, RING.z + 3, 0.14),
        ],
        ['Forest into sand', border([-1200, 5200], [1500, 5200], WEALD, ASHLAR)],
        ['Towns into the old desert', border([6400, 4600], [6400, 1800], ASHLAR, ERG)],
        [
          'The mountains, from the forest',
          () => {
            for (let k = 0; k < 4000; k++) {
              const a = k * 2.4,
                r = 17 * Math.sqrt(k),
                x = -3300 + Math.cos(a) * r,
                z = 600 + Math.sin(a) * r,
                open = q => {
                  sample(x + 0.98 * q, z - 0.12 * q);
                  return out.hue < 0.35;
                };
              if ([0, 25, 50, 75, 100, 130, 160].every(open)) return facing(x, z, 0, 200, 0.12);
            }
            return facing(-3300, 600, 0, 200, 0.12);
          },
        ],
        ['The mountains, from the sand', () => facing(5200, 1200, 0, -400, 0.08)],
      ],
    ],
    [
      'cities',
      'the cities, and the roads between',
      [
        ...cities.flatMap(c =>
          [
            [`${c.title}, before the gate`, 'gate'],
            [`${c.title}, the market`, 'market'],
            [`${c.title}, before the ruler`, 'seat'],
            [`${c.title}, the armoury`, 'armoury'],
          ].map(([n, k]) => [n, () => c.front(k)]),
        ),
        ['Where somebody needs help', () => errands.go() ?? START()],
        ...[
          ['The lost caravan: its owner', 'merchant'],
          ['The lost caravan: the captain', 'captain'],
          ['The lost caravan: somebody with a cough', 'bandit'],
          ['The lost caravan: somebody with a boot', 'agent'],
          ['The lost caravan: the broken cart', 'wreck'],
        ].map(([n, k]) => [n, () => errands.go('caravan', k)]),
        ['A cart on the road', cart],
        ['Where a gang lives', lair],
      ],
    ],
    [
      'vale',
      'the valley',
      [
        [
          'The gate',
          () => ({ x: sites[0].x - 3, z: sites[0].z - 8, y: sites[0].y + 0.4, yaw: 0.25, pitch: 0.03 }),
        ],
        ['The bridge', () => ({ x: river(352) + 44, z: 364, yaw: 0.95, pitch: 0.02 })],
        ['The high fall', () => ({ x: SIDE.x + 78, z: SIDE.z - 22, yaw: 1.85, pitch: 0.22 })],
        ['Under the aqueduct', () => ({ x: middle(20) - 60, z: 150, yaw: -0.1, pitch: 0.14 })],
        ['The seat above the valley', site('seat', 0, -5, Math.PI, 0)],
        ['The temple in the tree', site('temple', 8, -62, 0.08, 0.14)],
        ['The face by the river', site('head', 5, -28, 0.1)],
        ['The ring in the wood', site('round', 4, -30)],
        ...villages.map(h => [
          setting.places[h.id].name.replace('the S', 'The S'),
          () => ({ x: h.x - h.side * 26, z: h.z + 30, yaw: h.side > 0 ? -0.72 : 0.72, pitch: 0 }),
        ]),
        ['The great fall', () => ({ x: river(-1085) - 34, z: -1085, yaw: 0, pitch: 0.18 })],
        ['Secret: behind the water', () => by],
        ['Secret: what is inside', () => ({ inside: 0, z: 9, from: by })],
        ['Secret: where it comes out', () => ({ x: head.x + 5, z: head.z + 3, yaw: -1.35, pitch: -0.12 })],
      ],
    ],
    [
      'wood',
      'the forest',
      [
        ...shireStops(S),
        ...cult.stops([S.X + SHIRE / 2, S.Z + SHIRE / 2]),
        ['A lake in the forest', lone('fish', o => o.lake.id !== 'lake', 2.4, 15)],
        ["A hunter's cabin", lone('hunt', o => o.trail, 0.5, 11, -0.04)],
        ['Where there are deer', () => deer({ x: S.X + SHIRE / 2, z: S.Z + SHIRE / 2, yaw: 0, pitch: 0 })],
        [
          'Where two bands are about to meet',
          () => meeting(woods, { x: S.X + SHIRE / 2, z: S.Z + SHIRE / 2, yaw: 0, pitch: 0 }),
        ],
      ],
    ],
    [
      'towns',
      'the desert with towns',
      [
        ...realmStops(R),
        [
          'Where two bands are about to meet',
          () => meeting(sands, { x: R.X + REALM / 2, z: R.Z + REALM / 2, yaw: 0, pitch: 0 }),
        ],
      ],
    ],
    [
      'old',
      'the old desert',
      ergStops.map(([n, f]) => [n, () => ({ night: st.night, ...(f(st) ?? inTemple()) })]),
    ],
  ];
  return all.map(([id, label, list]) => ({ id, label, list }));
}
const listed = (places, land) => places.find(p => p.id === land).list,
  find = (places, land, name) => listed(places, land).find(s => s[0].includes(name))[1];
const LAKES = 'lakes',
  CITY = 'cities',
  VALE = 'vale',
  WOOD = 'wood',
  TOWNS = 'towns',
  OLD = 'old';

export function scenes({ st, body, skies, weather, visit, crowd, update, settle, places }) {
  const scene = (name, land, n, T, { sky = 'fair', storm, ahead = 0 } = {}) => ({
    name,
    set() {
      skies.set(sky);
      skies.jump();
      weather.clear();
      weather.next = 1e9;
      st.night = null;
      st.T = Math.floor(st.T) + T;
      visit(find(places, land, n)());
      this.p = { x: st.x, y: st.y, z: st.z, yaw: st.yaw, pitch: st.pitch };
      if (storm) {
        weather.start(storm, true);
        for (let i = 0; i < ahead * 10; i++) {
          update(0.1);
          Object.assign(st, this.p);
        }
        settle(true);
      }
    },
    each() {
      Object.assign(st, this.p);
      body.vx = body.vz = 0;
    },
    end() {
      weather.clear();
      crowd.clear();
    },
  });
  return [
    scene('By the lake', LAKES, 'lake', 0.12),
    scene('Forest into sand', LAKES, 'Forest', 0.2),
    scene('The storm circle', LAKES, 'storm circle', 0.2),
    scene('Before the gate of Meridian', CITY, 'Meridian, before the gate', 0.2),
    scene('The market of Meridian', CITY, 'Meridian, the market', 0.2),
    scene('The market of Hartholm', CITY, 'Hartholm, the market', 0.75),
    scene('Under the aqueduct', VALE, 'aqueduct', 0.16),
    scene('The great fall', VALE, 'great fall', 0.14),
    scene('Rain in the valley', VALE, 'aqueduct', 0.25, { sky: 'rain' }),
    scene('Deep in the forest', WOOD, 'Deep', 0.14),
    scene('A clearing at night', WOOD, ', a clearing', 0.72),
    scene('A town by day', TOWNS, listed(places, TOWNS)[0][0], 0.15),
    scene(
      'The great ring',
      TOWNS,
      listed(places, TOWNS).some(s => s[0] === 'The great ring') ? 'The great ring' : 'On the road',
      0.2,
    ),
    scene('The broken ring', OLD, 'broken ring', 0.2),
    scene('Inside the temple', OLD, 'Inside', 0.2),
    scene('A dust storm', OLD, 'The blades', 0.3, { storm: 'wall', ahead: 90 }),
  ];
}
export function tour(g) {
  const { st, visit, skies, view, pass, crowd, fight, one, hands, woods, update, weather, old, places } = g,
    at = (T, sky = 'fair') => {
      st.T = Math.floor(st.T) + T;
      st.night = null;
      skies.set(sky);
      skies.jump();
    };
  const to = (land, n) => {
      const p = find(places, land, n)();
      if (p) visit(p);
    },
    go = (land, n, T = 0.14, more = {}) => ({
      name: n,
      seconds: 6,
      cover: n.startsWith('Secret'),
      set() {
        at(T, more.sky);
        to(land, n);
      },
      ...more,
    }),
    all = (land, not = []) =>
      listed(places, land)
        .filter(
          ([n]) =>
            !n.startsWith('Where two') && !n.startsWith('Where there') && !not.some(q => n.includes(q)),
        )
        .map(([n]) => go(land, n));
  const beside = () => {
    const o = crowd.list
      .filter(q => !q.dead && q.world.age(q.p) > 18 && !q.party)
      .sort((a, b) => a.d - b.d)[0];
    if (o) visit({ x: o.x + 1.6, z: o.z + 0.6, yaw: Math.atan2(1.6, 0.6), pitch: -0.05 });
  };
  const brawl = (name, land, n) => ({
    name,
    go: 'stay',
    seconds: 9,
    set() {
      at(0.22);
      to(land, n);
      st.sword = land === TOWNS ? 2 : 1;
      beside();
      this.t = 0;
    },
    each(dt) {
      st.hp = 1;
      if ((this.t -= dt) < 0) {
        this.t = 0.9;
        const o = crowd.list
          .filter(q => !q.dead)
          .sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z))[0];
        if (o) st.yaw = one.yaw = Math.atan2(st.x - o.x, st.z - o.z);
        fight.strike();
      }
    },
    end() {
      st.sword = 0;
      crowd.clear();
    },
  });
  const storm = ([name, kind, ahead, T = 0.25]) => ({
    name,
    seconds: 6.5,
    flash: kind === 'thunder' || kind === 'tornado',
    set() {
      at(T);
      to(OLD, 'The blades');
      const { x, z } = st;
      weather.start(kind, true);
      for (let i = 0; i < ahead * 10; i++) {
        update(0.1);
        st.x = x;
        st.z = z;
      }
    },
    end: () => weather.clear(),
  });
  const across = (name, a, b, seconds = 20) => ({
      name,
      go: 'jog',
      seconds,
      set() {
        at(0.2);
        visit(facing(...a, ...b));
      },
    }),
    far = (name, who, d) => ({
      name,
      go: 'stay',
      set() {
        at(0.2);
        to(OLD, 'The blades');
        old[who].start(st, d);
        for (let i = 0; i < 160; i++) update(0.1);
      },
      end: () => old[who].stop(),
    });
  // Into the room behind a doorway in the old desert, facing in.
  const deep = (name, place, gate = 0) => ({
    name,
    seconds: 7,
    set() {
      at(0.2);
      to(OLD, place);
      const e = [...old.live.values()]
          .sort((a, b) => Math.hypot(a.d.x - st.x, a.d.z - st.z) - Math.hypot(b.d.x - st.x, b.d.z - st.z))
          .find(e => e.gates?.length),
        q = e.gates[gate];
      q.y = e.d.y;
      old.goIn(e.d, q, 0);
      st.yaw = one.yaw = Math.PI;
      one.lastYaw = undefined;
    },
  });
  const above = (name, x, z, h, yaw, pitch, more = {}) => ({
    name,
    go: 'jog',
    seconds: 10,
    ...more,
    set() {
      at(0.16);
      g.soar(x, z, h, yaw, pitch);
    },
    end: () => g.land(),
  });
  const map = {
    name: 'The map, from close by to the whole world',
    go: 'stay',
    seconds: 14,
    set() {
      at(0.16);
      to(LAKES, 'lake');
      const { chart } = g;
      chart.el.hidden = false;
      chart.start();
      chart.look(st.x, st.z, 2);
      this.t = 0;
    },
    each(dt) {
      const was = Math.floor(this.t);
      this.t += dt;
      if (Math.floor(this.t) > was && was % 2) g.chart.zoom(2.6);
    },
    end() {
      g.chart.stop();
      g.chart.el.hidden = true;
    },
  };
  return [
    go(LAKES, 'The lake, where the roads part'),
    {
      name: "Through the traveller's eyes",
      set() {
        at(0.3);
        to(LAKES, 'lake');
        view(true);
      },
      end: () => view(false),
    },
    {
      name: 'Running from the forest into the sand',
      go: 'jog',
      seconds: 22,
      set() {
        at(0.16);
        to(LAKES, 'Forest into sand');
      },
    },
    {
      name: 'Running from the towns into the old desert',
      go: 'jog',
      seconds: 18,
      set() {
        at(0.2);
        to(LAKES, 'Towns into');
      },
    },
    ...all(LAKES, ['lake', ' into ', 'storm circle']),
    go(LAKES, 'The storm circle', 0.2, { flash: true, seconds: 10 }),
    {
      name: 'Running into the storm circle',
      go: 'jog',
      flash: true,
      seconds: 14,
      set() {
        at(0.25);
        to(LAKES, 'storm circle');
      },
    },
    go(LAKES, 'storm circle, in the middle', 0.8, {
      name: 'The storm circle at night, from the middle',
      go: 'stay',
      flash: true,
      seconds: 14,
    }),
    across('Running down the road out of the valley', [river(1500) + 90, 1480], [river(1800) + 90, 1800]),
    ...all(CITY),
    go(CITY, 'Meridian, the market', 0.75, { name: 'The market of Meridian at night' }),
    go(CITY, 'Hartholm, before the gate', 0.75, { name: 'Hartholm at night' }),
    ...all(VALE),
    ...all(WOOD),
    ...all(TOWNS),
    ...all(OLD, ['far away']),
    deep('Inside the vault', 'The vault'),
    deep('Inside the needle', 'The needle'),
    {
      name: 'Deer',
      go: 'stay',
      seconds: 9,
      set() {
        at(0.12);
        to(WOOD, 'deer');
      },
    },
    {
      name: 'Wolves',
      go: 'stay',
      seconds: 12,
      set() {
        at(0.8);
        to(WOOD, 'Deep');
        woods.beasts.packIn = -1;
        for (let i = 0; i < 60; i++) update(0.1);
      },
    },
    {
      name: 'Two bands meet in the forest',
      go: 'stay',
      seconds: 35,
      set() {
        at(0.14);
        to(WOOD, 'two bands');
      },
    },
    {
      name: 'Two bands meet in the sand',
      go: 'stay',
      seconds: 35,
      set() {
        at(0.14);
        to(TOWNS, 'two bands');
      },
    },
    {
      name: 'Talking to somebody',
      go: 'stay',
      seconds: 7,
      set() {
        at(0.2);
        to(TOWNS, listed(places, TOWNS)[0][0]);
        beside();
      },
    },
    brawl('A fight in a village', VALE, listed(places, VALE)[8][0]),
    brawl('A fight in a clearing', WOOD, ', a clearing'),
    {
      name: 'Felling a tree',
      go: 'stay',
      seconds: 9,
      set() {
        at(0.2);
        to(WOOD, 'Deep');
        const e = g.grove
          .around(st.x, st.z, 16)
          .sort((a, b) => Math.hypot(a.d.x - st.x, a.d.z - st.z) - Math.hypot(b.d.x - st.x, b.d.z - st.z))[0];
        if (!e) return;
        visit({ x: e.d.x, z: e.d.z + 1.7, yaw: 0, pitch: 0 });
        Object.assign(st, { x: e.d.x, z: e.d.z + 1.7, yaw: 0, sword: 2 });
        one.yaw = 0;
        this.t = 0;
      },
      each(dt) {
        if ((this.t -= dt) < 0) {
          this.t = 0.8;
          fight.strike();
        }
      },
    },
    {
      name: 'A fire at night, and wolves round it',
      go: 'stay',
      seconds: 14,
      set() {
        at(0.8);
        to(WOOD, 'Deep');
        st.bag.wood = 3;
        g.craft.plans()[0].act();
        woods.beasts.packIn = -1;
        for (let i = 0; i < 80; i++) update(0.1);
      },
    },
    {
      name: 'Wolves, and no fire',
      go: 'stay',
      seconds: 12,
      set() {
        at(0.8);
        to(WOOD, 'Deep');
        for (const o of Object.values(g.ledger.s.made)) if (o.kind === 'fire') g.ledger.raze(o.id);
        woods.beasts.packIn = -1;
        for (let i = 0; i < 420; i++) update(0.1);
      },
      each() {
        st.hp = 1;
      },
    },
    {
      name: 'Robbing a cart',
      go: 'stay',
      seconds: 10,
      set() {
        at(0.2);
        to(CITY, 'A cart');
        st.sword = 2;
        this.t = 0;
      },
      each(dt) {
        st.hp = 1;
        if ((this.t -= dt) < 0) {
          this.t = 0.8;
          const o = crowd.list
            .filter(q => !q.dead && q.net)
            .sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z))[0];
          if (o) st.yaw = one.yaw = Math.atan2(st.x - o.x, st.z - o.z);
          fight.strike();
        }
      },
      end() {
        crowd.clear();
      },
    },
    go(LAKES, 'The lake, where the roads part', 0.605, { name: 'Sunset by the lake' }),
    go(LAKES, 'The lake, where the roads part', 0.8, { name: 'Night by the lake' }),
    go(VALE, 'The bridge', 0.02, { name: 'Sunrise in mist', sky: 'misty' }),
    go(VALE, 'Under the aqueduct', 0.25, { name: 'Rain in the valley', sky: 'rain' }),
    go(LAKES, 'The lake, where the roads part', 0.3, {
      name: 'A thunderstorm by the lake',
      sky: 'storm',
      flash: true,
      seconds: 12,
    }),
    go(TOWNS, listed(places, TOWNS)[0][0], 0.3, {
      name: 'A thunderstorm over the sand',
      sky: 'storm',
      flash: true,
      seconds: 9,
    }),
    go(WOOD, 'Deep', 0.8, { name: 'The flaming axe in the dark' }),
    go(WOOD, 'Deep', 0.8, {
      name: 'A thunderstorm in the forest at night',
      sky: 'storm',
      flash: true,
      seconds: 9,
    }),
    go(WOOD, 'Deep', 0.3, { name: 'Rain under the trees', sky: 'rain' }),
    go(WOOD, ', a clearing', 0.68, { name: 'Round the fire at night' }),
    map,
    above('Flying low over the forest', -2600, 4200, 60, 0.6, -0.3),
    above('Flying over the storm circle', RING.x, RING.z, 420, 0.5, -0.5, { flash: true }),
    above('Flying over the lake', LAKE.x, LAKE.z, 260, 0.3, -0.4),
    above('Flying over the towns', 4600, 4600, 220, 0.8, -0.4),
    above('Flying high over the mountains', 0, 600, 1600, 0.4, -0.5),
    above('As high as one can go', 1500, 2500, 7500, 0.2, -0.7),
    above('Coming down from high up', -1500, 3500, 3000, 2.4, -0.5, {
      go: 'stay',
      seconds: 12,
      each: dt => {
        st.y -= g.flight.lift * 0.45 * dt;
      },
    }),
    ...[
      ['A dust storm', 'wall', 90, 0.3],
      ['A tornado', 'tornado', 35],
      ['Lightning', 'thunder', 30],
      ['An eclipse', 'eclipse', 28],
      ['Aurora', 'aurora', 45, 0.86],
    ].map(storm),
    far('Something far off', 'strider', 2400),
    far('Something that sits up', 'riser', 3000),
    {
      name: 'The valley, six years later',
      set() {
        pass(576);
        at(0.15);
        to(VALE, listed(places, VALE)[8][0]);
      },
    },
    {
      name: 'Far from anywhere',
      seconds: 8,
      go: 'jog',
      set() {
        at(0.2);
        visit({ x: -41000, z: 27000, yaw: 0.4, pitch: 0 });
      },
    },
    {
      name: 'Resting while a day goes by',
      go: 'stay',
      seconds: 9,
      set() {
        at(0.45);
        to(LAKES, 'lake');
        hands().resting = true;
      },
      end() {
        hands().resting = false;
      },
    },
  ];
}
