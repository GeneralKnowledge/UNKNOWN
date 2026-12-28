// Hinterland: every land there is so far, on one map that can be walked across. What every game shares is in base/. The lands are the
// four games' own (desert/, ashlar/, valley/, weald/); this file is the one traveller, the one sky and the one day they all share.
import { Vector2 } from 'base/vendor/three.module.min.js';
import { Stage, TOUCH } from 'base/stage.js';
import { Shell } from 'base/shell.js';
import { Walker } from 'base/walker.js';
import { Prints } from 'base/prints.js';
import { Scatter } from 'base/scatter.js';
import { Sound } from 'base/sound.js';
import { Traveller } from 'base/traveller.js';
import { Follow } from 'base/follow.js';
import { gait, PACE } from 'base/gait.js';
import { FRAG } from 'base/glsl.js';
import { WIND } from 'base/dunes.js';
import { Ways } from 'base/ways.js';
import { greenery } from 'base/plants.js';
import { Quality } from 'base/quality.js';
import { Bench, show } from 'base/bench.js';
import { Tour } from 'base/tour.js';
import { YEAR } from 'base/world.js';
import { Moves } from 'base/moves.js';
import { Fight } from 'base/fight.js';
import { GEAR, WEAR } from 'base/crowd.js';
import { smooth } from 'base/random.js';
import { shares, reach, most, ERG, ASHLAR, VERDURE, WEALD, LAKE, RING, CITIES } from './lands.js';
import { sample, out, clock as dunes, water, linkWays, home } from './map.js';
import { ground as cover } from './shade.js';
import { forest, growing } from './grows.js';
import { Air } from './air.js';
import { OldDesert } from './old-desert.js';
import { Sands, Valley, Forest, level, HISTORY, DAY } from './peoples.js';
import { builtNear } from 'desert/js/world.js';
import { waysNear } from 'ashlar/js/land.js';
import { realmsNear, realm, mine as realmAt, SIZE as REALM } from 'ashlar/js/realm.js';
import { shiresNear, shire, mine as shireAt, SIZE as SHIRE } from 'weald/js/shire.js';
import { Flight, Signs } from 'base/fly.js';
import { Chart } from 'base/chart.js';
import * as atlas from './atlas.js';
import { City } from './city.js';
import { POWERS } from './powers.js';
import { Standing } from 'base/standing.js';
import { Cult } from './hollow/cult.js';
import { bearing } from 'base/world.js';
import { RANKS } from 'base/trade.js';
import { Ledger } from 'base/ledger.js';
import { Leaf } from 'base/leaf.js';
import { told } from './told.js';
import { Errands } from './errands.js';
import { Craft } from './craft.js';
import { Wayfarers } from './wayfarers.js';
import { StormRing } from 'base/stormring.js';
import { Outskirts, nobody } from './outskirts.js';
import { START, stops, scenes, tour } from './visit.js';
import { Friends } from './friends.js';

const wrap = a => a - 6.2831853 * Math.round(a / 6.2831853);
const st = {
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0.04,
  T: 0.09,
  walked: 0,
  played: 0,
  era: 0,
  seed: 1,
  first: false,
  back: 6.5,
  high: 0,
  hp: 1,
  sword: 2,
  axe: 1,
  wear: 0,
  cult: false,
  fame: {},
  evil: 0,
  cityDead: {},
  bag: { food: 0, wood: 0, coin: 0 },
  book: {},
  task: null,
  blade: null,
  coat: null,
  night: null,
  alone: 0,
  far: 0,
  seen: {},
  stir: {},
  open: {},
  taken: { ashlar: {}, weald: {} },
}; // alone, far: how long and how far somebody has walked in the old desert
const stage = new Stage(document.getElementById('view'), {
    sample,
    out,
    wind: WIND,
    land: cover,
    tall: 1500,
    torch: true,
    dust: [0.5, 0.55, 0.58],
    haze: 0.009,
    gain: 1.8,
    moss: 'mixed',
    uniforms: {
      uPave: { value: CITIES.map(() => new Vector2()) },
      ...Ways.uniforms(),
      ...greenery({ snow: 900 }),
    },
  }),
  { eye, U, sky } = stage;
U.uBreeze.value.set(WIND[0], WIND[1], 0.5, 0);
stage.before.push(() => CITIES.forEach((c, i) => U.uPave.value[i].set(c.x - eye.x, c.z - eye.z)));
const sound = new Sound(),
  body = new Walker(st),
  prints = new Prints(stage),
  scatter = Object.assign(new Scatter(stage, sample, out), {
    bare: (x, z) => CITIES.some(c => Math.hypot(c.x - x, c.z - z) < 268),
  }),
  plants = growing(stage),
  FAR = TOUCH ? [1500, 620] : [1900, 900],
  grove = forest(stage, FAR[0]);
const lanes = (x, z, r) => {
    const w = shares(x, z),
      l = linkWays(x, z, r);
    return w[ERG] > 0.99 || w[VERDURE] > 0.99 ? l : w[ASHLAR] > 0 ? waysNear(x, z, r).concat(l) : l;
  },
  ways = new Ways(stage, lanes);
stage.moves ??= new Moves();
const one = new Traveller(stage),
  camera = new Follow(eye);
stage.body = one.mesh;
stage.put(one.mesh, st);
const air = new Air(stage, sound, body, {
    wind: WIND,
    tall: (x, z) =>
      old.on
        ? builtNear(eye.x, eye.z, 1800)
            .filter(b => ['needle', 'temple', 'ring', 'blades'].includes(b.type))
            .find(b => Math.hypot(b.x - x, b.z - z) < 700)
        : [...sands.ruined.values()].map(e => e.d).find(d => Math.hypot(d.x - x, d.z - z) < 500),
    under: (x, z) => {
      sample(x, z);
      return Math.abs(out.rock) < 0.2 ? Math.max(0, out.hue) * 0.85 : 0;
    },
  }),
  { weather, skies } = air;
const date = () => st.era + st.T,
  forested = (x, z) => shares(x, z)[WEALD] > 0.9;

// ------------------------------------------------------------------ the lands, each asleep unless somebody is near
const dazzle = () => {
  look.inside = 0;
  hour = null;
  update(0);
  fresh = true;
  stage.exposure *= sky.sun.y > 0 ? 2.2 : 0.5;
};
const redraw = (homes, now) => {
  if (now) stage.settle(landT);
  else stage.clip.stale();
  for (const h of homes) if (Math.hypot(h.x - eye.x, h.z - eye.z) < 2000) grove.renew(h.x, h.z, 95);
};
const standing = (bearing.of = new Standing(POWERS, st));
const ledger = new Ledger(st.book),
  g = {
    ledger,
    here: out,
    water,
    busy: () => crowd.hunted > 0,
    fight: () => fight,
    facing: () => (st.first ? st.yaw : one.yaw),
    sleep: long => sleep(long),
    solid: (x, z, r) => lands.some(p => here(p) && p !== roads && p.around(x, z, r).length > 0),
    sample,
    lift: () => lift(),
    crowd: () => crowd.list,
    stage,
    st,
    body,
    one,
    sound,
    weather,
    prints,
    grove,
    date,
    forested,
    redraw,
    dazzle,
    update: dt => update(dt),
    out: () => {
      camera.snap();
      settle(true);
      stage.settle(landT);
      draw(true);
      stage.exposure *= sky.sun.y > 0 ? 2.2 : 0.5;
    },
  };
const ring = new StormRing(stage, { ...RING, y: sample(RING.x, RING.z) }, { bolts: weather.bolts, sound });
air.ring = ring;
const old = new OldDesert(g),
  sands = new Sands(g),
  vale = new Valley(g),
  woods = new Forest(g),
  cities = CITIES.map(c => new City(g, { day: DAY, id: c.id })),
  roads = new Wayfarers(g, { day: DAY }),
  edge = new Outskirts(
    g,
    () =>
      [sands, vale, woods]
        .filter(p => p.stage.on)
        .flatMap(p => (p === vale ? (vale.world ? vale.villages : []) : p.homes.list)),
    DAY,
  ),
  peopled = [sands, vale, woods, ...cities, roads, edge],
  lands = [old, ...peopled, ring],
  here = p => p.stage.on,
  folk = () => peopled.filter(here);
g.roads = roads;
g.later = days => {
  st.T += days;
  for (const p of peopled) p.advance();
};
standing.mood = (a, b) => {
  const S = roads.trade?.s.sides;
  return S?.[a] && S[b] ? (roads.trade.atWar(a, b) ? -0.75 : Math.min(0, S[a].regard[b] * 0.4)) : 0;
};
const craft = new Craft(g, {
  beasts: woods.beasts,
  hint: (line, s) => shell.hint(line, s),
  homesNear: (x, z) => folk().flatMap(p => p.people.camps ?? []),
});
const errands = new Errands(g, { craft, shell: () => shell, hint: (line, s) => shell.hint(line, s) });
roads.keeper = (o, n) => errands.says(o, n) ?? craft.says(o, n);
roads.rumour = n => errands.rumour(n);
const inside = () => old.deep || vale.rooms.now,
  lift = () => (flight?.on ? flight.lift : 0);
let flight = null;
nobody.test = (x, z) =>
  CITIES.some(c => Math.hypot(x - c.x, z - c.z) < c.flat + 25) ||
  roads.set.nodes.some(n => n.kind === 'farm' && Math.hypot(n.x - x, n.z - z) < 40) ||
  roads.set.lairs.some(l => Math.hypot(l[0] - x, l[1] - z) < 28);
const LOW = 1500; // higher up than this, houses and whoever lives in them are too small to be seen
const NEAR = [
  () => builtNear(eye.x, eye.z, 2600, lift() ? 17000 : 7000).length > 0 || reach(eye.x, eye.z)[ERG] > 0,
  () => lift() < LOW && (reach(eye.x, eye.z)[ASHLAR] > 0 || realmsNear(eye.x, eye.z, 1700).length > 0),
  () => {
    const r = lift() * 5;
    return Math.abs(eye.x) < 2600 + r && eye.z > -4200 - r && eye.z < LAKE.z + 1500 + r;
  },
  () => lift() < LOW && (reach(eye.x, eye.z)[WEALD] > 0 || shiresNear(eye.x, eye.z, 1100).length > 0),
  ...CITIES.map((c, i) => () => Math.hypot(eye.x - c.x, eye.z - c.z) < (i ? 1500 : 3400) + 2 * lift()),
  () => lift() < LOW,
  () => lift() < 700,
  () => Math.hypot(eye.x - RING.x, eye.z - RING.z) < 5000 + 2 * lift(),
];
// The country ahead is drawn up a square at a time before anybody gets there: several at once would be felt.
const drawn = new Set();
function ahead() {
  for (const [name, size, mine, make] of [
    ['a', REALM, realmAt, realm],
    ['w', SHIRE, shireAt, shire],
  ]) {
    let next = null,
      d = 4300;
    const u = Math.floor(eye.x / size),
      v = Math.floor(eye.z / size);
    for (let i = u - 2; i <= u + 2; i++)
      for (let j = v - 2; j <= v + 2; j++) {
        const q = Math.hypot(
          Math.max(0, i * size - eye.x, eye.x - (i + 1) * size),
          Math.max(0, j * size - eye.z, eye.z - (j + 1) * size),
        );
        if (q < d && !drawn.has(name + i + ',' + j)) {
          d = q;
          next = [i, j];
        }
      }
    if (!next) continue;
    if (drawn.size > 60) drawn.clear();
    drawn.add(name + next);
    if (mine(...next)) return make(...next);
  }
}
let looking = 0,
  landT = 0,
  w = [0, 0, 0, 1];
function wake(dt, all) {
  w = [...shares(eye.x, eye.z)];
  if (((looking -= dt) > 0 && !all) || inside()) return;
  looking = 0.7;
  if (!all && lift() < LOW) ahead();
  lands.forEach((p, i) => {
    const on = NEAR[i]();
    if (on === here(p)) return;
    p.stage.show(on);
    if (!on && p.realms) for (const e of [...p.realms.live.values()]) p.realms.put(e);
    if (!on && p === old) old.clear();
  });
  const b = Math.min(
    1,
    w[VERDURE] / (w[VERDURE] + w[WEALD] + 1e-6) + smooth(0.02, 0.4, reach(eye.x, eye.z)[VERDURE]),
  );
  grove.far = FAR[1] + (FAR[0] - FAR[1]) * b;
  U.uTurf.value.x = grove.far * 0.91;
  U.uTurf.value.y = vale.snow();
  plants.share(w, quality.now('plants'));
  if (reach(eye.x, eye.z)[ERG] > 0) landT = st.T; // dunes only move for somebody who can see them
}
function tend(dt, all) {
  if (all || stage.frame % 20 === 0) if (old.on) old.tend(all, w[ERG]);
  for (const p of folk()) p.tend(dt, all);
  if (here(woods)) cult.tend(dt, all);
}
const hush = () => {
  for (const p of peopled) {
    p.people.lying.length = 0;
    p.people.fray.clear();
  }
};
roads.onNews = (line, s = 6) => shell.hint(line, s);
const GATE = {
  enemy: ['“Shut it! Shut the gate! Get them!”', '“That is the one. Do not let them near the gate.”'],
  barred: [
    '“Not you. You know why.” The grille comes down.',
    '“We know who your friends are. The gate is shut.”',
  ],
  friend: ['“Let them through. That one is always let through.”', '“You are looked for. Go up, go up.”'],
  stranger: [
    'The guards look at you, and at your hands, and let you by.',
    '“Keep to the right on the ramps.”',
  ],
};
for (const c of cities) {
  c.onNews = roads.onNews;
  c.onGate = kind => shell.hint(GATE[kind][+(Math.random() < 0.5)], 6);
  c.onFell = (role, name) =>
    shell.hint(
      role === 'ruler'
        ? `${name} is dead. For a moment nobody in ${c.title} makes a sound.`
        : `${name} is dead, and there is nobody to give the next order.`,
      7,
    );
}
standing.onTurn = (id, k, p) => {
  if (shell.playing)
    shell.hint(
      {
        '-2': `${p.short} will attack you on sight now.`,
        '-1': `${p.short} will not have you near.`,
        0: `${p.short} ${standing.word(standing.of(id), p.many)}.`,
        1: `${p.short} ${standing.word(1, p.many)}. Those who hate them have heard.`,
      }[k],
      6,
    );
};
for (const p of peopled) p.people.onSay = (line, s) => shell.hint(`“${line}”`, s);
// Everybody within reach, whichever land they are of, as one crowd: for a fight.
const crowd = {
  struck: (...a) => {
    for (const p of folk()) {
      const r = p.people.struck(...a);
      if (r) return r;
    }
    const b = here(woods) && woods.beasts.struck(...a);
    if (b) {
      sound.thud(0.6);
      if (b.fall && b.kind === 'wolf') shell.hint('The others will think about that.', 4);
    }
  },
  get hunted() {
    return folk().reduce((n, p) => n + (p.people.hunted || 0), 0);
  },
  get list() {
    return folk().flatMap(p => p.people.list);
  },
  get lying() {
    return folk().flatMap(p => p.people.lying);
  },
  fray: { clear: hush },
  clear: hush,
  set onBlow(f) {
    for (const p of peopled) p.people.onBlow = f;
  },
  set onClash(f) {
    for (const p of peopled) p.people.onClash = f;
  },
};
const quality = new Quality(
  stage,
  {
    plants: v => {
      plants.share(w, v);
      for (const p of peopled) p.amount(v);
      ring.amount(v);
      grove.amount = 0.45 + 0.55 * v;
      grove.near = 25 + 28 * v;
      grove.mid = 90 + 65 * v;
    },
    shadows: v => stage.shadowSize(v),
    clouds: v => {
      vale.clouds(v);
      woods.clouds(v);
      air.shafts.mesh.material.visible = v > 0.35;
    },
  },
  { start: TOUCH ? 'medium' : 'high' },
);

// The nearest fire lights the ground, the grass and the trunks round it, whoever lit it.
stage.ember = e => {
  let best = null,
    d = 130;
  if (!inside())
    for (const p of folk()) {
      const f = p.homes?.fire;
      if (!f) continue;
      const q = Math.hypot(f[0] - e.x, f[2] - e.z);
      if (q < d) {
        d = q;
        best = f;
      }
    }
  return best && [best[0], best[1] + 0.5, best[2], 1 + 3 * shade];
};
for (const p of peopled) if (p.homes) p.homes.warm = 0.14;

// ------------------------------------------------------------------ walking
let onBody = false;
const ground = {
  h: (x, z) => {
    if (old.deep) return old.deep.y;
    if (vale.rooms.now) return vale.rooms.ground.h(x, z);
    const s = sample(x, z);
    if (!old.on) return ((onBody = false), s);
    const b = old.height(x, z, st.y);
    onBody = b > s;
    return onBody ? b : s;
  },
  rock: () => (inside() || onBody ? 1 : Math.max(0, out.rock)),
};
const walls = (x, z, r) => {
    if (inside()) return (old.deep ?? vale.rooms.now).things;
    let l = grove.around(x, z, r + 2);
    for (const p of lands) if (here(p)) l = l.concat(p.around(x, z, r));
    return l;
  },
  around = r => walls(st.x, st.z, r),
  wetness = (x, z) => (inside() ? -Infinity : water(x, z));
function onStep({ stone, rock, up: rise, jog, side, heading }) {
  const wet = wetness(st.x, st.z) > st.y - 0.02,
    dry = air.dry > 0.5;
  sound.step(
    stone ? 'stone' : wet || rock > (dry ? 0.12 : 0.14) ? 'gravel' : 'sand',
    wet ? 1.5 : dry ? 1 : 0.8,
    { jog, up: rise, side },
  );
  if (st.first && !stone && dry)
    prints.add(
      st.x + Math.cos(heading) * 0.13 * side,
      st.z - Math.sin(heading) * 0.13 * side,
      heading,
      -side,
    );
}
let looked = 9,
  rate = 1;
function walk(dt, want = shell.hands.want()) {
  if (flight.on) return flight.step(dt);
  old.lent = Math.min(1, Math.hypot(want.x, want.z));
  if (weather.held || st.out) return;
  want = gait(dt, want, { st, one, body, looked });
  const deep = Math.max(0, wetness(st.x, st.z) - st.y),
    slow = 1 - 0.6 * smooth(0.22, 1.1, deep);
  body.walk *= slow;
  body.jog *= slow;
  if (old.on && body.ground) old.doorways();
  const { x, y, z } = st,
    stood = body.ground;
  st.walked += body.step(dt, want, {
    ground,
    around,
    onStep,
    onLand: v => v > 3 && sound.step('sand', 2.2),
    still: shell.hands.resting,
  });
  if (vale.rooms.step() || inside() || !stood) return;
  const v = Math.hypot(body.vx, body.vz) || 1,
    ax = st.x + (body.vx / v) * 0.3,
    az = st.z + (body.vz / v) * 0.3,
    level = water(ax, az);
  if (level < -1e6) return;
  const wet = level - body.under(ax, az, y, ground, around(1));
  if (wet > 1.15 && wet > water(x, z) - y) {
    if (!body.ground) {
      st.y = y;
      body.vy = 0;
      body.ground = true;
    }
    st.x = x;
    st.z = z;
    body.vx *= 0.5;
    body.vz *= 0.5;
  } // too deep to go on
}
let shade = 0;
function figure(dt) {
  const near = around(12),
    aloft = !!weather.held || !body.ground,
    h = ground.h(st.x, st.z),
    onLand = !inside() && st.y < h + 0.12,
    slope = onLand ? [(ground.h(st.x + 0.5, st.z) - h) * 2, (ground.h(st.x, st.z + 0.5) - h) * 2] : [0, 0],
    b = U.uBreeze.value,
    blow =
      body.room || inside()
        ? 0.2
        : (2.2 + 8 * air.gust + 12 * air.storm) * air.dry * (1 - ring.calm) +
          (1 + 4 * b.z * (0.5 + 0.5 * Math.sin(clock * 0.7))) * (1 - air.dry) * (1 - ring.calm);
  one.update(dt, st, body, {
    under: (x, z, y) => body.under(x, z, y, ground, near),
    sit: look.sit,
    air: aloft,
    slope,
    wind:
      ring.wind && !body.room
        ? ring.wind.map(v => v * 5)
        : weather.held
          ? [Math.cos(clock * 3) * 14, Math.sin(clock * 3) * 14]
          : [WIND[0] * blow, WIND[1] * blow],
    gaze: Math.abs(wrap(st.yaw - one.yaw)) < 2 ? wrap(st.yaw - one.yaw) : 0,
    onPlant:
      st.first || air.dry < 0.5
        ? null
        : (x, z, yaw, side) => {
            if (!inside() && body.under(x, z, st.y, ground, near) < ground.h(x, z) + 0.03)
              prints.add(x, z, yaw + Math.PI, side);
          },
  });
  sample(st.x, st.z);
  const wood = inside() ? 0 : Math.max(0, out.hue);
  shade += (wood - shade) * (1 - Math.exp(-dt * 0.9));
  one.uShade.value +=
    (body.shade * (1 - 0.45 * smooth(0.15, 0.6, wood)) - one.uShade.value) * (1 - Math.exp(-dt * 4));
  if (st.first) stage.bodySeen = false;
  else {
    camera.far = st.back;
    camera.height = st.high;
    stage.bodySeen =
      camera.update(
        dt,
        st,
        st.yaw,
        st.pitch,
        (x, z) =>
          old.deep ? old.deep.y : inside() ? st.y - 3 : Math.max(ground.h(x, z), water(x, z) + 0.15),
        near.filter(e => !e.tree),
      ) > 0.8;
  }
  one.mesh.visible = stage.bodySeen;
  if (inside()) fight.carry(dt);
  else fight.update(dt);
  U.uMan.value.set(st.x - eye.x, st.y - eye.y, st.z - eye.z, stage.bodySeen && !aloft ? 1 : 0);
}

// ------------------------------------------------------------------ taking things, and being laid out
const LABEL = { sword: 'Take the sword', helmet: 'Take the helmet', armour: 'Take the armour' };
let hand = null,
  grasp = 0;
function within(dt) {
  if (flight.on) return;
  if ((grasp -= dt) > 0) return;
  grasp = 0.2;
  hand = null;
  if (inside()) return shell.offer('take', null);
  const want = k =>
    k === 'sword'
      ? !st.sword
      : k === 'helmet'
        ? !(st.wear & WEAR.helmet)
        : k === 'armour'
          ? !(st.wear & WEAR.plates)
          : false;
  let best = 2.4;
  for (const { things } of [sands, woods].filter(here))
    for (const o of things.near(st.x, st.z, 2.4))
      if (o.can && want(o.can)) {
        const d = Math.hypot(o.x - st.x, o.z - st.z);
        if (d < best) {
          best = d;
          hand = { kind: o.can, act: () => things.take(o) };
        }
      }
  for (const l of crowd.lying) {
    const d = Math.hypot(l.x - st.x, l.z - st.z),
      h = l.how,
      k =
        want('sword') && h.gear === GEAR.sword
          ? 'sword'
          : want('armour') && h.wear & WEAR.plates
            ? 'armour'
            : want('helmet') && h.wear & WEAR.helmet
              ? 'helmet'
              : null;
    if (k && d < best) {
      best = d;
      hand = {
        kind: k,
        act: () => {
          if (k === 'sword') h.gear = GEAR.none;
          else h.wear -= k === 'helmet' ? WEAR.helmet : WEAR.plates;
        },
      };
    }
  }
  for (const o of [
    ...roads.hands(st),
    ...cities.filter(here).flatMap(c => c.hands(st)),
    ...craft.hands(st, g.facing()),
    ...errands.hands(st),
  ])
    if (o.d < best) {
      best = o.d;
      hand = { kind: 'do', label: o.label, act: o.act, stay: o.stay };
    }
  shell.offer(
    'make',
    st.bag.wood > 0 &&
      !crowd.hunted &&
      (craft.dark() > 0.4 && craft.fire(st.x, st.z) > 11
        ? 'Light a fire'
        : craft.dark() > 0.4
          ? null
          : 'Build'),
  );
  shell.offer('take', hand && (hand.label ?? LABEL[hand.kind]));
}
// What the Build button does: after dark a fire at once, by day whatever there is wood for.
function make() {
  const l = craft.plans();
  if (craft.dark() > 0.4) return l[0].why ? shell.hint(l[0].why, 4) : l[0].act();
  shell.aside(plans);
}
const sleep = long =>
  shell.blink(() => {
    const now = st.T % 1;
    st.T = long ? Math.floor(st.T) + (now > 0.05 ? 1 : 0) + 0.03 : st.T + 0.08;
    st.hp = 1;
    for (const p of folk()) p.advance();
    hush();
    hour = null;
    update(0);
    fresh = true;
    shell.hint(
      long ? 'Morning. Nobody came to the door.' : 'You sit for a while with your back to the logs.',
      5,
    );
  });
function pick() {
  if (!hand) return;
  hand.act();
  if (hand.stay) return;
  if (hand.kind === 'do') {
    hand = null;
    grasp = 0;
    return shell.offer('take', null);
  }
  sound.clang(0.4);
  if (hand.kind === 'sword') st.sword = 1;
  else st.wear |= hand.kind === 'helmet' ? WEAR.helmet : WEAR.plates;
  hand = null;
  grasp = 0;
  shell.offer('take', null);
}
const WAKE = {
  [ERG]: 'You wake in the sand.',
  [ASHLAR]: 'You wake in the sand. Whoever it was has lost interest.',
  [VERDURE]: 'You wake in the long grass. Somebody dragged you out here.',
  [WEALD]: 'You wake among the ferns. Somebody has dragged you off the path and left you.',
};
const fight = new Fight(stage, crowd, st, one, {
  frag: FRAG,
  sound,
  onOut: o =>
    shell.blink(() => {
      // whoever did it takes what they want and leaves
      st.T += 0.35 + 0.3 * Math.random();
      const lost = [];
      if (st.sword === 1 && Math.random() < 0.6) {
        st.sword = 0;
        lost.push('sword');
      }
      if (st.wear && Math.random() < 0.4) {
        st.wear = 0;
        lost.push('armour');
      }
      const words = !o?.says && roads.beaten(o);
      for (const p of folk()) p.advance();
      fight.wake();
      const homes = folk().flatMap(p => (p.name === 'verdure' ? vale.villages : p.homes.list)),
        h = homes.reduce(
          (a, b) => (!a || Math.hypot(b.x - st.x, b.z - st.z) < Math.hypot(a.x - st.x, a.z - st.z) ? b : a),
          null,
        ),
        a = h && Math.hypot(h.x - st.x, h.z - st.z) < 110 ? Math.atan2(st.x - h.x, st.z - h.z) : null,
        r = Math.random() * 6.283,
        gate = cities
          .filter(here)
          .map(c => c.outside(st.x, st.z))
          .find(Boolean);
      visit(
        gate ??
          (a === null
            ? { x: st.x + Math.sin(r) * 60, z: st.z + Math.cos(r) * 60, yaw: r, pitch: 0 }
            : { x: h.x + Math.sin(a) * 118, z: h.z + Math.cos(a) * 118, yaw: a + Math.PI, pitch: 0 }),
      );
      shell.hint(
        o?.says
          ? o.says
          : gate
            ? 'You wake outside the gate, in the dust. Nobody has come to help you up.'
            : words
              ? `You wake where they left you. ${words}`
              : lost.length
                ? `${WAKE[most(st.x, st.z)].split('.')[0]}. Your ${lost.join(' and ')} ${lost.length > 1 ? 'are' : 'is'} gone.`
                : o?.world?.kin(o.p) === 'machine'
                  ? 'You wake where you fell. You have been put down neatly, with your hands folded.'
                  : WAKE[most(st.x, st.z)],
        7,
      );
    }),
});

fight.onAir = (yaw, hands, more) => craft.chop(yaw, hands, more);

// ------------------------------------------------------------------ one frame
const look = { inside: 0, sit: 0 };
let clock = 0,
  fresh = false,
  lit = 0.02,
  hour = null; // hour: the time the sky shows
const moonlit = d => {
  sky.place(d + 0.8);
  return sky.moon.y > 0.35 && sky.moonBright > 0.45;
};
function nightWalk(on) {
  if (!on) st.night = null;
  else if (st.night === null) {
    let d = Math.floor(st.T);
    for (let i = 0; i < 9 && !moonlit(d); i++) d++;
    st.night = d;
  }
} // the sky stays at night while everything else goes on
function skyTime(dt) {
  const want = st.night === null ? st.T : st.night + 0.8 + 0.05 * Math.sin(st.T * 6.28318);
  if (hour === null || dt === 0 || Math.abs(want - hour) < 0.004) return (hour = want);
  let from = Math.floor(want) + hour - Math.floor(hour);
  if (from > want + 0.004) from -= 1;
  return (hour =
    from + Math.max(Math.min(want - from, dt * 0.004), (want - from) * (1 - Math.exp(-dt * 1.1)))); // always forwards, through at most one day
}
function update(dt) {
  const resting = shell.hands.resting,
    playing = shell.playing;
  clock += dt;
  rate += ((resting && !cult.kneeling ? 70 : 1) - rate) * (1 - Math.exp(-dt * 0.9));
  st.T += (dt * rate) / DAY;
  dunes.T = stage.clip.lv[0].T;
  if (playing) {
    st.played += dt;
    walk(dt);
    within(dt);
  }
  wake(dt);
  const felt = old.on
      ? old.step(dt, { playing: playing && !flight.on, inside: w[ERG] > 0.5, sky, storm: air.storm })
      : 0,
    { deep } = old,
    now = deep?.sky ? 4.82 : skyTime(dt),
    room = vale.rooms.now;
  U.uTime.value = clock % 3600;
  if (deep?.sky) stage.spin = clock * 0.02;
  ring.update(inside() ? 0 : dt * Math.min(rate, 2), {
    playing: playing && !inside() && rate < 3,
    lift: flight.lift,
  });
  air.update(dt, {
    rate,
    now,
    playing,
    room: inside() ? 1 : body.room,
    share: w,
    canopy: shade,
    level: w[VERDURE] > 0.5 ? level(Math.min(st.z, LAKE.z - 200)) + 2 : st.y + 1 - flight.lift,
  });
  if (flight.on) {
    const h = flight.lift,
      k = smooth(20, 900, h);
    U.uHaze.value = 1 / ((1 / U.uHaze.value) * (1 - k) + Math.max(1 / U.uHaze.value, 40000) * k);
    U.uMist.value.x /= 1 + h / 150;
  }
  U.uCover.value.y = Math.max(1200, eye.y + 900); // the higher, the further one sees; and the clouds stay overhead
  if (playing) standing.fade(dt / DAY);
  look.inside += (body.room - look.inside) * (1 - Math.exp(-dt / 1.1));
  look.sit += ((resting ? 1 : 0) - look.sit) * (1 - Math.exp(-dt * 2.2));
  body.dip *= Math.exp(-dt * 5);
  shell.hands.poll(dt);
  looked += dt;
  const shake = 0.45 * ring.roar + air.roar * (body.room ? 0.2 : 1) + felt;
  eye.x = st.x;
  eye.z = st.z;
  eye.y = st.y + 1.68 - body.dip - look.sit * 0.78 + Math.abs(Math.sin(body.bob)) * 0.045 - body.slide * 0.1;
  eye.yaw = st.yaw + shake * 0.0022 * Math.sin(clock * 23);
  eye.pitch = st.pitch + shake * 0.0022 * Math.sin(clock * 31 + 1);
  eye.roll =
    Math.sin(body.bob) * 0.0016 +
    shake * 0.003 * Math.sin(clock * 17) +
    (weather.held ? 0.22 * Math.sin(clock * 1.3) : 0);
  if (flight.on) aloft(dt);
  else figure(dt);
  if (!st.first && !flight.on) {
    eye.yaw += shake * 0.0015 * Math.sin(clock * 23);
    eye.pitch += shake * 0.0015 * Math.sin(clock * 31 + 1);
    eye.roll = shake * 0.002 * Math.sin(clock * 17);
  }
  friends?.step(dt, playing);
  const v = Math.hypot(body.vx, body.vz),
    how = { day: date(), playing, rate, mist: air.mist, v, calm: sky.sun.y > 0 ? 1 - 0.8 * air.rain : 0.1 };
  if (playing && !flight.on && !inside()) errands.update(dt);
  craft.update(dt, { day: how.day, playing: playing && !flight.on && !inside() });
  for (const p of folk())
    if (!deep && (!room || p === vale)) p.update(dt, flight.on ? { ...how, playing: false } : how);
  const was = stage.exposure;
  stage.light(now, dt, { inside: Math.max(look.inside, 0.6 * shade), storm: air.storm });
  if (deep)
    U.uExp.value = stage.exposure = was + (1.15 * (deep.bright ?? 1) - was) * (1 - Math.exp(-dt * 1.3));
  else if (room)
    U.uExp.value = stage.exposure = lit += (0.95 * (room.bright ?? 1) - lit) * (1 - Math.exp(-dt * 1.3));
  else lit = 0.02;
  if (playing) quality.update(dt);
  ways.update(dt);
  if (air.dry > 0 || prints.n) prints.update(dt, (0.6 + 1.2 * air.gust + 40 * air.storm ** 2) * rate);
  if (air.dry > 0 && !inside() && flight.lift < 120) scatter.update(dunes.T);
  if (air.dry <= 0 || flight.lift >= 120) bare();
  cult.update(dt, { playing: playing && !flight.on, kneel: look.sit, rate });
  hear(dt, playing, deep, room);
  cult.hear(playing && !flight.on);
}
const bare = () => {
  for (const t of scatter.tiers) for (const e of t.sets) e.object.visible = false;
}; // no desert stones and straw where there is no desert
const cult = new Cult({
  stage,
  st,
  body,
  one,
  sound,
  woods,
  rooms: vale.rooms,
  fight,
  grove,
  sample,
  standing,
  date,
  hint: (t, s) => shell.hint(t, s),
});
function hear(dt, playing, deep, room) {
  let river = 0,
    fall = 0,
    leaves = deep || room ? 0 : Math.min(1, 0.35 + 0.65 * shade) * skies.now.wind * (1 - air.dry);
  for (const p of folk()) {
    const s = !deep && p.sound();
    if (s) {
      river = Math.max(river, s.river);
      fall = Math.max(fall, s.fall);
      if (room) leaves = s.leaves;
    }
  }
  if (!deep && !room) {
    const d = Math.max(0, Math.hypot(st.x - LAKE.x, st.z - LAKE.z) - LAKE.r);
    river = Math.max(river, 0.35 / (1 + (d / 14) ** 2));
  }
  const o = w[ERG] > 0.5 ? old.odd() : 0,
    green = 0.12 + 0.24 * skies.now.wind,
    still = 1 - 0.85 * ring.calm;
  sound.outdoors({ river, fall, leaves, rain: inside() ? 0 : air.rain * (1 + 0.8 * air.wild) });
  sound.burn(st.sword === 2 && !flight.on ? 0.8 : 0);
  sound.update({
    gust: Math.max((air.gust * air.dry + green * (1 - air.dry)) * still, 0.8 * ring.roar),
    storm: Math.max(Math.max(air.storm, air.roar * 0.8) * still, 0.55 * ring.roar ** 2),
    inside: look.inside,
    slide: air.dry * body.slide * Math.min(1, Math.hypot(body.vx, body.vz) / 3),
    hum:
      air.dry * body.slide * 0.8 + (old.on ? old.hum(clock) * w[ERG] : 0) + 0.55 * (inside() ? 0 : ring.calm),
    high: air.dry > 0.5 ? smooth(-6, 10, st.y - sample(st.x + 40, st.z + 40)) : 0.3,
  });
  if (playing && !cult.here && !weather.now && air.storm < 0.1 && ring.dark < 0.3)
    sound.quiet(dt * Math.min(rate, 3), o);
}
function draw(full) {
  if (flight.on) signs.update();
  if (fresh && !inside()) {
    full = true;
    fresh = false;
  }
  if (!inside()) tend(1 / 60, false);
  stage.draw(landT, { full, budget: shell.hands.resting ? 6 : 2.5, fast: rate > 3 });
}
// Up in the air. The traveller is not there: only the look is, and where it is counts as where they are.
let named = 0;
function aloft(dt) {
  one.mesh.visible = stage.bodySeen = false;
  U.uMan.value.w = 0;
  eye.y = st.y;
  eye.yaw = st.yaw;
  eye.pitch = st.pitch;
  eye.roll = 0;
  stage.rise(flight.lift);
  if (st.first) return;
  if ((named -= dt) < 0) {
    named = 0.4;
    signs.list = atlas.signs(eye, flight.lift);
  }
}
// To the air over a place, `h` metres up. Looking along yaw from a little way back, so that the place is in the middle of the picture.
function soar(x, z, h, yaw = st.yaw, pitch = -0.5) {
  old.quit();
  vale.rooms.empty();
  weather.clear();
  hush();
  st.hp = 1;
  const y = Math.max(sample(x, z), water(x, z)),
    back = h / Math.tan(-pitch);
  x += Math.sin(yaw) * back;
  z += Math.cos(yaw) * back;
  if (!flight.on) flight.show(true);
  signs.show(true);
  Object.assign(st, { x, z, y: Math.max(y + h, flight.ground(x, z) + 30), yaw, pitch });
  Object.assign(body, { vx: 0, vz: 0, vy: 0, ground: true, room: 0, bob: 0, dip: 0, slide: 0 });
  eye.x = x;
  eye.y = st.y;
  eye.z = z;
  flight.lift = st.y - flight.ground(x, z);
  stage.bodySeen = one.mesh.visible = false;
  prints.n = 0;
  if (reach(x, z)[ERG] > 0) landT = st.T;
  dunes.T = landT;
  stage.rise(flight.lift, true);
  wake(0, true);
  stage.settle(landT);
  tend(0, true);
  named = 0;
  settle(true);
}
function land() {
  if (!flight?.on) return;
  flight.show(false);
  signs.show(false);
  stage.rise(0, true);
}
// The nearest dry and fairly level place under the eye.
function foothold(x, z) {
  for (let k = 0; k < 3000; k++) {
    const a = k * 2.4,
      r = 4 * Math.sqrt(k),
      X = x + Math.cos(a) * r,
      Z = z + Math.sin(a) * r,
      h = sample(X, Z);
    if (
      water(X, Z) > h - 0.1 ||
      Math.abs(sample(X + 2, Z) - h) + Math.abs(sample(X, Z + 2) - h) > 1.6 ||
      lands.some(
        p =>
          here(p) &&
          p !== vale &&
          p.around(X, Z, 0).some(e => (e.solids ?? []).some(s => Math.hypot(e.d.x - X, e.d.z - Z) < 3)),
      )
    )
      continue;
    return { x: X, z: Z };
  }
  return { x, z };
}
const down = () => shell.blink(() => visit({ ...foothold(st.x, st.z), yaw: st.yaw, pitch: 0 })),
  up = () => shell.blink(() => soar(st.x, st.z, 260));
function settle(filled) {
  one.place(st, st.yaw);
  camera.snap();
  eye.x = st.x;
  eye.z = st.z;
  look.inside = 0;
  hour = null;
  if (!inside()) {
    wake(0, true);
    if (!filled) stage.settle(landT);
    dunes.T = stage.clip.lv[0].T;
    tend(0, true);
    ways.update(0, true);
  }
  skies.jump();
  sample(st.x, st.z);
  shade = inside() ? 0 : Math.max(0, out.hue);
  update(0);
  scatter.update(dunes.T, true);
  if (air.dry <= 0) bare();
  draw(true);
}
// Going somewhere at once. p: { x, z, yaw, pitch }, and y where it is not the ground; drop: down onto whatever is under y; inside: the end of the valley's one room.
function visit(p) {
  land();
  old.quit();
  vale.rooms.empty();
  weather.clear();
  p ??= START();
  if (p.inside !== undefined) {
    visit(p.from);
    vale.rooms.enter(p.door?.() ?? vale.rooms.doors[0].w, p.inside);
    Object.assign(st, {
      x: st.x + (p.side ?? 0),
      z: st.z + (p.z ?? 0) * (p.inside ? -1 : 1),
      yaw: p.inside ? 0 : Math.PI,
      pitch: 0.06,
    });
    st.y = vale.rooms.ground.h(st.x, st.z);
    one.yaw = st.yaw;
    one.place(st, st.yaw);
    camera.snap();
    update(0);
    return draw(true);
  }
  const { drop, from, ...q } = p;
  Object.assign(st, q);
  eye.x = st.x;
  eye.z = st.z;
  Object.assign(body, { vx: 0, vz: 0, vy: 0, ground: true, bob: 0, dip: 0, slide: 0 });
  one.yaw = st.yaw;
  prints.n = 0;
  if (reach(st.x, st.z)[ERG] > 0) landT = st.T;
  dunes.T = landT;
  wake(0, true);
  stage.settle(landT);
  tend(0, true);
  if (p.y === undefined) {
    // trees stand where they like: one step aside, if somebody has been put down inside one
    if (shares(st.x, st.z)[ERG] < 0.5) {
      grove.update(true);
      const solid = woods.stage.on ? woods.homes : null;
      for (let k = 0; k < 40; k++) {
        const a = k * 2.4,
          r = 0.55 * Math.sqrt(k),
          x = q.x + Math.cos(a) * r,
          z = q.z + Math.sin(a) * r;
        if (
          grove.around(x, z, 2.4).length ||
          solid?.around(x, z, 0).some(e => e.reach < 40 && !e.d.type && Math.hypot(e.d.x - x, e.d.z - z) < 2)
        )
          continue;
        st.x = x;
        st.z = z;
        break;
      }
    }
    st.y = sample(st.x, st.z);
    const top = st.y + 12;
    for (const e of walls(st.x, st.z, 3))
      if (!e.tree)
        st.y = Math.max(st.y, Math.min(top, body.under(st.x, st.z, st.y + 1, { h: () => -1e9 }, [e])));
  } else if (drop) {
    const y = p.y;
    st.y = ground.h(st.x, st.z);
    for (const e of walls(st.x, st.z, 3))
      st.y = Math.max(st.y, body.under(st.x, st.z, y, { h: () => -1e9 }, [e]));
  }
  settle(true);
}
// From which side a spot can be seen best, `d` metres off, with the fewest trunks between.
function sight(x, z, d) {
  let best = 1e9,
    to = 0;
  for (let k = 0; k < 24; k++) {
    const a = k * 0.2618,
      X = x + Math.sin(a) * d,
      Z = z + Math.cos(a) * d;
    let bad = water(X, Z) > sample(X, Z) - 0.1 ? 9 : 0;
    bad += 0.3 * Math.abs(sample(X, Z) - sample(x, z)) + (out.hue > 0.5 ? 0.6 : 0);
    for (let r = 3; r < d + 8; r += 3)
      bad += grove.around(x + Math.sin(a) * r, z + Math.cos(a) * r, r > d - 2 ? 2.6 : 1.6).length;
    if (bad < best) {
      best = bad;
      to = a;
    }
  }
  return { x: x + Math.sin(to) * d, z: z + Math.cos(to) * d, yaw: to, pitch: -0.03 };
}
function deer(at) {
  visit(at);
  const { beasts } = woods;
  beasts.update(0, st, 0);
  let b = null,
    e = 1e9;
  for (const h of beasts.herds.values()) {
    const q = Math.hypot(h.x - at.x, h.z - at.z);
    if (q < e) {
      e = q;
      b = h;
    }
  }
  if (!b) return;
  visit({ x: b.x, z: b.z, yaw: 0, pitch: 0 });
  const q = b.list[0];
  visit(sight(q.x, q.z, 23));
}
function meeting(land, at) {
  visit(at);
  const p = land.realms.meeting(st, DAY);
  if (!p) return;
  visit(p);
  if (land === woods) visit(sight(p.x - Math.sin(p.yaw) * 19, p.z - Math.cos(p.yaw) * 19, 12));
} // two bands that are about to come to blows
function pass(days) {
  st.T += days;
  for (const p of peopled) p.advance();
  hush();
  visit({ x: st.x, z: st.z, yaw: st.yaw, pitch: st.pitch });
}

// ------------------------------------------------------------------ title, menu, saving
const kit = {
    st,
    one,
    body,
    stage,
    U,
    air,
    leaf: () => leaf,
    craft,
    errands,
    weather,
    skies,
    quality,
    old,
    sands,
    vale,
    woods,
    roads,
    cities,
    ledger,
    standing,
    cult,
    saved: () => saved1(),
    crowd,
    fight,
    update,
    settle,
    sample,
    visit,
    view,
    pass,
    deer,
    meeting,
    ground,
    hands: () => shell.hands,
  },
  places = stops(kit);
const list = l =>
    l.map(([n, f]) => [
      n,
      () =>
        shell.blink(() => {
          const p = f();
          if (p) visit(p);
        }),
    ]),
  clock1 = T => {
    st.T = Math.floor(st.T) + T + (T < st.T % 1 ? 1 : 0);
    st.night = null;
    hour = null;
    stage.frame = 0;
    update(0);
    fresh = true;
  };
const call = l =>
  l.map(([n, k]) => [
    n,
    () => {
      if (air.dry < 0.75) return shell.hint('That only comes where there is sand.', 5);
      weather.start(k, true);
    },
  ]);
const shell = new Shell({
  id: 'hinterland-1',
  title: 'Hinterland',
  line: 'Every road you have not taken starts here.',
  touchHow:
    'Left thumb walks, and further out goes faster. Right thumb looks. Tap the left side twice to keep walking. Stop beside people and they may talk. Strike when you have to. Hold Rest and time passes.',
  keysHow:
    'W A S D to walk, Shift to go faster, F to keep walking. The mouse looks, and its button or E strikes. T takes what lies at your feet. V changes the view, M is the map and G flies. Hold R to rest while time passes. Escape pauses.',
  look: (dx, dy) => {
    looked = 0;
    st.yaw -= dx;
    st.pitch = Math.max(-1.5, Math.min(1.5, st.pitch - dy));
  },
  onPlay: () => {
    sound.vol = shell.prefs.vol;
    sound.start();
  },
  onPause: () => sound.mute(true),
  report: () => stage.report(),
  test: Friends.wanted() ? undefined : () => tester,
  acts: [
    { id: 'strike', label: 'Strike', key: 'KeyE', click: true, press: () => fight.strike() },
    { id: 'take', label: 'Take', key: 'KeyT', hidden: true, press: pick },
    { id: 'make', label: 'Build', key: 'KeyB', hidden: true, press: () => make() },
  ],
  extras: [
    {
      label: 'The whole world',
      buttons: [
        [
          'You, and the world',
          () => {
            shell.aside(leaf);
            return 'stay';
          },
        ],
        [
          'The map',
          () => {
            shell.aside(chart);
            return 'stay';
          },
        ],
        [
          'Fly',
          () => {
            if (!flight.on) up();
          },
          () => flight.on,
        ],
      ],
    },
    {
      label: 'The view',
      buttons: [
        ['Behind the traveller', () => view(false), () => !st.first],
        ["Through the traveller's eyes", () => view(true), () => st.first],
      ],
      sliders: [
        ['How far back', 3, 16, () => st.back, v => (st.back = v)],
        ['How high', -2, 6, () => st.high, v => (st.high = v)],
      ],
    },
    ...places.map(([label, l]) => ({ label: `Go to: ${label}`, fold: true, buttons: list(l) })),
    {
      label: 'Go away, and come back here after',
      buttons: [
        ['A season', YEAR / 4],
        ['A year', YEAR],
        ['Five years', YEAR * 5],
      ].map(([n, d]) => [n, () => shell.blink(() => pass(d))]),
    },
    {
      label: 'The hour',
      buttons: [
        ...[
          ['Sunrise', 0.99],
          ['Morning', 0.1],
          ['Noon', 0.3],
          ['Sunset', 0.605],
          ['Night', 0.8],
        ].map(([n, T]) => [n, () => clock1(T)]),
        ['Always night', () => nightWalk(st.night === null), () => st.night !== null],
      ],
    },
    {
      label: 'The weather',
      buttons: [
        [
          'Left to itself',
          () => {
            skies.held = false;
          },
          () => !skies.held,
        ],
        ...[
          ['Clear', 'clear'],
          ['Fair', 'fair'],
          ['Broken cloud', 'broken'],
          ['Rain', 'rain'],
          ['Thunderstorm', 'storm'],
          ['Misty', 'misty'],
        ].map(([n, k]) => [
          n,
          () => {
            skies.set(k);
            skies.jump();
          },
          () => skies.held && skies.kind === k,
        ]),
      ],
    },
    {
      label: 'Weather that belongs to the sand',
      buttons: [
        ...call([
          ['Dust storm', 'wall'],
          ['Tornado', 'tornado'],
          ['Lightning', 'thunder'],
          ['Dust devil', 'devil'],
          ['Something stranger', 'strange'],
        ]),
        ...[
          ['Something far off', 'strider', 'riser', 2400],
          ['Something that sits up', 'riser', 'strider', 3000],
        ].map(([n, a, b, d]) => [
          n,
          () => {
            if (w[ERG] < 0.9) return shell.hint('That only comes in the old desert.', 5);
            old[b].stop();
            old[a].start(st, d);
          },
        ]),
      ],
    },
    {
      label: 'In your hands',
      buttons: [
        [
          'The flaming axe',
          () => {
            st.sword = st.sword === 2 ? 0 : 2;
          },
          () => st.sword === 2,
        ],
        [
          'A sword',
          () => {
            st.sword = +(st.sword !== 1);
          },
          () => st.sword === 1,
        ],
        [
          'Helmet and armour',
          () => {
            st.wear = st.wear ? 0 : WEAR.helmet + WEAR.plates;
          },
          () => !!st.wear,
        ],
      ],
    },
    {
      label: 'How much is drawn',
      buttons: [
        ['Less', 'low'],
        ['Middling', 'medium'],
        ['Everything', 'high'],
      ]
        .map(([n, k]) => [n, () => quality.use(k), () => quality.name === k])
        .concat([
          [
            'Ease off when it is slow',
            () => {
              quality.auto = !quality.auto;
              if (!quality.auto) quality.use(quality.name === 'own' ? 'high' : quality.name);
            },
            () => quality.auto,
          ],
        ]),
      sliders: [
        ['Plants', 0.1, 1, () => quality.set.plants, v => quality.put('plants', v)],
        ['Shadows', 0.3, 1, () => quality.set.shadows, v => quality.put('shadows', v)],
        ['Sharpness', 0.45, 1, () => quality.set.sharp, v => quality.put('sharp', v)],
        ['Clouds and mist', 0, 1, () => quality.set.clouds, v => quality.put('clouds', v)],
      ],
    },
    { label: 'How fast it runs here', buttons: [['Speed test, about three minutes', () => show(bench)]] },
  ],
});
flight = new Flight({
  st,
  shell,
  ground: (x, z) => Math.max(sample(x, z), water(x, z)),
  where: () => atlas.about(st.x, st.z).toLowerCase(),
  onLand: () => down(),
});
const signs = new Signs(stage);
const plans = new Leaf({
  title: 'Build something',
  onShut: () => shell.play(),
  lines: () => [
    {
      text: `You have ${st.bag.wood} wood. A plan costs nothing: peg it out, then bring the wood a piece at a time.`,
      small: 'Nobody needs you to build anything.',
    },
    ...craft.plans().flatMap(p => [
      { head: `${p.name[0].toUpperCase()}${p.name.slice(1)}, ${p.wood} wood` },
      p.why
        ? { text: p.why }
        : {
            act: [
              p.kind === 'fire' ? 'Light it here' : 'Peg it out here',
              () => {
                shell.play();
                p.act();
              },
            ],
          },
    ]),
  ],
});
// Who thinks what of the traveller, and why; and what has happened lately.
const WHY = {
    robbed: 'robbed',
    fight: 'fought',
    slain: 'killed',
    murdered: 'killed',
    killed: 'killed',
    'arms stolen': 'stole',
    'armoury burnt': 'burnt',
    helped: 'helped',
    fed: 'fed',
  },
  SIDE = { throne: 'throne', free: 'free' };
const leaf = new Leaf({
  title: 'You, and the world',
  onShut: () => shell.play(),
  lines: () => {
    const l = [],
      T = roads.trade,
      now = date(),
      name = id => roads.name1(id),
      ago = d => {
        const n = Math.round(now - d);
        return n < 1
          ? 'today'
          : n < 2
            ? 'yesterday'
            : n < YEAR
              ? `${n} days ago`
              : n < 2 * YEAR
                ? 'last year'
                : `${Math.floor(n / YEAR)} years ago`;
      },
      { bag } = st;
    l.push({
      text: `You are carrying ${[bag.food && `${bag.food} of food`, bag.wood && `${bag.wood} of wood`, bag.coin && `${bag.coin} in coin`, st.sword === 2 ? 'the flaming axe' : st.sword && (st.blade?.name ?? 'a sword'), st.wear && (st.coat?.name ?? 'armour'), ...errands.loads()].filter(Boolean).join(', ') || 'nothing'}.`,
    });
    const asked = errands.notes();
    if (asked.length) l.push({ head: 'What you have been asked' }, ...asked.map(text => ({ text })));
    l.push({ head: 'Who thinks what of you' });
    if (st.evil > 0.08)
      l.push({
        text:
          st.evil > 0.5
            ? 'People have heard what you do to those who never harmed you.'
            : 'There is some talk about what you have done to people who never harmed you.',
        small: 'Nobody but the Takers likes that. It fades slowly.',
      });
    for (const id of standing.ids) {
      const v = standing.of(id),
        p = POWERS[id],
        deeds = SIDE[id]
          ? ledger
              .deeds({ by: 'you' }, 60)
              .filter(e => e.to === id || roads.sideOf(e.to) === id)
              .slice(0, 3)
          : [],
        why = deeds.map(e => told(e, name, ago(e.day)));
      for (const o of standing.ids)
        if (o !== id) {
          const f = standing.feels(id, o),
            n = (st.fame[o] ?? 0) - 0.32;
          if (n > 0.03 && f < -0.2) why.push(`You are friendly with ${POWERS[o].name}.`);
        }
      const h = SIDE[id] ? T.heat(id) : 0,
        r = T.rank(h);
      if (r >= 0) why.push(`You are wanted. The next to come: ${RANKS[r].name}.`);
      l.push(
        { head: p.short },
        { text: `${p.short} ${standing.word(v, p.many)}.`, mark: v, small: why.join(' ') },
      );
    }
    l.push({ head: 'What has happened lately' });
    const news = ledger.deeds(
      {
        kind: [
          'war',
          'peace',
          'taken',
          'crowned',
          'slain',
          'overthrown',
          'died',
          'broken',
          'went over',
          'hungry',
          'sacked',
          'armoury burnt',
          'left empty',
          'settled',
          'accused',
          'trader killed',
          'road given up',
          'bad harvest',
          'murdered',
        ],
      },
      14,
    );
    for (const e of news) l.push({ text: told(e, name, ago(e.day)) });
    if (!news.length) l.push({ text: 'Nothing anybody talks about.' });
    return l;
  },
});
// The map. Everything is on it already; what has been found could be all there is, one day.
const chart = new Chart({
  paint: atlas.paint,
  things: (...a) => {
    const o = atlas.things(...a);
    o.places.unshift(...(friends?.marks() ?? []));
    o.places.push(...errands.marks());
    return o;
  },
  about: atlas.about,
  me: () => st,
  first: { x: 2300, z: 800, wide: 20000 },
  key: [
    ['#334f29', 'Forest'],
    ['#8e9852', 'Grass'],
    ['#d0a470', 'Desert with towns'],
    ['#e2c28c', 'Old desert'],
  ],
  onShut: () => shell.play(),
  acts: [
    [
      'Fly over it',
      p => {
        shell.play();
        shell.blink(() => soar(p.x, p.z, p.mark === 'land' ? 2500 : 220));
      },
    ],
    [
      'Go there',
      p => {
        shell.play();
        shell.blink(() => {
          const q = foothold(p.x + (p.name && p.mark !== 'land' ? 26 : 0), p.z + (p.mark ? 12 : 0));
          visit({ ...q, yaw: Math.atan2(q.x - p.x, q.z - p.z), pitch: 0 });
        });
      },
    ],
  ],
});
{
  const b = Object.assign(document.createElement('button'), {
    id: 'map',
    className: 'hud',
    textContent: 'Map',
    onclick: () => shell.aside(chart),
  });
  document.body.append(b);
  addEventListener('keydown', e => {
    if (!shell.playing || e.repeat) return;
    if (e.code === 'KeyM') shell.aside(chart);
    if (e.code === 'KeyG' && !flight.on) up();
  });
}
// Others who are playing, where a server gave out this page (server/server.mjs); otherwise null.
let kept = false;
const friends = Friends.wanted()
  ? new Friends({
      st,
      one,
      body,
      stage,
      skies,
      ground,
      sample,
      visit,
      soar,
      walls,
      flight,
      fight,
      shell,
      old,
      vale,
      cult,
      about: atlas.about,
      saved: () => kept,
      wind: () => [WIND[0] * (1 + 6 * air.gust * air.dry), WIND[1] * (1 + 6 * air.gust * air.dry)],
    })
  : null;
shell.hands.runAt = PACE[0].runAt;
shell.hands.wheel = k => {
  if (!st.first) st.back = Math.max(3, Math.min(16, st.back * (k > 0 ? 1.1 : 0.91)));
};
addEventListener('keydown', e => {
  if (e.code === 'KeyV' && !e.repeat && shell.playing) view(!st.first);
});
function view(first) {
  st.first = first;
  shell.hands.runAt = PACE[+first].runAt;
  camera.snap();
  one.lastYaw = undefined;
  if (!first) one.yaw = st.yaw;
}
const saved1 = () => {
    const { out: gone, ...o } = st;
    return {
      ...o,
      ...(flight.on && { ...foothold(st.x, st.z), y: undefined, pitch: 0 }),
      ...old.place(),
      ...vale.rooms.place(),
    };
  },
  worlds = () => ({
    ashlar: sands.save(),
    verdure: vale.save(),
    weald: woods.save(),
    cities: cities.map(c => c.save()),
    roads: roads.save(),
  });
shell.onVolume = v => sound.setVolume(v);
shell.state = () => ({ ...saved1(), worlds: worlds() });
function afresh() {
  for (const p of [sands, woods]) p.clear();
  st.seed = friends?.seed ?? (window.BASE_TEST ? 5 : Math.floor(Math.random() * 1e6));
  st.era = HISTORY * 2;
  st.T = 0.09;
  for (const k of ['ashlar', 'weald']) for (const i in st.taken[k]) delete st.taken[k][i];
  Object.assign(st, {
    walked: 0,
    played: 0,
    hp: 1,
    sword: 2,
    axe: 1,
    wear: 0,
    cult: false,
    night: null,
    alone: 0,
    far: 0,
    seen: {},
    stir: {},
    open: {},
    out: false,
    fame: {},
    evil: 0,
    cityDead: {},
    bag: { food: 0, wood: 0, coin: 0 },
    task: null,
    blade: null,
    coat: null,
    book: {},
  });
  ledger.take(st.book);
  for (const c of cities) c.load({});
  standing.begin();
  roads.begin(st.seed);
  craft.begin();
  vale.begin(window.BASE_TEST && !friends?.world ? 10 : st.seed);
  weather.n = 0;
  friends?.settle();
}
function recall({ worlds: l, taken, ...o }) {
  for (const k of Object.keys(st)) if (k !== 'taken') st[k] = o[k] ?? st[k];
  if (!o.axe) st.sword = 2;
  for (const k of ['ashlar', 'weald']) {
    for (const i in st.taken[k]) delete st.taken[k][i];
    Object.assign(st.taken[k], taken?.[k]);
  }
  st.out = false;
  for (const p of [sands, woods]) {
    p.clear();
    p.load(l?.[p.name]);
  }
  vale.load(l?.verdure);
  cities.forEach((c, i) => c.load(l?.cities?.[i]));
  standing.begin();
  ledger.take(st.book);
  roads.begin(st.seed, l?.roads);
  craft.begin();
  if (!vale.world) vale.begin(st.seed);
  hush();
}
const teach = () => setTimeout(() => shell.hint(shell.how, 12), 2500),
  rest = () => new Promise(r => setTimeout(r));
async function begin() {
  await friends?.meet();
  const s = shell.load(),
    saved = (kept =
      !!s &&
      (friends?.seed === undefined || (s.seed === friends.seed && s.T < friends.world.T + 0.5)) &&
      Number.isFinite(s.x) &&
      Number.isFinite(s.z) &&
      s.played > 20);
  afresh();
  if (saved) {
    recall(s);
    friends?.settle();
  } else {
    Object.assign(st, START());
    st.y = sample(st.x, st.z);
  }
  view(st.first);
  eye.x = st.x;
  eye.z = st.z;
  landT = dunes.T = reach(st.x, st.z)[ERG] > 0 ? st.T : 0;
  const programs = stage.compile();
  for (const _ of vale.build()) await rest();
  stage.mark('ruins');
  wake(0, true);
  for (let i = 0; i < 900 && folk().some(p => !p.ready); i++) {
    for (const p of folk())
      if (p.realms) p.realms.tend(st, eye, false);
      else p.tend(0, false);
    await rest();
  }
  stage.mark('people');
  if (here(vale)) vale.homes.ground();
  if (here(woods)) woods.homes.ground();
  for (let l = stage.clip.lv.length - 1; l >= 0; l--) {
    stage.settle(landT, l);
    await rest();
  }
  stage.mark('ground');
  quality.push();
  await programs;
  stage.mark('programs');
  stage.frame = 0;
  if (saved) settle(true);
  else visit({ ...START() });
  stage.mark('first picture');
  shell.open({
    saved,
    go: 'Walk',
    home: 'Back to the lake',
    onGo: () => {
      friends?.join();
      if (!saved && st.played < 5) teach();
    },
    onAgain: () => {
      kept = false;
      afresh();
      visit();
      friends?.join();
      teach();
    },
    onHome: () => visit(),
  });
  if (!window.BASE_TEST)
    stage.run(dt => {
      if (!shell.paused) {
        update(dt);
        draw(false);
      }
      return shell.playing;
    });
}
function keep() {
  const was = structuredClone(saved1()),
    all = worlds(),
    ready = shell.ready,
    { auto, name } = quality,
    set = { ...quality.set },
    cut = { ...quality.cut },
    now = { ...skies.now },
    { kind, held } = skies;
  quality.auto = false;
  shell.ready = false;
  shell.playing = true;
  document.body.classList.remove('play');
  return () => {
    old.quit();
    vale.rooms.empty();
    recall({ ...was, worlds: all });
    view(st.first);
    quality.name = name;
    Object.assign(quality.set, set);
    quality.cut = cut;
    quality.auto = auto;
    quality.push();
    Object.assign(skies.now, now);
    Object.assign(skies, { kind, held });
    visit({ x: st.x, y: st.y, z: st.z, yaw: st.yaw, pitch: st.pitch });
    shell.ready = ready;
    document.body.classList.add('play');
  };
}
const bench = new Bench({ stage, update, draw, keep, scenes: scenes(kit, places) }),
  tester = new Tour({
    game: 'hinterland',
    shell,
    stage,
    bench,
    update,
    draw,
    keep() {
      const { auto } = quality,
        back = keep();
      quality.auto = auto;
      return back;
    },
    at: () => [st.x, st.z],
    more: () => ({
      plants: +quality.now('plants').toFixed(2),
      shadows: +quality.now('shadows').toFixed(2),
      clouds: +quality.now('clouds').toFixed(2),
    }),
    stops: () => tour({ ...kit, grove, soar, land, flight, chart }, places),
    wrong: () =>
      !Number.isFinite(st.x + st.y + st.z + st.yaw + st.pitch)
        ? 'where the traveller is has stopped being a number'
        : inside()
          ? st.y < (old.deep?.y ?? vale.rooms.ground.h(st.x, st.z)) - 1 && 'fell through the floor of a room'
          : !weather.held && st.y < sample(st.x, st.z) - 1.2 && 'under the ground',
  });
window.game = {
  friends,
  ring,
  edge,
  flight,
  signs,
  chart,
  atlas,
  soar,
  land,
  down,
  foothold,
  ...kit,
  bench,
  tester,
  places,
  eye,
  sky,
  shell,
  sound,
  camera,
  plants,
  grove,
  ways,
  prints,
  scatter,
  lands,
  tend,
  home,
  walk,
  walls,
  draw,
  out,
  water,
  shares,
  reach,
  date,
  worlds,
  get share() {
    return w;
  },
  get landT() {
    return landT;
  },
  set: o => {
    Object.assign(st, o);
    if (o.y === undefined) st.y = sample(st.x, st.z);
    one.yaw = st.yaw;
    settle();
  },
};
begin();
