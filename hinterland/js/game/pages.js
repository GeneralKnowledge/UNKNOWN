// The pages one can open: what to build, who thinks what of the traveller and what has happened, and the map.
import { YEAR } from 'base/world.js';
import { RANKS } from 'base/trade.js';
import { Leaf } from 'base/leaf.js';
import { Chart } from 'base/chart.js';
import * as atlas from '../atlas.js';
import { POWERS } from '../powers.js';
import { told } from '../told.js';

const SIDE = { throne: 'throne', free: 'free' };

export function pages(g) {
  const { st, shell, craft, errands, standing, ledger, roads, date, soar, foothold, visit } = g;
  const plans = new Leaf({
    title: 'Build something',
    onShut: () => shell.play(),
    lines: () => [
      {
        text: `You have ${st.bag.wood} wood. A plan costs nothing: peg it out, then bring the wood a piece at a time.`,
        small: 'Nobody needs you to build anything.',
      },
      ...craft.plans().flatMap(p => [
        { head: `${p.name[0].toUpperCase()}${p.name.slice(1)}, ${p.wood} wood` },
        p.why
          ? { text: p.why }
          : {
              act: [
                p.kind === 'fire' ? 'Light it here' : 'Peg it out here',
                () => {
                  shell.play();
                  p.act();
                },
              ],
            },
      ]),
    ],
  });
  // Who thinks what of the traveller, and why; and what has happened lately.
  const leaf = new Leaf({
    title: 'You, and the world',
    onShut: () => shell.play(),
    lines: () => {
      const l = [],
        T = roads.trade,
        now = date(),
        name = id => roads.name1(id),
        ago = d => {
          const n = Math.round(now - d);
          return n < 1
            ? 'today'
            : n < 2
              ? 'yesterday'
              : n < YEAR
                ? `${n} days ago`
                : n < 2 * YEAR
                  ? 'last year'
                  : `${Math.floor(n / YEAR)} years ago`;
        },
        { bag } = st;
      l.push({
        text: `You are carrying ${[bag.food && `${bag.food} of food`, bag.wood && `${bag.wood} of wood`, bag.coin && `${bag.coin} in coin`, st.sword === 2 ? 'the flaming axe' : st.sword && (st.blade?.name ?? 'a sword'), st.wear && (st.coat?.name ?? 'armour'), ...errands.loads()].filter(Boolean).join(', ') || 'nothing'}.`,
      });
      const asked = errands.notes();
      if (asked.length) l.push({ head: 'What you have been asked' }, ...asked.map(text => ({ text })));
      l.push({ head: 'Who thinks what of you' });
      if (st.evil > 0.08)
        l.push({
          text:
            st.evil > 0.5
              ? 'People have heard what you do to those who never harmed you.'
              : 'There is some talk about what you have done to people who never harmed you.',
          small: 'Nobody but the Takers likes that. It fades slowly.',
        });
      for (const id of standing.ids) {
        const v = standing.of(id),
          p = POWERS[id],
          deeds = SIDE[id]
            ? ledger
                .deeds({ by: 'you' }, 60)
                .filter(e => e.to === id || roads.sideOf(e.to) === id)
                .slice(0, 3)
            : [],
          why = deeds.map(e => told(e, name, ago(e.day)));
        for (const o of standing.ids)
          if (o !== id) {
            const f = standing.feels(id, o),
              n = (st.fame[o] ?? 0) - 0.32;
            if (n > 0.03 && f < -0.2) why.push(`You are friendly with ${POWERS[o].name}.`);
          }
        const h = SIDE[id] ? T.heat(id) : 0,
          r = T.rank(h);
        if (r >= 0) why.push(`You are wanted. The next to come: ${RANKS[r].name}.`);
        l.push(
          { head: p.short },
          { text: `${p.short} ${standing.word(v, p.many)}.`, mark: v, small: why.join(' ') },
        );
      }
      l.push({ head: 'What has happened lately' });
      const news = ledger.deeds(
        {
          kind: [
            'war',
            'peace',
            'taken',
            'crowned',
            'slain',
            'overthrown',
            'died',
            'broken',
            'went over',
            'hungry',
            'sacked',
            'armoury burnt',
            'left empty',
            'settled',
            'accused',
            'trader killed',
            'road given up',
            'bad harvest',
            'murdered',
          ],
        },
        14,
      );
      for (const e of news) l.push({ text: told(e, name, ago(e.day)) });
      if (!news.length) l.push({ text: 'Nothing anybody talks about.' });
      return l;
    },
  });
  // The map. Everything is on it already; what has been found could be all there is, one day.
  const chart = new Chart({
    paint: atlas.paint,
    things: (...a) => {
      const o = atlas.things(...a);
      o.places.unshift(...(g.friends?.marks() ?? []));
      o.places.push(...errands.marks());
      return o;
    },
    about: atlas.about,
    me: () => st,
    first: { x: 2300, z: 800, wide: 20000 },
    key: [
      ['#334f29', 'Forest'],
      ['#8e9852', 'Grass'],
      ['#d0a470', 'Desert with towns'],
      ['#e2c28c', 'Old desert'],
    ],
    onShut: () => shell.play(),
    acts: [
      [
        'Fly over it',
        p => {
          shell.play();
          shell.blink(() => soar(p.x, p.z, p.mark === 'land' ? 2500 : 220));
        },
      ],
      [
        'Go there',
        p => {
          shell.play();
          shell.blink(() => {
            const q = foothold(p.x + (p.name && p.mark !== 'land' ? 26 : 0), p.z + (p.mark ? 12 : 0));
            visit({ ...q, yaw: Math.atan2(q.x - p.x, q.z - p.z), pitch: 0 });
          });
        },
      ],
    ],
  });
  return { plans, leaf, chart };
}
