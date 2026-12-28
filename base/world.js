// A world that goes on by itself: peoples, places, food, trade, quarrels, and a memory of what led to what.
// It knows nothing of drawing. A game gives it a setting (who lives where, which roads there are) and asks it how things stand.
// Everything it remembers is in `s`, plain data that can be written down and read back, and the same seed always goes the same way.
//
// Three levels of detail. Once a day: stores, work, hunger, births, weather, what each people decides. Once an hour: whoever is on a road.
// Any moment: where(person, day) works out what one person is doing, for a game that wants to show it. Nobody is spared because they are watched.
import { draw } from './random.js';
export const GOODS = { grain: 1, timber: 1.2, tools: 5, cures: 3 };
export const YEAR = 96,
  SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const HOURS = 24,
  WORTH = Object.keys(GOODS),
  KEEP = { grain: 45, timber: 30, tools: 50, cures: 50 },
  GROW = [0.75, 1.25, 2.3, 0.08],
  CAP = 22;
const GIVES = { grain: 3.7, timber: 4, tools: 0.4, cures: 1.3 }; // what a day's work brings in where the place is good for it
const WORK = { grain: 'farmer', timber: 'woodcutter', tools: 'digger', cures: 'gatherer' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  sum = (l, f) => l.reduce((a, v) => a + f(v), 0);

export const bearing = { of: null }; // a Standing, if the game has one
export class World {
  // setting: { folks: { id: { name, chooses, wants: { rule, wood, free }, ... } }, places: { id: { name, at, folk, people, soil, woods, herbs, ... } },
  //   roam: { spots: [[x, z], ...], solid: [[x, z, radius], ...] } where bands go when they leave the roads, and what they walk round. Without it they keep to the roads.
  //     box: [x, z, size], folks: [ids of those in folks who live nowhere] and these come in at one edge, cross, and go out at another },
  //   roads: [{ id, a, b, way: [[x, z], ...], crossing, weak }], ruins: { id: { at, iron } }, mouth: id of the place the rest of the world is reached by, names: [first parts, last parts] }
  constructor(setting, seed = 1, state = null, from = 0) {
    // from: the day it all begins
    this.set = setting;
    this.ways = new Map();
    for (const r of setting.roads) {
      let l = 0;
      const d = [0];
      for (let i = 1; i < r.way.length; i++)
        d.push((l += Math.hypot(r.way[i][0] - r.way[i - 1][0], r.way[i][1] - r.way[i - 1][1])));
      this.ways.set(r.id, { ...r, d, long: l });
    }
    if (state) {
      this.s = state;
      state.gone ??= {};
      this.#bury(); // a save from before the dead were kept apart
      for (const [id, f] of Object.entries(setting.folks))
        if (!state.folks[id]) {
          state.folks[id] = { leader: null, regard: { ...f.regard }, shut: {}, truce: {}, why: {}, weary: 0 };
          for (const o in state.folks)
            if (o !== id) {
              state.folks[id].regard[o] ??= 0;
              state.folks[o].regard[id] = this.def(o).regard?.[id] ?? 0;
            }
        }
    } else this.#begin(seed, from);
  }
  save() {
    return JSON.stringify(this.s);
  }
  // The little that has to be remembered of a world that is let go and will be grown again from its seed: whose each place was, how it stood, who
  // had fallen out with whom, and what they all thought of whoever is playing. recall() lays it over the new one.
  digest() {
    const { s } = this,
      r2 = v => Math.round(v * 100) / 100;
    return {
      day: this.day,
      you: Object.fromEntries(
        Object.entries(s.you)
          .filter(([, v]) => Math.abs(v) > 0.02)
          .map(([k, v]) => [k, r2(v)]),
      ),
      places: Object.fromEntries(
        Object.entries(s.places)
          .filter(([, q]) => q.folk || q.left !== null)
          .map(([k, q]) => [k, [q.folk, q.houses, q.burnt, q.graves]]),
      ),
      regard: Object.fromEntries(
        Object.entries(s.folks)
          .filter(([f]) => this.set.folks[f])
          .map(([f, F]) => [
            f,
            Object.fromEntries(
              Object.entries(F.regard)
                .filter(([o]) => this.set.folks[o])
                .map(([o, v]) => [o, r2(v)]),
            ),
          ]),
      ),
      marks: s.marks.slice(-6),
    };
  }
  recall(d) {
    const { s } = this,
      keep = Math.pow(0.992, Math.max(0, this.day - d.day));
    for (const f in d.you) if (s.folks[f]) s.you[f] = d.you[f] * keep;
    for (const f in d.regard)
      for (const o in d.regard[f])
        if (s.folks[f] && o in s.folks[f].regard) s.folks[f].regard[o] = d.regard[f][o];
    for (const id in d.places) {
      const q = s.places[id],
        [folk, houses, burnt, graves] = d.places[id];
      if (!q) continue;
      q.graves = Math.max(q.graves, graves);
      if (folk && this.set.folks[folk] && q.folk && q.folk !== folk) {
        const was = q.folk;
        q.folk = folk;
        for (const p of this.at(id)) if (p.folk === was && p.job !== 'leader') p.folk = folk;
      }
      if (q.folk) q.houses = Math.max(1, houses);
      q.burnt = Math.min(q.burnt, burnt);
    }
    s.marks.unshift(...d.marks.map(m => ({ ...m, why: null })));
  }
  def(f) {
    return this.set.folks[f] ?? this.s.made[f];
  } // what a people is like: as the setting says, or as it came to be since
  kin(p) {
    return this.def(p.folk)?.kin ?? 'human';
  } // 'machine': eats nothing, mends itself with iron, is made and not born. 'old': few, strong, and in no hurry to die
  get day() {
    return Math.floor(this.s.hour / HOURS);
  }
  get season() {
    return Math.floor((this.day % YEAR) / (YEAR / 4));
  }
  get year() {
    return Math.floor(this.day / YEAR);
  }
  // Chance, a stream for each kind of thing (random.js).
  #r(of) {
    return draw(this.s, of);
  }
  #one(of, l) {
    return l[Math.floor(this.#r(of) * l.length)];
  }

  // ---------------------------------------------------------------- the start
  #begin(seed, from) {
    const { set } = this,
      s = (this.s = {
        seed,
        luck: {},
        hour: from * HOURS,
        next: 1,
        people: {}, // everybody alive, by id. An id is given once and never again.
        gone: {}, // those who have died or left for good, as far as anybody still speaks of them: { name, folk, born, dead } by the same id
        places: {},
        roads: {},
        folks: {},
        ruins: {},
        made: {},
        you: {},
        parties: [],
        log: [],
        marks: [],
        sky: { rain: 1, cold: 1, why: null },
      });
    for (const [id, f] of Object.entries(set.folks)) {
      s.folks[id] = { leader: null, regard: {}, shut: {}, truce: {}, why: {}, weary: 0 };
      for (const o in set.folks) if (o !== id) s.folks[id].regard[o] = f.regard?.[o] ?? 0;
    }
    for (const r of set.roads) s.roads[r.id] = { whole: 1, holder: null, toll: 0, post: [], why: null };
    for (const [id, r] of Object.entries(set.ruins ?? {})) s.ruins[id] = { iron: r.iron, dug: 0 };
    for (const [id, p] of Object.entries(set.places)) {
      const q = (s.places[id] = {
        folk: p.people ? p.folk : null,
        stock: { grain: 0, timber: 0, tools: 0, cures: 0 },
        coin: 0,
        houses: 0,
        burnt: 0,
        wall: 0,
        woods: 1,
        graves: 0,
        hunger: 0,
        unrest: 0,
        sick: 0,
        why: {},
        heard: {},
        know: {},
        since: p.people ? from - YEAR * 20 : null,
        left: null,
      });
      if (!p.people) continue;
      const adults = Math.round(p.people * 0.68);
      let couple = null;
      for (let i = 0; i < p.people; i++) {
        const n = this.#person(
          id,
          p.folk,
          i < adults ? 18 + this.#r('births') ** 1.4 * 44 : this.#r('births') * 15,
        );
        if (i < adults) {
          if (couple && Math.abs(couple.born - n.born) < 16 * YEAR && this.#r('births') < 0.8) {
            couple.partner = n.id;
            n.partner = couple.id;
            couple = null;
          } else couple = n;
        }
      }
      const pairs = this.at(id).filter(n => n.partner && n.id < n.partner);
      for (const c of this.at(id))
        if (this.age(c) < 16 && pairs.length) {
          const a = this.#one('births', pairs);
          c.parents = [a.id, a.partner];
        }
      q.houses = Math.ceil(p.people / 4) + 1;
      q.coin = 60;
      const use = this.uses(id);
      for (const g of WORTH) q.stock[g] = use[g] * KEEP[g] * 0.8;
      q.stock.tools += adults * 0.8;
    }
    for (const id in s.places)
      if (s.places[id].folk) {
        this.#work(id, true);
        this.#hear(id);
      }
    for (const f in s.folks) this.#choose(f, []);
  }
  #name(f) {
    const [a, b] = this.def(f)?.names ?? this.set.names,
      used = new Set(Object.values(this.s.people).map(p => p.name));
    for (let i = 0; i < 60; i++) {
      const n = this.#one('names', a) + this.#one('names', b);
      if (!used.has(n)) return n;
    }
    return this.#one('names', a) + this.#one('names', b);
  }
  #person(home, folk, age, parents = []) {
    const { s } = this,
      id = s.next++,
      r = () => this.#r('births'),
      like = k => {
        const l = parents.map(i => s.people[i]?.[k]).filter(v => v !== undefined);
        return l.length ? clamp(sum(l, v => v) / l.length + (r() - 0.5) * 0.6, 0, 1) : r();
      };
    return (s.people[id] = {
      id,
      name: this.#name(folk),
      born: this.day - age * YEAR,
      home,
      folk,
      job: age < 14 ? 'child' : 'farmer',
      knack: this.#one('births', WORTH),
      bold: like('bold'),
      kind: like('kind'),
      greed: like('greed'),
      faith: like('faith'),
      health: 1,
      partner: null,
      parents,
      esteem: r() * 0.4,
      grudge: {},
      away: null,
    });
  }

  // ---------------------------------------------------------------- asking
  age(p, day = this.day) {
    return ((p.dead ?? day) - p.born) / YEAR;
  }
  at(place) {
    return Object.values(this.s.people).filter(p => !p.dead && p.home === place);
  }
  here(place) {
    return this.at(place).filter(p => !p.away);
  }
  // Anybody there is or has been, for their name.
  who(id) {
    return this.s.people[id] ?? this.s.gone[id];
  }
  living() {
    return Object.values(this.s.people).filter(p => !p.dead && p.home);
  }
  folk(f) {
    return this.living().filter(p => p.folk === f);
  }
  holds(f) {
    return Object.keys(this.s.places).filter(id => this.s.places[id].folk === f);
  }
  uses(place) {
    const l = this.at(place),
      cold = this.season === 3 ? 0.3 * this.s.sky.cold : this.season === 0 ? 0.1 : 0.03,
      w = l.filter(p => this.age(p) >= 14).length;
    return {
      grain: sum(l, p => ({ machine: 0, old: 0.3 })[this.kin(p)] ?? (this.age(p) < 10 ? 0.55 : 1)),
      timber: l.length * (0.06 + cold),
      tools: w * 0.018 + 0.03 * l.filter(p => this.kin(p) === 'machine').length,
      cures: l.length * 0.018,
    };
  }
  // What a thing is worth somewhere: dear when there is little left for as long as people like to have in hand.
  price(place, g, use = this.uses(place), many = this.at(place).length) {
    if (place === this.set.mouth) return GOODS[g] * { grain: 1.7, timber: 1.5, tools: 1.35, cures: 1.6 }[g];
    const q = this.s.places[place],
      want = use[g] * KEEP[g] + (g === 'tools' ? many * 0.6 : 0) + 0.5;
    return GOODS[g] * clamp((want / (Math.max(0, q.stock[g]) + want * 0.12)) ** 0.85, 0.3, 7);
  }
  #prices(place) {
    const [use, many] = place === this.set.mouth ? [null, 0] : [this.uses(place), this.at(place).length],
      l = { day: this.day };
    for (const g of WORTH) l[g] = this.price(place, g, use, many);
    return l;
  }
  days(place) {
    return this.s.places[place].stock.grain / Math.max(0.1, this.uses(place).grain);
  }
  might(l) {
    return sum(
      l,
      p =>
        (0.35 + p.bold) *
        p.health *
        (p.job === 'guard' ? 1.6 : 1) *
        ({ machine: 1.3, old: 3 }[this.kin(p)] ?? (this.age(p) > 55 ? 0.5 : 1)),
    );
  }
  fighters(place) {
    return this.here(place).filter(p => {
      const a = this.age(p);
      return (
        a > 16 &&
        (a < 62 || this.kin(p) !== 'human') &&
        p.health > 0.5 &&
        (p.job === 'guard' || p.bold > 0.45)
      );
    });
  }
  event(id) {
    return this.byId?.get(id) ?? (this.byId = new Map(this.s.log.map(e => [e.id, e]))).get(id);
  }
  // The way somewhere, as roads, for people of one folk. Broken crossings and those who would turn them back are gone round.
  way(from, to, folk, force = false) {
    const best = new Map([[from, 0]]),
      by = new Map(),
      todo = [from];
    while (todo.length) {
      todo.sort((a, b) => best.get(a) - best.get(b));
      const n = todo.shift();
      if (n === to) break;
      for (const r of this.set.roads) {
        const o = r.a === n ? r.b : r.b === n ? r.a : null;
        if (!o) continue;
        const q = this.s.roads[r.id];
        if (this.stopped(r.id) || (!force && this.barred(r.id, folk))) continue;
        const c =
          best.get(n) +
          this.ways.get(r.id).long * (r.rough ?? 1) +
          (q.holder && q.holder !== folk ? q.toll * 60 : 0);
        if (c < (best.get(o) ?? 1e9)) {
          best.set(o, c);
          by.set(o, [n, r.id]);
          if (!todo.includes(o)) todo.push(o);
        }
      }
    }
    if (!by.has(to)) return null;
    const l = [];
    for (let n = to; n !== from; n = by.get(n)[0]) l.unshift({ road: by.get(n)[1], to: n });
    return l;
  }
  stopped(id) {
    const r = this.set.roads.find(q => q.id === id),
      q = this.s.roads[id];
    return q.whole < 0.35 || (r.crossing === 'ford' && this.s.sky.high > 0);
  }
  barred(id, folk) {
    const h = this.s.roads[id].holder;
    return (
      !!h &&
      h !== folk &&
      this.s.roads[id].post.length > 0 &&
      (this.s.folks[h].regard[folk] ?? 0) < -0.55 &&
      !this.calm(h, folk)
    );
  }
  calm(a, b) {
    return (this.s.folks[a]?.truce[b] ?? -1) > this.day;
  }
  // Where someone is at a moment, and what they are doing. day is a whole number and a part: 0 is sunrise and night falls about 0.63.
  where(p, day = this.s.hour / HOURS) {
    if (typeof p.away === 'number') {
      const c = this.s.parties.find(q => q.id === p.away);
      if (c) return { party: c, ...this.along(c, day), doing: 'travelling', rank: c.who.indexOf(p.id) };
    }
    if (typeof p.away === 'string') {
      const w = this.ways.get(p.away),
        e = w.gate ?? w.way[Math.floor(w.way.length / 2)];
      return { x: e[0], z: e[1], post: p.away, doing: 'keeping watch' };
    }
    const rite = this.rite(p, day);
    if (rite) return { place: p.home, doing: 'worship', k: rite.k };
    const t = day - Math.floor(day) + (((p.id * 37) % 100) / 100 - 0.5) * 0.035,
      base = { place: p.home };
    if (t > 0.7 || t < 0.01)
      return {
        ...base,
        doing: p.job === 'guard' && (p.id + Math.floor(day)) % 2 ? 'keeping watch' : 'asleep',
      };
    if (p.health < 0.55) return { ...base, doing: 'ill' };
    if (t < 0.05 || t > 0.58) return { ...base, doing: 'by the fire' };
    return { ...base, doing: t > 0.29 && t < 0.34 ? 'by the fire' : p.job };
  }
  // A people may have a rite in its setting: { home, way: [[x, z], ...], from, until, walk }. Those who live at home go along the way together at
  // one hour (from), stay until another, and come back; walk is how long the way takes, all in parts of a day. A few go by day instead, so that somebody is always there.
  rite(p, day = this.s.hour / HOURS) {
    const r = this.def(p.folk)?.rite;
    if (!r || p.home !== r.home || p.away || p.health < 0.55 || this.age(p) < 7) return null;
    const t = day - Math.floor(day) - ((p.id * 0.618) % 1) * 0.022,
      by = p.id % 6 === 0,
      from = by ? 0.12 : r.from,
      until = by ? 0.44 : r.until;
    if (t < from || t > until + r.walk) return null;
    return t < until
      ? { k: Math.min(1, (t - from) / r.walk), back: false, way: r.way, doing: 'worship' }
      : { k: 1 - (t - until) / r.walk, back: true, way: r.way, doing: 'worship' };
  }
  along(c, day = this.s.hour / HOURS) {
    if (c.free) {
      const [x, z] = c.P,
        dx = c.Q[0] - x,
        dz = c.Q[1] - z,
        go = this.abroad(),
        k = go ? clamp(day * HOURS - this.s.hour, 0, 1) : 1,
        far = Math.hypot(dx, dz);
      return {
        x: x + dx * k,
        z: z + dz * k,
        yaw: far > 1 ? Math.atan2(-dx, -dz) : c.id,
        still: !go || far < 1,
      };
    }
    const L = c.path[c.leg];
    if (!L) {
      const a = this.set.places[c.at]?.at ?? [0, 0];
      return { x: a[0], z: a[1], yaw: 0, still: true };
    }
    const w = this.ways.get(L.road),
      back = w.a === L.to,
      go = this.abroad(),
      m = clamp(c.gone + (go ? (day * HOURS - this.s.hour) * c.pace : 0), 0, w.long),
      u = back ? w.long - m : m;
    let i = 1;
    while (i < w.d.length - 1 && w.d[i] < u) i++;
    const A = w.way[i - 1],
      B = w.way[i],
      k = (u - w.d[i - 1]) / (w.d[i] - w.d[i - 1] || 1),
      s = back ? -1 : 1;
    return {
      x: A[0] + (B[0] - A[0]) * k,
      z: A[1] + (B[1] - A[1]) * k,
      yaw: Math.atan2(-(B[0] - A[0]) * s, -(B[1] - A[1]) * s),
      still: !go || c.wait > 0,
    };
  }
  abroad() {
    const h = this.s.hour % HOURS;
    return h < 15;
  } // who is on the road at night has made a camp

  // ---------------------------------------------------------------- what is remembered
  // weight: 0 small, 1 talked about, 2 remembered for years, 3 remembered always. causes: what it came of.
  #log(kind, o = {}, causes = [], weight = 1) {
    const { s } = this,
      e = {
        id: s.next++,
        day: this.day,
        kind,
        w: weight,
        ...o,
        ...(Array.isArray(o.at) && { at: o.at.map(Math.round) }),
        why: [...new Set(causes.filter(c => typeof c === 'number'))].slice(0, 4),
      };
    s.log.push(e);
    this.byId?.set(e.id, e);
    if (weight > 0)
      for (const p of [o.place, o.from, o.to]) if (p && s.places[p]) s.places[p].heard[e.id] = this.day;
    return e.id;
  }
  #mark(kind, at, why, o = {}) {
    this.s.marks.push({ kind, at: at.map(Math.round), day: this.day, why, ...o });
    if (this.s.marks.length > 60) this.s.marks.shift();
  }
  // Prices, and news, are only as fresh as the last person who came from there.
  #hear(place, from = null) {
    const { s } = this,
      k = s.places[place];
    if (from && k) k.know[from] = this.#prices(from);
    if (!from)
      for (const o in s.places)
        if ((o !== place && s.places[o].folk) || o === this.set.mouth) k.know[o] = this.#prices(o);
  }
  chain(id, deep = 6) {
    const seen = new Set(),
      l = [],
      go = (i, d) => {
        const e = this.event(i);
        if (!e || seen.has(i) || d > deep) return;
        seen.add(i);
        l.push({ d, e });
        for (const w of e.why) go(w, d + 1);
      };
    go(id, 0);
    return l;
  }

  // ---------------------------------------------------------------- time
  // To a day, which may be part of one. Never backwards.
  advance(day) {
    const to = Math.floor(day * HOURS);
    let n = 0;
    while (this.s.hour < to) {
      this.#hour();
      n++;
    }
    return n;
  }
  #hour() {
    const { s } = this;
    s.hour++;
    if (this.abroad()) for (const c of [...s.parties]) if (s.parties.includes(c)) this.#move(c);
    if (s.hour % HOURS === 0) this.#day();
  }
  #day() {
    const { s } = this,
      d = this.day;
    if (d % (YEAR / 4) === 0) this.#weather();
    if (s.sky.high > 0) s.sky.high--;
    for (const id in s.places) if (s.places[id].folk) this.#live(id);
    this.#lives();
    for (const id in s.places)
      if (s.places[id].folk) {
        if ((d + id.length) % 4 === 0) this.#work(id);
        if (d % 2 === 0) this.#trade(id);
        if ((d + id.length) % 6 === 0) this.#stay(id);
      }
    Object.keys(s.folks).forEach((f, i) => {
      if ((d + i * 2) % 6 === 0) this.#council(f);
      this.#posts(f);
      if (!s.folks[f].gone && !this.def(f).wants.apart) this.#band(f);
    });
    this.#pass();
    if (d % 9 === 0) this.#strangers();
    for (const id in s.roads) {
      const r = this.set.roads.find(q => q.id === id);
      if (r.crossing) s.roads[id].whole = Math.max(0, s.roads[id].whole - 0.0006 * (r.weak ?? 1));
    }
    for (const f in s.folks) {
      const F = s.folks[f];
      F.weary = Math.max(0, F.weary - 0.012);
      F.shaken = Math.max(0, (F.shaken ?? 0) - 0.012);
      if (s.you[f]) s.you[f] *= 0.992;
      for (const o in F.regard) {
        const b = this.def(f).regard?.[o] ?? 0;
        F.regard[o] += (b - F.regard[o]) * 0.0035;
      }
    }
    this.#bury();
    if (d % (YEAR / 4) === 0) this.#forget();
  }
  #forget() {
    // small things go; what they led to keeps its reason
    const { s } = this,
      d = this.day,
      // What strangers did to each other out in the open, and nobody who lives here was in it, is not talked about for a week.
      theirs = e => e.w < 2 && !(e.place ?? e.from ?? e.to ?? e.road) && !e.who?.some(i => s.people[i]?.home),
      long = e => (theirs(e) ? 6 : YEAR * [0.5, 2, 12, Infinity][e.w]),
      used = new Set(s.log.filter(e => !theirs(e) && (e.w > 1 || d - e.day < YEAR)).flatMap(e => e.why));
    s.log = s.log.filter(e => used.has(e.id) || d - e.day < long(e));
    this.byId = null;
    const have = new Set(s.log.map(e => e.id));
    for (const p of Object.values(s.places)) for (const i in p.heard) if (!have.has(+i)) delete p.heard[i];
    const kept = new Set([
      ...s.log.flatMap(e => e.who ?? []),
      ...this.living().flatMap(p => [p.partner, ...p.parents]),
    ]);
    for (const id in s.gone) if (!kept.has(+id)) delete s.gone[id];
  }
  // Whoever died, or crossed this country and left it, is by the next day no longer one of its people, only somebody who was. For that day they
  // stay, because a game may be showing how it happened.
  #bury() {
    const { s } = this;
    for (const p of Object.values(s.people))
      if ((p.dead ?? (p.home ? Infinity : p.gone) ?? Infinity) < this.day - 1) {
        const { name, folk, born, dead } = p;
        s.gone[p.id] = { name, folk, born: Math.round(born), dead };
        delete s.people[p.id];
      }
  }
  #weather() {
    const { s } = this,
      k = this.season,
      r = this.#r('weather'),
      sky = s.sky;
    sky.why = null;
    sky.rain = 0.85 + 0.3 * this.#r('weather');
    sky.cold = 0.8 + 0.5 * this.#r('weather');
    if ((k === 1 && r < 0.17) || (k === 2 && r < 0.07)) {
      sky.rain = 0.35 + 0.2 * this.#r('weather');
      sky.why = this.#log('drought', { season: k }, [], 2);
    } else if ((k === 0 && r < 0.42) || (k === 2 && r < 0.16)) {
      sky.high = 8 + Math.floor(this.#r('weather') * 12);
      const e = (sky.why = this.#log('flood', { season: k }, [], 1));
      for (const x of this.set.roads)
        if (x.crossing === 'bridge') {
          const q = s.roads[x.id],
            hit = this.#r('weather') ** 2 * 1.0 * (1.35 - q.whole * 0.55);
          q.whole = Math.max(0, q.whole - hit);
          if (q.whole < 0.35) {
            this.event(e).w = 2;
            q.why = this.#log('bridge fell', { road: x.id }, [e, q.why], 3);
          }
        }
    } else if (k === 3 && r < 0.2) {
      sky.cold = 2;
      sky.why = this.#log('hard winter', {}, [], 2);
    }
    for (const id in s.places)
      if (s.places[id].folk) {
        if (sky.why) s.places[id].heard[sky.why] = this.day;
        s.places[id].blight = 1;
        if (k === 1 && this.#r('weather') < 0.07) {
          s.places[id].blight = 0.35;
          s.places[id].why.food = this.#log('blight', { place: id }, [], 2);
        } else if (sky.rain < 0.6) s.places[id].why.food = sky.why;
      }
    for (const id in s.places) {
      const w = s.places[id];
      w.woods = Math.min(1, w.woods + 0.012);
    }
  }

  // ---------------------------------------------------------------- a day in a place
  #live(id) {
    const { s } = this,
      q = s.places[id],
      P = this.set.places[id],
      all = this.at(id),
      here = all.filter(p => !p.away),
      use = this.uses(id),
      k = this.season;
    if (!all.length) return this.#empty(id);
    const hands = here.filter(p => p.job !== 'child'),
      gear = 0.7 + 0.45 * Math.min(1, q.stock.tools / (hands.length * 0.8 + 1)),
      able = p => p.health * (this.age(p) > 58 ? 0.6 : 1),
      n = { farmer: 0 };
    for (const p of hands) {
      const w = able(p) * gear * (WORK[p.knack] === p.job ? 1.2 : 1);
      if (p.job === 'farmer') {
        n.farmer++;
        q.stock.grain +=
          GIVES.grain *
          P.soil *
          GROW[k] *
          Math.min(1.1, s.sky.rain) *
          (q.blight ?? 1) *
          w *
          Math.min(1, (P.fields ?? 12) / n.farmer);
      } else if (p.job === 'woodcutter') {
        const c = GIVES.timber * w * Math.min(1, q.woods * 1.4) * P.woods;
        q.stock.timber += c;
        q.woods = Math.max(0, q.woods - c * 0.00022);
      } else if (p.job === 'gatherer') {
        q.stock.cures += GIVES.cures * P.herbs * q.woods * w;
        q.stock.grain += 0.7 * q.woods * w * (k === 3 ? 0.3 : 1);
      } // roots and nuts too
      else if (p.job === 'digger') this.#dig(id, GIVES.tools * w);
    }
    q.woods = Math.min(1, q.woods + 0.00022);
    for (const g of WORTH) if (g !== 'grain') q.stock[g] = Math.max(0, q.stock[g] - use[g]);
    const left = q.stock.grain / use.grain,
      eat = use.grain * (left < 12 ? 0.8 : 1),
      short = eat > 0 ? Math.max(0, eat - q.stock.grain) / eat : 0;
    q.stock.grain = Math.max(0, q.stock.grain - eat);
    q.stock.grain *= 0.9992; // rats
    const was = q.hunger;
    q.hunger = clamp(q.hunger + (short > 0.02 ? short * 0.075 : -0.05) + (left < 12 ? 0.004 : 0), 0, 1);
    if (was < 0.35 && q.hunger >= 0.35)
      q.why.hunger = this.#log('hunger', { place: id }, [q.why.food, q.why.trade, q.why.raid], 2);
    if (was > 0 && q.hunger === 0) {
      q.why.food = q.why.trade = q.why.raid = q.why.hunger = null;
    }
    if (k === 3 && q.stock.timber < 1) q.chill = (q.chill ?? 0) + 1;
    else q.chill = 0;
    if (
      !q.sick &&
      (this.def(q.folk).kin ?? 'human') === 'human' &&
      !(q.safe > this.day) &&
      this.#r('places') < 0.0009 * (1 + 4 * q.hunger + (q.chill > 5 ? 3 : 0) + all.length / 30)
    ) {
      q.sick = 10 + Math.floor(this.#r('places') * 16);
      q.why.sick = this.#log('sickness', { place: id }, [q.why.hunger, q.why.sickFrom], 2);
    } else if (q.sick && !--q.sick) q.safe = this.day + YEAR * 1.5; // whoever has had it does not take it again soon
    for (const p of all) {
      const heal = 0.02 * (q.stock.cures > 0.5 ? 1.6 : 0.8);
      p.health = clamp(
        p.health +
          (q.hunger > 0.3 ? -0.022 * q.hunger : heal) -
          (q.sick && !p.away && this.#r('places') < 0.3 ? (q.stock.cures > 1 ? 0.05 : 0.11) : 0) -
          (q.chill > 6 ? 0.008 : 0),
        0,
        1,
      );
      if (p.health < 0.5 && q.stock.cures > 0) q.stock.cures = Math.max(0, q.stock.cures - 0.05);
    }
    // strangers over them: they bear it while they eat
    const others = all.filter(p => p.folk !== q.folk),
      stay = others.length / all.length;
    q.unrest = clamp(q.unrest + (stay > 0.4 ? 0.004 + 0.02 * q.hunger : -0.01), 0, 1.2);
    if (q.unrest > 0.7 && others.length && this.#r('places') < 0.06) {
      const f = others[0].folk,
        R = others.filter(p => p.folk === f && !p.away && this.age(p) > 16),
        G = this.fighters(id).filter(p => p.folk === q.folk);
      if (this.might(R) > this.might(G) * 1.1 + 0.3) {
        const was2 = q.folk,
          e = this.#log(
            'rising',
            { place: id, folk: f, against: was2, who: R.slice(0, 3).map(p => p.id) },
            [q.why.taken, q.why.hunger],
            3,
          );
        this.#hurt(G, 0.5, e, f);
        q.folk = f;
        q.unrest = 0;
        q.why.taken = e;
        this.#regard(was2, f, -0.25, e);
        for (const p of this.at(id))
          if (p.folk === was2) this.#send('leaving', id, this.#haven(p, id) ?? this.set.mouth, [p], {}, [e]);
      }
    }
    if (
      this.def(q.folk).kin === 'machine' &&
      q.stock.tools > all.length * 0.9 + 7 &&
      all.length < (P.room ?? 24) &&
      this.#r('places') < 0.02
    ) {
      q.stock.tools -= 6;
      const n = this.#person(id, q.folk, 20);
      this.#log('made', { who: [n.id], place: id }, [], 0);
    }
    if (all.length > q.houses * 5 && q.stock.timber > 34 && this.#r('places') < 0.12) {
      q.stock.timber -= 28;
      if (q.burnt) q.burnt--;
      q.houses++;
      this.#log('house built', { place: id }, [], 0);
    }
    for (const p of others)
      if (this.#r('places') < 0.0004 + (p.partner && s.people[p.partner]?.folk === q.folk ? 0.001 : 0))
        p.folk = q.folk;
  }
  // Iron is not made here any more: it is taken out of what others left. When one ruin gives out the next is opened, and some people mind.
  #dig(id, n) {
    const { s } = this,
      q = s.places[id],
      at = this.set.places[id].at,
      open = Object.entries(this.set.ruins ?? {})
        .filter(([r]) => s.ruins[r].iron > 0)
        .sort(
          (a, b) =>
            Math.hypot(a[1].at[0] - at[0], a[1].at[1] - at[1]) -
            Math.hypot(b[1].at[0] - at[0], b[1].at[1] - at[1]),
        )[0];
    if (!open) {
      q.stock.tools += n * 0.15;
      return;
    }
    const [r] = open,
      R = s.ruins[r];
    q.dig = r;
    if (!R.dug) R.why = this.#log('ruin opened', { ruin: r, place: id, folk: q.folk }, [q.why.dig], 2);
    const t = n * (this.set.places[id].forge ?? 0.6);
    R.dug += t;
    R.iron -= t;
    q.stock.tools += t;
    if (R.iron <= 0) q.why.dig = this.#log('ruin empty', { ruin: r, place: id }, [R.why], 2);
  }
  #empty(id, causes = []) {
    const { s } = this,
      q = s.places[id];
    if (!q.folk) return;
    const f = q.folk;
    q.folk = null;
    q.left = this.day;
    q.unrest = q.hunger = q.sick = 0;
    this.#log(
      'abandoned',
      { place: id, folk: f },
      [...causes, q.why.leaving, q.why.hunger, q.why.trade, q.why.sick, q.why.taken],
      3,
    );
    if (s.folks[f].leader && !this.folk(f).length) s.folks[f].leader = null;
    q.why = {};
  }
  // Who does what: whatever is worth most here, or is wanted where it can be carried to.
  #work(id, first) {
    const { s } = this,
      q = s.places[id],
      P = this.set.places[id],
      hands = this.at(id).filter(p => this.age(p) >= 14 && (!p.away || first) && p.job !== 'leader'),
      F = this.def(q.folk);
    for (const p of hands) if (p.job === 'child') p.job = 'idle';
    const reach = {};
    for (const o in q.know)
      if (this.open(id, o)) for (const g of WORTH) reach[g] = Math.max(reach[g] ?? 0, q.know[o][g]);
    const k = this.season,
      w = {
        grain: GIVES.grain * P.soil * 1.1 * Math.min(1, s.sky.rain),
        timber: GIVES.timber * P.woods * q.woods,
        tools: GIVES.tools * (P.forge ?? 0.6),
        cures: GIVES.cures * P.herbs * q.woods,
      },
      prices = this.#prices(id),
      worth = g => {
        const near = prices[g] / GOODS[g],
          far = (reach[g] ?? 0) / GOODS[g];
        return (
          GOODS[g] *
          w[g] *
          Math.max(near, Math.min(far * 0.62, near * 4)) *
          (g === 'timber' ? 1 - 0.7 * (F.wants.wood ?? 0) : 1)
        );
      };
    const fear = this.#fear(q.folk),
      guards = Math.round(
        clamp(hands.length * (0.05 + 0.24 * fear) * (0.6 + (F.wants.rule ?? 0.3)), 0, hands.length * 0.34),
      ),
      carts = hands.length > 5 ? (hands.length > 13 ? 2 : 1) : 0;
    const fill = (job, n, by) => {
      const have = hands.filter(p => p.job === job && !p.away),
        spare = hands
          .filter(p => p.job !== job && !p.away && !['guard', 'merchant'].includes(p.job))
          .sort((a, b) => by(b) - by(a)),
        all = hands.filter(p => p.job === job).length;
      for (let i = all; i < n && spare.length; i++) spare.shift().job = job;
      for (let i = all; i > n && have.length; i--) have.pop().job = 'idle';
    };
    fill('guard', guards, p => p.bold - (this.age(p) > 50 ? 1 : 0));
    fill('merchant', carts, p => p.greed + 0.4 * p.bold - (this.age(p) > 58 ? 1 : 0));
    const free = hands.filter(p => !['guard', 'merchant'].includes(p.job) && !p.away),
      n = {};
    for (const g of WORTH) n[g] = free.filter(p => p.job === WORK[g]).length;
    const val = g =>
      worth(g) /
      (1 + (g === 'grain' ? 0.25 * Math.max(0, n.grain - (P.fields ?? 12)) + 0.02 * n.grain : 0.32 * n[g]));
    let moves = first ? 40 : 2;
    for (const p of free)
      if (p.job === 'idle') {
        const g = WORTH.reduce((a, b) => (val(b) > val(a) ? b : a));
        p.job = WORK[g];
        n[g]++;
      }
    while (moves-- > 0) {
      const best = WORTH.reduce((a, b) => (val(b) > val(a) ? b : a)),
        worst = WORTH.filter(g => n[g] > 0).reduce((a, b) => (val(b) < val(a) ? b : a), best);
      if (val(best) < val(worst) * 1.35 || best === worst) break;
      const p = free.find(p => p.job === WORK[worst]);
      if (!p) break;
      p.job = WORK[best];
      n[best]++;
      n[worst]--;
    }
    if (k === 0 && this.day % YEAR < 4) q.why.trade = null;
  }
  open(a, b) {
    const f = this.s.places[a]?.folk,
      g = this.s.places[b]?.folk;
    return (
      !!f &&
      (b === this.set.mouth || (!!g && !(this.s.folks[g].shut[f] || this.s.folks[f].shut[g]))) &&
      !!this.way(a, b, f)
    );
  }
  #fear(f) {
    const F = this.s.folks[f];
    let v = 0;
    for (const o in F.regard) if (this.holds(o).length && !this.calm(o, f)) v = Math.max(v, -F.regard[o]);
    return clamp(v + 0.3 * F.weary, 0, 1);
  }

  // ---------------------------------------------------------------- lives
  #lives() {
    const { s } = this,
      d = this.day;
    for (const p of this.living()) {
      const a = this.age(p),
        q = s.places[p.home],
        kin = this.kin(p),
        old =
          kin !== 'human'
            ? 0.000006
            : a > 48
              ? 0.0000022 * Math.exp((a - 48) * 0.24) * 12
              : a < 3
                ? 0.0004
                : 0.00004;
      if (this.#r('lives') < old || (p.health < 0.12 && this.#r('lives') < 0.1)) {
        this.#die(p, p.health < 0.3 ? (q?.sick ? 'sickness' : 'hunger') : a > 48 ? 'age' : 'mishap', [
          p.health < 0.3 ? (q?.sick ? q.why.sick : q?.why.hunger) : null,
        ]);
        continue;
      }
      if (p.away || a < 17 || kin !== 'human') continue;
      if (!p.partner && a < 60 && this.#r('lives') < 0.02) {
        const o = this.here(p.home).find(
          o =>
            o !== p &&
            !o.partner &&
            Math.abs(this.age(o) - a) < 13 &&
            this.age(o) > 17 &&
            this.kin(o) === 'human' &&
            !o.parents.includes(p.id) &&
            !p.parents.includes(o.id) &&
            !o.parents.some(x => p.parents.includes(x)),
        );
        if (o) {
          o.partner = p.id;
          p.partner = o.id;
          this.#log('married', { who: [p.id, o.id], place: p.home }, [], 0);
        }
      }
      const o = s.people[p.partner];
      if (
        o &&
        p.id < o.id &&
        !o.dead &&
        o.home === p.home &&
        !o.away &&
        a < 43 &&
        this.age(o) < 43 &&
        q.hunger < 0.12 &&
        this.days(p.home) > 9 &&
        this.at(p.home).length < (this.set.places[p.home].room ?? 24) &&
        this.#r('lives') < 0.0036
      ) {
        const c = this.#person(p.home, this.#r('lives') < 0.5 ? p.folk : o.folk, 0, [p.id, o.id]);
        this.#log('born', { who: [c.id, p.id, o.id], place: p.home }, [], 0);
      }
      p.esteem = clamp(p.esteem + (p.job === 'leader' ? -0.006 * q.hunger : 0.00006 * (0.5 + p.kind)), 0, 2);
    }
  }
  #die(p, of, causes = [], at = null, by) {
    const { s } = this;
    if (p.dead) return;
    p.dead = this.day;
    const led = Object.keys(s.folks).find(f => s.folks[f].leader === p.id),
      q = s.places[p.home],
      e = this.#log(
        'died',
        { who: [p.id], of, by, place: p.home, at, led },
        causes,
        led ? 3 : of === 'age' || of === 'mishap' ? 0 : 1,
      );
    if (q && !at) q.graves++;
    if (s.people[p.partner]) s.people[p.partner].partner = null;
    if (typeof p.away === 'string') {
      const r = s.roads[p.away];
      r.post = r.post.filter(i => i !== p.id);
    }
    for (const c of s.parties) if (c.who.includes(p.id)) c.who = c.who.filter(i => i !== p.id);
    if (led) this.#fall(led, e, of === 'violence');
    return e;
  }
  // The one who spoke for a people is gone. Once, and another steps up, though not everyone may agree who. Again and again, and there is
  // soon no people left to speak for: whoever is strongest near by takes what they can, or someone nobody had heard of does.
  #fall(f, e, violent) {
    const { s } = this,
      F = s.folks[f];
    F.leader = null;
    F.shaken = (F.shaken ?? 0) + (violent ? 1 : 0.2);
    const able = this.folk(f).filter(p => this.age(p) > 20),
      mine = this.holds(f);
    if (!mine.length) return this.#choose(f, [e]);
    if (F.shaken > 2.6 || able.length < 2) return this.#apart(f, e);
    this.#choose(f, [e]);
    const n = this.leader(f),
      rival = able
        .filter(p => p !== n && p.bold + p.greed > 0.9)
        .sort((a, b) => b.bold + b.esteem - a.bold - a.esteem)[0];
    if (
      !n ||
      !rival ||
      (!violent && this.#r('peoples') > 0.12) ||
      (violent && F.shaken < 1.5 && this.#r('peoples') > 0.45)
    )
      return;
    if (rival.home !== n.home && s.places[rival.home]?.folk === f)
      this.#rise(rival, rival.home, f, e, 'broke away');
    else if (violent) {
      const l = able.filter(p => p.home === n.home && !p.away && p.bold > 0.5).slice(0, 6),
        k = this.#log('feud', { folk: f, place: n.home, who: [n.id, rival.id] }, [e], 2);
      F.weary += 0.2;
      for (const p of l)
        if (this.#r('peoples') < 0.4) {
          p.health -= 0.3 + 0.6 * this.#r('peoples');
          if (p.health < 0.1 && p !== n) this.#die(p, 'violence', [k], 'fight');
          else p.health = Math.max(0.15, p.health);
        }
    }
  }
  #rise(p, place, from, e, kind) {
    // someone and a place become a people of their own
    const { s } = this,
      id = 'm' + s.next++,
      old = this.def(from),
      F = (s.folks[id] = {
        leader: null,
        regard: {},
        shut: {},
        truce: {},
        why: {},
        weary: 0,
        since: this.day,
      });
    s.made[id] = {
      name: `${p.name}'s people`,
      from,
      chooses: this.#one('peoples', ['strength', 'esteem']),
      kin: old.kin,
      names: old.names,
      wants: { ...old.wants, rule: clamp((old.wants.rule ?? 0) + p.bold - 0.4, 0, 1) },
      colour: Math.floor(this.#r('peoples') * 1e6),
      regard: {},
    };
    for (const o in s.folks)
      if (o !== id) {
        F.regard[o] = o === from ? -0.45 : (s.folks[from].regard[o] ?? 0) * 0.5;
        s.folks[o].regard[id] = o === from ? -0.5 : -0.1;
        if (o === from) {
          F.why[o] = e;
          s.folks[o].why[id] = e;
        }
      }
    const q = s.places[place];
    q.folk = id;
    q.unrest = 0;
    for (const o of this.at(place))
      if (o.folk === from && (o === p || kind !== 'broke away' || this.#r('peoples') < 0.75)) o.folk = id;
    const k = this.#log(kind, { folk: id, against: from, place, who: [p.id] }, [e], 3);
    q.why.taken = k;
    p.job = 'leader';
    F.leader = p.id;
    if (p.away) this.#fetch(p);
    return id;
  }
  #fetch(p) {
    const { s } = this;
    for (const r of Object.values(s.roads)) r.post = r.post.filter(i => i !== p.id);
    for (const c of s.parties) c.who = c.who.filter(i => i !== p.id);
    p.away = null;
  }
  #apart(f, e) {
    const { s } = this,
      k = this.#log('fell apart', { folk: f, place: this.holds(f)[0] }, [e], 3);
    s.folks[f].gone = this.day;
    s.folks[f].leader = null;
    for (const r of Object.values(s.roads))
      if (r.holder === f) {
        r.holder = null;
        r.toll = 0;
        for (const i of r.post) s.people[i].away = null;
        r.post = [];
      }
    for (const id of this.holds(f)) {
      const here = this.at(id)
          .filter(p => p.folk === f && this.age(p) > 18)
          .sort((a, b) => b.bold + b.greed * 0.5 - a.bold - a.greed * 0.5),
        near = Object.keys(s.folks)
          .filter(
            o =>
              o !== f &&
              !s.folks[o].gone &&
              !this.def(o).wants.apart &&
              s.folks[o].leader &&
              this.holds(o).some(h => this.way(h, id, o, true)),
          )
          .sort((a, b) => this.might(this.folk(b)) - this.might(this.folk(a)))[0];
      if (near && (this.#r('peoples') < 0.45 || !here.length || Object.keys(s.folks).length > 14)) {
        const q = s.places[id];
        q.folk = near;
        q.unrest = 0.3;
        q.why.taken = this.#log(
          'taken',
          {
            place: id,
            from: this.holds(near)[0],
            folk: near,
            against: f,
            won: near,
            who: [s.folks[near].leader],
          },
          [k],
          3,
        );
        for (const p of this.here(this.holds(near).find(h => h !== id) ?? id)
          .filter(p => p.job === 'guard' && p.folk === near)
          .slice(0, 3))
          p.home = id;
      } else if (here.length) this.#rise(here[0], id, f, k, 'took over');
    }
    for (const p of this.folk(f))
      if (s.places[p.home]?.folk && this.#r('peoples') < 0.5) p.folk = s.places[p.home].folk;
  }
  // ---------------------------------------------------------------- the one who plays
  // What a people thinks of the stranger, -1 to 1. Below about -0.35 they do not talk, they reach for what is at hand.
  // What a people thinks of whoever is playing: what they have seen for themselves, who else that is friends with, and what the greater powers say (standing.js).
  own(f) {
    return this.s.you[f] ?? this.def(f)?.you ?? 0;
  }
  you(f) {
    const v = this.own(f);
    if (!bearing.of) return v;
    const r = this.s.folks[f]?.regard;
    let w = v + bearing.of.sway(this.def(f));
    if (r)
      for (const o in r) if (r[o] < -0.25 && this.s.you[o] > 0.2) w += r[o] * (this.s.you[o] - 0.2) * 1.1;
    return clamp(w, -1, 1);
  }
  wrong(f, by) {
    if (this.def(f)) {
      this.s.you[f] = clamp(this.own(f) + by, -1, 1);
      bearing.of?.done(this.def(f), by);
    }
  }
  // The stranger has hurt someone. Returns true if they will not get up. Nobody is safe from this, whoever they are.
  strike(p, hurt) {
    const fresh = p.health;
    if (bearing.of && fresh > 0 && p.job !== 'guard' && this.you(p.folk) > -0.4)
      bearing.of.wicked(p.health - hurt <= 0.05 ? 0.22 : 0.05);
    p.health -= hurt;
    this.wrong(p.folk, fresh > 0 ? -0.22 : 0);
    if (p.health > 0.05) return false;
    const f = p.folk,
      led = this.leader(f) === p;
    this.wrong(f, led ? -1 : -0.4);
    for (const o in this.s.folks)
      if (o !== f && (this.s.folks[o].regard[f] ?? 0) < -0.35) this.wrong(o, led ? 0.4 : 0.1);
    this.#die(p, 'violence', [], null, 'you');
    return true;
  }
  take(g, n, place) {
    const q = this.s.places[place],
      k = Math.min(n, q.stock[g]);
    q.stock[g] -= k;
    return k;
  }
  // Each people has its own way of finding who speaks for it, so it matters who dies.
  #choose(f, causes) {
    if (this.s.folks[f].gone) return;
    const { s } = this,
      by = this.def(f).chooses,
      l = this.folk(f).filter(
        p => this.age(p) > 21 && (this.age(p) < 72 || this.kin(p) !== 'human') && s.places[p.home],
      ),
      score = p =>
        by === 'strength'
          ? p.bold * 1.3 + p.greed * 0.4 + p.esteem * 0.4
          : by === 'age'
            ? this.age(p) / 60 + p.faith * 0.7 + p.esteem * 0.3
            : p.esteem + p.kind * 0.7 + (s.places[p.home].folk === f ? 0.1 : 0),
      was = s.people[s.folks[f].leader];
    if (was && !was.dead) was.job = 'idle';
    if (!l.length) {
      s.folks[f].leader = null;
      return;
    }
    const n = l.reduce((a, b) => (score(b) > score(a) ? b : a));
    if (typeof n.away === 'string') {
      const r = s.roads[n.away];
      r.post = r.post.filter(i => i !== n.id);
      n.away = null;
    }
    n.job = 'leader';
    s.folks[f].leader = n.id;
    if (causes.length || this.day) this.#log('leads', { who: [n.id], folk: f, place: n.home }, causes, 3);
  }
  leader(f) {
    return this.s.people[this.s.folks[f].leader];
  }
  #regard(a, b, by, why) {
    if (!a || !b || a === b || !this.s.folks[a] || !this.s.folks[b]) return;
    const F = this.s.folks[a];
    F.regard[b] = clamp(F.regard[b] + by, -1, 1);
    if (by < -0.04 && why) F.why[b] = why;
    if (by < 0) F.truce[b] = F.truce[b] > this.day && by > -0.08 ? F.truce[b] : 0;
  }
  #hurt(l, hard, why, by, soft) {
    // some are cut about, some do not get up
    const { s } = this,
      dead = [];
    for (const p of [...l])
      if (this.#r('fights') < hard * (soft && p.home ? 0.3 : 1)) {
        p.health -= 0.2 + this.#r('fights') * 0.75;
        if (p.health <= 0.08) dead.push(p);
        else p.health = Math.max(0.1, p.health);
      }
    for (const p of dead) {
      const e = this.#die(p, 'violence', [why], s.places[p.home] ? 'fight' : null);
      this.#regard(p.folk, by, -0.07, e);
      for (const k of this.living())
        if (k.partner === p.id || k.parents.includes(p.id) || p.parents.includes(k.id) || p.partner === k.id)
          k.grudge[by] = (k.grudge[by] ?? 0) + 1;
      if (s.places[p.home]) s.places[p.home].graves++;
    }
    return dead;
  }

  // ---------------------------------------------------------------- on the road
  #send(kind, from, to, who, o = {}, causes = [], force = false) {
    if (!who.length) return null;
    const { s } = this,
      folk = who[0].folk,
      path = this.way(from, to, folk, force);
    if (!path) return null;
    for (const p of who) {
      if (typeof p.away === 'string') {
        const r = s.roads[p.away];
        r.post = r.post.filter(i => i !== p.id);
      }
    }
    const c = {
      id: s.next++,
      kind,
      folk,
      from,
      to,
      at: from,
      path,
      leg: 0,
      gone: 0,
      pace: kind === 'raid' || kind === 'war' ? 125 : 105,
      who: who.map(p => p.id),
      load: {},
      coin: 0,
      why: causes.filter(Boolean),
      news: Object.keys(s.places[from]?.heard ?? {}),
      wait: 0,
      ...o,
    };
    for (const p of who) p.away = c.id;
    s.parties.push(c);
    return c;
  }
  #home(c) {
    const { s } = this;
    for (const i of c.who) {
      const p = s.people[i];
      if (p.away === c.id) p.away = null;
    }
    s.parties = s.parties.filter(q => q !== c);
  }
  #back(c) {
    if (c.free) {
      c.homeward = true;
      c.goal = c.out ?? this.set.places[c.from].at;
      return;
    }
    const h = c.from,
      f = c.folk;
    c.path = this.way(c.at, h, f, true) ?? this.way(c.at, h, f) ?? null;
    if (!c.path) {
      c.wait = 6;
      c.path = [];
    }
    c.leg = 0;
    c.gone = 0;
    c.to = h;
    c.homeward = true;
  }
  #move(c) {
    if (c.free) return this.#wander(c);
    const { s } = this;
    if (!c.who.length) {
      if (WORTH.some(g => c.load[g] > 1)) this.#mark('wreck', this.#spot(c), c.last);
      return this.#home(c);
    }
    if (c.wait > 0) {
      c.wait--;
      return;
    }
    const L = c.path[c.leg];
    if (!L) return c.at === c.to ? this.#arrive(c) : this.#back(c);
    const w = this.ways.get(L.road),
      r = s.roads[L.road],
      was = c.gone;
    c.gone += c.pace;
    if (w.crossing && was < w.long * 0.45 && c.gone >= w.long * 0.45) {
      // at the water
      if (this.stopped(L.road)) {
        c.gone = was;
        const back = c.gone,
          alt = this.way(c.at, c.to, c.folk);
        if (alt && alt[0].road !== L.road) {
          c.path = alt;
          c.leg = 0;
          c.gone = 0;
        } else if ((c.held = (c.held ?? 0) + 1) > 30) {
          c.held = 0;
          c.gone = back;
          this.#turned(c, r.why ?? s.sky.why);
        } else c.wait = 5;
        return;
      }
      if (r.holder && r.holder !== c.folk && r.post.length) {
        const H = r.holder,
          rg = s.folks[H].regard[c.folk],
          hot = c.kind === 'war' || c.kind === 'raid';
        if ((hot && !this.calm(H, c.folk)) || (rg < -0.55 && !this.calm(H, c.folk) && !c.homeward)) {
          if (hot) {
            if (
              !this.#clash(
                c,
                r.post.map(i => s.people[i]),
                L.road,
              )
            )
              return;
          } else return this.#turned(c, s.folks[H].why[c.folk]);
        } else if (r.toll && ['trade', 'aid'].includes(c.kind)) {
          const v = sum(WORTH, g => (c.load[g] ?? 0) * GOODS[g]),
            t = v * r.toll,
            h = this.holds(H)[0];
          let owed = t;
          if (c.coin > 0) {
            const paid = Math.min(c.coin, owed);
            c.coin -= paid;
            owed -= paid;
            if (h) s.places[h].coin += paid;
          }
          if (owed > 0)
            for (const g of WORTH)
              if (c.load[g] > 0) {
                const n = Math.min(c.load[g], owed / GOODS[g]);
                c.load[g] -= n;
                owed -= n * GOODS[g];
                if (h) s.places[h].stock[g] += n;
                break;
              }
          r.took = (r.took ?? 0) + t;
          this.#regard(c.folk, H, -0.007 * (0.5 + (this.def(c.folk).wants.free ?? 0)), r.whyHeld);
        }
      }
    }
    if (c.kind === 'raid' || c.kind === 'war' || c.kind === 'patrol' || c.kind === 'band')
      for (const o of [...s.parties])
        if (o !== c && o.folk !== c.folk && o.path[o.leg]?.road === L.road && !this.calm(c.folk, o.folk)) {
          const back = o.path[o.leg].to !== L.to,
            there = back ? w.long - o.gone : o.gone;
          if (
            Math.abs(there - c.gone) < c.pace * 1.1 &&
            ((s.folks[c.folk].regard[o.folk] ?? 0) < (c.kind === 'band' ? -0.2 : -0.45) ||
              o.kind === 'raid') &&
            !o.met
          ) {
            o.met = this.day;
            if (
              !this.#clash(
                c,
                o.who.map(i => s.people[i]),
                L.road,
                o,
              )
            )
              return;
          }
        }
    if (c.gone >= w.long) {
      c.at = L.to;
      c.leg++;
      c.gone = 0;
      if (c.leg >= c.path.length) this.#arrive(c);
    }
  }
  // ---------------------------------------------------------------- out in the open
  // A few people out looking: for scrap, for game, for whoever is out there. They go from place to place for a day or three, and whom they
  // meet nobody has planned. Two bands that see each other walk up to each other, and what follows depends on what lies between their peoples.
  #band(f) {
    const { s, set } = this,
      out = s.parties.filter(c => c.kind === 'band' && c.folk === f).length;
    for (const id of this.holds(f)) {
      const men = this.fighters(id).filter(p => p.folk === f && p.job !== 'leader' && p.health > 0.7),
        q = s.places[id];
      if (q.hunger > 0.05 || (q.stock.grain && this.days(id) < 16)) continue;
      if (out > 1 || men.length < 3 || this.#r('roads') > (out ? 0.03 : 0.16)) continue;
      const who = men
        .sort((a, b) => ((a.id * 7 + this.day) % 11) - ((b.id * 7 + this.day) % 11))
        .slice(0, Math.min(men.length - 1, 2 + Math.floor(this.#r('roads') * 4)));
      if (!set.roam) {
        const to = this.#one(
          'roads',
          Object.keys(s.places).filter(o => o !== id),
        );
        this.#send('band', id, to, who);
        return;
      }
      const at = set.places[id].at,
        near = set.roam.spots.filter(q => Math.hypot(q[0] - at[0], q[1] - at[1]) < 1700),
        stops = Array.from({ length: 2 + Math.floor(this.#r('roads') * 3) }, () =>
          this.#one('roads', near),
        ).filter(Boolean);
      if (!stops.length) continue;
      const c = {
        id: s.next++,
        kind: 'band',
        free: true,
        folk: f,
        from: id,
        to: id,
        at: id,
        path: [],
        leg: 0,
        gone: 0,
        pace: 105,
        who: who.map(p => p.id),
        load: {},
        coin: 0,
        why: [],
        news: Object.keys(s.places[id].heard),
        wait: 0,
        P: [...at],
        Q: [...at],
        goal: stops.shift(),
        stops,
        met: {},
      };
      for (const p of who) p.away = c.id;
      s.parties.push(c);
      return;
    }
  }
  #wander(c) {
    const { s, set } = this,
      who = c.who.map(i => s.people[i]).filter(p => p && !p.dead);
    c.P = c.Q;
    if (!who.length || (c.out && this.day - c.since > 12)) return this.#gone(c);
    if (c.meet) {
      const m = c.meet,
        o = s.parties.find(q => q.id === m.id);
      c.meet = null;
      if (o) {
        if (o.meet?.id === c.id) o.meet = null;
        if (o.free) {
          o.P = o.Q;
        }
        if (m.fight) {
          const ok = this.#clash(
            c,
            o.who.map(i => s.people[i]),
            null,
            o,
          );
          if (ok && who.filter(p => !p.dead && p.health > 0.5).length < 2) this.#back(c);
          c.Q = [...c.P];
          if (o.free) o.Q = [...o.P];
          o.stood = c.stood = s.hour;
          return;
        }
        const h = s.places[c.from],
          g = s.places[o.from];
        if (h && g)
          for (const [a, b] of [
            [c, o],
            [o, c],
          ])
            a.news = [...new Set([...a.news, ...b.news.slice(-8)])];
        this.#regard(c.folk, o.folk, 0.012);
        this.#regard(o.folk, c.folk, 0.012);
        this.#log('met', { folk: c.folk, with: o.folk, who: [c.who[0], o.who[0]], at: [...c.P] }, [], 0);
        c.rest = 1;
        if (o.free) o.rest = 1;
        return;
      }
    }
    if (c.stood === s.hour) return;
    const here = c.P;
    if (!c.homeward || c.who.length > 1)
      for (const o of s.parties) {
        if (o === c || o.folk === c.folk || !o.who.length || o.meet || (c.met[o.id] ?? -9) > this.day - 1)
          continue;
        const q = o.free ? o.Q : this.#spot(o),
          d = Math.hypot(q[0] - here[0], q[1] - here[1]);
        if (d > 190) continue;
        c.met[o.id] = this.day;
        if (!o.free && this.#r('roads') < 0.6) continue;
        if (o.met && typeof o.met === 'object') o.met[c.id] = this.day;
        const A = s.folks[c.folk],
          rg = Math.min(A.regard[o.folk] ?? 0, s.folks[o.folk]?.regard[c.folk] ?? 0),
          us = this.might(who),
          them = this.might(o.who.map(i => s.people[i])),
          goods = WORTH.some(g => o.load?.[g] > 2);
        const foul =
          !this.calm(c.folk, o.folk) &&
          (o.kind === 'raid' ||
            o.kind === 'war' ||
            rg < -0.18 ||
            this.#r('roads') < 0.18 + (goods ? 0.25 * (this.leader(c.folk)?.greed ?? 0.5) : 0) - rg * 0.3);
        if (foul && us < them * 0.55) {
          const k = 105 / (d || 1);
          c.Q = this.#round(here[0] - (q[0] - here[0]) * k, here[1] - (q[1] - here[1]) * k);
          return this.#back(c);
        } // outnumbered, and they know it
        let at;
        if (o.free) {
          at = [(here[0] + q[0]) / 2, (here[1] + q[1]) / 2];
          o.P = o.Q;
          const k = 1.6 / (d || 1),
            vx = (q[0] - here[0]) * k,
            vz = (q[1] - here[1]) * k;
          o.Q = [at[0] + vx, at[1] + vz];
          at = [at[0] - vx, at[1] - vz];
          o.stood = s.hour;
          o.meet = { id: c.id, fight: foul };
        } else {
          const w = this.along(o, (s.hour + 1) / HOURS);
          at = [w.x + 2.5, w.z];
        }
        c.Q = at;
        c.meet = { id: o.id, fight: foul };
        return;
      }
    if (c.rest > 0) {
      c.rest--;
      return;
    }
    const gx = c.goal[0] - here[0],
      gz = c.goal[1] - here[1],
      far = Math.hypot(gx, gz);
    if (far < 12) {
      if (c.homeward) {
        if (c.out) return this.#gone(c);
        this.#hear(c.from);
        for (const i of c.news) if (this.event(+i)) s.places[c.from].heard[i] ??= this.day;
        for (const g of WORTH) s.places[c.from].stock[g] += c.load[g] ?? 0;
        return this.#home(c);
      }
      c.rest = 1 + Math.floor(this.#r('roads') * 4);
      c.load.tools = (c.load.tools ?? 0) + this.#r('roads') * 0.4;
      if (c.stops.length) c.goal = c.stops.shift();
      else this.#back(c);
      return;
    }
    const k = Math.min(1, c.pace / far);
    c.Q = this.#round(
      here[0] + gx * k,
      here[1] + gz * k,
      far * (1 - k) < 1 ? null : [gz / far, -gx / far],
      c.goal,
      here,
    );
  }
  // toward: a game may say where its traveller is, and some of them will happen to come by. The rest go where they like.
  // Those who live nowhere: they come from somewhere else, cross, and are not seen again, unless something happens to them here.
  #pass() {
    const { s, set } = this,
      R = set.roam;
    if (!R?.folks?.length) return;
    for (let k = 0; k < 4; k++) {
      if (s.parties.filter(c => c.out).length >= (R.most ?? 9) || this.#r('roads') > 0.8) continue;
      const f = this.#one('roads', R.folks),
        d = this.def(f),
        [X, Z, S] = R.box,
        edge = n => {
          const t = 0.12 + 0.76 * this.#r('roads');
          return n === 0
            ? [X, Z + t * S]
            : n === 1
              ? [X + S, Z + t * S]
              : n === 2
                ? [X + t * S, Z]
                : [X + t * S, Z + S];
        },
        a = Math.floor(this.#r('roads') * 4),
        P = edge(a),
        n = d.few + Math.floor(this.#r('roads') * (d.many - d.few + 1)),
        who = [];
      for (let i = 0; i < n; i++) {
        const p = this.#person(null, f, 19 + this.#r('roads') * 36);
        p.job = d.arms > 0.3 ? 'guard' : 'merchant';
        who.push(p);
      }
      const stops = Array.from({ length: 1 + Math.floor(this.#r('roads') * 3) }, () =>
          this.#one('roads', R.spots),
        ),
        w = this.toward;
      if (w && this.#r('roads') < 0.6) {
        const b = this.#r('roads') * 6.283,
          l = 40 + 160 * this.#r('roads');
        stops[0] = [w[0] + Math.sin(b) * l, w[1] + Math.cos(b) * l];
      }
      const c = {
        id: s.next++,
        kind: 'band',
        free: true,
        folk: f,
        from: null,
        to: null,
        at: null,
        path: [],
        leg: 0,
        gone: 0,
        pace: 105,
        who: who.map(p => p.id),
        load: d.goods ? { grain: 8 + 10 * this.#r('roads'), tools: 2 * this.#r('roads') } : {},
        coin: 0,
        why: [],
        news: [],
        wait: 0,
        P,
        Q: [...P],
        goal: stops.shift(),
        stops,
        met: {},
        out: edge((a + 1 + Math.floor(this.#r('roads') * 3)) % 4),
        since: this.day,
        rest: Math.floor(this.#r('roads') * 12),
      };
      for (const p of who) p.away = c.id;
      s.parties.push(c);
    }
  }
  #gone(c) {
    if (!c.out) return this.#home(c);
    const { s } = this,
      told = new Set(s.log.flatMap(e => e.who ?? []));
    for (const i of c.who)
      if (told.has(i)) {
        s.people[i].gone = this.day;
        s.people[i].away = null;
      } else delete s.people[i];
    s.parties = s.parties.filter(q => q !== c);
  }
  #round(x, z, side, ...in1) {
    for (const [a, b, r] of this.set.roam?.solid ?? []) {
      const dx = x - a,
        dz = z - b,
        d = Math.hypot(dx, dz);
      if (d < r && !in1.some(q => Math.hypot(q[0] - a, q[1] - b) < r - 1)) {
        const u = d < 1 && side ? side : [dx / (d || 1), dz / (d || 1)];
        x = a + u[0] * r;
        z = b + u[1] * r;
      }
    }
    return [x, z];
  }
  #spot(c) {
    const p = this.along(c);
    return [p.x, p.z];
  }
  #turned(c, why) {
    if (c.homeward) {
      c.wait = 24;
      return;
    }
    const e = this.#log(
        'turned back',
        { folk: c.folk, place: c.from, who: c.who.slice(0, 2), at: this.#spot(c) },
        [why],
        1,
      ),
      h = this.s.places[c.from];
    if (h) h.why.trade = e;
    if (c.kind === 'leaving') {
      c.to = c.from;
    }
    this.#back(c);
  }
  // Two companies on a road. True if the first can go on.
  #clash(c, them, road, other) {
    const { s } = this;
    them = them.filter(p => p && !p.dead);
    const us = c.who.map(i => s.people[i]);
    if (!them.length) return true;
    const B = them[0].folk,
      a = this.might(us) * (0.6 + this.#r('fights') * 0.8),
      b = this.might(them) * (0.6 + this.#r('fights') * 0.8) * (other ? 1 : 1.25),
      won = a > b,
      at = this.#spot(c),
      kind = other
        ? other.kind === 'trade' || other.kind === 'aid'
          ? 'robbed'
          : 'skirmish'
        : 'fight at the crossing',
      e = this.#log(
        kind,
        {
          folk: c.folk,
          against: B,
          who: [us[0].id, them[0].id],
          sides: [c.who.slice(), them.map(p => p.id)],
          road,
          at,
          place: c.from,
          to: other?.from,
          won: won ? c.folk : B,
        },
        [...c.why, s.folks[c.folk].why[B]],
        c.free ? 1 : 2,
      );
    c.last = e;
    if (other) other.last = e;
    const k = c.free ? 0.3 : 1;
    this.#regard(B, c.folk, (kind === 'robbed' ? -0.22 : -0.12) * k, e);
    this.#regard(c.folk, B, -0.06 * k, e);
    const lost = [
      ...this.#hurt(us, won ? 0.25 : 0.6, e, B, c.free),
      ...this.#hurt(them, won ? 0.6 : 0.25, e, c.folk, c.free),
    ];
    s.folks[c.folk].weary += 0.05 + 0.1 * lost.length;
    s.folks[B].weary += 0.05 + 0.1 * lost.length;
    if (lost.length) this.#mark('cairn', at, e, { n: lost.length });
    us[0].esteem += won ? 0.12 : -0.05;
    if (won) {
      if (other) {
        if (kind === 'robbed') {
          for (const g of WORTH)
            if (other.load[g]) {
              const n = other.load[g] * (c.free ? 0.3 : 0.8);
              c.load[g] = (c.load[g] ?? 0) + n;
              other.load[g] -= n;
            }
          this.#mark('wreck', at, e);
          const h = s.places[other.from];
          if (h) h.why.trade = e;
        }
        this.#back(other);
        if (c.kind === 'raid' && kind === 'robbed') this.#back(c);
      } else {
        const r = s.roads[road];
        for (const i of [...r.post]) {
          s.people[i].away = null;
        }
        r.post = [];
        r.holder = null;
        r.toll = 0;
      }
      return true;
    }
    this.#back(c);
    return false;
  }
  #arrive(c) {
    const { s } = this,
      q = s.places[c.to],
      who = c.who.map(i => s.people[i]);
    if (c.to !== this.set.mouth && q) {
      this.#hear(c.to, c.fromFar ?? c.from);
      if (c.homeward && c.saw) q.know[c.saw.id] = c.saw.know;
      if (q.folk) {
        for (const i of c.news) if (this.event(+i)) q.heard[i] ??= this.day;
      }
      c.news = Object.keys(q.heard);
    }
    if (q?.sick && this.#r('roads') < 0.5) c.ill = q.why.sick;
    if (
      c.ill &&
      c.homeward &&
      s.places[c.from] &&
      !s.places[c.from].sick &&
      !(s.places[c.from].safe > this.day)
    ) {
      s.places[c.from].sick = 12;
      s.places[c.from].why.sick = this.#log('sickness', { place: c.from, brought: true }, [c.ill], 2);
      c.ill = null;
    }
    if (c.homeward && c.from === this.set.mouth) {
      for (const p of who) {
        p.home = null;
        p.gone = this.day;
        p.away = null;
      }
      s.parties = s.parties.filter(o => o !== c);
      return;
    } // newcomers who thought better of it: nobody settles at the edge of the map
    if (c.homeward) {
      if (q) {
        for (const g of WORTH) q.stock[g] += c.load[g] ?? 0;
        q.coin += c.coin;
        if (!q.folk) {
          q.folk = c.folk;
          q.left = null;
        }
        if (c.kind === 'trade') {
          q.why.lastTrade = this.day;
          who[0].esteem += 0.02;
        }
      }
      return this.#home(c);
    }
    const again = c.wait === -1;
    switch (c.kind) {
      case 'trade':
        this.#deal(c);
        c.wait = 4;
        return this.#back(c);
      case 'aid':
        for (const g of WORTH) {
          if (q) q.stock[g] += c.load[g] ?? 0;
          c.load[g] = 0;
        }
        if (q?.folk) {
          this.#regard(q.folk, c.folk, 0.3);
          this.#regard(c.folk, q.folk, 0.08);
          this.#log(
            'help came',
            { place: c.to, from: c.from, folk: c.folk, who: c.who.slice(0, 1) },
            c.why,
            2,
          );
        }
        return this.#back(c);
      case 'leaving':
        if (c.to === this.set.mouth) {
          for (const p of who) {
            p.home = null;
            p.gone = this.day;
            p.away = null;
          }
          s.parties = s.parties.filter(o => o !== c);
          return;
        }
        for (const p of who) p.home = c.to;
        if (!q.folk) {
          q.folk = c.folk;
          q.left = null;
        }
        for (const g of WORTH) q.stock[g] += c.load[g] ?? 0;
        return this.#home(c);
      case 'founding':
        if (q.folk && q.folk !== c.folk) {
          for (const g of WORTH) q.stock[g] += c.load[g] ?? 0;
        } else {
          const again = q.left !== null;
          q.folk = c.folk;
          q.left = null;
          q.since = this.day;
          q.houses = Math.max(q.houses - q.burnt, 2);
          q.burnt = 0;
          for (const g of WORTH) q.stock[g] += c.load[g] ?? 0;
          q.coin += c.coin;
          this.#log(
            again ? 'settled again' : 'founded',
            { place: c.to, from: c.from, folk: c.folk, who: c.who.slice(0, 3) },
            c.why,
            3,
          );
        }
        for (const p of who) {
          p.home = c.to;
          if (p.job !== 'child') p.job = 'idle';
        }
        this.#home(c);
        this.#hear(c.to);
        return this.#work(c.to, true);
      case 'mend': {
        const r = s.roads[c.road],
          first = r.whole;
        r.whole = Math.min(1, r.whole + 0.11 * who.length);
        c.days = (c.days ?? 0) + 1;
        if (r.whole >= 1 || c.days > 9) {
          this.#log(
            'bridge mended',
            { road: c.road, folk: c.folk, who: c.who.slice(0, 3), place: c.from },
            [r.why, ...c.why],
            3,
          );
          r.why = null;
          for (const o in s.folks) if (o !== c.folk) this.#regard(o, c.folk, 0.1);
          return this.#back(c);
        }
        c.wait = 22;
        return;
      }
      case 'claim': {
        const r = s.roads[c.road];
        if (
          r.holder &&
          r.holder !== c.folk &&
          r.post.length &&
          !this.#clash(
            c,
            r.post.map(i => s.people[i]),
            c.road,
          )
        )
          return;
        this.#hold(c);
        return;
      }
      case 'patrol':
      case 'band':
        if (again || c.days) return this.#back(c);
        c.days = 1;
        c.wait = 6;
        return;
      case 'raid':
      case 'war':
        return this.#assault(c);
    }
    this.#back(c);
  }
  #deal(c) {
    const { s } = this,
      q = s.places[c.to],
      out = c.to === this.set.mouth,
      H = s.places[c.from];
    if (!out && (!q.folk || s.folks[q.folk].shut[c.folk])) {
      const e = this.#log(
        'refused',
        { folk: c.folk, place: c.from, to: c.to, by: q.folk },
        [q.folk ? s.folks[q.folk].why[c.folk] : null],
        1,
      );
      H.why.trade = e;
      return;
    }
    for (const g of WORTH)
      if (c.load[g] > 0) {
        const p = this.price(c.to, g) * (out ? 1 : 0.92),
          n = out ? c.load[g] : Math.min(c.load[g], Math.max(0, q.coin + 25) / p);
        c.load[g] -= n;
        c.coin += n * p;
        if (!out) {
          q.stock[g] += n;
          q.coin -= n * p;
        }
      }
    const best = WORTH.map(g => [g, this.price(c.from, g) - this.price(c.to, g) * 1.05, g])
      .filter(b => b[1] > 0)
      .sort((a, b) => b[1] / GOODS[b[0]] - a[1] / GOODS[a[0]]);
    for (const [g] of best.slice(0, 2)) {
      const p = this.price(c.to, g),
        n = Math.min(
          c.cap - sum(WORTH, k => c.load[k] ?? 0),
          c.coin / p,
          out ? 60 : Math.max(0, q.stock[g] - this.uses(c.to)[g] * (g === 'grain' ? 26 : 12)),
        );
      if (n > 0.5) {
        c.load[g] = (c.load[g] ?? 0) + n;
        c.coin -= n * p;
        if (!out) {
          q.stock[g] -= n;
          q.coin += n * p;
        }
      }
    }
    c.saw = {
      id: c.to,
      know: this.#prices(c.to),
    };
    if (!out) {
      this.#regard(q.folk, c.folk, 0.018);
      this.#regard(c.folk, q.folk, 0.018);
    }
  }
  // One merchant looks at what is known of prices and of the road, and goes if it pays.
  #trade(id) {
    const { s } = this,
      q = s.places[id],
      m = this.here(id).filter(p => p.job === 'merchant' && p.health > 0.6);
    if (!m.length || this.stuck) return;
    const use = this.uses(id),
      home = this.#prices(id);
    let best = null;
    for (const to in q.know) {
      if (to === id || !this.open(id, to)) continue;
      const path = this.way(id, to, q.folk),
        far = sum(path, l => this.ways.get(l.road).long) / 1600,
        toll = sum(path, l => {
          const r = s.roads[l.road];
          return r.holder && r.holder !== q.folk ? r.toll : 0;
        }),
        K = q.know[to];
      let gain = 0;
      const load = {};
      let cap = CAP * 2;
      for (const g of WORTH.slice().sort(
        (a, b) => (K[b] - home[b]) / GOODS[b] - (K[a] - home[a]) / GOODS[a],
      )) {
        const mine = home[g],
          over =
            q.stock[g] - use[g] * (g === 'grain' ? 30 : 14) - (g === 'tools' ? this.at(id).length * 0.35 : 0),
          n = Math.min(cap, over);
        if (K[g] > mine * 1.12 && n > 1) {
          load[g] = n;
          cap -= n;
          gain += n * (K[g] - mine) - n * K[g] * toll;
        }
      }
      for (const g of WORTH) {
        const mine = home[g];
        if (mine > K[g] * 1.15)
          gain += Math.min(CAP, (q.coin + gain) / Math.max(0.2, K[g])) * (mine - K[g]) * 0.7;
      }
      gain -= 5 + 7 * far + 0.02 * (this.day - K.day);
      if (gain > 0 && gain > (best?.gain ?? 0)) best = { to, load, gain };
    }
    if (!best) {
      const cut = Object.keys(q.know).find(
        o => o !== id && (o === this.set.mouth || s.places[o].folk) && !this.open(id, o),
      );
      if (cut && !q.why.trade) {
        const b = this.set.roads.find(r => r.crossing === 'bridge' && s.roads[r.id].whole < 0.35);
        q.why.trade = b ? s.roads[b.id].why : (s.folks[q.folk].why[s.places[cut]?.folk] ?? null);
      }
      return;
    }
    const g = this.here(id).filter(p => p.job === 'guard'),
      who = [m[0], ...g.slice(0, this.#fear(q.folk) > 0.3 ? 1 : 0)],
      coin = Math.min(q.coin, 60),
      c = this.#send('trade', id, best.to, who, { load: best.load, coin, cap: CAP * 2 });
    if (!c) return;
    for (const k in best.load) q.stock[k] -= best.load[k];
    q.coin -= coin;
  }

  // ---------------------------------------------------------------- staying and going
  #haven(p, not) {
    const { s } = this;
    let best = null,
      v = 0.15;
    for (const id in s.places) {
      const q = s.places[id];
      if (id === not || !q.folk || !this.way(p.home, id, p.folk)) continue;
      const kin = this.at(id).some(o => o.parents.includes(p.id) || p.parents.includes(o.id)),
        like = q.folk === p.folk ? 0.5 : (s.folks[q.folk].regard[p.folk] ?? 0) * 0.8,
        n =
          like +
          (kin ? 0.3 : 0) +
          clamp(this.days(id) / 60, 0, 0.5) -
          q.hunger -
          (this.at(id).length >= (this.set.places[id].room ?? 24) ? 0.35 : 0);
      if (n > v) {
        v = n;
        best = id;
      }
    }
    return best;
  }
  #stay(id) {
    const { s } = this,
      q = s.places[id],
      all = this.at(id),
      heads = all.filter(
        p =>
          !p.away && this.age(p) > 17 && !(p.partner && p.partner < p.id && s.people[p.partner]?.home === id),
      );
    let went = 0;
    for (const p of heads) {
      const tired =
        q.hunger * 1.1 +
        (q.sick ? 0.1 : 0) +
        (p.folk !== q.folk ? 0.15 + q.unrest * 0.3 : 0) +
        (all.length < 6 ? 0.25 : 0) -
        p.faith * 0.25 -
        (p.job === 'leader' ? 0.35 : 0);
      if (tired < 0.3 || this.#r('lives') > tired * 0.7) continue;
      const to =
        this.#haven(p, id) ??
        (q.hunger > 0.4 && this.way(id, this.set.mouth, p.folk) ? this.set.mouth : null);
      if (!to) continue;
      const fam = all.filter(
        o => !o.away && (o === p || o.id === p.partner || (this.age(o) < 16 && o.parents.includes(p.id))),
      );
      const e = this.#log(
        'left',
        { place: id, to, who: fam.map(o => o.id).slice(0, 4), n: fam.length },
        [q.why.hunger, q.why.sick, q.why.taken, q.why.raid, q.why.trade],
        1,
      );
      q.why.leaving = e;
      if (s.folks[p.folk].leader === p.id && to === this.set.mouth) {
        p.job = 'idle';
        s.folks[p.folk].leader = null;
      }
      this.#send('leaving', id, to, fam, {}, [e]);
      if (++went > 1) break;
    }
    for (const f in s.folks)
      if (!s.folks[f].leader && this.folk(f).length > 2) this.#choose(f, [q.why.leaving]);
    // too many for the place: some of the young go and try another
    const room = this.set.places[id].room ?? 24;
    if (all.length > room * 0.86 && q.hunger < 0.1 && this.days(id) > 22 && this.#r('lives') < 0.1) {
      const free = Object.keys(s.places).filter(
          o =>
            !s.places[o].folk &&
            o !== this.set.mouth &&
            this.way(id, o, q.folk) &&
            !s.parties.some(c => c.to === o),
        ),
        w = this.def(q.folk).wants;
      if (!free.length) return;
      const to = free.reduce((a, b) => (this.#suits(b, w) > this.#suits(a, w) ? b : a)),
        young = heads
          .filter(p => this.age(p) < 40 && !['leader'].includes(p.job))
          .sort((a, b) => b.bold - a.bold)
          .slice(0, 3),
        who = [
          ...new Set(
            young.flatMap(p =>
              all.filter(
                o =>
                  !o.away &&
                  (o === p || o.id === p.partner || (this.age(o) < 16 && o.parents.includes(p.id))),
              ),
            ),
          ),
        ];
      if (who.length < 4) return;
      const n = who.length,
        load = {
          grain: Math.min(q.stock.grain * 0.4, n * 26),
          timber: Math.min(q.stock.timber * 0.4, 30),
          tools: Math.min(q.stock.tools * 0.3, n * 0.8),
          cures: q.stock.cures * 0.2,
        };
      const c = this.#send('founding', id, to, who, { load, coin: q.coin * 0.2 }, [
        s.places[to].left !== null
          ? this.s.log.findLast(e => e.kind === 'abandoned' && e.place === to)?.id
          : null,
      ]);
      if (c) {
        for (const g of WORTH) q.stock[g] -= load[g];
        q.coin *= 0.8;
      }
    }
  }
  #suits(id, w) {
    const P = this.set.places[id];
    return (
      P.soil * (1 + (w.free ?? 0)) +
      (P.herbs + P.woods) * 0.4 * (w.wood ?? 0) +
      (P.crossing ? 1.2 * (w.rule ?? 0) : 0)
    );
  }
  #strangers() {
    // people from elsewhere, who have heard there is room
    const { s } = this,
      m = this.set.mouth,
      n = this.living().length;
    if (this.#r('roads') > 0.2 * clamp((this.set.most ?? 60) / n - 0.75, 0, 1.6)) return;
    const from = this.set.places[m];
    if (!from) return;
    const live = Object.keys(s.places).filter(id => s.places[id].folk && id !== m);
    if (!live.length) {
      const id = Object.keys(this.set.places).find(i => i !== m && this.set.places[i].people),
        f = this.set.places[id].folk;
      const who = Array.from({ length: 6 }, () => this.#person(m, f, 18 + this.#r('roads') * 20));
      this.#send('founding', m, id, who, { load: { grain: 260, timber: 40, tools: 6, cures: 3 }, coin: 30 });
      return;
    }
    const fit = id => {
        const q = s.places[id];
        const busy = Object.values(s.roads).filter(r => r.holder === q.folk && r.toll > 0).length;
        return (
          Math.min(1, this.days(id) / 60) -
          q.hunger * 2 -
          (q.sick ? 0.5 : 0) +
          0.45 * busy +
          this.#r('roads') * 0.8 -
          this.at(id).length / 40
        );
      },
      id = live.reduce((a, b) => (fit(b) > fit(a) ? b : a)),
      f = s.places[id].folk;
    if (!this.way(m, id, f)) return;
    const a = this.#person(m, f, 19 + this.#r('roads') * 16),
      b = this.#person(m, f, 19 + this.#r('roads') * 16);
    a.partner = b.id;
    b.partner = a.id;
    const who = [a, b];
    if (this.#r('roads') < 0.5) who.push(this.#person(m, f, this.#r('roads') * 9, [a.id, b.id]));
    const e = this.#log('newcomers', { place: id, who: who.map(p => p.id) }, [], 1);
    this.#send('leaving', m, id, who, {}, [e]);
  }

  // ---------------------------------------------------------------- what a people decides
  #council(f) {
    const { s, set } = this,
      F = s.folks[f],
      L = this.leader(f),
      mine = this.holds(f);
    if (F.gone) return;
    if (!L || L.dead || !mine.length) {
      if (mine.length && this.folk(f).length > 2) this.#choose(f, []);
      return;
    }
    const W = this.def(f).wants,
      seat = s.places[L.home]?.folk === f ? L.home : mine[0],
      others = Object.keys(s.folks).filter(o => o !== f && this.holds(o).length),
      angry = o => -F.regard[o] + 0.12 * Object.keys(L.grudge).filter(k => k === o).length,
      men = this.fighters(seat).filter(p => p !== L),
      might = this.might(men),
      busy = k => s.parties.some(c => c.folk === f && c.kind === k);
    // those who believe. Machines are an offence to them, and there is always someone in the next town who is ready to listen
    if (W.creed) {
      for (const o of others) if (this.def(o).kin === 'machine') this.#regard(f, o, -0.02 * W.creed);
      if (this.#r('peoples') < 0.35) {
        const id = this.#one(
            'peoples',
            Object.keys(s.places).filter(
              i =>
                s.places[i].folk &&
                s.places[i].folk !== f &&
                this.open(seat, i) &&
                !this.def(s.places[i].folk).wants.apart,
            ),
          ),
          p =
            id &&
            this.here(id)
              .filter(
                p =>
                  p.folk !== f &&
                  this.kin(p) === 'human' &&
                  this.age(p) > 15 &&
                  p.job !== 'leader' &&
                  p.faith > 0.45,
              )
              .sort((a, b) => b.faith - a.faith)[0];
        if (p) {
          const was = p.folk;
          p.folk = f;
          const e = this.#log('took the creed', { who: [p.id], folk: f, against: was, place: id }, [], 1);
          this.#regard(s.places[id].folk, f, -0.05, e);
        }
      }
    }
    if (W.apart) return; // they want nothing from anyone, and ask only to be left
    // the ways things grate: felled woods, opened ruins, a hand on the crossing
    for (const o of others)
      for (const id of this.holds(o)) {
        const q = s.places[id];
        if (W.wood && q.woods < 0.72) {
          const e =
            q.woods < 0.6 && !q.feltOf
              ? (q.feltOf = this.#log('woods felled', { place: id, folk: o }, [], 2))
              : q.feltOf;
          this.#regard(f, o, -0.022 * W.wood * (0.8 - q.woods) * 5, e);
        }
        if (W.wood && q.dig) {
          const R = s.ruins[q.dig];
          if (R?.why && this.day - this.event(R.why)?.day < YEAR) this.#regard(f, o, -0.012 * W.wood, R.why);
        }
      }
    for (const r of set.roads)
      if (r.crossing && s.roads[r.id].holder && s.roads[r.id].holder !== f && s.roads[r.id].toll)
        this.#regard(
          f,
          s.roads[r.id].holder,
          -0.01 * (W.free ?? 0) - 0.006 * (W.rule ?? 0),
          s.roads[r.id].whyHeld,
        );
    // peace, when it has cost enough
    for (const o of others)
      if (
        F.regard[o] < -0.3 &&
        !this.calm(f, o) &&
        (F.weary > 0.45 || (L.kind > 0.75 && F.weary > 0.2)) &&
        s.folks[o].weary > 0.15 &&
        this.#r('peoples') < 0.25 + 0.5 * L.kind
      ) {
        const O = this.leader(o);
        if (O && this.#r('peoples') < 0.3 + O.kind * 0.6) {
          const e = this.#log(
              'peace',
              { folk: f, with: o, who: [L.id, O.id], place: seat, to: this.holds(o)[0] },
              [F.why[o], s.folks[o].why[f]],
              3,
            ),
            until = this.day + YEAR * (0.6 + this.#r('peoples'));
          for (const [a, b] of [
            [f, o],
            [o, f],
          ]) {
            s.folks[a].truce[b] = until;
            s.folks[a].regard[b] = Math.max(s.folks[a].regard[b], -0.12);
            s.folks[a].shut[b] = 0;
            s.folks[a].weary = 0;
          }
          L.esteem += 0.15;
          void e;
        }
      }
    // not selling to them any more, or again
    for (const o of others)
      if (!F.shut[o] && angry(o) > 0.5 - 0.12 * (W.free ?? 0) && !this.calm(f, o)) {
        F.shut[o] = this.#log(
          'gates shut',
          { folk: f, against: o, who: [L.id], place: seat, to: this.holds(o)[0] },
          [F.why[o]],
          2,
        );
        this.#regard(o, f, -0.08, F.shut[o]);
      } else if (F.shut[o] && F.regard[o] > -0.28) {
        this.#log(
          'gates opened',
          { folk: f, to: this.holds(o)[0], against: o, who: [L.id], place: seat },
          [F.shut[o]],
          2,
        );
        F.shut[o] = 0;
        this.#regard(o, f, 0.05);
      }
    // the fallen bridge
    for (const r of set.roads)
      if (
        r.crossing === 'bridge' &&
        s.roads[r.id].whole < 0.75 &&
        !s.parties.some(c => c.kind === 'mend') &&
        s.sky.high !== undefined &&
        !(s.sky.high > 0) &&
        this.season !== 3
      ) {
        const q = s.places[seat],
          hands = this.here(seat).filter(
            p =>
              !['child', 'leader', 'guard', 'merchant'].includes(p.job) && p.health > 0.6 && this.age(p) < 60,
          );
        if (q.stock.timber > 46 && q.stock.tools > 3 && hands.length > 5 && q.hunger < 0.4) {
          const c = this.#send('mend', seat, r.near ?? r.a, hands.slice(0, 4), { road: r.id }, [
            s.roads[r.id].why,
          ]);
          if (c) {
            q.stock.timber -= 34;
            q.stock.tools -= 1.5;
          }
          break;
        }
      }
    // hunger: ask those who like us, or take from those we do not
    const food = this.days(seat),
      poor = mine.reduce((a, b) => (this.days(b) < this.days(a) ? b : a));
    if (mine.length > 1 && this.days(poor) < 7 && poor !== seat && food > 45 && !busy('aid'))
      this.#help(f, seat, poor);
    if ((food < 5 && this.season !== 2) || s.places[seat].hunger > 0.2)
      for (const o of others) {
        const from = this.holds(o).find(id => this.days(id) > 34),
          O = this.leader(o);
        if (
          from &&
          O &&
          s.folks[o].regard[f] > 0.02 + 0.5 * (0.5 - O.kind) &&
          this.#r('peoples') < 0.6 * O.kind &&
          !s.parties.some(c => c.kind === 'aid' && c.to === seat)
        ) {
          this.#help(o, from, seat);
          break;
        }
      }
    const rich = others
        .flatMap(o => this.holds(o).map(id => [o, id]))
        .filter(([o, id]) => !this.calm(f, o) && this.way(seat, id, f, true)),
      odds = id => might / (0.6 + this.might(this.fighters(id)) * (1 + 0.22 * s.places[id].wall));
    if (men.length > 2 && !busy('raid') && !busy('war'))
      for (const [o, id] of rich) {
        const need = clamp((16 - food) / 16, 0, 1) + s.places[seat].hunger,
          will =
            angry(o) * 0.9 +
            need * 0.75 +
            L.bold * 0.35 +
            L.greed * 0.15 -
            L.kind * 0.4 -
            F.weary * 0.8 -
            (W.free ?? 0) * 0.35 -
            (W.wood ?? 0) * 0.15 +
            0.4 * Math.min(1, s.folks[o].shaken ?? 0) +
            clamp(Math.log(odds(id)) * 0.35, -0.6, 0.35);
        if (will > 0.72 && angry(o) > 0.12 && this.#r('peoples') < will - 0.35) {
          const take =
              angry(o) > 0.55 &&
              odds(id) > 1.5 &&
              (L.bold > 0.55 || L.greed > 0.7) &&
              this.folk(f).length > 12,
            who = men.sort((a, b) => b.bold - a.bold).slice(0, take ? 8 : 5),
            e = this.#log(
              take ? 'marched' : 'raid set out',
              { folk: f, against: o, place: seat, target: id, who: [L.id] },
              [
                need > 0.3
                  ? (s.places[seat].why.hunger ?? s.places[seat].why.food ?? s.places[seat].why.trade)
                  : null,
                F.why[o],
              ],
              1,
            );
          this.#send(take ? 'war' : 'raid', seat, id, who, {}, [e], true);
          break;
        }
      }
    // a hand on the crossing
    if (!busy('claim') && men.length > 3)
      for (const r of set.roads)
        if (r.crossing) {
          const q = s.roads[r.id],
            H = q.holder;
          if (H === f || q.whole < 0.35 || (H && this.calm(f, H))) continue;
          const hurt = H && this.barred(r.id, f) ? 0.6 : 0,
            will =
              (W.rule ?? 0) * 0.8 +
              L.greed * 0.3 +
              this.#fear(f) * 0.3 +
              hurt +
              (H ? angry(H) * 0.5 - 0.35 : 0) -
              (W.free ?? 0) * 0.2 -
              F.weary * 0.6;
          if (will > 0.62 && this.#r('peoples') < 0.3) {
            const who = men.slice(0, H ? 4 : 3),
              c = this.#send(
                'claim',
                seat,
                r.near ?? r.a,
                who,
                { road: r.id },
                [H ? F.why[H] : null, s.places[seat].why.trade],
                true,
              );
            if (c) break;
          }
        }
    if (this.#fear(f) > 0.4)
      for (const id of mine)
        if (s.places[id].wall < 3 && s.places[id].stock.timber > 50 && this.#r('peoples') < 0.3) {
          s.places[id].stock.timber -= 30;
          s.places[id].wall++;
          s.places[id].walled = Math.max(s.places[id].walled ?? 0, s.places[id].wall);
          this.#log(
            'wall raised',
            { place: id, folk: f },
            others.map(o => F.why[o]),
            1,
          );
        }
    if (!busy('patrol') && men.length > 3 && this.#fear(f) > 0.2) {
      const n = this.#one('peoples', set.roads);
      this.#send(
        'patrol',
        seat,
        n.b === seat ? n.a : n.b,
        men.slice(0, 2),
        {},
        others.map(o => F.why[o]),
      );
    }
  }
  #help(f, from, to) {
    const { s } = this,
      q = s.places[from],
      who = this.here(from)
        .filter(p => ['merchant', 'farmer', 'guard'].includes(p.job) && p.health > 0.6)
        .slice(0, 2),
      n = Math.min(90, q.stock.grain * 0.3);
    if (this.open(from, to) || this.way(from, to, f)) {
      const c = this.#send('aid', from, to, who, { load: { grain: n } }, [
        s.places[to].why.hunger ?? s.places[to].why.food,
      ]);
      if (c) q.stock.grain -= n;
      return c;
    }
  }
  #hold(c) {
    const { s } = this,
      r = s.roads[c.road],
      who = c.who.map(i => s.people[i]),
      was = r.holder;
    r.holder = c.folk;
    r.toll = 0.1 + 0.12 * (this.leader(c.folk)?.greed ?? 0.5);
    if ((this.def(c.folk).wants.free ?? 0) > 0.5) r.toll = 0;
    r.took = 0;
    r.post = [];
    r.home = c.from;
    const e = (r.whyHeld = this.#log(
      'crossing taken',
      { road: c.road, folk: c.folk, from: c.from, was, who: c.who.slice(0, 2) },
      c.why,
      3,
    ));
    s.parties = s.parties.filter(o => o !== c);
    for (const p of who) {
      p.away = c.road;
      r.post.push(p.id);
      p.job = 'guard';
    }
    for (const o in s.folks)
      if (o !== c.folk) this.#regard(o, c.folk, -0.06 - 0.12 * (this.def(o).wants.free ?? 0), e);
  }
  #posts(f) {
    // those who keep a crossing are relieved, or give it up
    const { s } = this;
    for (const id in s.roads) {
      const r = s.roads[id];
      if (r.holder !== f) continue;
      const mine = this.holds(f),
        h = mine.includes(r.home) ? r.home : mine[0];
      for (const i of [...r.post]) {
        const p = s.people[i];
        if (p.health < 0.5 || (this.day + i) % 26 === 0 || !h) {
          r.post = r.post.filter(k => k !== i);
          p.away = null;
        }
      }
      if (h && r.post.length < 2) {
        const g = this.here(h).filter(p => p.job === 'guard' && p.health > 0.6)[0];
        if (g) {
          g.away = id;
          r.post.push(g.id);
        }
      }
      if (!r.post.length || !h) {
        r.bare = (r.bare ?? 0) + 1;
        if (r.bare > 8 || !h) {
          this.#log(
            'crossing left',
            { road: id, folk: f },
            [r.whyHeld, h ? s.places[h].why.hunger : null],
            2,
          );
          r.holder = null;
          r.toll = 0;
          r.bare = 0;
          for (const i of r.post) s.people[i].away = null;
          r.post = [];
        }
      } else r.bare = 0;
    }
  }
  #assault(c) {
    const { s } = this,
      q = s.places[c.to],
      A = c.who.map(i => s.people[i]);
    if (!q.folk || q.folk === c.folk) return this.#back(c);
    const B = q.folk,
      D = this.fighters(c.to),
      war = c.kind === 'war',
      a = this.might(A) * (0.65 + this.#r('fights') * 0.7),
      b = this.might(D) * (0.65 + this.#r('fights') * 0.7) * (1 + 0.22 * q.wall),
      won = a > b,
      take = war && won && a > b * 1.15,
      e = this.#log(
        take ? 'taken' : war ? 'assault' : 'raid',
        {
          place: c.to,
          from: c.from,
          folk: c.folk,
          against: B,
          won: won ? c.folk : B,
          who: [A[0].id, D[0]?.id].filter(Boolean),
        },
        [...c.why, s.folks[c.folk].why[B]],
        take ? 3 : 2,
      );
    c.last = e;
    const lost = [...this.#hurt(A, won ? 0.22 : 0.6, e, B), ...this.#hurt(D, won ? 0.5 : 0.2, e, c.folk)];
    for (const f of [c.folk, B]) s.folks[f].weary += 0.12 + 0.1 * lost.length;
    this.#regard(B, c.folk, war ? -0.4 : -0.28, e);
    if (A[0]) A[0].esteem += won ? 0.25 : -0.1;
    if (D[0] && !won) D[0].esteem += 0.3;
    q.why.raid = e;
    q.wall = Math.max(0, q.wall - (won ? 1 : 0));
    if (won) {
      const angry = -s.folks[c.folk].regard[B];
      if (!take)
        for (const g of ['grain', 'tools', 'cures']) {
          const n = Math.min(
            q.stock[g] * (g === 'grain' ? 0.45 : 0.3),
            g === 'grain' ? c.who.length * 26 : 6,
          );
          c.load[g] = (c.load[g] ?? 0) + n;
          q.stock[g] -= n;
        }
      if (!take && angry + this.#r('fights') * 0.5 > 0.8 && q.houses > 1) {
        q.burnt++;
        q.houses--;
        this.#log('burnt', { place: c.to, folk: c.folk }, [e], 2);
      }
      if (take) {
        q.folk = c.folk;
        q.unrest = 0.15;
        q.why.taken = e;
        for (const o in s.folks) if (o !== c.folk && o !== B) this.#regard(o, c.folk, -0.15, e);
        const stay = A.filter(p => !p.dead).slice(0, 4);
        for (const p of stay) {
          p.home = c.to;
          p.job = 'guard';
          p.away = null;
        }
        c.who = c.who.filter(i => !stay.some(p => p.id === i));
        for (const p of this.here(c.to))
          if (p.folk === B && (p.bold > 0.7 || p.job === 'leader')) {
            const h = this.#haven(p, c.to);
            if (h) this.#send('leaving', c.to, h, [p], {}, [e], true);
          }
        if (!c.who.length) return this.#home(c);
      }
    }
    this.#back(c);
  }
}
