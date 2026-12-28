// Hinterland: every land there is so far, on one map that can be walked across. What every game shares is in base/. The lands are the
// four games' own (desert/, ashlar/, valley/, weald/). This file only puts the game together: each part in game/ is a function that is given
// `g`, the one object they all share, and adds to it what the others may use. README.md says which part keeps what.
// First of all: it tells the four games where each of them lies, before any of them is loaded.
import { shares, reach, ERG, ASHLAR, VERDURE, WEALD, CITIES } from './lands.js';
import { Vector2 } from 'base/vendor/three.module.min.js';
import { Stage } from 'base/stage.js';
import { Walker } from 'base/walker.js';
import { Prints } from 'base/prints.js';
import { Scatter } from 'base/scatter.js';
import { Sound } from 'base/sound.js';
import { Traveller } from 'base/traveller.js';
import { Follow } from 'base/follow.js';
import { WIND } from 'base/dunes.js';
import { Ways } from 'base/ways.js';
import { greenery } from 'base/plants.js';
import { Bench } from 'base/bench.js';
import { Tour } from 'base/tour.js';
import { Moves } from 'base/moves.js';
import { bearing } from 'base/world.js';
import { Standing } from 'base/standing.js';
import { Ledger } from 'base/ledger.js';
import { builtNear } from 'desert/js/world.js';
import { waysNear } from 'ashlar/js/land.js';
import { sample, out, water, linkWays, home } from './map.js';
import { ground as cover } from './shade.js';
import { forest, growing } from './grows.js';
import * as atlas from './atlas.js';
import { Air } from './air.js';
import { POWERS } from './powers.js';
import { Craft } from './craft.js';
import { Errands } from './errands.js';
import { Cult } from './hollow/cult.js';
import { Friends } from './friends.js';
import { START, stops, scenes, tour } from './visit.js';
import { fresh } from './game/state.js';
import { join } from './game/join.js';
import { country, FAR } from './game/country.js';
import { walking } from './game/walking.js';
import { taking } from './game/taking.js';
import { beaten } from './game/beaten.js';
import { frame } from './game/frame.js';
import { hearing } from './game/hearing.js';
import { going } from './game/going.js';
import { menu } from './game/menu.js';
import { pages } from './game/pages.js';
import { news } from './game/news.js';
import { saving } from './game/saving.js';

// ------------------------------------------------------------------ the traveller, the ground and the sky
const st = fresh();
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
  grove = forest(stage, FAR[0]),
  ways = new Ways(stage, (x, z, r) => {
    const w = shares(x, z),
      l = linkWays(x, z, r);
    return w[ERG] > 0.99 || w[VERDURE] > 0.99 ? l : w[ASHLAR] > 0 ? waysNear(x, z, r).concat(l) : l;
  });
stage.moves ??= new Moves();
const one = new Traveller(stage),
  camera = new Follow(eye);
stage.body = one.mesh;
stage.put(one.mesh, st);
const air = new Air(stage, sound, body, {
  wind: WIND,
  // the tallest thing near by, for lightning
  tall: (x, z) =>
    g.old.on
      ? builtNear(eye.x, eye.z, 1800)
          .filter(b => ['needle', 'temple', 'ring', 'blades'].includes(b.type))
          .find(b => Math.hypot(b.x - x, b.z - z) < 700)
      : [...g.sands.ruined.values()].map(e => e.d).find(d => Math.hypot(d.x - x, d.z - z) < 500),
  // how much wood there is overhead
  under: (x, z) => {
    sample(x, z);
    return Math.abs(out.rock) < 0.2 ? Math.max(0, out.hue) * 0.85 : 0;
  },
});

const g = {
  st,
  stage,
  eye,
  U,
  sky,
  sound,
  body,
  one,
  camera,
  prints,
  scatter,
  plants,
  grove,
  ways,
  air,
  weather: air.weather,
  skies: air.skies,
  sample,
  out, // what the last sample() found there besides the height
  water,
  // How it is where the traveller is, each moving slowly to what it should be: inside a room, sitting, under trees; and how long since
  // somebody turned their head.
  look: { inside: 0, sit: 0, shade: 0, since: 9 },
  standing: (bearing.of = new Standing(POWERS, st)),
  ledger: new Ledger(st.book),
  date: () => st.era + st.T,
  forested: (x, z) => shares(x, z)[WEALD] > 0.9,
  facing: () => (st.first ? st.yaw : one.yaw),
  hint: (line, s) => g.shell.hint(line, s),
};

// ------------------------------------------------------------------ the parts, in the order they need each other
join(g, country(g));
g.standing.mood = (a, b) => {
  const { trade } = g.roads,
    S = trade?.s.sides;
  return S?.[a] && S[b] ? (trade.atWar(a, b) ? -0.75 : Math.min(0, S[a].regard[b] * 0.4)) : 0;
};
join(g, { craft: new Craft(g) });
join(g, { errands: new Errands(g) });
join(g, beaten(g));
join(g, { cult: new Cult(g) });
join(g, walking(g));
join(g, taking(g));
join(g, frame(g));
join(g, hearing(g));
join(g, going(g));
join(g, { places: stops(g) });
join(g, menu(g));
join(g, pages(g));
news(g);
join(g, saving(g));
// Others who are playing, where a server gave out this page (server/server.mjs); otherwise null.
join(g, { friends: Friends.wanted() ? new Friends(g) : null });

// ------------------------------------------------------------------ the tests that can be started from the menu
const { shell, inside, quality, keep } = g,
  bench = new Bench({ stage, update: g.update, draw: g.draw, keep, scenes: scenes(g) }),
  tester = new Tour({
    game: 'hinterland',
    shell,
    stage,
    bench,
    update: g.update,
    draw: g.draw,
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
    stops: () => tour(g),
    wrong: () =>
      !Number.isFinite(st.x + st.y + st.z + st.yaw + st.pitch)
        ? 'where the traveller is has stopped being a number'
        : inside()
          ? st.y < (g.old.deep?.y ?? g.vale.rooms.ground.h(st.x, st.z)) - 1 &&
            'fell through the floor of a room'
          : !g.weather.held && st.y < sample(st.x, st.z) - 1.2 && 'under the ground',
  });
join(g, { bench, tester });

// ------------------------------------------------------------------ beginning
const breath = () => new Promise(r => setTimeout(r));
async function begin() {
  const { friends } = g,
    teach = () => setTimeout(() => shell.hint(shell.how, 12), 2500);
  await friends?.meet();
  const seed = () => friends?.seed ?? (window.BASE_TEST ? 5 : Math.floor(Math.random() * 1e6)),
    anew = () => g.afresh(seed(), window.BASE_TEST && !friends?.world ? 10 : undefined);
  const s = shell.load();
  let saved =
    !!s &&
    (friends?.seed === undefined || (s.seed === friends.seed && s.T < friends.world.T + 0.5)) &&
    s.played > 20;
  if (saved)
    try {
      g.recall(s);
    } catch (e) {
      console.error('The game that was kept could not be taken up.', e);
      shell.unread();
      saved = false;
    }
  if (!saved) {
    anew();
    Object.assign(st, START());
    st.y = sample(st.x, st.z);
  }
  friends?.settle(saved);
  g.view(st.first);
  eye.x = st.x;
  eye.z = st.z;
  const programs = stage.compile();
  for (const _ of g.open()) await breath();
  quality.push();
  await programs;
  stage.mark('programs');
  stage.frame = 0;
  if (saved) g.settle(true);
  else g.visit();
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
      anew();
      friends?.settle(false);
      g.visit();
      friends?.join();
      teach();
    },
    onHome: () => g.visit(),
  });
  if (!window.BASE_TEST)
    stage.run(dt => {
      if (!shell.paused) {
        g.update(dt);
        g.draw(false);
      }
      return shell.playing;
    });
}
// For the tools, and for whoever is curious: the whole game, and a few things that only they need.
window.game = join(g, {
  atlas,
  home,
  shares,
  reach,
  set: o => {
    Object.assign(st, o);
    if (o.y === undefined) st.y = sample(st.x, st.z);
    one.yaw = st.yaw;
    g.settle();
  },
});
Object.freeze(g);
begin();
