// Works out how light falls in a room, once, when the room is made: lamps with soft shadows, then one bounce off
// everything they reach. Runs as a worker, so it imports nothing; also plain functions, for tests.

// Gives every face its patch of the light map: about four points a metre. Returns the map's size.
// Faces cut from a larger one (of) use that one's patch.
export function pack(all, dens = 4, most = 9000) {
  const quads = all.filter(q => !q.of);
  const len = v => Math.hypot(v[0], v[1], v[2]),
    side = (l, small) => (small ? 1 : Math.max(2, Math.min(64, Math.ceil(l * dens) + 1)));
  let area = 0;
  for (const q of quads) {
    const a = len(q.u),
      b = len(q.v),
      small = Math.max(a, b) < 0.32;
    q.lw = q.e ? 1 : side(a, small);
    q.lh = q.e ? 1 : side(b, small);
    area += (q.lw + 1) * (q.lh + 1);
  }
  if (area > most && dens > 2.2) return pack(quads, dens * 0.85, most);
  const order = [...quads].sort((a, b) => b.lh - a.lh || b.lw - a.lw);
  for (let W = Math.max(66, Math.ceil(Math.sqrt(area) / 32) * 32); ; W += 32) {
    let x = 0,
      y = 0,
      row = 0;
    for (const q of order) {
      if (x + q.lw > W) {
        x = 0;
        y += row;
        row = 0;
      }
      q.lx = x;
      q.ly = y;
      x += q.lw;
      row = Math.max(row, q.lh);
    }
    if (y + row <= W) return W;
  }
}
const F = new Float32Array(1),
  I = new Uint32Array(F.buffer);
const half = v => {
  F[0] = Math.min(6e4, Math.max(0, v));
  const x = I[0],
    e = ((x >> 23) & 255) - 112;
  return e <= 0 ? 0 : (e << 10) | ((x >> 13) & 1023);
};

export function bake({ quads, blocks, lights, size, albedo, probes }) {
  const n = blocks.length / 6,
    N = size * size,
    dir = new Float32Array(N * 3),
    P = [0, 0, 0];
  let s = 12345;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
  // Is anything in the way between a and b?
  // near: only the blocks that stand anywhere between a face and a lamp are looked at.
  let near = null;
  const between = (q, L) => {
    const lo = [0, 1, 2].map(
        k => Math.min(q.o[k] + Math.min(0, q.u[k]) + Math.min(0, q.v[k]), L.c[k] - L.h[k]) - 0.02,
      ),
      hi = [0, 1, 2].map(
        k => Math.max(q.o[k] + Math.max(0, q.u[k]) + Math.max(0, q.v[k]), L.c[k] + L.h[k]) + 0.02,
      ),
      l = [];
    for (let o = 0; o < blocks.length; o += 6)
      if (
        blocks[o] < hi[0] &&
        blocks[o + 3] > lo[0] &&
        blocks[o + 1] < hi[1] &&
        blocks[o + 4] > lo[1] &&
        blocks[o + 2] < hi[2] &&
        blocks[o + 5] > lo[2]
      )
        l.push(o);
    return l;
  };
  const all = Array.from({ length: n }, (_, k) => k * 6);
  const shut = (ax, ay, az, bx, by, bz, list) => {
    const dx = bx - ax,
      dy = by - ay,
      dz = bz - az,
      ix = 1 / (dx || 1e-9),
      iy = 1 / (dy || 1e-9),
      iz = 1 / (dz || 1e-9);
    for (let k = 0; k < list.length; k++) {
      const o = list[k];
      let p = (blocks[o] - ax) * ix,
        q = (blocks[o + 3] - ax) * ix,
        lo = p < q ? p : q,
        hi = p < q ? q : p;
      p = (blocks[o + 1] - ay) * iy;
      q = (blocks[o + 4] - ay) * iy;
      if (p > q) {
        const t = p;
        p = q;
        q = t;
      }
      if (p > lo) lo = p;
      if (q < hi) hi = q;
      if (lo > hi) continue;
      p = (blocks[o + 2] - az) * iz;
      q = (blocks[o + 5] - az) * iz;
      if (p > q) {
        const t = p;
        p = q;
        q = t;
      }
      if (p > lo) lo = p;
      if (q < hi) hi = q;
      if (lo < hi && hi > 0.004 && lo < 0.985 && hi - lo > 1e-5) return true;
    }
    return false;
  };
  const SOFT = 6,
    sum = [0, 0, 0];
  const direct = (x, y, z, nx, ny, nz) => {
    sum[0] = sum[1] = sum[2] = 0;
    for (let li = 0; li < lights.length; li++) {
      const L = lights[li],
        list = near ? near[li] : all;
      if (near && !list) continue;
      const { c, h, n: m, rgb } = L,
        area = m ? 4 * Math.max(h[0] * h[1], h[1] * h[2], h[0] * h[2]) : 1,
        far = (c[0] - x) ** 2 + (c[1] - y) ** 2 + (c[2] - z) ** 2,
        top = Math.max(...rgb) * area;
      if (top / (3.14 * Math.max(0.3, far)) < 0.004) continue;
      let got = 0;
      const k = area > 0.02 || !m ? SOFT : 3;
      for (let i = 0; i < k; i++) {
        const u = ((i % 3) + rnd()) / 1.5 - 1,
          v = ((i / 3) | 0) + rnd() - 1,
          px = c[0] + h[0] * u,
          py = c[1] + (h[0] > 0 && h[2] > 0 ? (2 * rnd() - 1) * h[1] : h[1] * v),
          pz = c[2] + h[2] * (h[0] > 0 ? v : u),
          dx = px - x,
          dy = py - y,
          dz = pz - z,
          d2 = Math.max(0.04, dx * dx + dy * dy + dz * dz),
          d = Math.sqrt(d2),
          a = (dx * nx + dy * ny + dz * nz) / d;
        if (a <= 0) continue;
        const b = m ? -(dx * m[0] + dy * m[1] + dz * m[2]) / d : 1;
        if (b <= 0 || shut(x, y, z, px, py, pz, list)) continue;
        got += (a * b) / d2;
      }
      got *= area / (k * (m ? 3.14159 : 1));
      sum[0] += rgb[0] * got;
      sum[1] += rgb[1] * got;
      sum[2] += rgb[2] * got;
    }
    return sum;
  };
  const each = f => {
    for (const q of quads) {
      if (q.e) continue;
      const { o, u, v, lw, lh } = q,
        ul = Math.hypot(...u),
        vl = Math.hypot(...v),
        eu = Math.min(0.5, 0.025 / ul),
        ev = Math.min(0.5, 0.025 / vl);
      for (let j = 0; j < lh; j++)
        for (let i = 0; i < lw; i++) {
          const a = lw < 2 ? 0.5 : eu + ((1 - 2 * eu) * i) / (lw - 1),
            b = lh < 2 ? 0.5 : ev + ((1 - 2 * ev) * j) / (lh - 1);
          for (let k = 0; k < 3; k++) P[k] = o[k] + u[k] * a + v[k] * b + q.n[k] * 0.015;
          f(q, ((q.ly + j) * size + q.lx + i) * 3);
        }
    }
  };
  let was = null;
  const reaches = (q, L) => {
    let a = false,
      b = !L.n;
    for (let i = 0; i < 4; i++) {
      const p = [0, 1, 2].map(k => q.o[k] + (i & 1 ? q.u[k] : 0) + (i & 2 ? q.v[k] : 0));
      if (L.n && L.n.reduce((t, v, k) => t + v * (p[k] - L.c[k]), 0) > -0.02) b = true;
      if (L.c.reduce((t, v, k) => t + q.n[k] * (v - q.o[k]) + Math.abs(q.n[k]) * L.h[k], 0) > 0) a = true;
    }
    return a && b;
  };
  each((q, k) => {
    if (q !== was) {
      was = q;
      near = lights.map(L => (reaches(q, L) ? between(q, L) : null));
    }
    const e = direct(P[0], P[1], P[2], q.n[0], q.n[1], q.n[2]);
    dir[k] = e[0];
    dir[k + 1] = e[1];
    dir[k + 2] = e[2];
  });
  near = null;
  // The bounce: look round from each point and see how brightly lit whatever is there is.
  const big = quads
    .filter(
      q => !q.round && Math.hypot(...q.u) * Math.hypot(...q.v) > 0.3 && q.n.some(v => Math.abs(v) > 0.99),
    )
    .map(q => {
      const a = q.n.findIndex(v => Math.abs(v) > 0.99),
        b = (a + 1) % 3,
        c = (a + 2) % 3,
        p = q.o.map((v, k) => v + q.u[k] + q.v[k]);
      return {
        q,
        a,
        b,
        c,
        at: q.o[a],
        up: q.n[a] > 0,
        b0: Math.min(q.o[b], p[b]),
        b1: Math.max(q.o[b], p[b]),
        c0: Math.min(q.o[c], p[c]),
        c1: Math.max(q.o[c], p[c]),
        ub: Math.abs(q.u[b]) > 1e-6,
        k: albedo[q.m].map((v, i) => v * q.c[i]),
      };
    });
  let mr = 0,
    mg = 0,
    mb = 0,
    ma = 0;
  for (const b of big)
    if (!b.q.e) {
      const A = Math.hypot(...b.q.u) * Math.hypot(...b.q.v),
        k = ((b.q.ly + (b.q.lh >> 1)) * size + b.q.lx + (b.q.lw >> 1)) * 3;
      mr += A * dir[k] * b.k[0];
      mg += A * dir[k + 1] * b.k[1];
      mb += A * dir[k + 2] * b.k[2];
      ma += A;
    }
  mr /= ma || 1;
  mg /= ma || 1;
  mb /= ma || 1;
  let ahead = big;
  const RAYS = 14,
    D = [0, 0, 0],
    out = [0, 0, 0];
  const bounce = (x, y, z, nx, ny, nz) => {
    out[0] = out[1] = out[2] = 0;
    const O = [x, y, z],
      turn = rnd();
    for (let i = 0; i < RAYS; i++) {
      // spread evenly, more of them straight ahead
      const f = 6.28319 * ((i * 0.618034 + turn) % 1),
        r = Math.sqrt((i + 0.5) / RAYS),
        h = Math.sqrt(1 - r * r),
        a = Math.abs(ny) > 0.9,
        tx = a ? 1 : -nz,
        tz = a ? 0 : nx,
        bx = ny * tz,
        by = nz * tx - nx * tz,
        bz = -ny * tx,
        l = Math.hypot(tx, tz) || 1,
        c = (Math.cos(f) * r) / l,
        e = (Math.sin(f) * r) / l;
      D[0] = tx * c + bx * e + nx * h;
      D[1] = by * e + ny * h;
      D[2] = tz * c + bz * e + nz * h;
      let best = 1e9,
        hit = null;
      for (const g of ahead) {
        const dn = D[g.a];
        if (g.up ? dn >= 0 : dn <= 0) continue;
        const t = (g.at - O[g.a]) / dn;
        if (t <= 0.003 || t >= best) continue;
        const p = O[g.b] + D[g.b] * t;
        if (p < g.b0 || p > g.b1) continue;
        const q = O[g.c] + D[g.c] * t;
        if (q < g.c0 || q > g.c1) continue;
        best = t;
        hit = g;
      }
      if (!hit || hit.q.e) continue;
      const q = hit.q,
        u = (O[hit.b] + D[hit.b] * best - q.o[hit.b]) / (hit.ub ? q.u : q.v)[hit.b],
        v = (O[hit.c] + D[hit.c] * best - q.o[hit.c]) / (hit.ub ? q.v : q.u)[hit.c],
        U = hit.ub ? u : v,
        V = hit.ub ? v : u,
        k = ((q.ly + Math.round(V * (q.lh - 1))) * size + q.lx + Math.round(U * (q.lw - 1))) * 3;
      out[0] += hit.k[0] * (dir[k] + mr);
      out[1] += hit.k[1] * (dir[k + 1] + mg);
      out[2] += hit.k[2] * (dir[k + 2] + mb);
    }
    out[0] /= RAYS;
    out[1] /= RAYS;
    out[2] /= RAYS;
    return out;
  };
  const ind = new Float32Array(N * 3);
  was = null;
  each((q, k) => {
    if (q !== was) {
      was = q;
      ahead = big.filter(g => {
        const e = g.q;
        if (e === q) return false;
        let a = false;
        for (let i = 0; i < 4; i++) {
          let t = 0;
          for (let k = 0; k < 3; k++)
            t += q.n[k] * (e.o[k] + (i & 1 ? e.u[k] : 0) + (i & 2 ? e.v[k] : 0) - q.o[k]);
          if (t > 0.01) a = true;
        }
        return a;
      });
    }
    const e = bounce(P[0], P[1], P[2], q.n[0], q.n[1], q.n[2]);
    ind[k] = e[0];
    ind[k + 1] = e[1];
    ind[k + 2] = e[2];
  });
  // Smooth out the grain, inside each face only.
  const smooth = (src, times) => {
    const row = new Float32Array(64 * 64 * 3);
    for (const q of quads) {
      const { lx, ly, lw, lh } = q;
      if (q.e || lw * lh < 4) continue;
      for (let t = 0; t < times; t++) {
        for (let j = 0; j < lh; j++)
          for (let i = 0; i < lw; i++)
            for (let c = 0; c < 3; c++) {
              let a = 0,
                w = 0;
              for (let y = -1; y <= 1; y++)
                for (let x = -1; x <= 1; x++) {
                  const p = i + x,
                    r = j + y;
                  if (p < 0 || r < 0 || p >= lw || r >= lh) continue;
                  const k = (x ? 1 : 2) * (y ? 1 : 2);
                  w += k;
                  a += k * src[((ly + r) * size + lx + p) * 3 + c];
                }
              row[(j * lw + i) * 3 + c] = a / w;
            }
        for (let j = 0; j < lh; j++)
          for (let i = 0; i < lw * 3; i++) src[((ly + j) * size + lx) * 3 + i] = row[j * lw * 3 + i];
      }
    }
  };
  ahead = big;
  smooth(dir, 1);
  smooth(ind, 3);
  const map = new Uint16Array(N * 4);
  for (let i = 0; i < N; i++) {
    for (let c = 0; c < 3; c++) map[i * 4 + c] = half(dir[i * 3 + c] + ind[i * 3 + c]);
    map[i * 4 + 3] = 15360;
  }
  // How bright it is at a few places of interest: for doors, and whoever stands in the room.
  const seen = probes.map(({ p, n }) => {
    const a = [...direct(...p, ...n)],
      b = bounce(...p, ...n);
    return a.map((v, i) => v + b[i]);
  });
  return { map, seen };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope)
  self.onmessage = e => {
    const r = bake(e.data.job);
    self.postMessage({ id: e.data.id, ...r }, [r.map.buffer]);
  };
