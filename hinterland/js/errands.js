// What people ask for. Several things can be asked at once, each of its own kind (a class below, or caravan.js); all of them are kept in st.task,
// a list of plain records { kind, ... }. A kind has: hands(st), notes(), marks(), says(o, n), rumour(n), update(dt), go(), load().
//
// The first kind: never an invented one. Somewhere in the trade of this world (base/trade.js) a cart really was robbed, by people
// who really are living in the woods with what was on it, and a town really is waiting for the grain. Somebody from there sits by the road and
// asks. What is taken back and carried home goes into that town's store, and those who took it are the ones who will miss it.
// It can be done in any order, by day or by night, with an axe or on tiptoe, or not at all: then the world goes on, and she stops waiting.
import { hash } from 'base/random.js';
import { bearing } from 'base/world.js';
import { Leaf } from 'base/leaf.js';
import { GEAR } from 'base/crowd.js';
import { shares, WEALD, VERDURE } from './lands.js';
import { Caravan } from './caravan.js';
import { D, any, wind, seat } from './asking.js';

const FIRST = [
    'Slow',
    "Winter's",
    "Widow's",
    'Last',
    'Honest',
    'Quiet',
    'Long',
    'Salt',
    "Father's",
    'Second',
  ],
  THEN = [
    'Answer',
    'Patience',
    'Promise',
    'Argument',
    'Candle',
    'Errand',
    'Harvest',
    'Goodbye',
    'Reason',
    'Debt',
  ];
const WHO = [
  { what: 'An old woman', born: -73, she: 'she', kin: ['daughter', 'son', 'grandson'] },
  { what: 'An old man', born: -76, she: 'he', kin: ['daughter', 'son', 'wife'] },
];
class Waiting {
  constructor(g, { hint, all }) {
    Object.assign(this, { g, hint, all, wait: 0 });
  }
  get t() {
    return this.all.of('waiting');
  }
  set t(v) {
    this.all.put('waiting', v);
  }
  get trade() {
    return this.g.roads.trade;
  }
  get day() {
    return this.g.date();
  }
  node() {
    return this.trade.node[this.t.node];
  }
  gang() {
    return this.trade.gang(this.t.gang);
  }

  // ---- finding one that is true
  find() {
    const { trade, g } = this,
      { s } = trade,
      l = [];
    for (const M of g.ledger.deeds({ kind: 'robbed', since: this.day - 40 }, 60)) {
      const G = trade.gang(M.by),
        from = trade.node[M.node],
        n = from?.kind === 'farm' ? trade.node[from.to] : from,
        N = n && s.nodes[n.id];
      if (!G || !N || n.kind !== 'town' || G.men.length < 2 || N.folk < 6) continue;
      const w = shares(n.x, n.z);
      l.push([D(n, g.st) * (w[WEALD] > 0.6 ? 1 : w[VERDURE] > 0.6 ? 1.5 : 4) - 900 * N.hunger, n, N, M, G]);
    }
    if (!l.length) return false;
    const [, n, , M, G] = l.sort((a, b) => a[0] - b[0])[0];
    const seat = this.#seat(n, M),
      k = Math.round(Math.abs(n.x + M.day * 13)),
      who = any(WHO, k),
      killed = g.ledger.deeds({ kind: 'trader killed', since: M.day - 2, x: M.x, z: M.z, r: 60 }, 1)[0];
    if (!seat) return false;
    const kin = any(who.kin, k, 2);
    this.t = {
      node: n.id,
      gang: G.id,
      band: G.name,
      ...seat,
      wx: M.x,
      wz: M.z,
      what: who.what,
      she: who.she,
      born: who.born,
      kin,
      lost: killed?.name ?? trade.name(),
      dead: !!killed,
      name: trade.name(),
      since: Math.floor(M.day),
      step: 0,
      line: 0,
      fed: false,
      found: false,
      grain: 0,
      given: false,
      blade: `${any(FIRST, k, 3)} ${any(THEN, k, 4)}`,
      k,
    };
    G.hoard ??= {};
    G.hoard.food = Math.max(G.hoard.food ?? 0, 12);
    return true;
  }
  #seat(n, M) {
    return seat(this.g, this.trade, n, M, { from: n.r + 45, to: n.r + 190, best: n.r + 110 });
  }

  // ---- what stands there because of it
  props(at) {
    const { t } = this,
      l = [];
    if (!t || t.over || !this.trade) return l;
    if (D(t, at) < 300) l.push({ id: 'errand', kind: 'fire', x: t.x, z: t.z, yaw: 0, done: 1 });
    const w = this.wreck();
    if (D(w, at) < 300)
      l.push({ id: 'errandcart', kind: 'wreck', ...w, yaw: 1 + (t.k % 5), done: 1, load: {} });
    const G = this.gang();
    if (!G || t.grain) return l;
    const L = D(w, G),
      n = Math.min(90, Math.floor(L / 11));
    for (let i = 1; i < n; i++) {
      const u = i / n,
        b = 5 * Math.sin(i * 0.9 + t.k) * Math.sin(u * 3.1),
        x = w.x + (G.x - w.x) * u + b,
        z = w.z + (G.z - w.z) * u - b;
      if (Math.hypot(x - at.x, z - at.z) < 75)
        l.push({ id: 'spilt' + i, kind: 'grain', x, z, yaw: i, done: 1 });
    }
    return l;
  }
  wreck() {
    const { t } = this,
      w = (this.lies ??= {}); // where the cart lies, looked up once for each errand
    if (w.k === t.k) return w.at;
    const q = this.trade.nearest(t.wx, t.wz),
      p = this.trade.on(q.i, q.m),
      e = this.trade.on(q.i, q.m + 4),
      dx = e.x - p.x,
      dz = e.z - p.z,
      L = Math.hypot(dx, dz) || 1;
    let at = { x: p.x - (dz / L) * 5, z: p.z + (dx / L) * 5 };
    if (this.g.water(at.x, at.z) > this.g.sample(at.x, at.z))
      at = { x: p.x + (dz / L) * 5, z: p.z - (dx / L) * 5 };
    w.k = t.k;
    w.at = at;
    return at;
  }
  figures(add) {
    const { t, g } = this;
    if (!t || t.over || !this.trade) return;
    const { world } = g.roads,
      side = this.trade.s.nodes[t.node].side,
      body = (id, name, born, o) => {
        const p = (world.s.people[id] ??= {
          id,
          name,
          folk: side,
          job: 'elder',
          home: null,
          health: 1,
          bold: 0,
          born,
          grudge: {},
          parents: [],
          errand: true,
          keeps: 'errand',
        });
        Object.assign(p, { name, born, folk: side, dead: false, health: 1 });
        add(world, p, { gear: GEAR.none, doing: 'wait', ...o });
      };
    if (D(t, g.st) < 160) {
      const a = t.yaw;
      body(5e5, t.name, t.born, { x: t.x + Math.sin(a) * 1.5, z: t.z + Math.cos(a) * 1.5, yaw: a, sit: 1 });
      if (t.home)
        body(500001, t.lost, t.kin === 'wife' ? -66 : -31, {
          x: t.x + Math.sin(a + 1.2) * 1.6,
          z: t.z + Math.cos(a + 1.2) * 1.6,
          yaw: a + 1.2,
          sit: 1,
        });
    }
    const G = this.gang() ?? t.camp;
    if (G && !t.dead && !t.home && D(G, g.st) < 160)
      body(500001, t.lost, t.kin === 'wife' ? -66 : -31, {
        x: G.x - 5.2,
        z: G.z + 1.4,
        yaw: 1.9,
        act: 'sit-ground-idle',
      });
  }

  // ---- what can be done, where one stands
  hands(st) {
    const { t } = this,
      l = [],
      put = (at, r, label, act, d = 0.35) => {
        if (D(at, st) < r) l.push({ d, label, act });
      };
    if (!t || t.over) return l;
    const G = this.gang(),
      camp = G ?? t.camp,
      n = this.node(),
      { bag } = st;
    if (D(t, st) < 5) {
      if (bag.food >= 3 && !t.fed && t.step > 0) put(t, 5, 'Share your food', () => this.#feed(), 0.3);
      else if (t.given && !t.paid) put(t, 5, 'Sit down by the fire', () => this.#pay(), 0.3);
      else if (this.#lines()[t.line])
        put(t, 5, t.step ? 'Listen' : 'Sit down by the fire', () => this.#listen(), 0.3);
    }
    if (camp) {
      const awake = this.g.busy();
      if (!t.grain && !awake) put(this.sack(camp), 3, 'Shoulder the grain', () => this.#lift(), 0.2);
      if (!t.dead && !t.home && !t.free && !awake)
        put({ x: camp.x - 5.2, z: camp.z + 1.4 }, 2.6, `Cut ${t.lost} loose`, () => this.#loose(), 0.1);
    }
    if (t.grain && !t.given)
      put(n, Math.min(70, n.r * 0.6), `Give ${n.name} its grain`, () => this.#give(), 0.4);
    return l;
  }
  sack(c) {
    const a = hash(Math.round(c.x), 1, 978) * 6.283,
      co = Math.cos(a),
      si = Math.sin(a),
      u = 5,
      v = 1.5;
    return { x: c.x + u * co + v * si, z: c.z - u * si + v * co };
  } // where the camp's goods are piled (wayfarers.js, works.js)
  #say(s, n = 9) {
    this.hint(`“${s}”`, n);
  }
  #lines() {
    const { t } = this,
      n = this.node(),
      N = this.trade.s.nodes[t.node],
      G = this.gang(),
      days = Math.max(1, Math.round(this.day - t.since)),
      w = this.wreck();
    if (t.step === 0)
      return [
        'You are the first on this road today. Sit. The fire does not mind who it warms.',
        `My ${t.kin} drives the cart to ${n.name}. ${t.lost}. It should have come in ${days === 1 ? 'yesterday' : `${days} days ago`}.`,
        N.hunger > 0.15 || N.stock.food < 14
          ? `There are ${Math.round(N.folk)} of us, and what is left in the store is for the children. So I came out here to wait. It is one less to feed.`
          : `There are ${Math.round(N.folk)} of us, and there would be enough, with that cart. Without it there is nearly enough. So I came out here to wait. It is one less to feed.`,
        'You carry that axe like somebody who eats. If you ever get near a deer, think of me. I would not say no.',
      ];
    if (!G && !t.grain)
      return [
        'They say somebody has already dealt with them. The guards, or hunger. Nobody has said anything about the grain.',
      ];
    if (t.step === 1)
      return [
        `The road goes ${wind(t, w)} from here. That is where I would look, if I still had the knees.`,
        ...(t.fed
          ? [
              `There are people living in the wild ${wind(t, G)} of here. ${t.band}. On a still night you can see their smoke.`,
              'They drink. They sleep late. I am only saying what everybody knows.',
            ]
          : []),
      ];
    if (t.step === 2)
      return [
        t.grain
          ? `Do not stand here talking to me. ${n.name} is ${wind(t, n)} of here, and they have not eaten.`
          : 'You found the cart, then. You have the look of it.',
        'Do not walk home in the dark without a fire. They can smell grain, and they can smell you.',
      ];
    return [];
  }
  #listen() {
    const { t } = this,
      l = this.#lines();
    this.#say(l[t.line]);
    t.line++;
    if (t.step === 0 && t.line >= l.length) {
      t.step = 1;
      t.line = 0;
      this.g.ledger.note('asked', Math.floor(this.day), t.x, t.z, {
        by: 'you',
        to: t.node,
        name: t.name,
        w: 1,
      });
    }
  }
  #feed() {
    const { t, g } = this;
    g.st.bag.food -= 3;
    t.fed = true;
    t.line = t.step === 1 ? 1 : 0;
    g.one.play('pick-up', {});
    this.#say(
      any(
        [
          'I had forgotten what it does to your hands. The warmth, I mean.',
          'You did not have to do that. Nobody saw you do it.',
        ],
        t.k,
        5,
      ),
    );
    bearing.of?.add(this.trade.s.nodes[t.node].side, 0.06);
    bearing.of?.wicked(-0.06);
  }
  #lift() {
    const { t, g } = this,
      G = this.gang(),
      c = G ?? t.camp;
    t.grain = Math.max(12, Math.round(G?.hoard?.food ?? 12));
    if (G) {
      G.hoard.food = 0;
      g.roads.works.wait = 0;
    }
    t.camp = { x: c.x, z: c.z };
    t.step = 2;
    t.line = 0;
    g.one.play('pick-up', {});
    this.hint(
      `The grain of ${this.node().name}, or most of it. It is ${wind(g.st, this.node())} from here, and it is heavy enough to smell.`,
      8,
    );
  }
  #loose() {
    const { t, g } = this;
    t.home = true;
    t.free = this.day;
    g.one.play('kneel', {});
    this.#say(
      `${t.name}? Out there by herself? No. No, I know the way. Bring the grain.`.replace(
        'herself',
        t.she === 'she' ? 'herself' : 'himself',
      ),
    );
    bearing.of?.add(this.trade.s.nodes[t.node].side, 0.08);
  }
  #give() {
    const { t, trade, g } = this,
      n = this.node(),
      N = trade.s.nodes[t.node];
    N.stock.food += t.grain * 2.5;
    N.hunger = 0;
    N.missed = null;
    N.loyal = Math.min(1, N.loyal + 0.1);
    t.given = true;
    t.step = 3;
    t.line = 0;
    bearing.of?.add(N.side, 0.25);
    bearing.of?.wicked(-0.2);
    g.ledger.note('fed', Math.floor(this.day), n.x, n.z, { by: 'you', to: t.node, w: 3 });
    g.kind?.(n);
    this.hint(
      `Nobody says anything. Then a door opens, and another, and somebody goes to find the big pot. ${t.what} is still sitting by the road.`,
      9,
    );
  }
  #pay() {
    const { t, g } = this,
      { st } = g;
    if (!t.told) {
      t.told = 1;
      return this.#say(
        t.dead
          ? `${t.lost} is not coming, then. I think I knew that when I sat down.`
          : `${t.lost} told me. All of it. Twice.`,
      );
    }
    if (t.told === 1) {
      t.told = 2;
      return this.#say(
        st.blade
          ? 'I have this. I made it for somebody with shoulders like yours, and they did not come back for it either.'
          : `This was my ${t.she === 'she' ? 'husband' : 'brother'}'s. It is called ${t.blade}. I was going to have it buried with me, but I have changed my mind about that.`,
      );
    }
    t.paid = true;
    t.over = Math.floor(this.day);
    st.bag.food += 6;
    const N = this.trade.s.nodes[t.node];
    if (st.blade) {
      st.wear = 48;
      st.coat = { name: `${t.name}'s coat`, soft: 0.7 };
      this.hint(
        `You have been given ${t.name}'s coat: iron rings, sewn on by hand, and better than anything the guards wear.`,
        9,
      );
    } else {
      st.blade = { name: t.blade, hit: 1.55, from: this.node().name };
      st.sword = 1;
      this.hint(
        `You have been given ${t.blade}, a sword. It is old, it has been looked after, and it cuts half as deep again as any other.`,
        9,
      );
    }
    bearing.of?.add(N.side, 0.1);
    g.ledger.note('given a gift', Math.floor(this.day), t.x, t.z, {
      by: t.name,
      to: 'you',
      name: st.coat ? 'a coat' : t.blade,
      w: 3,
    });
    t.next = this.day + 12;
  }

  // ---- what one remembers of it, for the pause menu and the map
  notes() {
    const { t } = this;
    if (!t || t.over || !t.step) return [];
    const n = this.node(),
      l = [`${t.what}, ${t.name}, is waiting by the road outside ${n.name} for a cart that did not come.`];
    if (!t.fed)
      l.push('Something to eat would not be wasted on somebody that thin. There are deer in the woods.');
    if (!t.grain)
      l.push(
        t.found
          ? `Spilt grain leads ${wind(this.wreck(), this.gang() ?? t.camp ?? t)} from the broken cart, into the trees.`
          : `The road the cart should have come by goes ${wind(t, this.wreck())} from the fire.`,
      );
    else if (!t.given) l.push(`You have the grain. ${n.name} is waiting for it.`);
    else l.push(`${n.name} is eating. ${t.name} is still at the fire.`);
    return l;
  }
  marks() {
    const { t } = this;
    if (!t || t.over || !t.step) return [];
    const l = [
      { x: t.x, z: t.z, name: `${t.name}'s fire`, mark: 'wonder', note: this.notes().at(-1), m: 60, dot: 60 },
    ];
    if (t.found)
      l.push({
        ...this.wreck(),
        name: 'The broken cart',
        mark: 'ruin',
        note: 'Grain, spilt in a line',
        m: 20,
        dot: 24,
      });
    return l;
  }
  says(o, n) {
    if (!o.p.errand) return null;
    const { t } = this;
    return o.p.id === 500001
      ? t.home
        ? any(
            [
              'I thought it was them coming back, when I saw the fire.',
              'I counted the trees. All the way there. I do not know why.',
            ],
            n + t.k,
          )
        : 'Quiet. Please. They are not all asleep.'
      : t.step === 0
        ? n
          ? 'Sit, if you like.'
          : 'If you are going the way the cart comes from, you could look.'
        : any(
            [
              'It will want another log soon.',
              'I am not cold. Do not ask me that.',
              'Listen. No. It was nothing.',
            ],
            n + t.k,
          );
  }
  load() {
    const { t } = this;
    return t?.grain && !t.given ? 'a sack of grain' : null;
  }
  rumour(n) {
    const { t } = this;
    return t && !t.over && !t.step && n % 3 === 0
      ? `There is ${t.what.toLowerCase()} sitting by the road outside ${this.node().name}. ${t.she === 'she' ? 'She' : 'He'} will not come in.`
      : null;
  }
  go() {
    if (!this.t || this.t.over) this.find();
    const { t } = this;
    if (!t) return null;
    const x = t.x - Math.sin(t.yaw) * 11 + 3,
      z = t.z - Math.cos(t.yaw) * 11;
    return { x, z, yaw: Math.atan2(x - t.x, z - t.z), pitch: 0 };
  }

  update(dt) {
    if ((this.wait -= dt) > 0 || !this.trade) return;
    this.wait = 1.5;
    const { t, g } = this,
      { st } = g;
    if (!t || (t.over && this.day > (t.next ?? 0))) return this.find();
    if (t.over) return;
    const G = this.gang();
    if (G) t.camp = { x: G.x, z: G.z };
    const w = this.wreck();
    if (!t.found && D(w, st) < 9) {
      t.found = true;
      this.hint(
        `A cart, on its side. Everything on it is gone${t.dead ? ', and so is whoever drove it' : ''}. Grain has been spilt in a line, going ${wind(w, t.camp ?? t)}.`,
        8,
      );
    }
    if (!t.near && D(t, st) < 26) {
      t.near = true;
      if (!t.step) this.hint(`${t.what} is sitting by a small fire, with nothing cooking on it.`, 6);
    }
    if (
      (!G && !t.grain && !t.step) ||
      (this.day - t.since > 45 && !t.grain) ||
      this.trade.s.nodes[t.node].folk < 3
    ) {
      if (t.step)
        g.ledger.note('stopped waiting', Math.floor(this.day), t.x, t.z, { by: t.name, to: t.node, w: 1 });
      t.over = Math.floor(this.day);
      t.next = this.day + 2;
    }
  }
}

export class Errands {
  constructor(g) {
    this.g = g;
    const { craft } = g,
      o = { hint: g.hint, all: this, talk: who => this.#talk(who) };
    this.kinds = { waiting: new Waiting(g, o), caravan: new Caravan(g, o) };
    this.list = Object.values(this.kinds);
    const { roads } = g,
      also = roads.works.also;
    roads.works.also = at => [...also(at), ...this.list.flatMap(k => k.props(at))];
    craft.more = (add, day) => {
      for (const k of this.list) k.figures(add, day);
    };
    roads.onHoard = G => {
      for (const k of this.list) k.hoarded?.(G);
    };
    roads.pals = gang => this.list.some(k => k.pals?.(gang));
  }
  // st.task was once a single record, before there were kinds.
  get book() {
    const { st } = this.g;
    return (st.task = Array.isArray(st.task) ? st.task : st.task ? [{ ...st.task, kind: 'waiting' }] : []);
  }
  of(kind) {
    return this.book.find(t => t.kind === kind) ?? null;
  }
  put(kind, v) {
    const { st } = this.g;
    st.task = this.book.filter(t => t.kind !== kind);
    if (v) {
      v.kind = kind;
      st.task.push(v);
    }
  }
  hands(st) {
    return this.list.flatMap(k => k.hands(st));
  }
  notes() {
    return this.list.flatMap(k => k.notes());
  }
  marks() {
    return this.list.flatMap(k => k.marks());
  }
  loads() {
    return this.list.map(k => k.load()).filter(Boolean);
  }
  says(o, n) {
    for (const k of this.list) {
      const s = k.says(o, n);
      if (s) return s;
    }
    return null;
  }
  rumour(n) {
    for (const k of this.list) {
      const s = k.rumour(n);
      if (s) return s;
    }
    return null;
  }
  update(dt) {
    for (const k of this.list) k.update(dt);
  }
  go(kind = 'waiting', who) {
    this.g.roads.advance();
    return this.kinds[kind].go(who);
  }
  // Talking with somebody who has more to say than one line, on a page of its own. who: () => { name, text: [...], replies: [[label, f]] }; f may give back what is said to it.
  #talk(who) {
    const { shell } = this.g,
      shut = () => shell.play(),
      page = (this.page ??= new Leaf({ title: 'Talking', lines: () => this.said, onShut: shut })),
      show = answer => {
        const p = who();
        page.el.querySelector('h2').textContent = p.name;
        page.el.setAttribute('aria-label', p.name);
        this.said = [
          ...(answer ? [].concat(answer) : p.text).map(text => ({ text })),
          ...p.replies.map(([label, f]) => ({
            act: [
              label,
              () => {
                const a = f();
                show(a ?? 'They nod.');
              },
            ],
            quiet: true,
          })),
          { act: ['Walk on', shut], quiet: true },
        ];
        page.start();
      };
    show();
    shell.aside(page);
  }
}
