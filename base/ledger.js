// What a world never forgets. Squares of country are put away and grown again from their seed (realms.js), crowds are worked out afresh every
// hour; whatever has really been changed is written here, once, as plain data, and is laid over the land again whenever anybody comes back.
//   store: an object the game saves with everything else. Everything in here lives in it:
//   deeds  what happened: { id, day, kind, x, z, by, to, w, ... }. by, to: 'you', or whatever a game calls its people and powers.
//          w is how much it matters: 0 gone in a season, 1 in two years, 2 in ten, 3 never.
//   felled trees that were cut, by square: { "i,j": { "x,z": [day, years until it is whole again, by] } }
//   made   what was built, and whose it is: { id: { id, kind, x, z, yaw, by, owner, lives, done, day, harm, ... } }
//   lands  what a square of country is to remember when it is grown again: { key: whatever realms.js was given }
import { YEAR } from './world.js';
const C = 96,
  cell = (x, z) => Math.floor(x / C) + ',' + Math.floor(z / C),
  spot = (x, z) => x.toFixed(1) + ',' + z.toFixed(1),
  KEEP = [0.25, 2, 10, Infinity];
export class Ledger {
  constructor(store = {}) {
    this.take(store);
  }
  take(store) {
    this.s = store;
    store.next ??= 1;
    store.deeds ??= [];
    store.felled ??= {};
    store.made ??= {};
    store.lands ??= {};
    this.changed = 1;
    return this;
  }
  get empty() {
    const { s } = this;
    return s.next === 1;
  }

  // ---- what happened
  note(kind, day, x, z, o = {}) {
    const { s } = this,
      e = { id: s.next++, day, kind, x: Math.round(x), z: Math.round(z), w: 1, ...o };
    s.deeds.push(e);
    if (s.deeds.length > 700) this.#thin(day);
    this.onNote?.(e);
    return e;
  }
  // The small and the old go first, so that a long life does not make a long save. What is marked 3 stays, up to a few hundred of them.
  #thin(day) {
    const { s } = this;
    s.deeds = s.deeds.filter(e => day - e.day < YEAR * KEEP[e.w]);
    while (s.deeds.length > 600) {
      let at = 0,
        least = 9;
      for (let i = 0; i < 300; i++)
        if (s.deeds[i].w < least) {
          least = s.deeds[i].w;
          at = i;
        }
      s.deeds.splice(at, 1);
    }
  }
  // Newest first. test: { kind (or a list of them), by, to, since, x, z, r }
  deeds({ kind, by, to, since = -Infinity, x, z, r } = {}, most = 20) {
    const l = [],
      K = kind && [].concat(kind);
    for (let i = this.s.deeds.length; i-- && l.length < most;) {
      const e = this.s.deeds[i];
      if (
        e.day >= since &&
        (!K || K.includes(e.kind)) &&
        (by === undefined || e.by === by) &&
        (to === undefined || e.to === to) &&
        (r === undefined || Math.hypot(e.x - x, e.z - z) < r)
      )
        l.push(e);
    }
    return l;
  }

  // ---- trees
  fell(x, z, day, years, by = 'you') {
    (this.s.felled[cell(x, z)] ??= {})[spot(x, z)] = [Math.round(day * 10) / 10, years, by];
    this.changed++;
  }
  // How much of a tree stands where one was: 1 whole, 0 nothing but the stump. Before a tenth of the time has gone by nothing shows.
  stands(x, z, day) {
    const e = this.s.felled[cell(x, z)]?.[spot(x, z)];
    if (!e) return 1;
    const k = (day - e[0]) / (e[1] * YEAR);
    return k >= 1 ? 1 : k < 0.1 ? 0 : 0.1 + 0.9 * k;
  }
  stumps(x, z, r, day) {
    const l = [];
    for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++)
      for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) {
        const c = this.s.felled[i + ',' + j];
        if (c)
          for (const k in c) {
            const [a, b] = k.split(',').map(Number),
              e = c[k];
            if (day - e[0] > e[1] * YEAR) {
              delete c[k];
              continue;
            }
            if (Math.hypot(a - x, b - z) < r)
              l.push({ x: a, z: b, day: e[0], old: (day - e[0]) / (e[1] * YEAR), by: e[2] });
          }
      }
    return l;
  }

  // ---- what was built. done: 0 only a plan, 1 finished. lives: who has moved in. harm: 0 whole, 1 a ruin.
  make(o) {
    const id = 'b' + this.s.next++;
    this.changed++;
    return (this.s.made[id] = { id, done: 0, harm: 0, owner: o.by, lives: [], ...o });
  }
  raze(id) {
    delete this.s.made[id];
    this.changed++;
  }
  touch() {
    this.changed++;
  }
  made(x, z, r, kind) {
    return Object.values(this.s.made).filter(
      o => (!kind || o.kind === kind) && Math.hypot(o.x - x, o.z - z) < r,
    );
  }

  // ---- squares that are put away
  land(key, o) {
    if (o === undefined) return this.s.lands[key];
    this.s.lands[key] = o;
  }
}
