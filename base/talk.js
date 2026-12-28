// What someone says to a stranger who stops beside them: only what they could know, the way their side tells it.
import { hash } from './random.js';
import { YEAR, SEASONS } from './world.js';
// A setting may add its own: folks[id].first (how they greet one), words: { roads, ruins, stones }.
let w0 = null;
const place = id => w0.set.places[id]?.name ?? 'somewhere',
  folk = f => w0.def(f)?.name ?? 'nobody',
  cap = s => s[0].toUpperCase() + s.slice(1),
  road = id => w0.set.words?.roads?.[id] ?? 'the crossing',
  ruin = id => w0.set.words?.ruins?.[id] ?? 'the old stones';
export function ago(d, day) {
  const n = day - d,
    y = Math.round(n / YEAR);
  return n < 2
    ? 'yesterday'
    : n < 8
      ? 'a few days back'
      : n < 20
        ? 'a week or two back'
        : n < YEAR * 0.3
          ? 'not long ago'
          : n < YEAR * 0.8
            ? `last ${SEASONS[Math.floor((d % YEAR) / (YEAR / 4))]}`
            : y <= 1
              ? 'a year ago'
              : y < 9
                ? `${['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][y]} years ago`
                : 'long ago';
}
// One event as this person would put it. Null if they would not bring it up.
function tell(w, p, e) {
  const n = i => w.s.people[i]?.name ?? 'someone',
    us = p.folk,
    W = w.def(us)?.wants ?? {},
    t = ago(e.day, w.day),
    here = e.place === p.home,
    at = here ? 'here' : `at ${place(e.place)}`,
    why = e.why.map(i => w.event(i)).find(Boolean);
  switch (e.kind) {
    case 'bridge fell':
      return `The bridge went ${t}, when the river was up. ${W.free > 0.5 ? 'Half of what we sold went over it.' : 'You can still get across at the ford, when the water is low.'}`;
    case 'bridge mended':
      return `${us === e.folk ? 'We' : cap(folk(e.folk))} put new timber on the bridge ${t}. ${us === e.folk ? 'Four of us, and nobody else lifted a hand.' : 'I will give them that.'}`;
    case 'crossing taken':
      return us === e.folk
        ? `We keep ${road(e.road)} now. Somebody has to, or nobody would.`
        : `${cap(folk(e.folk))} sat down at ${road(e.road)} ${t} and called it theirs.`;
    case 'crossing left':
      return `There is nobody at ${road(e.road)} any more. ${us === e.folk ? 'We could not spare the people.' : 'They just stopped coming.'}`;
    case 'hunger':
      return here
        ? `There was nothing in the store ${t}. We boiled things I will not tell you about.`
        : `They went hungry ${at} ${t}, I heard.`;
    case 'drought':
      return w.set.words?.dry
        ? `The wells went low ${t}. We drew mud, and let it stand, and drank the top.`
        : `No rain to speak of ${t}. The barley stood as high as my hand and stopped.`;
    case 'hard winter':
      return w.set.words?.dry
        ? `It was so cold ${t} that the water skins split. You do not expect it here. That is how it gets you.`
        : `That was a hard winter, ${t}. The river froze at the edges.`;
    case 'blight':
      return here ? `The crop went black ${t}. The whole field, in a week.` : `Their crop failed ${at} ${t}.`;
    case 'flood':
      return !w.set.words?.dry && e.day > w.day - 20 ? 'The river is high. Keep off the ford.' : null;
    case 'sickness':
      return here
        ? `There was a fever here ${t}. ${e.brought ? 'It came in with the cart.' : 'It took who it liked.'}`
        : `I would stay away from ${place(e.place)}. There was fever.`;
    case 'died':
      if (e.by === 'you')
        return e.who.includes(p.partner) || p.parents.includes(e.who[0])
          ? `You killed ${n(e.who[0])}. I know your face.`
          : e.led
            ? e.led === us
              ? `Somebody walked in off the road and killed ${n(e.who[0])}. They looked like you.`
              : `${n(e.who[0])} is dead. A stranger did it, on foot. ${cap(folk(e.led))} have not been the same.`
            : here
              ? `A stranger killed ${n(e.who[0])} ${t}.`
              : null;
      return e.who.includes(p.partner) || e.who.some(i => p.parents.includes(i))
        ? `${n(e.who[0])} is over there, with the others. ${e.of === 'violence' ? 'I know who did it.' : cap(t) + '.'}`
        : e.led
          ? `${n(e.who[0])} is dead. ${cap(t)}.${e.led === us ? ' It has not been the same.' : ''}`
          : e.of === 'violence' && here
            ? `They killed ${n(e.who[0])} ${t}.`
            : null;
    case 'leads':
      return e.folk === us
        ? `${n(e.who[0])} speaks for us now. ${{ esteem: 'People asked, so.', strength: 'Nobody cared to argue.', age: 'The oldest does. It is simplest.' }[w.def(us).chooses]}`
        : `${n(e.who[0])} speaks for ${folk(e.folk)} these days.`;
    case 'fell apart':
      return e.folk === us
        ? `There is no ${folk(us).replace('the ', '')} any more. There is just whoever is left.`
        : `${cap(folk(e.folk))} came to nothing ${t}. ${why?.by === 'you' ? 'One after another they were killed, and then nobody would step up.' : 'Nobody was left to speak for them.'}`;
    case 'broke away':
      return e.folk === us
        ? `We answer to ${n(e.who[0])} now. We were ${folk(e.against)}, until ${t}.`
        : e.against === us
          ? `${n(e.who[0])} took ${place(e.place)} and half of us with it. ${cap(t)}.`
          : `${n(e.who[0])} has set up at ${place(e.place)}, against ${folk(e.against)}.`;
    case 'took over':
      return e.folk === us
        ? `${n(e.who[0])} runs this place. There was nobody else, and ${n(e.who[0])} had a sword.`
        : `Somebody called ${n(e.who[0])} runs ${place(e.place)} now. I had never heard of them either.`;
    case 'feud':
      return e.folk === us
        ? `${n(e.who[0])} and ${n(e.who[1])} both wanted it. It was settled outside, ${t}, with everyone watching.`
        : `They are at each other's throats ${at}.`;
    case 'took the creed':
      return e.who.includes(p.id)
        ? 'I was asleep my whole life. You are asleep now. You can hear it, if you stop.'
        : here
          ? `${n(e.who[0])} prays with ${folk(e.folk)} now. Gave away a good knife.`
          : null;
    case 'made':
      return e.who.includes(p.id) ? 'I WAS PUT TOGETHER HERE. SOME OF ME IS OLDER.' : null;
    case 'founded':
      return here
        ? `There was nothing here when we came. ${cap(t)}, that was.`
        : `There are people living at ${place(e.place)} now. From ${place(e.from)}, mostly.`;
    case 'settled again':
      return here
        ? 'There were houses standing here when we came. We do not talk about whose.'
        : `Someone has moved into ${place(e.place)} again.`;
    case 'abandoned':
      return `Nobody lives at ${place(e.place)} now. ${why?.kind === 'hunger' ? 'They had nothing left to eat.' : why?.kind === 'sickness' ? 'It was the fever.' : why?.kind === 'left' ? 'First one family went, and then the rest.' : 'The carts stopped coming, and then they stopped staying.'}`;
    case 'taken':
      return e.against === us
        ? here
          ? `This was ours. Look at what hangs on the pole.`
          : `${place(e.place)} was ours until ${t}.`
        : e.folk === us
          ? `We hold ${place(e.place)} now. It was coming to them.`
          : `${cap(folk(e.folk))} took ${place(e.place)} ${t}. Walked in with spears.`;
    case 'rising':
      return e.folk === us
        ? `They thought they could sit in our houses. We put them out ${t}.`
        : `They turned on us ${at} ${t}. We had fed them.`;
    case 'raid':
      return e.against === us
        ? `They came for the grain ${t}. ${cap(folk(e.folk))}. ${e.won === e.folk ? 'They got it.' : 'We sent them home with nothing.'}`
        : e.folk === us
          ? `We took back some of what we were owed ${t}.`
          : `${cap(folk(e.folk))} robbed ${place(e.place)} ${t}.`;
    case 'assault':
      return e.against === us ? `They came to take the place ${t}, and could not.` : null;
    case 'burnt':
      return here
        ? 'You can see where the houses were. We have not had the heart to clear it.'
        : `They burnt houses ${at} ${t}.`;
    case 'robbed':
      return e.against === us
        ? `Our cart was robbed on the road ${t}. I would not walk it alone.`
        : e.folk === us
          ? null
          : `A cart was robbed on the road ${t}.`;
    case 'skirmish':
    case 'fight at the crossing':
      return `There was a fight ${w.set.words?.roads?.[e.road] ? 'at ' + road(e.road) : e.road ? 'on the road' : 'out in the open'} ${t}. ${e.road || e.w > 1 ? 'Someone has piled stones where it was.' : e.folk === us || e.against === us ? (e.won === us ? 'They ran.' : 'We did not win it.') : 'We heard it from here.'}`;
    case 'gates shut':
      return e.folk === us
        ? `We do not sell to ${folk(e.against)}. Not since ${t}. ${why ? 'They know why.' : ''}`
        : e.against === us
          ? `${cap(folk(e.folk))} will not trade with us. Our cart came home as full as it went.`
          : null;
    case 'gates opened':
      return e.folk === us || e.against === us
        ? `We are trading with ${folk(e.folk === us ? e.against : e.folk)} again. For now.`
        : null;
    case 'peace':
      return e.folk === us || e.with === us
        ? `We have stopped fighting ${folk(e.folk === us ? e.with : e.folk)}. ${n(e.who[0])} and ${n(e.who[1])} shook hands on it. We will see.`
        : null;
    case 'help came':
      return here
        ? `${place(e.from)} sent us grain when we had none. I have not forgotten it.`
        : us === e.folk
          ? `We sent grain to ${place(e.place)} ${t}. You would do the same.`
          : null;
    case 'ruin opened':
      return W.wood > 0.5 && e.folk !== us
        ? `They are breaking up the old stones at ${ruin(e.ruin)}. Nobody made them stop, so they do not stop.`
        : e.folk === us
          ? `The iron comes from ${ruin(e.ruin)}. No, I do not know what it was for.`
          : null;
    case 'ruin empty':
      return e.folk === us ? `There is no more iron in ${ruin(e.ruin)}. We will have to open another.` : null;
    case 'woods felled':
      return W.wood > 0.5
        ? `Have you seen the hillside at ${place(e.place)}? It takes sixty years to grow that.`
        : null;
    case 'turned back':
      return here ? 'They turned our cart round at the crossing. Just turned it round.' : null;
    case 'refused':
      return here ? `Our cart got to ${place(e.to)} and they would not open.` : null;
    case 'left':
      return e.place === p.home
        ? `${n(e.who[0])}'s family has gone. ${e.to === w.set.mouth ? 'A long way. They will not be back.' : `To ${place(e.to)}, I think.`}`
        : e.to === p.home
          ? `${n(e.who[0])} came to us from ${place(e.place)}. Did not bring much.`
          : null;
    case 'newcomers':
      return e.who.includes(p.id) ? `We came from ${place(w.set.mouth)}. It is worse there.` : null;
    case 'wall raised':
      return here ? 'We did not use to need a fence.' : null;
    case 'married':
      return e.who.includes(p.id)
        ? `${n(e.who.find(i => i !== p.id))} and I have a roof of our own now.`
        : null;
    case 'born':
      return e.who.slice(1).includes(p.id) ? `We have a new one. ${n(e.who[0])}.` : null;
  }
  return null;
}
const FIRST = [
    'You are not from here.',
    'If you are selling, see whoever is by the store.',
    'Walk where you like. Touch nothing.',
  ],
  STONES = [
    'The old stones? They were here before anyone. Nobody asks.',
    'Somebody built all that, and then there was nobody. That is all anyone can tell you.',
    'Half this town is made of it. It was only standing there.',
  ];
// Those who are not quite people, or no longer quite like them, do not talk like the rest.
const MACHINE = [
  'YOU ARE SOFT. YOU ARE PERMITTED.',
  'WE KEEP THE HOURS. NOBODY ASKED US TO STOP.',
  'STATE A NUMBER. ANY NUMBER. THANK YOU.',
  'THERE WERE NINE HUNDRED OF US. THERE ARE FEWER.',
  'THIS HAND IS FROM ANOTHER. IT REMEMBERS SEWING.',
  'IRON IS BROUGHT. IRON IS WORN. IRON IS BROUGHT.',
  'WE DO NOT KNOW WHO WE ARE WAITING FOR.',
];
const ANCIENT = [
  'You are early. Or it is very late. Sit down or go away.',
  'I remember this as a sea. You will say that is not possible.',
  'I knew who built it. I have been careful to forget.',
  'Every few hundred years someone walks in with that look.',
  'Do not touch the lamp.',
  'They used to send us children to teach. Then they sent soldiers. Then nobody. It has been restful.',
];
const BELIEVER = [
  'Have you been still today?',
  'The machines have no one inside. Put your ear to one. Nothing. That is what we are afraid of.',
  'It is under the sand. It is very large, and it is not angry.',
  'Give away one thing before dark. It does not matter what.',
  'You have walked a long way to not hear it.',
];
const AFRAID = ['Please. I have not done anything.', 'Take it. Take whatever it is.', 'Stay away from me.'],
  HATES = [
    'You have some nerve, coming here.',
    'I know what you did. Everyone here knows.',
    'Walk out while you can still walk.',
  ];
export function talk(w, o, n) {
  w0 = w;
  const p = o.p,
    q = w.s.places[p.home],
    use = [],
    h = (i, k) => hash(p.id + i * 131, n + k * 17, 901),
    add = (v, t) => t && use.push([v, t]);
  if (w.age(p) < 14)
    return [
      'Are you a giant?',
      'I can run faster than you.',
      `I am ${Math.max(2, Math.floor(w.age(p)))}.`,
      'Have you been past the bridge? I am not allowed.',
      q?.hunger > 0.3 ? 'Have you got anything to eat?' : 'I found a green stone. You cannot have it.',
    ][Math.floor(h(1, 1) * 5)];
  const d = w.def(p.folk),
    kin = w.kin(p),
    you = w.you(p.folk),
    any = l => l[Math.floor(h(7, 3) * l.length)];
  if (you < -0.4)
    return any(kin === 'machine' ? ['YOU ARE NO LONGER PERMITTED.'] : p.bold > 0.5 ? HATES : AFRAID);
  if (kin === 'machine')
    return h(8, 1) < 0.25 && q?.stock.tools < 12
      ? 'WE ARE SHORT OF IRON. TWO OF US ARE BEING USED TO MEND THE OTHERS.'
      : any(MACHINE);
  if (kin === 'old') return any(ANCIENT);
  if (d.wants.creed && h(8, 2) < 0.6) return any(BELIEVER);
  if (you > 0.3 && h(8, 3) < 0.3) return 'It was you, was it not? We do not say so out loud. But thank you.';
  if (n === 0 && !o.party && h(0, 1) < 0.65) return any(d.first ?? w.def(d.from)?.first ?? FIRST);
  if (o.party) {
    const c = o.party,
      to = place(c.homeward ? c.from : c.to);
    add(
      3,
      {
        trade: c.homeward
          ? `Home to ${to}, with a lighter purse or a heavier one. Ask me there.`
          : `Taking this to ${to}. If they are buying.`,
        aid: `Grain for ${place(c.homeward ? c.from : c.to)}. They would starve else.`,
        leaving:
          c.to === w.set.mouth
            ? 'We are leaving. Do not go back there expecting supper.'
            : `We are going to ${to}. We could not stay.`,
        founding: `There is ground at ${to} that nobody is using. We mean to use it.`,
        mend: 'Timber for the bridge. Somebody has to.',
        claim: 'That crossing wants keeping. We are going to keep it.',
        patrol: 'Walking the road. That is all. Walking it.',
        band: c.homeward
          ? `Back to ${place(c.from)}. We have been out long enough.`
          : [
              'Looking for anything worth carrying.',
              'We go where there is something to find. Today it is that way.',
              'If you see anyone out here who is not us, tell us.',
              'Keep your hands where they are and we will get along.',
            ][c.id % 4],
        raid: c.homeward ? 'You did not see us.' : 'Get off the road.',
        war: c.homeward ? 'It is done.' : 'Go home, stranger. Today is not a day for walking.',
      }[c.kind],
    );
  }
  if (o.doing === 'post') {
    const r = w.s.roads[o.road];
    add(3, r.toll ? 'Carts pay. People on foot can go by.' : 'Nobody pays here. That is why we are here.');
  }
  if (q && !o.party) {
    if (q.hunger > 0.3)
      add(
        4,
        [
          'There is nothing to spare. I am sorry.',
          'We eat once a day now.',
          'The little ones have stopped asking.',
        ][Math.floor(h(2, 1) * 3)],
      );
    else if (w.days(p.home) < 12) add(3, 'What is in the store has to last, and it will not.');
    else if (w.days(p.home) > 70) add(1, 'It was a good year. The store is full to the door.');
    if (q.sick) add(4, 'Do not come close. Half of them are in bed.');
    if (p.folk !== q.folk && w.age(p) > 14)
      add(
        3,
        q.unrest > 0.4
          ? 'They count us at night. Let them count.'
          : 'I was born here. It was another flag then.',
      );
    const l = w.leader(p.folk);
    if (l && l !== p) {
      add(
        1,
        l.kind > 0.65
          ? `${l.name} is fair. You could do worse.`
          : l.bold > 0.7
            ? `${l.name} will get us all killed, or make us rich.`
            : l.greed > 0.7
              ? `Nothing gets past ${l.name}. Nothing with a price on it, anyway.`
              : null,
      );
      if (l.home !== p.home)
        add(0.5, `${l.name} is at ${place(l.home)}. We hear from them when they want something.`);
    } else if (l === p) add(3, 'They look at me when something goes wrong. I look at the sky.');
    for (const f in p.grudge) add(3, `I had kin who met ${folk(f)} on a bad day. I do not forget it.`);
    if (p.job === 'digger')
      add(
        1,
        'It comes out of the stone in rods, clean as bone. Whoever put it there knew what they were doing.',
      );
    if (p.job === 'farmer')
      add(
        0.8,
        [
          `${cap(SEASONS[w.season])} work is never done.`,
          w.season === 2
            ? 'If it stays dry until we have it in, we will be all right.'
            : 'Come back at harvest. It is worth seeing.',
        ][n % 2],
      );
    if (p.job === 'guard')
      add(
        1,
        w.s.folks[p.folk].weary > 0.3 ? 'I have had enough of this. We all have.' : 'Quiet. I like quiet.',
      );
    add(0.7, any(w.set.words?.stones ?? STONES));
  }
  if (o.world && w.set.near && h(9, 4) < 0.5) add(1.2, w.set.near(w, p, h));
  const heard = q
      ? Object.keys(q.heard)
          .map(i => w.event(+i))
          .filter(Boolean)
      : [],
    own = w.s.log.filter(e => e.who?.includes(p.id));
  for (const e of new Set([...heard, ...own])) {
    const age = (w.day - e.day) / YEAR;
    add(
      ((e.w === 3 ? 2.2 : e.w === 2 ? 1.5 : 0.8) *
        (e.place === p.home || e.who?.includes(p.id) ? 1.4 : 0.8)) /
        (1 + age * (e.w === 3 ? 0.25 : 0.9)),
      tell(w, p, e),
    );
  }
  if (!use.length) return 'Fair walking to you.';
  const seen = (w.told ??= new Map()).get(p.id) ?? [];
  w.told.set(p.id, seen);
  const fresh = use.filter(([, t]) => !seen.includes(t)),
    l = fresh.length
      ? fresh
      : [
          [1, 'That is all I know.'],
          [1, 'You walk a lot, for someone with nowhere to be.'],
        ];
  let k = h(5, 5) * l.reduce((a, b) => a + b[0], 0);
  const pick = l.find(([v]) => (k -= v) <= 0) ?? l[0];
  if (fresh.length) seen.push(pick[1]);
  return pick[1];
}
