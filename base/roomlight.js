// Light worked out once for a room, then only looked up: which lamps each spot can see, how open it is to the
// room around it, and what light comes back off the walls and floor, with their colour. The room is made into
// coarse cells first, so the work depends on its size in cells and not on how much stands in it.
// Runs as a worker, so it imports nothing; light() can also be called directly. For rooms of any shape made with
// blocks.js. Rooms with flat upright walls can have finer light from a map of each wall.

// The colour each kind of stone gives back, in the order of the kinds in blocks.js.
const GIVES = [
  [0.5, 0.37, 0.24],
  [0.14, 0.13, 0.13],
  [0, 0, 0],
  [0.22, 0.37, 0.3],
  [0.44, 0.3, 0.2],
  [0.46, 0.36, 0.19],
  [0.62, 0.44, 0.25],
  [0.24, 0.22, 0.21],
];
const CELLS = 26000,
  FINE = 2; // light is kept in at most this many cells; walls are twice as fine

// Directions spread evenly over a ball.
const ball = n =>
  Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n,
      r = Math.sqrt(1 - y * y),
      a = i * 2.399963;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });

// solids: [{ solids, at: [x, y, z], yaw }], all seen from the room's own corner. lamps: [{ at, c, r }], the same way round.
// Gives two blocks of bytes, N cells each way, four numbers a cell. lit: how much of each lamp is seen.
// back: light off the walls, as a square root of its share of top, then openness.
export function light({ things, lamps, lo, hi, rays = 32 }) {
  const span = hi.map((v, i) => v - lo[i]),
    cell = Math.max(0.16, Math.cbrt((span[0] * span[1] * span[2]) / CELLS)),
    N = span.map(v => Math.max(2, Math.ceil(v / cell))),
    step = span.map((v, i) => v / N[i]);
  const [nx, ny, nz] = N,
    count = nx * ny * nz,
    fx = nx * FINE,
    fy = ny * FINE,
    fz = nz * FINE,
    fs = step.map(v => v / FINE),
    full = new Uint8Array(fx * fy * fz); // 0 is air, else the kind of stone + 1

  for (const t of things) {
    const c = Math.cos(t.yaw ?? 0),
      s = Math.sin(t.yaw ?? 0),
      [ox, oy, oz] = t.at ?? [0, 0, 0];
    for (const q of t.solids) {
      const a = [1e9, 1e9, 1e9],
        b = [-1e9, -1e9, -1e9]; // the box round it, once turned
      for (let i = 0; i < 8; i++) {
        const x = i & 1 ? q.hi[0] : q.lo[0],
          y = i & 2 ? q.hi[1] : q.lo[1],
          z = i & 4 ? q.hi[2] : q.lo[2],
          p = [ox + x * c + z * s, oy + y, oz - x * s + z * c];
        for (let k = 0; k < 3; k++) {
          a[k] = Math.min(a[k], p[k]);
          b[k] = Math.max(b[k], p[k]);
        }
      }
      const g = [0, 1, 2].map(k => [
        Math.max(0, Math.floor((a[k] - lo[k]) / fs[k])),
        Math.min(N[k] * FINE - 1, Math.floor((b[k] - lo[k]) / fs[k])),
      ]);
      for (let k = g[2][0]; k <= g[2][1]; k++)
        for (let j = g[1][0]; j <= g[1][1]; j++)
          for (let i = g[0][0]; i <= g[0][1]; i++) {
            const X = lo[0] + (i + 0.5) * fs[0] - ox,
              y = lo[1] + (j + 0.5) * fs[1] - oy,
              Z = lo[2] + (k + 0.5) * fs[2] - oz,
              x = X * c - Z * s,
              z = X * s + Z * c;
            let inside = true;
            for (const p of q.planes)
              if (p[0] * x + p[1] * y + p[2] * z > p[3]) {
                inside = false;
                break;
              }
            if (inside) full[(k * fy + j) * fx + i] = (q.mat ?? 0) + 1;
          }
    }
  }

  // Walks from one place towards another, or until stone. Gives the cell of stone it met, -1 for none, -2 for having left the room.
  let ex = 0,
    ey = 0,
    ez = 0; // the last air before it
  function walk(x, y, z, dx, dy, dz, far) {
    let px = (x - lo[0]) / fs[0],
      py = (y - lo[1]) / fs[1],
      pz = (z - lo[2]) / fs[2];
    const vx = dx / fs[0],
      vy = dy / fs[1],
      vz = dz / fs[2];
    let i = Math.floor(px),
      j = Math.floor(py),
      k = Math.floor(pz);
    const si = vx > 0 ? 1 : -1,
      sj = vy > 0 ? 1 : -1,
      sk = vz > 0 ? 1 : -1,
      ax = Math.abs(1 / vx),
      ay = Math.abs(1 / vy),
      az = Math.abs(1 / vz);
    let tx = (vx > 0 ? i + 1 - px : px - i) * ax,
      ty = (vy > 0 ? j + 1 - py : py - j) * ay,
      tz = (vz > 0 ? k + 1 - pz : pz - k) * az;
    for (;;) {
      ex = i;
      ey = j;
      ez = k;
      let t;
      if (tx < ty && tx < tz) {
        t = tx;
        i += si;
        tx += ax;
      } else if (ty < tz) {
        t = ty;
        j += sj;
        ty += ay;
      } else {
        t = tz;
        k += sk;
        tz += az;
      }
      if (t >= far) return -1;
      if (i < 0 || j < 0 || k < 0 || i >= fx || j >= fy || k >= fz) return -2;
      const n = (k * fy + j) * fx + i;
      if (full[n]) return n;
    }
  }

  // Air cells: the middle of each, moved to a clear part of it when the middle is stone.
  const air = new Uint8Array(count),
    mid = new Float32Array(count * 3);
  for (let k = 0, n = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++, n++) {
        let got = 0,
          x = 0,
          y = 0,
          z = 0;
        for (let e = 0; e < 8; e++) {
          const a = i * 2 + (e & 1),
            b = j * 2 + ((e >> 1) & 1),
            c = k * 2 + (e >> 2);
          if (!full[(c * fy + b) * fx + a]) {
            got++;
            x = a + 0.5;
            y = b + 0.5;
            z = c + 0.5;
          }
        }
        if (got) {
          air[n] = 1;
          mid[n * 3] = lo[0] + (got === 8 ? i * 2 + 1.01 : x) * fs[0];
          mid[n * 3 + 1] = lo[1] + (got === 8 ? j * 2 + 1.01 : y) * fs[1];
          mid[n * 3 + 2] = lo[2] + (got === 8 ? k * 2 + 1.01 : z) * fs[2];
        }
      }

  // How much of each lamp can be seen. A lamp has some width, so its shadows have soft edges.
  const see = new Float32Array(count * 4),
    wide = 0.75 * cell,
    L = lamps.slice(0, 3),
    puffs = ball(6).map(v => v.map(q => q * wide)),
    hold = Math.max(0.4, 1.8 * cell); // stone this close to a lamp is what holds it, and throws no shadow
  for (let n = 0; n < count; n++)
    if (air[n])
      L.forEach((l, m) => {
        let got = 0;
        const x = mid[n * 3],
          y = mid[n * 3 + 1],
          z = mid[n * 3 + 2];
        for (const p of puffs) {
          const dx = l.at[0] + p[0] - x,
            dy = l.at[1] + p[1] - y,
            dz = l.at[2] + p[2] - z,
            d = Math.hypot(dx, dy, dz);
          if (d <= hold || walk(x, y, z, dx / d, dy / d, dz / d, d - hold) === -1) got++;
        }
        see[n * 4 + m] = got / puffs.length;
      });

  // Light off the walls, once round, and openness.
  const back = new Float32Array(count * 4),
    dirs = ball(rays),
    near = Math.max(1.4, 3 * cell),
    fall = l => l.r * l.r;
  for (let n = 0; n < count; n++)
    if (air[n]) {
      let r = 0,
        g = 0,
        b = 0,
        open = 0;
      const x = mid[n * 3],
        y = mid[n * 3 + 1],
        z = mid[n * 3 + 2];
      for (const d of dirs) {
        const hit = walk(x, y, z, d[0], d[1], d[2], 1e9),
          hx = lo[0] + (ex + 0.5) * fs[0],
          hy = lo[1] + (ey + 0.5) * fs[1],
          hz = lo[2] + (ez + 0.5) * fs[2],
          far = Math.hypot(hx - x, hy - y, hz - z);
        open += hit < 0 ? 1 : Math.min(1, far / near);
        if (hit < 0) continue;
        const G = GIVES[full[hit] - 1] ?? GIVES[0],
          m = ((ez >> 1) * ny + (ey >> 1)) * nx + (ex >> 1);
        for (let q = 0; q < L.length; q++) {
          const l = L[q],
            u = l.at[0] - hx,
            v = l.at[1] - hy,
            w = l.at[2] - hz,
            k = see[m * 4 + q] / (1 + (u * u + v * v + w * w) / fall(l));
          r += G[0] * l.c[0] * k;
          g += G[1] * l.c[1] * k;
          b += G[2] * l.c[2] * k;
        }
      }
      back[n * 4] = r / rays;
      back[n * 4 + 1] = g / rays;
      back[n * 4 + 2] = b / rays;
      back[n * 4 + 3] = open / rays;
    }

  // Stone cells take the average of the air beside them, twice over, so that walls do not darken their own faces.
  for (let pass = 0; pass < 2; pass++) {
    const was = air.slice();
    for (let k = 0, n = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++, n++)
          if (!was[n]) {
            let c = 0;
            const S = [0, 0, 0, 0],
              B = [0, 0, 0, 0];
            for (let w = -1; w < 2; w++)
              for (let v = -1; v < 2; v++)
                for (let u = -1; u < 2; u++) {
                  const a = i + u,
                    b = j + v,
                    e = k + w;
                  if (a < 0 || b < 0 || e < 0 || a >= nx || b >= ny || e >= nz) continue;
                  const m = (e * ny + b) * nx + a;
                  if (!was[m]) continue;
                  c++;
                  for (let q = 0; q < 4; q++) {
                    S[q] += see[m * 4 + q];
                    B[q] += back[m * 4 + q];
                  }
                }
            if (c) {
              air[n] = 1;
              for (let q = 0; q < 4; q++) {
                see[n * 4 + q] = S[q] / c;
                back[n * 4 + q] = B[q] / c;
              }
            }
          }
  }

  // Kept as bytes. Light off the walls goes in as a square root, which leaves more steps for the dark end.
  const A = new Uint8Array(count * 4),
    B = new Uint8Array(count * 4);
  let top = 1e-4;
  for (let i = 0; i < count * 4; i++) if (i % 4 < 3) top = Math.max(top, back[i]);
  for (let i = 0; i < count * 4; i++) {
    A[i] = 255 * see[i] + 0.5;
    B[i] = 255 * (i % 4 < 3 ? Math.sqrt(back[i] / top) : back[i]) + 0.5;
  }
  return { lit: A, back: B, N, top, lo, size: span, cell };
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope)
  self.onmessage = e => {
    const r = light(e.data.room);
    self.postMessage({ id: e.data.id, r }, [r.lit.buffer, r.back.buffer]);
  };
