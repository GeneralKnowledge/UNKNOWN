// The ground of Ashlar: dunes and stone, levelled where people live, and pressed down where they have walked for a very long time.
import { noise, smooth, lerp } from 'base/random.js';
import { out } from 'base/dunes.js';
import { Lanes } from 'base/lanes.js';
import { realmsNear, raw } from './realm.js';
import { laid } from 'base/where.js';
export { out };
const lanes = new Lanes({
  near: realmsNear,
  raw,
  pads(r, x, z, R) {
    const l = [];
    for (const p of r.places)
      if (Math.hypot(p.x - x, p.z - z) < R + p.R + 95) l.push([p.x, p.z, p.y, p.R + 6, p.R + 95, 0.05]);
    for (const q of r.ruins) {
      const s = q.r + 6;
      if (Math.hypot(q.x - x, q.z - z) < R + s * 2.4)
        l.push([q.x, q.z, q.y, s * 0.9, s * 2.4, q.type === 'colossus' || q.type === 'engine' ? 0.4 : 0.14]);
    }
    return l;
  },
});
export const sample = (x, z) => laid('ashlar', x, z, own(x, z));
export function own(x, z) {
  let h = raw(x, z);
  const t = lanes.at(x, z);
  let best = 1e9,
    by = 0,
    use = 0;
  for (const p of t.ways) {
    const m = Math.max(0, Math.min(1, ((x - p.a[0]) * p.dx + (z - p.a[1]) * p.dz) * p.o)),
      d = Math.hypot(x - p.a[0] - p.dx * m, z - p.a[1] - p.dz * m);
    if (d < best) {
      best = d;
      by = p.y0 + p.dy * m;
      use = p.use;
    }
  }
  if (best < 24) {
    const w = 1 - smooth(2.6, 24, best),
      k = 1 - smooth(1.2, 3.4, best);
    h = lerp(h, by, w);
    out.rock = lerp(out.rock * (1 - w), 0.13, k * use);
    h -= 0.1 * k * use;
  } // the oldest roads lie a little below the sand on either side
  for (const [px, pz, y, r0, r1, keep] of t.pads) {
    const d = Math.hypot(x - px, z - pz);
    if (d < r1) {
      const w = 1 - smooth(r0, r1, d);
      h = lerp(h, y + (h - y) * keep, w);
      out.rock = lerp(out.rock, 0.05 + 0.09 * Math.max(0, noise(x / 7, z / 7, 401)), w * 0.9);
    }
  }
  return (out.h = h);
}
export const road = (x, z) => lanes.road(x, z),
  waysNear = (x, z, r) => lanes.ways(x, z, r, extra);
export const extra = []; // the yards and paths of towns that are there now
// Where there has been fighting, on and off, for as long as anyone remembers.
export const field = (x, z) =>
  smooth(0.38, 0.6, noise(x / 310, z / 310, 402) + 0.25 * noise(x / 90, z / 90, 403));
