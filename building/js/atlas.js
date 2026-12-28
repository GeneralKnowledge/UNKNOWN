// What the explorer knows of the building, and nothing they do not. It is told what was seen and walked, and keeps
// the evidence: which doors exist, where they were found to lead, how sure that is, and where it stopped making
// sense. It never looks anything up in the topology.
export const SURE = ['Seen', 'Walked', 'Walked both ways', 'Confirmed'];
export const SURE_WHY = [
  'You know the door is there.',
  'You have been through it once.',
  'You have been through it in both directions.',
  'It still led there after the doors had a chance to change.',
];
const turn = (x, z, q) => (q === 0 ? [x, z] : q === 1 ? [z, -x] : q === 2 ? [-x, -z] : [-z, x]);
// Where a room lies if its door b meets door a of a room lying at P. A place is { x, y, z, q }, q in quarter turns.
export function beside(P, a, b) {
  const [x, z] = turn(a.x, a.z, P.q),
    q = (P.q + a.q + 2 - b.q + 8) % 4,
    [u, w] = turn(b.x, b.z, q);
  return { x: P.x + x - u, y: P.y + a.y - b.y, z: P.z + z - w, q };
}
export const placed = (P, x, z) => {
  const [a, b] = turn(x, z, P.q);
  return [a + P.x, b + P.z];
};

export class Atlas {
  // plan(id): the floor of a room, { rects, doors, size }, as someone standing in it would draw it.
  constructor(plan) {
    this.plan = plan;
    this.clear();
  }
  clear() {
    this.rooms = new Map();
    this.links = new Map();
    this.here = null;
    this.steps = { x: 0, y: 0, z: 0, q: 0 };
    this.folds = 0;
  }
  save() {
    return {
      rooms: [...this.rooms],
      links: [...this.links],
      here: this.here,
      steps: this.steps,
      folds: this.folds,
    };
  }
  load(s) {
    this.clear();
    if (!s?.rooms) return false;
    this.rooms = new Map(s.rooms);
    this.links = new Map(s.links);
    Object.assign(this, { here: s.here, steps: s.steps, folds: s.folds });
    return true;
  }
  key(id, i) {
    return id + ':' + i;
  }
  link(id, i) {
    return this.links.get(this.key(id, i));
  }

  start(id) {
    this.here = id;
    this.#enter(id, { x: 0, y: 0, z: 0, q: 0 });
    this.steps = { x: 0, y: 0, z: 0, q: 0 };
    this.rooms.get(id).steps = { ...this.steps };
  }
  #enter(id, at) {
    let r = this.rooms.get(id);
    if (r) {
      r.visits++;
      return r;
    }
    r = { at: this.#room(id, at), visits: 1, n: this.rooms.size + 1 };
    this.rooms.set(id, r);
    this.order = null;
    return r;
  }
  see(id, i) {
    const k = this.key(id, i);
    if (this.links.has(k)) return false;
    this.links.set(k, { sure: 0 });
    return true;
  }
  // Through door i of room a, out of door j of room b. tide: which arrangement of the doors this was.
  // Says what was odd about it, if anything.
  walk(a, i, b, j, tide) {
    const A = this.plan(a).doors[i],
      B = this.plan(b).doors[j];
    this.see(a, i);
    const L = this.link(a, i),
      said = {},
      old = L.to;
    const known = this.rooms.get(b),
      steps = beside(this.steps, A, B);
    this.see(b, j);
    const R = this.link(b, j);
    if (old && (old[0] !== b || old[1] !== j)) {
      said.moved = old[0];
      L.was = [...(L.was ?? []), old[0]].slice(-3);
      const o = this.links.get(this.key(...old));
      if (o?.to?.[0] === a && o.to[1] === i) {
        delete o.to;
        o.sure = 0;
        o.lost = true;
      }
      L.to = null;
    }
    if (R.to && (R.to[0] !== a || R.to[1] !== i)) {
      const o = this.links.get(this.key(...R.to));
      R.was = [...(R.was ?? []), R.to[0]].slice(-3);
      if (o?.to?.[0] === b && o.to[1] === j) {
        delete o.to;
        o.sure = 0;
        o.lost = true;
      }
      R.to = null;
    }
    if (!L.to) {
      Object.assign(L, { to: [b, j], sure: 1, tide, out: true });
      Object.assign(R, { to: [a, i], sure: 1, tide });
      delete L.lost;
      delete R.lost;
      said.fresh = true;
      if (known?.steps) {
        const s = known.steps,
          off = { x: steps.x - s.x, y: steps.y - s.y, z: steps.z - s.z, turn: (steps.q - s.q + 4) % 4 };
        if (Math.hypot(off.x, off.y, off.z) > 0.6 || off.turn) {
          said.fold = off;
          this.folds++;
          L.fold = R.fold = true;
        } else said.loop = true;
      }
    } else {
      L.out = true;
      const both = L.out && R.out;
      if (both) L.sure = R.sure = Math.max(L.sure, 2);
      if (both && tide !== L.tide) L.sure = R.sure = 3;
    }
    said.first = !known;
    this.steps = steps;
    const at = known ? null : beside(this.rooms.get(a).at, A, B);
    this.#enter(b, at).steps = { ...steps };
    this.here = b;
    return said;
  }

  // ---- the drawing. A new room goes where it ought to be. If something is already there, it goes to the nearest gap
  // and a line has to be drawn to it: that line is where the building stops being possible.
  box(id, at) {
    const s = this.plan(id).size,
      p = placed(at, s[0], s[2]),
      q = placed(at, s[1], s[3]);
    return [Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1])];
  }
  #room(id, at) {
    const hits = p => {
      const b = this.box(id, p);
      for (const [k, r] of this.rooms) {
        const c = this.box(k, r.at);
        if (b[0] < c[1] - 0.02 && b[1] > c[0] + 0.02 && b[2] < c[3] - 0.02 && b[3] > c[2] + 0.02) return true;
      }
      return false;
    };
    if (!hits(at)) return at;
    for (let r = 2; r < 400; r += 1.5)
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * 6.28319,
          p = { ...at, x: at.x + Math.cos(a) * r, z: at.z + Math.sin(a) * r, off: true };
        if (
          !hits(p) &&
          !hits({ ...p, x: p.x + 1.2 }) &&
          !hits({ ...p, x: p.x - 1.2 }) &&
          !hits({ ...p, z: p.z + 1.2 }) &&
          !hits({ ...p, z: p.z - 1.2 })
        )
          return p;
      }
    return at;
  }
  // Whether two ends of a link meet on the drawing.
  meets(id, i) {
    const L = this.link(id, i);
    if (!L?.to) return true;
    const a = this.plan(id).doors[i],
      b = this.plan(L.to[0]).doors[L.to[1]],
      p = placed(this.rooms.get(id).at, a.x, a.z),
      q = placed(this.rooms.get(L.to[0]).at, b.x, b.z);
    return Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.7;
  }

  // shut(id, i): set by whoever knows which doors no one gets through.
  // ---- finding the way, by doors already walked: the doors to take, one after another.
  route(from, to) {
    if (from === to) return [];
    const back = new Map([[from, null]]),
      q = [from];
    for (const id of q) {
      for (let i = 0, n = this.plan(id).doors.length; i < n; i++) {
        const L = this.link(id, i);
        if (!L?.to || this.shut?.(id, i) || back.has(L.to[0]) || !this.rooms.has(L.to[0])) continue;
        back.set(L.to[0], [id, i]);
        if (L.to[0] === to) {
          const way = [];
          for (let k = to; back.get(k); k = back.get(k)[0])
            way.unshift({ room: back.get(k)[0], door: back.get(k)[1] });
          return way;
        }
        q.push(L.to[0]);
      }
    }
    return null;
  }
  // The nearest known door nobody has been through.
  frontier(from) {
    let best = null;
    for (const [k, L] of this.links) {
      if (L.to) continue;
      const [id, i] = k.split(':').map(Number);
      if (!this.rooms.has(id)) continue;
      const w = this.route(from, id);
      if (w && (!best || w.length < best.way.length)) best = { room: id, door: i, way: w };
    }
    return best;
  }
  counts() {
    let doors = 0,
      walked = 0,
      sure = 0;
    const done = new Set();
    for (const [k, L] of this.links) {
      if (done.has(k)) continue;
      doors++;
      if (L.to) {
        walked++;
        done.add(this.key(...L.to));
        if (L.sure > 1) sure++;
      }
    }
    return { rooms: this.rooms.size, doors, walked, sure, folds: this.folds };
  }
}
