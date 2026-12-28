// Draws up thousands of rooms without showing them and walks the floor of each: can every door be reached from
// every other? node building/tools/rooms.mjs [rooms]
import { register } from 'module';
register(
  'data:text/javascript,' +
    encodeURIComponent(
      `export async function resolve(s, c, n) { return s.startsWith('base/') ? n(new URL('../../' + s, ${JSON.stringify(import.meta.url)}).href, c) : n(s, c); }`,
    ),
);
const { build } = await import('../js/rooms.js'),
  { Topology, reach } = await import('../js/topology.js'),
  { pack, bake } = await import('../../base/bake.js'),
  { push, floorAt } = await import('../../base/blocks.js'),
  { ALBEDO } = await import('../../base/interior.js');
const T = new Topology(),
  ids = [...reach(T, T.home, { limit: +(process.argv[2] ?? 1500) }).keys()],
  by = {};
let bad = 0;
for (const id of ids) {
  const rec = T.room(id);
  let R;
  const t0 = performance.now();
  try {
    R = build(rec, i => T.room(rec.doors[i].room));
  } catch (e) {
    console.log(T.name(id), rec.kind, rec.doors.length, e.stack.split('\n').slice(0, 3).join(' '));
    bad++;
    continue;
  }
  const s = (by[rec.kind] ??= { n: 0, quads: 0, blocks: 0, lights: 0, map: 0, ms: 0, bake: 0, baked: 0 }),
    W = pack(R.quads);
  s.n++;
  s.quads += R.quads.length;
  s.blocks += R.blocks.length / 6;
  s.lights += R.lights.length;
  s.map = Math.max(s.map, W);
  s.ms += performance.now() - t0;
  if (s.n <= 3) {
    const t = performance.now(),
      b = bake({
        quads: R.quads.filter(q => !q.of),
        blocks: R.blocks,
        lights: R.lights,
        size: W,
        albedo: ALBEDO,
        probes: [],
      });
    if (b.map.some(v => v > 31744)) {
      console.log('not a number in', rec.kind);
      bad++;
    }
    s.bake += performance.now() - t;
    s.baked++;
  }
  // Spread out from the first door in quarter-metre steps, with the walker's own body and step height.
  const G = 0.25,
    start = R.doors[0],
    inside = d => [d.x - Math.sin(d.yaw) * 0.7, d.y, d.z - Math.cos(d.yaw) * 0.7],
    key = (x, z) => Math.round(x / G) + ',' + Math.round(z / G),
    at = new Map(),
    q = [inside(start)];
  at.set(key(q[0][0], q[0][2]), q[0][1]);
  for (const [x, y, z] of q)
    for (const [a, b] of [
      [G, 0],
      [-G, 0],
      [0, G],
      [0, -G],
    ]) {
      const p = { x: x + a, y, z: z + b },
        k = key(p.x, p.z);
      if (at.has(k)) continue;
      if (push(R.solids, p, 0.42) && Math.hypot(p.x - x - a, p.z - z - b) > 0.12) continue;
      const f = floorAt(R.solids, x + a, y, z + b);
      if (
        f < y - 0.7 ||
        p.x < R.size[0] - 1 ||
        p.x > R.size[1] + 1 ||
        p.z < R.size[2] - 1 ||
        p.z > R.size[3] + 1
      )
        continue;
      at.set(k, f);
      q.push([x + a, f, z + b]);
    }
  R.doors.forEach((d, i) => {
    const [x, y, z] = inside(d);
    let ok = false;
    for (let a = -2; a <= 2; a++)
      for (let b = -2; b <= 2; b++) {
        const f = at.get(key(x + a * G, z + b * G));
        if (f !== undefined && Math.abs(f - y) < 0.3) ok = true;
      }
    if (!ok) {
      console.log(`${T.name(id)} ${rec.kind}: door ${i} of ${R.doors.length} cannot be reached`);
      bad++;
    }
  });
}
for (const k in by) {
  const s = by[k];
  console.log(
    `${k.padEnd(9)} ${String(s.n).padStart(4)}  faces ${Math.round(s.quads / s.n)}  blocks ${Math.round(s.blocks / s.n)}  lamps ${(s.lights / s.n).toFixed(1)}  light map up to ${s.map}  drawn up in ${(s.ms / s.n).toFixed(1)} ms, lit in ${Math.round(s.bake / s.baked)} ms`,
  );
}
console.log(bad ? `${bad} faults` : `${ids.length} rooms, every door reached`);
process.exitCode = bad ? 1 : 0;
