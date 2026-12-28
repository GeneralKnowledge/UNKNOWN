// The boxes on the list, what each one means, and which cannot go together.
// A mix is what is ticked: { look, view, who, does: [...], world, time, hard, with }.
export const LIST = [
  {
    id: 'look',
    ask: 'How it looks',
    of: [
      ['3d', '3D'],
      ['2d', '2D'],
    ],
  },
  {
    id: 'view',
    ask: 'Where you see it from',
    of: [
      ['first', 'First person'],
      ['third', 'Third person'],
      ['above', 'From above'],
      ['side', 'Side-on'],
    ],
  },
  {
    id: 'does',
    ask: 'What kind of game',
    note: 'Tick as many as you like, or none and just wander',
    many: true,
    of: [
      ['jump', 'Platformer'],
      ['fight', 'Shooter'],
      ['race', 'Race the clock'],
      ['collect', 'Treasure hunt'],
      ['puzzle', 'Puzzle'],
    ],
  },
  {
    id: 'who',
    ask: 'What you are',
    of: [
      ['foot', 'On foot'],
      ['car', 'A car'],
      ['wings', 'Something that flies'],
    ],
  },
  {
    id: 'world',
    ask: 'Where',
    of: [
      ['desert', 'Desert'],
      ['green', 'Green hills'],
      ['snow', 'Snow'],
      ['islands', 'Islands'],
      ['city', 'City'],
      ['moon', 'The moon'],
    ],
  },
  {
    id: 'time',
    ask: 'When',
    of: [
      ['day', 'Day'],
      ['sunset', 'Sunset'],
      ['night', 'Night'],
    ],
  },
  {
    id: 'hard',
    ask: 'How hard',
    of: [
      ['easy', 'Easy'],
      ['medium', 'Medium'],
      ['hard', 'Hard'],
    ],
  },
  {
    id: 'with',
    ask: 'Who with',
    of: [
      ['alone', 'On your own'],
      ['online', 'MMO'],
    ],
  },
];
export const START = {
  look: '3d',
  view: 'third',
  does: ['jump', 'collect'],
  who: 'foot',
  world: 'desert',
  time: 'day',
  hard: 'easy',
  with: 'alone',
};
const has = (id, v) => LIST.find(g => g.id === id).of.some(o => o[0] === v);

// Why a box cannot be ticked just now, or null. There is only one such rule: a flat picture has no inside to look out from.
export const barred = (mix, id, v) =>
  id === 'view' && mix.look === '2d' && (v === 'first' || v === 'third') ? 'needs 3D' : null;
// Ticks a box and puts right whatever that rules out.
export function tick(mix, id, v) {
  const m = { ...mix, does: [...mix.does] };
  if (id === 'does') m.does = m.does.includes(v) ? m.does.filter(d => d !== v) : [...m.does, v];
  else m[id] = v;
  return mend(m);
}
// Any old or broken list becomes one that works.
export function mend(m) {
  const o = { ...START };
  for (const g of LIST)
    if (g.many)
      o[g.id] = g.of
        .map(q => q[0])
        .filter(v => (Array.isArray(m?.[g.id]) ? m[g.id].includes(v) : START[g.id].includes(v)));
    else if (has(g.id, m?.[g.id])) o[g.id] = m[g.id];
  if (barred(o, 'view', o.view)) o.view = 'side';
  return o;
}
export function surprise(r = Math.random) {
  const m = {};
  for (const g of LIST)
    m[g.id] = g.many ? g.of.map(o => o[0]).filter(() => r() < 0.45) : g.of[Math.floor(r() * g.of.length)][0];
  if (!m.does.length) m.does = ['jump'];
  m.with = 'alone';
  return mend(m);
}
// Everyone who ticks the same boxes gets the same name, and so the same place.
export const name = m =>
  [m.look, m.view, m.who, m.does.join('-') || 'wander', m.world, m.time, m.hard].join('.');
// The game in a sentence.
export function say(m) {
  const d = m.does,
    kinds = {
      jump: 'platformer',
      fight: 'shooter',
      race: 'race',
      collect: 'treasure hunt',
      puzzle: 'puzzle',
    },
    l = d.map(k => kinds[k]);
  const what = l.length ? (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]) : 'wander',
    view = { first: 'first-person ', third: 'third-person ', above: 'seen from above', side: 'side-on ' }[
      m.view
    ];
  const adj = `${m.hard === 'medium' ? '' : m.hard + ' '}${m.view === 'above' ? '' : view}${m.look.toUpperCase()}`,
    who = { foot: 'on foot', car: 'in a car', wings: 'on the wing' }[m.who],
    where = {
      desert: 'in the desert',
      green: 'in green hills',
      snow: 'in the snow',
      islands: 'among islands',
      city: 'in a city',
      moon: 'on the moon',
    }[m.world],
    when = { day: 'by day', sunset: 'at sunset', night: 'at night' }[m.time];
  return `${/^[aeiou]/i.test(adj) ? 'An' : 'A'} ${adj} ${what}${m.view === 'above' ? ' seen from above' : ''}, ${who} ${where} ${when}.`;
}
