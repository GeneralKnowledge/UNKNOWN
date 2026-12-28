// The country: every land, which of them are awake, and all their people as one crowd.
import { smooth } from 'base/random.js';
import { TOUCH } from 'base/stage.js';
import { Quality } from 'base/quality.js';
import { StormRing } from 'base/stormring.js';
import { builtNear } from 'desert/js/world.js';
import { realmsNear, realm, mine as realmAt, SIZE as REALM } from 'ashlar/js/realm.js';
import { shiresNear, shire, mine as shireAt, SIZE as SHIRE } from 'weald/js/shire.js';
import { shares, reach, ERG, ASHLAR, VERDURE, WEALD, LAKE, RING, CITIES } from '../lands.js';
import { sample, clock as dunes } from '../map.js';
import { OldDesert } from '../old-desert.js';
import { Sands, Valley, Forest, DAY } from '../peoples.js';
import { City } from '../city.js';
import { Wayfarers } from '../wayfarers.js';
import { Outskirts, nobody } from '../outskirts.js';

export const FAR = TOUCH ? [1500, 620] : [1900, 900]; // how far off trees are drawn, in the valley and elsewhere
const LOW = 1500; // higher up than this, houses and whoever lives in them are too small to be seen

export function country(g) {
  const { stage, st, sound, weather, air, plants, grove, look } = g,
    { eye, U } = stage;
  let looking = 0,
    landT = 0,
    share = [0, 0, 0, 1];

  const ring = new StormRing(stage, { ...RING, y: sample(RING.x, RING.z) }, { bolts: weather.bolts, sound });
  air.ring = ring;
  const old = new OldDesert(g),
    sands = new Sands(g),
    vale = new Valley(g),
    woods = new Forest(g),
    cities = CITIES.map(c => new City(g, { day: DAY, id: c.id })),
    roads = new Wayfarers(g, { day: DAY }),
    here = p => p.stage.on,
    villages = () => [sands, vale, woods].filter(here).flatMap(p => p.villages),
    edge = new Outskirts(g, villages, DAY),
    peopled = [sands, vale, woods, ...cities, roads, edge],
    folk = () => peopled.filter(here),
    inside = () => old.deep || vale.rooms.now,
    lift = () => (g.flight?.on ? g.flight.lift : 0);

  // Each land, and whether anybody is near enough for it to be awake.
  const near = new Map([
    [
      old,
      () => builtNear(eye.x, eye.z, 2600, lift() ? 17000 : 7000).length > 0 || reach(eye.x, eye.z)[ERG] > 0,
    ],
    [
      sands,
      () => lift() < LOW && (reach(eye.x, eye.z)[ASHLAR] > 0 || realmsNear(eye.x, eye.z, 1700).length > 0),
    ],
    [
      vale,
      () => {
        const r = lift() * 5;
        return Math.abs(eye.x) < 2600 + r && eye.z > -4200 - r && eye.z < LAKE.z + 1500 + r;
      },
    ],
    [
      woods,
      () => lift() < LOW && (reach(eye.x, eye.z)[WEALD] > 0 || shiresNear(eye.x, eye.z, 1100).length > 0),
    ],
    ...cities.map((c, i) => [
      c,
      () => Math.hypot(eye.x - CITIES[i].x, eye.z - CITIES[i].z) < (i ? 1500 : 3400) + 2 * lift(),
    ]),
    [roads, () => lift() < LOW],
    [edge, () => lift() < 700],
    [ring, () => Math.hypot(eye.x - RING.x, eye.z - RING.z) < 5000 + 2 * lift()],
  ]);
  const lands = [...near.keys()];
  // Nobody lives alone right beside a city, a farm on the road or a gang.
  nobody.test = (x, z) =>
    CITIES.some(c => Math.hypot(x - c.x, z - c.z) < c.flat + 25) ||
    roads.set.nodes.some(n => n.kind === 'farm' && Math.hypot(n.x - x, n.z - z) < 40) ||
    roads.set.lairs.some(l => Math.hypot(l[0] - x, l[1] - z) < 28);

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
  function wake(dt, all) {
    share = [...shares(eye.x, eye.z)];
    if (((looking -= dt) > 0 && !all) || inside()) return;
    looking = 0.7;
    if (!all && lift() < LOW) ahead();
    for (const [p, wanted] of near) {
      const on = wanted();
      if (on === here(p)) continue;
      p.stage.show(on);
      if (!on) p.hide?.();
    }
    const wide = reach(eye.x, eye.z),
      b = Math.min(
        1,
        share[VERDURE] / (share[VERDURE] + share[WEALD] + 1e-6) + smooth(0.02, 0.4, wide[VERDURE]),
      );
    grove.far = FAR[1] + (FAR[0] - FAR[1]) * b;
    U.uTurf.value.x = grove.far * 0.91;
    U.uTurf.value.y = vale.snow();
    plants.share(share, quality.now('plants'));
    if (reach(eye.x, eye.z)[ERG] > 0) landT = st.T; // dunes only move for somebody who can see them
  }
  function tend(dt, all) {
    if (old.on && (all || stage.frame % 20 === 0)) old.tend(all, share[ERG]);
    for (const p of folk()) p.tend(dt, all);
    if (here(woods)) g.cult.tend(dt, all);
  }
  // Everything round the eye at once, for somebody who has just been put down there.
  function arrive() {
    if (reach(eye.x, eye.z)[ERG] > 0) landT = st.T;
    dunes.T = landT;
    wake(0, true);
    stage.settle(landT);
    tend(0, true);
  }
  // Before a game begins: the days everybody has behind them are lived a little at a time, so that the page never stands still.
  function* open() {
    landT = dunes.T = reach(eye.x, eye.z)[ERG] > 0 ? st.T : 0;
    yield* vale.build();
    stage.mark('ruins');
    wake(0, true);
    for (let i = 0; i < 900 && folk().some(p => !p.ready); i++) {
      for (const p of folk()) p.prepare();
      yield;
    }
    stage.mark('people');
    for (const p of [vale, woods]) if (here(p)) p.homes.ground();
    for (let l = stage.clip.lv.length - 1; l >= 0; l--) {
      stage.settle(landT, l);
      yield;
    }
    stage.mark('ground');
  }
  // Houses have been put up or taken away: the ground under them is drawn again, and the wood round them.
  function redraw(homes, now) {
    if (now) stage.settle(landT);
    else stage.clip.stale();
    for (const h of homes) if (Math.hypot(h.x - eye.x, h.z - eye.z) < 2000) grove.renew(h.x, h.z, 95);
  }
  // Every fight is over, and nobody lies about.
  function hush() {
    for (const p of peopled) {
      p.people.lying.length = 0;
      p.people.fray.clear();
    }
  }
  function later(days) {
    st.T += days;
    for (const p of peopled) p.advance();
  }

  // Everybody within reach, whichever land they are of, as one crowd: for a fight.
  const crowd = {
    struck(...a) {
      for (const p of folk()) {
        const r = p.people.struck(...a);
        if (r) return r;
      }
      const b = here(woods) && woods.beasts.struck(...a);
      if (b) {
        sound.thud(0.6);
        if (b.fall && b.kind === 'wolf') g.hint('The others will think about that.', 4);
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
        plants.share(share, v);
        for (const p of peopled) p.amount(v);
        ring.amount(v);
        grove.amount = 0.45 + 0.55 * v;
        grove.near = 25 + 28 * v;
        grove.mid = 90 + 65 * v;
      },
      shadows: v => stage.shadowSize(v),
      clouds: v => {
        for (const p of peopled) p.clouds(v);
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
    return best && [best[0], best[1] + 0.5, best[2], 1 + 3 * look.shade];
  };
  for (const p of peopled) if (p.homes) p.homes.warm = 0.14;

  return {
    ring,
    old,
    sands,
    vale,
    woods,
    cities,
    roads,
    edge,
    lands,
    peopled,
    here,
    folk,
    villages,
    inside,
    lift,
    wake,
    tend,
    arrive,
    open,
    redraw,
    hush,
    later,
    crowd,
    quality,
    busy: () => crowd.hunted > 0,
    // Does anything that somebody built stand here?
    solid: (x, z, r) => lands.some(p => here(p) && p !== roads && p.around(x, z, r).length > 0),
    get share() {
      return share;
    },
    get landT() {
      return landT;
    }, // the day the dunes are drawn as they lie
  };
}
