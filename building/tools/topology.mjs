// Checks the building's shape without drawing it: node building/tools/topology.mjs [rooms]
import assert from 'assert';
import { Topology, reach, ROOMS, SPAN } from '../js/topology.js';
import { KINDS } from '../js/catalogue.js';
const limit = +(process.argv[2] ?? 100000),
  T = new Topology(),
  t0 = performance.now(),
  seen = reach(T, T.home, { limit }),
  ms = performance.now() - t0;
let doors = 0,
  self = 0,
  odd = {},
  restless = 0,
  kinds = {};
const again = new Topology(); // a second building from the same seed, asked in another order
const check = (id, tide) => {
  const r = T.room(id, tide),
    [lo, hi] = KINDS[r.kind].doors;
  assert(r.doors.length >= lo && r.doors.length <= hi, `${r.kind} with ${r.doors.length} doors`);
  r.doors.forEach((d, i) => {
    const b = T.door(d.room, d.door, tide);
    assert(b.room === id && b.door === i, `${T.name(id)} door ${i} does not come back`);
    assert(b.open === d.open);
  });
  return r;
};
for (const id of [...seen.keys()].slice(0, 40000)) {
  const r = check(id, 0);
  doors += r.doors.length;
  self += r.doors.filter(d => d.room === id).length;
  restless += r.doors.filter(d => d.restless).length;
  if (r.oddity) odd[r.oddity] = (odd[r.oddity] ?? 0) + 1;
  kinds[r.kind] = (kinds[r.kind] ?? 0) + 1;
}
for (const id of [...seen.keys()].slice(0, 5000).reverse()) {
  assert.deepEqual(again.room(id, 1), T.room(id, 1));
  check(id, 1);
  check(id, 2);
}
// Every ward can be walked without leaving it, whatever the tide.
for (let k = 0; k < 3000; k++) {
  const w = k ? Math.floor(Math.random() * SPAN * SPAN) : T.homeWard,
    n = T.ward(w).rooms.length,
    at = new Set([w * ROOMS]),
    q = [w * ROOMS];
  for (const id of q)
    for (const d of T.room(id, k % 3).doors)
      if (T.wardOf(d.room) === w && !at.has(d.room)) {
        at.add(d.room);
        q.push(d.room);
      }
  assert(at.size === n, `ward ${w}: ${at.size} of ${n}`);
}
const h = T.room(T.home),
  far = h.doors[2].room,
  near = h.doors[3].room;
console.log(
  `${seen.size} rooms reached in ${Math.round(ms)} ms, ${T.made} wards made, farthest ${Math.max(...seen.values())} doors away; all doors lead back`,
);
console.log(
  `40000 checked: ${(doors / 40000).toFixed(2)} doors a room, ${self} open into their own room, ${restless} restless`,
  odd,
  kinds,
);
console.log(
  `home ${T.name(T.home)}; door C to ${T.name(far)}, ${Math.round(T.apart(T.home, far) / 1000)} km; door D to ${T.name(near)}, ${Math.round(T.apart(T.home, near))} m`,
);
