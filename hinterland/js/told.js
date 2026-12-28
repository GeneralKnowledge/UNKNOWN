// What is written in the book of what happened (base/ledger.js), said in words. name(id): what a place, a side or a gang is called.
import { RANKS } from 'base/trade.js';
const who = (id, name) => (id === 'you' ? 'you' : id ? name(id) : 'nobody knows who'),
  HEIR = {
    ruler: {
      good: 'They say this one is fair.',
      bad: 'Nobody says anything about this one out loud.',
      middling: 'Nobody expects much either way.',
    },
    commander: {
      good: 'The guards stand straighter already.',
      bad: 'The guards are not impressed.',
      middling: 'The guards are waiting to see.',
    },
  },
  SEAT = { ruler: 'ruler', commander: 'commander' };
export function told(e, name, when) {
  const by = who(e.by, name),
    to = who(e.to, name),
    at = when ? when + ': ' : '',
    up = s => at + s[0].toUpperCase() + s.slice(1);
  switch (e.kind) {
    case 'robbed':
      return up(
        e.by === 'you'
          ? `you robbed a cart belonging to ${to}.`
          : `a cart ${e.node ? `from ${name(e.node)} ` : ''}was robbed${e.dead > 0 ? `, and ${e.dead} died` : ''}.`,
      );
    case 'fight':
      return up(`${by} fought ${to}${e.dead ? ` and ${e.dead} died` : ''}.`);
    case 'gathered':
      return up(`${e.name ?? 'a gang'} took to the wild.`);
    case 'broken':
      return up(`${e.name ?? 'a gang'} was broken up${e.by ? ` by ${by}` : ' by hunger'}.`);
    case 'asked':
      return up(`${e.name} asked you to find out what became of a cart, for ${to}.`);
    case 'given a gift':
      return up(`${e.by} gave you ${e.name}.`);
    case 'stopped waiting':
      return up(`${e.by} stopped waiting by the road outside ${to}.`);
    case 'built':
      return up(`${by} built ${e.what === 'bridge' ? 'a bridge' : `a ${e.what}`}.`);
    case 'moved in':
      return up(`${e.name} moved into an empty cabin.`);
    case 'given':
      return up(`${by} let ${e.name} keep a cabin.`);
    case 'left':
      return up(`${e.name} moved on.`);
    case 'settled land':
      return up(`${e.name} began to farm new land.`);
    case 'claimed':
      return up(`${by} took a ${e.what} that was yours.`);
    case 'cleared':
      return up(`${by} met ${e.n} people in the deep forest who will not wait there again.`);
    case 'murdered':
      return up(`${by} killed ${e.name} in ${to}.`);
    case 'killed':
      return up(`${by} killed ${e.name}, who worked at ${to}.`);
    case 'helped':
      return up(`${by} fought beside ${to}.`);
    case 'fed':
      return up(`${by} brought food to ${to} when there was none.`);
    case 'bad harvest':
      return up('the rains failed, and there was little to bring in.');
    case 'hungry':
      return up(`${name(e.to)} was going hungry.`);
    case 'road given up':
      return up(`${e.name} of ${name(e.by)} would not take the road any more.`);
    case 'left empty':
      return up(`the last people left ${name(e.to)}.`);
    case 'settled':
      return up(`people settled in ${name(e.to)} again.`);
    case 'trader killed':
      return up(`${e.name}, who drove for ${name(e.to)}, was killed on the road${e.by ? ` by ${by}` : ''}.`);
    case 'sworn':
      return up(
        `${e.name} of ${name(e.by)} went after ${to}, for ${e.of}, their ${e.is === 'son' || e.is === 'daughter' ? 'parent' : e.is === 'father' || e.is === 'mother' ? 'child' : e.is === 'cousin' ? 'cousin' : 'kin'}.`,
      );
    case 'sent':
      return up(`${name(e.by)} sent ${RANKS[e.rank]?.name ?? 'somebody'} after ${to}.`);
    case 'accused':
      return up(`${name(e.by)} found its dead, and the men of ${to} standing over them.`);
    case 'slain':
      return up(`${e.name}, ${SEAT[e.what]} of ${to}, was killed by ${by}.`);
    case 'died':
      return up(`${e.name}, ${SEAT[e.what]} of ${to}, died at ${e.age}.`);
    case 'overthrown':
      return up(`${e.by} put ${e.name} out and took ${to}.`);
    case 'crowned':
      return up(`${e.name} became ${SEAT[e.what]} of ${name(e.by)}. ${HEIR[e.what][e.sort]}`);
    case 'arms stolen':
      return up(`arms were stolen from ${to}.`);
    case 'armoury burnt':
      return up(`the armoury of ${to} burnt.`);
    case 'war':
      return up(`${by} went to war with ${to}.`);
    case 'peace':
      return up(
        `${by} and ${to} stopped fighting${e.won ? `, with ${name(e.won)} on top` : ', both worn out'}.`,
      );
    case 'marched':
      return up(`${e.n} marched out of ${by}, for ${name(e.node)}.`);
    case 'goods returned':
      return up(`${by} brought ${to} the ${e.what} it had lost${e.half ? ', or half of it' : ''}.`);
    case 'goods sold':
      return up(`${e.what} with the marks of ${to} on it was sold in ${name(e.node)}.`);
    case 'blamed':
      return up(
        `a badge of the guards of ${by} was found beside a robbed cart, and ${to} would like to know why.`,
      );
    case 'cheated':
      return up(`${by} kept money that belonged to ${to}.`);
    case 'plot shown':
      return up(`${by} was caught trying to set ${to} against its own city.`);
    case 'taken':
      return up(`${by} took ${name(e.node)} from ${to}.`);
    case 'sacked':
      return up(`${by} got into ${to} and emptied its armoury.`);
    case 'went over':
      return up(
        `${name(e.by)} had enough of ${name(e.from)}${e.name ? ` and of ${e.name}` : ''}, and went over to ${to}.`,
      );
    default:
      return up(`${e.kind}.`);
  }
}
