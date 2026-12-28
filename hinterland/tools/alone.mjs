// Years go by with nobody there, and then: what happened? node hinterland/tools/alone.mjs [years] [which world] [chronicle.md]
// The same rules as in the game (base/trade.js), on the game's own map, with no traveller in it at all.
import { registerHooks } from 'node:module';
import fs from 'node:fs';
const root = new URL('../../', import.meta.url).href;
registerHooks({
  resolve: (s, c, next) =>
    /^(base|desert|ashlar|valley|weald)\//.test(s) ? { url: root + s, shortCircuit: true } : next(s, c),
});
const { net } = await import('../js/roads.js'),
  { Trade } = await import('base/trade.js'),
  { Ledger } = await import('base/ledger.js'),
  { YEAR } = await import('base/world.js'),
  { told } = await import('../js/told.js'),
  [, , years = 5, seed = 1, file] = process.argv;
export function run(seed, years, gangs = true) {
  const set = net(),
    ledger = new Ledger(),
    all = [],
    t = performance.now();
  ledger.onNote = e => all.push(e);
  const w = new Trade(set, ledger, +seed);
  if (!gangs) {
    w.s.gangs = [];
    set.lairs.length = 0;
  }
  const start = structuredClone(w.s.nodes),
    track = [];
  for (let d = 1; d <= years * YEAR; d++) {
    w.advance(d);
    if (d % (YEAR / 4) === 0)
      track.push({
        d,
        folk: set.nodes.filter(n => n.kind !== 'city').reduce((v, n) => v + w.s.nodes[n.id].folk, 0),
        food: set.nodes.reduce((v, n) => v + w.s.nodes[n.id].stock.food, 0),
        men: w.sides.map(s => Math.round(w.s.sides[s].men)),
        arms: w.sides.map(s => Math.round(w.s.sides[s].arms)),
        gangs: w.s.gangs.length,
        tally: { ...w.s.tally },
        held: w.sides.map(
          s =>
            set.nodes.filter(n => n.kind === 'town' && w.s.nodes[n.id].side === s && w.s.nodes[n.id].folk > 0)
              .length,
        ),
      });
  }
  return {
    set,
    w,
    all,
    start,
    track,
    ms: performance.now() - t,
    state: JSON.stringify(w.s).length,
    book: JSON.stringify(ledger.s).length,
  };
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const R = run(seed, +years),
    { set, w, all, start, track } = R,
    name = id => w.node[id]?.name ?? set.sides[id]?.name ?? w.s.names?.[id] ?? id,
    count = k => all.filter(e => [].concat(k).includes(e.kind)).length,
    L = [],
    say = s => L.push(s),
    when = d =>
      `Year ${Math.floor(d / YEAR) + 1}, ${['spring', 'summer', 'autumn', 'winter'][Math.floor((d % YEAR) / (YEAR / 4))]}`;
  const calm = run(seed, +years, false),
    last = track.at(-1),
    T = last.tally,
    C = calm.track.at(-1).tally,
    moves = all.filter(e => ['went over', 'taken'].includes(e.kind)),
    wars = all.filter(e => e.kind === 'war'),
    ends = all.filter(e => e.kind === 'peace');
  say(`# ${years} years with nobody there (world ${seed})`);
  say('');
  say('## Which places grew and which shrank');
  for (const n of set.nodes.filter(n => n.kind === 'town')) {
    const a = start[n.id],
      b = w.s.nodes[n.id];
    say(
      `- ${n.name}: ${Math.round(a.folk)} people, then ${Math.round(b.folk)}${b.folk === 0 ? ', left empty' : ''}`,
    );
  }
  const F = set.nodes.filter(n => n.kind === 'farm');
  say(
    `- Farms worked: ${F.length} at first, ${F.filter(n => w.s.nodes[n.id].folk > 0).length} at the end. Left empty ${all.filter(e => e.kind === 'left empty' && e.to.includes(':farm')).length} times, settled again ${all.filter(e => e.kind === 'settled' && e.to.includes(':farm')).length} times.`,
  );
  say('');
  say('## Whether trade survived');
  say(
    `- ${T.carts} carts set out, ${T.sold} arrived, ${T.lost} were robbed. Roads were given up for a while ${count('road given up')} times.`,
  );
  say(
    `- Carts arriving, year by year: ${Array.from({ length: years }, (_, i) => (track[i * 4 + 3]?.tally.sold ?? 0) - (track[i * 4 - 1]?.tally.sold ?? 0)).join(', ')}`,
  );
  say('');
  say('## Who held what');
  say(
    `- Towns held, ${set.sides.throne.name} against ${set.sides.free.name}: ${track
      .filter((_, i) => i % 4 === 3)
      .map(t => t.held.join(' to '))
      .join(', ')}`,
  );
  for (const e of moves) say(`- ${told(e, name, when(e.day))}`);
  say('');
  say('## Wars');
  if (!wars.length) say('- None.');
  wars.forEach((e, i) => {
    const p = ends[i];
    say(
      `- ${told(e, name, when(e.day))} ${p ? `It lasted ${p.day - e.day} days.` : 'It was not over at the end.'}`,
    );
  });
  say('');
  say('## People who mattered');
  for (const e of all.filter(e => ['crowned', 'slain', 'died', 'overthrown'].includes(e.kind)))
    say(`- ${told(e, name, when(e.day))}`);
  say(
    `- Drivers killed on the road: ${count('trader killed')}. Relatives who swore to find whoever did it: ${count('sworn')}.`,
  );
  say('');
  say('## What the robbers did to the economy');
  say(
    `- Gangs that gathered: ${count('gathered') + 3}. Broken up: ${count('broken')}. Still out there: ${w.s.gangs.length}.`,
  );
  say(
    `- The same world without any robbers: ${C.sold} carts arrived instead of ${T.sold}, and ${calm.track.at(-1).folk.toFixed(0)} people lived in the towns and farms at the end instead of ${last.folk.toFixed(0)}.`,
  );
  say('');
  say('## The chronicle');
  for (const e of all.filter(e => e.w > 1 && !['trader killed'].includes(e.kind)))
    say(`- ${told(e, name, when(e.day))}`);
  console.log(L.slice(0, file ? 9999 : 9999).join('\n'));
  console.log(
    `\n${set.nodes.length} places, ${set.roads.length} roads, ${set.lairs.length} lairs; ${R.ms.toFixed(0)} ms; state ${R.state} B, book ${R.book} B; men ${last.men} arms ${last.arms}; ${JSON.stringify(Object.fromEntries([...new Set(all.map(e => e.kind))].map(k => [k, count(k)])))}`,
  );
  if (file) fs.writeFileSync(file, L.join('\n') + '\n');
  if (!T.sold || w.s.parties.some(p => !Number.isFinite(p.x + p.z))) process.exitCode = 1;
}
