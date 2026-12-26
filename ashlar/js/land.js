// The ground of Ashlar: dunes and stone, levelled where people live, and pressed down where they have walked for a very long time.
import { noise, smooth, lerp } from 'base/random.js';
import { out } from 'base/dunes.js';
import { realmsNear, raw } from './realm.js';
export { out };
const TILE = 128, tiles = new Map();
// Roads as short pieces, with the height each has been worn down or built up to.
function graded(l) {
  if (l.pieces) return l.pieces; const { way } = l, n = way.length, y = way.map(p => (raw(...p) * 2 + raw(p[0] + 14, p[1]) + raw(p[0] - 14, p[1]) + raw(p[0], p[1] + 14) + raw(p[0], p[1] - 14)) / 6); y[0] = l.a.y ?? y[0]; y[n - 1] = l.b.y ?? y[n - 1];
  for (let k = 0; k < 3; k++) for (let i = 1; i < n - 1; i++) y[i] = (y[i - 1] + 2 * y[i] + y[i + 1]) / 4; const P = l.pieces = []; let u = 0; for (let i = 1; i < n; i++) { const [a, b] = [way[i - 1], way[i]], dx = b[0] - a[0], dz = b[1] - a[1], q = Math.hypot(dx, dz) || 1; P.push({ a, dx, dz, q, o: 1 / (q * q), y0: y[i - 1], dy: y[i] - y[i - 1], use: l.use, u, row: [a[0], a[1], b[0], b[1], 1.5 + 1.1 * l.use, 0.45 + 0.55 * l.use, u] }); u += q; } return P;
}
function tile(tx, tz) {
  const key = tx * 73856093 + tz; let t = tiles.get(key); if (t) return t; if (tiles.size > 9000) tiles.clear(); const x = (tx + 0.5) * TILE, z = (tz + 0.5) * TILE, R = TILE * 0.71; t = { pads: [], ways: [] };
  for (const r of realmsNear(x, z, 260)) { for (const p of r.places) if (Math.hypot(p.x - x, p.z - z) < R + p.R + 95) t.pads.push([p.x, p.z, p.y, p.R + 6, p.R + 95, 0.05]); for (const q of r.ruins) { const s = q.r + 6; if (Math.hypot(q.x - x, q.z - z) < R + s * 2.4) t.pads.push([q.x, q.z, q.y, s * 0.9, s * 2.4, q.type === 'colossus' || q.type === 'engine' ? 0.4 : 0.14]); }
    for (const l of r.lines) for (const p of graded(l)) { const m = Math.max(0, Math.min(1, ((x - p.a[0]) * p.dx + (z - p.a[1]) * p.dz) * p.o)); if (Math.hypot(p.a[0] + p.dx * m - x, p.a[1] + p.dz * m - z) < R + 24) t.ways.push(p); } }
  tiles.set(key, t); return t;
}
let lx = 1e9, lz = 1e9, lt = null; const at = (x, z) => { const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE); if (tx !== lx || tz !== lz) { lt = tile(tx, tz); lx = tx; lz = tz; } return lt; };
export function sample(x, z) {
  let h = raw(x, z); const t = at(x, z); let best = 1e9, by = 0, use = 0; for (const p of t.ways) { const m = Math.max(0, Math.min(1, ((x - p.a[0]) * p.dx + (z - p.a[1]) * p.dz) * p.o)), d = Math.hypot(x - p.a[0] - p.dx * m, z - p.a[1] - p.dz * m); if (d < best) { best = d; by = p.y0 + p.dy * m; use = p.use; } }
  if (best < 24) { const w = 1 - smooth(2.6, 24, best), k = 1 - smooth(1.2, 3.4, best); h = lerp(h, by, w); out.rock = lerp(out.rock * (1 - w), 0.13, k * use); h -= 0.10 * k * use; } // the oldest roads lie a little below the sand on either side
  for (const [px, pz, y, r0, r1, keep] of t.pads) { const d = Math.hypot(x - px, z - pz); if (d < r1) { const w = 1 - smooth(r0, r1, d); h = lerp(h, y + (h - y) * keep, w); out.rock = lerp(out.rock, 0.05 + 0.09 * Math.max(0, noise(x / 7, z / 7, 401)), w * 0.9); } }
  return out.h = h;
}
export function road(x, z) { let b = 99; for (const p of at(x, z).ways) { const m = Math.max(0, Math.min(1, ((x - p.a[0]) * p.dx + (z - p.a[1]) * p.dz) * p.o)); b = Math.min(b, Math.hypot(x - p.a[0] - p.dx * m, z - p.a[1] - p.dz * m)); } return b; }
export function waysNear(x, z, r) { const s = new Set(); for (let i = Math.floor((x - r) / TILE); i <= Math.floor((x + r) / TILE); i++) for (let j = Math.floor((z - r) / TILE); j <= Math.floor((z + r) / TILE); j++) for (const p of tile(i, j).ways) s.add(p); const l = [...s].map(p => p.row); for (const h of extra) if (Math.hypot(h.x - x, h.z - z) < r + 60) l.push(...h.trodden); return l; }
export const extra = []; // the yards and paths of towns that are there now
// Where there has been fighting, on and off, for as long as anyone remembers.
export const field = (x, z) => smooth(0.38, 0.6, noise(x / 310, z / 310, 402) + 0.25 * noise(x / 90, z / 90, 403));
