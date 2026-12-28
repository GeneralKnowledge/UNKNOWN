// The shape of the building: which door leads to which. Nothing here draws, saves or knows about players, so it
// can be asked about a hundred thousand rooms without a single one being built.
//
// Every room has a permanent number. 32 rooms make a ward and 2^40 wards make the building. A ward is worked out from its own number and the seed, never stored. Inside it, doors are
// joined at random after making sure every room can be reached. Six doors, the gates, leave it:
//   four to the wards beside it, so that the building hangs together,
//   one to somewhere in the same 16 by 16 block of wards, and one to anywhere at all.
// The last two use a scramble that can be undone: scramble the ward's number, flip the last bit, unscramble.
// Doing that twice gives the first ward back, so both ends of the door agree without either being looked up.
import { KINDS, WARDS } from './catalogue.js';

export const SPAN = 2 ** 20,
  ROOMS = 32,
  WARD_METRES = 100;
const mix = (a, b, c = 0, d = 0) => {
  let h =
    Math.imul(a | 0, 374761393) ^
    Math.imul(b | 0, 668265263) ^
    Math.imul(c | 0, 1442695041) ^
    Math.imul(d | 0, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return (h ^ (h >>> 16)) >>> 0;
};
export function dice(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
  f.of = l => l[Math.floor(f() * l.length)];
  f.shuffle = l => {
    for (let i = l.length - 1; i > 0; i--) {
      const j = Math.floor(f() * (i + 1));
      [l[i], l[j]] = [l[j], l[i]];
    }
    return l;
  };
  f.weigh = o => {
    let n = 0;
    for (const k in o) n += o[k];
    n *= f();
    for (const k in o) if ((n -= o[k]) < 0) return k;
    return Object.keys(o)[0];
  };
  return f;
}
// A scramble of numbers below 2^(2 * bits), and its undoing.
const feistel = (x, y, bits, key) => {
  const m = 2 ** bits - 1;
  for (let r = 0; r < 6; r++) [x, y] = [y, (x ^ mix(y, r, key, 71)) & m];
  return [x, y];
};
const lefiest = (x, y, bits, key) => {
  const m = 2 ** bits - 1;
  for (let r = 5; r >= 0; r--) [x, y] = [(y ^ mix(x, r, key, 71)) & m, x];
  return [x, y];
};
const partner = (x, y, bits, key) => {
  const [a, b] = feistel(x, y, bits, key);
  return lefiest(a, b ^ 1, bits, key);
};

const EAST = 0,
  WEST = 1,
  NORTH = 2,
  SOUTH = 3,
  NEAR = 4,
  FAR = 5,
  GATES = 6;
const letters = '0123456789ABCDEFGHJKMNPQRSTVWXYZ',
  word = n => {
    let s = '';
    for (let i = 0; i < 4; i++) {
      s = letters[n % 32] + s;
      n = Math.floor(n / 32);
    }
    return s;
  };

export class Topology {
  constructor(seed = 482910, { keep = 400 } = {}) {
    this.seed = seed;
    this.keep = keep;
    this.wards = new Map();
    this.made = 0;
    this.homeWard = (mix(seed, 1) % SPAN) * SPAN + (mix(seed, 2) % SPAN);
    this.home = this.homeWard * ROOMS;
  }
  wardOf(id) {
    return Math.floor(id / ROOMS);
  }
  address(id) {
    const w = this.wardOf(id);
    return { ward: `${word(Math.floor(w / SPAN))}-${word(w % SPAN)}`, room: (id % ROOMS) + 1 };
  }
  name(id) {
    const a = this.address(id);
    return `${a.ward}/${a.room}`;
  }
  // How far apart two rooms lie in the building's own numbering, in metres. It says nothing about the walk.
  apart(a, b) {
    const p = this.wardOf(a),
      q = this.wardOf(b),
      f = d => {
        d = Math.abs(d);
        return Math.min(d, SPAN - d);
      };
    return (
      Math.hypot(f(Math.floor(p / SPAN) - Math.floor(q / SPAN)), f((p % SPAN) - (q % SPAN))) * WARD_METRES
    );
  }

  // Where gate g of a ward comes out: [ward, gate].
  gate(w, g) {
    const x = Math.floor(w / SPAN),
      y = w % SPAN,
      at = (a, b) => ((a + SPAN) % SPAN) * SPAN + ((b + SPAN) % SPAN);
    if (g === EAST) return [at(x + 1, y), WEST];
    if (g === WEST) return [at(x - 1, y), EAST];
    if (g === NORTH) return [at(x, y + 1), SOUTH];
    if (g === SOUTH) return [at(x, y - 1), NORTH];
    if (g === NEAR) {
      const bx = x >> 4,
        by = y >> 4,
        [a, b] = partner(x & 15, y & 15, 4, mix(this.seed, bx, by, 5));
      return [at(bx * 16 + a, by * 16 + b), NEAR];
    }
    const [a, b] = partner(x, y, 20, mix(this.seed, 9));
    return [at(a, b), FAR];
  }
  ward(w) {
    let d = this.wards.get(w);
    if (d) {
      this.wards.delete(w);
      this.wards.set(w, d);
      return d;
    }
    d = this.#make(w);
    this.made++;
    this.wards.set(w, d);
    if (this.wards.size > this.keep) this.wards.delete(this.wards.keys().next().value);
    return d;
  }
  // tide: the restless doors change places when this number does.
  room(id, tide = 0) {
    const w = this.wardOf(id),
      d = this.ward(w),
      r = d.rooms[id - w * ROOMS];
    if (!r) return null;
    return {
      id,
      ward: w,
      kind: r.kind,
      theme: d.theme,
      seed: r.seed,
      oddity: r.oddity,
      doors: r.doors.map((_, i) => this.door(id, i, tide)),
    };
  }
  // Both ways, always: door(to.room, to.door) is the door you started from.
  door(id, i, tide = 0) {
    const w = this.wardOf(id),
      c = this.ward(w).rooms[id - w * ROOMS].doors[i];
    if (c.gate !== undefined) {
      const [w2, g2] = this.gate(w, c.gate),
        [r, k] = this.ward(w2).gates[g2];
      return { room: w2 * ROOMS + r, door: k, open: false, restless: false };
    }
    if (c.group) {
      const pair = [
          [1, 0, 3, 2],
          [2, 3, 0, 1],
          [3, 2, 1, 0],
        ][(tide + c.phase) % 3],
        [r, k] = c.group[pair[c.place]];
      return { room: w * ROOMS + r, door: k, open: false, restless: true };
    }
    return { room: w * ROOMS + c.to[0], door: c.to[1], open: c.open, restless: false };
  }

  #make(w) {
    const home = w === this.homeWard,
      r = dice(mix(this.seed, Math.floor(w / SPAN), w % SPAN, 3)),
      themes = Object.keys(WARDS);
    // Wards next to each other tend to be alike, so that there are regions to learn.
    const theme = home
        ? 'offices'
        : themes[
            mix(this.seed, Math.floor(w / SPAN) >> 1, (w % SPAN) >> 1, r() < 0.8 ? 17 : 18) % themes.length
          ],
      T = WARDS[theme],
      total = home ? ROOMS : r.int(24, ROOMS);
    const rooms = [],
      pieces = [];
    const add = (kind, n, oddity) => {
      const [lo, hi] = KINDS[kind].doors;
      n = Math.max(lo, Math.min(hi, n ?? r.int(lo, Math.min(hi, lo + 2))));
      rooms.push({
        kind,
        seed: mix(this.seed, w % 2 ** 31, rooms.length, 11 + Math.floor(w / 2 ** 31)),
        oddity,
        doors: Array(n).fill(null),
      });
      return rooms.length - 1;
    };
    const join = (a, i, b, j, open = false) => {
      rooms[a].doors[i] = { to: [b, j], open };
      rooms[b].doors[j] = { to: [a, i], open };
    };
    const piece = (...list) => {
      pieces.push(list);
      return list;
    };
    const free = list => list.flatMap(a => rooms[a].doors.flatMap((d, i) => (d ? [] : [[a, i]])));
    // The impossible places, put together before anything else.
    const odd = {
      loop: () => {
        const a = add('corridor', r.int(3, 4), 'loop');
        join(a, 0, a, 1, true);
        return piece(a);
      }, // walk to the end and come in at the start
      turns: (n = r() < 0.6 ? 3 : 5) => {
        const l = [];
        for (let k = 0; k < n; k++) l.push(add('corner', k === 0 || k === 2 ? 3 : 2, 'turns'));
        l.forEach((a, k) => join(a, 1, l[(k + 1) % n], 0, true));
        return piece(...l);
      }, // a square with the wrong number of corners
      falling: (n = r.int(2, 3)) => {
        const l = [];
        for (let k = 0; k < n; k++) l.push(add('stairs', 3, 'falling'));
        l.forEach((a, k) => join(a, 1, l[(k + 1) % n], 0, true));
        return piece(...l);
      }, // down, and down, and back where you were
      same: () => {
        const a = add(T.mix.office ? 'office' : 'junction', 4, 'same'),
          b = add('hall', 5, 'same');
        for (let k = 0; k < 3; k++) join(a, k, b, k);
        return piece(a, b);
      }, // every door, one hall
    };
    if (home) {
      piece(add('landing'));
      odd.loop();
      odd.falling(3);
      odd.turns(3);
      odd.same();
    } else {
      const l = r.shuffle(Object.keys(odd)),
        n = r() < 0.75 ? (r() < 0.35 ? 2 : 1) : 0;
      for (let k = 0; k < n; k++) odd[l[k]]();
    }
    while (rooms.length < total) piece(add(r.weigh(T.mix)));
    // Enough doors for a way to every room and the six gates, and an even number of them.
    const count = () => free(rooms.map((_, i) => i)).length,
      grow = () => {
        const l = rooms.filter(
          q => q.kind !== 'landing' && !q.oddity && q.doors.length < KINDS[q.kind].doors[1],
        );
        r.of(l).doors.push(null);
      };
    while (count() < 2 * (pieces.length - 1) + GATES + 4) grow();
    if (count() % 2) grow();
    const open = (a, b) =>
      ['corridor', 'corner', 'junction'].includes(rooms[a].kind) &&
      ['corridor', 'corner', 'junction', 'hall'].includes(rooms[b].kind) &&
      r() < 0.6;
    const link = ([a, i], [b, j]) => join(a, i, b, j, open(a, b) || open(b, a)),
      gates = [],
      setGate = (g, [a, i]) => {
        gates[g] = [a, i];
        rooms[a].doors[i] = { gate: g };
      };
    // Pieces with many doors first: each one joins what is already joined.
    const order = pieces
      .slice(1)
      .map(p => [p, free(p).length + r() * 0.9])
      .sort((a, b) => b[1] - a[1])
      .map(q => q[0]);
    let joined = [...pieces[0]];
    if (home) {
      setGate(FAR, [0, 2]);
      setGate(NEAR, [0, 3]);
      const l = order.filter(p => rooms[p[0]].oddity);
      [0, 1, 4, 5].forEach((i, k) => {
        link([0, i], r.of(free(l[k])));
        joined.push(...l[k]);
        order.splice(order.indexOf(l[k]), 1);
      });
    }
    for (const p of order) {
      const f = free(joined),
        q = r.of(f.filter(([a]) => rooms[a].kind === 'corridor' && r() < 0.6).concat(f));
      link(q, r.of(free(p)));
      joined.push(...p);
    }
    let left = r.shuffle(free(joined));
    for (let g = 0; g < GATES; g++)
      if (!gates[g]) {
        const used = new Set(gates.filter(Boolean).map(q => q[0])),
          k = Math.max(
            0,
            left.findIndex(q => !used.has(q[0])),
          );
        setGate(g, left.splice(k, 1)[0]);
      }
    const spare = [];
    while (left.length > 1) {
      const a = left.pop(),
        k = Math.max(
          0,
          left.findIndex(b => b[0] !== a[0]),
        ),
        b = left.splice(k, 1)[0];
      link(a, b);
      spare.push([a, b]);
    }
    // Two of the doors nothing depends on may be restless: four ends that change partners with the tide.
    const calm = spare.filter(([a]) => !rooms[a[0]].doors[a[1]].open);
    if (calm.length > 1 && (home || r() < 0.4)) {
      const group = [...calm[0], ...calm[1]],
        phase = r.int(0, 2);
      if (new Set(group.map(q => q[0])).size === 4)
        group.forEach(([a, i], place) => {
          rooms[a].doors[i] = { group, place, phase };
        });
    }
    return { theme, rooms, gates };
  }
}
// Everything within so many doors of a room.
export function reach(topology, from, { doors = Infinity, limit = Infinity, tide = 0 } = {}) {
  const at = new Map([[from, 0]]),
    q = [from];
  for (let k = 0; k < q.length && at.size < limit; k++) {
    const d = at.get(q[k]);
    if (d >= doors) continue;
    for (const e of topology.room(q[k], tide).doors)
      if (!at.has(e.room)) {
        at.set(e.room, d + 1);
        q.push(e.room);
      }
  }
  return at;
}
