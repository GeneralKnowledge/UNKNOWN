// The list, and the game behind it. Whatever is ticked is built straight away and played by a robot behind the list, so by the
// time anyone presses Play it is already there.
import { Shell } from 'base/shell.js';
import { Sound } from 'base/sound.js';
import { Effects } from 'base/effects.js';
import { Frame } from 'base/frame.js';
import { Bench } from 'base/bench.js';
import { Tour } from 'base/tour.js';
import { LIST, START, barred, tick, mend, surprise, name, say } from './mix.js';
import { Sim } from './sim.js';
import { Bot } from './bot.js';
import { Online } from './online.js';
import { INK } from './ink.js';

const $ = id => document.getElementById(id),
  el = (tag, props = {}, ...kids) => {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...kids);
    return e;
  };
const sound = new Sound(),
  fx = new Effects(sound),
  loop = new Frame(),
  online = new Online(),
  looks = {};
let mix = mend(START),
  round = 0,
  best = {},
  sim = null,
  bot = null,
  view = null,
  job = 0,
  building = null,
  turned = 9,
  last = null;

// ---- building
const seed = () => {
  let h = 7;
  for (const c of `${name(mix)}/${mix.with === 'online' ? 0 : round}`)
    h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  return h / 4294967296;
};
// The two ways of drawing are only fetched when somebody ticks them.
async function look(k) {
  return (looks[k] ??= await (k === '3d'
    ? import('./solid.js').then(m => {
        const s = new m.Solid($('view'));
        return s;
      })
    : import('./paper.js').then(m => new m.Paper($('flat')))));
}
function build(now) {
  return (building = make(now));
}
async function make(now) {
  const n = ++job,
    want = mix;
  for (let k = 0; k < 2 && !looks[want.look]; k++) await new Promise(r => setTimeout(r));
  const v = await look(want.look);
  if (n !== job) return building;
  const s = new Sim(want, seed(), happen);
  if (!(await v.show(s, { now })) || n !== job) return building;
  v.onStep = side => {
    if (shell.playing)
      sound.step(want.world === 'city' ? 'stone' : want.world === 'moon' ? 'gravel' : 'sand', 0.9, {
        side,
        jog: true,
      });
  };
  if (want.look === '3d') await v.stage.compile?.().catch(() => {});
  if (n !== job) return building;
  sim = s;
  view = v;
  bot = new Bot(s);
  document.body.classList.toggle('two', want.look === '2d');
  update(0);
  draw(true);
}
let soon = 0;
const later = () => {
  clearTimeout(soon);
  building = new Promise(r => {
    soon = setTimeout(() => r(make()), 90);
  });
};

// ---- the list
const sheet = el('div', { id: 'sheet' }),
  list = el('form', { id: 'list' });
list.onsubmit = e => e.preventDefault();
function lay() {
  list.replaceChildren(
    ...LIST.map(g =>
      el(
        'fieldset',
        {},
        el('legend', {}, g.ask, ...(g.note ? [el('small', { textContent: g.note })] : [])),
        el(
          'div',
          { className: 'boxes' },
          ...g.of.map(([v, words]) => {
            const i = el('input', {
                type: g.many ? 'checkbox' : 'radio',
                name: g.id,
                id: `${g.id}-${v}`,
                value: v,
              }),
              l = el('label', { className: 'box', htmlFor: i.id }, i, el('span', {}, words, el('small')));
            i.onchange = () => {
              mix = tick(mix, g.id, v);
              round = 0;
              fx.play('tick');
              fill();
              later();
              shell.save();
            };
            return l;
          }),
        ),
      ),
    ),
  );
}
function fill() {
  for (const g of LIST)
    for (const [v] of g.of) {
      const i = $(`${g.id}-${v}`),
        no = v === 'online' && online.can === false ? 'not on this page' : barred(mix, g.id, v);
      i.checked = g.many ? mix[g.id].includes(v) : mix[g.id] === v;
      i.disabled = !!no;
      i.parentElement.querySelector('small').textContent =
        no ?? (v === 'online' ? 'meet whoever ticked the same' : '');
    }
  $('title').querySelector('p').textContent = say(mix);
}

// ---- what happens, to the ear and the eye
function happen(what, at, n) {
  if (bot && !shell.playing) {
    if (['gem', 'beat', 'stone', 'arch'].includes(what)) view?.burst(at, 7);
    return;
  }
  const d = Math.hypot(at.x - sim.st.x, (at.y ?? 0) - sim.st.y, at.z - sim.st.z),
    far = { far: d };
  if (what === 'stone') fx.note(n);
  else if (what === 'chime') fx.note(Math.round(Math.abs(at.x + at.z)) % 5);
  else if (what === 'land') {
    if (n > 4) fx.play('land', far);
  } else if (what === 'late' || what === 'beaten') fx.play('lost');
  else fx.play(what, far);
  if (['gem', 'stone', 'arch', 'heart'].includes(what)) view.burst(at, 9);
  if (what === 'beat') view.burst(at, 14, 6);
  if (what === 'won') {
    view.burst(at, 24, 9);
  }
  if (what === 'shut') {
    const d1 = sim.done,
      k = sim.level.need,
      l = [
        k.gems > d1.gems && `${k.gems - d1.gems} more to find`,
        k.foes > d1.foes && `${k.foes - d1.foes} still about`,
        k.stones > d1.stones && 'the stones to light',
        k.arches > d1.arches && 'gates to go through',
      ].filter(Boolean);
    shell.hint(`Not yet: ${l.join(', ')}.`, 4);
  }
  if (what === 'wrong')
    shell.hint(
      sim.level.side
        ? `Not that one. Look for ${sim.lit + 1} ${sim.lit ? 'dots' : 'dot'}.`
        : 'Not that one. Start again from one dot.',
      3,
    );
  if (what === 'won' || what === 'late' || what === 'beaten') setTimeout(card, 1100, what, sim);
}
const ICON = {
  heart:
    '<path fill="#ff5a5f" d="M12 21S2 14.500 2 8.200A5.200 5.200 0 0 1 12 6a5.200 5.200 0 0 1 10 2.200C22 14.500 12 21 12 21z"/>',
  gems: `<path fill="${INK.gem}" d="M12 1l8 11-8 11L4 12z"/>`,
  foes: `<ellipse cx="12" cy="14" rx="10" ry="8" fill="${INK.foe}"/><circle cx="8" cy="12" r="3" fill="#fff"/><circle cx="16" cy="12" r="3" fill="#fff"/>`,
  stones: `<circle cx="12" cy="12" r="10" fill="${INK.on}"/>`,
  arches: `<path fill="none" stroke="${INK.goal}" stroke-width="4" d="M4 22V12a8 8 0 0 1 16 0v10"/>`,
  clock:
    '<circle cx="12" cy="13" r="9" fill="#fff"/><path stroke="#1d2b52" stroke-width="2.500" d="M12 7v6l4 2"/>',
  others: '<circle cx="12" cy="7" r="5" fill="#9fd0ff"/><path fill="#9fd0ff" d="M2 23a10 9 0 0 1 20 0z"/>',
};
const score = el('div', { id: 'score' }),
  aim = el('div', { id: 'aim' }),
  over = el('div', { id: 'over', hidden: true });
let shown = '';
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function tally() {
  const d = sim.done,
    k = sim.level.need,
    parts = [];
  if (mix.does.includes('fight') || (sim.level.fallHurts && sim.level.pads))
    parts.push(['heart', sim.hearts, sim.hearts < 2]);
  for (const q of ['gems', 'foes', 'stones', 'arches']) if (k[q]) parts.push([q, `${d[q]} of ${k[q]}`]);
  if (sim.left !== null) parts.push(['clock', clock(Math.ceil(sim.left)), sim.left < 15]);
  if (mix.with === 'online') {
    const n = online.here.length;
    parts.push(['others', n ? `${n} here` : 'nobody yet']);
  }
  const now = JSON.stringify(parts);
  if (now === shown) return;
  shown = now;
  score.replaceChildren(
    ...parts.map(([i, t, low]) => {
      const s = el('span', { className: low ? 'low' : '' });
      s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[i]}</svg>`;
      s.append(String(t));
      return s;
    }),
  );
}
function card(how, of) {
  if (bot || of !== sim || !shell.playing || !sim.over) return;
  shell.playing = false;
  shell.hands.stop();
  document.body.classList.remove('play');
  $('hint').style.opacity = 0;
  const won = how === 'won',
    key = name(mix) + round,
    t = Math.round(sim.time * 10) / 10,
    better = won && (!best[key] || t < best[key]);
  if (better) {
    const had = Object.keys(best);
    if (had.length > 200) delete best[had[0]];
    best[key] = t;
  }
  const line = won
      ? `${clock(t)} on the clock${better ? '' : `, and your best here is ${clock(best[key])}`}.`
      : how === 'late'
        ? 'The clock ran out.'
        : 'That was your last heart.',
    b = (words, act, quiet) => {
      const q = el('button', { textContent: words, className: quiet ? 'quiet' : '' });
      q.onclick = () => {
        over.hidden = true;
        act();
      };
      return q;
    };
  over.replaceChildren(
    el(
      'div',
      {},
      el('h2', { textContent: won ? 'You did it!' : how === 'late' ? 'Out of time' : 'Ouch' }),
      el('p', { textContent: line }),
      el(
        'div',
        { className: 'row' },
        b(won ? 'Play it again' : 'Try again', start),
        ...(mix.with === 'online'
          ? []
          : [
              b(
                'Same boxes, new place',
                async () => {
                  round++;
                  await build();
                  start();
                },
                true,
              ),
            ]),
        b('Change the boxes', back, true),
      ),
    ),
  );
  over.hidden = false;
  over.querySelector('button').focus();
  shell.save();
}

// ---- playing
const touch = matchMedia('(pointer:coarse)').matches;
function how(m) {
  const looksRound = m.view === 'first' || m.view === 'third',
    car = m.who === 'car',
    wings = m.who === 'wings',
    up = wings
      ? m.view === 'above'
        ? ''
        : touch
          ? 'Hold Rise to climb.'
          : 'Hold Space to climb.'
      : touch
        ? 'Jump is on the right.'
        : 'Space jumps.',
    fire = m.does.includes('fight')
      ? touch
        ? 'Hold Throw to throw.'
        : looksRound
          ? 'Click or hold X to throw.'
          : 'Hold X to throw.'
      : '';
  return [
    touch
      ? `Left thumb ${car ? 'drives' : 'moves'}${looksRound ? ', right thumb looks' : ''}.`
      : m.view === 'side'
        ? 'A and D, or the arrows, to move.'
        : `W A S D or the arrows to ${car ? 'drive' : 'move'}${looksRound ? ', the mouse to look' : ''}.`,
    up,
    fire,
  ]
    .filter(Boolean)
    .join(' ');
}
function aimOf(m) {
  const l = {
      collect: 'pick up the gold',
      fight: 'beat them all',
      puzzle: 'step on the stones in order, one dot first',
      race: 'beat the clock',
    },
    d = ['collect', 'fight', 'puzzle', 'race'].filter(k => m.does.includes(k)).map(k => l[k]);
  if (!m.does.length) return 'Nothing to win here. Go and look around.';
  const s = d.length
    ? `${d.length > 1 ? d.slice(0, -1).join(', ') + ' and ' + d.at(-1) : d[0]}, then get to the flag.`
    : 'Get to the flag.';
  return s[0].toUpperCase() + s.slice(1);
}
function start() {
  bot = null;
  sim.reset();
  if (view.follow) view.camera0 = true;
  view.fresh = true;
  turned = 9;
  shown = '';
  over.hidden = true;
  document.body.classList.remove('listing');
  const h = shell.hands,
    wings = mix.who === 'wings';
  h.grab = sim.looks;
  $('keys').textContent = how(mix);
  aim.hidden = !(mix.view === 'first' && mix.does.includes('fight'));
  shell.acts.jump.hidden = wings && mix.view === 'above';
  shell.acts.jump.textContent = wings ? 'Rise' : 'Jump';
  shell.acts.fire.hidden = !mix.does.includes('fight');
  shell.play();
  shell.hint(`${aimOf(mix)} ${how(mix)}`, 7);
  if (mix.with === 'online')
    online.join(name(mix), mix.who).then(ok => {
      if (!ok && shell.playing)
        shell.hint('Nobody can be reached from this page, so you are on your own for now.', 5);
    });
  else online.leave();
}
async function go() {
  const g = $('go');
  if (g.dataset.busy) return;
  sound.vol = shell.prefs.vol;
  sound.start();
  g.dataset.busy = 1;
  const wait = setTimeout(() => (g.textContent = 'One moment'), 120);
  let was;
  do {
    was = building;
    await was;
  } while (was !== building);
  clearTimeout(wait);
  g.textContent = 'Play';
  delete g.dataset.busy;
  start();
}
function back() {
  online.leave();
  view.others([]);
  shell.title();
  over.hidden = true;
  document.body.classList.add('listing');
  sim.reset();
  bot = new Bot(sim);
  view.fresh = true;
  if (view.follow) view.camera0 = true;
  sound.start();
  return false;
}

let still = false; // the game in hand is left exactly as it is while a test gets ready
function update(dt) {
  if (!sim || still) return;
  const h = shell.hands,
    playing = shell.playing;
  let want;
  turned += dt;
  if (playing) h.poll(dt);
  if (bot) {
    want = bot.want(Math.max(dt, 1e-4));
    if (sim.over || sim.time > 150) {
      sim.reset();
      bot = new Bot(sim);
      view.fresh = true;
      if (view.follow) view.camera0 = true;
    }
  } else if (playing) {
    const w = h.want();
    want = {
      x: w.x,
      z: w.z,
      jump: h.held('Space', 'jump', 'pad0', ...(mix.view === 'side' ? ['KeyW', 'ArrowUp'] : [])),
      fire: h.held('KeyX', 'KeyJ', 'fire', 'pad2', 'pad7', ...(sim.looks ? ['mouse'] : [])),
    };
    // seen from behind, the camera comes round by itself when it is left alone
    if (mix.view === 'third' && mix.who !== 'car' && turned > 1.3 && w.z < 0.35 && Math.abs(w.x) > 0.2)
      sim.st.yaw -= w.x * 0.9 * dt;
    if (mix.view === 'third' && turned > 1.6) sim.st.pitch += (0 - sim.st.pitch) * (1 - Math.exp(-dt * 0.8));
  }
  if (want && dt > 0) sim.step(dt, want);
  if (playing && mix.with === 'online') {
    online.tell(dt, sim.st, sim.p.face);
    view.others(online.others());
  }
  view.update(dt);
  if (playing) tally();
  const v = sim.p.speed / sim.B.v;
  sound.update({
    gust: mix.world === 'moon' ? 0 : 0.16 + (mix.who === 'wings' ? 0.25 * v : 0),
    storm: 0,
    inside: 0,
    slide: 0,
    hum: 0,
    high: 0.4,
  });
  engine(playing && mix.who === 'car' ? v : -1);
}
let motor = null;
function engine(v) {
  const c = sound.ctx;
  if (!c || (!motor && v < 0)) return;
  if (!motor) {
    const o = c.createOscillator(),
      o2 = c.createOscillator(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    o.type = 'sawtooth';
    o2.type = 'square';
    f.type = 'lowpass';
    g.gain.value = 0;
    for (const q of [o, o2]) {
      q.connect(f);
      q.start();
    }
    f.connect(g);
    g.connect(sound.out);
    motor = { o, o2, f, g };
  }
  const t = c.currentTime,
    n = Math.max(0, v);
  motor.o.frequency.setTargetAtTime(48 + 85 * n, t, 0.08);
  motor.o2.frequency.setTargetAtTime(24 + 42 * n, t, 0.08);
  motor.f.frequency.setTargetAtTime(220 + 700 * n, t, 0.1);
  motor.g.gain.setTargetAtTime(v < 0 ? 0 : 0.028 + 0.03 * n, t, 0.1);
}
function draw(full) {
  if (!view || !sim) return;
  const s = view.stage ?? view.flat;
  if (!s.fixed) s.size.scale = loop.size.scale;
  stand.draw(full);
  loop.size.px = s.size.px;
}

// ---- title, menu, saving
const shell = new Shell({
  id: 'picker-1',
  title: 'What do you want to play?',
  line: '',
  touchHow: '',
  keysHow: '',
  rest: false,
  buttons: [
    ['jump', 'Jump'],
    ['fire', 'Throw'],
  ],
  look: (dx, dy) => {
    if (!sim?.looks) return;
    turned = 0;
    if (mix.who !== 'car') sim.st.yaw -= dx;
    sim.st.pitch = Math.max(-1.3, Math.min(1.3, sim.st.pitch - dy));
  },
  onPlay: () => {
    sound.vol = shell.prefs.vol;
    sound.start();
    if (sim && !document.body.classList.contains('listing')) document.body.classList.add('play');
  },
  onPause: () => {
    engine(-1);
    sound.mute(true);
    if (document.body.classList.contains('listing')) shell.title();
  },
  report: () => loop.report(),
  test: () => tester,
  extras: [
    {
      label: 'Start again',
      buttons: [
        [
          'From the beginning',
          () => {
            sim.reset();
            shown = '';
            view.fresh = true;
            if (view.follow) view.camera0 = true;
          },
        ],
      ],
    },
  ],
});
{
  const t = $('title'),
    r = t.querySelector('.row'),
    dice = el('button', { id: 'dice', type: 'button', className: 'quiet', textContent: 'Surprise me' });
  dice.onclick = () => {
    mix = surprise();
    round = 0;
    fill();
    later();
    shell.save();
  };
  sheet.append(...t.childNodes);
  t.append(sheet);
  r.before($('test0'), list);
  r.insertBefore(dice, $('again'));
  document.body.append(score, aim, over);
}
shell.onVolume = v => sound.setVolume(v);
shell.state = () => ({ mix, round, best });
addEventListener('keydown', e => {
  if (!over.hidden && e.code === 'Escape') {
    over.hidden = true;
    back();
  }
});
async function begin() {
  const s = shell.load(),
    saved = !!s?.mix;
  if (saved) {
    mix = mend(s.mix);
    round = Number.isInteger(s.round) ? s.round : 0;
    best = s.best && typeof s.best === 'object' ? s.best : {};
  }
  lay();
  fill();
  online.reach().then(fill);
  $('fade').style.opacity = 0;
  await build();
  let was;
  do {
    was = building;
    await was;
  } while (was !== building);
  shell.open({ saved, go: 'Play', home: 'Change the boxes', onAgain: () => {}, onHome: back });
  const g = $('go'),
    a = $('again');
  g.textContent = 'Play';
  g.onclick = go;
  a.textContent = 'Clear';
  a.hidden = !saved;
  a.onclick = () => {
    mix = mend(START);
    round = 0;
    fill();
    later();
    shell.save();
  };
  if (!window.BASE_TEST)
    loop.run(dt => {
      if (!shell.paused && over.hidden) {
        update(dt);
        draw(false);
      }
      return shell.playing;
    });
}
// Views for the checks and the speed test: a few very different mixes, each played by the robot for a moment.
const SCENES = [
  ['A third-person platformer in the desert', {}],
  ['First person in green hills', { view: 'first', world: 'green', does: ['fight', 'collect'] }],
  ['A car on snow at sunset', { who: 'car', world: 'snow', time: 'sunset', does: ['race'] }],
  ['Flying over islands', { who: 'wings', world: 'islands', does: ['jump', 'collect'] }],
  [
    'The city from above at night',
    { view: 'above', world: 'city', time: 'night', does: ['fight', 'puzzle'] },
  ],
  ['Side-on on the moon', { view: 'side', world: 'moon', does: ['jump', 'fight'] }],
  ['2D platformer', { look: '2d', view: 'side', world: 'green', does: ['jump', 'fight', 'collect'] }],
  ['2D from above, snow', { look: '2d', view: 'above', world: 'snow', does: ['fight', 'puzzle', 'collect'] }],
  [
    '2D car at sunset',
    { look: '2d', view: 'side', who: 'car', world: 'desert', time: 'sunset', does: ['collect'] },
  ],
  [
    '2D city at night',
    { look: '2d', view: 'above', who: 'car', world: 'city', time: 'night', does: ['race'] },
  ],
];
async function show(m, seconds = 2) {
  mix = mend({ ...START, ...m });
  fill();
  if (last !== name(mix)) {
    await build(true);
    last = name(mix);
  }
  still = false;
  sim.reset();
  bot = new Bot(sim);
  for (let i = 0; i < seconds * 60; i++) sim.step(1 / 60, bot.want(1 / 60));
  view.camera0 = view.fresh = true;
  update(1 / 60);
  draw(true);
}
// ---- the automatic test: the robot plays each of those, then a few mixes nobody has thought of, and two are walked by thumb
// There are two ways of drawing and one frame loop; the test sees them as one.
const stand = new (class {
  get now() {
    return view.stage ?? view.flat;
  }
  get renderer() {
    return this.now.renderer;
  }
  get marks() {
    return this.now.marks;
  }
  get casc() {
    return this.now.casc;
  }
  get size() {
    return loop.size;
  }
  set watch(f) {
    loop.watch = f;
  }
  set hold(f) {
    loop.hold = f;
  }
  draw(full) {
    view.draw(full);
  }
})();
const tester = new Tour({
  game: 'picker',
  shell,
  bench: new Bench({ stage: stand, scenes: [], update, draw, keep }),
  at: () => [sim.st.x, sim.st.z],
  more: () => ({ mix: name(mix), boxes: sim.level.boxes.length }),
  wrong: () => !Number.isFinite(sim.st.y + sim.p.speed) && 'the height or speed has stopped being a number',
  stops,
});
function stops() {
  const play = (n, m) => ({ name: n, go: 'stay', seconds: 9, set: () => show(m, 0.5) }),
    walk = (n, m) => ({
      name: n,
      go: 'jog',
      seconds: 10,
      async set() {
        await show({ does: [], ...m }, 0);
        bot = null;
        sim.reset();
      },
    });
  const odd = Array.from({ length: 5 }, (_, i) => play(`Surprise ${i + 1}`, surprise()));
  return [
    ...SCENES.map(([n, m]) => play(n, m)),
    walk('By thumb, from behind', { world: 'green' }),
    walk('By thumb, in first person', { view: 'first', world: 'city' }),
    walk('By thumb, a car', { who: 'car', world: 'snow' }),
    ...odd,
  ];
}
function keep() {
  const was = { mix, round, sim, bot, view },
    listed = document.body.classList.contains('listing'),
    others = mix.with === 'online' && !listed;
  online.leave();
  still = true;
  document.body.classList.remove('listing');
  return async () => {
    still = false;
    job++;
    ({ mix, round, sim, bot, view } = was);
    last = null;
    fill();
    await view.show(sim, { now: true });
    view.camera0 = view.fresh = true;
    document.body.classList.toggle('two', mix.look === '2d');
    document.body.classList.toggle('listing', listed);
    shown = '';
    if (others) online.join(name(mix), mix.who).catch(() => {});
    view.update(0);
    draw(true);
  };
}
window.game = {
  tester,
  get st() {
    return sim?.st ?? {};
  },
  get sim() {
    return sim;
  },
  get view() {
    return view;
  },
  get stage() {
    return view?.stage ?? view?.flat;
  },
  get mix() {
    return mix;
  },
  shell,
  online,
  update,
  draw,
  show,
  go,
  back,
  list: LIST,
  canvas: () => $(mix.look === '2d' ? 'flat' : 'view'),
  scenes: () => SCENES.map(([n, m]) => ({ name: n, set: () => show(m) })),
};
begin();
