// The untouched land: heights, sea, lakes, rivers, rain, soil, forest, iron and salt. The same seed always gives the same land.
import { stream, hash, clamp, far, exp } from './sums.js';
export const N = 160, CELL = 100, ALL = N * N; // 160 x 160 cells of 100 m: 16 km across
export const DIRS = [[1, 0], [0, 1], [1, 1], [-1, 1], [-1, 0], [0, -1], [-1, -1], [1, -1]]; // k and k + 4 are opposite
export const LAND = 0, STREAM = 1, RIVER = 2, LAKE = 3, SEA = 4;
export const BLOCK = 5, NB = N / BLOCK; // game and fish are counted in blocks of 5 x 5 cells

function noise(seed) { // smooth noise, -1 to 1
  const g = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
  const one = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return (g(X, Y) * (1 - a) + g(X + 1, Y) * a) * (1 - b) + (g(X, Y + 1) * (1 - a) + g(X + 1, Y + 1) * a) * b; };
  return (x, y, deep = 4) => { let s = 0, f = 1, m = 1, t = 0; for (let i = 0; i < deep; i++) { s += one(x * f + i * 17.3, y * f - i * 9.1) * m; t += m; m *= 0.5; f *= 2.03; } return s / t; };
}

export function makeLand(seed) {
  const r = stream(seed, 'land'), at = (x, y) => y * N + x;
  let dx, dy, l; do { dx = r() * 2 - 1; dy = r() * 2 - 1; l = far(dx, dy); } while (l > 1 || l < 0.2); dx /= l; dy /= l; // the way to the sea
  const big = noise(hash(seed, 'big')), warp = noise(hash(seed, 'warp')), rough = noise(hash(seed, 'rough')), crag = noise(hash(seed, 'crag'));
  const lean = r.span(0.35, 0.85), bays = r.span(0.35, 0.8), peaks = r.span(0.35, 1.25), range = r.span(0.25, 0.95), sea = r.span(0.14, 0.36), turn = r.span(-0.8, 0.8);
  const raw = new Float64Array(ALL);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N * 2 - 1, v = y / N * 2 - 1, wx = u + warp(u * 1.7, v * 1.7, 3) * 0.35, wy = v + warp(u * 1.7 + 40, v * 1.7, 3) * 0.35, inland = -(wx * dx + wy * dy), along = wx * -dy + wy * dx;
    const spine = 1 - Math.abs(crag(wx * 1.5 + 9, wy * 1.5, 4)) * 2.2, near = clamp(1 - Math.abs(inland - range * 0.7 - along * turn * 0.4) * 1.5, 0, 1);
    raw[at(x, y)] = inland * lean + big(u * 1.25, v * 1.25, 4) * bays + rough(u * 7, v * 7, 3) * 0.07 + rough(u * 31 + 5, v * 31, 2) * 0.022 + near * Math.max(0, spine) * peaks * 0.8;
  }
  const sorted = Float64Array.from(raw).sort(), level = sorted[Math.floor(ALL * sea)], top = sorted[ALL - 1], h = new Float32Array(ALL);
  for (let i = 0; i < ALL; i++) { const t = (raw[i] - level) / (top - level); h[i] = t > 0 ? 2 + t * 260 + t * t * t * 640 : t * 160; }

  // Water finds its way to the sea or off the edge of the map: raise every hollow until it runs over, and remember which way it left.
  const kind = new Uint8Array(ALL), full = Float32Array.from(h), to = new Int32Array(ALL).fill(-1), seen = new Uint8Array(ALL), order = [], heap = [], up = (i, v) => {
    let k = heap.length; heap.push([v, i]); while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const down = () => { const a = heap[0], b = heap.pop(); if (heap.length) { heap[0] = b; let k = 0; for (;;) { let c = k * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[k], heap[c]] = [heap[c], heap[k]]; k = c; } } return a; };
  // sea is what lies under the level and touches the edge or is large
  const mark = new Int32Array(ALL); let bodies = 0; const size = [0], edge = [false];
  for (let i = 0; i < ALL; i++) if (h[i] <= 0 && !mark[i]) { bodies++; size.push(0); edge.push(false); const q = [i]; mark[i] = bodies; while (q.length) { const c = q.pop(), x = c % N, y = (c / N) | 0; size[bodies]++; if (!x || !y || x === N - 1 || y === N - 1) edge[bodies] = true;
    for (let k = 0; k < 8; k++) { const X = x + DIRS[k][0], Y = y + DIRS[k][1]; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const j = at(X, Y); if (h[j] <= 0 && !mark[j]) { mark[j] = bodies; q.push(j); } } } }
  for (let i = 0; i < ALL; i++) if (mark[i] && (edge[mark[i]] || size[mark[i]] > 400)) kind[i] = SEA;
  for (let i = 0; i < ALL; i++) { const x = i % N, y = (i / N) | 0; if (kind[i] === SEA || ((!x || !y || x === N - 1 || y === N - 1) && h[i] < 230)) { seen[i] = 1; up(i, h[i]); } }
  while (heap.length) { const [v, i] = down(); order.push(i); const x = i % N, y = (i / N) | 0;
    for (let k = 0; k < 8; k++) { const X = x + DIRS[k][0], Y = y + DIRS[k][1]; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const j = at(X, Y); if (seen[j]) continue; seen[j] = 1; to[j] = i; full[j] = Math.max(h[j], v + 0.01 + rough(X * 0.9, Y * 0.9, 1) * 0.004); up(j, full[j]); } }

  // Rain comes in on the wind, off the sea, and falls where the land rises. Behind the mountains it is dry.
  const rain = new Float32Array(ALL), wet = new Float32Array(ALL), wx = -dx + r.span(-0.6, 0.6), wy = -dy + r.span(-0.6, 0.6), wl = far(wx, wy), ux = wx / wl, uy = wy / wl;
  const steps = Array.from({ length: ALL }, (_, i) => i).sort((a, b) => (a % N * ux + ((a / N) | 0) * uy) - (b % N * ux + ((b / N) | 0) * uy) || a - b);
  for (const i of steps) { const x = i % N, y = (i / N) | 0, X = clamp(Math.round(x - ux * 1.2), 0, N - 1), Y = clamp(Math.round(y - uy * 1.2), 0, N - 1), j = at(X, Y);
    let m = j === i ? 0.8 : wet[j]; if (kind[i] === SEA) { wet[i] = Math.min(1, m + 0.06); rain[i] = 0.6; continue; } const climb = Math.max(0, full[i] - Math.max(0, full[j])), fall = m * (0.006 + climb * 0.0035); wet[i] = Math.max(0.12, m - fall + 0.002); rain[i] = clamp(m * 0.62 + fall * 14, 0.16, 1.3); }
  for (let n = 0; n < 3; n++) blur(rain);

  const flow = new Float32Array(ALL); for (let n = order.length - 1; n >= 0; n--) { const i = order[n]; flow[i] += rain[i]; if (to[i] >= 0) flow[to[i]] += flow[i]; }
  const deep = new Uint8Array(ALL); for (let i = 0; i < ALL; i++) if (kind[i] !== SEA && full[i] - h[i] > 5) deep[i] = 1;
  const lakes = []; { const done = new Uint8Array(ALL); for (let i = 0; i < ALL; i++) if (deep[i] && !done[i]) { const q = [i], all = []; done[i] = 1; while (q.length) { const c = q.pop(), x = c % N, y = (c / N) | 0; all.push(c); for (let k = 0; k < 8; k++) { const X = x + DIRS[k][0], Y = y + DIRS[k][1]; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const j = at(X, Y); if (deep[j] && !done[j]) { done[j] = 1; q.push(j); } } } if (all.length > 14) { lakes.push(all); for (const c of all) kind[c] = LAKE; } } }
  for (let i = 0; i < ALL; i++) { if (kind[i] === LAND) kind[i] = flow[i] > 520 ? RIVER : flow[i] > 70 ? STREAM : LAND; if (kind[i] !== SEA) h[i] = full[i]; }

  // How far to fresh water and to the sea, in cells, up to 12.
  const reach = test => { const d = new Uint8Array(ALL).fill(12), q = []; for (let i = 0; i < ALL; i++) if (test(i)) { d[i] = 0; q.push(i); } for (let n = 0; n < q.length; n++) { const c = q[n], x = c % N, y = (c / N) | 0; if (d[c] > 10) continue; for (let k = 0; k < 8; k++) { const X = x + DIRS[k][0], Y = y + DIRS[k][1]; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const j = at(X, Y); if (d[j] > d[c] + 1) { d[j] = d[c] + 1; q.push(j); } } } return d; };
  const fresh = reach(i => kind[i] >= STREAM && kind[i] <= LAKE), coast = reach(i => kind[i] === SEA), big_ = reach(i => kind[i] === RIVER), shore = reach(i => kind[i] !== SEA);
  const slope = new Float32Array(ALL), soil = new Float32Array(ALL), wood = new Float32Array(ALL), ford = new Float32Array(ALL), patch = noise(hash(seed, 'patch'));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = at(x, y), a = h[at(Math.max(0, x - 1), y)], b = h[at(Math.min(N - 1, x + 1), y)], c = h[at(x, Math.max(0, y - 1))], d = h[at(x, Math.min(N - 1, y + 1))]; slope[i] = far(b - a, d - c) / 2; }
  for (let i = 0; i < ALL; i++) { if (kind[i] >= RIVER) continue; const x = i % N, y = (i / N) | 0, p = patch(x / 22, y / 22, 3), high = clamp((h[i] - 170) / 330, 0, 1), damp = clamp(rain[i] * 1.25 + (fresh[i] < 3 ? 0.18 : 0), 0, 1);
    soil[i] = clamp((0.42 + damp * 0.42 + p * 0.28 + (big_[i] < 5 ? 0.24 - big_[i] * 0.03 : 0)) * (1 - high) * clamp(1.15 - slope[i] * 0.045, 0, 1) * (coast[i] < 2 ? 0.75 : 1), 0, 1);
    wood[i] = clamp((damp - 0.36) * 1.9 + patch(x / 13 + 70, y / 13, 3) * 0.95 + (slope[i] > 6 ? 0.15 : 0), 0, 1) * clamp((560 - h[i]) / 160, 0, 1) * (coast[i] < 2 ? 0.3 : 1); if (wood[i] < 0.12) wood[i] = 0; }
  // Where a river can be waded: here and there it runs wide and shallow.
  for (let i = 0; i < ALL; i++) if (kind[i] === RIVER) { const n = patch(i % N / 3.1, ((i / N) | 0) / 3.1 + 200, 2); ford[i] = clamp(6 - n * 9 + Math.sqrt(flow[i]) * 0.05, 1.2, 9); }
  const iron = [], salt = [], ores = r.int(1, 4), pans = r.int(1, 2), apart = (l, i, d) => l.every(j => far(j % N - i % N, ((j / N) | 0) - ((i / N) | 0)) > d);
  for (let t = 0; t < 4000 && iron.length < ores; t++) { const i = Math.floor(r() * ALL), x = i % N, y = (i / N) | 0; if (x > 5 && y > 5 && x < N - 6 && y < N - 6 && kind[i] === LAND && h[i] > 70 && h[i] < 400 && slope[i] > 3 && slope[i] < 13 && fresh[i] < 5 && apart(iron, i, 25)) iron.push(i); }
  for (let t = 0; t < 4000 && salt.length < pans; t++) { const i = Math.floor(r() * ALL), x = i % N, y = (i / N) | 0; if (x > 5 && y > 5 && x < N - 6 && y < N - 6 && kind[i] === LAND && coast[i] === 1 && slope[i] < 5 && rain[i] < 0.9 && apart(salt, i, 40)) salt.push(i); }

  // What the wild can carry, block by block, in persons fed for a year.
  const fish = new Float32Array(NB * NB); for (let i = 0; i < ALL; i++) { const b = ((((i / N) | 0) / BLOCK) | 0) * NB + (((i % N) / BLOCK) | 0); if (kind[i] === SEA && shore[i] < 7) fish[b] += 0.55 + (big_[i] < 9 ? 0.9 : 0); if (kind[i] === LAKE) fish[b] += 0.8; if (kind[i] === RIVER) fish[b] += 1.5; }
  return { seed, sea: [dx, dy], h, kind, flow, to, order, rain, soil, wood, slope, ford, fresh, coast, bigriver: big_, shore, iron, salt, fish, lakes };
}
function blur(a) { const b = Float32Array.from(a); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0, n = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; s += b[Y * N + X]; n++; } a[y * N + x] = s / n; } }
