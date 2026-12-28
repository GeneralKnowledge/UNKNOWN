// What the traveller can do with their hands: cut trees, gather meat, light a fire against the dark, and build a little. And what other
// people then make of it: somebody moves into an empty cabin, a farm feeds a town, a bridge is used, a side that takes the country takes the house.
// None of it is needed. Everything is in the ledger (base/ledger.js), so it is still there, or still gone, whenever one comes back.
import { Felling } from 'base/felling.js';
import { WORKS } from 'base/works.js';
import { hash, smooth } from 'base/random.js';
import { bearing, YEAR } from 'base/world.js';
import { GEAR } from 'base/crowd.js';
import { FORDS } from './roads.js';
import { shares, CITIES, VERDURE } from './lands.js';

const any = (l, k) => l[Math.floor(hash(k, 7, 981) * l.length)];
export class Craft {
  constructor(g) {
    const { beasts } = g.woods;
    Object.assign(this, { g, beasts, hint: g.hint, dayOf: -1, gathered: new Set() });
    const { grove, ledger, stage } = g;
    grove.stands = (x, z) => ledger.stands(x, z, g.date());
    // The old forest takes a lifetime to come back, its edges a few years, the valley with all its water the least.
    this.felling = new Felling(stage, grove, () => ledger, {
      sound: g.sound,
      years: (x, z, t) => {
        const w = shares(x, z),
          deep = g.sample(x, z) && Math.max(0, g.out.hue);
        return (
          Math.round(
            (w[VERDURE] > 0.5 ? 3 : 4 + 5 * deep) *
              (0.7 + 0.6 * hash(Math.floor(x / 300), Math.floor(z / 300), 982)) *
              Math.max(0.7, t.s) *
              10,
          ) / 10
        );
      },
    });
    const { roads } = g,
      also = roads.works.also;
    roads.works.also = at => [
      ...also(at),
      ...this.felling
        .stumps(at.x, at.z, 70, g.date())
        .slice(0, 40)
        .map(s => ({
          id: `s${s.x.toFixed(0)},${s.z.toFixed(0)}`,
          kind: 'stump',
          x: s.x,
          z: s.z,
          yaw: s.x % 6,
          r: 0.42,
          done: 1,
        })),
      ...this.#fords(at),
    ];
    roads.onShow = (add, day) => {
      this.#dwellers(add, day);
      this.more?.(add, day);
    };
    beasts.hunt = {
      brave: 0.022,
      fire: (x, z) => this.fire(x, z),
      off: () => !!g.st.out || g.lift() > 0 || g.busy(),
      smell: () => g.st.bag.food > 0,
      bite: (b, n) => g.fight.bitten(b, n * (g.st.sword === 2 ? 0.8 : 1)),
    };
    beasts.onRush = () => g.sound.whoosh?.();
  }
  get day() {
    return this.g.date();
  }
  get book() {
    return this.g.ledger;
  }
  get trade() {
    return this.g.roads.trade;
  }
  begin() {
    this.dayOf = Math.floor(this.day);
    const { trade, book } = this;
    trade.bridged = (f, p) => {
      const o = Object.values(book.s.made).find(o => o.kind === 'bridge' && o.ford === f.id && o.done >= 1);
      if (o) {
        o.used = (o.used ?? 0) + 1;
        o.last = p.from;
      }
      return !!o;
    };
    trade.onTaken = (n, by) => this.#wrecked(n, by);
  }
  // How far away the nearest fire is, anybody's.
  fire(x, z) {
    const { roads } = this.g;
    let d = 1e9;
    for (const o of [
      ...this.book.made(x, z, 80, 'fire').filter(o => o.lit !== false),
      ...(roads.fires ?? []),
      ...this.g.folk().flatMap(p => p.people.camps ?? []),
    ])
      d = Math.min(d, Math.hypot(o.x - x, o.z - z));
    return d;
  }
  dark() {
    return smooth(0.02, -0.12, this.g.stage.sky.sun.y);
  }

  // ---- trees
  chop(yaw, hands, more) {
    if (this.g.st.sword !== 2) return;
    const r = this.felling.hit(this.g.st, yaw, this.day, more);
    if (!r) return;
    if (r.wood) {
      this.g.st.bag.wood += r.wood;
      this.hint(`It comes down. ${r.wood} of wood, and a stump that will be here for years.`, 5);
      this.g.roads.works.wait = 0;
    }
  }

  // ---- what is within reach: [{ d, label, act }]
  hands(st, yaw) {
    const l = [],
      { bag } = st,
      { roads, one } = this.g,
      at = o => Math.hypot(o.x - st.x, o.z - st.z),
      me = 'you';
    for (const b of this.beasts.dead)
      if (b.meat && at(b) < 2.6)
        l.push({
          d: at(b) * 0.5,
          label: 'Take the meat',
          act: () => {
            bag.food += b.meat;
            one.play('pick-up', {});
            this.hint(`${b.meat} of meat. Wolves can smell it on you.`, 5);
            b.meat = 0;
            b.gone = Math.max(b.gone, 840);
          },
        });
    for (const o of roads.works.near) {
      const k = WORKS[o.kind],
        d = at(o),
        made = this.book.s.made[o.id];
      if (d > k.room + 3) continue;
      if (o.done < 1 && k.wood && (made || o.ford)) {
        const left = Math.ceil((1 - o.done) * k.wood - 0.01);
        l.push({
          d: 0.9,
          label: bag.wood
            ? `Work on ${k.name.replace(/^a /, 'the ')}: ${left} wood to go`
            : `${k.name.replace(/^a /, 'The ')} needs ${left} more wood`,
          act: () => this.#work(o, k),
        });
      } else if (made && o.kind === 'cabin' && o.owner === me && !o.lives.length && d < 3.2)
        l.push({
          d: 0.6,
          label: this.dark() > 0.4 || this.day % 1 > 0.5 ? 'Sleep until morning' : 'Rest here a while',
          act: () => this.g.sleep(this.dark() > 0.4 || this.day % 1 > 0.5),
        });
      else if (made && o.owner === me && o.store >= 1 && d < 9)
        l.push({
          d: 1,
          label: `Take your share: ${Math.floor(o.store)} of food`,
          act: () => {
            bag.food += Math.floor(o.store);
            o.store = 0;
          },
        });
      if (made && o.guest && d < 9) {
        l.push({
          d: 0.7,
          label: `Let ${o.guest} stay`,
          act: () => {
            o.guest = null;
            o.owner = 'them';
            bearing.of?.wicked(-0.06);
            this.near(o, n => bearing.of?.add(this.trade.s.nodes[n.id].side, 0.05));
            this.hint('“Then it is ours. I will not forget whose it was.”', 6);
            this.note('given', o, { by: me, name: o.lives[0] });
          },
        });
      }
    }
    if (st.sword === 2 || st.axe) {
      const t = this.felling.before(st, yaw, 1.3);
      if (t)
        l.push({
          d: 2.1,
          label: 'Chop',
          act: () => {
            st.sword = 2;
            this.g.fight.strike();
          },
          stay: true,
        });
    }
    return l;
  }
  near(o, f) {
    const n = this.trade.nearNode(o);
    if (n && Math.hypot(n.x - o.x, n.z - o.z) < 900) f(n);
  }
  note(kind, o, more) {
    return this.book.note(kind, Math.floor(this.day), o.x, o.z, more);
  }
  #work(o, k) {
    const { st, one, sound, roads } = this.g;
    if (!st.bag.wood) return this.hint('Trees are wood. The axe is for more than fighting.', 5);
    let m =
      this.book.s.made[o.id] ?? (o.ford && Object.values(this.book.s.made).find(q => q.ford === o.ford));
    if (m?.done >= 1) return;
    if (!m && o.ford)
      m = this.book.make({
        kind: 'bridge',
        x: o.x,
        z: o.z,
        yaw: o.yaw,
        by: null,
        owner: 'road',
        day: this.day,
        done: o.done,
        long: o.long,
        top: o.top,
        y: o.y,
        ford: o.ford,
      });
    st.bag.wood--;
    m.done = Math.min(1, m.done + 1 / k.wood);
    if (m.done > 0.99) m.done = 1;
    one.play('hammering', { arms: true });
    sound.thud(0.8);
    this.book.touch();
    roads.works.wait = 0;
    if (m.done < 1) return;
    m.by ??= 'you';
    m.day = this.day;
    m.seen = this.day;
    this.note('built', m, { by: 'you', what: m.kind, w: 2 });
    if (m.kind === 'bridge') {
      for (const s of this.trade.sides) bearing.of?.add(s, 0.08);
      return this.hint('Dry feet. The next cart will not have to be carried through.', 6);
    }
    if (m.owner && m.owner !== 'you') {
      bearing.of?.add(m.owner, 0.08);
      this.near(m, n => {
        this.trade.s.nodes[n.id].folk += 2;
      });
      return this.hint('Somebody is already carrying a bed towards it.', 6);
    }
    this.hint(
      m.kind === 'cabin'
        ? 'It is yours, for as long as you come back to it.'
        : m.kind === 'farm'
          ? 'It wants people. They tend to find such places.'
          : 'Done.',
      6,
    );
  }

  // ---- building something new. Returns what can be chosen here: [{ name, wood, why (it can't be, if so), act }]
  plans() {
    const { st } = this.g,
      l = [],
      f = this.g.facing();
    for (const kind of ['fire', 'cabin', 'farm', 'house']) {
      const k = WORKS[kind],
        r = k.room + 2.4,
        x = st.x - Math.sin(f) * r,
        z = st.z - Math.cos(f) * r;
      l.push({
        kind,
        name: k.name,
        wood: k.wood,
        why: this.#fits(kind, k, x, z),
        act: () => this.#plan(kind, x, z, f),
      });
    }
    return l;
  }
  #fits(kind, k, x, z) {
    const { sample, water, grove, roads } = this.g,
      y = sample(x, z),
      R = kind === 'fire' ? 0.8 : k.room;
    let lo = y,
      hi = y;
    for (let i = 0; i < 8; i++) {
      const h = sample(x + Math.cos(i * 0.785) * R * 0.8, z + Math.sin(i * 0.785) * R * 0.8);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
      if (water(x + Math.cos(i * 0.785) * R, z + Math.sin(i * 0.785) * R) > h) return 'There is water here.';
    }
    if (hi - lo > (kind === 'fire' ? 0.7 : kind === 'farm' ? 2.6 : 1.5)) return 'The ground is too steep.';
    const trees = grove.around(x, z, R * 0.85).length;
    if (kind !== 'fire' && trees)
      return trees === 1 ? 'A tree is in the way.' : `${trees} trees are in the way.`;
    if (CITIES.some(c => Math.hypot(c.x - x, c.z - z) < 262))
      return 'Nobody builds in the city without being born there.';
    if (
      roads.works.near.some(
        o =>
          !['stump', 'grain', 'wreck', 'fire'].includes(o.kind) &&
          Math.hypot(o.x - x, o.z - z) < R + WORKS[o.kind].room,
      )
    )
      return 'Something stands here already.';
    if (kind === 'fire') return null;
    if (this.g.solid(x, z, R)) return 'Something stands here already.';
    if (roads.trade.nearest(x, z).d < R + 3) return 'That is the road.';
    const town = this.town(x, z);
    if (kind === 'house' && !town) return 'A house wants neighbours. Try beside a town.';
    if (town && roads.opinion(town.side) < -0.15) return `${town.name} will not have you build here.`;
    return null;
  }
  town(x, z) {
    const { trade } = this,
      n = trade?.nearNode({ x, z }, q => q.kind === 'town');
    return n && Math.hypot(n.x - x, n.z - z) < n.r + 60
      ? { id: n.id, name: n.name, side: trade.s.nodes[n.id].side }
      : null;
  }
  #plan(kind, x, z, yaw) {
    const { st, one, sound } = this.g,
      town = this.town(x, z);
    if (kind === 'fire') {
      if (st.bag.wood < 1) return this.hint('There is nothing to burn. A tree would do.', 5);
      st.bag.wood--;
      one.play('kneel', {});
      this.book.make({ kind: 'fire', x, z, yaw, by: 'you', done: 1, day: this.day });
      sound.whoosh?.();
      this.g.roads.works.wait = 0;
      return this.hint(
        this.dark() > 0.4 ? 'Stay close to it. Nothing out there likes it.' : 'It will burn for half a day.',
        5,
      );
    }
    const o = this.book.make({
      kind,
      x,
      z,
      yaw: yaw + Math.PI,
      by: 'you',
      owner: town && kind === 'house' ? town.side : 'you',
      in: town?.id,
      done: 0,
      day: this.day,
      seen: this.day,
    });
    this.book.touch();
    this.g.roads.works.wait = 0;
    this.hint(
      town
        ? kind === 'house'
          ? `Four pegs and some string. ${town.name} says whoever needs it most will have it.`
          : `Four pegs and some string. ${town.name} has nothing against it.`
        : 'Four pegs and some string. Nobody owns this ground, so it is yours.',
      6,
    );
    return o;
  }

  // ---- fords, and towns that have been fought over
  #fords(at) {
    return FORDS.filter(
      f =>
        Math.hypot(f.x - at.x, f.z - at.z) < 420 &&
        !Object.values(this.book.s.made).some(o => o.ford === f.id),
    ).map(f => {
      const o = this.bank(f);
      return { id: 'ford' + f.id, kind: 'bridge', ford: f.id, done: 0.32, ...o };
    });
  }
  bank(f) {
    if (f.bank) return f.bank;
    const { sample, roads } = this.g,
      q = roads.trade.nearest(f.x, f.z),
      a = roads.trade.on(q.i, q.m - 9),
      b = roads.trade.on(q.i, q.m + 9),
      L = Math.hypot(b.x - a.x, b.z - a.z),
      ux = (b.x - a.x) / L,
      uz = (b.z - a.z) / L;
    let best = null;
    for (let o = -9; o <= 9; o += 0.5)
      for (let long = 6; long <= 15; long += 0.5) {
        const x = f.x + ux * o,
          z = f.z + uz * o,
          h0 = sample(x - (ux * long) / 2, z - (uz * long) / 2),
          h1 = sample(x + (ux * long) / 2, z + (uz * long) / 2),
          w = this.g.water(x, z),
          lo = Math.min(h0, h1);
        if (lo < w + 0.25) continue;
        const v = Math.abs(h0 - h1) * 6 + long;
        if (!best || v < best.v) best = { v, x, z, long: long + 0.8, high: Math.max(h0, h1) + 0.08 };
      }
    best ??= { x: f.x, z: f.z, long: f.long + 4, high: this.g.water(f.x, f.z) + 0.5 };
    const y = sample(best.x, best.z);
    return (f.bank = {
      x: best.x,
      z: best.z,
      long: best.long,
      y,
      top: best.high - y,
      yaw: Math.atan2(ux, uz),
    });
  }
  #wrecked(n, by) {
    if (n.kind !== 'town') return;
    for (let i = 0, k = 0; i < 40 && k < 2; i++) {
      const a = hash(i, Math.round(n.x + this.day), 983) * 6.283,
        r = n.r * 0.55 + 45 * hash(i, 3, 984),
        x = n.x + Math.cos(a) * r,
        z = n.z + Math.sin(a) * r;
      if (this.#clearFor(x, z)) {
        k++;
        this.book.make({
          kind: 'house',
          x,
          z,
          yaw: a,
          by: null,
          owner: by,
          in: n.id,
          done: 0.45,
          harm: 1,
          day: this.day,
        });
      }
    }
  }
  #clearFor(x, z) {
    const { sample, water } = this.g,
      y = sample(x, z);
    if (water(x, z) > y - 0.3 || this.trade.nearest(x, z).d < 9) return false;
    for (let i = 0; i < 6; i++)
      if (Math.abs(sample(x + Math.cos(i) * 5, z + Math.sin(i) * 5) - y) > 1.1) return false;
    return !Object.values(this.book.s.made).some(o => Math.hypot(o.x - x, o.z - z) < 14);
  }

  // ---- one day after another, wherever the traveller is
  #dawn(day) {
    const { book, trade, g } = this,
      { st } = g;
    for (const o of Object.values(book.s.made)) {
      if (o.done >= 1 && Math.hypot(o.x - st.x, o.z - st.z) < 60) o.seen = day;
      const r = hash(day, o.id.charCodeAt(1) * 31 + o.id.length + Math.round(o.x), 985),
        gone = day - (o.seen ?? o.day),
        node = trade.nearNode(o),
        N = trade.s.nodes[node.id],
        close = Math.hypot(node.x - o.x, node.z - o.z),
        who = () => trade.name('settlers');
      if (o.harm && o.done < 1) {
        if (N.hunger < 0.3) o.done = Math.min(1, o.done + 0.012);
        if (o.done >= 1) o.harm = 0;
        continue;
      }
      if (o.done < 1) continue;
      if (o.kind === 'cabin') {
        if (!o.lives.length && gone > 10 && r < 0.05) {
          o.lives = [who()];
          o.guest = o.owner === 'you' ? o.lives[0] : null;
          this.note('moved in', o, { name: o.lives[0], to: o.owner });
        } else if (o.lives.length && o.guest === null && r > 0.9985) {
          this.note('left', o, { name: o.lives[0] });
          o.lives = [];
        }
        if (!o.lives.length && gone > YEAR * 1.5) o.done = Math.max(0.6, o.done - 0.01);
        if (o.lives.length && o.owner === 'them') o.gift = Math.min(3, (o.gift ?? 0) + 0.04);
      }
      if (o.kind === 'farm') {
        if (!o.lives.length && day - o.day > 5 && r < 0.12) {
          o.lives = [who(), who()];
          o.guest = null;
          this.note('settled land', o, { name: o.lives.join(' and '), to: o.owner });
        }
        if (o.lives.length) {
          if (close < 1600) N.stock.food += 0.35;
          if (o.owner === 'you') o.store = Math.min(12, (o.store ?? 0) + 0.2);
        }
      }
      if (
        ['cabin', 'farm'].includes(o.kind) &&
        close < 700 &&
        o.owner === 'you' &&
        g.roads.opinion(N.side) < -0.3 &&
        r > 0.97
      ) {
        o.owner = N.side;
        o.guest = null;
        this.note('claimed', o, { by: N.side, to: 'you', what: o.kind, w: 2 });
      }
    }
  }
  // Whoever lives in what was built.
  #dwellers(add, day) {
    const { roads } = this.g,
      { world, trade } = roads,
      part = day % 1;
    for (const o of roads.works.near) {
      if (!o.lives?.length || Math.hypot(o.x - this.g.st.x, o.z - this.g.st.z) > 160) continue;
      const side = trade.s.nodes[trade.nearNode(o).id].side,
        c = Math.cos(o.yaw),
        s = Math.sin(o.yaw);
      o.lives.forEach((name, i) => {
        const id = 2e5 + Number(o.id.slice(1)) * 4 + i,
          p = (world.s.people[id] ??= {
            id,
            name,
            folk: side,
            job: 'farmer',
            home: null,
            health: 1,
            bold: 0.4,
            born: -30,
            grudge: {},
            parents: [],
            keeps: o.id,
          });
        if (p.dead) return;
        const out = part > 0.02 && part < 0.66,
          u = o.kind === 'farm' ? 3 + 4 * hash(Math.floor(day * 20), i, 986) : i * 1.5 - 1.8,
          v = o.kind === 'farm' ? -5 + 9 * hash(i, Math.floor(day * 20), 987) : -3.6;
        if (!out && o.kind === 'farm') return;
        add(world, p, {
          x: o.x + u * c + v * s,
          z: o.z - u * s + v * c,
          yaw: o.yaw + 0.4 * i,
          act: out ? (o.kind === 'farm' ? 'farm-harvest' : 'chop-wood') : undefined,
          sit: out ? 0 : 1,
          gear: out && o.kind === 'cabin' ? GEAR.tool : GEAR.none,
          doing: 'farm',
        });
      });
    }
  }
  says(o, n) {
    const m = this.book.s.made[o.p.keeps];
    if (!m) return null;
    if (m.guest)
      return n % 2
        ? 'Say the word and I will go. I would rather not.'
        : 'I thought nobody was coming back for it. Is it yours?';
    if (m.owner === 'them')
      return any(
        [
          'You are always welcome here. You know that.',
          'The roof held all winter.',
          'I put another shelf up.',
        ],
        n + o.p.id,
      );
    if (m.kind === 'farm')
      return any(
        [
          'Half of it goes to town. Some of it is yours, it is by the door.',
          'Good ground. Whoever chose it knew something.',
          'Mind the rows.',
        ],
        n + o.p.id,
      );
    return 'It keeps the rain out.';
  }

  // ---- every frame
  update(dt, { day, playing }) {
    this.felling.update(dt);
    const now = Math.floor(day);
    if (this.trade && now > this.dayOf) {
      const from = Math.max(this.dayOf + 1, now - 400);
      for (let d = from; d <= now; d++) this.#dawn(d);
      this.dayOf = now;
    }
    if (!playing) return;
    const { beasts } = this;
    if (beasts.closing && !this.warned) {
      this.warned = true;
      this.hint(
        this.g.st.bag.wood
          ? 'Something is pacing you, and it is not afraid. Light a fire.'
          : 'Something is pacing you, and it is not afraid. A fire would keep it off. Trees are wood.',
        7,
      );
    }
    if (!beasts.pack) this.warned = false;
  }
}
