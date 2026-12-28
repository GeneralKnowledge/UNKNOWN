// Endless land in squares, each with a living world of its own (world.js). Squares near the walker are open; the rest are put away as
// they stood and catch up with the days when somebody comes back.
// near(x, z, r): the squares near a place, each { key, i, j, X, Z, set, places }. home(place, world, square): a village as homes.js wants it.
// keep, saved: how many put away are remembered, and how many of those are written down with a save.
// ledger(): where what must never be forgotten is written (ledger.js); name: tells one game's squares from another's. Without it a square that is dropped is begun afresh.
// date(): today. seed(): which of all possible lands this is. history: how many days had gone by when one first comes to a square.
import { World } from './world.js';
import { hash } from './random.js';

export class Realms {
  constructor(
    homes,
    {
      size,
      near,
      home,
      date,
      seed,
      ledger = null,
      history = 130,
      keep = 7,
      saved = 5,
      onOpen = () => {},
      onPut = () => {},
      name = '',
    },
  ) {
    Object.assign(this, {
      homes,
      size,
      near,
      home,
      date,
      seed,
      ledger,
      history,
      keep,
      saved,
      onOpen,
      onPut,
      name,
    });
    this.live = new Map();
    this.kept = new Map();
    this.next = 1;
  }
  get worlds() {
    return [...this.live.values()].map(e => e.world);
  }
  open(r) {
    let world = null;
    const old = this.kept.get(r.key);
    let fresh = !old;
    this.kept.delete(r.key);
    if (old)
      try {
        world = new World(r.set, 0, JSON.parse(old));
      } catch (e) {
        console.warn(`The square ${r.key} could not be read, and is grown again from its seed.`, e);
        fresh = true;
      }
    if (world && Object.values(world.s.places).some(q => q.folk && !world.def(q.folk))) {
      world = null;
      fresh = true;
    }
    /* kept from when somebody else lived here */ world ??= new World(
      r.set,
      Math.floor(hash(r.i, r.j, this.seed()) * 1e6),
      null,
      Math.max(0, Math.floor(this.date()) - this.history),
    );
    world.tag = this.next++ % 900;
    const e = { r, world, fresh, ready: false, homes: r.places.map(p => this.home(p, world, r)) };
    this.live.set(r.key, e);
    return e;
  }
  put(e) {
    this.live.delete(e.r.key);
    if (this.ledger && e.ready) {
      const { lands } = this.ledger().s,
        k = this.name + e.r.key;
      delete lands[k];
      lands[k] = e.world.digest();
      const all = Object.keys(lands);
      if (all.length > 160) {
        const old = all.find(q => !Object.keys(lands[q].you).length) ?? all[0];
        delete lands[old];
      }
    }
    if (e.world.day > this.history) {
      this.kept.set(e.r.key, e.world.save());
      if (this.kept.size > this.keep) this.kept.delete(this.kept.keys().next().value);
    }
    for (const h of e.homes) this.homes.drop(h.id);
    this.homes.list = this.homes.list.filter(h => h.world !== e.world);
    this.onPut(e);
  }
  // Who is near enough to matter, brought up to today a few days at a time. all: at once.
  tend(st, eye, all) {
    const { size, live } = this,
      near = this.near(eye.x, eye.z, 1000);
    for (const e of [...live.values()])
      if (
        Math.hypot(
          Math.max(0, Math.abs(eye.x - e.r.X - size / 2) - size / 2),
          Math.max(0, Math.abs(eye.z - e.r.Z - size / 2) - size / 2),
        ) > 1400
      )
        this.put(e);
    for (const r of near)
      if (!live.has(r.key)) {
        this.open(r);
        if (!all) break;
      }
    let left = all ? 1e9 : 1;
    for (const e of live.values()) {
      if (e.ready) {
        e.world.toward = [st.x, st.z];
        e.world.advance(this.date());
        continue;
      }
      if (left-- <= 0) continue;
      e.world.advance(all ? this.date() : Math.min(this.date(), e.world.s.hour / 24 + 3));
      if (e.world.s.hour >= Math.floor(this.date() * 24)) {
        e.ready = true;
        const past = e.fresh && this.ledger?.().land(this.name + e.r.key);
        if (past) e.world.recall(past);
        this.homes.list = this.homes.list.concat(e.homes);
        this.onOpen(e);
      }
    }
  }
  advance() {
    for (const e of this.live.values()) e.world.advance(this.date());
  }
  clear() {
    for (const e of [...this.live.values()]) this.put(e);
    this.kept.clear();
  }
  save() {
    return Object.fromEntries([
      ...[...this.kept].slice(-this.saved),
      ...[...this.live].map(([k, e]) => [k, e.world.save()]),
    ]);
  }
  load(worlds) {
    for (const k in worlds ?? {}) this.kept.set(k, worlds[k]);
  }
  // Two bands that have seen each other and are about to come to blows. It moves st.T on until there are some, half a minute before, and says where to stand.
  meeting(st, day) {
    const find = () => {
      for (const e of this.live.values())
        for (const c of e.world.s.parties) {
          const o = c.free && c.meet?.fight && e.world.s.parties.find(q => q.id === c.meet.id);
          if (o?.free && !e.homes.some(h => Math.hypot(h.x - c.Q[0], h.z - c.Q[1]) < 120))
            return [c, e.world];
        }
    };
    let f = null;
    for (let k = 0; k < 24 * 12 && !(f = find()); k++) {
      st.T = (Math.floor(this.date() * 24) + 1.001) / 24 - st.era;
      this.advance();
    }
    if (!f) return null;
    const [c, w] = f;
    st.T = (w.s.hour + 1) / 24 - 28 / day - st.era;
    const a = Math.atan2(c.Q[0] - c.P[0], c.Q[1] - c.P[1]) + 1.4;
    return { x: c.Q[0] + Math.sin(a) * 19, z: c.Q[1] + Math.cos(a) * 19, yaw: a, pitch: -0.03 };
  }
}
