// Places to go to, the views that are timed and looked at, and what the test that plays by itself goes through.
import { sample, out, eldest, glade, OLD } from './land.js';
import { brook, bed } from './shire.js';
import { deepness, oaks } from './grows.js';
const facing = (x, z, tx, tz, pitch = 0.02) => ({ x, z, yaw: Math.atan2(x - tx, z - tz), pitch });
const NAME = {
    hall: "The giants' hall",
    wall: "The giants' wall",
    gate: 'The gate in the trees',
    stair: 'The steps',
    tower: 'The broken tower',
    arches: 'The long arches',
    ring: 'The sunk ring',
    stones: 'The standing stones',
    barrow: 'The green barrow',
  },
  OFF = { hall: 40, wall: 24, gate: 21, stair: 27, tower: 24, arches: 34, ring: 48, stones: 21, barrow: 23 },
  KIND = {
    free: ', a clearing',
    hold: ', where the hall is',
    brothers: ', where the bell is',
    wood: ', where the wood people are',
    cult: ', where they wear one colour',
  };
// The nearest place to (x, z), going outwards, that answers to `is`.
const seek = (x, z, is, step = 23) => {
  for (let k = 0; k < 6000; k++) {
    const a = k * 2.39996,
      r = step * Math.sqrt(k),
      X = x + Math.cos(a) * r,
      Z = z + Math.sin(a) * r;
    if (is(X, Z)) return [X, Z];
  }
  return [x, z];
};
const thick = (x, z) => {
  sample(x, z);
  return out.hue > 0.9 && Math.abs(out.rock) < 0.02;
};
export function stops(s) {
  const C = [s.X + 1280, s.Z + 1280],
    along = (p, d) => {
      let best = null,
        e = 9;
      for (const L of s.lines)
        for (let i = 1; i < L.way.length; i++) {
          const [A, B] = [L.way[i - 1], L.way[i]];
          for (let k = 0; k <= 8; k++) {
            const x = A[0] + ((B[0] - A[0]) * k) / 8,
              z = A[1] + ((B[1] - A[1]) * k) / 8,
              q = Math.abs(Math.hypot(x - p.x, z - p.z) - d);
            if (q < e) {
              e = q;
              best = [x, z];
            }
          }
        }
      return best ? facing(...best, p.x, p.z) : facing(p.x + d, p.z, p.x, p.z);
    };
  const L = s.lines[0].way,
    m = L.length >> 1,
    l = [
      [
        'Deep in the forest',
        () => {
          const [x, z] = seek(...C, (x, z) => thick(x, z) && oaks(x, z));
          return { x, z, yaw: 0.6, pitch: 0.06 };
        },
      ],
      [
        'Under the beeches',
        () => {
          const [x, z] = seek(...C, (x, z) => thick(x, z) && deepness(x, z) > 0.8);
          return { x, z, yaw: 2.2, pitch: 0.08 };
        },
      ],
      [
        'An old one',
        () => {
          let b = null,
            d = 1e9;
          for (let i = Math.floor(s.X / OLD); i < (s.X + 2560) / OLD; i++)
            for (let j = Math.floor(s.Z / OLD); j < (s.Z + 2560) / OLD; j++) {
              const e = eldest(i, j);
              if (!e || !thick(e.x, e.z)) continue;
              const q = Math.hypot(e.x - C[0], e.z - C[1]);
              if (q < d) {
                d = q;
                b = e;
              }
            }
          return facing(b.x + 13, b.z + 6, b.x, b.z, 0.16);
        },
      ],
      [
        'By a brook',
        () => {
          const [x, z] = seek(
              ...C,
              (x, z) => {
                const b = brook(x, z);
                return b.d > b.w + 0.6 && b.d < b.w + 2;
              },
              9,
            ),
            e = 4,
            gx = Math.abs(bed(x + e, z)) - Math.abs(bed(x, z)),
            gz = Math.abs(bed(x, z + e)) - Math.abs(bed(x, z));
          return { x, z, yaw: Math.atan2(gz, -gx) + 0.5, pitch: -0.08 };
        },
      ],
      [
        'A glade',
        () => {
          const [x, z] = seek(
            ...C,
            (x, z) => glade(x, z) > 0.9 && glade(x + 7, z) > 0.6 && glade(x, z + 7) > 0.6,
          );
          return { x, z, yaw: 1, pitch: 0.04 };
        },
      ],
      ...s.places.map(p => [
        p.name + (p.folk ? KIND[s.folks[p.folk].sort] : ', empty when it all began'),
        () => along(p, 27),
      ]),
    ],
    seen = new Set();
  for (const q of s.ruins) {
    if (q.hidden || seen.has(q.type)) continue;
    seen.add(q.type);
    const a = q.yaw + (q.type === 'stair' || q.type === 'hall' ? Math.PI + 0.35 : 0.3);
    l.push([
      NAME[q.type],
      () => facing(q.x + Math.sin(a) * OFF[q.type], q.z + Math.cos(a) * OFF[q.type], q.x, q.z, 0.05),
    ]);
  }
  l.push(['On the road', () => facing(L[m][0], L[m][1], L[m + 1][0], L[m + 1][1])]);
  return l;
}
export function scenes({ st, body, skies, STOPS, visit, people }) {
  const scene = (name, n, T, sky = 'fair') => ({
    name,
    set() {
      skies.set(sky);
      skies.jump();
      st.T = Math.floor(st.T) + T;
      visit(STOPS.find(s => s[0].includes(n))[1]());
    },
    each: () => {
      body.vx = body.vz = 0;
    },
    end() {
      people.fray.clear();
    },
  });
  return [
    scene('Deep in the forest', 'Deep', 0.14),
    scene('Under the beeches', 'beeches', 0.3),
    scene('By a brook', 'brook', 0.1, 'misty'),
    scene('A glade', 'glade', 0.2),
    scene('A clearing at night', ', a clearing', 0.72),
    scene('The hall', 'hall is', 0.15),
  ];
}
export function tour(g) {
  const { st, STOPS, visit, skies, view, pass, people, fight, one, hands, meeting, beasts, update } = g,
    at = (T, sky = 'fair') => {
      st.T = Math.floor(st.T) + T;
      skies.set(sky);
      skies.jump();
    },
    go = ([name, to], T = 0.14) => ({
      name,
      seconds: 6,
      set() {
        at(T);
        visit(to());
      },
    }),
    find = n => STOPS.find(s => s[0].includes(n))[1],
    home = find(', a clearing');
  const beside = () => {
    const o = people.list
      .filter(q => !q.dead && q.world.age(q.p) > 18 && !q.party)
      .sort((a, b) => a.d - b.d)[0];
    if (o) visit({ x: o.x + 1.6, z: o.z + 0.6, yaw: Math.atan2(1.6, 0.6), pitch: -0.05 });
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
      name: 'A long run through the trees',
      go: 'jog',
      seconds: 18,
      set() {
        at(0.16);
        visit(STOPS[0][1]());
      },
    },
    ...STOPS.slice(1, -1).map(s => go(s)),
    {
      name: 'A long run down the road',
      go: 'jog',
      seconds: 18,
      set() {
        at(0.2);
        visit(STOPS.at(-1)[1]());
      },
    },
    {
      name: 'Deer',
      go: 'stay',
      seconds: 12,
      set() {
        at(0.12);
        visit(beasts.nearest());
      },
    },
    {
      name: 'Morning mist by a brook',
      set() {
        at(0.02, 'misty');
        visit(find('brook')());
      },
    },
    {
      name: 'Rain under the trees',
      set() {
        at(0.3, 'rain');
        visit(STOPS[0][1]());
      },
    },
    {
      name: 'Sunset in the forest',
      set() {
        at(0.605);
        visit(find('beeches')());
      },
    },
    {
      name: 'Night in the forest',
      set() {
        at(0.8);
        visit(STOPS[0][1]());
      },
    },
    {
      name: 'Wolves',
      go: 'stay',
      seconds: 14,
      set() {
        at(0.8);
        visit(STOPS[0][1]());
        beasts.packIn = -1;
        for (let i = 0; i < 60; i++) update(0.1);
      },
    },
    {
      name: 'Round the fire at night',
      set() {
        at(0.68);
        visit(home());
      },
    },
    {
      name: 'Talking to somebody',
      go: 'stay',
      seconds: 7,
      set() {
        at(0.2);
        visit(home());
        beside();
      },
    },
    {
      name: 'A fight',
      go: 'stay',
      seconds: 9,
      set() {
        at(0.22);
        visit(home());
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
      name: 'The clearing, six years later',
      set() {
        pass(576);
        at(0.15);
        visit(home());
      },
    },
    {
      name: 'The next shire',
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
        at(0.2);
        visit({ x: 41000, z: -27000, yaw: 0.4, pitch: 0 });
      },
    },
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
