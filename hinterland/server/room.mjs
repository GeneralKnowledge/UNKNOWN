// Everybody who is walking in Hinterland together. It passes on where each of them is, and it alone keeps the hour and the weather, so that
// those are the same for all. Everything else (who lives where, fights, what lies about) each page works out for itself from the same seed.
import { timingSafeEqual } from 'crypto';
export const DAY = 2100,
  RATE = 12; // seconds in a day, as in ../js/peoples.js; sendings a second
const KINDS = ['storm', 'clear', 'fair', 'broken', 'rain', 'misty'],
  drift = r =>
    r < 0.22
      ? 'clear'
      : r < 0.6
        ? 'fair'
        : r < 0.8
          ? 'broken'
          : r < 0.84
            ? 'rain'
            : r < 0.9
              ? 'storm'
              : 'misty'; // as base/air.js drifts
const num = (v, most = 1e7) => Number.isFinite(v) && Math.abs(v) < most,
  same = (a, b) => {
    const p = Buffer.from(String(a ?? '')),
      q = Buffer.from(String(b ?? ''));
    return q.length > 0 && p.length === q.length && timingSafeEqual(p, q);
  };
export const clean = s =>
  [
    ...String(s ?? '')
      .normalize('NFC')
      .replace(/[^\p{L}\p{N}\p{P}\p{Zs}]/gu, '')
      .trim(),
  ]
    .slice(0, 20)
    .join('') || 'Traveller';
// What a page says about where it is: [x, height, z, yaw, gaze, flags, what is in the hand, room, x, y, z in that room]. Flags: 1 rests, 32 kneels (time doesn't hurry for that).
const place = s =>
  Array.isArray(s) &&
  s.length === 11 &&
  s.every((v, i) => (i === 7 ? typeof v === 'string' && v.length < 40 : num(v)))
    ? s
    : null;

export class Room {
  // admin, friend: the keys that let somebody in, as whoever looks after it or as a guest. kept: what kept() gave last time.
  constructor({ admin, friend, most = 8, kept = {} }) {
    Object.assign(this, { admin, friend, most, here: new Map(), next: 1, now: 0, left: 300, told: 0 });
    this.world = {
      seed: Number.isInteger(kept.seed) ? kept.seed : Math.floor(Math.random() * 1e6),
      T: num(kept.T) ? kept.T : 0.09,
      night: num(kept.night) ? kept.night : null,
      sky: KINDS.includes(kept.sky) ? kept.sky : 'fair',
      held: kept.held === true,
      rate: 1,
    };
  }
  kept() {
    const { rate, ...w } = this.world;
    return w;
  }
  full() {
    return this.here.size >= this.most * 2;
  }
  status() {
    return {
      game: 'Hinterland',
      walking: [...this.here.values()].filter(p => p.in).length,
      day: +this.world.T.toFixed(3),
    };
  }
  join(send) {
    const p = {
      id: this.next++,
      send: m => send(JSON.stringify(m)),
      role: null,
      in: false,
      at: null,
      unseen: false,
      rest: false,
    };
    this.here.set(p.id, p);
    return {
      hear: m => this.#hear(p, m),
      leave: () => {
        this.here.delete(p.id);
        if (p.in && !p.unseen) this.#tell({ t: 'gone', id: p.id });
      },
    };
  }
  #card(p) {
    return { id: p.id, name: p.name, admin: p.role === 'admin' };
  }
  #sees(q, p) {
    return q !== p && q.role && (!p.unseen || q.role === 'admin');
  }
  #tell(m, to = () => true) {
    for (const q of this.here.values()) if (q.role && to(q)) q.send(m);
  }
  #world() {
    this.told = 0;
    this.#tell({ t: 'world', now: this.now, world: this.world });
  }
  #hear(p, m) {
    if (m.t === 'hello' && !p.role) {
      p.role = same(m.key, this.admin) ? 'admin' : same(m.key, this.friend) ? 'friend' : null;
      if (!p.role) return p.send({ t: 'no' });
      p.send({
        t: 'welcome',
        id: p.id,
        admin: p.role === 'admin',
        now: this.now,
        world: this.world,
        all: [...this.here.values()].filter(q => q.in && this.#sees(p, q)).map(q => this.#card(q)),
      });
    } else if (!p.role) return;
    else if (m.t === 'join') {
      if (!p.in && [...this.here.values()].filter(q => q.in).length >= this.most)
        return p.send({ t: 'full' });
      const s = place(m.at);
      if (!s) return;
      p.name = clean(m.name);
      p.at = s;
      p.in = true;
      this.#tell({ t: 'came', p: this.#card(p), at: s }, q => this.#sees(q, p));
    } else if (m.t === 'at') {
      p.at = place(m.at) ?? p.at;
      p.rest = ((p.at?.[5] ?? 0) & 33) === 1;
    } else if (p.role !== 'admin') return;
    // From here on only for whoever looks after it.
    else if (m.t === 'world') {
      const w = this.world;
      if (num(m.T) && m.T >= w.T && m.T < w.T + 5000) w.T = m.T;
      if (m.night === null || num(m.night)) w.night = m.night;
      if (KINDS.includes(m.sky)) w.sky = m.sky;
      if (typeof m.held === 'boolean') w.held = m.held;
      this.left = 300;
      this.#world();
    } else if (m.t === 'bring') {
      const q = this.here.get(m.id);
      if (q?.in && p.at) q.send({ t: 'brought', by: p.name, at: p.at });
    } else if (m.t === 'unseen' && p.in && p.unseen !== !!m.on) {
      p.unseen = !!m.on;
      const guests = q => q !== p && q.role !== 'admin';
      this.#tell(
        p.unseen
          ? { t: 'gone', id: p.id, quiet: true }
          : { t: 'came', p: this.#card(p), at: p.at, quiet: true },
        guests,
      );
    }
  }
  // Called RATE times a second. The hour stands still while nobody is there, and hurries when everybody who can be seen is resting.
  step(dt) {
    const w = this.world,
      all = [...this.here.values()].filter(p => p.in),
      awake = all.filter(p => !p.unseen && !(p.at[5] & 16));
    this.now += dt;
    if (!all.length) return;
    const rate = awake.length && awake.every(p => p.rest) ? 70 : 1;
    w.T += (dt * w.rate) / DAY;
    if (rate !== w.rate) {
      w.rate = rate;
      this.told = 9;
    }
    if (!w.held && (this.left -= dt * Math.min(w.rate, 8)) < 0) {
      w.sky = drift(Math.random());
      this.left = 180 + 260 * Math.random();
      this.told = 9;
    }
    if ((this.told += dt) > 2) this.#world();
    for (const q of this.here.values())
      if (q.role)
        q.send({ t: 'at', now: this.now, l: all.filter(p => this.#sees(q, p)).map(p => [p.id, ...p.at]) });
  }
}
