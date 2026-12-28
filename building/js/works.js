// What people have done to the building: things taken apart, things built, and doors taken in hand. Only the changes are
// kept, room by room; the building itself is still worked out from its number. This knows nothing about drawing.
export const GOODS = { wood: 'wood', metal: 'metal', cloth: 'cloth', wire: 'wire' },
  CARRY = 40,
  HOLDS = 80;
// What taking a thing apart gives.
export const YIELDS = {
  chair: ['the chair', { wood: 1, cloth: 1 }],
  desk: ['the desk', { wood: 2, metal: 1, wire: 1 }],
  cabinet: ['the cabinet', { metal: 3 }],
  shelf: ['the shelves', { wood: 3 }],
  sofa: ['the sofa', { wood: 1, cloth: 3 }],
  armchair: ['the armchair', { wood: 1, cloth: 2 }],
  bed: ['the bed', { wood: 2, cloth: 2 }],
  wardrobe: ['the wardrobe', { wood: 4 }],
  table: ['the table', { wood: 2 }],
  radiator: ['the radiator', { metal: 3 }],
  locker: ['the lockers', { metal: 4 }],
  crate: ['the crate', { wood: 3 }],
  clock: ['the clock', { metal: 1, wire: 1 }],
  picture: ['the picture', { wood: 1 }],
  tent: ['the tent', { cloth: 4 }],
  lamp: ['the lamp', { metal: 1, wire: 2 }],
  television: ['the television', { wood: 1, wire: 2 }],
  nightstand: ['the night table', { wood: 1, wire: 1 }],
  bench: ['the bench', { wood: 2 }],
  switchboard: ['the switchboard', { metal: 1, wire: 4 }],
};
const FOUND = [{ wood: 2 }, { cloth: 2 }, { wire: 1 }, { metal: 2 }, { wire: 2 }, { cloth: 1, wood: 1 }]; // in a box, by its place in the room
// What can be built. size: width, depth and height. wall: it hangs.
export const BUILD = {
  lamp: {
    name: 'Lamp',
    of: 'the lamp',
    cost: { metal: 1, wire: 1 },
    size: [0.4, 0.4, 1.7],
    why: 'Lights the room, even a dead one.',
  },
  sign: {
    name: 'Sign',
    of: 'the sign',
    cost: { wood: 1 },
    size: [0.92, 0.05, 0.38],
    wall: true,
    why: 'Your words on a wall, and on the map.',
  },
  crate: {
    name: 'Crate',
    of: 'the crate',
    cost: { wood: 4 },
    size: [0.8, 0.8, 0.7],
    why: `Keeps ${HOLDS} pieces. You carry ${CARRY}.`,
  },
  bed: {
    name: 'Bed',
    of: 'the bed',
    cost: { wood: 2, cloth: 3 },
    size: [1.02, 2, 0.95],
    why: 'A place to come back to. Sleep, and doors move.',
  },
  screen: {
    name: 'Screen',
    of: 'the screen',
    cost: { wood: 2, cloth: 1 },
    size: [1.3, 0.4, 2],
    why: 'A piece of wall you can stand anywhere.',
  },
  table: {
    name: 'Table',
    of: 'the table',
    cost: { wood: 2 },
    size: [1.2, 0.7, 0.75],
    why: 'For whoever comes next.',
  },
  chair: {
    name: 'Chair',
    of: 'the chair',
    cost: { wood: 1, cloth: 1 },
    size: [0.5, 0.5, 0.95],
    why: 'Somewhere to sit.',
  },
};
export const FITTINGS = { wedge: { wood: 1 }, lock: { metal: 2 }, bar: { wood: 4 }, brace: { metal: 4 } };
export const price = c =>
  Object.entries(c)
    .map(([k, n]) => `${n} ${GOODS[k]}`)
    .join(', ');
const total = c => Object.values(c).reduce((a, b) => a + b, 0),
  goods = o => Object.fromEntries(Object.keys(GOODS).map(k => [k, Math.max(0, Math.floor(+o?.[k] || 0))]));

export class Works {
  constructor(topology) {
    this.T = topology;
    this.clear();
  }
  clear() {
    this.rooms = new Map();
    this.held = new Map();
    this.pack = goods({ wood: 6, metal: 4, cloth: 3, wire: 2 });
    this.bed = null;
    this.n = (this.n ?? 0) + 1;
  }
  save() {
    return {
      rooms: [...this.rooms].filter(([, r]) => r.gone.length || r.put.length || Object.keys(r.doors).length),
      held: [...this.held],
      pack: this.pack,
      bed: this.bed && [this.bed.room, this.at(this.bed.room).put.indexOf(this.bed.thing)],
    };
  }
  load(s) {
    this.clear();
    if (!Array.isArray(s?.rooms)) return;
    for (const [id, r] of s.rooms)
      if (this.T.wardOf(id) >= 0 && r)
        this.rooms.set(id, {
          gone: r.gone ?? [],
          put: (r.put ?? []).filter(p => BUILD[p.k]),
          doors: r.doors ?? {},
          gain: r.gain,
        });
    this.held = new Map(s.held ?? []);
    this.pack = goods(s.pack);
    const b = s.bed,
      thing = b && this.at(b[0])?.put[b[1]];
    if (thing) this.bed = { room: b[0], thing, spot: thing.spot };
  }
  at(id) {
    return this.rooms.get(id);
  }
  touch(id) {
    this.n++;
    let r = this.rooms.get(id);
    if (!r) this.rooms.set(id, (r = { gone: [], put: [], doors: {} }));
    return r;
  }

  // ---- materials
  get carried() {
    return total(this.pack);
  }
  can(cost) {
    return Object.entries(cost).every(([k, n]) => this.pack[k] >= n);
  }
  pay(cost) {
    if (!this.can(cost)) return false;
    for (const k in cost) this.pack[k] -= cost[k];
    return true;
  }
  fits(get) {
    return this.carried + total(get) <= CARRY;
  }
  gain(get) {
    for (const k in get) this.pack[k] += get[k];
  }
  found(id, i) {
    return FOUND[(Math.imul((id % 65521) + 7, i * 40503 + 9973) >>> 9) % FOUND.length];
  }

  // ---- rooms. i: the thing's place among those the room came with.
  take(id, i, kind) {
    const get = kind === 'carton' ? this.found(id, i) : YIELDS[kind][1];
    if (!this.fits(get)) return null;
    this.touch(id).gone.push([i, kind]);
    this.gain(get);
    return get;
  }
  put(id, thing, spot) {
    if (!this.pay(BUILD[thing.k].cost)) return false;
    this.touch(id).put.push(thing);
    if (thing.k === 'bed') ((thing.spot = spot), (this.bed = { room: id, thing, spot }));
    return true;
  }
  pick(id, thing) {
    const r = this.touch(id);
    r.put.splice(r.put.indexOf(thing), 1);
    this.gain(BUILD[thing.k].cost);
    if (this.bed?.thing !== thing) return;
    this.bed = null;
    for (const [room, q] of this.rooms)
      for (const t of q.put) if (t.k === 'bed') this.bed = { room, thing: t, spot: t.spot };
  }
  // Everything that will go, out of the pack and into a crate, or back.
  stow(thing, inward) {
    this.n++;
    const s = (thing.store = goods(thing.store)),
      [a, b, room] = inward ? [this.pack, s, HOLDS - total(s)] : [s, this.pack, CARRY - this.carried];
    let left = room,
      n = 0;
    for (const k in GOODS) {
      const m = Math.max(0, Math.min(left, a[k]));
      a[k] -= m;
      b[k] += m;
      left -= m;
      n += m;
    }
    return n;
  }
  stored(thing) {
    return total(thing.store ?? {});
  }

  // ---- doors. What is fitted belongs to one side of a doorway, and works on both.
  side(id, i) {
    return this.rooms.get(id)?.doors[i] ?? {};
  }
  // What stands at a doorway, seen from this side of it.
  door(id, i, to) {
    const a = this.side(id, i),
      b = this.side(to.room, to.door);
    return {
      mine: a,
      theirs: b,
      barred: !!(a.bar || b.bar),
      locked: a.lock === 1 || b.lock === 1,
      wedged: !!(a.wedge || b.wedge),
      braced: this.held.has(`${id}:${i}`),
    };
  }
  #set(id, i, f) {
    const r = this.touch(id),
      d = (r.doors[i] ??= {});
    f(d);
    for (const k in d) if (!d[k]) delete d[k];
    if (!Object.keys(d).length) delete r.doors[i];
  }
  fit(id, i, what, on = 1) {
    if (!this.side(id, i)[what] && !this.pay(FITTINGS[what])) return false;
    this.#set(id, i, d => {
      d[what] = on;
    });
    return true;
  }
  // share: how much of it comes back whole.
  unfit(id, i, what, share = 1) {
    if (!this.side(id, i)[what]) return;
    this.#set(id, i, d => {
      delete d[what];
    });
    this.gain(Object.fromEntries(Object.entries(FITTINGS[what]).map(([k, n]) => [k, Math.floor(n * share)])));
  }
  // A braced doorway goes on leading where it leads now, whatever the others do.
  brace(id, i, to) {
    if (!this.pay(FITTINGS.brace)) return false;
    this.held.set(`${id}:${i}`, `${to.room}:${to.door}`);
    this.held.set(`${to.room}:${to.door}`, `${id}:${i}`);
    this.n++;
    return true;
  }
  unbrace(id, i) {
    const o = this.held.get(`${id}:${i}`);
    if (!o) return;
    this.held.delete(o);
    this.held.delete(`${id}:${i}`);
    this.gain(FITTINGS.brace);
    this.n++;
    for (const k of [o, `${id}:${i}`]) {
      const [r, d] = k.split(':').map(Number);
      if (this.side(r, d).wedge) this.unfit(r, d, 'wedge');
    }
  }

  // The building as it stands: the topology, with braced doors kept where they were. When a door's partner is held by
  // another, it goes to whoever that other one left behind, and so on; that always ends, and is the same from both ends.
  room(id, tide = 0) {
    const r = this.T.room(id, tide);
    if (!r || !this.held.size) return r;
    r.doors.forEach((to, i) => {
      if (!to.restless) return;
      const own = this.held.get(`${id}:${i}`);
      if (own) {
        const [room, door] = own.split(':').map(Number);
        r.doors[i] = { room, door, open: false, restless: false, braced: true };
        return;
      }
      let t = to;
      for (let k = 0; k < 64; k++) {
        const h = this.held.get(`${t.room}:${t.door}`);
        if (!h) break;
        const [a, b] = h.split(':').map(Number);
        t = this.T.door(a, b, tide);
      }
      r.doors[i] = t;
    });
    return r;
  }
  count() {
    let n = this.held.size / 2;
    for (const r of this.rooms.values())
      n += r.put.length + Object.values(r.doors).reduce((a, d) => a + Object.keys(d).length, 0);
    return n;
  }
}
