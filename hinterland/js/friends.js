// Walking about with friends. Only on a page given out by server/server.mjs: there everybody with the key is in the same world, at the same
// hour, under the same sky, and sees the others walk. Whoever has the other key looks after it: they can go to anybody, bring anybody to
// them, look round unseen, and set the hour and the weather for all.
import { Link } from 'base/net/link.js';
import { Clock, Theirs } from 'base/net/predict.js';
import { Figure } from 'base/figure.js';
import { Signs } from 'base/fly.js';
import { WIND } from 'base/dunes.js';
import { FRAG } from 'base/glsl.js';
import { about } from './atlas.js';
import { DAY } from './peoples.js';

const SIT = 1,
  AIR = 2,
  FLY = 4,
  STRIKE = 8,
  AWAY = 16,
  KNEEL = 32,
  ROBE = 64,
  SEEN = 350,
  DRAWN = 4; // flags; how far off a figure is still drawn, and how many are
const CLOTH = [
    [0.07, 0.13, 0.23],
    [0.1, 0.2, 0.1],
    [0.3, 0.22, 0.06],
    [0.2, 0.07, 0.2],
  ],
  wrap = a => a - 6.2831853 * Math.round(a / 6.2831853),
  $ = (tag, more = {}) => Object.assign(document.createElement(tag), more),
  far = m => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);
const stored = (k, v) => {
  try {
    if (v !== undefined) localStorage.setItem(k, v);
    return localStorage.getItem(k) ?? '';
  } catch {
    return v ?? '';
  }
};

export class Friends {
  static wanted = () => !!document.querySelector('meta[name=company]');
  constructor(g) {
    const {
      st,
      one,
      body,
      stage,
      skies,
      ground,
      sample,
      visit,
      soar,
      walls,
      flight,
      fight,
      shell,
      old,
      vale,
      cult,
    } = g;
    Object.assign(this, {
      ...{
        g,
        st,
        one,
        body,
        stage,
        skies,
        ground,
        sample,
        visit,
        soar,
        walls,
        flight,
        fight,
        shell,
        old,
        vale,
        cult,
      },
      all: new Map(),
      clock: new Clock(),
      world: null,
      id: 0,
      admin: false,
      in: false,
      unseen: false,
      t: 0,
      figures: [],
      T: null,
      wait: 0,
      o: {},
    });
    const m = /[#&]k=([\w-]+)/.exec(location.hash);
    if (m) {
      stored('hinterland-key', m[1]);
      history.replaceState(null, '', location.pathname + location.search);
    }
    this.key = m?.[1] ?? stored('hinterland-key');
    this.signs = new Signs(g.stage, 8);
    this.signs.show(true);
    this.link = new Link(
      d => this.#hear(d),
      s => this.#state(s),
    );
    this.#page();
    if (this.key) this.figures.push(this.#figure());
  }
  #figure() {
    return new Figure(this.stage, { frag: FRAG, cloth: CLOTH[this.figures.length % CLOTH.length] });
  }
  // Waits a while for the server's word on which world this is. Without it the page is a game for one.
  meet() {
    if (!this.key)
      return this.#alone('This is Hinterland for one. To walk with friends, open the link you were sent.');
    return new Promise(done => {
      this.met = done;
      setTimeout(() => {
        if (!this.world) this.#alone('Nobody can be reached just now, so you are on your own.');
      }, 8000);
      this.link.dial(location.origin.replace(/^http/, 'ws') + '/play');
    });
  }
  #alone(why) {
    this.lone = true;
    this.link.close();
    this.who.hidden = true;
    this.words.textContent = why;
    this.words.hidden = false;
    this.met?.();
  }
  #state(s) {
    if (s === 'open') this.link.send({ t: 'hello', key: this.key });
    else if (s === 'refused')
      this.world
        ? this.shell.hint('The line to the others was closed. Load the page again to come back.', 9)
        : this.#alone('There is no room just now, so you are on your own.');
    else if (this.in) {
      this.all.clear();
      this.#list();
      this.shell.hint('The line to the others is lost. Trying again.', 6);
    }
  }

  // ---------------------------------------------------------------- what is heard
  #hear(m) {
    const now = performance.now() / 1000;
    if (Number.isFinite(m.now)) this.clock.heard(m.now, now);
    if (m.t === 'no') return this.#alone('That link is not right any more, so you are on your own.');
    if (m.t === 'full') {
      this.in = false;
      return this.shell.hint('Everybody who fits is here already. You are on your own for now.', 9);
    }
    if (m.t === 'welcome') {
      this.id = m.id;
      this.admin = m.admin;
      this.#take(m);
      this.all.clear();
      for (const p of m.all) this.#add(p);
      if (this.in) {
        this.link.send({ t: 'join', name: this.name, at: this.#at() });
        if (this.unseen) this.link.send({ t: 'unseen', on: true });
      }
      this.#rules();
      this.#list();
      this.met?.();
    } else if (m.t === 'world') this.#take(m);
    else if (m.t === 'came') {
      this.#add(m.p, m.at);
      if (this.in && !m.quiet) this.shell.hint(`${m.p.name} is here.`, 6);
      this.#list();
    } else if (m.t === 'gone') {
      const p = this.all.get(m.id);
      this.all.delete(m.id);
      if (p && this.in && !m.quiet) this.shell.hint(`${p.name} has left.`, 6);
      this.#list();
    } else if (m.t === 'at')
      for (const [id, ...at] of m.l) {
        const p = this.all.get(id);
        if (p) this.#moved(p, at, m.now);
      }
    else if (m.t === 'brought') {
      const go = () => {
        this.#goto(m.at);
        this.shell.hint(`${m.by} has brought you here.`, 6);
      };
      if (this.shell.playing) this.shell.blink(go);
      else this.later = go;
    }
  }
  #take(m) {
    this.world = { ...m.world, now: m.now };
    this.wait = 0;
  }
  #add(p, at) {
    const q = { id: p.id, name: String(p.name), admin: p.admin, line: new Theirs(), at: null, bits: 0 };
    this.all.set(p.id, q);
    if (at) this.#moved(q, at, this.clock.now(performance.now() / 1000));
  }
  #moved(p, at, now) {
    const [x, y, z, yaw, gaze, bits, sword, room, rx, ry, rz] = at,
      [X, Y, Z] = room ? [rx, ry, rz] : [x, y, z];
    if (p.at && (p.at[7] !== room || Math.hypot(X - p.line.b.x, Z - p.line.b.z) > 40)) p.line = new Theirs();
    p.line.heard(now, { x: X, y: Y, z: Z, yaw });
    if (bits & STRIKE && !(p.bits & STRIKE)) p.struck = true;
    Object.assign(p, { at, bits, gaze, sword });
  }

  // ---------------------------------------------------------------- what is said
  #room() {
    const { deep } = this.old,
      now = this.vale.rooms.now;
    return deep
      ? `old ${Math.round(deep.at.x)} ${Math.round(deep.at.z)} ${deep.n}`
      : now?.den
        ? `den ${now.den.id}`
        : now
          ? 'valley'
          : '';
  }
  #at() {
    const { st, one, body, flight, fight } = this,
      room = this.#room(),
      p = room ? (this.old.place() ?? this.vale.rooms.place()) : st,
      n = v => Math.round(v * 100) / 100,
      yaw = st.first ? st.yaw : one.yaw,
      busy = !this.shell.playing;
    return [
      n(p.x),
      n(p.y - this.sample(p.x, p.z)),
      n(p.z),
      n(wrap(yaw)),
      n(Math.max(-1.2, Math.min(1.2, wrap(st.yaw - yaw)))),
      (this.shell.hands.resting ? SIT : 0) |
        (!body.ground ? AIR : 0) |
        (flight.on ? FLY : 0) |
        (fight.t < 0.3 ? STRIKE : 0) |
        (busy ? AWAY : 0) |
        (this.cult.kneeling ? KNEEL : 0) |
        (st.cult ? ROBE : 0),
      st.sword,
      room,
      n(st.x),
      n(st.y),
      n(st.z),
    ];
  }
  join() {
    if (this.lone || this.in) return;
    this.name = this.who.querySelector('input').value.trim() || 'Traveller';
    stored('hinterland-name', this.name);
    this.in = true;
    const first = !this.known,
      p = [...this.all.values()].find(p => p.at);
    if (first && p) this.#goto(p.at);
    this.link.send({ t: 'join', name: this.name, at: this.#at() });
    if (this.all.size)
      this.shell.hint(
        `${[...this.all.values()].map(p => p.name).join(' and ')} ${this.all.size > 1 ? 'are' : 'is'} here.`,
        6,
      );
    this.beat ??= setInterval(() => {
      if (!this.shell.playing) this.link.send({ t: 'at', at: this.#at() });
    }, 1000); // the others are told when this page stops for a while
  }

  // ---------------------------------------------------------------- the hour and the weather
  // Everybody has the server's. When the one who looks after it has changed something with the menu, that is passed on first.
  #share(dt, now) {
    const { st, skies, world: w } = this,
      out = this.out;
    this.out = st.out;
    if (!this.in) return;
    if (this.wait > 0) {
      this.wait -= dt;
      this.T = st.T;
      return;
    }
    if (this.admin) {
      const m = {};
      if (this.T !== null && st.T - this.T > 0.01 && !out) m.T = st.T;
      if (st.night !== this.night) m.night = st.night;
      if (skies.kind !== this.kind) m.sky = skies.kind;
      if (skies.held !== this.held) m.held = skies.held;
      if (Object.keys(m).length) {
        this.link.send({ t: 'world', ...m });
        this.T = st.T;
        this.night = st.night;
        this.kind = skies.kind;
        this.held = skies.held;
        this.wait = this.link.open ? 2 : 0;
        return;
      }
    }
    st.T = this.T = w.T + (Math.max(0, Math.min(5, now - w.now)) * w.rate) / DAY;
    st.night = this.night = w.night;
    skies.kind = this.kind = w.sky;
    skies.held = this.held = w.held;
    skies.left = 1e9;
  }
  // Before the first picture: the world everybody else is in.
  // known: whether this is a game that was kept, and so somebody who has been here before.
  settle(known) {
    this.known = known;
    const { st, skies, world: w } = this;
    if (!w) return;
    st.T = this.T = w.T;
    st.night = this.night = w.night;
    skies.set(w.sky, w.held);
    skies.left = 1e9;
    skies.jump();
    this.kind = w.sky;
    this.held = w.held;
  }
  get seed() {
    return this.world?.seed;
  }

  // ---------------------------------------------------------------- once a frame
  step(dt, playing) {
    if (this.lone || !this.world) return;
    const now = this.clock.now(performance.now() / 1000),
      { st, stage, figures, signs } = this,
      { eye } = stage;
    this.#share(dt, now);
    if (!this.in) return;
    if (this.later && playing) {
      const f = this.later;
      this.later = null;
      this.shell.blink(f);
    }
    if ((this.t += dt) > 1 / 12) {
      this.t = Math.min(this.t - 1 / 12, 0.05);
      this.link.send({ t: 'at', at: this.#at() });
    }
    if (this.shell.hands.resting && !this.rested && this.all.size && !this.cult.kneeling)
      this.shell.hint('Time passes when everybody rests.', 5);
    this.rested = this.shell.hands.resting;
    const mine = this.#room(),
      near = [],
      names = [];
    for (const p of this.all.values()) {
      if (!p.at) continue;
      const room = p.at[7],
        together = room === mine,
        o = p.line.at(now, this.clock.rough, (p.o ??= {}));
      let q;
      if (together) q = { x: o.x, y: room ? o.y : this.sample(o.x, o.z) + o.y, z: o.z };
      else if (mine) continue;
      else q = { x: p.at[0], y: this.sample(p.at[0], p.at[2]) + p.at[1], z: p.at[2] };
      p.now = q;
      const d = Math.hypot(q.x - eye.x, q.y - eye.y, q.z - eye.z),
        note = p.bits & AWAY ? ', paused' : p.bits & FLY ? ', flying' : room && !together ? ', indoors' : '';
      p.d = Math.hypot(q.x - st.x, q.z - st.z);
      names.push({
        x: q.x,
        y: q.y + (p.bits & FLY ? 0 : 2.15),
        z: q.z,
        name: p.name + note + (d > 40 ? `, ${far(d)}` : ''),
        big: true,
        d,
      });
      if (together && !(p.bits & FLY) && d < SEEN) near.push({ p, q, o, d });
    }
    near.sort((a, b) => a.d - b.d);
    near.length = Math.min(near.length, DRAWN);
    for (const f of figures)
      if (f.p && !near.some(e => e.p === f.p)) {
        f.p = null;
        f.hide();
        f.into(null);
      }
    for (const { p, q, o, d } of near) {
      // each keeps the figure it has, so that nobody changes their cloak
      let f = figures.find(f => f.p === p) ?? figures.find(f => !f.p);
      if (!f) figures.push((f = this.#figure()));
      f.p = p;
      f.wear(p.bits & ROBE ? this.cult.robe : null);
      const room = mine ? stage.deep : null;
      f.into(room);
      if (p.struck) {
        p.struck = false;
        f.strike();
      }
      const things = d < 60 ? this.walls(q.x, q.z, 3) : [],
        h = (x, z) => (mine ? this.ground.h(x, z) : this.sample(x, z)),
        g = { h },
        air = !!(p.bits & AIR),
        flat = d >= 60;
      f.update(
        dt,
        { ...q, yaw: o.yaw, gaze: p.gaze, sit: p.bits & SIT, air, sword: p.sword },
        {
          under: flat ? () => q.y : (x, z, y) => this.body.under(x, z, y, g, things),
          wind: mine ? [0, 0] : WIND.map(v => v * (1 + 6 * this.g.air.gust * this.g.air.dry)),
        },
      );
    }
    this.sample(st.x, st.z);
    names.sort((a, b) => a.d - b.d);
    signs.list = names;
    signs.update();
    if ((this.told = (this.told ?? 0) - dt) < 0) {
      this.told = 0.3;
      this.#quick();
    }
  }
  // For the map: where everybody is.
  marks() {
    return [...this.all.values()]
      .filter(p => p.now)
      .map(p => ({
        x: p.now.x,
        z: p.now.z,
        name: p.name,
        note: 'Walking with you',
        mark: 'wonder',
        dot: 1e9,
      }));
  }

  // ---------------------------------------------------------------- going to them, and bringing them
  #goto(at) {
    const [x, up, z, yaw, , bits] = at,
      h = this.sample(x, z);
    if (bits & FLY) return this.soar(x, z, Math.max(30, up), yaw, -0.5);
    const a = yaw + 0.5,
      X = x + Math.sin(a) * 1.8,
      Z = z + Math.cos(a) * 1.8; // a little behind them, looking the same way
    if (up > 0.6 || at[7]) this.visit({ x, y: h + up + 0.6, z, yaw, pitch: 0, drop: true });
    else this.visit({ x: X, z: Z, yaw, pitch: 0 }); // on a wall or a stair there may be nothing behind them to stand on
  }
  go(id) {
    const p = this.all.get(id);
    if (!p?.at) return;
    this.shell.blink(() => this.#goto(p.at));
  }
  bring(id) {
    this.link.send({ t: 'at', at: this.#at() });
    this.link.send({ t: 'bring', id });
  }
  hide(on) {
    this.unseen = on;
    this.link.send({ t: 'unseen', on });
    this.shell.hint(on ? 'Nobody else can see you now.' : 'The others can see you again.', 5);
    this.#list();
  }

  // ---------------------------------------------------------------- on the page
  #page() {
    const who = (this.who = $('label', { textContent: 'Your name', id: 'who' })),
      i = $('input', {
        type: 'text',
        maxLength: 20,
        autocomplete: 'nickname',
        value: stored('hinterland-name'),
      });
    who.append(i);
    this.words = $('p', { hidden: true });
    const row = document.querySelector('#title .row');
    row.before(who, this.words);
    i.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        i.blur();
        document.getElementById('go').click();
      }
    });
    this.box = $('div', { id: 'friends' });
    document.getElementById('extras').prepend(this.box);
    this.shell.marks.push(() => this.#list());
    this.quick = $('button', { className: 'hud', id: 'togo', hidden: true, onclick: () => jump() });
    const jump = () => {
      const p = this.#nearest();
      if (p && this.shell.playing) this.go(p.id);
    };
    document.body.append(this.quick);
    addEventListener('keydown', e => {
      if (e.code === 'KeyH' && !e.repeat) jump();
    });
  }
  #rules() {
    for (const e of document.getElementById('extras').children) {
      const l = e.firstElementChild?.textContent ?? '';
      if (
        l === 'How fast it runs here' ||
        (!this.admin && ['Go away, and come back here after', 'The hour', 'The weather'].includes(l))
      )
        e.hidden = true;
    }
  } // those are for the one who looks after it
  #nearest() {
    let b = null;
    for (const p of this.all.values()) if (p.now && (!b || p.d < b.d)) b = p;
    return b;
  }
  #quick() {
    const p = this.#nearest(),
      show = !!p && p.d > 25;
    if (this.quick.hidden === show) this.quick.hidden = !show;
    if (show) {
      const t = `Go to ${p.name}${this.shell.hands.touch ? '' : ' (H)'}`;
      if (this.quick.textContent !== t) this.quick.textContent = t;
    }
  }
  #list() {
    const { box, all, st } = this;
    box.replaceChildren();
    if (this.lone || !this.world) return;
    const say = t => box.append($('p', { textContent: t })),
      row = (...l) => {
        const r = $('div', { className: 'row small' });
        for (const [t, f, on] of l) {
          const b = $('button', {
            className: 'quiet',
            textContent: t,
            onclick: () => {
              f();
              this.shell.play();
            },
          });
          if (on !== undefined) b.setAttribute('aria-pressed', on);
          r.append(b);
        }
        box.append(r);
      };
    if (!all.size) say('Nobody else is here yet.');
    for (const p of all.values()) {
      const at = p.at;
      say(
        at
          ? `${p.name}: ${far(Math.hypot(at[0] - st.x, at[2] - st.z))} away, ${about(at[0], at[2]).toLowerCase()}`
          : p.name,
      );
      row(
        ['Go to ' + p.name, () => this.go(p.id)],
        ...(this.admin ? [['Bring here', () => this.bring(p.id)]] : []),
      );
    }
    if (this.admin) row(['Nobody sees me', () => this.hide(!this.unseen), this.unseen]);
  }
}
