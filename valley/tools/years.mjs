// The question the living valley has to answer: leave, let time pass, come back. Has anything that matters changed?
// Runs many valleys with nobody in them. node valley/tools/years.mjs [how many] [years] [first seed], or `story <seed> [years]` for one valley's history with its reasons.
import { registerHooks } from 'node:module';
const root = new URL('../../', import.meta.url).href;
registerHooks({
  resolve: (s, c, next) => (s.startsWith('base/') ? { url: root + s, shortCircuit: true } : next(s, c)),
});
const { World, YEAR, SEASONS } = await import('base/world.js'),
  { setting } = await import('../js/folk.js'),
  args = process.argv.slice(2);
const when = d => `year ${Math.floor(d / YEAR) + 1}, ${SEASONS[Math.floor((d % YEAR) / (YEAR / 4))]}`;
if (args[0] === 'story') {
  const w = new World(setting, +args[1] || 1);
  w.advance(YEAR * (+args[2] || 8));
  const name = i => w.s.people[i]?.name ?? 'someone',
    say = e =>
      [
        e.kind,
        e.who && e.who.map(name).join(' and '),
        e.of && 'of ' + e.of,
        e.place,
        e.folk && 'by ' + e.folk,
        (e.against ?? e.with) && 'against ' + (e.against ?? e.with),
        e.road,
        e.ruin,
      ]
        .filter(Boolean)
        .join(', ');
  for (const e of w.s.log.filter(e => e.w === 3)) {
    console.log(`${when(e.day)}: ${say(e)}`);
    for (const c of w.chain(e.id).slice(1, 7))
      console.log('   ' + '  '.repeat(c.d) + `because (${when(c.e.day)}) ${say(c.e)}`);
  }
  process.exit();
}
const N = +args[0] || 12,
  years = +args[1] || 8,
  first = +args[2] || 1,
  face = w => {
    const p = Object.entries(w.s.places).filter(([id]) => id !== setting.mouth),
      r = w.s.roads.bridge;
    return {
      banners: p.map(([id, q]) => id + q.folk).join(),
      houses: p.map(([, q]) => q.houses - q.burnt).join(),
      leaders: Object.keys(w.s.folks)
        .map(f => w.s.folks[f].leader)
        .join(),
      crossings: Object.values(w.s.roads)
        .map(q => q.holder)
        .join(),
      bridge: r.whole < 0.35,
      graves: p.map(([, q]) => q.graves).join(),
    };
  };
const spans = { 'a month': 24, 'a year': YEAR, 'five years': YEAR * 5 },
  seen = {},
  ends = new Set(),
  found = {
    'left empty after its trade was cut': [],
    'grew after taking a crossing': [],
    'led by someone because the last one died': [],
  };
let faults = 0,
  least = 99,
  most = 0;
const fault = (k, t) => {
  faults++;
  console.log(`seed ${k}: ${t}`);
};
for (let k = first; k < first + N; k++) {
  const w = new World(setting, k),
    at = {},
    track = [];
  for (let d = 0; d <= years * YEAR; d += 12) {
    w.advance(d);
    at[d] = face(w);
    track.push([d, Object.fromEntries(Object.keys(setting.folks).map(f => [f, w.folk(f).length]))]);
    const n = w.living().length;
    least = Math.min(least, n);
    most = Math.max(most, n);
    for (const [id, q] of Object.entries(w.s.places)) {
      if (![...Object.values(q.stock), q.coin, q.hunger, q.woods].every(Number.isFinite))
        fault(k, `${id} has stopped being a number on day ${d}`);
      if (Object.values(q.stock).some(v => v < -0.01)) fault(k, `${id} owes stores on day ${d}`);
      if (q.folk && !w.at(id).length && !w.s.parties.some(c => c.to === id) && d % 2 === 1)
        fault(k, `${id} flies a banner over nobody`);
    }
    for (const p of w.living())
      if (typeof p.away === 'number' && !w.s.parties.some(c => c.id === p.away))
        fault(k, `${p.name} is lost on day ${d}`);
  }
  for (const [name, n] of Object.entries(spans))
    for (let d = YEAR; d + n <= years * YEAR; d += 48) {
      const a = at[d],
        b = at[d + n];
      if (!b) continue;
      for (const what of Object.keys(a)) {
        const s = ((seen[name] ??= {})[what] ??= [0, 0]);
        s[1]++;
        if (a[what] !== b[what]) s[0]++;
      }
      const s = (seen[name]['anything at all'] ??= [0, 0]);
      s[1]++;
      if (Object.keys(a).some(q => a[q] !== b[q])) s[0]++;
    }
  ends.add(at[years * YEAR].banners);
  for (const e of w.s.log) {
    if (
      e.kind === 'abandoned' &&
      w
        .chain(e.id, 5)
        .some(c =>
          ['turned back', 'refused', 'gates shut', 'bridge fell', 'robbed', 'crossing taken'].includes(
            c.e.kind,
          ),
        )
    )
      found['left empty after its trade was cut'].push(k);
    if (e.kind === 'leads' && e.why.some(i => w.event(i)?.kind === 'died'))
      found['led by someone because the last one died'].push(k);
    if (e.kind === 'crossing taken') {
      const n = d => track.findLast(t => t[0] <= d)?.[1][e.folk];
      if (e.day + YEAR * 2 <= years * YEAR && n(e.day + YEAR * 2) >= n(e.day) + 3)
        found['grew after taking a crossing'].push(k);
    }
  }
  if (k < first + 2) {
    const a = new World(setting, k),
      half = Math.floor((years * YEAR) / 2) + 0.37;
    a.advance(half);
    const b = new World(setting, 0, JSON.parse(a.save()));
    b.advance(years * YEAR);
    if (b.save() !== w.save()) fault(k, 'saved half way and read back, it goes another way');
  }
}
console.log(
  `${N} valleys, ${years} years each. People: never fewer than ${least} or more than ${most}. Different endings: ${ends.size}.`,
);
for (const [name, o] of Object.entries(seen))
  console.log(
    `After ${name} away: ` +
      Object.entries(o)
        .map(([q, [a, b]]) => `${q} ${Math.round((a / b) * 100)}%`)
        .join(', '),
  );
for (const [q, l] of Object.entries(found))
  console.log(
    `${q}: ${l.length} times, in ${new Set(l).size} valleys (${[...new Set(l)].slice(0, 8).join(', ')})`,
  );
console.log(faults ? `${faults} faults` : 'No faults.');
process.exit(faults ? 1 : 0);
