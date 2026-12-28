// What people do to the building: is it kept, does it change only what it should, and do braced doors still make sense?
// node building/tools/works.mjs
import { register } from 'module';
register(
  'data:text/javascript,' +
    encodeURIComponent(
      `export async function resolve(s, c, n) { return s.startsWith('base/') ? n(new URL('../../' + s, ${JSON.stringify(import.meta.url)}).href, c) : n(s, c); }`,
    ),
);
const { build } = await import('../js/rooms.js'),
  { Topology, dice, reach } = await import('../js/topology.js'),
  { Works, YIELDS, BUILD, CARRY } = await import('../js/works.js');
const T = new Topology(),
  r = dice(5);
let bad = 0;
const check = (ok, what) => {
  if (!ok) {
    bad++;
    console.log('FAULT', what);
  }
};

// Braces. Hold doors at random, at random tides, in many wards; every door must still lead back at every tide, and every room be reached.
let held = 0;
for (let n = 0; n < 1500; n++) {
  const w = n ? Math.floor(r() * 2 ** 40) : T.homeWard,
    W = new Works(T),
    size = T.ward(w).rooms.length;
  W.pack.metal = 1e6;
  for (let k = 0; k < 4; k++) {
    const tide = r.int(0, 5),
      l = [];
    for (let i = 0; i < size; i++)
      W.room(w * 32 + i, tide).doors.forEach((to, j) => {
        if (to.restless) l.push([w * 32 + i, j, to]);
      });
    if (!l.length) break;
    if (r() < 0.6) {
      check(W.brace(...r.of(l)), 'brace');
      held++;
    } else if (W.held.size) {
      const [a, b] = r
        .of([...W.held.keys()])
        .split(':')
        .map(Number);
      W.unbrace(a, b);
    }
    for (let t = 0; t < 6; t++)
      for (let i = 0; i < size; i++)
        W.room(w * 32 + i, t).doors.forEach((to, j) => {
          const back = W.room(to.room, t).doors[to.door];
          if (back.room !== w * 32 + i || back.door !== j)
            check(false, `${T.name(w * 32 + i)} door ${j} at tide ${t} does not lead back`);
        });
    for (const [a, b] of W.held) {
      const [x, i] = a.split(':').map(Number),
        to = W.room(x, 3).doors[i];
      check(`${to.room}:${to.door}` === b, 'a braced door moved');
    }
  }
  if (n % 10 === 0) {
    const S = { room: (id, t) => W.room(id, t) },
      at = new Set([w * 32]),
      q = [w * 32];
    for (const id of q)
      for (const d of S.room(id, 1).doors)
        if (T.wardOf(d.room) === w && !at.has(d.room)) {
          at.add(d.room);
          q.push(d.room);
        }
    check(at.size === size, `ward ${w} fell apart`);
  }
}
console.log(`${held} doors braced: every door leads back, every room is reached`);

// Taking apart: the thing goes, whole, and nothing else in the room moves.
const ids = [...reach(T, T.home, { limit: 500 }).keys()],
  key = q => JSON.stringify([q.o, q.u, q.v, q.m, q.c]);
let taken = 0,
  kinds = new Set();
for (const id of ids) {
  const rec = T.room(id),
    A = build(rec, i => T.room(rec.doors[i].room));
  if (!A.items.length) continue;
  const pick = [...new Set([r.int(0, A.items.length - 1), r.int(0, A.items.length - 1), A.items.length - 1])];
  for (const it of A.items) {
    kinds.add(it.k);
    check(it.k === 'carton' || it.k === 'fern' || YIELDS[it.k], `nothing said about taking a ${it.k} apart`);
    check(it.lo[0] < it.hi[0] && it.to[0] > it.from[0], `${it.k} has no size`);
  }
  const mine = new Set(pick.flatMap(i => A.quads.slice(A.items[i].from[0], A.items[i].to[0]))),
    left = A.quads.filter(q => !mine.has(q)).map(key),
    thing = { k: 'crate', x: 0, y: 0, z: 0, q: r.int(0, 3) },
    B = build(rec, i => T.room(rec.doors[i].room), {
      gone: pick.map(i => [i, A.items[i].k]),
      put: [],
      doors: {},
    });
  const got = B.quads.map(key);
  check(
    got.length === left.length && got.every((q, i) => q === left[i]),
    `${T.name(id)} ${rec.kind}: something else changed`,
  );
  taken += pick.length;
  const C = build(rec, i => T.room(rec.doors[i].room), {
    gone: [[0, 'no such thing']],
    put: [thing],
    doors: { 0: { bar: 1, lock: 1 } },
  });
  check(
    C.items[0] && !C.items[0].gone && C.items.at(-1).own === thing,
    'a record that no longer fits was used',
  );
  check(C.quads.length > A.quads.length, 'nothing was built');
}
console.log(`${taken} things taken out of ${ids.length} rooms, one by one: ${[...kinds].sort().join(', ')}`);

// Kept, and given back.
const W = new Works(T),
  id = ids[7],
  sum = o => Object.values(o).reduce((a, b) => a + b, 0),
  start = { ...W.pack };
const lamp = { k: 'lamp', x: 1, y: 0, z: 2, q: 1 },
  bed = { k: 'bed', x: 0, y: 0, z: 0, q: 0 };
check(W.put(id, lamp), 'lamp');
W.gain({ wood: 9 });
check(W.put(id, bed, [1, 0, 1, 0]), 'bed');
check(W.fit(id, 0, 'bar'), 'bar');
check(W.fit(id, 1, 'lock'), 'lock');
check(!W.put(id, { k: 'nothing', ...lamp, k: 'crate' }) || W.pack.wood >= 0, 'cost');
const X = new Works(T);
X.load(JSON.parse(JSON.stringify(W.save())));
check(JSON.stringify(X.save()) === JSON.stringify(W.save()), 'not kept as it was');
check(X.bed?.room === id, 'the bed is forgotten');
const crate = { k: 'crate', x: 0, y: 0, z: 0, q: 0 };
W.gain({ wood: 30 });
const before = sum(W.pack);
W.stow(crate, true);
check(W.stored(crate) === Math.min(80, before) && sum(W.pack) === before - W.stored(crate), 'stowed');
W.stow(crate, false);
check(sum(W.pack) === Math.min(CARRY, before), 'took out');
const Y = new Works(T);
Y.put(id, lamp);
Y.fit(id, 0, 'bar');
Y.pick(id, lamp);
Y.unfit(id, 0, 'bar');
check(JSON.stringify(Y.pack) === JSON.stringify(start), 'not all given back');
check(!Y.save().rooms.length, 'an empty record is kept');
for (const s of [undefined, null, {}, { rooms: 3 }, { rooms: [] }]) new Works(T).load(s);
console.log(bad ? `${bad} faults` : 'What is built is kept, and comes back whole');
process.exitCode = bad ? 1 : 0;
