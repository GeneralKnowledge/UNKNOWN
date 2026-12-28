// The people who live by themselves, and what they do with a day. Fishermen row out at first light, try a second place later in the
// morning and come home in the afternoon to mend their nets. Hunters go off into the woods by a different way every morning, and are back
// before dark to chop wood. Nobody has to be watching: where each of them is follows from the hour alone.
// outskirts.js has their houses and boats; here is only who lives in them.
import { People } from 'base/people.js';
import { GEAR } from 'base/crowd.js';
import { bearing } from 'base/world.js';
import { hash, lerp } from 'base/random.js';
import { sample, water } from './map.js';

const NAMES = [
  [
    'Ald',
    'Bren',
    'Cor',
    'Dag',
    'Edda',
    'Fenn',
    'Gar',
    'Hild',
    'Isk',
    'Jor',
    'Kett',
    'Lorn',
    'Mard',
    'Nev',
    'Orr',
    'Pell',
    'Rusk',
    'Sig',
    'Tor',
    'Wen',
  ],
  ['a', 'an', 'ek', 'en', 'eth', 'ic', 'ild', 'in', 'is', 'o', 'ow', 'ra', 'ric', 'wen'],
];
const TAG = 922,
  EMPTY = 45,
  WALK = 1.25,
  pick = (l, a, b) => l[Math.floor(hash(a, b, 1531) * l.length)],
  D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const SAY = {
  fisher: [
    'They bite before the sun is on the water. After that you are only sitting in a boat.',
    'My father had this boat. Most of it.',
    'It is deeper out there than you think. I ran out of rope once.',
    'You get used to the quiet. Then you go to town and cannot hear yourself.',
    'Mind the third board. And the one after it.',
    'Something took a net last spring, a whole net. I do not fish that end now.',
    'If it is fish you want, come back when I have some.',
    'Rain is good. Fish do not mind it, and nobody comes.',
  ],
  mate: [
    'Out there since before light. I can see the boat from here, so I do not worry.',
    'I mend, and the fish tear. That is the arrangement.',
    'Everything we own smells of it. You stop noticing.',
    'We had a road once. The lake moved, or the road did.',
  ],
  hunter: [
    'You walk like a cart. Everything within a mile knows you are here.',
    'I go a different way every day. They learn, if you do not.',
    'There was one with a white face, up by the old stones. I left it alone.',
    'Nobody comes here. That is what it is for.',
    'Two days without seeing anything, and then three at once. That is how it goes.',
    'Wolves keep to their side, mostly.',
    'If you see smoke, that is me. If you do not, that is me as well.',
    'Take a stick for the fire if you are cold. Not the split ones.',
  ],
};
export class Loners {
  // edge: the Outskirts whose houses they live in; ledger remembers whoever the traveller has killed.
  constructor(g, edge, day) {
    Object.assign(this, { g, edge, secs: day, folk: new Map(), floor: null });
    const def = { name: 'people who keep to themselves', wants: {}, arms: 0, dye: 0, sign: 3 },
      you = { alone: 0 };
    const world = (this.world = {
      tag: TAG,
      s: {
        people: {},
        folks: { alone: { leader: null, regard: {} } },
        parties: [],
        log: [],
        marks: [],
        places: {},
        roads: {},
        you,
        hour: 0,
      },
      set: { folks: { alone: def } },
      at: () => [],
      abroad: () => true,
      kin: () => 'human',
      age: p => -p.born,
      def: () => def,
      leader: () => null,
      fighters: () => [],
      own: () => you.alone,
      you: () => you.alone,
      wrong: (f, by) => {
        you.alone = Math.max(-1, you.alone + by);
      },
      strike: (p, hurt) => this.#struck(p, hurt),
      talk: (o, n) => this.#say(o, n),
    });
    this.people = new People(
      edge.stage,
      edge.homes,
      { up: (x, z) => this.floor ?? this.#under(x, z), clear: () => true },
      { day, max: 14 },
    );
    this.people.more = (add, now) => {
      for (const e of edge.lone.values()) this.#show(e, add, now);
    };
    void world;
  }
  // Who lives there: one, and by the water often two. Somebody else moves in some time after one was killed.
  who(e, i, day) {
    const dead = this.g.ledger.deeds({ kind: 'killed alone', to: e.o.id + '/' + i }, 9),
      last = dead[0];
    if (last && day - last.day < EMPTY) return null;
    const n = dead.length,
      id = (e.o.k % 9973) * 20 + (n % 10) * 2 + i;
    let p = this.world.s.people[id];
    if (!p)
      p = this.world.s.people[id] = {
        id,
        name: pick(NAMES[0], id, 1) + pick(NAMES[1], id, 2),
        folk: 'alone',
        job: i ? 'mate' : e.o.kind === 'fish' ? 'fisher' : 'hunter',
        home: null,
        health: 1,
        bold: 0.7 * hash(id, 3, 1532),
        born: -24 - 42 * hash(id, 4, 1532),
        grudge: {},
        parents: [],
        dye: pick([0, 6, 9, 10, 11, 12, 2, 14], id, 5),
        seat: e.o.id + '/' + i,
      };
    return p;
  }
  pair(e) {
    return e.o.kind === 'fish' && hash(e.o.k, 6, 1532) < 0.6;
  }
  // What is underfoot: the boards of a landing stage, or of the step before the door.
  #under(x, z) {
    for (const e of this.edge.lone.values()) {
      const { o } = e;
      if (o.kind !== 'fish' || Math.abs(o.x - x) > 32 || Math.abs(o.z - z) > 32) continue;
      const [u, v] = e.from(x, z),
        q = e.end;
      if (Math.abs(u - q.x) < 0.75 && v > q.z - 0.3 && v < q.top + 1.4)
        return o.y + q.y - Math.max(0, v - q.top) * 0.27;
      if (Math.abs(u) < q.half + 0.1 && v > q.deck[0] && v < q.deck[1]) return o.y + 0.32;
    }
    return this.edge.stage.clip.h(x, z);
  }

  // ------------------------------------------------------------------ a day, as a list of places: { t: when they set off for it, p: where, act, yaw, sit, gear, in: indoors }
  #plan(e, i, date) {
    const key = date + ',' + i;
    if (e.plans?.[i]?.key === key) return e.plans[i].l;
    const { o, to } = e,
      h = q => hash(o.k + i * 31, q + 10 * (date % 97), 1533),
      spot = s => to(s[0], s[1]),
      l = [],
      add = (t, p, more = {}) => l.push({ t, p, ...more }),
      face = (a, b) => Math.atan2(a[0] - b[0], a[1] - b[1]);
    if (o.kind === 'fish') {
      const q = e.end,
        door = spot(q.door),
        end = to(q.x, q.z + 0.7),
        rack = spot(q.rack),
        net = spot(q.net),
        seat = spot(q.seat),
        T = this.edge.hours(e, date),
        low = o.yaw,
        wood = spot(q.wood),
        go = D(door, end) / WALK / this.secs;
      add(-1, door, { in: true });
      if (!i) {
        add(T[0] - go - 0.004, end, { gear: GEAR.basket });
        add(T[0], end, { boat: true });
        add(T[5], end);
        add(T[5] + 0.002, rack, { act: 'hammering', yaw: e.yawTo(rack, q.rackAt), gear: GEAR.basket });
        add(T[5] + 0.05, net, { act: 'fixing-kneeling', yaw: e.yawTo(net, q.netAt) });
      } else {
        add(0.035 + 0.02 * h(1), end, { act: 'idle-foldarms', yaw: low });
        add(0.075, net, { act: 'fixing-kneeling', yaw: e.yawTo(net, q.netAt) });
        add(0.19 + 0.03 * h(2), wood, { act: 'chop-wood', gear: GEAR.tool, yaw: low + Math.PI });
        add(0.27, rack, { act: 'interact', yaw: e.yawTo(rack, q.rackAt), gear: GEAR.basket });
        add(0.33, seat, { act: 'sitting-idle', yaw: low });
        add(0.4 + 0.02 * h(3), net, { act: 'fixing-kneeling', yaw: e.yawTo(net, q.netAt) });
        add(T[4] - 0.004, end, { act: 'idle-listening', yaw: low });
        add(T[5] + 0.006, rack, { act: 'idle-talking', yaw: e.yawTo(rack, q.rackAt) + 0.8 });
      }
      add(0.655 + 0.01 * i, i ? to(q.seat[0] + 0.7, q.seat[1]) : seat, { act: 'sitting-idle', yaw: low });
      add(0.735 + 0.02 * h(4), door, { in: true });
    } else {
      const q = e.stack,
        door = spot(q.door),
        yard = to(q.door[0], q.door[1] - 4.5),
        chop = spot(q.chop),
        hide = spot(q.hide),
        seat = spot(q.seat);
      add(-1, door, { in: true });
      let t = 0.012 + 0.02 * h(1);
      add(t, yard, { act: 'idle-subtle', gear: GEAR.spear });
      t += 0.008;
      const round = h(2) < 0.12 ? null : this.#round(e, date, yard);
      if (round) {
        let was = yard;
        for (const [n, p] of round.entries()) {
          const k = h(20 + n);
          add(t, p, {
            gear: GEAR.spear,
            act: k < 0.3 ? 'kneel' : k < 0.5 ? 'idle-listening' : undefined,
            yaw: k < 0.5 ? k * 60 : undefined,
          });
          t += D(was, p) / WALK / this.secs + (k < 0.5 ? 0.007 + 0.012 * k : 0);
          was = p;
        }
        add(t, yard, { gear: GEAR.pack });
        t += D(was, yard) / WALK / this.secs;
      } else {
        add(0.05, seat, { act: 'sitting-idle', yaw: o.yaw });
        t = 0.3;
      }
      add((t += 0.004), hide, { act: 'hammering', yaw: e.yawTo(hide, q.hideAt), gear: GEAR.tool });
      if (t < 0.5) {
        add(0.5, seat, { act: 'sitting-idle', yaw: o.yaw });
        t = 0.53;
      }
      add((t += 0.05), chop, { act: 'chop-wood', gear: GEAR.tool, yaw: e.yawTo(chop, q.chopAt) });
      add(Math.max(0.68, t + 0.04), seat, { act: 'sitting-idle', yaw: o.yaw });
      add(0.75 + 0.02 * h(3), door, { in: true });
    }
    (e.plans ??= [])[i] = { key, l };
    return l;
  }
  // A way round through the woods that ends where it began, over dry ground that is not too steep.
  #round(e, date, home) {
    for (let k = 0; k < 14; k++) {
      const a = hash(e.o.k, (date % 991) + k * 7, 1534) * 6.283,
        R = (62 + 45 * hash(date % 991, e.o.k + k, 1534)) * (k > 7 ? 0.55 : 1),
        n = 13,
        cx = home[0] + Math.cos(a) * R,
        cz = home[1] + Math.sin(a) * R,
        l = [];
      for (let i = 1; i < n; i++) {
        const b = a + Math.PI + (((k % 2 ? 1 : -1) * i) / n) * 6.283,
          r = R * (1 + 0.16 * Math.sin(i * 2.3 + e.o.k));
        l.push([cx + Math.cos(b) * r, cz + Math.sin(b) * r]);
      }
      const all = [home, ...l, home];
      if (
        all.every((p, i) => {
          if (!i) return true;
          const w = all[i - 1];
          let y = sample(...w);
          for (let u = 0.2; u <= 1.001; u += 0.2) {
            const x = lerp(w[0], p[0], u),
              z = lerp(w[1], p[1], u),
              v = sample(x, z);
            if (Math.abs(v - y) > D(w, p) * 0.2 * 0.6 || water(x, z) > v - 0.1) return false;
            y = v;
          }
          return true;
        })
      )
        return l;
    }
    return null;
  }
  // Where one of them is now, or null when they are indoors.
  where(e, i, day) {
    const date = Math.floor(day),
      part = day - date,
      l = this.#plan(e, i, date);
    let k = l.length - 1;
    while (k > 0 && l[k].t > part) k--;
    const s = l[k],
      w = l[k - 1] ?? s,
      far = D(w.p, s.p),
      u = far < 0.1 ? 1 : Math.min(1, ((part - s.t) * this.secs * WALK) / far);
    if (s.boat) return { boat: true };
    if (u >= 1)
      return s.in
        ? null
        : {
            x: s.p[0],
            z: s.p[1],
            yaw: s.yaw ?? Math.atan2(w.p[0] - s.p[0], w.p[1] - s.p[1]),
            act: s.act,
            gear: s.gear === GEAR.basket ? GEAR.none : (s.gear ?? GEAR.none),
          };
    let x = lerp(w.p[0], s.p[0], u),
      z = lerp(w.p[1], s.p[1], u);
    const [a, b] = e.from(x, z),
      q = e.end ?? e.stack,
      W = q.half + 0.7,
      H = q.deep + 0.7;
    if (Math.abs(a) < W && Math.abs(b) < H && !(b < 0 && Math.abs(a - q.door[0]) < 0.9))
      [x, z] =
        H - Math.abs(b) < W - Math.abs(a) ? e.to(a, Math.sign(b || 1) * H) : e.to(Math.sign(a || 1) * W, b); // round the house, not through it
    for (const { d } of this.g.grove.around(x, z, 1.4)) {
      const c = Math.hypot(x - d.x, z - d.z),
        r = 1.25;
      if (c < r) {
        x = d.x + ((x - d.x) / (c || 1)) * r;
        z = d.z + ((z - d.z) / (c || 1)) * r;
      }
    }
    return { x, z, yaw: Math.atan2(w.p[0] - s.p[0], w.p[1] - s.p[1]), gear: s.gear ?? GEAR.none };
  }
  #show(e, add, day) {
    e.home = false;
    for (let i = 0; i < (this.pair(e) ? 2 : 1); i++) {
      const p = this.who(e, i, day);
      if (!p) continue;
      const o = this.where(e, i, day);
      if (!o || !o.boat) e.home = true;
      if (!o) continue;
      if (o.boat) {
        const b = e.boat;
        if (!b) continue;
        const c = Math.cos(b.yaw),
          s = Math.sin(b.yaw);
        this.floor = b.y - 0.05;
        this.people.fray.delete(TAG * 1e5 + p.id);
        add(this.world, p, {
          x: b.x + 0.42 * s,
          z: b.z + 0.42 * c,
          yaw: b.yaw + Math.PI,
          act: 'sitting-idle',
          rides: true,
          gear: GEAR.none,
          doing: 'fishing',
        });
        this.floor = null;
      } else add(this.world, p, { ...o, doing: p.job });
    }
  }
  // Whether the boat goes out that day: not when the one who rows it is dead.
  rows(e, day) {
    return !!this.who(e, 0, day);
  }
  update(dt, day, st, playing) {
    this.world.s.hour = day * 24;
    this.people.update(dt, day, st, playing);
  }
  #struck(p, hurt) {
    p.health -= hurt;
    this.world.wrong('alone', -0.3);
    bearing.of?.wicked(p.health < 0.05 ? 0.2 : 0.05);
    if (p.health > 0.05) return false;
    const day = this.g.date(),
      { st } = this.g;
    p.dead = day;
    this.g.ledger.note('killed alone', Math.floor(day), st.x, st.z, {
      by: 'you',
      to: p.seat,
      name: p.name,
      w: 3,
    });
    return true;
  }
  #say({ p }, n) {
    const gone = this.g.ledger.deeds({ kind: 'killed alone', to: p.seat }, 1)[0];
    if (this.world.s.you.alone < -0.2) return 'Go away. Please.';
    if (gone && n === 0) return 'It stood empty when I came. There was still a cup on the table.';
    const l = SAY[p.job];
    return l[(n + Math.floor(hash(p.id, 7, 1532) * l.length)) % l.length];
  }
}
