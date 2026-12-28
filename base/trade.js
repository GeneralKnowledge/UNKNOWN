// Trade over a whole map, and everything that hangs on it: farms send food to towns, towns send what they make to a city, cities trade with
// each other, all of it on real roads with real carts. Gangs live off the carts. Those who lost them send somebody after whoever did it,
// and more, and better armed, each time that fails. Cities have a ruler, a commander, an armoury and so many men, and may come to blows.
// Nothing here is a story. There are only these rules, the same for a gang and for whoever is playing ('you'); what comes of them is
// whatever comes of them. It knows nothing of drawing, needs nobody watching, and everything it remembers is plain data in `s`.
//
// set: { sides: { id: { name, seat: a node } }, nodes: [{ id, name, kind: 'farm'|'town'|'city', x, z, side, craft: 'wood'|'iron', to: the node it sells to }],
//   roads: [{ a, b, way: [[x, z], ...], king }] a and b nodes or crossings, lairs: [[x, z], ...] where a gang could hide, solid: [[x, z, r], ...] what is walked round,
//   names: [first parts, last parts] }
import { YEAR } from './world.js';
import { draw } from './random.js';
const STEPS = 96,
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const GOODS = ['food', 'wood', 'iron', 'wares'];
// What kind of fighter: how much they can take, how hard they hit, how much of a blow gets through, and what it costs the armoury to fit one out.
export const TIERS = [
  { hp: 0.6, hit: 0.1, soft: 1, arms: 0 },
  { hp: 0.95, hit: 0.2, soft: 1, arms: 0 },
  { hp: 1.25, hit: 0.27, soft: 0.95, arms: 0.5 },
  { hp: 1.3, hit: 0.28, soft: 0.8, arms: 1 },
  { hp: 1.6, hit: 0.34, soft: 0.55, arms: 2 },
];
// Who is sent after somebody, by how badly they are wanted.
export const RANKS = [
  { heat: 0.8, n: 1, tier: 2, name: 'a bounty hunter' },
  { heat: 2.2, n: 3, tier: 2, name: 'bounty hunters' },
  { heat: 4.5, n: 6, tier: 3, name: 'city guards', city: true },
  { heat: 8, n: 10, tier: 4, name: "the king's guards", city: true },
  { heat: 13, n: 20, tier: 4, name: 'half the garrison', city: true },
];
const ARMED = new Set(['patrol', 'hunters', 'host']);

export class Trade {
  constructor(set, ledger, seed = 1, state = null, day = 0) {
    this.set = set;
    this.ledger = ledger;
    this.node = Object.fromEntries(set.nodes.map(n => [n.id, n]));
    this.ways = set.roads.map(r => {
      let l = 0;
      const d = [0];
      for (let i = 1; i < r.way.length; i++)
        d.push((l += Math.hypot(r.way[i][0] - r.way[i - 1][0], r.way[i][1] - r.way[i - 1][1])));
      return { ...r, d, long: l };
    });
    this.known = new Map();
    this.ends = {};
    this.ways.forEach((w, i) => {
      (this.ends[w.a] ??= []).push([i, w.b]);
      (this.ends[w.b] ??= []).push([i, w.a]);
    });
    this.you = null;
    this.near = () => false;
    this.sides = Object.keys(set.sides);
    if (state) {
      this.s = state;
      state.seed ??= state.rnd; // a save from before chance had streams
      for (const p of state.parties) this.#join(p);
      for (const n of set.nodes) state.nodes[n.id] ??= this.#place(n);
    } else this.#begin(seed, day);
  }
  // Chance, a stream for each kind of thing (random.js).
  r(of) {
    return draw(this.s, of);
  }
  one(of, l) {
    return l[Math.floor(this.r(of) * l.length)];
  }
  get day() {
    return this.s.t / STEPS;
  }
  #place(n) {
    return {
      side: n.side,
      stock: {
        food: n.kind === 'city' ? 120 : n.kind === 'town' ? 30 : 8,
        wood: n.kind === 'city' ? 20 : 0,
        iron: n.kind === 'city' ? 20 : 0,
        wares: 0,
      },
      hunger: 0,
      out: 0,
      missed: null,
      folk: n.kind === 'city' ? 1000 : n.kind === 'town' ? 38 : 8,
      loyal: 0.6,
      trader: null,
      wary: 0,
    };
  }
  #begin(seed, day) {
    const s = (this.s = {
      seed,
      luck: {},
      t: Math.floor(day * STEPS),
      next: 1,
      nodes: {},
      sides: {},
      parties: [],
      gangs: [],
      fights: [],
      scenes: [],
      wanted: {},
      war: null,
      busy: {},
      risk: {},
      tally: { carts: 0, sold: 0, lost: 0 },
      dead: 0,
    });
    for (const n of this.set.nodes) s.nodes[n.id] = this.#place(n);
    for (const id of this.sides) {
      s.sides[id] = { men: 80, arms: 110, fear: 0.1, uproar: 0, weary: 0, regard: {}, last: {} };
      for (const o of this.sides) if (o !== id) s.sides[id].regard[o] = -0.1;
      s.wanted[id] = {};
      this.#crown(id, 'ruler');
      this.#crown(id, 'commander');
    }
    for (let i = 0; i < 3; i++) this.#gather();
  }
  // Whoever drives for a place is somebody, with people at home. When they are killed it is one of those who may go after whoever did it, and nobody drives until there is another.
  #trader(id, heir) {
    const N = this.s.nodes[id],
      b = this.name();
    return (N.trader = {
      name: heir ?? this.name(),
      kin: [
        {
          name: b,
          is: this.one('people', ['brother', 'sister', 'son', 'daughter', 'father', 'mother']),
          bold: this.r('people'),
        },
        ...(this.r('people') < 0.6
          ? [
              {
                name: this.name(),
                is: this.one('people', ['son', 'daughter', 'cousin']),
                bold: this.r('people'),
              },
            ]
          : []),
      ],
      trips: 0,
      brave: 0.3 + 0.7 * this.r('people'),
      since: this.day,
    });
  }
  // of: whoever makes somebody up for a purpose of their own, such as a mission, has a stream of their own too.
  name(of = 'names') {
    return this.one(of, this.set.names[0]) + this.one(of, this.set.names[1]);
  }
  #crown(id, what) {
    const S = this.s.sides[id],
      p = {
        name: this.name(),
        age: 28 + 30 * this.r('rulers'),
        bold: this.r('rulers'),
        just: this.r('rulers'),
        greed: this.r('rulers'),
        skill: this.r('rulers'),
        since: this.day,
      };
    S[what] = p;
    return p;
  }
  #man(tier, o = {}) {
    return { i: this.s.next++, n: this.name(), tier, hp: TIERS[tier].hp, ...o };
  }
  note(kind, at, o) {
    return this.ledger?.note(kind, Math.floor(this.day), at.x, at.z, o);
  }

  // ---------------------------------------------------------------- roads
  route(a, b) {
    const key = a + '>' + b,
      was = this.known.get(key);
    if (was !== undefined) return was;
    const best = new Map([[a, 0]]),
      by = new Map(),
      todo = [a];
    while (todo.length) {
      let k = 0;
      for (let i = 1; i < todo.length; i++) if (best.get(todo[i]) < best.get(todo[k])) k = i;
      const n = todo.splice(k, 1)[0];
      if (n === b) break;
      for (const [i, o] of this.ends[n] ?? []) {
        const c = best.get(n) + this.ways[i].long * (1 + 1.6 * (this.s.risk?.[i] ?? 0));
        if (c < (best.get(o) ?? 1e9)) {
          best.set(o, c);
          by.set(o, [n, i]);
          if (!todo.includes(o)) todo.push(o);
        }
      }
    }
    let l = null;
    if (by.has(b)) {
      l = [];
      for (let n = b; n !== a; n = by.get(n)[0]) {
        const i = by.get(n)[1];
        l.unshift([i, this.ways[i].b === n ? 1 : 0]);
      }
    }
    this.known.set(key, l);
    return l;
  }
  on(i, m) {
    const w = this.ways[i];
    m = clamp(m, 0, w.long);
    let k = 1;
    while (k < w.d.length - 1 && w.d[k] < m) k++;
    const u = (m - w.d[k - 1]) / (w.d[k] - w.d[k - 1] || 1),
      A = w.way[k - 1],
      B = w.way[k];
    return { x: A[0] + (B[0] - A[0]) * u, z: A[1] + (B[1] - A[1]) * u };
  }
  // The nearest bit of road: { i, m: how far along it, d: how far off }
  nearest(x, z) {
    let best = { d: 1e9 };
    this.ways.forEach((w, i) => {
      for (let k = 1; k < w.way.length; k++) {
        const A = w.way[k - 1],
          B = w.way[k],
          dx = B[0] - A[0],
          dz = B[1] - A[1],
          u = clamp(((x - A[0]) * dx + (z - A[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1),
          d = Math.hypot(x - A[0] - dx * u, z - A[1] - dz * u);
        if (d < best.d) best = { i, m: w.d[k - 1] + u * (w.d[k] - w.d[k - 1]), d };
      }
    });
    return best;
  }
  nearNode(at, test = () => true) {
    let b = null,
      e = 1e9;
    for (const n of this.set.nodes) {
      const d = D(n, at);
      if (d < e && test(n)) {
        e = d;
        b = n;
      }
    }
    return b;
  }

  // ---------------------------------------------------------------- whoever is out
  #send(kind, side, from, o = {}) {
    const n = typeof from === 'string' ? this.node[from] : from,
      p = {
        id: this.s.next++,
        kind,
        side,
        x: n.x,
        z: n.z,
        px: n.x,
        pz: n.z,
        from: n.id,
        men: [],
        load: {},
        wait: 0,
        ...o,
      };
    if (p.to && !p.goal) {
      const l = this.route(p.from, p.to);
      if (!l) return null;
      p.legs = l;
      p.leg = 0;
      p.gone = 0;
    }
    p.count = p.men.length;
    this.s.parties.push(p);
    return p;
  }
  #end(p) {
    this.s.parties = this.s.parties.filter(o => o !== p);
  }
  party(id) {
    return this.s.parties.find(p => p.id === id);
  }
  alive(p) {
    return p.men.filter(m => m.hp > 0);
  }
  skill(p) {
    const S = this.s.sides[p.side];
    return S ? (S.commander ? 0.78 + 0.45 * S.commander.skill : 0.65) * (1 - 0.35 * S.uproar) : 1;
  }
  might(p) {
    let v = 0;
    for (const m of p.men) if (m.hp > 0) v += (m.hp * TIERS[m.tier].hit) / TIERS[m.tier].soft;
    return v * 8 * this.skill(p);
  }
  hidden(p) {
    return p.kind === 'gang' && p.lying && !p.fight;
  }
  back(p) {
    if (p.gang) {
      const g = this.gang(p.gang);
      if (g) {
        p.goal = [g.x, g.z];
        p.legs = null;
        p.lying = false;
        p.homeward = true;
        return;
      }
    }
    p.homeward = true;
    p.after = null;
    const home = this.node[p.from] ?? this.nearNode(p, n => this.s.nodes[n.id].side === p.side);
    if (p.legs && p.leg >= p.legs.length && p.at) {
      const l = this.route(p.at, home.id);
      if (l) {
        p.legs = l;
        p.leg = 0;
        p.gone = 0;
        p.goal = null;
        p.to = home.id;
        return;
      }
    }
    p.legs = null;
    p.goal = [home.x, home.z];
    p.to = home.id;
  }
  #walk(p, far) {
    p.px = p.x;
    p.pz = p.z;
    if (p.legs && !p.goal) {
      const L = p.legs[p.leg];
      if (!L) return this.#arrive(p);
      const w = this.ways[L[0]];
      p.gone += far;
      const q = this.on(L[0], L[1] ? p.gone : w.long - p.gone);
      p.x = q.x;
      p.z = q.z;
      if (p.kind === 'cart') this.#ford(L, w, p, far);
      if (p.gone >= w.long) {
        p.gone = 0;
        p.leg++;
        p.at = L[1] ? w.b : w.a;
        this.s.busy[L[0]] = (this.s.busy[L[0]] ?? 0) + (p.kind === 'cart' ? 1 : 0);
        if (p.leg >= p.legs.length) this.#arrive(p);
      }
      return;
    }
    if (!p.goal) return;
    let dx = p.goal[0] - p.x,
      dz = p.goal[1] - p.z;
    const d = Math.hypot(dx, dz);
    if (d <= far) {
      p.x = p.goal[0];
      p.z = p.goal[1];
      return this.#arrive(p);
    }
    dx /= d;
    dz /= d;
    let x = p.x + dx * far,
      z = p.z + dz * far;
    for (const [a, b, r] of this.set.solid) {
      const u = x - a,
        v = z - b,
        e = Math.hypot(u, v);
      if (e < r && Math.hypot(p.goal[0] - a, p.goal[1] - b) > r) {
        const s = u * dz - v * dx > 0 ? 1 : -1,
          t = Math.atan2(v, u) - (s * far) / r;
        x = a + Math.cos(t) * (r + 0.5);
        z = b + Math.sin(t) * (r + 0.5);
      }
    }
    p.x = x;
    p.z = z;
  }

  // Water across a road (set.fords: [{ x, z }]). Without a bridge a cart is unloaded, carried through and loaded again, and some of the grain gets wet.
  #ford(L, w, p, far) {
    this.fords ??= (this.set.fords ?? []).map(f => ({ ...f, ...this.nearest(f.x, f.z) }));
    for (const f of this.fords) {
      if (f.i !== L[0] || f.d > 30) continue; // the water is on some other road
      const m = L[1] ? f.m : w.long - f.m;
      if (m > p.gone || m <= p.gone - far) continue;
      if (this.bridged?.(f, p)) continue;
      p.wait = 10;
      if (p.load.food) p.load.food *= 0.9;
    }
  }

  // ---------------------------------------------------------------- time
  advance(day, most = 1e9) {
    const to = Math.floor(day * STEPS);
    let n = 0;
    while (this.s.t < to && n < most) {
      this.#step();
      n++;
    }
    return this.s.t >= to;
  }
  // How far between the last step and this one a moment is, for whoever draws it.
  part(day) {
    return clamp(day * STEPS - this.s.t, 0, 1);
  }
  where(p, day) {
    const u = this.part(day),
      dx = p.x - p.px,
      dz = p.z - p.pz;
    return {
      x: p.px + dx * u,
      z: p.pz + dz * u,
      yaw: Math.hypot(dx, dz) > 0.5 ? (p.yaw = Math.atan2(-dx, -dz)) : (p.yaw ?? 0),
      still: Math.hypot(dx, dz) < 0.5,
    };
  }
  light() {
    const h = this.day % 1;
    return h > 0.005 && h < 0.66;
  }
  #step() {
    const { s } = this;
    s.t++;
    const light = this.light();
    for (const p of [...s.parties]) {
      if (!s.parties.includes(p)) continue;
      if (p.fight) {
        p.px = p.x;
        p.pz = p.z;
        continue;
      }
      if (!p.men.some(m => m.hp > 0)) {
        this.#end(p);
        continue;
      }
      this.#mind(p, light);
    }
    for (const f of [...s.fights])
      if (!this.near(f.x, f.z)) {
        for (let i = 0; i < 60 && s.fights.includes(f); i++) this.round(f);
      }
    this.#meet();
    if (s.t % STEPS === 0) this.#dawn();
  }
  #mind(p, light) {
    const { s } = this,
      slow = p.kind === 'cart' ? 24 : p.kind === 'host' ? 25 : p.kind === 'flight' ? 60 : 29;
    if (p.held) {
      p.px = p.x;
      p.pz = p.z;
      return;
    } // held: somebody near is dealing with them, and the game says where they are
    if (p.wait > 0) {
      p.wait--;
      p.px = p.x;
      p.pz = p.z;
      if (p.lying && p.wait <= 0) this.back(p);
      return;
    }
    if (p.kind === 'hunters' || p.kind === 'gang' || p.kind === 'flight' || light) {
      if (p.after) this.#track(p);
      const you =
        p.after === 'you' && this.you && !p.homeward && Math.hypot(this.you.x - p.x, this.you.z - p.z) < 170;
      this.#walk(p, you ? 62 : slow);
    } else {
      p.px = p.x;
      p.pz = p.z;
    }
    p.camp = !light && !['hunters', 'gang', 'flight'].includes(p.kind);
  }
  // After somebody: to where they were last seen, and from there wherever they are to be found, if they are near enough to be found.
  #track(p) {
    const { s } = this,
      W = s.wanted[p.side]?.[p.after];
    if (!W || this.day - p.since > 4) return this.back(p);
    const at = this.whereis(p.after),
      near = at && Math.hypot(at.x - p.x, at.z - p.z) < 260 + 25 * W.heat;
    if (near) {
      W.last = [at.x, at.z];
      p.goal = [at.x, at.z];
      p.legs = null;
      return;
    }
    if (!p.goal || Math.hypot(p.goal[0] - p.x, p.goal[1] - p.z) < 30) {
      if (p.looked > 5) return this.back(p);
      p.looked = (p.looked ?? 0) + 1;
      const a = this.r('feuds') * 6.283,
        l = 100 + 220 * this.r('feuds');
      p.goal = [W.last[0] + Math.sin(a) * l, W.last[1] + Math.cos(a) * l];
      p.legs = null;
    }
  }
  // A gang that is out is the gang itself: the same people, in one list. A save writes that list down twice, so it is made one again here.
  #join(p) {
    const g = p.gang && this.gang(p.gang);
    if (!g) return;
    const same = p.men.length === g.men.length && p.men.every((m, i) => m.i === g.men[i].i);
    p.men = same ? g.men : p.men.map(m => g.men.find(o => o.i === m.i) ?? m);
  }
  whereis(who) {
    if (who === 'you') return this.you;
    const g = this.gang(who);
    if (!g) return null;
    return s_party(this.s, g) ?? g;
  }
  gang(id) {
    return this.s.gangs.find(g => g.id === id);
  }

  // ---------------------------------------------------------------- arriving
  #arrive(p) {
    const { s } = this;
    if (p.after && !p.homeward) {
      p.goal = null;
      return;
    }
    if (p.kind === 'gang') {
      const g = this.gang(p.gang);
      if (p.homeward || !g) {
        if (g) {
          for (const k of GOODS) g.loot += p.load[k] ?? 0;
          g.men = this.alive(p);
          g.hoard ??= {};
          for (const k of GOODS) g.hoard[k] = (g.hoard[k] ?? 0) + (p.load[k] ?? 0);
        }
        return this.#end(p);
      }
      p.lying = true;
      p.goal = null;
      p.wait = 60 + Math.floor(70 * this.r('gangs'));
      return;
    }
    const n = this.node[p.to],
      N = s.nodes[p.to];
    if (p.homeward || p.kind === 'flight') {
      const S = s.sides[p.side];
      if (S && ARMED.has(p.ran ?? p.kind) && !p.feud && !p.militia) {
        S.men += this.alive(p).length;
        for (const m of this.alive(p)) S.arms += TIERS[m.tier].arms;
      }
      if (p.news) for (const c of p.news) this.#told(c);
      if (N) for (const k of GOODS) N.stock[k] += p.load[k] ?? 0; // what a cart could not sell, or what guards have won back
      if (s.nodes[p.from] && p.kind === 'cart') s.nodes[p.from].out = 0;
      return this.#end(p);
    }
    if (p.kind === 'cart' && N) {
      let got = 0;
      for (const k of GOODS) {
        N.stock[k] += p.load[k] ?? 0;
        got += p.load[k] ?? 0;
        p.load[k] = 0;
      }
      N.missed = null;
      if (N.side !== p.side)
        for (const [a, b] of [
          [N.side, p.side],
          [p.side, N.side],
        ])
          this.regard(a, b, 0.006);
      if (p.news) {
        for (const c of p.news) this.#told(c);
        p.news = null;
      }
      p.load.wares = Math.min(N.stock.wares, got * 0.3);
      N.stock.wares -= p.load.wares;
      p.wait = 5;
      s.tally.sold++;
      const T = s.nodes[p.from]?.trader;
      if (T) T.trips++;
      this.onSold?.(p, n, got);
      return this.back(p);
    }
    if (p.kind === 'patrol') {
      if (p.scene) {
        p.wait = 10;
        p.scene = false;
        p.homeward = false;
        p.goal = null;
        p.legs = null;
        p.to = p.from;
        p.turned = true;
        return this.back(p);
      }
      p.turned ? this.#end(p) : ((p.turned = true), (p.wait = 6), this.back(p));
      return;
    }
    if (p.kind === 'host') return this.#assault(p);
    this.back(p);
  }

  // ---------------------------------------------------------------- who meets whom
  #meet() {
    const { s } = this,
      l = s.parties;
    for (let i = 0; i < l.length; i++)
      for (let j = i + 1; j < l.length; j++) {
        const a = l[i],
          b = l[j];
        if (a.fight || b.fight || (a.side === b.side && !a.gang && !b.gang)) continue;
        const d = D(a, b);
        if (d > 95) continue;
        if (a.gang) this.#ambush(a, b, d);
        else if (b.gang) this.#ambush(b, a, d);
        else this.#eye(a, b, d);
      }
    if (s.scenes.length)
      for (const p of l)
        if (ARMED.has(p.kind) && !p.fight)
          for (const c of s.scenes) if (c.side === p.side && !c.seen && D(p, c) < 80) this.#look(p, c);
  }
  #ambush(g, o, d) {
    if (o.gang) return;
    const lying = this.hidden(g),
      us = this.might(g),
      them = this.might(o);
    if (o.kind === 'flight') return;
    if (ARMED.has(o.kind)) {
      const wanted = o.after === g.gang || (this.s.wanted[o.side]?.[g.gang]?.heat ?? 0) > 0.3;
      if (d < (o.after === g.gang ? 60 : lying ? 24 : 55) && wanted) return this.fight(o, g);
      if (!lying && us > them * 1.6 && d < 45) this.fight(g, o);
      return;
    }
    if (d < 42 && (lying || !g.homeward) && us > them * 0.75) this.fight(g, o);
  }
  // Two companies of different cities, each with its own opinion of the other.
  #eye(a, b, d) {
    if (d > 60) return;
    const { s } = this,
      war = this.atWar(a.side, b.side);
    if (!s.sides[a.side] || !s.sides[b.side]) return;
    if (war && (ARMED.has(a.kind) || ARMED.has(b.kind))) {
      const [x, y] = ARMED.has(a.kind) ? [a, b] : [b, a];
      if (this.might(x) > this.might(y) * 0.6) return this.fight(x, y);
      return;
    }
  }
  // At a place where one's own people were killed and nobody knows who did it: whoever else is standing about there with a weapon had better have an answer.
  #look(p, c) {
    const { s } = this,
      S = s.sides[p.side],
      bold = S.ruler?.bold ?? 0.5;
    for (const o of s.parties) {
      if (o.side === p.side || (!ARMED.has(o.kind) && !o.gang) || o.fight || this.hidden(o) || D(o, p) > 110)
        continue;
      c.seen = true;
      if (o.gang) {
        this.#told({ side: p.side, by: o.gang, x: c.x, z: c.z, w: c.w });
        return this.fight(p, o);
      }
      this.regard(p.side, o.side, -0.16 * c.w);
      const e = this.note('accused', c, { by: p.side, to: o.side, w: 2 });
      p.blames = e?.id;
      if (this.r('rulers') < 0.35 + 0.4 * bold - 0.8 * (S.regard[o.side] ?? 0)) this.fight(p, o);
      return;
    }
    const y = this.you;
    if (y && y.armed !== false && Math.hypot(y.x - p.x, y.z - p.z) < 70 && this.near(p.x, p.z)) {
      c.seen = true;
      this.#told({ side: p.side, by: 'you', x: c.x, z: c.z, w: c.w });
      this.onBlamed?.(p, c);
      return;
    }
    if (this.day - c.day > 6) c.seen = true;
  }

  // ---------------------------------------------------------------- fights
  fight(a, b) {
    const f = {
      id: this.s.next++,
      a: a.id,
      b: b.id,
      x: (a.x + b.x) / 2,
      z: (a.z + b.z) / 2,
      day: this.day,
      n: [this.alive(a).length, this.alive(b).length],
    };
    a.fight = b.fight = f.id;
    a.lying = b.lying = false;
    a.camp = b.camp = false;
    this.s.fights.push(f);
    this.onFight?.(f, a, b);
    return f;
  }
  // One exchange of blows. A game that shows a fight calls this every second or two; otherwise it is all over at once.
  round(f) {
    const a = this.party(f.a),
      b = this.party(f.b);
    if (!a || !b) return this.#over(f, a ?? b, null);
    const hit = (us, them, k) => {
      const foes = this.alive(them);
      for (const m of this.alive(us)) {
        if (!foes.length) return;
        if (this.r('fights') > 0.42) continue;
        const o = foes[Math.floor(this.r('fights') * foes.length)];
        this.wound(them, o, TIERS[m.tier].hit * (0.6 + 0.9 * this.r('fights')) * k * TIERS[o.tier].soft);
        if (o.hp <= 0) foes.splice(foes.indexOf(o), 1);
      }
    };
    hit(a, b, this.skill(a));
    hit(b, a, this.skill(b));
    const x = this.might(a),
      y = this.might(b),
      A = this.alive(a).length,
      B = this.alive(b).length;
    if (!A || !B) return this.#over(f, A ? a : b, A ? b : a, !A && !B);
    if (B / f.n[1] < 0.4 && y < x * 0.6) return this.#over(f, a, b);
    if (A / f.n[0] < 0.4 && x < y * 0.6) return this.#over(f, b, a);
  }
  wound(p, m, n) {
    m.hp -= n;
    if (m.hp > 0) return false;
    m.hp = 0;
    this.s.dead++;
    this.onDeath?.(p, m);
    return true;
  }
  #over(f, won, lost, both) {
    const { s } = this;
    s.fights = s.fights.filter(o => o !== f);
    if (won) won.fight = null;
    if (!lost) return;
    lost.fight = null;
    const left = this.alive(lost),
      S = s.sides[lost.side],
      n = lost.men.length - left.length,
      W = s.sides[won.side];
    lost.men = left;
    const fell = won.men.length - this.alive(won).length;
    won.men = this.alive(won);
    if (S) {
      S.fear = Math.min(1, S.fear + 0.12);
      S.weary += 0.011 * n;
    }
    if (W) W.weary += 0.011 * fell;
    const at = { x: f.x, z: f.z },
      who = p => p.gang ?? p.side;
    const e = this.note(lost.kind === 'cart' ? 'robbed' : 'fight', at, {
      by: who(won),
      to: who(lost),
      dead: n + fell,
      w: n + fell > 7 ? 2 : 1,
      goods: lost.kind === 'cart' ? Object.keys(lost.load).filter(k => lost.load[k] > 1) : undefined,
      node: lost.kind === 'cart' ? (lost.homeward ? lost.to : lost.from) : undefined,
    });
    this.onOver?.(f, won, lost, e);
    if (won.gang || W) {
      for (const k of GOODS) {
        won.load[k] = (won.load[k] ?? 0) + (lost.load[k] ?? 0);
        lost.load[k] = 0;
      }
    }
    if (lost.kind === 'cart') {
      s.tally.lost++;
      const q = this.nearest(f.x, f.z);
      if (q.d < 80) s.risk[q.i] = Math.min(1.5, (s.risk[q.i] ?? 0) + 0.35);
    }
    if (lost.kind === 'cart' && lost.from && s.nodes[lost.from]) {
      this.#mourn(lost, who(won), at, left.length > 0, e);
      s.nodes[lost.from].out = 0;
      s.nodes[lost.from].missed = { day: this.day, x: f.x, z: f.z, by: who(won), food: true };
      const N = s.nodes[lost.to];
      if (N) N.missed = { day: this.day, x: f.x, z: f.z, by: who(won) };
    }
    if (S && lost.side !== won.side)
      this.crime(
        lost.side,
        won.gang ?? won.side,
        f.x,
        f.z,
        lost.kind === 'cart' ? 1 : 0.35 * n,
        left.length ? lost : null,
        e,
      );
    if (W && won.side !== lost.side && lost.gang) {
      const g = this.gang(lost.gang);
      if (g && !left.length) this.#broken(g, won.side);
      else if (won.after === lost.gang) s.wanted[won.side][lost.gang].heat *= 0.6;
    }
    if (W && S && won.side !== lost.side)
      for (const [x, y] of [
        [lost.side, won.side],
        [won.side, lost.side],
      ])
        this.regard(x, y, -0.05 * (n + fell));
    if (W && lost.gang && won.kind === 'cart')
      (won.news ??= []).push({ side: won.side, by: lost.gang, x: f.x, z: f.z, w: 0.4 });
    if (left.length) {
      if (lost.gang) this.back(lost);
      else {
        const h = this.nearNode(lost, q => s.nodes[q.id].side === lost.side);
        if (lost.kind === 'cart' || lost.kind === 'patrol') this.#run(lost);
        lost.after = null;
        lost.legs = null;
        lost.goal = [h.x, h.z];
        lost.to = h.id;
        lost.homeward = true;
      }
    } else this.#end(lost);
    if (both) this.#end(won);
    else if (won.gang) {
      won.held = false;
      this.back(won);
    } else if (won.after) won.goal = null;
    else if (won.kind === 'host' && won.siege) this.#taken(won);
    else if (won.goal && !won.legs) {
      /* goes on across country */
    }
  }
  // They run for it. `ran`: what they were, so that soldiers are soldiers again when they get home.
  #run(p) {
    p.ran ??= p.kind;
    p.kind = 'flight';
  }
  // A driver who did not come home: somebody there may not leave it at that, if anybody knows who it was.
  #mourn(p, by, at, known, e) {
    const { s } = this,
      N = s.nodes[p.from],
      T = N?.trader;
    if (!T || p.men.some(m => m.n === T.name && m.hp > 0)) return;
    N.folk = Math.max(1, N.folk - 1);
    N.trader = null;
    N.lost = { name: T.name, day: this.day, by: known ? by : null };
    const k = this.note('trader killed', at, {
        by,
        to: p.from,
        name: T.name,
        why: e?.id,
        trips: T.trips,
        w: 2,
      }),
      a = T.kin.find(k => k.bold > 0.45);
    N.kin = T.kin;
    if (known && a)
      (s.feuds ??= []).push({
        node: p.from,
        side: N.side,
        by,
        name: a.name,
        is: a.is,
        of: T.name,
        at: [at.x, at.z],
        from: this.day + 1 + 2 * this.r('feuds'),
        why: k?.id,
      });
  }
  #avenge() {
    // two or three of them, badly armed and with nothing to lose
    const { s } = this;
    for (const f of [...(s.feuds ?? [])]) {
      if (f.from > this.day) continue;
      s.feuds.splice(s.feuds.indexOf(f), 1);
      if (f.by !== 'you' && !this.gang(f.by)) continue;
      const n = this.node[f.node];
      this.want(f.side, f.by, 0.3, ...f.at);
      const p = this.#send('hunters', f.side, n, {
        after: f.by,
        goal: [...f.at],
        since: this.day,
        rank: 0,
        feud: { name: f.name, is: f.is, of: f.of },
        men: [
          this.#man(2, { n: f.name }),
          ...Array.from({ length: Math.floor(3 * this.r('feuds')) }, () => this.#man(1)),
        ],
      });
      if (p)
        this.note('sworn', n, { by: f.node, to: f.by, name: f.name, is: f.is, of: f.of, why: f.why, w: 2 });
    }
  }
  // Somebody did something to one side's people. teller: a party that lived to tell of it; without one, nobody knows who it was, only where.
  crime(side, by, x, z, w, teller, e) {
    const { s } = this,
      S = s.sides[side];
    if (!S || w <= 0) return;
    S.fear = Math.min(1, S.fear + 0.1 * w);
    const c = { side, by, x, z, w, day: this.day, e: e?.id };
    if (teller) (teller.news ??= []).push(c);
    else {
      s.scenes.push({ side, x, z, w, day: this.day });
      if (s.scenes.length > 24) s.scenes.shift();
    }
  }
  #told(c) {
    if (this.sides.includes(c.by)) {
      if (c.by !== c.side) this.regard(c.side, c.by, -0.12 * c.w);
      return;
    }
    this.want(c.side, c.by, c.w, c.x, c.z);
  }
  want(side, by, w, x, z) {
    const L = this.s.wanted[side];
    if (!L) return;
    const W = (L[by] ??= { heat: 0, last: [x, z], since: this.day });
    W.heat = Math.min(24, W.heat + w);
    W.last = [x, z];
    this.onWanted?.(side, by, W);
  }
  regard(a, b, by) {
    const F = this.s.sides[a]?.regard;
    if (F && b in F) F[b] = clamp(F[b] + by, -1, 1);
  }
  atWar(a, b) {
    const w = this.s.war;
    return !!w && w.of.includes(a) && w.of.includes(b) && a !== b;
  }
  rank(heat) {
    let r = -1;
    for (let i = 0; i < RANKS.length; i++) if (heat >= RANKS[i].heat) r = i;
    return r;
  }

  // ---------------------------------------------------------------- gangs
  #gather(near) {
    // people with nothing to lose, and somewhere to hide
    const { s, set } = this,
      free = set.lairs.filter(l => s.gangs.every(g => Math.hypot(g.x - l[0], g.z - l[1]) > 500));
    if (!free.length) return;
    const l = near
        ? free.sort(
            (a, b) => Math.hypot(a[0] - near.x, a[1] - near.z) - Math.hypot(b[0] - near.x, b[1] - near.z),
          )[Math.floor(this.r('gangs') * 3) % free.length]
        : this.one('gangs', free),
      boss = this.#man(2, { boss: true }),
      n = 3 + Math.floor(this.r('gangs') * 3),
      g = {
        id: 'g' + s.next++,
        name: `${boss.n}'s band`,
        boss: boss.n,
        x: l[0],
        z: l[1],
        men: [boss, ...Array.from({ length: n }, () => this.#man(1))],
        loot: 0,
        hoard: {},
        bold: this.r('gangs'),
        since: this.day,
        next: this.day + 1 + 2 * this.r('gangs'),
      };
    s.gangs.push(g);
    (s.names ??= {})[g.id] = g.name;
    this.note('gathered', g, { by: g.id, name: g.name, w: 1 });
    return g;
  }
  #broken(g, by) {
    const { s } = this;
    s.gangs = s.gangs.filter(o => o !== g);
    for (const id of this.sides) delete s.wanted[id][g.id];
    this.note('broken', g, { by, to: g.id, name: g.name, w: 2 });
    if (this.sides.includes(by)) this.#recover(g, by);
    this.onBroken?.(g, by);
  }
  // What guards find in a camp: half goes to whoever was robbed last, and half to the city that sent them.
  #recover(g, by) {
    const M = this.ledger?.deeds({ kind: 'robbed', by: g.id }, 1)[0],
      from = this.node[M?.node],
      n = from?.kind === 'farm' ? this.node[from.to] : from;
    if (!n || !g.hoard) return;
    let k = 0;
    for (const w of GOODS) {
      const v = (g.hoard[w] ?? 0) / 2;
      this.s.nodes[n.id].stock[w] += v;
      this.s.nodes[this.set.sides[by].seat].stock[w] += v;
      k += v;
    }
    if (k > 1) this.note('goods returned', n, { by, to: n.id, what: 'goods', half: true, w: 1 });
  }
  #prowl(g) {
    // out to a piece of road where carts go by, not too far from home, with some cover beside it
    const { s } = this;
    if (s_party(s, g) || g.men.length < 2 || g.next > this.day) return;
    if (g.held) return;
    let best = null,
      e = 0;
    for (let k = 0; k < 14; k++) {
      const i = Math.floor(this.r('gangs') * this.ways.length),
        w = this.ways[i],
        m = this.r('gangs') * w.long,
        q = this.on(i, m),
        d = Math.hypot(q.x - g.x, q.z - g.z),
        n = this.nearNode(q);
      if (d > 1300 || (n && D(n, q) < (n.kind === 'city' ? 420 : 170))) continue;
      const v = ((0.3 + (s.busy[i] ?? 0)) * (0.5 + this.r('gangs'))) / (300 + d);
      if (v > e) {
        e = v;
        best = [i, m, q];
      }
    }
    if (!best) return;
    const [i, m, q] = best,
      a = this.on(i, m + 2),
      dx = a.x - q.x,
      dz = a.z - q.z,
      l = Math.hypot(dx, dz) || 1,
      side = this.r('gangs') < 0.5 ? 1 : -1;
    g.next = this.day + 0.7 + 1.6 * this.r('gangs') * (1.3 - g.bold);
    const p = this.#send(
      'gang',
      'gang',
      { id: null, x: g.x, z: g.z },
      {
        gang: g.id,
        men: g.men,
        goal: [q.x - (dz / l) * 13 * side, q.z + (dx / l) * 13 * side],
        road: [q.x, q.z],
      },
    );
    if (p) p.from = null;
  }

  // ---------------------------------------------------------------- once a day
  #dawn() {
    const { s } = this,
      d = Math.floor(this.day),
      season = Math.floor((d % YEAR) / (YEAR / 4));
    if (d % YEAR === YEAR / 4 || s.sky === undefined) {
      const v = this.r('gangs');
      s.sky = v < 0.2 ? 0.45 + 0.2 * this.r('gangs') : v < 0.45 ? 1.2 : 1;
      if (s.sky < 0.7) this.note('bad harvest', this.node[this.set.sides[this.sides[0]].seat], { w: 2 });
    }
    for (const n of this.set.nodes) this.#live(n, season);
    for (const g of [...s.gangs]) {
      const share = 0.9 * g.men.length;
      g.loot -= share;
      if (g.hoard)
        for (const k of GOODS)
          if (g.hoard[k] > 0)
            g.hoard[k] = Math.max(0, k === 'food' ? g.hoard[k] - share * 0.5 : g.hoard[k] * 0.985 - 0.08);
      /* eaten, burnt, or bartered away a piece at a time */ if (g.loot > 22 && g.men.length < 14) {
        g.loot -= 14;
        g.men.push(this.#man(this.r('gangs') < 0.25 ? 2 : 1));
      } else if (g.loot < -26) {
        g.loot = -8;
        if (g.men.length > 2 && !s_party(s, g)) g.men.pop();
        else if (!s_party(s, g) && this.r('gangs') < 0.3) {
          this.#broken(g, null);
          continue;
        }
      }
      for (const m of g.men) m.hp = Math.min(TIERS[m.tier].hp, m.hp + 0.25);
      this.#prowl(g);
    }
    let hunger = 0;
    for (const id in s.nodes) hunger += s.nodes[id].hunger;
    if (
      s.gangs.length < 7 &&
      this.r('gangs') < 0.035 + 0.05 * hunger + (s.gangs.length < 2 ? 0.1 : 0) + (s.war ? 0.05 : 0)
    ) {
      const sad = this.set.nodes.filter(n => s.nodes[n.id].hunger > 0.3);
      this.#gather(sad.length ? this.one('gangs', sad) : undefined);
    }
    for (const id of this.sides) this.#govern(id);
    this.#avenge();
    this.#war();
    this.known.clear();
    for (const i in s.risk) s.risk[i] *= 0.975;
    s.scenes = s.scenes.filter(c => this.day - c.day < 8);
    for (const i in s.busy) s.busy[i] *= 0.97;
  }
  #live(n, season) {
    const { s } = this,
      N = s.nodes[n.id],
      K = N.stock;
    if (!N) return;
    if (N.out && !s.parties.some(p => p.id === N.out)) N.out = 0;
    const side = s.sides[N.side],
      safe = 1 + Math.round(2.4 * (side?.fear ?? 0) + this.r('places') * 0.6),
      cart = (to, load, guards = safe) => {
        if (!N.trader) {
          if (this.day - (N.lost?.day ?? -9) < 6 || N.folk < 3) return;
          this.#trader(n.id, N.kin?.length && this.r('places') < 0.5 ? N.kin[0].name : undefined);
        }
        if (N.wary > this.day) return;
        const way = this.route(n.id, to),
          bad = way ? way.reduce((v, l) => v + (s.risk[l[0]] ?? 0), 0) : 0;
        if (bad > 0.55 + N.trader.brave && s.nodes[n.id].hunger < 0.6) {
          N.wary = this.day + 7;
          this.note('road given up', n, { by: n.id, to, name: N.trader.name, w: 1 });
          return;
        }
        s.tally.carts++;
        const p = this.#send('cart', N.side, n.id, {
          to,
          men: [this.#man(0, { n: N.trader.name }), ...Array.from({ length: guards }, () => this.#man(1))],
          load,
        });
        if (!p) return;
        for (const k in load) K[k] -= load[k];
        N.out = p.id;
        return p;
      };
    if (n.kind === 'farm') {
      if (N.folk < 2) {
        if (N.folk > 0) {
          N.folk = 0;
          N.left = this.day;
          K.food = 0;
          this.note('left empty', n, { to: n.id, w: 2 });
        }
        const T = s.nodes[n.to];
        if (
          this.day - N.left > 30 &&
          T.folk > 30 &&
          T.hunger < 0.1 &&
          (side?.fear ?? 0) < 0.35 &&
          this.r('places') < 0.04
        ) {
          N.folk = 4;
          T.folk -= 4;
          N.side = T.side;
          this.note('settled', n, { by: n.to, to: n.id, w: 2 });
        }
        return;
      }
      K.food = Math.min(60, K.food + [4, 5.4, 7.2, 2][season] * s.sky * Math.min(1.5, N.folk / 8));
      N.folk += K.food > 4 && N.folk < 13 ? 0.012 : 0;
      if (N.missed && this.day - N.missed.day < 1.5) N.folk -= 1.6 * this.r('places');
      N.side = s.nodes[n.to].side;
      if (K.food > 14 && !N.out) cart(n.to, { food: Math.min(24, K.food - 2) });
      return;
    }
    if (n.kind === 'town') {
      if (N.folk < 6) {
        if (N.folk > 0) {
          N.folk = 0;
          N.left = this.day;
          this.note('left empty', n, { to: n.id, w: 3 });
        } else if (
          this.day - N.left > 40 &&
          s.nodes[this.set.sides[N.side].seat].hunger < 0.1 &&
          this.r('places') < 0.03
        ) {
          N.folk = 14;
          N.hunger = 0;
          N.loyal = 0.7;
          K.food = 25;
          this.note('settled', n, { by: N.side, to: n.id, w: 3 });
        }
        return;
      }
      const eat = N.folk * 0.11;
      N.folk = clamp(
        N.folk + (N.hunger > 0.6 ? -0.12 : N.hunger > 0.2 ? -0.02 : K.food > 20 ? 0.05 : 0),
        0,
        90,
      );
      K.food -= Math.min(K.food, eat);
      K.food += [1.5, 2.2, 3, 0.6][season] * s.sky;
      K[n.craft] = Math.min(60, K[n.craft] + 0.085 * N.folk * (1 - 0.6 * N.hunger));
      N.hunger = clamp(N.hunger + (K.food < 1 ? 0.1 : K.food < 8 ? 0.02 : -0.12), 0, 1);
      if (!N.out && K.food > 26) {
        const need = this.nearNode(
          n,
          q =>
            q !== n &&
            q.kind === 'town' &&
            s.nodes[q.id].side === N.side &&
            s.nodes[q.id].folk > 5 &&
            s.nodes[q.id].stock.food < 6 &&
            Math.hypot(q.x - n.x, q.z - n.z) < 1700 &&
            !s.parties.some(p => p.kind === 'cart' && p.to === q.id && p.load.food > 4),
        );
        if (need) cart(need.id, { food: 13 });
      }
      if (!N.out && (K[n.craft] > 15 || K.food > 46))
        cart(this.set.sides[N.side].seat, {
          [n.craft]: Math.min(24, K[n.craft]),
          ...(K.food > 34 ? { food: Math.min(14, K.food - 30) } : {}),
        });
      if (N.guard) N.guard = Math.max(0, N.guard - 0.08);
      this.#loyal(n, N, side);
      if (N.hunger > 0.5 && (!N.asked || this.day - N.asked > 20)) {
        N.asked = this.day;
        this.note('hungry', n, { by: N.missed?.by, to: n.id, w: 1 });
      }
      return;
    }
    const S = side;
    if (!S) return;
    const tax = 0.8 + 0.5 * (S.ruler?.greed ?? 0.5);
    K.food -= Math.min(K.food, 11 * tax);
    K.food += [5, 7, 9, 3][season] * s.sky;
    N.hunger = clamp(N.hunger + (K.food < 2 ? 0.05 : -0.1), 0, 1);
    const made = Math.min(K.wood, K.iron, 2.4);
    K.wood -= made;
    K.iron -= made;
    S.arms = Math.min(170, S.arms + made * 0.9);
    K.wares = Math.min(80, K.wares + made + 1);
    S.men = clamp(S.men + (N.hunger > 0.4 ? -0.8 : 0.5) * (S.men < 95 || N.hunger > 0.4 ? 1 : 0), 6, 120);
    if (!N.out)
      for (const o of this.sides)
        if (o !== N.side && !this.atWar(o, N.side) && (S.regard[o] ?? 0) > -0.5) {
          const k = K.wood > K.iron ? 'wood' : 'iron',
            give = Math.min(26, K[k] - 6);
          if (give > 9) cart(this.set.sides[o].seat, { [k]: give }, safe + 1);
        }
  }
  // A town gives its city something and wants something back: roads that can be used, and not to be bled white. One that gets neither looks round for another.
  #loyal(n, N, S) {
    const { s } = this,
      risk = S.fear,
      want =
        0.75 +
        0.2 * (S.ruler?.just ?? 0.3) -
        0.5 * (S.ruler?.greed ?? 0.5) -
        0.35 * risk -
        0.6 * N.hunger -
        0.3 * S.uproar -
        (n.side !== N.side ? 0.45 : 0);
    /* a town that was another's does not forget it */ N.loyal += (want - N.loyal) * 0.02;
    if (N.loyal > 0.1 || this.r('places') > 0.05) return;
    const o = this.sides.find(
      o => o !== N.side && s.sides[o].fear < 0.6 && (s.sides[o].ruler?.greed ?? 1) < 0.75,
    );
    if (!o) return;
    const was = N.side;
    N.side = o;
    N.loyal = 0.7;
    this.regard(was, o, -0.35);
    this.note('went over', n, { by: n.id, to: o, from: was, name: S.ruler?.name, w: 3 });
    this.onTaken?.(n, o, was);
  }
  // What a city does about its roads, its enemies and itself.
  #govern(id) {
    const { s } = this,
      S = s.sides[id],
      seat = this.set.sides[id].seat,
      W = s.wanted[id],
      d = this.day;
    S.fear *= 0.95;
    S.uproar = Math.max(0, S.uproar - 0.05);
    S.weary = Math.max(0, S.weary - 0.012);
    for (const what of ['ruler', 'commander']) {
      const p = S[what];
      if (!p) continue;
      const age = p.age + (d - p.since) / YEAR;
      if (this.r('rulers') < 0.0005 * Math.exp((age - 40) * 0.11)) {
        S[what] = null;
        (S.empty ??= {})[what] = d;
        if (what === 'ruler') S.uproar = Math.min(1, S.uproar + 0.3);
        this.note('died', this.node[seat], { to: id, what, name: p.name, age: Math.round(age), w: 2 });
      } else if (
        what === 'ruler' &&
        S.commander &&
        S.uproar < 0.2 &&
        s.nodes[seat].hunger + S.weary * 0.4 + p.greed * 0.3 > 0.42 &&
        S.commander.bold > 0.45 &&
        this.r('rulers') < 0.015
      ) {
        const c = S.commander;
        S.commander = null;
        (S.empty ??= {}).commander = d;
        S.ruler = { ...c, since: d, age: c.age + (d - c.since) / YEAR };
        S.uproar = 0.8;
        this.note('overthrown', this.node[seat], { to: id, by: c.name, name: p.name, w: 3 });
      }
    }
    const R0 = S.ruler,
      mood = R0 ? 0.12 * R0.just - 0.95 * R0.bold * (0.4 + 0.6 * R0.greed) : -0.1;
    for (const o in S.regard) S.regard[o] += (mood - S.regard[o]) * 0.012; // two rulers who are fair get on; two who are bold and greedy hardly can
    S.arms *= 0.994;
    for (const what of ['ruler', 'commander'])
      if (!S[what] && d > (S.empty?.[what] ?? 0) + 3) {
        const p = this.#crown(id, what);
        this.note('crowned', this.node[seat], {
          by: id,
          name: p.name,
          what,
          sort:
            what === 'ruler'
              ? p.just > 0.62
                ? 'good'
                : p.just < 0.33
                  ? 'bad'
                  : 'middling'
              : p.skill > 0.6
                ? 'good'
                : p.skill < 0.33
                  ? 'bad'
                  : 'middling',
          w: 3,
        });
      }
    for (const by in W) {
      const w = W[by];
      w.heat *= w.heat > 6 ? 0.975 : 0.955;
      if (w.heat < 0.25 || (by !== 'you' && !this.gang(by))) {
        delete W[by];
        continue;
      }
      const r = this.rank(w.heat);
      if (r < 0 || s.parties.some(p => p.after === by && p.side === id) || d < (w.next ?? 0)) continue;
      const R = RANKS[r],
        node = R.city
          ? this.node[seat]
          : this.nearNode(
              { x: w.last[0], z: w.last[1] },
              n => s.nodes[n.id].side === id && n.kind !== 'farm',
            );
      if (
        this.fitOut(id, R.n, R.tier, 'hunters', node, { after: by, goal: [...w.last], since: d, rank: r })
      ) {
        w.next = d + 0.8;
        this.note('sent', node, { by: id, to: by, rank: r, w: r > 1 ? 2 : 1 });
        this.onSent?.(id, by, r, node);
      }
    }
    if (S.uproar < 0.5) {
      const out = s.parties.filter(p => p.side === id && p.kind === 'patrol').length,
        want = (S.ruler?.just ?? 0.5) > 0.35 ? 1 + Math.round(S.fear * 1.6) : Math.round(S.fear * 1.5),
        c = s.scenes.find(c => c.side === id && !c.sent && d - c.day > 0.4);
      if (c) {
        c.sent = true;
        this.fitOut(id, 4, 3, 'patrol', this.node[seat], { goal: [c.x, c.z], scene: true, to: null });
      } else if (out < want && this.r('rulers') < 0.6) {
        const l = this.set.nodes.filter(
            n =>
              n.id !== seat &&
              n.kind !== 'farm' &&
              (s.nodes[n.id].side === id || n.kind === 'city') &&
              !this.atWar(id, s.nodes[n.id].side) &&
              this.route(seat, n.id),
          ),
          to =
            this.r('rulers') < 0.45
              ? (l.find(n => n.kind === 'city') ?? this.one('rulers', l))
              : this.one('rulers', l);
        if (to) this.fitOut(id, 3 + Math.round(3 * S.fear), 3, 'patrol', this.node[seat], { to: to.id });
      }
    }
  }
  // Men and arms come out of what a city really has: with an empty armoury they go as they are, and there are fewer of them.
  fitOut(id, n, tier, kind, node, o) {
    const S = this.s.sides[id];
    n = Math.round(n * (1 - 0.5 * S.uproar));
    n = Math.max(1, Math.min(n, Math.floor(S.men - 5)));
    if (S.men < 8) return null;
    const need = TIERS[tier].arms;
    while (tier > 1 && S.arms < TIERS[tier].arms * n) tier--;
    const men = Array.from({ length: n }, () => this.#man(tier));
    if (n > 5) men[0].boss = true;
    const p = this.#send(kind, id, node, { men, ...o });
    if (!p) return null;
    S.men -= n;
    S.arms -= TIERS[tier].arms * n;
    p.short = TIERS[tier].arms < need;
    return p;
  }

  // ---------------------------------------------------------------- those who rule, and war
  // The ruler or the commander of a city is dead. Everybody runs in circles for a while, and then there is another, who may be better or worse.
  fell(id, what, by) {
    const { s } = this,
      S = s.sides[id],
      was = S[what];
    if (!was) return;
    S[what] = null;
    S.uproar = Math.min(1, S.uproar + (what === 'ruler' ? 1 : 0.6));
    (S.empty ??= {})[what] = this.day;
    S.fear = Math.min(1, S.fear + 0.3);
    this.note('slain', this.node[this.set.sides[id].seat], { by, to: id, what, name: was.name, w: 3 });
    if (this.sides.includes(by)) this.regard(id, by, -0.6);
    this.onSlain?.(id, what, was, by);
  }
  // Arms are gone from an armoury, stolen or burnt.
  plunder(id, n, by, burnt) {
    const S = this.s.sides[id],
      k = Math.min(S.arms, n);
    S.arms -= k;
    if (k > 4)
      this.note(burnt ? 'armoury burnt' : 'arms stolen', this.node[this.set.sides[id].seat], {
        by,
        to: id,
        n: Math.round(k),
        w: burnt ? 3 : 2,
      });
    return k;
  }
  // What tempts one side to go for the other besides disliking it: a bold ruler, towns that go hungry, land that was once theirs, and being the stronger.
  #greed(a, b) {
    const { s } = this,
      A = s.sides[a],
      B = s.sides[b],
      own = this.set.nodes.filter(n => n.kind !== 'farm' && s.nodes[n.id].side === a),
      need = own.reduce((t, n) => t + s.nodes[n.id].hunger, 0) / (own.length || 1),
      lost = this.set.nodes.filter(n => n.kind === 'town' && n.side === a && s.nodes[n.id].side === b).length;
    return (
      0.25 * (A.ruler?.bold ?? 0.3) +
      0.4 * need +
      Math.min(0.2, 0.07 * lost) +
      0.3 *
        clamp((A.men * Math.min(1, A.arms / 60) - B.men * Math.min(1, B.arms / 60)) / 80, 0, 0.6) *
        (1 - 0.6 * (A.ruler?.just ?? 0.5))
    );
  }
  #war() {
    const { s } = this,
      w = s.war;
    if (!w) {
      for (const a of this.sides)
        for (const b of this.sides)
          if (a < b) {
            const A = s.sides[a],
              B = s.sides[b],
              v = Math.min(A.regard[b] - this.#greed(a, b), B.regard[a] - this.#greed(b, a));
            if (v < -0.56 && A.weary < 0.5 && B.weary < 0.5) {
              s.war = { of: [a, b], since: this.day };
              const [x, y] = A.regard[b] < B.regard[a] ? [a, b] : [b, a],
                why = this.ledger?.deeds({ kind: ['accused', 'slain', 'fight'], since: this.day - 40 }, 1)[0];
              this.note('war', this.node[this.set.sides[y].seat], { by: x, to: y, why: why?.id, w: 3 });
              this.onWar?.(x, y);
              return;
            }
          }
      return;
    }
    const [a, b] = w.of;
    if (
      (s.sides[a].weary > 0.8 && s.sides[b].weary > 0.8) ||
      s.sides[a].weary > 1.3 ||
      s.sides[b].weary > 1.3 ||
      this.day - w.since > YEAR * 1.5
    )
      return this.#peace();
    for (const [x, y] of [
      [a, b],
      [b, a],
    ]) {
      const S = s.sides[x];
      if (
        !S.commander ||
        S.uproar > 0.4 ||
        S.men < 26 ||
        S.arms < 14 ||
        s.parties.some(p => p.kind === 'host' && p.side === x) ||
        this.r('rulers') > 0.35
      )
        continue;
      const seat = this.set.sides[x].seat,
        foe = this.set.sides[y].seat,
        towns = this.set.nodes
          .filter(n => n.kind === 'town' && s.nodes[n.id].side === y && this.route(seat, n.id))
          .sort((p, q) => D(p, this.node[seat]) - D(q, this.node[seat])),
        to = towns.length && (s.sides[y].men > S.men * 0.35 || this.r('rulers') < 0.7) ? towns[0].id : foe,
        n = Math.min(24, Math.floor(S.men * 0.4));
      if (this.fitOut(x, n, 3, 'host', this.node[seat], { to }))
        this.note('marched', this.node[seat], { by: x, to: y, n, node: to, w: 1 });
    }
  }
  #assault(p) {
    const { s } = this,
      N = s.nodes[p.to],
      n = this.node[p.to],
      foe = N.side;
    if (foe === p.side || !this.atWar(foe, p.side)) return this.back(p);
    const S = s.sides[foe],
      city = n.kind === 'city',
      k = city
        ? Math.min(24, Math.floor(S.men * 0.6))
        : 5 + Math.floor(3 * this.r('fights')) + Math.round(N.guard ?? 0),
      tier = (city && S.arms > k) || N.guard > 3 ? 3 : 1,
      men = Array.from({ length: Math.max(1, k) }, () => this.#man(tier));
    if (city) {
      S.men -= k;
      S.arms -= TIERS[tier].arms * k;
    }
    const d = this.#send('patrol', foe, n, { men, to: n.id, goal: [n.x, n.z] });
    d.homeward = true;
    d.militia = !city; // people of the town, who go back to their houses; a city's men come out of its garrison and return to it
    p.siege = p.to;
    p.px = p.x;
    p.pz = p.z;
    this.fight(p, d);
  }
  #taken(p) {
    const { s } = this,
      N = s.nodes[p.siege],
      n = this.node[p.siege],
      was = N.side;
    p.siege = null;
    if (was === p.side) return this.back(p);
    if (n.kind === 'city') {
      const L = s.sides[was],
        S = s.sides[p.side],
        arms = L.arms * 0.6;
      L.arms -= arms;
      S.arms = Math.min(170, S.arms + arms);
      L.men *= 0.6;
      L.weary = 2;
      L.uproar = 1;
      this.note('sacked', n, { by: p.side, to: was, w: 3 });
      if (this.r('fights') < 0.25) this.fell(was, 'ruler', p.side);
      this.back(p);
      return this.#peace(p.side);
    }
    N.side = p.side;
    N.loyal = 0.35;
    N.guard = 8 + Math.floor(4 * this.r('fights'));
    N.hunger = Math.min(1, N.hunger + 0.2);
    s.sides[was].fear = Math.min(1, s.sides[was].fear + 0.3);
    this.note('taken', n, { by: p.side, to: was, node: n.id, w: 3 });
    this.onTaken?.(n, p.side, was);
    this.back(p);
  }
  #peace(won) {
    const { s } = this,
      [a, b] = s.war.of;
    s.war = null;
    for (const [x, y] of [
      [a, b],
      [b, a],
    ]) {
      s.sides[x].regard[y] = -0.22;
      s.sides[x].weary = Math.max(0.6, Math.min(1, s.sides[x].weary));
    }
    for (const p of s.parties) if (p.kind === 'host' && !p.fight) this.back(p);
    this.note('peace', this.node[this.set.sides[a].seat], { by: a, to: b, won, w: 3 });
    this.onPeace?.(a, b, won);
  }

  // ---------------------------------------------------------------- whoever is playing
  // A blow of theirs. Returns true if it killed. The rest of the company knows who did it, if any of them get away.
  hit(p, m, n) {
    p.foe = 'you';
    p.hurt = (p.hurt ?? 0) + 1;
    const dead = this.wound(p, m, n);
    if (dead) p.slain = (p.slain ?? 0) + 1;
    return dead;
  }
  // They are done with a company, or it with them: told by whoever got away, or by anyone else who saw it.
  settle(p, seen) {
    const left = this.alive(p),
      w = (p.kind === 'cart' ? 0.7 : 0.25) + 0.3 * (p.slain ?? 0) + (p.robbed ? 0.3 : 0);
    p.foe = null;
    p.held = false;
    const at = { x: p.x, z: p.z };
    if (p.gang) {
      const g = this.gang(p.gang),
        n = p.slain ?? 0;
      p.men = left;
      if (g) g.men = left;
      if (n) for (const id of this.sides) if (this.s.wanted[id][p.gang]) this.onGood?.(id, 0.04 * n);
      if (g && !left.length) {
        this.#broken(g, 'you');
        this.#end(p);
      } else this.back(p);
      p.slain = p.hurt = 0;
      return;
    }
    if (!p.hurt && !p.robbed) return;
    const e = this.note(p.kind === 'cart' ? 'robbed' : 'fight', at, {
      by: 'you',
      to: p.side,
      dead: p.slain ?? 0,
      w: 1,
    });
    p.men = left;
    if (left.length) {
      const h = this.nearNode(p, q => this.s.nodes[q.id].side === p.side);
      this.crime(p.side, 'you', p.x, p.z, w, p, e);
      if (p.kind !== 'cart' || p.robbed) {
        if (p.kind !== 'hunters') this.#run(p);
        p.after = null;
        p.legs = null;
        p.goal = [h.x, h.z];
        p.to = h.id;
        p.homeward = true;
      }
    } else {
      if (seen) this.#told({ side: p.side, by: 'you', x: p.x, z: p.z, w });
      else this.crime(p.side, 'you', p.x, p.z, w, null, e);
      if (p.from && this.s.nodes[p.from]) {
        this.s.nodes[p.from].out = 0;
        this.s.nodes[p.from].missed = { day: this.day, x: p.x, z: p.z, by: seen ? 'you' : null };
      }
      this.#end(p);
    }
    if (p.kind === 'cart' || (p.from && p.slain && p.news))
      this.#mourn({ ...p, men: p.men }, 'you', at, left.length > 0 || seen, e);
    if (p.robbed || p.slain) {
      const q = this.nearest(at.x, at.z);
      if (q.d < 80) this.s.risk[q.i] = Math.min(1.5, (this.s.risk[q.i] ?? 0) + 0.35);
    }
    p.slain = p.hurt = 0;
  }
  heat(side, who = 'you') {
    return this.s.wanted[side]?.[who]?.heat ?? 0;
  }
  // They were caught: it counts as paid, mostly.
  caught(side) {
    const W = this.s.wanted[side]?.you;
    if (W) {
      W.heat *= 0.35;
      W.next = this.day + 3;
    }
    for (const p of this.s.parties) if (p.after === 'you' && p.side === side) this.back(p);
  }
  save() {
    return this.s;
  }
}
const s_party = (s, g) => s.parties.find(p => p.gang === g.id);
