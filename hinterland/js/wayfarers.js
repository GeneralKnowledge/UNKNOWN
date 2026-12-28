// Whoever is on the roads, or lying beside them: the trade of the whole map (base/trade.js) where it can be seen, met, helped and robbed.
// Trade says who is where and what they want; here they get bodies, and what is done to them goes back to it. Farms, camps, broken carts
// and what the traveller has built are drawn here too (base/works.js), because they belong to no village.
import { Homes } from 'base/homes.js';
import { People } from 'base/people.js';
import { GEAR, WEAR } from 'base/crowd.js';
import { Trade, TIERS, RANKS, GOODS } from 'base/trade.js';
import { Works } from 'base/works.js';
import { bearing, YEAR } from 'base/world.js';
import { hash } from 'base/random.js';
import { net } from './roads.js';
import { shares, WEALD } from './lands.js';
import { told } from './told.js';

const SEEN = 250,
  DEF = {
    throne: { name: 'the Throne of Meridian', throne: true, wants: { rule: 1 }, arms: 0.9, dye: 13, sign: 4 },
    free: {
      name: 'the Commons of Hartholm',
      commons: true,
      wants: { free: 1, rule: 0.2 },
      arms: 0.75,
      dye: 2,
      sign: 6,
    },
    gang: {
      name: 'people who live off the road',
      sort: 'outlaw',
      taker: true,
      wants: { apart: true },
      arms: 0.2,
      dye: 8,
      sign: 3,
      hoods: true,
    },
  };
const LOAD = { food: 'grain', wood: 'timber', iron: 'iron', wares: 'cloth and pots' },
  any = (l, a, b) => l[Math.floor(hash(a, b, 971) * l.length)];
export const WEIGHT = { food: 'food', wood: 'wood', coin: 'coin' };
export class Wayfarers {
  constructor(g, { day }) {
    this.g = g;
    this.secs = day;
    this.name = 'roads';
    const stage = (this.stage = g.stage.part());
    this.eye = stage.eye;
    this.set = net();
    this.bodies = new Map();
    this.busy = new Map();
    this.camps = new Map();
    this.ready = true;
    const you = {},
      world = (this.world = {
        tag: 921,
        s: {
          people: {},
          folks: {
            throne: { leader: null, regard: {} },
            free: { leader: null, regard: {} },
            gang: { leader: null, regard: {} },
          },
          parties: [],
          log: [],
          marks: [],
          places: { road: { folk: 'free', houses: 0 } },
          roads: {},
          you,
          hour: 0,
        },
        set: { folks: DEF },
        at: () => [],
        abroad: () => true,
        kin: () => 'human',
        age: p => -p.born,
        def: f => DEF[f],
        leader: () => null,
        fighters: () => [],
        own: f => you[f] ?? 0,
        you: f => this.opinion(f),
        wrong: (f, by) => {
          you[f] = Math.max(-1, Math.min(1, (you[f] ?? 0) + by));
          if (f !== 'gang') bearing.of?.done(DEF[f], by);
        },
        strike: (p, hurt) => this.#struck(p, hurt),
        talk: (o, n) => this.#say(o, n),
      });
    this.homes = new Homes(stage, {
      homes: [{ id: 'road', x: 1e7, y: 0, z: 1e7, world, fire: false, lamps: [] }],
      road: () => 99,
      sample: g.sample,
      smoke: 0.5,
    });
    this.up = (x, z) => stage.clip.h(x, z);
    this.people = new People(stage, this.homes, { up: this.up, clear: () => true }, { day, max: 64 });
    this.people.more = (add, now) => this.#show(add, now);
    this.works = new Works(this.homes, () => g.ledger, g.sample);
    this.works.also = at => this.#standing(at);
  }
  // ---- beginning, saving
  begin(seed, state) {
    this.trade = new Trade(this.set, this.g.ledger, seed, state, state ? 0 : Math.max(0, this.g.date() - 60));
    this.bodies.clear();
    this.busy.clear();
    this.world.s.people = {};
    const t = this.trade;
    t.near = (x, z) => this.watching && Math.hypot(x - this.g.st.x, z - this.g.st.z) < SEEN;
    t.advance(this.g.date());
    t.onDeath = (p, m) => {
      const b = this.bodies.get(m.i);
      if (!b) return;
      b.p.health = 0;
      b.p.dead = this.world.s.hour / 24 || 1;
      const o = this.people.list.find(q => q.p === b.p);
      if (o) this.people.lie(this.world, b.p, o.x, o.z, this.g.date(), o.yaw);
    };
    t.onOver = (f, won, lost) => {
      if (lost.kind === 'cart') this.#wreck(f.x, f.z, {}, lost);
      const E = this.busy.get(lost.id);
      if (lost.gang && E && !won.gang) {
        this.#thanked(won, 0.1);
      }
    };
    t.onGood = (side, v) => bearing.of?.add(side, v);
    t.onBroken = (gang, by) => {
      if (by === 'you') {
        this.onNews?.(`${gang.name} will not trouble anybody again.`);
        this.onBroken?.(gang);
      }
    };
    t.onWanted = (side, by, W) => {
      if (by !== 'you') return;
      const r = t.rank(W.heat),
        k = (this.told ??= {});
      if (r > (k[side] ?? -1))
        this.onNews?.(
          [
            `${t.set.sides[side].name} knows it was you. Somebody will be sent.`,
            `${t.set.sides[side].name} has put a price on you.`,
            `${t.set.sides[side].name} is sending its own guards after you.`,
            `The king's guards of ${t.set.sides[side].name} are looking for you.`,
            `Half of ${t.set.sides[side].name} is out looking for you.`,
          ][r],
        );
      k[side] = r;
    };
    t.onBlamed = p => this.onNews?.('They have found their dead, and you beside them.');
    t.onWar = (a, b) =>
      this.onNews?.(`They say ${t.set.sides[a].name} has gone to war with ${t.set.sides[b].name}.`);
  }
  save() {
    return this.trade && structuredClone(this.trade.save());
  }
  advance() {
    this.trade.advance(this.g.date());
  }
  clear() {
    this.people.fray.clear();
    this.people.lying.length = 0;
  }
  amount() {}
  sound() {
    return null;
  }
  // What somebody on the road makes of the traveller: their side's opinion, and whether they are wanted there.
  opinion(f) {
    const { world, trade } = this,
      w =
        (world.s.you[f] ?? 0) +
        (bearing.of?.sway(DEF[f]) ?? 0) -
        (f === 'gang' ? 0 : Math.min(1.2, (trade?.heat(f) ?? 0) * 0.3));
    return Math.max(-1, Math.min(1, w));
  }
  sideOf(id) {
    return this.trade.s.nodes[id]?.side;
  }
  name1(id) {
    const { trade } = this;
    return id === 'you'
      ? 'you'
      : (trade.node[id]?.name ??
          trade.set.sides[id]?.name ??
          trade.s.names?.[id] ??
          trade.gang(id)?.name ??
          'somebody');
  }

  // ---- bodies
  #body(party, m) {
    let b = this.bodies.get(m.i);
    if (!b) {
      const gang = !!party.gang;
      b = {
        p: {
          id: m.i,
          name: m.n,
          folk: gang ? 'gang' : party.side,
          job: m.tier ? 'guard' : 'merchant',
          home: null,
          bold: 0.9,
          born: -22 - 24 * hash(m.i, 1, 972),
          grudge: {},
          parents: [],
          away: party.id,
          dye: party.feud ? 11 : gang ? [8, 10, 11, 9][m.i % 4] : undefined,
        },
        m,
      };
      this.bodies.set(m.i, b);
      this.world.s.people[m.i] = b.p;
    }
    b.party = party;
    b.p.health = Math.max(0, m.hp / TIERS[m.tier].hp);
    return b;
  }
  #dress(m, party) {
    return {
      armed: m.tier > 0,
      gear: m.tier > 0 ? (m.tier > 2 && !m.boss ? GEAR.spear : GEAR.sword) : GEAR.none,
    };
  }
  #show(add, day) {
    const { trade, eye, world } = this,
      carts = (this.carts = []),
      fires = (this.fires = []);
    if (!trade || !this.watching) return;
    const put = (party, m, o) => {
      if (m.hp <= 0) return;
      const b = this.#body(party, m);
      add(world, b.p, {
        ...this.#dress(m, party),
        ...o,
        net: party,
        party: party.gang ? undefined : party,
        doing: party.kind,
      });
    };
    for (const p of trade.s.parties) {
      const w = trade.where(p, day),
        d = Math.hypot(w.x - eye.x, w.z - eye.z);
      if (d > SEEN + 40) continue;
      const fx = -Math.sin(w.yaw),
        fz = -Math.cos(w.yaw),
        side = p.legs ? (hash(p.id, 1, 973) > 0.5 ? 1 : -1) : 0,
        men = p.men;
      let cx = w.x + fz * side * 8,
        cz = w.z - fx * side * 8;
      if (p.lying) {
        men.forEach((m, i) => {
          const h = (p.hides ??= this.#hides(p, w));
          put(p, m, {
            x: h[i % h.length][0],
            z: h[i % h.length][1],
            yaw: Math.atan2(
              h[i % h.length][0] - (p.road?.[0] ?? w.x),
              h[i % h.length][1] - (p.road?.[1] ?? w.z),
            ),
            sit: 1,
            look: 0,
            lurking: true,
          });
        });
        continue;
      }
      p.hides = null;
      if (p.camp && p.kind !== 'host') {
        fires.push({ x: cx, y: this.up(cx, cz), z: cz });
        men.forEach((m, i) => {
          const a = (i / men.length) * 6.283 + p.id;
          put(p, m, {
            x: cx + Math.cos(a) * 1.8,
            z: cz + Math.sin(a) * 1.8,
            yaw: Math.atan2(Math.cos(a), Math.sin(a)),
            sit: 1,
          });
        });
        if (p.kind === 'cart') carts.push({ x: cx + 3, y: this.up(cx + 3, cz + 1), z: cz + 1, yaw: w.yaw });
        continue;
      }
      const wide = p.kind === 'host' ? 3 : p.men.length > 5 ? 2 : 1,
        cart = p.kind === 'cart';
      men.forEach((m, i) => {
        const row = Math.floor(i / wide),
          back = row * 1.7 + (cart && i > 0 ? 2.6 : 0),
          out = (wide > 1 ? ((i % wide) - (wide - 1) / 2) * 1.15 : i % 2 ? 0.55 : -0.35) + 0.9 * side;
        put(p, m, {
          x: w.x - fx * back - fz * out,
          z: w.z - fz * back + fx * out,
          yaw: w.yaw,
          gear: cart && i === 0 ? GEAR.none : this.#dress(m, p).gear,
        });
      });
      if (cart) {
        const x = w.x - fx * 1.7 - fz * (-0.35 + 0.9 * side),
          z = w.z - fz * 1.7 + fx * (-0.35 + 0.9 * side);
        carts.push({ x, z, y: this.up(x, z), yaw: w.yaw });
      }
    }
    for (const g of trade.s.gangs) {
      // at home, round their fire
      const d = Math.hypot(g.x - eye.x, g.z - eye.z),
        out = trade.s.parties.some(p => p.gang === g.id);
      if (d > SEEN) {
        this.camps.delete(g.id);
        continue;
      }
      fires.push({ x: g.x, y: this.up(g.x, g.z), z: g.z });
      if (out) continue;
      let c = this.camps.get(g.id);
      if (!c)
        this.camps.set(
          g.id,
          (c = {
            id: 'c' + g.id,
            gang: g.id,
            side: 'gang',
            kind: 'gang',
            home: true,
            x: g.x,
            z: g.z,
            px: g.x,
            pz: g.z,
            load: {},
          }),
        );
      c.men = g.men;
      const night = day % 1 > 0.7;
      g.men.forEach((m, i) => {
        const a = (i / g.men.length) * 6.283 + 0.4,
          up = (!night && i % 3 === 1) || (i === 1 && day % 1 < 0.78),
          r = up ? 9 + 3 * Math.sin(day * 60 + i) : 2.7,
          b = up ? a + ((day * 40) % 6.283) : a;
        put(c, m, {
          x: g.x + Math.cos(b) * r,
          z: g.z + Math.sin(b) * r,
          yaw: up ? -b - 3.1 : Math.atan2(Math.cos(b), Math.sin(b)),
          sit: up ? 0 : 1,
        });
      });
    }
    this.#lurkers(put, day);
    const part = day % 1;
    if (part > 0.02 && part < 0.64)
      for (const n of this.set.nodes)
        if (n.kind === 'farm') {
          const N = trade.s.nodes[n.id];
          if (N.folk < 1 || Math.hypot(n.x - eye.x, n.z - eye.z) > 200) continue;
          const c = Math.cos(n.yaw),
            s = Math.sin(n.yaw);
          for (let i = 0; i < Math.min(4, Math.ceil(N.folk / 2.5)); i++) {
            const id = 6e4 + (Math.abs(Math.round(n.x * 3 + n.z)) % 9000) * 6 + i,
              p = (this.world.s.people[id] ??= {
                id,
                name: any(this.set.names[0], id, 1) + any(this.set.names[1], id, 2),
                folk: N.side,
                job: 'farmer',
                home: null,
                health: 1,
                bold: 0.2 + 0.6 * hash(id, 3, 972),
                born: -20 - 40 * hash(id, 2, 972),
                grudge: {},
                parents: [],
                farm: n.id,
              });
            if (p.dead) {
              if (day - p.dead > 30) {
                delete this.world.s.people[id];
              }
              continue;
            }
            p.folk = N.side;
            const k = Math.floor(day / 0.05 + hash(id, 4, 972)),
              u = 1.2 + 8 * hash(id, k, 974),
              v = -8 + 14 * hash(k, id, 974),
              near = k % 4 === 0,
              X = near ? -5 + 3 * hash(id, k, 975) : u,
              Z = near ? 1.6 : v;
            add(world, p, {
              x: n.x + X * c + Z * s,
              z: n.z - X * s + Z * c,
              yaw: hash(id, k, 976) * 6.283,
              act: near
                ? 'idle-foldarms'
                : ['farm-harvest', 'farm-plantseed', 'shovel-dig', 'farm-watering'][(i + k) % 4],
              gear: GEAR.none,
              doing: 'farm',
            });
          }
        }
    this.onShow?.(add, day);
  }
  // The deep forest, away from any road: people nobody has heard of, who hear somebody coming and are behind the trees by then. Which squares they
  // keep to is fixed; a square that has been cleared stays quiet for a year.
  #lurkers(put, day) {
    const { st, body, ledger, here, sample } = this.g,
      C = 460,
      l = (this.lurk ??= new Map()),
      ci = Math.floor(st.x / C),
      cj = Math.floor(st.z / C);
    for (const [k, L] of l) if (Math.abs(L.i - ci) > 2 || Math.abs(L.j - cj) > 2) l.delete(k);
    for (let i = ci - 1; i <= ci + 1; i++)
      for (let j = cj - 1; j <= cj + 1; j++) {
        const k = i + ',' + j;
        if (l.has(k) || hash(i, j, 991) > 0.42) continue;
        const x = (i + 0.25 + 0.5 * hash(i, j, 992)) * C,
          z = (j + 0.25 + 0.5 * hash(i, j, 993)) * C,
          w = shares(x, z)[WEALD];
        sample(x, z);
        const deep =
          w > 0.95 &&
          here.hue > 0.72 &&
          this.trade.nearest(x, z).d > 170 &&
          !this.set.nodes.some(n => Math.hypot(n.x - x, n.z - z) < 480) &&
          !ledger.deeds({ kind: 'cleared', x, z, r: 60, since: day - YEAR }, 1).length;
        const n = 3 + Math.floor(3 * hash(i, j, 994));
        l.set(k, {
          i,
          j,
          none: !deep,
          id: 'l' + k,
          kind: 'gang',
          gang: 'wild',
          side: 'gang',
          home: true,
          wild: true,
          x,
          z,
          px: x,
          pz: z,
          load: {},
          count: n,
          men: Array.from({ length: n }, (_, q) => ({
            i: 3e5 + ((i & 63) * 64 + (j & 63)) * 8 + q,
            n: any(this.set.names[0], i * 9 + q, j) + any(this.set.names[1], q + 5, i - j),
            tier: 1,
            hp: TIERS[1].hp,
          })),
        });
      }
    for (const L of l.values()) {
      if (L.none) continue;
      const far = Math.hypot(L.x - st.x, L.z - st.z),
        busy = this.busy.has(L.id);
      if (!busy && far > 170) {
        L.hides = null;
        continue;
      }
      if (!L.hides && far < 125) {
        const v = Math.hypot(body.vx, body.vz),
          dx = v > 0.5 ? body.vx / v : -Math.sin(st.yaw),
          dz = v > 0.5 ? body.vz / v : -Math.cos(st.yaw),
          px = st.x + dx * 40,
          pz = st.z + dz * 40;
        L.px = L.x;
        L.pz = L.z;
        L.hides = this.#hides({ id: L.i * 7 + L.j, road: [px, pz], wide: 3 }, { x: px, z: pz });
        L.x = px;
        L.z = pz;
      }
      if (!L.hides) continue;
      L.lying = !busy;
      L.men.forEach((m, q) => {
        const [x, z] = L.hides[q % L.hides.length];
        put(L, m, { x, z, yaw: Math.atan2(x - st.x, z - st.z), sit: 1, look: 0, lurking: true });
      });
    }
  }
  // Behind the nearest trunks on both sides of the road, or flat behind the first rise.
  #hides(p, w) {
    const road = p.road ?? [w.x, w.z],
      l = [],
      trees = this.g.grove.around(w.x, w.z, 16).map(t => t.d);
    for (const t of trees) {
      const d = Math.hypot(t.x - road[0], t.z - road[1]);
      if (d < (p.wide ?? 5) || d > 26) continue;
      l.push([t.x + ((t.x - road[0]) / d) * 0.9, t.z + ((t.z - road[1]) / d) * 0.9]);
      if (l.length > 9) break;
    }
    for (let i = l.length; i < 10; i++) {
      const a = hash(p.id, i, 977) * 6.283,
        r = 2 + 5 * hash(i, p.id, 977);
      l.push([w.x + Math.cos(a) * r, w.z + Math.sin(a) * r]);
    }
    return l;
  }
  // What stands about that nobody has built by hand here: farms, and the camps of gangs.
  #standing(at) {
    const l = [],
      { trade } = this;
    if (!trade) return l;
    for (const n of this.set.nodes)
      if (n.kind === 'farm' && Math.hypot(n.x - at.x, n.z - at.z) < 420)
        l.push({
          id: n.id,
          kind: 'farm',
          x: n.x,
          z: n.z,
          yaw: n.yaw,
          done: trade.s.nodes[n.id].folk < 1 ? 0.75 : 1,
        });
    for (const g of trade.s.gangs)
      if (Math.hypot(g.x - at.x, g.z - at.z) < 420)
        l.push({
          id: g.id,
          kind: 'camp',
          x: g.x,
          z: g.z,
          yaw: hash(Math.round(g.x), 1, 978) * 6.283,
          done: 1,
          hoard: Object.values(g.hoard ?? {}).reduce((a, v) => a + v, 0),
        });
    return l;
  }
  #wreck(x, z, load, p) {
    const { g } = this;
    g.ledger.make({
      kind: 'wreck',
      x: x + 2.6,
      z: z + 1.4,
      yaw: hash(Math.round(x), 2, 978) * 6.283,
      by: null,
      done: 1,
      day: g.date(),
      load,
      of: p?.side,
      from: p?.from,
    });
  }

  // ---- what is done to them
  #struck(p, hurt) {
    const { trade, world } = this,
      b = this.bodies.get(p.id);
    if (!b || !b.party) {
      p.health -= hurt;
      world.wrong(p.folk, -0.25);
      bearing.of?.wicked(p.health < 0.05 ? 0.2 : 0.05);
      if (p.health > 0.05) return false;
      p.dead = this.g.date();
      const n = trade.node[p.farm],
        N = trade.s.nodes[p.farm];
      if (N) {
        N.folk = Math.max(0, N.folk - 1);
        trade.crime(
          p.folk,
          'you',
          n.x,
          n.z,
          1.4,
          {},
          this.g.ledger.note('killed', Math.floor(this.g.date()), n.x, n.z, {
            by: 'you',
            to: p.farm,
            name: p.name,
            w: 2,
          }),
        );
        if (N.folk > 0) trade.want(p.folk, 'you', 1.4, n.x, n.z);
      }
      return true;
    }
    const { party, m } = b,
      was = m.hp,
      gang = !!party.gang;
    const dead = trade.hit(party, m, hurt);
    p.health = Math.max(0, m.hp / TIERS[m.tier].hp);
    this.#engage(party);
    if (!gang) {
      world.wrong(party.side, dead ? -0.16 : was > 0 ? -0.06 : 0);
      if (party.kind === 'cart' && world.you(party.side) > -0.5) bearing.of?.wicked(dead ? 0.14 : 0.03);
      if (party.kind === 'cart') party.robbed = true;
    } else {
      world.wrong('gang', dead ? -0.1 : -0.02);
      bearing.of?.add('takers', dead ? -0.05 : 0);
    }
    if (dead) p.dead = this.g.date();
    return dead;
  }
  #engage(party) {
    party.held = true;
    const E = this.busy.get(party.id) ?? { party };
    E.t = 0;
    this.busy.set(party.id, E);
    if (party.gang) {
      const g = this.trade.gang(party.gang);
      if (g) g.held = true;
    }
    return E;
  }
  #thanked(won, v) {
    bearing.of?.add(won.side, v);
    this.world.s.you[won.side] = Math.min(1, (this.world.s.you[won.side] ?? 0) + 0.25);
    this.g.ledger.note('helped', Math.floor(this.g.date()), won.x, won.z, { by: 'you', to: won.side, w: 2 });
    this.onNews?.(
      won.kind === 'cart'
        ? 'The driver looks at you for a while. “I will say who it was, when I get there.”'
        : `The men of ${this.trade.set.sides[won.side].name} will remember that.`,
    );
  }
  // Knocked out by one of them.
  beaten(o) {
    const party = this.bodies.get(o?.p?.id)?.party,
      { trade, g } = this;
    if (!party || o.world !== this.world) return null;
    for (const E of this.busy.values()) this.#done(E, false);
    const { bag } = g.st,
      had = Math.floor(bag.coin + bag.food);
    if (party.gang) {
      const G = trade.gang(party.gang);
      if (G) G.loot += had;
      bag.coin = bag.food = 0;
      if (!party.home) trade.back(party);
      return had
        ? 'They have taken everything you were carrying.'
        : 'They looked for something worth taking, and did not find it.';
    }
    bag.coin = Math.floor(bag.coin * 0.3);
    trade.caught(party.side);
    (this.told ??= {})[party.side] = -1;
    bearing.of?.wicked(-0.15);
    return `${trade.set.sides[party.side].name} counts it as paid, for the most part.`;
  }
  #done(E, seen) {
    this.busy.delete(E.party.id);
    const { trade } = this,
      p = E.party,
      g = p.gang && trade.gang(p.gang);
    if (g) g.held = false;
    if (
      p.kind === 'cart' &&
      p.robbed &&
      !p.men.some(
        m =>
          m.hp > 0 &&
          this.people.fray.get(this.people.id(this.world, this.bodies.get(m.i)?.p ?? { id: 0 }))?.mode ===
            'fight',
      )
    ) {
      const load = { ...p.load };
      if (GOODS.some(k => load[k] > 0.5)) this.#wreck(p.x, p.z, load, p);
      for (const k of GOODS) p.load[k] = 0;
    }
    if (p.wild) {
      if (p.men.filter(m => m.hp > 0).length * 2 <= p.men.length) {
        this.g.ledger.note('cleared', Math.floor(this.g.date()), p.px, p.pz, {
          by: 'you',
          n: p.men.length,
          w: 1,
        });
        for (const s of trade.sides) bearing.of?.add(s, 0.03 * p.men.length);
        p.none = true;
        this.gain({}, 4 + 3 * p.men.length);
      } else p.hides = null;
      return;
    }
    if (p.home) {
      const left = p.men.filter(m => m.hp > 0),
        n = p.slain ?? 0;
      if (g) g.men = left;
      for (const s of trade.sides) if (n) bearing.of?.add(s, 0.02 * n);
      p.slain = 0;
      if (g && !left.length) trade.settle({ ...p, slain: n }, seen);
      return;
    }
    if (!trade.s.parties.includes(p)) return;
    trade.settle(p, seen);
  }

  // ---- every frame
  tend(dt, all) {
    this.works.tend(dt, this.g.st, this.g.date(), all);
  }
  around(x, z, r) {
    return this.homes.around(x, z, r);
  }
  update(dt, { day, playing }) {
    const {
      trade,
      people,
      world,
      g: { st },
    } = this;
    if (!trade) return;
    world.s.hour = day * 24;
    this.watching = this.g.lift() < 400;
    trade.you = { x: st.x, z: st.z, armed: st.sword > 0 };
    trade.advance(day, 160);
    for (const f of trade.s.fights) {
      if (!trade.near(f.x, f.z)) continue;
      f.next = (f.next ?? 1.2) - dt;
      const a = trade.party(f.a),
        b = trade.party(f.b);
      if (a && b) this.#clash(a, b);
      if (f.next < 0) {
        f.next = 1.7;
        trade.round(f);
      }
    }
    people.update(dt, day, st, playing);
    this.homes.update(
      dt,
      day,
      people.carts.concat(this.carts ?? []),
      (this.fires ?? []).concat(
        this.works.fires(st.x, st.z, 200).map(o => ({ x: o.x, y: o.y ?? this.up(o.x, o.z), z: o.z })),
      ),
      { x: 0.5, y: 0.2 },
    );
    if (playing && !st.out) this.#watch(dt, st);
    if (this.bodies.size > 400)
      for (const [i, b] of this.bodies)
        if (!people.list.some(o => o.p === b.p)) {
          this.bodies.delete(i);
          delete world.s.people[i];
        }
  }
  #clash(a, b) {
    const { people, world } = this,
      A = a.men.filter(m => m.hp > 0),
      B = b.men.filter(m => m.hp > 0);
    if (!A.length || !B.length) return;
    const go = (us, them, P, Q) =>
      us.forEach((m, i) => {
        const p = this.#body(P, m).p,
          k = people.id(world, p),
          f = people.fray.get(k),
          o = people.list.find(q => q.id === k);
        if (!o) return;
        const foe = this.#body(Q, them[i % them.length]).p;
        if (
          f &&
          (f.foe === 'you' ||
            (f.mode === 'fight' && them.some(q => people.id(world, this.bodies.get(q.i)?.p ?? {}) === f.foe)))
        )
          return;
        people.brawl(world, p, foe, o.x, o.z);
      });
    go(A, B, a, b);
    go(B, A, b, a);
  }
  // Who goes for the traveller, and who has finished with them.
  #watch(dt, st) {
    const day = this.g.date(),
      { people, trade, world } = this,
      met = new Map();
    for (const o of people.list)
      if (o.net && !o.dead) {
        const l = met.get(o.net) ?? met.set(o.net, []).get(o.net);
        l.push(o);
      }
    for (const [p, l] of met) {
      if (p.fight) continue;
      const d = Math.min(...l.map(o => o.d)),
        v = world.you(p.gang ? 'gang' : p.side),
        hunting = p.after === 'you',
        E = this.busy.get(p.id);
      let go = false;
      if (p.gang) {
        const friend = v > 0.25 || this.pals?.(p.gang);
        go =
          !friend &&
          d <
            (p.lying
              ? p.wild
                ? 12.5
                : 11
              : p.home
                ? day % 1 > 0.7 && l.every(o => o.sit)
                  ? Math.hypot(this.g.body.vx, this.g.body.vz) < 2
                    ? 1.9
                    : 10
                  : 19
                : 24) &&
          (!p.lying || !this.#cartComes(p));
        if (go && !E)
          this.onNews?.(
            p.lying
              ? any(
                  [
                    'They were waiting among the trees.',
                    'Somebody whistles, and they are all round you.',
                    'You walked past the first of them already.',
                  ],
                  p.id,
                  1,
                )
              : p.home
                ? 'They have seen you.'
                : 'They want whatever you have.',
          );
        if (go) p.lying = false;
      } else if (hunting) {
        go = d < 34;
        if (go && !E)
          this.onNews?.(
            p.feud
              ? `“You killed ${p.feud.of}. I am ${p.feud.name}. Remember it.”`
              : `“That is the one.” ${RANKS[p.rank]?.name[0].toUpperCase()}${RANKS[p.rank]?.name.slice(1)} from ${trade.set.sides[p.side].name}.`,
          );
      } else if (p.kind !== 'cart' && p.kind !== 'flight') go = v < -0.45 && d < 26;
      if (go && !E) {
        this.#engage(p);
        for (const o of l) people.rouse(o, o.p.job === 'guard' ? 'fight' : 'flee');
      } else if (E) {
        const left = l.filter(o => o.p.health > 0),
          n = p.count ?? p.men.length;
        if (hunting || p.gang)
          for (const o of left)
            if (!people.fray.has(o.id) && o.d < 40 && (left.length > n * 0.34 || left.length > 2))
              people.rouse(o, 'fight');
        if (left.length <= n * 0.34 && left.length < 3 && (p.slain ?? 0) > 1)
          for (const o of left) {
            const f = people.fray.get(o.id);
            if (f?.mode === 'fight' && f.foe === 'you') {
              f.mode = 'flee';
              f.t = 0;
            }
          }
      }
    }
    for (const E of [...this.busy.values()]) {
      const p = E.party,
        l = met.get(p) ?? [],
        on = l.some(o => {
          const f = people.fray.get(o.id);
          return f && f.foe === 'you' && f.mode === 'fight';
        });
      E.t = on ? 0 : E.t + dt;
      const c = l.find(o => o.p.health > 0);
      if (c && !p.home && !p.fight) {
        p.x = p.px = c.x;
        p.z = p.pz = c.z;
        if (p.legs) {
          /* back on to the road where they left it */ const q = trade.nearest(p.x, p.z),
            L = p.legs[p.leg];
          if (L && L[0] !== q.i) {
            p.legs = null;
          }
        }
      }
      if (E.t > 5 || (!l.length && E.t > 1))
        this.#done(
          E,
          this.g.crowd().some(o => !o.dead && o.net !== p && o.d < 90 && o.world.age(o.p) > 12),
        );
    }
  }
  #cartComes(p) {
    return this.trade.s.parties.some(o => o.kind === 'cart' && Math.hypot(o.x - p.x, o.z - p.z) < 120);
  }

  // ---- what lies near enough to be taken: [{ d, label, act }]
  hands(st) {
    const l = [],
      { g } = this,
      add = (o, label, act) => l.push({ d: Math.hypot(o.x - st.x, o.z - st.z) * 0.6, label, act });
    for (const o of this.works.near) {
      const d = Math.hypot(o.x - st.x, o.z - st.z);
      if (d > 7) continue;
      if (o.kind === 'wreck' && d < 3.2 && GOODS.some(k => o.load?.[k] >= 1))
        add(o, 'Take what is on the cart', () => {
          this.gain(o.load);
          o.load = {};
          g.ledger.touch();
        });
      if (o.kind === 'camp') {
        const G = this.trade.gang(o.id);
        if (
          G &&
          !this.people.list.some(q => q.net?.gang === o.id && !q.dead) &&
          Object.values(G.hoard ?? {}).some(v => v >= 1)
        )
          add({ x: o.x, z: o.z }, 'Take back what they stole', () => {
            this.gain(G.hoard, G.loot);
            G.hoard = {};
            G.loot = 0;
            this.onHoard?.(G);
          });
      }
    }
    return l;
  }
  gain(load, coin = 0) {
    const { bag } = this.g.st,
      got = [];
    const food = Math.round(load.food ?? 0),
      wood = Math.round(load.wood ?? 0),
      c = Math.round(Math.max(0, coin) + 2 * (load.iron ?? 0) + 3 * (load.wares ?? 0));
    bag.food += food;
    bag.wood += wood;
    bag.coin += c;
    if (food) got.push(`${food} of food`);
    if (wood) got.push(`${wood} of wood`);
    if (c) got.push(`${c} in coin`);
    this.onNews?.(
      got.length
        ? `You have taken ${got.join(', ').replace(/, ([^,]*)$/, ' and $1')}.`
        : 'There is nothing left worth carrying.',
    );
  }

  // ---- what they say
  #say(o, n) {
    const kept = o.p.keeps && this.keeper?.(o, n);
    if (kept) return kept;
    if (!o.net) return 'Fair walking to you.';
    const p = o.net,
      { trade } = this,
      name = id => this.name1(id),
      one = l => any(l, o.p.id + n * 7, 2);
    if (o.p.farm) {
      const N = trade.s.nodes[o.p.farm];
      return N.missed && trade.day - N.missed.day < 25
        ? one([
            'They took the cart. All of it, and the one who drove it.',
            'We grow it, and somebody else eats it.',
            `${N.lost?.name ?? 'One of ours'} drove that road for years.`,
          ])
        : one([
            'Good ground, this, if you keep at it.',
            `It goes to ${trade.node[trade.node[o.p.farm].to].name}, and from there to the city.`,
            'Mind the rows.',
            this.news(n),
          ]);
    }
    if (p.gang)
      return one([
        'You are all right. Keep walking, though.',
        'Nobody chose this. Well, the boss did.',
        'There is a cart due. Do not be on the road when it comes.',
      ]);
    const S = trade.s.sides[p.side],
      city = trade.set.sides[p.side].name;
    if (this.opinion(p.side) < -0.2)
      return one(['I know that face.', 'Keep your distance.', 'We have been told about you.']);
    if (p.feud) return `I am looking for whoever killed ${p.feud.of}.`;
    if (p.kind === 'hunters') {
      const g = trade.gang(p.after);
      return g
        ? one([
            `We are after ${g.name}. They are not far.`,
            `${g.boss}. If you hear that name, you did not see us.`,
          ])
        : 'We are looking for somebody.';
    }
    if (p.kind === 'host')
      return one([
        'Out of the road.',
        `We are going to have a word with ${name(p.to)}.`,
        'They say it will be over by the harvest.',
      ]);
    if (p.kind === 'flight') return 'They came out of nowhere. Do not go that way.';
    if (p.kind === 'patrol')
      return one([
        `Keep to the road. ${city} cannot be everywhere.`,
        S.fear > 0.4 ? 'It has been bad. We find a cart nearly every week.' : 'Quiet, lately.',
        this.news(n),
      ]);
    const k = GOODS.filter(k => p.load[k] >= 1).map(k => LOAD[k]);
    return one([
      k.length
        ? `${k.join(' and ')[0].toUpperCase()}${k.join(' and ').slice(1)}, for ${name(p.to)}.`
        : `Going home, to ${name(p.to)}.`,
      S.fear > 0.35 ? 'I would not do this road alone, not now.' : 'Same road, same stones, twenty years.',
      this.news(n),
    ]);
  }
  // Something that really happened lately, as people pass it on.
  news(n = 0) {
    const r = this.rumour?.(n);
    if (r) return r;
    const l = this.g.ledger.deeds(
        {
          kind: [
            'robbed',
            'war',
            'peace',
            'taken',
            'crowned',
            'slain',
            'overthrown',
            'died',
            'broken',
            'went over',
            'hungry',
            'trader killed',
            'sacked',
            'armoury burnt',
            'left empty',
            'settled',
            'goods returned',
            'goods sold',
            'blamed',
            'plot shown',
          ],
          since: this.trade.day - 40,
        },
        9,
      ),
      e = l[n % Math.max(1, l.length)];
    if (!e) return 'Nothing ever happens here, and I like it.';
    const t = told(e, id => (id === 'you' ? 'somebody on foot' : this.name1(id)));
    return (e.by === 'you' ? 'They say it was one person, on foot. ' : 'Have you heard? ') + t;
  }
}
