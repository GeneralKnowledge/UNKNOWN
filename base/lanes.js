// Roads and paths across endless land: finding a way, the height each has been worn down or built up to, and asking quickly which is near.
// The easiest way from one place to another, going round hills: over a grid, then made smooth.
// H: heights at the (N + 1)^2 corners of squares CELL wide, from (X, Z).
export function route(H, N, CELL, X, Z, a, b) {
  const id = p => [
      Math.max(0, Math.min(N, Math.round((p.x - X) / CELL))),
      Math.max(0, Math.min(N, Math.round((p.z - Z) / CELL))),
    ],
    [ax, az] = id(a),
    [bx, bz] = id(b),
    W = N + 1,
    best = new Float64Array(W * W).fill(1e18),
    from = new Int32Array(W * W).fill(-1),
    done = new Uint8Array(W * W),
    open = [az * W + ax];
  best[open[0]] = 0;
  const end = bz * W + bx;
  while (open.length) {
    let k = 0;
    for (let q = 1; q < open.length; q++) if (best[open[q]] < best[open[k]]) k = q;
    const n = open.splice(k, 1)[0];
    if (n === end) break;
    if (done[n]) continue;
    done[n] = 1;
    const x = n % W,
      z = (n - x) / W;
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const u = x + dx,
          v = z + dz;
        if ((!dx && !dz) || u < 0 || v < 0 || u > N || v > N) continue;
        const m = v * W + u,
          l = Math.hypot(dx, dz) * CELL,
          s = Math.abs(H[m] - H[n]) / l,
          c = best[n] + l * (1 + 14 * s * s + 60 * Math.max(0, s - 0.35));
        if (c < best[m]) {
          best[m] = c;
          from[m] = n;
          open.push(m);
        }
      }
  }
  let l = [];
  for (let n = end; n >= 0; n = from[n]) l.unshift([X + (n % W) * CELL, Z + Math.floor(n / W) * CELL]);
  l[0] = [a.x, a.z];
  l[l.length - 1] = [b.x, b.z];
  if (l.length < 2)
    l = [
      [a.x, a.z],
      [b.x, b.z],
    ];
  for (let k = 0; k < 2; k++) {
    const o = [l[0]];
    for (let i = 0; i < l.length - 1; i++) {
      const p = l[i],
        q = l[i + 1];
      if (i) o.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25]);
      if (i < l.length - 2) o.push([p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]);
    }
    o.push(l.at(-1));
    l = o;
  }
  return l;
}
const TILE = 128,
  NONE = { pads: [], ways: [] };
export const far = { on: false }; // ground.js sets this while it asks for ground more than 2 km off, where no road could be made out: finding them all there took a tenth of a second at a time
// Roads as short pieces, with the height each has been worn down or built up to.
function graded(l, raw) {
  if (l.pieces) return l.pieces;
  const { way } = l,
    n = way.length,
    y = way.map(
      p =>
        (raw(...p) * 2 +
          raw(p[0] + 14, p[1]) +
          raw(p[0] - 14, p[1]) +
          raw(p[0], p[1] + 14) +
          raw(p[0], p[1] - 14)) /
        6,
    );
  y[0] = l.a.y ?? y[0];
  y[n - 1] = l.b.y ?? y[n - 1];
  for (let k = 0; k < 3; k++) for (let i = 1; i < n - 1; i++) y[i] = (y[i - 1] + 2 * y[i] + y[i + 1]) / 4;
  const P = (l.pieces = []);
  let u = 0;
  for (let i = 1; i < n; i++) {
    const [a, b] = [way[i - 1], way[i]],
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      q = Math.hypot(dx, dz) || 1;
    P.push({
      a,
      dx,
      dz,
      q,
      o: 1 / (q * q),
      y0: y[i - 1],
      dy: y[i] - y[i - 1],
      use: l.use,
      u,
      row: [a[0], a[1], b[0], b[1], 1.5 + 1.1 * l.use, 0.45 + 0.55 * l.use, u],
    });
    u += q;
  }
  return P;
}

export class Lanes {
  // near(x, z, r): the parts of the country near there, each { lines: [{ a, b, way, use }] }. raw(x, z): the land before anyone walked on it.
  // pads(country, x, z, r): the level places near there, in whatever form the game wants them back from at().
  constructor({ near, raw, pads = () => [], wide = 260 }) {
    Object.assign(this, { near, raw, pads, wide });
    this.tiles = new Map();
    this.x = this.z = 1e9;
    this.last = null;
  }
  tile(tx, tz) {
    const key = tx * 73856093 + tz,
      { tiles } = this;
    let t = tiles.get(key);
    if (t) return t;
    if (tiles.size > 9000) tiles.clear();
    const x = (tx + 0.5) * TILE,
      z = (tz + 0.5) * TILE,
      R = TILE * 0.71;
    t = { pads: [], ways: [] };
    for (const r of this.near(x, z, this.wide)) {
      t.pads.push(...this.pads(r, x, z, R));
      for (const l of r.lines)
        for (const p of graded(l, this.raw)) {
          const m = Math.max(0, Math.min(1, ((x - p.a[0]) * p.dx + (z - p.a[1]) * p.dz) * p.o));
          if (Math.hypot(p.a[0] + p.dx * m - x, p.a[1] + p.dz * m - z) < R + 24) t.ways.push(p);
        }
    }
    tiles.set(key, t);
    return t;
  }
  at(x, z) {
    if (far.on) return NONE;
    const tx = Math.floor(x / TILE),
      tz = Math.floor(z / TILE);
    if (tx !== this.x || tz !== this.z) {
      this.last = this.tile(tx, tz);
      this.x = tx;
      this.z = tz;
    }
    return this.last;
  }
  road(x, z) {
    let b = 99;
    for (const p of this.at(x, z).ways) {
      const m = Math.max(0, Math.min(1, ((x - p.a[0]) * p.dx + (z - p.a[1]) * p.dz) * p.o));
      b = Math.min(b, Math.hypot(x - p.a[0] - p.dx * m, z - p.a[1] - p.dz * m));
    }
    return b;
  }
  // Pieces of road near a place, as ways.js wants them. extra: yards and paths that come and go, each { x, z, trodden }.
  ways(x, z, r, extra = []) {
    const s = new Set();
    for (let i = Math.floor((x - r) / TILE); i <= Math.floor((x + r) / TILE); i++)
      for (let j = Math.floor((z - r) / TILE); j <= Math.floor((z + r) / TILE); j++)
        for (const p of this.tile(i, j).ways) s.add(p);
    const l = [...s].map(p => p.row);
    for (const h of extra) if (Math.hypot(h.x - x, h.z - z) < r + 60) l.push(...h.trodden);
    return l;
  }
}
