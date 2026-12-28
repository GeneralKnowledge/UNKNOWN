// What the test that plays by itself goes through, in order.
export function tour({
  st,
  skies,
  quality,
  STOPS,
  SECRET,
  visit,
  view,
  update,
  hands,
  places,
  away,
  people,
  fight,
  one,
}) {
  const to =
    (name, T = 0.14, sky = 'fair') =>
    () => {
      skies.set(sky);
      skies.jump();
      const p = STOPS.find(s => s[0] === name)[1]();
      if (!p) visit(null);
      st.T = T;
      visit({ ...p, T });
    };
  const drawn = (name, k) => {
    let was;
    return {
      name,
      set() {
        to('Under the aqueduct')();
        was = { auto: quality.auto, name: quality.name, cut: { ...quality.cut } };
        quality.auto = false;
        quality.use(k);
        update(0);
      },
      end() {
        quality.use(was.name === 'own' ? 'medium' : was.name);
        quality.cut = was.cut;
        quality.push();
        quality.auto = was.auto;
      },
    };
  };
  const home = places[0],
    near = STOPS.at(-2)[0],
    later = (n, days) => ({
      name: n,
      set() {
        const from = Math.floor(st.T);
        away(days);
        st.T = from + days + 0.2;
        visit({ x: home.x - home.side * 26, z: home.z + 30, yaw: home.side > 0 ? -0.72 : 0.72, pitch: 0 });
      },
    });
  const beside = () => {
    const o = people.list.filter(q => !q.dead && q.world.age(q.p) > 18).sort((a, b) => a.d - b.d)[0];
    if (o) visit({ x: o.x + 1.4, z: o.z + 1.2, yaw: 0.86, pitch: -0.05 });
  };
  return [
    ...STOPS.map(([name]) => ({ name, set: to(name) })),
    { name: 'Sunrise in mist', set: to('The bridge', 0.02, 'misty') },
    { name: 'Sunset by the river', set: to('The bridge', 0.605) },
    { name: 'Night', set: to('The gate', 0.8) },
    { name: 'Rain', set: to('Under the aqueduct', 0.25, 'rain') },
    { name: 'Broken cloud', set: to('The seat above the valley', 0.3, 'broken') },
    {
      name: 'Resting while a day goes by',
      go: 'stay',
      seconds: 9,
      set() {
        to('The seat above the valley', 0.45)();
        hands().resting = true;
      },
      end() {
        hands().resting = false;
      },
    },
    {
      name: "Through the traveller's eyes",
      set() {
        to('Under the aqueduct')();
        view(true);
      },
      end: () => view(false),
    },
    drawn('With less drawn', 'low'),
    drawn('With everything drawn', 'high'),
    ...SECRET.map(([name, f]) => ({
      name,
      go: name.endsWith('inside') ? 'walk' : undefined,
      set() {
        skies.set('fair');
        skies.jump();
        st.T = 0.14;
        visit(f());
      },
    })),
    {
      name: 'Round the fire at night',
      set() {
        to(near, 0.66)();
        visit({
          x: home.x - home.side * 12,
          z: home.z + 14,
          yaw: home.side > 0 ? -0.72 : 0.72,
          pitch: -0.03,
        });
      },
    },
    {
      name: 'Talking to somebody',
      go: 'stay',
      seconds: 7,
      set() {
        to(near, 0.2)();
        beside();
      },
    },
    {
      name: 'A fight',
      go: 'stay',
      seconds: 9,
      set() {
        to(near, 0.22)();
        st.sword = 1;
        beside();
        this.t = 0;
      },
      each(dt) {
        st.hp = 1;
        if ((this.t -= dt) < 0) {
          this.t = 0.9;
          const o = people.list
            .filter(q => !q.dead)
            .sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z))[0];
          if (o) st.yaw = one.yaw = Math.atan2(st.x - o.x, st.z - o.z);
          fight.strike();
        }
      },
      end() {
        st.sword = 0;
        people.fray.clear();
        people.lying.length = 0;
      },
    },
    { name: 'A long run through the meadow', go: 'jog', seconds: 18, set: to('Under the aqueduct') },
    later('The same village, a year later', 96),
    later('The same village, six years later', 480),
  ];
}
