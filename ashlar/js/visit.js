// Places to go to, the views that are timed and looked at, and what the test that plays by itself goes through.
const facing = (x, z, tx, tz, pitch = 0.02) => ({ x, z, yaw: Math.atan2(x - tx, z - tz), pitch });
const NAME = {
    ring: 'The great ring',
    hall: 'The hall with no roof',
    wall: 'The long wall',
    gate: 'The gate that goes nowhere',
    stair: 'The worn stairs',
    tower: 'The old tower',
    arches: 'The arches',
    colossus: 'The one lying down',
    engine: 'The engine',
  },
  OFF = {
    ring: 62,
    hall: 48,
    wall: 30,
    gate: 26,
    stair: 30,
    tower: 32,
    arches: 40,
    colossus: 26,
    engine: 24,
  };
export function stops(r) {
  // coming in along its road, where no house stands in the way
  const in1 = (p, d, a) => () => {
    let best = null,
      far = 5;
    for (const L of r.lines)
      for (let i = 1; i < L.way.length; i++) {
        const A = L.way[i - 1],
          B = L.way[i];
        for (let k = 0; k <= 8; k++) {
          const x = A[0] + ((B[0] - A[0]) * k) / 8,
            z = A[1] + ((B[1] - A[1]) * k) / 8,
            e = Math.abs(Math.hypot(x - p.x, z - p.z) - d);
          if (e < far) {
            far = e;
            best = [x, z];
          }
        }
      }
    return best ? facing(...best, p.x, p.z) : near(p, d, a)();
  };
  const near = (p, d, a) => () => facing(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, p.x, p.z),
    kind = {
      human: '',
      zealot: ', where they listen',
      machine: ', where the machines are',
      old: ', where the old ones are',
    },
    l = r.places.map((p, i) => [
      p.name + (p.folk ? kind[r.folks[p.folk].sort] : ', empty when it all began'),
      in1(p, p.folk && r.folks[p.folk].sort === 'old' ? 40 : 21, 0.7 + i),
    ]),
    seen = new Set();
  for (const q of r.ruins) {
    if (seen.has(q.type)) continue;
    seen.add(q.type);
    const a = q.yaw + (q.type === 'stair' || q.type === 'hall' ? Math.PI + 0.35 : 0.45);
    l.push([NAME[q.type], near(q, OFF[q.type], a)]);
  }
  const L = r.lines[0].way,
    k = Math.floor(L.length / 2);
  l.push(['On the road', () => facing(L[k][0], L[k][1], L[k + 1][0], L[k + 1][1])]);
  return l;
}
export function scenes({ st, body, weather, settle, STOPS, visit, people }) {
  const scene = (name, n, T, more = {}) => ({
      name,
      set() {
        weather.clear();
        weather.next = 1e9;
        st.T = Math.floor(st.T) + T;
        visit(STOPS.find(s => s[0].startsWith(n))[1]());
        if (more.sky) {
          weather.start(more.sky, true);
        }
        settle();
      },
      each:
        more.each ??
        (() => {
          body.vx = body.vz = 0;
        }),
      end() {
        weather.clear();
        people.fray.clear();
      },
    }),
    town = STOPS[0][0];
  return [
    scene('A town by day', town, 0.15),
    scene('A town at night', town, 0.72),
    scene('The great ring', NAME.ring, 0.2),
    scene('On the road', 'On the road', 0.12),
    scene('The worn stairs', NAME.stair, 0.55),
    scene('The machines', STOPS.find(s => s[0].includes('machines'))[0], 0.3),
  ];
}
export function tour(g) {
  const { st, STOPS, visit, weather, view, pass, people, fight, one, hands, update, meeting } = g,
    at = T => {
      st.T = Math.floor(st.T) + T;
    },
    go = ([name, to], T = 0.14) => ({
      name,
      seconds: 6,
      set() {
        at(T);
        visit(to());
      },
    });
  const beside = () => {
    const o = people.list
      .filter(q => !q.dead && q.world.age(q.p) > 18 && !q.party)
      .sort((a, b) => a.d - b.d)[0];
    if (o) visit({ x: o.x + 1.6, z: o.z + 0.6, yaw: Math.atan2(1.6, 0.6), pitch: -0.05 });
    return o;
  };
  return [
    go(STOPS[0]),
    {
      name: "Through the traveller's eyes",
      set() {
        at(0.3);
        visit(STOPS[0][1]());
        view(true);
      },
      end: () => view(false),
    },
    {
      name: 'A long run down the road',
      go: 'jog',
      seconds: 18,
      set() {
        at(0.16);
        visit(STOPS.at(-1)[1]());
      },
    },
    ...STOPS.slice(1, -1).map(s => go(s)),
    {
      name: 'Talking to somebody',
      go: 'stay',
      seconds: 7,
      set() {
        at(0.2);
        visit(STOPS[0][1]());
        beside();
      },
    },
    {
      name: 'A fight',
      go: 'stay',
      seconds: 9,
      set() {
        at(0.22);
        visit(STOPS[0][1]());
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
    { name: 'Two bands meet', go: 'stay', seconds: 45, set: meeting },
    {
      name: 'Evening in the town',
      set() {
        at(0.6);
        visit(STOPS[0][1]());
      },
    },
    {
      name: 'The machines at night',
      set() {
        at(0.8);
        visit(STOPS.find(s => s[0].includes('machines'))[1]());
      },
    },
    {
      name: 'The town, a year later',
      set() {
        pass(96);
        at(0.15);
        visit(STOPS[0][1]());
      },
    },
    {
      name: 'The town, six years later',
      set() {
        pass(480);
        at(0.15);
        visit(STOPS[0][1]());
      },
    },
    {
      name: 'The next realm',
      go: 'jog',
      seconds: 14,
      set() {
        at(0.2);
        visit({ x: -500, z: 1500, yaw: 1.2, pitch: 0 });
      },
    },
    {
      name: 'Far from anywhere',
      seconds: 8,
      set() {
        visit({ x: 41000, z: -27000, yaw: 0.4, pitch: 0 });
      },
    },
    ...[
      ['A dust storm', 'wall', 90],
      ['A tornado', 'tornado', 35],
      ['Lightning', 'thunder', 30],
    ].map(([name, kind, ahead]) => ({
      name,
      seconds: 6.5,
      flash: kind !== 'wall',
      set() {
        at(0.25);
        visit(STOPS.at(-1)[1]());
        const { x, z } = st;
        weather.start(kind, true);
        for (let i = 0; i < ahead * 10; i++) {
          update(0.1);
          st.x = x;
          st.z = z;
        }
      },
      end: () => weather.clear(),
    })),
    {
      name: 'Resting while a day goes by',
      go: 'stay',
      seconds: 9,
      set() {
        at(0.45);
        visit(STOPS[0][1]());
        hands().resting = true;
      },
      end() {
        hands().resting = false;
      },
    },
  ];
}
