// Do the peoples of a made-up realm hold together, and does anything happen to them? node ashlar/tools/realms.mjs [how many] [years]
import { registerHooks } from 'node:module';
const base = new URL('../../', import.meta.url).href;
registerHooks({
  resolve: (s, c, next) => (s.startsWith('base/') ? { url: base + s, shortCircuit: true } : next(s, c)),
});
const { World, YEAR } = await import('base/world.js'),
  { realm } = await import('../js/realm.js'),
  n = +process.argv[2] || 12,
  years = +process.argv[3] || 5,
  faults = [];
let ms = 0,
  empty = 0,
  moved = 0,
  places = 0;
const kinds = {};
for (let k = 0; k < n; k++) {
  const i = ((k * 7) % 23) - 8,
    j = ((k * 5) % 19) - 9,
    r = realm(k ? i : 0, k ? j : 0),
    w = new World(r.set, k + 1),
    t = performance.now(),
    start = Object.fromEntries(r.places.map(p => [p.id, w.s.places[p.id].folk]));
  w.advance(years * YEAR);
  ms += performance.now() - t;
  for (const p of r.places) {
    places++;
    const q = w.s.places[p.id];
    if (p.folk && !q.folk) empty++;
    if (start[p.id] !== q.folk) moved++;
    for (const g in q.stock) if (!(q.stock[g] >= 0)) faults.push(`${r.key} ${p.name}: ${g} is ${q.stock[g]}`);
  }
  for (const e of w.s.log)
    kinds[e.kind] = (kinds[e.kind] ?? 0) + (e.w > 1 || ['skirmish', 'met'].includes(e.kind));
  if (!w.living().length) faults.push(r.key + ': nobody left');
  if (r.set.roads.some(l => l.way.flat().some(v => !Number.isFinite(v))))
    faults.push(r.key + ': a road goes nowhere');
  if (k < 6)
    console.log(
      `${r.key}: ${Object.values(r.folks)
        .map(f => `${f.name} (${f.sort})`)
        .join(
          ', ',
        )}. ${r.places.map(p => p.name).join(', ')}. ${w.living().length} people after ${years} years. ${w
        .living()
        .slice(0, 4)
        .map(p => p.name)
        .join(', ')}`,
    );
}
console.log(
  `${n} realms, ${places} places, ${empty} left empty, ${moved} changed hands. ${(ms / n / years).toFixed(0)} ms for a realm's year.`,
  Object.entries(kinds)
    .filter(k => k[1])
    .sort((a, b) => b[1] - a[1])
    .map(k => k.join(' '))
    .join(', '),
);
console.log(faults.length ? faults.join('\n') : 'No faults.');
process.exit(faults.length ? 1 : 0);
