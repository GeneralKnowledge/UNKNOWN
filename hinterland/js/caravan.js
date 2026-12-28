// The last caravan. A cart that a living gang really robbed (base/trade.js), with what was on it really lying in their camp; and the people who
// each want something else because of it: whoever owned it, the captain whose road it was, one of those who took it, and somebody from the other
// city, to whom it is useful. Nobody has the whole story, and nobody is waiting for the traveller in particular. There is one load, one camp and
// one broken cart, so what is done for one of them is done to the others.
//
// What there is to do hangs on what is true, not on who has asked: the goods can be carried off by anybody who gets as far as the camp, and given
// to whoever will have them. And it goes on by itself: guards may find the camp, a gang may starve or eat what it took, people give up and go
// home. What is settled stays settled; those who are still about then only talk about how it was settled.
import { GEAR } from 'base/crowd.js';
import { hash } from 'base/random.js';
import { bearing } from 'base/world.js';
import { shares, WEALD, VERDURE } from './lands.js';
import { D, any, wind, seat } from './asking.js';

const LOAD = {
    food: ['grain', 1.2],
    wood: ['timber', 1],
    iron: ['iron', 2.2],
    wares: ['cloth and pots', 2.6],
  },
  ROLES = ['merchant', 'captain', 'bandit', 'agent', 'buyer'],
  ID = 500010,
  WHILE = 26; // days after which nobody thinks of it any more
const days = n => (n < 1.5 ? 'yesterday' : `${Math.round(n)} days ago`),
  count = n =>
    [
      'no',
      'one',
      'two',
      'three',
      'four',
      'five',
      'six',
      'seven',
      'eight',
      'nine',
      'ten',
      'eleven',
      'twelve',
      'thirteen',
      'fourteen',
      'fifteen',
      'sixteen',
      'seventeen',
      'eighteen',
      'nineteen',
      'twenty',
    ][n] ?? `${n}`,
  cap = s => s[0].toUpperCase() + s.slice(1);
export class Caravan {
  constructor(g, { hint, all, talk }) {
    Object.assign(this, { g, hint, all, talk, wait: 0.7 });
  }
  get t() {
    return this.all.of('caravan');
  }
  get trade() {
    return this.g.roads.trade;
  }
  get day() {
    return this.g.date();
  }
  get gang() {
    return this.trade.gang(this.t.gang);
  }
  get town() {
    return this.trade.node[this.t.node];
  }
  get store() {
    return this.trade.s.nodes[this.t.node];
  }
  get what() {
    return LOAD[this.t.good][0];
  }
  get are() {
    return this.t.good === 'wares' ? 'are' : 'is';
  }
  city(side) {
    return this.trade.set.sides[side].name;
  }
  worth(n, by) {
    return Math.round(n * LOAD[this.t.good][1] * by);
  }

  // ---- finding one that is true
  cases() {
    const { trade, g } = this,
      { s } = trade,
      busy = this.all.of('waiting'),
      l = [];
    for (const M of g.ledger.deeds({ kind: 'robbed', since: this.day - 25 }, 60)) {
      const G = trade.gang(M.by),
        from = trade.node[M.node],
        n = from?.kind === 'farm' ? trade.node[from.to] : from,
        k = M.goods?.find(
          k => (G?.hoard?.[k] ?? 0) >= 3 && !(k === 'food' && busy && !busy.over && busy.gang === M.by),
        );
      if (
        !k ||
        !n ||
        n.kind !== 'town' ||
        G.men.length < 2 ||
        s.nodes[n.id].folk < 6 ||
        M.told ||
        (busy && !busy.over && Math.hypot(busy.wx - M.x, busy.wz - M.z) < 40)
      )
        continue; // M.told: this cart has had its story; what is over does not come back
      const w = shares(n.x, n.z);
      l.push([
        D(n, g.st) * (w[WEALD] > 0.6 || w[VERDURE] > 0.6 ? 1 : 1.5) + 90 * (this.day - M.day),
        n,
        M,
        G,
        k,
      ]);
    }
    return l.sort((a, b) => a[0] - b[0]);
  }
  find() {
    const { trade, g } = this,
      { s } = trade;
    for (const [, n, M, G, good] of this.cases()) {
      const q = trade.nearest(M.x, M.z),
        p = trade.on(q.i, q.m),
        old = this.all.of('waiting'),
        not = old && !old.over ? [old] : [],
        sit = (at, to, o) => {
          const c = seat(g, trade, at, to, { ...o, not, clear: true });
          if (c) not.push(c);
          return c;
        };
      const N = s.nodes[n.id],
        side = N.side,
        S = s.sides[side],
        rival = trade.sides.find(o => o !== side),
        seatOf = trade.node[trade.set.sides[side].seat],
        sad = s.sides[rival].regard[side] < 0.02 || trade.atWar(side, rival),
        killed = g.ledger.deeds({ kind: 'trader killed', since: M.day - 2, x: M.x, z: M.z, r: 60 }, 1)[0],
        shop = trade.set.nodes
          .filter(o => o.kind === 'town' && o !== n && s.nodes[o.id].folk > 5)
          .sort((a, b) => D(a, p) - D(b, p))[0];
      const at = { merchant: sit(n, p, { from: 62, to: 150, best: 84, off: 5 }) };
      if (!at.merchant) continue;
      at.bandit = sit(p, G, { from: 24, to: 150, best: 50, off: 13 });
      if (S.men > 20 && !S.uproar) at.captain = sit(p, seatOf, { from: 90, to: 420, best: 170 });
      if (sad) at.agent = sit(n, trade.node[trade.set.sides[rival].seat], { from: 170, to: 520, best: 260 });
      if (shop) at.buyer = sit(shop, p, { from: 62, to: 150, best: 90, off: 5 });
      const men = G.men.filter(m => !m.boss),
        him = men.at(-1);
      if (!him || !at.buyer) delete at.bandit;
      if (at.captain) S.men -= 3; // they stand here, so they do not stand anywhere else
      M.told = true;
      this.all.put('caravan', {
        id: M.id,
        k: M.id,
        node: n.id,
        side,
        rival,
        gang: G.id,
        band: G.name,
        boss: G.boss,
        good,
        wx: p.x,
        wz: p.z,
        day: M.day,
        began: this.day,
        driver: killed?.name ?? (N.trader?.name || trade.name('errands')),
        dead: !!killed,
        kin: killed ? N.kin?.[0] : null,
        shop: shop?.id,
        at,
        name: Object.fromEntries(ROLES.map(r => [r, r === 'bandit' ? him?.n : trade.name('errands')])),
        met: {},
        slain: {},
        seen: {},
        load: 0,
        camp: { x: G.x, z: G.z },
        left: G.hoard[good],
      });
      return true;
    }
    return false;
  }

  // ---- what stands there because of it
  wreck() {
    const { t, g } = this;
    if (this.kept?.id === t.id) return this.kept.at;
    const { trade } = this,
      real = g.ledger.made(t.wx, t.wz, 14, 'wreck')[0],
      q = trade.nearest(t.wx, t.wz),
      e = trade.on(q.i, q.m + 4),
      dx = e.x - t.wx,
      dz = e.z - t.wz,
      L = Math.hypot(dx, dz) || 1,
      by = s => ({ x: t.wx - (dz / L) * 5 * s, z: t.wz + (dx / L) * 5 * s }),
      dry = o => g.water(o.x, o.z) < g.sample(o.x, o.z);
    this.kept = { id: t.id, real: !!real, at: real ? { x: real.x, z: real.z } : dry(by(1)) ? by(1) : by(-1) };
    return this.kept.at;
  }
  props(at) {
    const { t } = this,
      l = [];
    if (!t || !this.trade) return l;
    const w = this.wreck();
    if (!this.kept.real && D(w, at) < 300)
      l.push({ id: 'caravan' + t.id, kind: 'wreck', ...w, yaw: 1 + (t.k % 5), done: 1, load: {} });
    for (const r of ['captain', 'agent'])
      if (this.here(r) && D(t.at[r], at) < 300)
        l.push({ id: 'caravanfire' + r + t.id, kind: 'fire', x: t.at[r].x, z: t.at[r].z, yaw: 0, done: 1 });
    if (this.gone()) return l;
    const c = t.camp,
      n = Math.min(90, Math.floor(D(w, c) / 13));
    for (let i = 1; i < n; i++) {
      const u = i / n,
        b = 5 * Math.sin(i * 0.8 + t.k) * Math.sin(u * 3.1),
        x = w.x + (c.x - w.x) * u + b,
        z = w.z + (c.z - w.z) * u - b;
      if (Math.hypot(x - at.x, z - at.z) < 75)
        l.push({ id: `drag${t.id},${i}`, kind: 'grain', x, z, yaw: i, done: 1 });
    }
    return l;
  }
  // Whether somebody is still standing where they stood.
  here(r) {
    const { t, day } = this;
    if (!t?.at[r] || t.slain[r]) return false;
    const late = t.over ? day > t.over + 6 : false;
    if (late) return false;
    if (r === 'captain') return this.store.side === t.side && !t.stood;
    if (r === 'bandit')
      return (
        !!this.gang &&
        !(t.no && day > t.no + 1) &&
        !t.cheated &&
        !(t.went && !t.owed) &&
        !(t.shared && day > t.shared + 0.5)
      );
    if (r === 'agent')
      return !t.shown && !(t.paid?.agent && day > t.paid.agent + 0.5) && (t.badge || day < t.day + 18);
    if (r === 'buyer') return !!t.deal;
    return true;
  }
  figures(add) {
    const { t, g } = this;
    if (!t || !this.trade) return;
    const { world } = g.roads;
    let id = ID;
    const body = (key, name, folk, job, born, o, r) => {
      const p =
        world.s.people[key]?.name === name
          ? world.s.people[key]
          : (world.s.people[key] = {
              id: key,
              name,
              folk,
              job,
              home: null,
              health: 1,
              bold: job === 'guard' ? 0.9 : 0.1,
              born,
              grudge: {},
              parents: [],
              keeps: 'caravan',
              role: r,
            });
      if (p.dead) {
        if (r && !t.slain[r]) this.#slain(r);
        return;
      }
      p.dye = o.dye;
      add(world, p, { gear: GEAR.none, doing: 'wait', ...o });
    };
    for (const r of ROLES) {
      id++;
      if (!this.here(r) || D(t.at[r], g.st) > 170) continue;
      const { x, z, yaw } = t.at[r],
        s = Math.sin(yaw),
        c = Math.cos(yaw),
        out = { x: x + s * 1.5, z: z + c * 1.5, yaw };
      if (r === 'captain') {
        body(id, t.name[r], t.side, 'guard', -44, { ...out, gear: GEAR.sword, act: 'idle-foldarms' }, r);
        for (const q of [-1, 1])
          body(id + 20 + q, `one of ${t.name[r]}'s`, t.side, 'guard', -26 - q, {
            x: x + s * 2.2 + c * 2.1 * q,
            z: z + c * 2.2 - s * 2.1 * q,
            yaw: yaw + q * 0.5,
            gear: GEAR.spear,
          });
      } else
        body(
          id,
          t.name[r],
          r === 'bandit'
            ? 'gang'
            : r === 'agent'
              ? t.rival
              : r === 'buyer'
                ? this.trade.s.nodes[t.shop].side
                : t.side,
          'elder',
          { merchant: -47, bandit: -29, agent: -38, buyer: -52 }[r],
          {
            ...out,
            dye: { merchant: 6, bandit: 9, agent: 11, buyer: 7 }[r],
            ...(r === 'agent' ? { sit: 1 } : { act: r === 'buyer' ? 'idle-foldarms' : 'idle-subtle' }),
          },
          r,
        );
    }
  }
  // Whoever is struck down here is somebody to those they belong to, and one fewer of them.
  #slain(r) {
    const { t, trade, g } = this,
      { x, z } = t.at[r];
    t.slain[r] = Math.floor(this.day);
    const want = (side, w) => trade.want(side, 'you', w, x, z);
    if (r === 'merchant') {
      this.store.folk = Math.max(1, this.store.folk - 1);
      want(t.side, 1.5);
    }
    if (r === 'captain') {
      t.stood = true;
      trade.s.sides[t.side].men += 2;
      want(t.side, 3);
    }
    if (r === 'bandit' && this.gang) this.gang.men = this.gang.men.filter(m => m.n !== t.name.bandit);
    if (r === 'buyer') want(trade.s.nodes[t.shop].side, 1.5);
    if (r === 'agent') {
      want(t.rival, 1);
      if (!t.badge) {
        t.badge = 'you';
        this.hint(
          `There is a badge in ${t.name.agent}'s hand. It belongs to a guard of ${this.city(t.side)}, and ${t.name.agent} was not one.`,
          9,
        );
      }
    }
    g.ledger.note('killed', Math.floor(this.day), x, z, {
      by: 'you',
      to: r === 'agent' ? t.rival : r === 'bandit' ? t.gang : t.side,
      name: t.name[r],
      w: 1,
    });
  }

  // ---- the goods
  sack() {
    const c = this.t.camp,
      a = hash(Math.round(c.x), 1, 978) * 6.283,
      co = Math.cos(a),
      si = Math.sin(a),
      u = 5,
      v = 1.5;
    return { x: c.x + u * co + v * si, z: c.z - u * si + v * co };
  } // where a camp's goods are piled (works.js)
  stock() {
    return this.gang ? (this.gang.hoard?.[this.t.good] ?? 0) : this.t.left;
  } // what of it is still in the camp
  gone() {
    const { t } = this;
    return !!t.load || !!t.went || this.stock() < 1;
  }
  #take() {
    const { t, g } = this,
      n = Math.max(1, Math.min(18, Math.round(this.stock())));
    if (this.gang) this.gang.hoard[t.good] = 0;
    t.left = 0;
    t.load = n;
    t.campKnown = true;
    g.roads.works.wait = 0;
    g.one.play('pick-up', {});
    return n;
  }
  // Somebody has emptied the whole camp into their own bag: what belongs to this town is still what belongs to this town.
  hoarded(G) {
    const { t } = this;
    if (!t || t.gang !== G.id || t.load || t.went || t.left < 1) return;
    const n = Math.round(t.left),
      { bag } = this.g.st;
    if (t.good === 'food' || t.good === 'wood') bag[t.good] = Math.max(0, bag[t.good] - n);
    else bag.coin = Math.max(0, bag.coin - (t.good === 'iron' ? 2 : 3) * n);
    t.load = Math.min(18, Math.max(1, n));
    t.left = 0;
    t.campKnown = true;
  }
  // to: 'town', 'guards' or 'sold'. Whatever is handed over is handed over: into somebody's store, and out of everybody else's reach.
  #hand(to) {
    const { t, trade, g } = this,
      n = t.load,
      seatOf = trade.s.nodes[trade.set.sides[t.side].seat];
    t.load = 0;
    t.went = to;
    t.wentDay = this.day;
    t.wentBy = 'you';
    t.sent = n;
    g.one.play('pick-up', {});
    if (to === 'town') {
      this.store.stock[t.good] += n;
      if (t.good === 'food') this.store.hunger = Math.max(0, this.store.hunger - 0.4);
      this.store.missed = null;
      this.store.loyal = Math.min(1, this.store.loyal + 0.08);
      this.#note('goods returned', { by: 'you', to: t.node, w: 2 });
      g.kind?.(this.town);
    }
    if (to === 'guards') {
      this.store.stock[t.good] += n / 2;
      seatOf.stock[t.good] += n / 2;
      this.#note('goods returned', { by: t.side, to: t.node, half: true });
    }
    if (to === 'sold') {
      trade.s.nodes[t.shop].stock[t.good] += n;
      this.#note('goods sold', { by: null, to: t.node, node: t.shop });
    }
    return n;
  }
  #note(kind, o) {
    const { t } = this,
      n = this.trade.node[o.node ?? t.node];
    return this.g.ledger.note(kind, Math.floor(this.day), n.x, n.z, {
      what: this.what,
      why: t.id,
      w: 1,
      ...o,
    });
  }
  #like(side, v) {
    bearing.of?.add(side, v);
  }
  #coin(n) {
    this.g.st.bag.coin += n;
  }

  // ---- what can be done, where one stands
  hands(st) {
    const { t } = this,
      l = [];
    if (!t || !this.trade) return l;
    for (const r of ROLES) {
      const a = t.at[r];
      if (!this.here(r) || this.g.busy()) continue;
      const d = Math.hypot(a.x + Math.sin(a.yaw) * 1.5 - st.x, a.z + Math.cos(a.yaw) * 1.5 - st.z);
      if (d < 3.6)
        l.push({
          d: 0.1 + d * 0.05,
          label: t.met[r] ? `Talk to ${t.name[r]}` : 'Talk',
          act: () => {
            const first = !t.met[r];
            this.fresh = first;
            t.met[r] ??= this.day;
            t.first ??= r;
            this.talk(() => ({ name: this.#title(r), ...this[r]() }));
            this.fresh = false;
          },
        });
    }
    if (!this.gone() && !this.g.busy() && D(this.sack(), st) < 3)
      l.push({
        d: 0.05,
        label: `Carry off the ${this.what}`,
        act: () => {
          this.#take();
          this.hint(
            `The ${this.what} of ${this.town.name}, as much as anybody could carry. Every piece has the same mark on it.`,
            8,
          );
        },
      });
    if (t.badge === 'you' && !t.went && D(this.wreck(), st) < 5)
      l.push({
        d: 0.1,
        label: 'Leave the badge here',
        act: () => {
          t.badge = 'left';
          t.planted = this.day;
          this.g.one.play('kneel', {});
          this.hint(
            'Half under a wheel, where somebody would find it if they were looking for something else.',
            7,
          );
        },
      });
    return l;
  }
  #title(r) {
    const { t } = this,
      n = t.name[r];
    return {
      merchant: `${n}, who sells for ${this.town.name}`,
      captain: `Captain ${n}, of ${this.city(t.side)}`,
      bandit: `${n}, with a cough`,
      agent: `${n}, mending a boot`,
      buyer: `${n}, who asks no questions`,
    }[r];
  }

  // ---------------------------------------------------------------- the five of them. Each gives { text, replies: [[label, f]] }
  // What anybody can be told, by whoever knows it.
  #camp(to) {
    const { t, trade } = this;
    t.told = to;
    t.toldDay = this.day;
    trade.want(t.side, t.gang, 3, t.camp.x, t.camp.z);
    this.#like(t.side, 0.05);
  } // from here on it is the city's own guards who go, or do not (trade.js)
  #expose() {
    const { t, trade } = this;
    t.shown = this.day;
    if (t.badge === 'you') t.badge = 'shown';
    trade.regard(t.side, t.rival, -0.14);
    this.store.loyal = Math.min(1, this.store.loyal + (t.found ? 0.3 : 0.1));
    this.#like(t.side, 0.12);
    this.#like(t.rival, -0.15);
    this.#note('plot shown', { by: t.rival, to: t.node, w: 2 });
  }
  get plot() {
    const { t } = this;
    return !t.shown && (t.badge === 'you' || t.met.agent);
  }

  merchant() {
    const { t } = this,
      n = this.town.name,
      W = this.what,
      N = this.store,
      G = this.gang,
      ago = days(this.day - t.day),
      text = [],
      replies = [];
    if (this.g.roads.opinion(t.side) < -0.3 && !t.load && !this.plot && t.went !== 'town')
      return {
        text: ['I know who you are. I have nothing for you to carry, and nothing for you to find.'],
        replies,
      };
    if (t.went === 'town' && t.wentBy === 'you') {
      if (!t.paid?.merchant) {
        text.push('Most of it. More than most. I had already told people it was not coming.');
        replies.push(['Take what is owed', () => this.#owed()]);
      } else
        text.push(
          any(
            [
              'It is all in the store. I keep going in to look at it.',
              `If you need anything in ${n}, say my name. It works again.`,
            ],
            Math.floor(this.day),
          ),
        );
    } else if (t.went === 'guards') {
      text.push(`The guards had it. Half of it. They say half is what they found.`);
      if (t.halfTold)
        text.push('Evidence. I see. I will remember that word, the next time they come for the tax.');
      else if (t.met.captain)
        replies.push([
          '“They kept the other half. They call it evidence.”',
          () => {
            t.halfTold = true;
            N.loyal = Math.max(0, N.loyal - 0.2);
            this.#like(t.side, -0.05);
            return [
              'Evidence.',
              `Do you know how long ${n} has paid for those guards? No. Well. Thank you for saying it.`,
            ];
          },
        ]);
    } else if (t.went === 'sold') {
      const heard = this.day > t.wentDay + 1;
      text.push(
        heard
          ? `My ${W} ${this.are} for sale in ${this.trade.node[t.shop].name}. The marks have been scraped off, but not well.`
          : 'Nothing yet. I look at the road more than I should.',
      );
      if (heard && t.wentBy === 'you')
        text.push(
          'They say it was brought in on foot, by one person. I am not asking you anything. I am telling you what they say.',
        );
    } else if (t.went === 'eaten' || t.went === 'lost')
      text.push(
        G
          ? `It is gone by now. ${W === 'grain' ? 'Eaten' : 'Traded away'}, I should think. I have written it off.`
          : `They tell me ${t.band} is no more. Nobody can tell me where my ${W} ${this.are}.`,
      );
    else {
      if (this.fresh || !t.heard) {
        text.push(
          `${n} lives on what comes and goes by one cart, and ${ago} the ${W} on it did not get where it was going.`,
          t.dead
            ? `They found ${t.driver}. They did not find the ${W}. I can do nothing about the first of those.`
            : `${t.driver} walked in afterwards with no boots, and will only say one thing about it, which is “${t.band}”.`,
        );
        if (t.good === 'food' && N.hunger > 0.15)
          text.push(`There are ${Math.round(N.folk)} people here, and I have been telling them it is late.`);
        if (t.found && !t.shown)
          text.push(
            t.dead
              ? `And somebody has found a guard's badge by that cart. ${this.city(t.side)}'s own. We pay for those badges.`
              : `Now somebody has found a guard's badge by that cart. ${t.driver} says there were no guards. Half of ${n} believes ${t.driver}, and half believes the badge.`,
          );
        text.push('I pay for what comes back. Not for what was sent, and not for a story.');
      } else
        text.push(
          t.found && !t.shown
            ? `They found a badge by that cart. A guard's badge, from ${this.city(t.side)}. I have been paying for that badge.`
            : t.load
              ? 'You are carrying something with my mark on it.'
              : 'Nothing yet. I look at the road more than I should.',
        );
      t.heard = true;
      replies.push(
        [
          'Where did it happen?',
          () => {
            t.wreckKnown = true;
            return [
              `On the road, ${wind(this.town, this.wreck())} of here. The cart is still lying there. Nobody wants to be the one to fetch it.`,
              G
                ? 'A cart leaves a mark when it is emptied in a hurry. I am too old to follow one.'
                : 'It does not matter much now, where.',
            ];
          },
        ],
        [
          'Who would take it?',
          () => [
            'Somebody who cannot sell it near here. Everything I send has my mark on it, and everybody for a day around knows my mark.',
            t.at.agent
              ? `There are people about who like it when ${this.city(t.side)} looks foolish, too. But they do not need my ${W} for that.`
              : 'So either they mean to use it, or they need somebody nobody knows.',
          ],
        ],
      );
      if (t.dead)
        replies.push([
          `Ask about ${t.driver}`,
          () => [
            t.kin
              ? `There is ${/^[aeiou]/.test(t.kin.is) ? 'an' : 'a'} ${t.kin.is}, ${t.kin.name}. ${t.kin.bold > 0.45 ? 'Who has been asking people for a sword.' : 'Who has not been out of the house.'}`
              : 'Drove for us longer than I have sold for us. Never late. That is how I knew.',
            'I should have said that first. I know I should.',
          ],
        ]);
      if (t.met.captain)
        replies.push([
          '“The guards are on the road.”',
          () => [
            'They are. Ask them what they do with what they find.',
            'I am told it is evidence. It has been evidence before.',
          ],
        ]);
      if (t.campKnown && G && !t.told)
        replies.push([
          '“I know where they are camped.”',
          () => {
            this.#camp('merchant');
            return [
              `Then the guards will hear it from me, within the hour. They will go, too. They always go. It is only that they never know where.`,
              `But if they get to my ${W} before you do, I will see half of it.`,
            ];
          },
        ]);
    }
    if (t.load)
      replies.unshift([
        `Give back the ${W}`,
        () => {
          this.#hand('town');
          return [
            `That is it. That is all mine.`,
            t.deal
              ? 'And whoever sent you off with it is going to be waiting for their money, I suppose. I did not hear that from you.'
              : 'Sit down a moment. No. I need to sit down a moment.',
          ];
        },
      ]);
    if (this.plot)
      replies.push([
        t.badge === 'you'
          ? 'Show the badge you were given'
          : '“Somebody wanted your own guards blamed for this.”',
        () => {
          this.#expose();
          return [
            `${this.city(t.rival)}. Of course.`,
            t.found
              ? 'And we believed it. Two of us stood up in front of everybody and said so. I was one.'
              : 'And we would have believed it. That is what I do not like.',
          ];
        },
      ]);
    return { text, replies };
  }
  // What is owed for goods is paid in goods, out of what has just come home.
  #owed() {
    const { t, g } = this,
      { st } = g,
      n = t.sent,
      pay = this.worth(n, 0.8);
    (t.paid ??= {}).merchant = this.day;
    this.#like(t.side, 0.18);
    bearing.of?.wicked(-0.12);
    this.#coin(pay);
    if (t.good === 'food') {
      st.bag.food += 8;
      return [`${pay} in coin, and food for the road. Do not argue about the food.`];
    }
    if (t.good === 'wood') {
      st.bag.wood += 14;
      return [
        `${pay} in coin, and as much of the timber as you can use. You could put a roof up with that. People should.`,
      ];
    }
    if (t.good === 'iron' && !st.blade) {
      st.blade = { name: `the sword from ${this.town.name}`, hit: 1.35, from: this.town.name };
      st.sword = 1;
      return [
        `${pay} in coin. And the smith has had this standing in a corner for years, waiting for iron to finish it. It is finished.`,
        'You have been given a sword, a good deal better than most.',
      ];
    }
    if (!st.coat) {
      st.wear = 48;
      st.coat = { name: `a coat from ${this.town.name}`, soft: 0.8 };
      return [
        `${pay} in coin. And this, out of what you carried home. ${t.good === 'iron' ? 'Rings, on leather.' : 'Eleven layers of cloth, sewn through.'} It has turned a knife before.`,
        'You have been given a coat that takes some of the sting out of a blow.',
      ];
    }
    this.#coin(pay);
    return [`${2 * pay} in coin. You have a better coat than I could give you.`];
  }

  captain() {
    const { t, trade } = this,
      G = this.gang,
      S = trade.s.sides[t.side],
      C = this.city(t.side),
      text = [],
      replies = [],
      lost = this.g.ledger.deeds(
        { kind: 'robbed', since: this.day - 60, x: t.wx, z: t.wz, r: 1500 },
        30,
      ).length;
    if (!G) {
      if (t.end === 'you') {
        text.push(`${t.band}. All of them? By yourself?`);
        if (!t.paid?.captain) replies.push(['Take what is owed', () => this.#armed()]);
        else text.push("We leave in the morning. It is somebody else's road again.");
      } else
        text.push(
          t.end === t.side
            ? t.told
              ? 'They were where you said they were. It was not a good morning, but it was a short one.'
              : 'We found them in the end. We usually do. It is the usually that costs people their carts.'
            : `${t.band} is finished, they say, and not by us. I will write that it was by us.`,
        );
    } else {
      if (this.fresh || !t.briefed)
        text.push(
          lost > 1
            ? `That makes ${count(lost)} carts on this stretch, that I know of. ${S.fear > 0.4 ? `In ${C} they ask me about it at dinner.` : `In ${C} they have not noticed yet. They will.`}`
            : `One cart. By itself that is bad luck. I am here so that it stays bad luck.`,
          `I have three of us and a fire. I do not need the ${this.what}. I need whoever took it to stop.`,
        );
      else
        text.push(
          t.told && this.day > t.toldDay
            ? 'They have gone out after them. Now it is waiting, which I am worse at.'
            : t.found && !t.shown
              ? 'Somebody left one of our badges by that cart. I have counted. Everybody here has theirs.'
              : any(
                  [
                    'Keep to the road, if you can.',
                    'The fire is so that they know we are here. It is most of what we do.',
                  ],
                  Math.floor(this.day * 3),
                ),
        );
      t.briefed = true;
      replies.push(
        [
          'What do you know?',
          () => {
            t.wreckKnown = true;
            return [
              t.dead
                ? `The driver is dead, so nobody saw anything. Whoever it was sat ${wind(t.at.captain, this.wreck())} of here among the trees until it came. They knew it would come.`
                : `The driver lived. ${t.band}, then. ${t.boss} used to be somebody, before this. They all used to be somebody.`,
              'If I knew where they slept, you would not be talking to me, you would be reading about it.',
            ];
          },
        ],
        [
          `What about the ${this.what}?`,
          () => [
            `Anything we find is evidence. Evidence goes to ${C}. What is left over goes back.`,
            'I do not make the rules. I would make them the same, but I do not make them.',
          ],
        ],
      );
      if (t.campKnown && !t.told)
        replies.push([
          '“I know where they are camped.”',
          () => {
            this.#camp('captain');
            return [
              `Say it again, slowly. ${cap(wind(t.at.captain, t.camp))} of here.`,
              `I will send to ${C} tonight. There are ${Math.round(S.men)} of them with nothing to do but stand on a wall.`,
              G.men.length > 6
                ? 'There are more of those people than I would like. We will see.'
                : 'Stay out of the trees until it is over.',
            ];
          },
        ]);
      if (t.told)
        replies.push([
          'How long will it take?',
          () => [
            'They walk. They get there. Then it depends who is at home.',
            'If they come back without having found anybody, it will be your word they remember.',
          ],
        ]);
    }
    if (t.load)
      replies.push([
        `Hand over the ${this.what}`,
        () => {
          this.#hand('guards');
          this.#like(t.side, 0.12);
          trade.want(t.side, 'you', 0, t.wx, t.wz);
          if (trade.s.wanted[t.side].you) trade.s.wanted[t.side].you.heat *= 0.4;
          return [
            'Good. That will all be written down.',
            'Half of it will be back where it belongs by tomorrow. If anybody ever says a word against you in my hearing, I will remember who carried this.',
          ];
        },
      ]);
    if (this.plot)
      replies.push([
        t.badge === 'you' ? 'Show the badge you were given' : '“Somebody wanted this blamed on you.”',
        () => {
          this.#expose();
          return [
            `Who gave you that? ${cap(t.name.agent)}. Mending a boot. How long can it take to mend a boot?`,
            `I have to report this, you understand. And in ${C} they will not read it as calmly as I am saying it.`,
          ];
        },
      ]);
    if (t.met.bandit && G && !t.told && !t.campKnown)
      replies.push([
        '“One of them is waiting by the road.”',
        () => {
          this.#camp('captain');
          t.no = this.day - 1;
          return ['Now? There?', 'Go and stand somewhere else for a while.'];
        },
      ]);
    return { text, replies };
  }
  #armed() {
    const { t, g, trade } = this,
      { st } = g,
      S = trade.s.sides[t.side];
    (t.paid ??= {}).captain = this.day;
    this.#like(t.side, 0.22);
    S.fear = Math.max(0, S.fear - 0.2);
    const W = trade.s.wanted[t.side].you;
    if (W) W.heat *= 0.3;
    if (S.arms > 6 && !st.coat) {
      S.arms -= 2;
      st.wear = 48;
      st.coat = { name: `a guard's plate from ${this.city(t.side)}`, soft: 0.72 };
      return [
        `This is out of the armoury in ${this.city(t.side)}. It is one of ours, so stand up straight in it.`,
        "You have been given a guard's plate and helmet.",
      ];
    }
    this.#coin(24);
    return ['24 in coin. There is nothing left in the armoury that I would put on a friend.'];
  }

  bandit() {
    const { t, trade } = this,
      G = this.gang,
      W = this.what,
      shop = trade.node[t.shop],
      text = [],
      replies = [],
      { bag } = this.g.st,
      n = G?.men.length ?? 0,
      sad = this.g.ledger
        .deeds({ kind: ['hungry', 'left empty', 'taken'], since: (G?.since ?? 0) - 40 }, 60)
        .filter(e => e.day <= G?.since)
        .sort((a, b) => D(a, t.camp) - D(b, t.camp))[0],
      half = Math.round(this.worth(t.sent ?? 0, 1.6) / 2);
    if (t.owed) {
      text.push(`${shop.name} is further than it looks. Did ${t.name.buyer} pay?`);
      if (bag.coin >= half)
        replies.push([
          `Hand over half: ${half} in coin`,
          () => {
            bag.coin -= half;
            if (G) G.loot += half;
            t.owed = false;
            t.shared = this.day;
            this.#like('takers', 0.2);
            t.friend = true;
            return [
              'You came back. I had money on you not coming back.',
              'Nobody of ours will trouble you. I will see to that. It is a small thing, out here, but it is not nothing.',
            ];
          },
        ]);
      replies.push([
        '“There was less than you think.”',
        () => {
          t.owed = false;
          t.friend = false;
          t.cheated = this.day;
          this.#like('takers', -0.15);
          this.#note('cheated', { by: 'you', to: t.gang });
          return ['There always is.', 'Go on, then. We know what you look like now, that is all.'];
        },
      ]);
      return { text, replies };
    }
    if (t.shared) return { text: ['Off you go. We are square, and it feels strange.'], replies };
    if (t.deal && t.load)
      return {
        text: [
          `${shop.name}, ${wind(t.at.bandit, shop)} of here. Ask for ${t.name.buyer}. And do not stop to talk about it on the way.`,
        ],
        replies,
      };
    if (this.fresh || !t.offered)
      text.push(
        'Keep your hands where they are, and I will keep mine. I am only talking.',
        `Say that somebody had some ${W}. Say they found it. Everybody for a day around knows the mark on it, and nobody knows you.`,
      );
    else text.push('You have thought about it, or you are lost.');
    t.offered = true;
    replies.push([
      'Who are you people?',
      () => [
        sad
          ? `${cap(count(n))} of us. ${sad.kind === 'taken' ? `Some of us had houses in ${trade.node[sad.to]?.name ?? trade.node[sad.node]?.name ?? 'a town'}, until it changed hands.` : `When there was nothing left to eat in ${trade.node[sad.to]?.name ?? 'town'}, some of us said we would only be gone for the winter.`}`
          : `${cap(count(n))} of us. ${G ? `${G.boss} says what we do. Mostly we sit in a wet wood.` : ''}`,
        t.dead
          ? `Nobody meant ${t.driver} to die. You can put that wherever you put such things.`
          : `We let ${t.driver} go. We kept the boots. They were good boots.`,
      ],
    ]);
    if (!this.gone()) {
      if (t.at.buyer)
        replies.push([
          `Carry it to ${shop.name}, for half`,
          () => {
            t.deal = this.day;
            t.friend = true;
            t.campKnown = true;
            const k = this.#take();
            return [
              `${t.name.buyer}, in ${shop.name}, ${wind(t.at.bandit, shop)} of here. ${t.name.buyer} asks no questions, and does not like being asked any.`,
              `Here. That is ${k > 12 ? 'more than I would want to carry' : 'all there is'}. Half of what you get is ours. I will be here.`,
            ];
          },
        ]);
      if (bag.food >= 6)
        replies.push([
          `Offer six of your food for the ${W}`,
          () => {
            bag.food -= 6;
            G.hoard.food = (G.hoard.food ?? 0) + (t.good === 'food' ? 0 : 6);
            G.loot += 8;
            t.swapped = this.day;
            t.friend = true;
            this.#take();
            t.campKnown = true;
            bearing.of?.wicked(-0.08);
            return [
              'Food. For that. You know what it is worth?',
              `So do we. You cannot boil ${W === 'grain' ? 'it if you dare not light a fire' : W}. Take it, before somebody cleverer than me wakes up.`,
            ];
          },
        ]);
    } else if (!t.load)
      text.push(
        t.good === 'food' ? 'It does not matter now. We ate it.' : 'It does not matter now. It is gone.',
      );
    if (!t.campKnown)
      replies.push([
        'Where is it now?',
        () => [
          `Safe. ${G ? 'With people who are not as friendly as I am.' : ''}`,
          'You could follow the mess we made. I would not, by day.',
        ],
      ]);
    replies.push([
      '“No.”',
      () => {
        t.no = this.day;
        return ['Then you have not seen me. That is easy, most people have not.'];
      },
    ]);
    return { text, replies };
  }

  agent() {
    const { t } = this,
      n = this.town.name,
      C = this.city(t.side),
      R = this.city(t.rival),
      text = [],
      replies = [];
    if (t.found && t.badge === 'left') {
      text.push(`Have you heard? In ${n} they are saying it was the guards. Their own guards. Terrible.`);
      if (!t.paid?.agent)
        replies.push([
          '“And my part of it?”',
          () => {
            (t.paid ??= {}).agent = this.day;
            this.#coin(26);
            this.#like(t.rival, 0.2);
            return [
              '26 in coin. My boot is mended, I find. I shall be walking on.',
              `If you are ever in ${R}, you will not remember me, and I will be very grateful.`,
            ];
          },
        ]);
      return { text, replies };
    }
    if (t.planted)
      return {
        text: ['Give it a day. People have to find a thing for themselves, or they do not believe it.'],
        replies,
      };
    if (this.fresh || !t.heardAgent)
      text.push(
        'Sad business, about the cart. I am only passing through. It is this boot.',
        `Do you know what they are saying in ${n}? Robbers. Such a small word. Nobody ever changed their mind about anything because of robbers.`,
      );
    else text.push('Still this boot.');
    t.heardAgent = true;
    if (t.went)
      return {
        text: [
          `They have it all settled, I hear, in ${n}. What a pity. For the ${this.what}, I mean. What luck.`,
        ],
        replies,
      };
    if (!t.badge)
      replies.push([
        '“What would be a bigger word?”',
        () => {
          t.hinted = true;
          return [
            `“Guards.” One of ${C}'s lost this at dice, and I cannot think how to give it back to him.`,
            `If it were lying by that cart, ${n} might start to wonder what it pays its taxes for. I would think that was worth 26 in coin, if I were a person who paid people.`,
          ];
        },
      ]);
    if (t.hinted && !t.badge)
      replies.push([
        'Take the badge',
        () => {
          t.badge = 'you';
          t.wreckKnown = true;
          return [
            `The cart is lying ${wind(t.at.agent, this.wreck())} of here. Do not put it on top. Nobody loses a badge on top of something.`,
          ];
        },
      ]);
    replies.push(
      [
        'Who do you work for?',
        () => [
          `For peace and quiet. They like it very much, in ${R}.`,
          this.trade.atWar(t.side, t.rival)
            ? 'Yes, I know there is a war. That is what makes it such a good time to be quiet.'
            : `It would be nice if ${n} were as peaceful as that. It would only have to belong to somebody else.`,
        ],
      ],
      [
        '“But it is not true.”',
        () => [
          `${C} said it would keep this road safe. Was that true?`,
          'Then what I have here is only a shorter way of saying so.',
        ],
      ],
    );
    if (t.badge === 'you') text.push('You still have it. I can see that you have.');
    return { text, replies };
  }

  buyer() {
    const { t } = this,
      W = this.what,
      text = [],
      replies = [];
    if (t.went === 'sold') return { text: ['I do not believe we have met.'], replies };
    if (!t.load)
      return { text: ['You look like somebody who was going to bring me something, and did not.'], replies };
    text.push(
      `You are not one of ${t.boss}'s. You have washed.`,
      `${W[0].toUpperCase()}${W.slice(1)}. I will not ask. There is a mark on it, and by tonight there will not be.`,
    );
    replies.push(
      [
        `Sell it: ${this.worth(t.load, 1.6)} in coin`,
        () => {
          const c = this.worth(t.load, 1.6);
          this.#hand('sold');
          this.#coin(c);
          t.owed = true;
          bearing.of?.wicked(0.06);
          return [
            `${c}. Count it somewhere else.`,
            `Half of that is for the one with the cough, I suppose. Or not. It is a long road, and people get lost on it.`,
          ];
        },
      ],
      [
        '“Do you know whose this was?”',
        () => [
          `${this.town.name}'s. I have bought from ${t.name.merchant}, too, in better years.`,
          t.good === 'food' && this.store.hunger > 0.15
            ? 'They are hungry there, yes. They are hungry here as well. I only have the one door.'
            : 'If it were not me, it would be somebody worse at it.',
        ],
      ],
    );
    return { text, replies };
  }

  // ---- what they say without being asked, and what others say about them
  says(o) {
    if (o.p.keeps !== 'caravan') return null;
    const { t } = this,
      r = o.p.role;
    if (!t) return 'Fair walking to you.';
    if (!r)
      return any(
        ['Talk to the captain.', 'Cold, for the time of year.', 'We are not supposed to say.'],
        Math.floor(this.day * 50) + o.p.id,
      );
    return t.met[r]
      ? {
          merchant: 'Well?',
          captain: 'Yes?',
          bandit: 'Not so loud.',
          agent: 'This boot.',
          buyer: 'We are closed.',
        }[r]
      : {
          merchant: 'You came by the road? Did you see a cart?',
          captain: 'Where are you coming from? No, that way, I mean. Did you see anybody?',
          bandit: 'Psst. No, do not look round.',
          agent: 'It is only this boot. Do sit down.',
          buyer: 'You are standing in the light.',
        }[r];
  }
  rumour(n) {
    const { t } = this;
    if (!t || t.over || n % 3 !== 1) return null;
    const T = this.town.name,
      l = [
        !t.met.merchant &&
          this.here('merchant') &&
          `In ${T} there is somebody who asks everyone who comes in by the road whether they have seen a cart.`,
        !t.met.captain &&
          this.here('captain') &&
          `There is a captain from ${this.city(t.side)} camped by the road near ${T}. Asking questions. Not getting any answers, I should think.`,
        !t.met.agent &&
          this.here('agent') &&
          `Somebody has been mending the same boot outside ${T} since the day before yesterday.`,
        !t.met.bandit &&
          this.here('bandit') &&
          `I would not stop by that broken cart near ${T}. Somebody coughed.`,
      ].filter(Boolean);
    return l.length ? l[Math.floor(n / 3) % l.length] : null;
  }
  // Only what one has been told or has seen oneself, in one's own words.
  notes() {
    const { t } = this;
    if (!t || (t.over && this.day > t.over + 6)) return [];
    const n = this.town.name,
      W = this.what,
      l = [];
    if (t.met.merchant)
      l.push(
        t.went === 'town'
          ? `${n} has its ${W} back.${t.wentBy === 'you' && !t.paid?.merchant ? ` ${t.name.merchant} said something about paying.` : ''}`
          : `${t.name.merchant} in ${n} will pay for whatever comes back of the ${W} that was stolen.`,
      );
    if (t.met.captain && !t.stood)
      l.push(
        !this.gang
          ? `${t.band} is finished. Captain ${t.name.captain} would want to hear it.`
          : t.told
            ? `You said where ${t.band} is camped. The rest is up to the guards.`
            : `Captain ${t.name.captain}, by the road, wants to know who robbed the cart, and where they sleep.`,
      );
    if (t.deal && t.load)
      l.push(
        `${t.name.bandit} is waiting for half of what ${t.name.buyer} in ${this.trade.node[t.shop].name} pays for the ${W}.`,
      );
    else if (t.owed)
      l.push(
        `Half of what you were paid belongs to ${t.name.bandit}, who coughs, and waits by the road near the broken cart.`,
      );
    else if (t.met.bandit && !this.gone() && !t.no)
      l.push(`${t.name.bandit} is looking for somebody with a face nobody knows.`);
    if (t.badge === 'you')
      l.push(
        `You have a badge that belongs to a guard of ${this.city(t.side)}. ${t.name.agent} would like it to be found by the broken cart. There are others who would like to know that.`,
      );
    else if (t.planted && !t.found && !t.shown) l.push('The badge is lying where you left it.');
    if (l.length && !this.gone())
      l.push(
        t.campKnown
          ? `The ${W} is in the camp of ${t.band}, ${wind(this.wreck(), t.camp)} of the broken cart.`
          : t.seen.wreck
            ? `Something was dragged off the broken cart, going ${wind(this.wreck(), t.camp)}.`
            : t.wreckKnown
              ? `The cart is lying by the road, ${wind(this.town, this.wreck())} of ${n}.`
              : '',
      );
    return l.filter(Boolean);
  }
  marks() {
    const { t } = this;
    if (!t || t.over) return [];
    const l = ROLES.filter(r => t.met[r] && this.here(r)).map(r => ({
      x: t.at[r].x,
      z: t.at[r].z,
      name: r === 'captain' ? `Captain ${t.name[r]}` : t.name[r],
      mark: 'wonder',
      note: 'You have spoken here',
      m: 40,
      dot: 60,
    }));
    if (t.seen.wreck)
      l.push({
        ...this.wreck(),
        name: 'The broken cart',
        mark: 'ruin',
        note: 'Emptied in a hurry',
        m: 20,
        dot: 24,
      });
    return l;
  }
  load() {
    const { t } = this;
    return !t
      ? null
      : t.load
        ? `the ${this.what} of ${this.town.name}`
        : t.badge === 'you'
          ? "a guard's badge"
          : null;
  }
  pals(gang) {
    const { t } = this;
    return (
      !!t &&
      t.gang === gang &&
      (t.friend || (!t.no && !t.cheated && this.here('bandit') && D(t.at.bandit, this.g.st) < 28))
    );
  } // nobody jumps out at somebody one of them is talking to
  // For the list of places: beside one of them. The world decides whether there is anybody.
  go(who = 'merchant') {
    let n = 0;
    while ((!this.t || this.t.over) && !this.find() && n < 30) {
      n++;
      this.g.later(1);
    }
    if (n)
      this.hint(
        `Every cart had arrived. You waited ${n === 1 ? 'a day' : `${count(n)} days`} before one did not.`,
        8,
      );
    const { t } = this,
      a =
        t &&
        (who === 'wreck'
          ? { ...this.wreck(), yaw: 0 }
          : who === 'camp'
            ? { ...t.camp, yaw: 0 }
            : this.here(who) && t.at[who]);
    if (!a) {
      this.hint(t ? 'Nobody of that kind is there just now.' : 'A month went by, and every cart arrived.', 7);
      return null;
    }
    const far = who === 'camp' ? 40 : 5,
      x = a.x - Math.sin(a.yaw) * far + Math.cos(a.yaw) * 1.8,
      z = a.z - Math.cos(a.yaw) * far - Math.sin(a.yaw) * 1.8;
    return { x, z, yaw: Math.atan2(x - a.x, z - a.z) + (who === 'camp' ? 0 : 0.5), pitch: 0 };
  }

  // ---------------------------------------------------------------- what becomes of it, whether or not anybody is looking
  update(dt) {
    if ((this.wait -= dt) > 0 || !this.trade) return;
    this.wait = 1.5;
    const { t, g, trade, day } = this,
      { st } = g;
    if (!t) {
      if ((this.looked ?? -9) + 0.3 < day || this.looked > day) {
        this.looked = day;
        this.find();
      }
      return;
    }
    if (t.over) {
      if (day > t.over + 6 && ROLES.every(r => !t.at[r] || D(t.at[r], st) > 200))
        this.all.put('caravan', null);
      return;
    }
    const G = this.gang,
      w = this.wreck();
    if (G) {
      t.camp = { x: G.x, z: G.z };
      t.left = t.load || t.went ? 0 : (G.hoard?.[t.good] ?? 0);
    } else if (!t.end) {
      const e = g.ledger.deeds({ kind: 'broken', to: t.gang }, 1)[0];
      t.end = e?.by ?? 'hunger';
      t.endDay = day;
      if (trade.sides.includes(t.end) && !t.load && !t.went) {
        t.went = 'guards';
        t.wentBy = t.end;
        t.wentDay = day;
      }
    }
    if (!t.went && !t.load && t.left < 1) {
      t.went = t.good === 'food' ? 'eaten' : 'lost';
      t.wentBy = t.gang;
      t.wentDay = day;
    } // nothing left to bring back
    if (t.planted && !t.found && !t.shown && day > t.planted + 0.6) {
      t.found = day;
      const N = this.store;
      if (N.side === t.side) {
        N.loyal = Math.max(0, N.loyal - (t.dead ? 0.4 : 0.22));
        /* somebody who was there says otherwise */ trade.s.sides[t.side].fear = Math.min(
          1,
          trade.s.sides[t.side].fear + 0.1,
        );
        this.#note('blamed', { by: t.side, to: t.node, w: 2 });
      }
    }
    if (t.went === 'sold' && !t.described && day > t.wentDay + 2) {
      t.described = true;
      this.#like(t.side, -0.1);
      this.store.loyal = Math.max(0, this.store.loyal - 0.05);
    }
    if (t.owed && day > t.wentDay + 6) {
      t.owed = false;
      t.friend = false;
      t.cheated = day;
      this.#like('takers', -0.15);
    }
    if (
      t.deal &&
      !t.cheated &&
      (t.went === 'town' || t.went === 'guards') &&
      t.wentBy === 'you' &&
      day > t.wentDay + 0.7
    ) {
      t.cheated = day;
      t.friend = false;
      this.#like('takers', -0.15);
      g.roads.world.wrong('gang', -0.4);
      this.#note('cheated', { by: 'you', to: t.gang });
      if (G) {
        G.bold = Math.min(1, G.bold + 0.25);
        G.next = Math.min(G.next, day);
      }
    } // they were counting on it, and now they are out on the road again
    if (!t.seen.wreck && D(w, st) < 9) {
      t.seen.wreck = t.wreckKnown = true;
      this.hint(
        this.gone()
          ? 'A cart, on its side. Whatever was on it, somebody has had plenty of time with it.'
          : `A cart, on its side.${t.dead ? ' Somebody has covered the driver with a coat.' : ' There is a pair of footprints going away from it, without boots.'} ${t.good === 'food' ? 'Grain has been spilt' : 'Straw from the packing has been dropped'} in a line, going ${wind(w, t.camp)}.`,
        9,
      );
    }
    if (!t.campKnown && G && D(t.camp, st) < 55) t.campKnown = true;
    const settled =
      t.went &&
      !t.owed &&
      !(t.went === 'town' && t.wentBy === 'you' && !t.paid?.merchant) &&
      (!G || !t.at.captain || t.stood || day > t.wentDay + 8) &&
      !(t.planted && !t.shown && !t.found) &&
      !(t.found && !t.paid?.agent && !t.shown && day < t.found + 5) &&
      !(t.end === 'you' && t.met.captain && !t.paid?.captain && day < t.endDay + 10);
    if (settled || day > t.began + WHILE || this.store.folk < 3) this.#over();
  }
  #over() {
    const { t, trade } = this;
    t.over = this.day;
    if (t.at.captain && !t.stood) trade.s.sides[t.side].men += 3;
  }
}
