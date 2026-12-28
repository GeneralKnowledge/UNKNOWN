// Keeping a game and going on with it; beginning a new one; and setting one aside while something else is tried out.
import { HISTORY } from '../peoples.js';
import { begin, restore } from './state.js';

export function saving(g) {
  const {
    st,
    shell,
    vale,
    sands,
    woods,
    cities,
    roads,
    old,
    standing,
    ledger,
    craft,
    weather,
    skies,
    quality,
    hush,
  } = g;
  // Where the traveller is, as a place to begin from: on the ground, and outside.
  const saved = () => {
    const { out: _, ...o } = st;
    return {
      ...o,
      ...(g.flight.on && { ...g.foothold(st.x, st.z), y: undefined, pitch: 0 }),
      ...old.place(),
      ...vale.rooms.place(),
    };
  };
  const worlds = () => ({
    ashlar: sands.save(),
    verdure: vale.save(),
    weald: woods.save(),
    cities: cities.map(c => c.save()),
    roads: roads.save(),
  });
  shell.state = () => ({ ...saved(), worlds: worlds() });
  // Every part of the world is given what it had, or begins anew. In this order: the roads and the standing need the ledger, and what
  // the traveller has built needs the roads.
  function settle(l = {}, seed = st.seed) {
    for (const p of [sands, woods]) {
      p.clear();
      p.load(l[p.name]);
    }
    vale.load(l.verdure);
    if (!vale.world) vale.begin(seed);
    cities.forEach((c, i) => c.load(l.cities?.[i]));
    standing.begin();
    ledger.take(st.book);
    roads.begin(st.seed, l.roads);
    craft.begin();
    hush();
  }
  function afresh(seed, valley) {
    begin(st, { seed, era: HISTORY * 2 });
    settle({}, valley);
    weather.n = 0;
  }
  function recall({ worlds: l, ...o }) {
    restore(st, o);
    settle(l);
  }
  // Sets the game aside; what comes back brings it back as it was.
  function keep() {
    const was = structuredClone(saved()),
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
      g.view(st.first);
      quality.name = name;
      Object.assign(quality.set, set);
      quality.cut = cut;
      quality.auto = auto;
      quality.push();
      Object.assign(skies.now, now);
      Object.assign(skies, { kind, held });
      g.visit({ x: st.x, y: st.y, z: st.z, yaw: st.yaw, pitch: st.pitch });
      shell.ready = ready;
      document.body.classList.add('play');
    };
  }
  return { saved, worlds, afresh, recall, keep };
}
