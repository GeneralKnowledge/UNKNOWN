// What the test that plays by itself goes through, in order. The hidden places are kept covered, so that watching it gives nothing away.
import { stops as places } from './visit.js';

const RAIN = [
  ['A dust storm', 'wall', 90, 0.3],
  ['A tornado', 'tornado', 35, 0.25],
  ['Lightning', 'thunder', 30, 0.25],
  ['A dust devil', 'devil', 14, 0.25],
  ['An eclipse', 'eclipse', 28, 0.25],
  ['Seven columns', 'seven', 30, 0.25],
  ['Aurora', 'aurora', 45, 0.86],
];
export function tour(g) {
  const { st, one, weather, strider, riser, body, live, hands, settle, update, visit, goIn, goOn, view } = g,
    find = n => places.find(p => p[0] === n)[1];
  const noon = () => {
    st.T = Math.floor(st.T) + 0.2;
    st.night = null;
  }; // every place in the same light, but for those that choose their own hour
  const face = a => {
      st.yaw = one.yaw = a;
      one.lastYaw = undefined;
    },
    open = (T, yaw = 0.6, pitch = 0.05) =>
      visit({ x: -600, z: 100, y: g.sample(-600, 100, T), yaw, pitch, T, night: null });
  // Into the room behind a doorway, facing in.
  const inside =
    (place, n = 0, gate = 0, low = 3) =>
    () => {
      noon();
      visit(find(place)(st));
      const e = [...live.values()]
          .sort((a, b) => Math.hypot(a.d.x - st.x, a.d.z - st.z) - Math.hypot(b.d.x - st.x, b.d.z - st.z))
          .find(e => e.gates?.length),
        q = e.gates[gate],
        c = Math.cos(e.d.yaw),
        s = Math.sin(e.d.yaw),
        z = q.z0 - 0.9;
      q.y = body.under(
        e.d.x + q.x * c + z * s,
        e.d.z - q.x * s + z * c,
        e.d.y + low,
        { h: () => e.d.y - 9 },
        [e],
      );
      goIn(e.d, q, n);
      face(Math.PI);
    };
  const place = ([name, to]) => ({
    name,
    set() {
      noon();
      visit(to(st));
    },
    cover: name.startsWith('Secret'),
    seconds: name.includes('loose stone') ? 9 : 5.6,
  });
  const sky = ([name, kind, ahead, T]) => ({
    name,
    seconds: 6.5,
    flash: kind === 'thunder' || kind === 'tornado',
    set() {
      open(T, 0.6, kind === 'aurora' ? 0.3 : 0.06);
      const { x, z } = st;
      weather.start(kind, true);
      for (let i = 0; i < ahead * 10; i++) {
        update(0.1);
        st.x = x;
        st.z = z;
      }
      settle();
    },
    end: () => weather.clear(),
  });
  const far = (name, who) => ({
    name,
    go: 'stay',
    set() {
      open(0.2);
      who.start(st, who === riser ? 3000 : 2400);
      for (let i = 0; i < 160; i++) update(0.1);
    },
    end: () => who.stop(),
  });
  return [
    place(places[0]),
    // Early, while the phone is cool: these two were the slowest on an iPhone when they came last.
    {
      name: "Through the traveller's eyes",
      set() {
        open(0.3);
        view(true);
      },
      end: () => view(false),
    },
    { name: 'A long run over the dunes', go: 'jog', seconds: 18, set: () => open(0.15, 2.4) },
    ...places
      .slice(1)
      .filter(p => !p[0].startsWith('Secret'))
      .map(place),
    { name: 'Inside a village house', set: inside('The village'), seconds: 11 },
    { name: 'Inside the vault', set: inside('The vault', 0, 0, -5) },
    { name: 'Inside the needle', set: inside('The needle') },
    { name: 'Inside the mountain', set: inside('The mountain', 0, 3) },
    ...places.filter(p => p[0].startsWith('Secret')).map(place),
    {
      name: 'Under the middle of the three',
      cover: true,
      set: inside('Secret: the middle of the three', 0, 0, -3),
      seconds: 8,
    },
    {
      name: 'The room it leads to',
      cover: true,
      set() {
        inside('Secret: the middle of the three', 0, 0, -3)();
        goOn();
        face(Math.PI);
      },
      seconds: 7,
    },
    { name: 'Sunset', set: () => open(0.618, 1.35) },
    { name: 'A clear night', set: () => open(0.8, -1.35, 0.3) },
    ...RAIN.map(sky),
    far('Something far off', strider),
    far('Something that sits up', riser),
    {
      name: 'Resting while a day goes by',
      go: 'stay',
      seconds: 9,
      set() {
        open(0.45);
        hands().resting = true;
      },
      end() {
        hands().resting = false;
      },
    },
  ];
}
