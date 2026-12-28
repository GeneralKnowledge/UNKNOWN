// Draws up a room as flat faces: floors and walls from a few rectangles, furniture from boxes and tubes.
// Pure sums, no drawing: the same faces are lit by bake.js, drawn by indoors.js and walked into by walker.js.
// Everything stays square to the room, so anything can be turned by quarters but not by less.
export const DOOR = { w: 1.5, h: 2.35, deep: 0.15 }; // the opening, and how far inside the wall it is crossed

const planes = (a, b) => [
  [1, 0, 0, b[0]],
  [-1, 0, 0, -a[0]],
  [0, 1, 0, b[1]],
  [0, -1, 0, -a[1]],
  [0, 0, 1, b[2]],
  [0, 0, -1, -a[2]],
];
const WALL = 0.3,
  SIDES = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ]; // which way is out, by quarter: +z, +x, -z, -x

export class Draft {
  constructor(r) {
    this.r = r;
    this.quads = [];
    this.solids = [];
    this.blocks = [];
    this.lights = [];
    this.zones = [];
    this.doors = [];
    this.taken = [];
    this.edges = [];
    this.items = [];
    this.T = { x: 0, y: 0, z: 0, q: 0 };
  }

  // ---- the shell. A later zone cuts into an earlier one. floor and ceil are styles; wall is a list of bands [{ to: height, ...style }].
  zone(x0, x1, z0, z1, y0, y1, o) {
    this.zones.push({ x0, x1, z0, z1, y0, y1, ...o });
    return this;
  }
  // A doorway in the wall at (x, z), leading out by quarter q. y is the floor there.
  door(x, z, q, y = 0) {
    const [nx, nz] = SIDES[q];
    this.doors.push({ x: x + nx * DOOR.deep, y, z: z + nz * DOOR.deep, q, yaw: (q * Math.PI) / 2 });
    this.keep(x - nx * 0.95, z - nz * 0.95, nx ? 1.9 : 2.0, nz ? 1.9 : 2.0);
  }
  keep(x, z, w, d) {
    this.taken.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2]);
  }
  // Picks n doorways: the fixed ones first, then from the pool, never two too close together.
  choose(n, fixed, pool) {
    for (const s of fixed.slice(0, n)) this.door(...s);
    const l = this.r.shuffle([...pool]),
      far = (s, gap) =>
        this.doors.every(e => Math.abs(e.y - (s[3] ?? 0)) > 2.6 || Math.hypot(e.x - s[0], e.z - s[1]) > gap);
    for (const gap of [4.5, 3, 2.2])
      for (let i = 0; i < l.length && this.doors.length < n; i++)
        if (l[i] && far(l[i], gap)) {
          this.door(...l[i]);
          l[i] = null;
        }
    if (this.doors.length < n) throw new Error(`no wall for door ${this.doors.length + 1} of ${n}`);
  }
  // Places for doorways every so often along the four walls of a rectangle.
  around(x0, x1, z0, z1, y = 0, step = 2.6) {
    const l = [],
      run = (a, b, f) => {
        const m = Math.floor((b - a - 2.6) / step);
        for (let i = 0; i <= m; i++) l.push(f((a + b) / 2 + (i - m / 2) * step));
      };
    run(x0, x1, t => [t, z1, 0, y]);
    run(z0, z1, t => [x1, t, 1, y]);
    run(x0, x1, t => [t, z0, 2, y]);
    run(z0, z1, t => [x0, t, 3, y]);
    return l;
  }

  // ---- furniture
  at(x, y, z, q, f) {
    const was = this.T;
    this.T = { x, y, z, q };
    f(this);
    this.T = was;
    return this;
  } // q: quarter turns; its front, +z, then faces the way SIDES says
  #turn(x, z) {
    const { q } = this.T;
    return q === 0 ? [x, z] : q === 1 ? [z, -x] : q === 2 ? [-x, -z] : [-z, x];
  }
  point(x, y, z) {
    const [a, b] = this.#turn(x, z);
    return [a + this.T.x, y + this.T.y, b + this.T.z];
  }
  // style: { m: texture, c: colour, s: texture size, e: glow }. skip: faces left out, of 'x X y Y z Z' (small is the low side).
  box(x0, x1, y0, y1, z0, z1, style, { solid = true, skip = '', shade = true, top } = {}) {
    const a = this.point(x0, y0, z0),
      b = this.point(x1, y1, z1),
      lo = a.map((v, i) => Math.min(v, b[i])),
      hi = a.map((v, i) => Math.max(v, b[i])),
      [X, Y, Z] = lo,
      w = hi[0] - X,
      h = hi[1] - Y,
      d = hi[2] - Z;
    const F = {
      x: [
        [X, Y, Z],
        [0, 0, d],
        [0, h, 0],
        [-1, 0, 0],
      ],
      X: [
        [hi[0], Y, Z],
        [0, 0, d],
        [0, h, 0],
        [1, 0, 0],
      ],
      y: [
        [X, Y, Z],
        [w, 0, 0],
        [0, 0, d],
        [0, -1, 0],
      ],
      Y: [
        [X, hi[1], Z],
        [w, 0, 0],
        [0, 0, d],
        [0, 1, 0],
      ],
      z: [
        [X, Y, Z],
        [w, 0, 0],
        [0, h, 0],
        [0, 0, -1],
      ],
      Z: [
        [X, Y, hi[2]],
        [w, 0, 0],
        [0, h, 0],
        [0, 0, 1],
      ],
    };
    const side = { X: [1, 0], x: [-1, 0], Z: [0, 1], z: [0, -1] },
      gone = [...skip].map(k => {
        if (!side[k]) return k;
        const [a, b] = this.#turn(...side[k]);
        return a > 0 ? 'X' : a < 0 ? 'x' : b > 0 ? 'Z' : 'z';
      }); // skip is said as the thing stands, so it turns with it
    for (const k in F) if (!gone.includes(k)) this.face(...F[k], k === 'Y' && top ? top : style);
    if (solid) this.solids.push({ lo, hi, planes: planes(lo, hi) });
    if (shade && !style.e) this.blocks.push(...lo, ...hi);
    return this;
  }
  face(o, u, v, n, style) {
    const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (c[0] * n[0] + c[1] * n[1] + c[2] * n[2] < 0) [u, v] = [v, u];
    this.quads.push({ o, u, v, n, ...style });
  }
  // A face with pieces cut out of it. The whole of it is lit as one, so no edge shows where it was cut; only the pieces,
  // [a0, a1, b0, b1] as shares of u and v, are drawn.
  cut(o, u, v, n, style, pieces) {
    if (pieces.length === 1 && pieces[0].join() === '0,1,0,1') return this.face(o, u, v, n, style);
    this.face(o, u, v, n, style);
    const q = this.quads.at(-1),
      swap = q.u !== u;
    q.hidden = true;
    for (const p of pieces) {
      const [a0, a1, b0, b1] = swap ? [p[2], p[3], p[0], p[1]] : p;
      this.quads.push({
        ...style,
        o: q.o.map((k, i) => k + q.u[i] * a0 + q.v[i] * b0),
        u: q.u.map(k => k * (a1 - a0)),
        v: q.v.map(k => k * (b1 - b0)),
        n: q.n,
        of: q,
        part: [a0, a1, b0, b1],
      });
    }
  }
  // A round thing along one axis, from (x, y, z) for a length l: axis 'x', 'y' or 'z'.
  tube(axis, x, y, z, l, r, style, { n = 10, solid = false, caps = true } = {}) {
    const P = (a, t) => {
      const c = Math.cos(a) * r,
        s = Math.sin(a) * r,
        p =
          axis === 'y' ? [x + c, y + t, z + s] : axis === 'x' ? [x + t, y + c, z + s] : [x + c, y + s, z + t];
      return this.point(...p);
    };
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28319,
        b = ((i + 1) / n) * 6.28319,
        o = P(a, 0),
        p = P(b, 0),
        q = P(a, l),
        m = P((a + b) / 2, l / 2),
        c = this.point(
          ...(axis === 'y' ? [x, y + l / 2, z] : axis === 'x' ? [x + l / 2, y, z] : [x, y, z + l / 2]),
        ),
        nn = m.map((v, k) => v - c[k]),
        L = Math.hypot(...nn);
      this.face(
        o,
        p.map((v, k) => v - o[k]),
        q.map((v, k) => v - o[k]),
        nn.map(v => v / L),
        { ...style, round: true },
      );
    }
    const k = r * 0.68,
      c0 = axis === 'y' ? [x - k, y, z - k] : axis === 'x' ? [x, y - k, z - k] : [x - k, y - k, z],
      c1 =
        axis === 'y' ? [x + k, y + l, z + k] : axis === 'x' ? [x + l, y + k, z + k] : [x + k, y + k, z + l],
      a = this.point(...c0),
      b = this.point(...c1),
      lo = a.map((v, i) => Math.min(v, b[i])),
      hi = a.map((v, i) => Math.max(v, b[i]));
    this.blocks.push(...lo, ...hi);
    if (solid) {
      const s = r * 0.25;
      const L = [lo[0] - (axis === 'x' ? 0 : s), lo[1], lo[2] - (axis === 'z' ? 0 : s)],
        H = [hi[0] + (axis === 'x' ? 0 : s), hi[1], hi[2] + (axis === 'z' ? 0 : s)];
      this.solids.push({ lo: L, hi: H, planes: planes(L, H) });
    }
    if (caps && axis === 'y') {
      const e = k * 1.02;
      const p = this.point(x - e, y + l, z - e),
        q = this.point(x + e, y + l, z + e);
      this.face(
        [Math.min(p[0], q[0]), p[1], Math.min(p[2], q[2])],
        [2 * e, 0, 0],
        [0, 0, 2 * e],
        [0, 1, 0],
        style,
      );
    }
    return this;
  }
  // Everything f draws is one thing, which can be told apart from the rest and taken out again whole: { k: what it is, lo, hi: the space it fills,
  // from, to: which faces, solids, blocks and lights are its own }. A thing inside another is part of that one.
  item(k, f, more) {
    if (this.inside) return f(this);
    const lists = [this.quads, this.solids, this.blocks, this.lights],
      from = lists.map(l => l.length);
    this.inside = true;
    f(this);
    this.inside = false;
    const lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    for (let i = from[0]; i < this.quads.length; i++) {
      const q = this.quads[i];
      for (let c = 0; c < 4; c++)
        for (let j = 0; j < 3; j++) {
          const v = q.o[j] + (c & 1 ? q.u[j] : 0) + (c & 2 ? q.v[j] : 0);
          lo[j] = Math.min(lo[j], v);
          hi[j] = Math.max(hi[j], v);
        }
    }
    this.items.push({ k, lo, hi, from, to: lists.map(l => l.length), ...more });
  }
  // Takes things out again, by their place in items. The others keep theirs. Before finish.
  without(which) {
    const lists = [this.quads, this.solids, this.blocks, this.lights];
    for (const i of which) {
      const it = this.items[i];
      if (!it || it.gone) continue;
      it.gone = true;
      const n = it.to.map((v, j) => v - it.from[j]);
      lists.forEach((l, j) => l.splice(it.from[j], n[j]));
      for (const o of this.items)
        if (o.from[0] >= it.to[0] && o !== it) {
          o.from = o.from.map((v, j) => v - n[j]);
          o.to = o.to.map((v, j) => v - n[j]);
        }
      it.to = [...it.from];
    }
  }
  // Something that shines. half: how far it reaches each way; n: the way it faces, or null for every way.
  light(x, y, z, half, n, rgb) {
    const c = this.point(x, y, z),
      [a, b] = this.#turn(half[0], half[2]);
    this.lights.push({ c, h: [Math.abs(a), half[1], Math.abs(b)], n, rgb });
    return this;
  }
  // Whether a rectangle is free of doorways and other furniture; takes it if so.
  fits(x0, x1, z0, z1, gap = 0) {
    if (this.taken.some(t => x0 - gap < t[1] && x1 + gap > t[0] && z0 - gap < t[3] && z1 + gap > t[2]))
      return false;
    this.taken.push([x0, x1, z0, z1]);
    return true;
  }
  // Stands something w wide and d deep against a wall of zone e, facing in. f draws it with its back at z = 0, its front towards +z.
  against(e, w, d, f, gap = 0.1, tries = 14) {
    for (let k = 0; k < tries; k++) {
      const q = this.r.int(0, 3),
        along = q % 2 ? [e.z0, e.z1] : [e.x0, e.x1];
      if (along[1] - along[0] < w + 0.1) continue;
      const t = along[0] + w / 2 + 0.03 + this.r() * (along[1] - along[0] - w - 0.06);
      const x = q === 1 ? e.x0 : q === 3 ? e.x1 : t,
        z = q === 0 ? e.z0 : q === 2 ? e.z1 : t,
        R =
          q === 0
            ? [t - w / 2, t + w / 2, z, z + d]
            : q === 2
              ? [t - w / 2, t + w / 2, z - d, z]
              : q === 1
                ? [x, x + d, t - w / 2, t + w / 2]
                : [x - d, x, t - w / 2, t + w / 2];
      if (this.fits(...R, gap)) {
        this.at(x, e.y0, z, q, f);
        return true;
      }
    }
    return false;
  }

  // ---- once everything is in
  finish({ frame, sill }) {
    this.shell = this.solids.length; // from here on they are walls and floors
    for (const z of this.zones)
      for (const k of ['x0', 'x1', 'z0', 'z1']) z[k] = Math.round(z[k] * 1000) / 1000; // or rounding leaves hair-thin gaps between them
    const X = [...new Set(this.zones.flatMap(z => [z.x0, z.x1]))].sort((a, b) => a - b),
      Z = [...new Set(this.zones.flatMap(z => [z.z0, z.z1]))].sort((a, b) => a - b);
    const cell = (i, j) => {
      if (i < 0 || j < 0 || i >= X.length - 1 || j >= Z.length - 1) return null;
      const x = (X[i] + X[i + 1]) / 2,
        z = (Z[j] + Z[j + 1]) / 2;
      for (let k = this.zones.length - 1; k >= 0; k--) {
        const e = this.zones[k];
        if (x > e.x0 && x < e.x1 && z > e.z0 && z < e.z1) return e.y1 > e.y0 ? e : null;
      }
      return null;
    };
    const slab = (lo, hi, block = true) => {
      this.solids.push({ lo, hi, planes: planes(lo, hi) });
      if (block) this.blocks.push(...lo, ...hi);
    };
    // Floors and ceilings: all that lie at one height and look alike are lit as one.
    const flats = new Map(),
      flat = (y, up, style, r) => {
        const k = `${y},${up},${style.m},${style.c}`;
        (flats.get(k) ?? flats.set(k, { y, up, style, l: [] }).get(k)).l.push(r);
      };
    const deep = Math.min(...this.zones.map(z => z.y0)) - 1.2; // each floor is solid down to the lowest, or one could walk in under a higher one
    for (let j = 0; j < Z.length - 1; j++)
      for (let i = 0; i < X.length - 1; i++) {
        const e = cell(i, j);
        if (!e) continue;
        let k = i;
        while (cell(k + 1, j) === e) k++;
        const x = X[i],
          z = Z[j],
          w = X[k + 1] - x,
          d = Z[j + 1] - z;
        flat(e.y0, 1, e.floor, [x, x + w, z, z + d]);
        flat(e.y1, -1, e.ceil, [x, x + w, z, z + d]);
        slab([x, deep, z], [x + w, e.y0, z + d]);
        slab([x, e.y1, z], [x + w, e.y1 + 0.2, z + d]);
        i = k;
      }
    for (const { y, up, style, l } of flats.values()) {
      const x0 = Math.min(...l.map(r => r[0])),
        x1 = Math.max(...l.map(r => r[1])),
        z0 = Math.min(...l.map(r => r[2])),
        z1 = Math.max(...l.map(r => r[3])),
        W = x1 - x0,
        D = z1 - z0;
      this.cut(
        [x0, y, z0],
        [W, 0, 0],
        [0, 0, D],
        [0, up, 0],
        style,
        l.map(r => [(r[0] - x0) / W, (r[1] - x0) / W, (r[2] - z0) / D, (r[3] - z0) / D]),
      );
    }
    // Walls wherever two neighbours differ.
    const wall = (axis, at, s0, s1, sign, e, y0, y1, outer, part = 'all') => {
      // facing sign along axis, seen from zone e
      if (outer && part !== 'faces') this.edges.push(axis === 0 ? [at, s0, at, s1] : [s0, at, s1, at]);
      const holes = outer
        ? this.doors
            .filter(
              d =>
                (axis === 0 ? d.q % 2 === 1 : d.q % 2 === 0) &&
                Math.abs((axis === 0 ? d.x : d.z) - at) < 0.2 &&
                (axis === 0 ? (d.q === 1) === sign < 0 : (d.q === 0) === sign < 0) &&
                (axis === 0 ? d.z : d.x) > s0 &&
                (axis === 0 ? d.z : d.x) < s1,
            )
            .map(d => [
              (axis === 0 ? d.z : d.x) - DOOR.w / 2,
              (axis === 0 ? d.z : d.x) + DOOR.w / 2,
              d.y,
              d.y + DOOR.h,
            ])
        : [];
      const L = s1 - s0,
        open = holes.sort((a, b) => a[0] - b[0]);
      if (part !== 'solid') {
        let y = y0;
        for (const band of e.wall) {
          const t = Math.min(y1, (e.base ?? e.y0) + band.to);
          if (t <= y + 1e-4) continue;
          const H = t - y,
            bits = [];
          let s = s0;
          const bit = (a, b, lo, hi) => {
            lo = Math.max(lo, y);
            hi = Math.min(hi, t);
            if (b - a > 1e-4 && hi - lo > 1e-4)
              bits.push([(a - s0) / L, (b - s0) / L, (lo - y) / H, (hi - y) / H]);
          };
          for (const h of open) {
            bit(s, h[0], y, t);
            bit(h[0], h[1], y, h[2]);
            bit(h[0], h[1], h[3], t);
            s = h[1];
          }
          bit(s, s1, y, t);
          if (bits.length)
            this.cut(
              axis === 0 ? [at, y, s0] : [s0, y, at],
              axis === 0 ? [0, 0, L] : [L, 0, 0],
              [0, H, 0],
              axis === 0 ? [sign, 0, 0] : [0, 0, sign],
              band,
              bits,
            );
          y = t;
          if (y >= y1 - 1e-4) break;
        }
      }
      const block = (a, b, lo, hi) => {
        if (part === 'faces' || b - a < 1e-4 || hi - lo < 1e-4) return;
        const p = at,
          q = at - sign * WALL;
        slab(
          axis === 0 ? [Math.min(p, q), lo, a] : [a, lo, Math.min(p, q)],
          axis === 0 ? [Math.max(p, q), hi, b] : [b, hi, Math.max(p, q)],
        );
      };
      if (!outer) return;
      let s = s0;
      for (const h of open) {
        block(s, h[0], y0, y1);
        block(h[0], h[1], h[3], y1);
        block(h[0], h[1], y0 - 1, h[2]);
        s = h[1];
      }
      block(s, s1, y0, y1);
    };
    const line = (axis, A, B, get) => {
      for (let i = 0; i < A.length; i++)
        for (let j = 0; j < B.length - 1; j++) {
          const L = get(i - 1, j),
            R = get(i, j);
          if (L === R) continue;
          let k = j;
          while (k + 1 < B.length - 1 && get(i - 1, k + 1) === L && get(i, k + 1) === R) k++;
          const s0 = B[j],
            s1 = B[k + 1];
          if (!L) wall(axis, A[i], s0, s1, 1, R, R.y0, R.y1, true, R.run ? 'solid' : 'all');
          else if (!R) wall(axis, A[i], s0, s1, -1, L, L.y0, L.y1, true, L.run ? 'solid' : 'all');
          else {
            if (L.y0 < R.y0) wall(axis, A[i], s0, s1, -1, { ...R, wall: R.riser ?? R.wall }, L.y0, R.y0);
            if (R.y0 < L.y0) wall(axis, A[i], s0, s1, 1, { ...L, wall: L.riser ?? L.wall }, R.y0, L.y0);
            if (L.y1 > R.y1) wall(axis, A[i], s0, s1, -1, L, R.y1, L.y1);
            if (R.y1 > L.y1) wall(axis, A[i], s0, s1, 1, R, L.y1, R.y1);
          }
          j = k;
        }
    };
    // Beside a flight of steps the wall is one face, down to the lowest step, and the steps hide the rest of it.
    const flight = (axis, A, B, get) => {
      for (let i = 0; i < A.length; i++)
        for (const sign of [1, -1])
          for (let j = 0; j < B.length - 1; j++) {
            const e = k => {
                const a = get(i - 1, k),
                  b = get(i, k);
                return sign > 0 ? (!a && b?.run ? b : null) : !b && a?.run ? a : null;
              },
              f = e(j);
            if (!f) continue;
            let k = j,
              low = f.y0;
            while (k + 1 < B.length - 1 && e(k + 1)?.run === f.run) low = Math.min(low, e(++k).y0);
            wall(axis, A[i], B[j], B[k + 1], sign, f, low, f.y1, true, 'faces');
            j = k;
          }
    };
    flight(0, X, Z, (i, j) => cell(i, j));
    flight(2, Z, X, (j, i) => cell(i, j));
    line(0, X, Z, (i, j) => cell(i, j));
    line(2, Z, X, (j, i) => cell(i, j));
    // The doorways: a lining, a frame round the inside, and solid ground a little past the crossing.
    for (const d of this.doors)
      this.at(d.x, d.y, d.z, d.q, () => {
        const w = DOOR.w / 2,
          h = DOOR.h,
          t = DOOR.deep,
          F = (o, u, v, n, s) => {
            const a = this.point(...o),
              T = this.T;
            this.T = { x: 0, y: 0, z: 0, q: T.q };
            const U = this.point(...u),
              V = this.point(...v),
              N = this.point(...n);
            this.T = T;
            this.face(a, U, V, N, s);
          };
        F([-w, 0, -t], [0, 0, t], [0, h, 0], [1, 0, 0], frame);
        F([w, 0, -t], [0, 0, t], [0, h, 0], [-1, 0, 0], frame);
        F([-w, h, -t], [2 * w, 0, 0], [0, 0, t], [0, -1, 0], frame);
        F([-w, 0.004, -t], [2 * w, 0, 0], [0, 0, t], [0, 1, 0], sill);
        for (const s of [-1, 1]) {
          this.box(s < 0 ? -w - 0.1 : w, s < 0 ? -w : w + 0.1, 0, h, -t - 0.035, -t, frame, {
            solid: false,
            shade: false,
            skip: 'yYZ',
          });
          this.#ghost(s < 0 ? -w - 0.3 : w, s < 0 ? -w : w + 0.3, -0.2, h + 0.2, -t, 0.8);
        }
        this.box(-w - 0.1, w + 0.1, h, h + 0.1, -t - 0.035, -t, frame, {
          solid: false,
          shade: false,
          skip: 'Z',
        });
        this.#ghost(-w - 0.3, w + 0.3, -1.2, 0, -t - 0.01, 0.8);
      });
    return this;
  }
  // Something to bump into that is not seen.
  wallOff(lo, hi) {
    this.solids.push({ lo, hi, planes: planes(lo, hi) });
  }
  #ghost(x0, x1, y0, y1, z0, z1) {
    const a = this.point(x0, y0, z0),
      b = this.point(x1, y1, z1),
      lo = a.map((v, i) => Math.min(v, b[i])),
      hi = a.map((v, i) => Math.max(v, b[i]));
    this.solids.push({ lo, hi, planes: planes(lo, hi) });
  }
}
