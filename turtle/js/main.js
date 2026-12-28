// Turtle Day: hundreds of hatchlings, one beach, one gull. The world is run by shared/room.js, on a server or, when
// there is none, in this page. This file is what a player sees and does. What every game shares is in base/.
import * as THREE from 'base/vendor/three.module.min.js';
import { Stage, TOUCH } from 'base/stage.js';
import { sandV } from 'base/glsl.js';
import { Shell } from 'base/shell.js';
import { Follow } from 'base/follow.js';
import { Prints } from 'base/prints.js';
import { Sound } from 'base/sound.js';
import { Bench, show } from 'base/bench.js';
import { Tour } from 'base/tour.js';
import { Quality } from 'base/quality.js';
import { smooth, lerp } from 'base/random.js';
import { sample, ground, out, waterAt, beat, swash, HOME, thingsAt, away } from './shared/beach.js';
import {
  afloat,
  STEP,
  SPRINT,
  DIVE,
  BITE,
  NEST,
  LAND,
  SWIM,
  AIR,
  STUN,
  HELD,
  DEAD,
  SAFE,
  FIELDS,
  newborn,
  move,
} from './shared/move.js';
import { packInput, packVoice, readSnap, round, SNAP, VOICE, VERSION } from './shared/wire.js';
import { Room } from './shared/room.js';
import { company } from './shared/bot.js';
import { SOAR, LINE, DIVEAT, CARRY, EAT, STUCK, CLIMB } from './shared/hunters.js';
import { Link } from 'base/net/link.js';
import { Clock, Mine, Theirs } from 'base/net/predict.js';
import { Voice, canOpus } from 'base/net/voice.js';
import { Sea, beachF } from './sea.js';
import { bodies, SHELLS } from './critters.js';
import { things, Bits } from './things.js';
import { Deep } from './deep.js';
import { Noises } from './noises.js';
import { Hud, CALLS } from './hud.js';
import { tour, wrong } from './tour.js';

const $ = id => document.getElementById(id),
  wrap = a => a - 6.2831853 * Math.round(a / 6.2831853),
  SEAWARD = -Math.PI / 2,
  any = l => l[Math.floor(Math.random() * l.length)];
const st = { x: -262, y: 0, z: 0, yaw: SEAWARD, pitch: -0.12, T: 0.02 };
const stage = new Stage($('view'), {
    sample,
    out,
    wind: [0.5, 0.86],
    land: { v: sandV, f: beachF() },
    tall: 160,
    dust: [0.62, 0.6, 0.58],
    haze: 0.01,
    gain: 1.08,
    uniforms: { uBeat: { value: 0 } },
  }),
  { eye, U } = stage;
U.uCover.value.set(0.3, 1500, 0.1, 0.3);
U.uGust.value = 0.12;
stage.sky.moonBright = 0;
const sea = new Sea(stage);
U.uBeat = stage.land.material.uniforms.uBeat = sea.beat;
const crew = bodies(stage, 320, TOUCH ? 36 : 70);
things(stage);
const deep = new Deep(stage, TOUCH),
  bits = new Bits(stage, TOUCH ? 800 : 1500);
// The track of a hatchling: commas from the flippers either side of a smooth drag.
const prints = new Prints(stage, TOUCH ? 2600 : 5200, {
  size: [0.42, 0.34],
  shape:
    'float shape(vec2 p){float a=abs(p.x),d=.75*(1.-smoothstep(.10,.30,a));vec2 q=vec2(a-.68,p.y+.35-1.1*(a-.68)*(a-.68)-(p.x>0.?.0:.35));return max(d*(1.-smoothstep(.75,1.,abs(p.y))),1.-smoothstep(.10,.22,length(q*vec2(.55,1.35))));}',
});
const camera = new Follow(eye, { far: 7.1, head: 0.92 }),
  sound = new Sound(),
  noises = new Noises(sound);
noises.eye = eye;

// A phone that falls behind gives up fine bodies and sharp shadows before it gives up frames.
let fine = TOUCH ? 36 : 70;
const quality = new Quality(
  stage,
  {
    plants: v => {
      fine = Math.round((TOUCH ? 36 : 70) * v);
    },
    shadows: v => stage.shadowSize(v),
    clouds: () => {},
  },
  { start: 'high' },
);

// ---- the world as this page knows it
const others = new Map(),
  cards = new Map(),
  gulls = [],
  beasts = new Map(),
  calls = new Map(),
  cups = [],
  tmp = {},
  at = { x: 0, y: 0, z: 0 };
let link = null,
  room = null,
  bots = null,
  online = false,
  id = 0,
  clock = new Clock(),
  mine = fresh(),
  simT = 0,
  due = 0,
  unsent = [],
  phase = 'hatch',
  left = 10,
  runs = 420,
  home = 0,
  alive = 0,
  watch = 0,
  diedAt = -99,
  free = 0,
  heldAt = null,
  ghost = true,
  tiredSaid = 0,
  joined = false,
  wantHelp = 0;
function fresh() {
  return new Mine({
    step: move,
    fields: FIELDS,
    state: { ...newborn({ x: -262, y: ground(-262, 0) }), state: DEAD },
    dt: STEP,
  });
}
const here = () => (online ? performance.now() / 1000 : simT),
  told =
    new URLSearchParams(location.search).get('server') ??
    document.querySelector('meta[name=turtle-server]')?.content,
  server =
    told === 'same' ? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/play` : told;
const voice = new Voice({ send: (codec, d) => link?.send(packVoice(codec, d)), changed: () => micShow() });
let opus = false;
canOpus().then(v => (opus = v));

function leave() {
  link?.close();
  link = null;
  room = bots = null;
  others.clear();
  cards.clear();
  beasts.clear();
  gulls.length = 0;
  cups.length = 0;
  calls.clear();
  clock = new Clock();
  mine = fresh();
  unsent = [];
  id = 0;
  joined = false;
  heldAt = null;
  watch = 0;
  hud?.fresh();
}
const hello = extra =>
  link.send({ t: 'hello', v: VERSION, name: hud.me.name, look: hud.me.look, opus, ...extra });
function alone({ n = TOUCH ? 170 : 240, looking = false, ...o } = {}) {
  // a beach in this page, the other turtles led by the computer
  leave();
  online = false;
  document.body.classList.add('solo');
  ghost = looking;
  room = new Room({ hatch: 3.2, solo: true, ...o });
  bots = company(room, n);
  link = new Link(hear, () => {});
  link.near(room);
  hello({ ghost: looking });
}
function dial() {
  leave();
  online = true;
  document.body.classList.remove('solo');
  ghost = false;
  link = new Link(hear, (s, why) => {
    if (s === 'open') {
      others.clear();
      cards.clear();
      mine = fresh();
      clock = new Clock();
      hello();
    } else if (s === 'lost') {
      hud.say('Lost the beach. Looking for it again', 9, 8);
      others.clear();
    } else if (s === 'refused') hud.say(`${why}. You can still practise alone from the pause menu`, 10, 20);
  });
  link.dial(server);
  hud.say('Finding the beach', 5, 6);
}

function hear(m) {
  if (m instanceof Uint8Array) {
    if (m[0] === SNAP) snap(readSnap(m));
    else if (m[0] === VOICE) {
      const who = m[1] | (m[2] << 8);
      voice.hear(who, m[3], m.slice(4), placeOf(who));
    }
    return;
  }
  const e = EVENTS[m.t];
  if (e) e(m);
}
const placeOf = who => (who === id ? st : (others.get(who)?.now ?? null)),
  name = who => (who === id ? 'You' : (cards.get(who)?.name ?? 'A hatchling')),
  dist = p => (p ? Math.hypot(p.x - eye.x, p.z - eye.z) : 1e9);
function snap(s) {
  clock.heard(s.now, here());
  const was = mine.state.state,
    now = s.me.state,
    ok = now === LAND || now === SWIM || now === AIR || now === STUN;
  mine.heard(s.me, s.ack, ok && was !== HELD);
  free = s.free;
  if (now === HELD) {
    heldAt = s.me;
    mine.off = { x: 0, y: 0, z: 0 };
  } else heldAt = null;
  if (was !== now && now === SAFE) {
    diedAt = here();
  }
  if (now !== was && (now === NEST || (was >= DEAD && now < DEAD))) {
    camera.snap();
    st.yaw = SEAWARD;
    st.pitch = -0.17;
    mine.off = { x: 0, y: 0, z: 0 };
    mine.was = { ...mine.state };
  }
  for (const t of s.turtles) {
    if (t.id === id) continue;
    let o = others.get(t.id);
    if (!o)
      others.set(
        t.id,
        (o = {
          id: t.id,
          ph: Math.random() * 6,
          go: 0,
          wa: 0,
          dig: 0,
          roll: 0,
          way: 0,
          now: { x: t.x, y: 0, z: t.z },
          move: new Theirs(),
          px: t.x,
          pz: t.z,
        }),
      );
    o.move.heard(s.now, t);
    o.s = t;
  }
  s.gulls.forEach((g, i) => {
    const o = (gulls[i] ??= {
      move: new Theirs(),
      beat: 0,
      amp: 0.4,
      fold: 0,
      legs: 0,
      head: 0,
      bill: 0,
      now: { x: g.x, y: g.y, z: g.z },
    });
    if (o.s && o.s.state !== g.state) o.since = here();
    o.move.heard(s.now, g);
    o.s = g;
  });
  gulls.length = s.gulls.length;
  for (const b of s.beasts) {
    let o = beasts.get(b.id);
    if (!o)
      beasts.set(
        b.id,
        (o = { move: new Theirs(), ph: 0, go: 0, up: 0, hold: 0, now: { x: b.x, y: b.y, z: b.z } }),
      );
    o.move.heard(s.now, b);
    o.s = b;
  }
}

// ---- what is told as it happens, and what the documentary makes of it
const EVENTS = {
  welcome(m) {
    id = m.id;
    joined = true;
    for (const c of m.all) cards.set(c.id, c);
    stagey(m);
    if (!ghost) {
      if (m.phase === 'run') hud.say('You arrive late, as your mother did', 3);
      if (m.solo)
        setTimeout(
          () =>
            shell.playing && hud.say('A practice beach. The other hatchlings are led by the computer', 2, 5),
          6500,
        );
    }
  },
  old() {
    hud.say('This page is older than the beach. Load it again', 10, 60);
  },
  came(m) {
    cards.set(m.p.id, m.p);
  },
  gone(m) {
    others.delete(m.id);
    cards.delete(m.id);
  },
  laid(m) {
    stagey(m);
    hud.fresh();
    home = 0;
    if (shell.playing && !ghost)
      hud.say(
        any([
          'Dawn. Beneath the sand, something very small has made a decision',
          'In a few seconds, hundreds of lives begin. Most of them briefly',
          'The hatchlings have waited sixty days for this. The gull has waited longer',
        ]),
        4,
        5,
      );
  },
  round(m) {
    stagey(m);
    home = 0;
    cups.length = 0;
    hud.fresh();
    others.clear();
    bits.list.length = 0;
  },
  run(m) {
    stagey(m);
    if (!ghost) {
      hud.big('Go! To the sea!', 2);
      if (shell.playing)
        setTimeout(
          () =>
            shell.playing &&
            phase === 'run' &&
            hud.say(
              TOUCH
                ? 'Push the stick all the way to sprint. Dig hides you from the gull'
                : 'Shift sprints. Space digs in, which hides you from the gull',
              2,
              6,
            ),
          2300,
        );
    }
  },
  hatch(m) {
    const p = placeOf(m.id);
    if (!p) return;
    const n = m.id === id ? mine.state : p,
      y = ground(n.x, n.z);
    cups.push([n.x, y + 0.12, n.z, (m.id * 2.4) % 6.28, m.id]);
    if (dist(p) < 60) {
      bits.puff(n.x, y + 0.5, n.z, 9, { c: [0.85, 0.82, 0.74], size: 0.12, up: 6, v: 3 });
      bits.puff(n.x, y + 0.2, n.z, 8, { size: 0.14, up: 4 });
      noises.crack(n);
    }
  },
  dive(m) {
    const g = gulls[m.gull - 1];
    if (g) {
      noises.cry(g.now, 'dive');
      g.bill2 = 1;
    }
    if (m.who === id)
      hud.say(
        any([
          'It has seen you',
          'The gull has chosen. It is you',
          'Of everyone on this beach, it picked you',
        ]),
        6,
        2.2,
      );
    else if (near(m.who, 26)) hud.say(`The gull is coming for ${name(m.who)}`, 3, 2.2);
  },
  feint(m) {
    if (m.who === id) hud.say('It was bluffing. It is coming straight back', 7, 2.5);
    noises.cry(gulls[0]?.now ?? eye, 'laugh');
  },
  baffled(m) {
    if (m.who === id)
      hud.say(any(['It has lost you. Stay down a moment', 'Hidden. The gull is furious']), 4, 3);
  },
  miss(m) {
    const p = { x: m.x, y: ground(m.x, m.z), z: m.z };
    if (m.wet) {
      noises.splash(p, 3);
      splash(p, 3);
    } else {
      noises.thud(p, 1.6);
      bits.puff(p.x, p.y + 0.3, p.z, 44, { size: 0.17, up: 8, v: 7, wide: 2 });
      bits.puff(p.x, p.y + 1, p.z, 12, { size: 2, a: 0.5, up: 2, v: 5, g: 0, grow: 1.5, life: 1.4, wide: 2 });
      shake(dist(p), 20);
    }
    if (m.who === id)
      hud.say(
        any([
          'Missed! It is stuck in the sand. Run!',
          'The gull has dived head first into Portugal. Run!',
          'You dodged a seagull. Your ancestors would be stunned',
        ]),
        7,
        3,
      );
    else if (dist(p) < 50)
      hud.say(
        any([
          'The gull has missed, and will not be talking about it',
          'Straight into the sand. Nobody say anything',
        ]),
        3,
        3,
      );
  },
  grab(m) {
    const p = placeOf(m.who);
    if (m.who === id) {
      heldBy = m.by;
      hud.big(TOUCH ? 'Tap to wriggle free!' : 'Mash Space to wriggle free!', 3);
      noises.squeak(st, 1, 1.4);
      hud.say(
        {
          gull: 'You can see your nest from here',
          crab: 'The crab is taking you home. Not your home',
          seal: 'The seal believes you are a biscuit',
        }[m.by],
        6,
        4,
      );
    } else if (near(m.who, 40)) {
      noises.squeak(p, 1);
      hud.say(
        {
          gull: `The gull has ${name(m.who)}! It has to land to eat. Go and bite it`,
          crab: `A crab has ${name(m.who)}. You could help. You could also not`,
          seal: `A seal has ${name(m.who)}`,
        }[m.by],
        4,
        4,
      );
    }
    if (m.by === 'gull' && p) noises.flap(p);
  },
  eating(m) {
    if (m.who === id) hud.say('It has landed. Shout for help!', 6, 3);
    else if (near(m.who, 45)) hud.say(`The gull is down with ${name(m.who)}. Bite its feet!`, 5, 4);
  },
  free(m) {
    const p = placeOf(m.who);
    if (p) noises.squeak(p, 5);
    if (m.who === id)
      hud.say(
        m.why === 'friend'
          ? `${name(m.by)} saved you. Remember this`
          : any(['Free! Nobody is more surprised than the gull', 'You wriggled out. Undignified, but alive']),
        7,
        3.5,
      );
    else if (m.by === id) hud.say(`You saved ${name(m.who)}!`, 7, 3.5);
    else if (near(m.who, 40))
      hud.say(
        m.why === 'friend'
          ? `${name(m.by)} has saved ${name(m.who)}`
          : m.why === 'egg'
            ? `Blown out of the gull's beak. A miracle, and a smell`
            : `${name(m.who)} is loose!`,
        4,
        3,
      );
  },
  squabble(m) {
    hud.say('The gulls are fighting over breakfast. Breakfast has been dropped', 5, 4);
    noises.cry(gulls[0]?.now ?? eye, 'laugh');
  },
  fuse(m) {
    const p = { x: m.x, y: ground(m.x, m.z), z: m.z };
    fuses.push({ ...p, t: 0, s: m.s });
    noises.fizz(p);
    if (dist(p) < 9 && mine.state.state === LAND) hud.say('The sand is bubbling. Move!', 6, 1.6);
  },
  boom(m) {
    const w = waterAt(m.x, m.z, sea.beat.value),
      g = ground(m.x, m.z),
      wet = w - g > 0.4,
      p = { x: m.x, y: wet ? w : g, z: m.z },
      d = dist(p),
      full = d < 75 ? 1 : 0.4,
      n = k => Math.round(k * full * (TOUCH ? 0.7 : 1)),
      y = p.y + 0.3;
    noises.boom(p, wet);
    shake(d, 34);
    bits.puff(p.x, y + 1, p.z, 2, {
      size: 3.4,
      a: 0.95,
      up: 1,
      v: 1,
      g: 0,
      c: wet ? [3, 3.2, 3.4] : [6, 4.2, 1.3],
      life: 0.16,
    }); // the flash
    if (wet) {
      bits.puff(p.x, y, p.z, n(46), {
        size: 0.34,
        up: 19,
        v: 6,
        c: [0.86, 0.93, 0.96],
        a: 0.85,
        life: 1.9,
        wide: 1.6,
      });
      bits.puff(p.x, y, p.z, n(12), {
        size: 2.2,
        up: 11,
        v: 3,
        g: 7,
        a: 0.5,
        grow: 1.6,
        c: [0.85, 0.92, 0.95],
        life: 1.8,
        wide: 1.5,
      });
    } else {
      bits.puff(p.x, y, p.z, n(52), { size: 0.26, up: 21, v: 9, c: [0.4, 0.31, 0.2], life: 2.2, wide: 1.6 });
      bits.puff(p.x, y, p.z, n(26), { size: 0.24, up: 14, v: 11, c: [0.42, 0.5, 0.1], life: 1.5, wide: 1.5 });
      bits.puff(p.x, y, p.z, n(9), {
        size: 2.0,
        a: 0.8,
        up: 17,
        v: 2.5,
        g: 4,
        grow: 2.2,
        c: [0.34, 0.27, 0.19],
        life: 2.6,
        wide: 1,
      });
      bits.puff(p.x, y + 0.6, p.z, n(12), {
        size: 2.6,
        a: 0.5,
        up: 3,
        v: 9,
        g: 0,
        grow: 2,
        c: [0.46, 0.48, 0.24],
        life: 3,
        wide: 2,
      });
    }
    if (d < 40 && m.n > 1 && here() - boomSaid > 14) {
      boomSaid = here();
      hud.say(
        any([
          'One bad egg. Several consequences',
          `${m.n} hatchlings are now airborne. This is not normal`,
          "Last year's eggs have been waiting for this",
          'Keep moving! Keep moving!',
        ]),
        4,
        3.5,
      );
    }
  },
  thud(m) {
    const p = placeOf(m.id);
    if (!p) return;
    if (dist(p) < 45) {
      noises.thud(p);
      bits.puff(p.x, ground(p.x, p.z) + 0.2, p.z, 14, { size: 0.16, up: 5, v: 4 });
    }
    if (m.id === id && m.d > 14)
      hud.say(`You have flown ${(m.d * 0.05).toFixed(1)} metres. Turtles cannot fly`, 5, 3.5);
  },
  crab(m) {
    const p = placeOf(m.who);
    if (p) noises.click(p);
    if (m.who === id)
      hud.say(
        any(['A crab has taken an interest. Sprint', 'Crab. Behind you, or beside you. They do that']),
        5,
        2.5,
      );
  },
  seal(m) {
    const p = beasts.get(m.id)?.now;
    if (p) noises.bark(p);
    if (m.who === id)
      hud.say(
        any(['A seal. Turn sharply, it cannot corner', 'Something large has noticed you. Hide in the kelp']),
        6,
        3,
      );
  },
  nip(m) {
    const p = placeOf(m.id);
    if (p) {
      noises.nip(p);
      bits.puff(p.x, p.y + 0.8, p.z, 5, { c: [0.9, 0.9, 0.88], size: 0.3, a: 0.8, up: 3, v: 2, g: 3 });
    }
  },
  flip(m) {
    if (m.who === id) hud.say(`${name(m.id)} put you back on your feet`, 5, 3);
    else if (m.id === id) hud.say(`You turned ${name(m.who)} the right way up`, 5, 3);
  },
  call(m) {
    calls.set(m.id, { n: m.n, t: here() });
    const p = placeOf(m.id);
    if (p) noises.squeak(p, m.n, 1.3);
  },
  wet(m) {
    if (m.id === id)
      hud.say('The sea! You swim where you look: look down to go deeper. Head for the deep water', 5, 6);
  },
  dead(m) {
    const p = placeOf(m.id);
    if (p && dist(p) < 60) {
      if (m.how === 'seal') {
        splash(p, 2);
        noises.splash(p, 2);
      } else
        bits.puff(p.x, p.y, p.z, 8, {
          c: [0.85, 0.85, 0.82],
          size: 0.35,
          a: 0.8,
          up: 3,
          v: 2,
          g: 2,
          life: 1.3,
        });
    }
    if (m.id === id) {
      diedAt = here();
      noises.sad();
      hud.big({ gull: 'Eaten by the gull', crab: 'Taken by a crab', seal: 'Eaten by a seal' }[m.how], 3);
      hud.say(
        any([
          'Nature is not cruel. It is just hungry',
          'One in a thousand makes it. You were very nearly not that one',
          'Your story ends here. Theirs goes on',
        ]),
        9,
        5,
      );
    } else if (near(m.id, 40))
      hud.say(
        any([
          `${name(m.id)} is now part of something larger`,
          `${name(m.id)} will be missed, for up to a minute`,
          `And ${name(m.id)} returns to the food chain`,
        ]),
        3,
        3.5,
      );
  },
  home(m) {
    home = m.n;
    if (m.id === id) {
      noises.joy();
      hud.big('You made it!', 4);
      hud.say(
        m.n === 1
          ? 'First to the deep water. In thirty years, you will return to this beach'
          : `Number ${m.n} to the deep water. Now cheer the others on`,
        9,
        6,
      );
    } else hud.say(`${name(m.id)} has reached the deep water`, 3, 3);
  },
  late(m) {
    hud.say(`The sun is up. ${m.n} hatchlings missed the tide`, 8, 4);
  },
  end(m) {
    phase = 'end';
    left = m.left;
    if (!ghost) setTimeout(() => shell.playing && phase === 'end' && hud.over(m), 2600);
  },
  codec(m) {
    voice.speakPlain(!m.opus);
  },
};
function stagey(m) {
  phase = m.phase;
  left = m.left;
  runs = m.run;
  if (m.holes) holes = m.holes;
}
let boomSaid = -99,
  holes = [],
  fuses = [],
  jolt = 0;
const near = (who, r) => dist(placeOf(who)) < r,
  bubbles = (x, y, z, n, top) =>
    bits.puff(x, y, z, n, { size: 0.085, a: 3, up: 1.6, v: 0.6, g: -6, life: 2.6, wide: 0.3, top }),
  shake = (d, r) => {
    jolt = Math.max(jolt, Math.max(0, 1 - d / r));
  },
  splash = (p, k = 1) =>
    bits.puff(p.x, Math.max(p.y, waterAt(p.x, p.z, sea.beat.value)), p.z, Math.round(9 * k), {
      c: [0.9, 0.95, 0.97],
      size: 0.2 * k ** 0.5,
      a: 0.8,
      up: 4 * k ** 0.6,
      v: 2.5 * k ** 0.6,
      life: 0.7,
      wide: 0.5 * k,
    });

// ---- one step of this player's own turtle
let pressDig = false,
  pressHelp = false;
function intent() {
  const h = shell.hands,
    w = h.want(),
    s = Math.sin(st.yaw),
    c = Math.cos(st.yaw),
    k = q => h.keys.has(q),
    tip = st.pitch - LEVEL,
    rise =
      mine.state.state === SWIM
        ? Math.max(-1, Math.min(1, (tip - Math.max(-0.07, Math.min(0.07, tip))) * 1.7)) * -w.z
        : 0;
  if (!shell.playing) return { x: 0, z: 0, bits: 0 };
  return round({
    x: w.x * c + w.z * s,
    z: -w.x * s + w.z * c,
    rise,
    bits: (w.jog ? SPRINT : 0) | (k('Space') || pressDig ? DIVE : 0) | (k('KeyE') || pressHelp ? BITE : 0),
  });
}
const LEVEL = -0.15; // the look at which it swims neither up nor down
let forced = null;
function steps(real) {
  due = Math.min(0.25, due + real);
  while (due >= STEP) {
    due -= STEP;
    if (room) {
      simT += STEP;
      bots.step(STEP);
      room.step();
    }
    if (!joined || ghost) continue;
    const i = forced ?? intent(),
      s = mine.push(i, clock.now(here()) + (online ? 0.04 : 0));
    unsent.push(i);
    if (unsent.length >= (online ? 2 : 1)) {
      link.send(packInput(s.n - unsent.length + 1, unsent));
      unsent = [];
    }
  }
  if (!room) simT += real;
}

// ---- drawing everyone
const NEAR = TOUCH ? 19 : 29,
  tilt = { p: 0, r: 0 };
function lean(x, z, yaw) {
  const e = 0.35,
    fx = -Math.sin(yaw) * e,
    fz = -Math.cos(yaw) * e,
    f = (ground(x + fx, z + fz) - ground(x - fx, z - fz)) / (2 * e),
    r = (ground(x - fz, z + fx) - ground(x + fz, z - fx)) / (2 * e);
  tilt.p = Math.atan(f);
  tilt.r = Math.atan(r);
}
function turtle(o, p, state, dt, d, look, low, bury) {
  // o keeps how this one is moving; p: where, y or null for on the ground
  const b = sea.beat.value,
    sw = state === SWIM || state === SAFE,
    mad = state === AIR || state === HELD || state === STUN;
  let y = p.y;
  const g = y === null || (d < 34 && !sw) ? ground(p.x, p.z) : y;
  if (y === null) {
    const w = waterAt(p.x, p.z, b);
    y = afloat(g, w, sw ? o.dig : 0);
  }
  const e = 1 - Math.exp(-dt * 9),
    v = Math.min(9, p.speed ?? 0);
  const ph = o.ph;
  o.ph += dt * (sw ? 1.6 + v * 0.62 : v * 3.3);
  o.go += (Math.min(1, v / 2.2) - o.go) * e;
  if (dt > 0) {
    const up = sw && o.sw ? Math.max(-7, Math.min(7, (y - o.y) / dt)) : 0,
      tn = sw && o.yaw !== undefined ? Math.max(-3, Math.min(3, wrap(p.yaw - o.yaw) / dt)) : 0,
      l = 1 - Math.exp(-dt * 5);
    o.up = (o.up ?? 0) + (up - (o.up ?? 0)) * l;
    o.bank = (o.bank ?? 0) + (tn * 0.42 - (o.bank ?? 0)) * l * 0.7;
  }
  o.yaw = p.yaw;
  o.wa += ((sw ? 1 : 0) - o.wa) * e;
  o.dig += ((bury ?? (low ? 1 : 0)) - o.dig) * e;
  o.mad = (o.mad ?? 0) + ((mad ? 1 : 0) - (o.mad ?? 0)) * e;
  let roll = 0,
    pitch = 0;
  if (state === AIR) {
    o.tum = (o.tum || (o.ph * 7.3) % 6.2) + dt * (4.5 + (o.ph % 1) * 5);
    roll = o.tum;
    pitch = o.tum * 0.7;
  } else {
    if (o.tum) {
      o.tum = wrap(o.tum) * Math.exp(-dt * 10);
      if (Math.abs(o.tum) < 0.02) o.tum = 0;
    }
    if (state === STUN) {
      roll = Math.PI;
      y += 0.36;
    } else {
      roll = o.tum ?? 0;
      pitch = (o.tum ?? 0) * 0.7;
      if (d < 34 && !sw && state !== HELD) {
        lean(p.x, p.z, p.yaw);
        o.tp = (o.tp ?? 0) + (tilt.p - (o.tp ?? 0)) * e;
        o.tr = (o.tr ?? 0) + (tilt.r - (o.tr ?? 0)) * e;
        pitch += o.tp;
        roll += o.tr;
      } else if (sw) {
        pitch += Math.atan2(o.up, Math.max(3, v)) * 0.85;
        roll += o.bank;
      }
    }
  }
  if (sw && d < 26 && dt > 0) {
    const w = waterAt(p.x, p.z, b) - 0.15;
    if (Math.floor(ph / 6.2832) !== Math.floor(o.ph / 6.2832) && v > 1) {
      if (o.me) noises.stroke(p, v > 7.5 ? 1.5 : 1);
      if (y > w - 0.5) splash({ x: p.x, y: w, z: p.z }, 0.5);
    }
    if (y < w - 0.6 && Math.random() < dt * (o.me ? (v > 7.5 ? 7 : 1.6) : 0.5))
      bubbles(
        p.x - Math.sin(p.yaw) * 0.6,
        y + 0.2,
        p.z - Math.cos(p.yaw) * 0.6,
        (1 + Math.random() * 2) | 0,
        w,
      );
  }
  const c = SHELLS[look[0] % SHELLS.length],
    herd = d < NEAR && crew.near.n < fine ? crew.near : crew.far;
  if (d < NEAR || (p.x - eye.x) * -Math.sin(eye.yaw) + (p.z - eye.z) * -Math.cos(eye.yaw) > d * 0.35)
    herd.add(
      p.x,
      y,
      p.z,
      1,
      p.yaw,
      pitch,
      roll,
      o.ph,
      [o.go, o.wa, sw ? 0 : o.dig, o.mad],
      [c[0], c[1], c[2], (look[1] % 4) + 4 * (look[2] % 5)],
    );
  if (state === LAND && d < 48 && dt > 0) {
    const m = Math.hypot(p.x - (o.px ?? p.x), p.z - (o.pz ?? p.z));
    if (o.px === undefined || m > 6) {
      o.px = p.x;
      o.pz = p.z;
    } else if (m > 0.5) {
      o.px = p.x;
      o.pz = p.z;
      o.side = -(o.side ?? 1);
      if (waterAt(p.x, p.z, b) < g) prints.add(p.x, p.z, p.yaw + Math.PI, o.side);
      if (v > 5 && d < 22) bits.puff(p.x, g + 0.1, p.z, 2, { size: 0.09, up: 2, v: 1.4 });
      if (d < 20) sound.step('sand', (o.me ? 0.55 : 0.16) / (1 + d * 0.08), { jog: v > 5, side: o.side });
    }
  }
  if (sw && !o.sw) {
    splash(p);
    if (d < 40) noises.splash(p, 0.8);
    if (o.me) noises.bubble(p, 6);
    bubbles(p.x, y - 0.3, p.z, 8, waterAt(p.x, p.z, b) - 0.15);
  }
  o.sw = sw;
  o.y = y;
  return y;
}
const self = { me: true, ph: 0, go: 0, wa: 0, dig: 0 };
function draws(dt, now) {
  for (const k in crew) crew[k].clear();
  const b = beat(now),
    s = mine.state;
  alive = 0;
  // others
  const list = crowdX;
  list.length = 0;
  for (const [k, o] of others) {
    if (now - o.move.seen > 2.6) {
      others.delete(k);
      continue;
    }
    const p = o.move.at(now, clock.rough, o.now),
      S = o.s.state,
      look = cards.get(k)?.look ?? [k % 10, 0, 0];
    if (S !== SAFE && S !== DEAD) {
      alive++;
      if (list.length < 24) list.push(p.x);
    }
    const d = dist(p);
    if (S === NEST) {
      p.y = ground(p.x, p.z);
      egg(p, k, d);
      continue;
    }
    if (S === SAFE && p.x > HOME + 60) continue;
    p.y = turtle(o, p, S, dt, d, look, o.s.low);
    o.call = calls.get(k);
  }
  // this player
  if (!ghost && joined && s.state === SAFE && here() - diedAt < 4) {
    at.x += 7 * dt;
    at.y += (-5 - at.y) * dt * 0.4;
    st.x = at.x;
    st.z = at.z;
    st.y = turtle(self, { ...at, yaw: SEAWARD, speed: 7 }, SAFE, dt, dist(at), hud.me.look, false);
  } // away, into the blue
  if (!ghost && joined && s.state < DEAD) {
    alive++;
    const q = mine.at(Math.min(1, due / STEP)),
      v = Math.hypot(s.vx, s.vz);
    if (s.state === HELD && heldAt) {
      const e = 1 - Math.exp(-dt * 14);
      at.x += (heldAt.x - at.x) * e;
      at.y += (heldAt.y - at.y) * e;
      at.z += (heldAt.z - at.z) * e;
    } else Object.assign(at, q);
    const yaw = mine.was.yaw + wrap(s.yaw - mine.was.yaw) * Math.min(1, due / STEP);
    if (s.state === NEST) {
      at.y = ground(at.x, at.z);
      egg(at, id, 0);
      st.x = at.x;
      st.y = at.y;
      st.z = at.z;
    } else {
      const y = turtle(
        self,
        { ...at, y: s.state === AIR || s.state === HELD || s.state === SWIM ? at.y : null, yaw, speed: v },
        s.state,
        dt,
        dist(at),
        hud.me.look,
        false,
        s.state === SWIM ? 0 : s.dig,
      );
      st.x = at.x;
      st.z = at.z;
      st.y += (y - st.y) * (s.state === LAND ? 1 - Math.exp(-dt * 9) : 1 - Math.exp(-dt * 14));
      if (Math.abs(st.y - y) > 3) st.y = y;
    }
  }
  for (const [k, a] of cups.entries())
    if (Math.hypot(a[0] - eye.x, a[2] - eye.z) < 90)
      crew.cups.add(a[0], a[1], a[2], 1, a[3], 0.25, 0.3, 0, [0, 0, 0, 0], [1, 1, 1, (a[4] * 0.37) % 1]);
  // the gull
  gulls.forEach((g, i) => {
    const p = g.move.at(now, clock.rough, g.now),
      a = g.move.a,
      q = g.move.b,
      k = Math.min(1, p.k),
      S = g.s.state,
      e = 1 - Math.exp(-dt * 7),
      pitch = lerp(a.pitch, q.pitch, k),
      roll = a.roll + wrap(q.roll - a.roll) * k,
      down = S === EAT || S === STUCK,
      t = here() - (g.since ?? 0);
    const amp = down
        ? 0
        : S === SOAR
          ? 0.16 + 0.8 * smooth(0.55, 0.95, Math.sin(now * 0.5 + i * 2))
          : S === DIVEAT
            ? 0.1
            : 1,
      fold = down ? 1 : S === DIVEAT ? 0.32 : 0;
    g.amp += (amp - g.amp) * e * 0.7;
    g.fold += (fold - g.fold) * e;
    g.legs += ((down || (S === DIVEAT && p.y < 14) ? 1 : 0) - g.legs) * e;
    const was = Math.sin(g.beat);
    g.beat += dt * (S === CARRY || S === CLIMB ? 9.5 : 6.2);
    if (was < 0.9 && Math.sin(g.beat) >= 0.9 && g.amp > 0.5) noises.flap(p);
    g.head += ((S === EAT ? 0.45 + 0.55 * smooth(-0.2, 0.7, Math.sin(now * 5.5)) : 0) - g.head) * e * 1.6;
    g.bill2 = Math.max(0, (g.bill2 ?? 0) - dt * 0.9);
    g.bill += (Math.max(g.bill2, S === DIVEAT ? 0.9 : S === EAT || S === CARRY ? 0.35 : 0) - g.bill) * e * 2;
    g.glance = (g.glance ?? 1) - dt;
    if (g.glance < 0) {
      g.glance = 0.5 + 1.8 * Math.random();
      g.eyeing = (Math.random() - 0.5) * (down ? 2.4 : 1.3);
    }
    g.look =
      (g.look ?? 0) +
      ((S === DIVEAT || S === LINE || S === CARRY ? 0 : (g.eyeing ?? 0)) - (g.look ?? 0)) *
        (1 - Math.exp(-dt * 11));
    g.walk = (g.walk ?? 0) + dt * (S === STUCK ? 19 : 7);
    const hop = S === EAT ? Math.max(0, Math.sin(now * 2.1 + i)) ** 8 : 0,
      pace = S === STUCK ? 1.3 : S === EAT ? smooth(0.2, 0.6, Math.sin(now * 1.3 + i * 2)) : 0;
    if (S === EAT && hop > 0.4 && g.amp < 0.3) g.amp = 0.5;
    g.next = (g.next ?? 4) - dt;
    if (g.next < 0) {
      g.next = 5 + 9 * Math.random();
      if (S === SOAR) {
        noises.cry(p, Math.random() < 0.3 ? 'laugh' : 'far');
        g.bill2 = 0.8;
      }
    }
    crew.gulls.add(
      p.x,
      p.y + hop * 1.4,
      p.z,
      1,
      p.yaw + (S === EAT ? 0.12 * Math.sin(now * 1.3 + i * 2) : 0),
      S === STUCK ? -0.95 + 0.06 * Math.sin(now * 17) : down ? 0.05 * Math.sin(g.walk) * pace : pitch,
      S === STUCK
        ? 0.1 * Math.sin(now * 11)
        : down
          ? 0.07 * Math.sin(g.walk) * pace
          : roll + 0.03 * Math.sin(now * 1.9 + i),
      g.beat,
      [S === STUCK ? 0.55 + 0.4 * Math.sin(now * 13) : g.fold - 0.45 * hop, g.legs, g.head, g.bill],
      [g.look, g.walk, pace, g.amp],
    );
    if (S === STUCK && Math.random() < dt * 9)
      bits.puff(p.x - Math.sin(p.yaw) * 4, ground(p.x, p.z) + 0.4, p.z - Math.cos(p.yaw) * 4, 3, {
        up: 4,
        v: 3,
      });
  });
  for (const [k, o] of beasts) {
    if (now - o.move.seen > 3) {
      beasts.delete(k);
      continue;
    }
    const p = o.move.at(now, clock.rough, o.now),
      e = 1 - Math.exp(-dt * 6),
      S = o.s.state;
    if (k > 0 && p.x > 30) {
      const l = 1 - Math.exp(-dt * 3),
        up = dt > 0 && o.y !== undefined ? Math.max(-6, Math.min(6, (p.y - o.y) / dt)) : 0,
        tn = dt > 0 && o.yaw !== undefined ? Math.max(-1.6, Math.min(1.6, wrap(p.yaw - o.yaw) / dt)) : 0;
      o.y = p.y;
      o.yaw = p.yaw;
      o.vy = (o.vy ?? 0) + (up - (o.vy ?? 0)) * l;
      o.tn = (o.tn ?? 0) + (tn - (o.tn ?? 0)) * l;
      o.go += (Math.min(1, p.speed / 8) - o.go) * l;
      o.hold += ((S === 3 ? 1 : 0) - o.hold) * e;
      o.ph += dt * (1.6 + p.speed * 0.62);
      o.spin =
        o.spin > 0
          ? Math.max(0, o.spin - dt / 2.6)
          : S === 0 && p.y < -5 && Math.random() < dt * 0.07
            ? 1
            : 0;
      const top = waterAt(p.x, p.z, b);
      crew.seals.add(
        p.x,
        p.y,
        p.z,
        1,
        p.yaw,
        Math.atan2(o.vy, Math.max(4, p.speed)) * 0.9 * (1 - o.hold),
        o.tn * 0.55 + 6.2832 * smooth(0, 1, o.spin) + 0.3 * o.hold * Math.sin(now * 9),
        o.ph,
        [
          o.go,
          o.hold,
          Math.max(-1, Math.min(1, o.tn)),
          Math.max(o.hold, Math.min(1, Math.abs(o.tn) * 0.8), 1 - o.go),
        ],
      );
      if (Math.random() < dt * (S === 1 ? 5 : 0.7))
        bubbles(p.x - Math.sin(p.yaw) * 9.5, p.y + 0.8, p.z - Math.cos(p.yaw) * 9.5, 3, top);
      if (p.y > top - 1.6 && p.speed > 2.5 && Math.random() < dt * 14)
        splash({ x: p.x - Math.sin(p.yaw) * 6, y: top, z: p.z - Math.cos(p.yaw) * 6 }, 1.6);
      continue;
    }
    o.ph += dt * p.speed * 5;
    o.go += (Math.min(1, p.speed / 1.5) - o.go) * e;
    o.up += ((S === 1 || S === 3 ? 1 : 0.15) - o.up) * e;
    o.hold += ((S === 3 ? 1 : 0) - o.hold) * e;
    const idle = S === 0 && p.speed < 0.5;
    o.wave =
      (o.wave ?? 0) + ((idle && Math.sin(now * 0.55 + k * 2.3) > -0.1 ? 1 : 0) - (o.wave ?? 0)) * e * 0.6;
    lean(p.x, p.z, p.yaw);
    crew.crabs.add(p.x, ground(p.x, p.z), p.z, 1.05, p.yaw, tilt.p * 0.8, tilt.r * 0.8, o.ph, [
      o.go,
      o.up,
      o.hold,
      o.wave,
    ]);
    if (p.speed > 3.5 && dist(p) < 40 && Math.random() < dt * 16)
      bits.puff(p.x, ground(p.x, p.z) + 0.1, p.z, 2, { size: 0.12, up: 2.5, v: 2, wide: 1.8 });
  }
  for (const f of fuses) {
    f.t += dt;
    const k = f.t / f.s;
    if (Math.random() < dt * (10 + 34 * k))
      bits.puff(f.x, f.y + 0.05, f.z, 1, {
        c: [0.45, 0.55, 0.12],
        size: 0.22 + 0.25 * k,
        up: 2.4,
        v: 0.6,
        g: 5,
        wide: 1.6,
        life: 0.6,
      });
    if (Math.random() < dt * 9)
      bits.puff(f.x, f.y + 0.3, f.z, 1, {
        c: [0.5, 0.55, 0.22],
        size: 1,
        a: 0.35,
        up: 1.6,
        v: 0.6,
        g: -1,
        grow: 1,
        wide: 1.4,
        life: 1.1,
      });
  }
  fuses = fuses.filter(f => f.t < f.s + 0.3);
  for (const k in crew) crew[k].done();
}
const crowdX = [];
function egg(p, k, d) {
  const w = phase === 'hatch' ? 0.25 + 0.75 * smooth(4, 0.5, left) : 1;
  crew.eggs.add(p.x, p.y + 0.2, p.z, 1, k * 1.7, 0.1, 0.12, 0, [w, 0, 0, 0], [1, 1, 1, (k * 0.37) % 1]);
  if (w > 0.6 && d < 40 && Math.random() < 0.02)
    bits.puff(p.x, p.y + 0.3, p.z, 2, { size: 0.1, up: 2.5, v: 1.5 });
}

// ---- where the eye is
function look(dt, now) {
  let p = st;
  const s = mine.state.state,
    out = ghost || s >= DEAD,
    settled = here() - diedAt > (s === SAFE ? 4 : 2.6);
  if (out && (ghost || settled)) {
    let o = others.get(watch);
    if (!o || o.s.state >= DEAD || o.s.state === SAFE) {
      let best = null,
        m = 1e9;
      for (const [k, q] of others) {
        if (q.s.state >= DEAD || (q.s.state === NEST && !ghost)) continue;
        const d =
          Math.hypot(q.now.x - st.x, q.now.z - st.z) +
          (q.s.state === HELD ? -60 : 0) +
          (ghost ? Math.abs(q.now.z) * 3 : 0);
        if (d < m) {
          m = d;
          best = k;
        }
      }
      if (best) {
        watch = best;
        o = others.get(best);
        link?.send({ t: 'watch', id: best });
      }
    }
    if (o) {
      p = o.now;
      st.x = p.x;
      st.z = p.z;
      st.y = o.y ?? p.y ?? ground(p.x, p.z);
      p = st;
    }
  }
  camera.far +=
    ((s === NEST && !ghost
      ? 4.2
      : s === HELD
        ? heldBy === 'seal'
          ? 17
          : 10.5
        : s === AIR
          ? 9
          : s === SWIM
            ? 7.5
            : out
              ? 7.6
              : 7.1) -
      camera.far) *
    (1 - Math.exp(-dt * 2.5));
  if (ghost) {
    st.pitch = -0.02;
    st.yaw = SEAWARD + 0.45 * Math.sin(now * 0.05 + 0.8);
  }
  camera.update(dt, p, st.yaw, st.pitch, ground, NONE);
  clear(p, dt);
  shove();
  dip(p, dt);
  jolt = Math.max(0, jolt - dt * 1.7);
  if (jolt > 0) {
    const k = jolt * jolt;
    eye.y += Math.sin(now * 71) * 0.14 * k;
    eye.pitch += Math.sin(now * 53) * 0.02 * k;
    eye.yaw += Math.sin(now * 61 + 1) * 0.015 * k;
  }
}
// The eye goes under with the turtle and comes up with it, and never sits in the skin of the water, where a picture would be half of each.
// A seal is as big as the view: the eye never ends up inside one.
function shove() {
  for (const [k, o] of beasts) {
    const q = o.now;
    if (k === 0 || q.x < 30 || dist(q) > 16) continue;
    const fx = -Math.sin(q.yaw),
      fz = -Math.cos(q.yaw),
      dx = eye.x - q.x,
      dy = eye.y - q.y,
      dz = eye.z - q.z,
      k1 = Math.max(-10, Math.min(8, dx * fx + dz * fz)),
      ex = dx - fx * k1,
      ez = dz - fz * k1,
      d = Math.hypot(ex, dy, ez) || 1,
      R = 4.4;
    if (d < R) {
      const m = (R - d) / d;
      eye.x += ex * m;
      eye.y += Math.abs(dy) * m + 0.4 * (R - d);
      eye.z += ez * m;
    }
  }
}
let sunk = false,
  heldBy = '',
  clearness = 0;
function dip(p, dt) {
  const top = waterAt(eye.x, eye.z, sea.beat.value),
    own = waterAt(p.x, p.z, sea.beat.value),
    low = ground(eye.x, eye.z) + 0.32,
    deepest = own - p.y;
  sunk = own > -40 && p.x > 0 && deepest > (sunk ? 0.4 : 0.75) && top - low > 0.5;
  const y = sunk
      ? Math.max(low, Math.min(eye.y, top - 0.42))
      : top > -40
        ? Math.max(eye.y, top + 0.35)
        : eye.y,
    far = Math.hypot(eye.x - p.x, eye.z - p.z) + 0.5;
  if (y !== eye.y) {
    eye.pitch += Math.max(-0.5, Math.min(0.5, (eye.y - y) / far)) * (sunk ? 0.8 : 0.5);
    eye.y = y;
  }
  if (sunk && !U.uUnder.value.x) clearness = 0.35;
  clearness += (1 - clearness) * (1 - Math.exp(-dt * 2.2));
  U.uUnder.value.set(sunk ? 1 : 0, top, 34 * clearness, 1); // eyes take a moment to get used to it
}
// When something lies between the eye and the turtle, the eye climbs over it, and comes down again behind.
let lift = 0;
const room4 = q => (q.kind === 'log' ? 0.6 + q.r * 0.15 : 0.5 + q.r * 0.25);
function clear(p, dt) {
  const y0 = p.y + camera.head,
    X = eye.x - p.x,
    Y = eye.y - y0,
    Z = eye.z - p.z,
    H = Math.hypot(X, Z) || 1e-3,
    D = Math.hypot(H, Y),
    base = Math.atan2(Y, H);
  const open = a => {
    const c = (Math.cos(a) * D) / H,
      r = Math.sin(a) * D;
    for (let i = 1; i <= 12; i++) {
      const k = i / 12,
        x = p.x + X * c * k,
        z = p.z + Z * c * k,
        y = y0 + r * k;
      for (const q of thingsAt(x, z))
        if (q.h > 1 && y < ground(q.x, q.z) + q.h * 1.15 + 0.3 && away(q, x, z) < room4(q)) return false;
    }
    return true;
  };
  let want = 0;
  while (base + want < 1.35 && !open(base + want)) want += 0.12;
  lift += (want - lift) * (1 - Math.exp(-dt * (want > lift ? 14 : 3)));
  if (lift < 0.004) return;
  const a = Math.min(1.4, base + lift),
    c = (Math.cos(a) * D) / H;
  eye.x = p.x + X * c;
  eye.z = p.z + Z * c;
  eye.y = Math.max(y0 + Math.sin(a) * D, ground(eye.x, eye.z) + 0.32);
  eye.pitch -= a - base;
}
const NONE = [],
  v3 = new THREE.Vector3();
let slow = 0,
  counted = 0;
function words(dt, now) {
  // what is written, ten times a second
  const s = mine.state,
    S = s.state,
    out = S >= DEAD;
  let level = 0,
    way = 0;
  if (!out && !ghost)
    for (const g of gulls)
      if (g.s.target === id && (g.s.state === LINE || g.s.state === DIVEAT)) {
        level = g.s.state === DIVEAT ? 1 : 0.35;
        way = wrap(Math.atan2(-(g.now.x - st.x), -(g.now.z - st.z)) - st.yaw) * -1;
      }
  hud.hunted(level, way);
  names(now);
  if ((slow -= dt) > 0) return;
  slow = 0.1;
  hud.show({
    x: st.x,
    wind: s.wind,
    tired: s.tired,
    alive,
    home,
    left,
    phase,
    others: crowdX,
    out: out || ghost,
  });
  hud.held(S === HELD && !out ? free : null);
  hud.dig(S === HELD ? 'Wriggle' : S === STUN ? 'Flip' : S === SWIM ? 'Dive' : out ? 'Next' : 'Dig');
  if (phase === 'hatch' && !ghost) {
    const n = Math.ceil(left);
    if (n !== counted && n <= 5 && n > 0) hud.big(String(n), 1);
    counted = n;
  }
  let help = '';
  if (S === LAND || S === SWIM)
    for (const o of others.values()) {
      const d = Math.hypot(o.now.x - st.x, o.now.z - st.z);
      if (o.s.state === HELD && d < 6.5 && (o.now.y ?? 0) < st.y + 7) help = 'Bite!';
      else if (o.s.state === STUN && d < 2.5 && !help) help = 'Flip them';
    }
  hud.help(!!help, help);
  if (s.tired && now - tiredSaid > 20) {
    tiredSaid = now;
    hud.say('Out of breath. The gull can tell', 2, 2.5);
  }
  voice.place(placeOf);
}
function names(now) {
  const L = [];
  for (const [k, o] of others) {
    const loud = voice.level(k),
      c = o.call && now - o.call.t < 0 ? null : calls.get(k),
      call = c && here() - c.t < 2.6 ? CALLS[c.n] : '';
    const d = dist(o.now);
    if (d > (call || loud ? 70 : 22) || o.s.state === NEST) continue;
    L.push({
      id: k,
      d: d - (call || loud ? 100 : 0),
      p: o.now,
      y: o.y ?? 0,
      name: cards.get(k)?.name ?? '',
      loud,
      call,
    });
  }
  L.sort((a, b) => a.d - b.d);
  L.length = Math.min(L.length, TOUCH ? 8 : 12);
  const c = calls.get(id);
  if (c && here() - c.t < 2.6 && mine.state.state < DEAD)
    L.push({ id, p: st, y: st.y, name: '', call: CALLS[c.n] });
  for (const g of gulls)
    if (dist(g.now) < 190 && !ghost)
      L.push({
        id: 'g' + gulls.indexOf(g),
        p: g.now,
        y: g.now.y + 4,
        name: ['Steven', 'Karen', 'Also Steven', 'Kevin'][gulls.indexOf(g)] ?? 'Gull',
        bird: true,
      });
  hud.names(
    L.filter(n => {
      v3.set(n.p.x - eye.x, n.y + 1 - eye.y, n.p.z - eye.z).applyMatrix4(stage.cam.matrixWorldInverse);
      if (v3.z > -0.5) return false;
      v3.applyMatrix4(stage.cam.projectionMatrix);
      n.x = v3.x * 0.5 + 0.5;
      n.y = 0.5 - v3.y * 0.5;
      return Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
    }),
  );
}

// ---- one frame
let washed = 0,
  slowT = 0.02,
  ear = 0;
function update(dt, real = dt) {
  steps(real);
  mine.ease(dt);
  const now = clock.now(here());
  left -= real;
  sea.update(now);
  draws(dt, now);
  look(dt, now);
  deep.update();
  bits.update(dt);
  prints.update(dt, 5);
  const e = phase === 'run' ? 1 - left / runs : phase === 'end' ? 1 : 0,
    T =
      phase === 'hatch'
        ? lerp(0.018, 0.012, Math.min(1, Math.max(0, left / 12)))
        : lerp(0.018, 0.105, smooth(0, 1, Math.max(0, e)) * 0.4 + 0.6 * Math.max(0, e));
  slowT += (T - slowT) * (Math.abs(T - slowT) > 0.03 ? 1 : 1 - Math.exp(-dt));
  st.T = fixedT ?? slowT;
  U.uTime.value += dt;
  stage.light(st.T, dt);
  if (shell.playing || window.BASE_TEST) words(dt, now);
  if ((ear -= dt) < 0) {
    ear = 0.12;
    noises.deaf = Math.max(0, (noises.deaf ?? 0) - 0.11);
    sound.muffle(Math.max(sunk ? 0.62 : 0, 0.75 * noises.deaf));
    const L = swash(eye.z, sea.beat.value),
      sh = 1 / (1 + (Math.max(0, -eye.x - 4) / 55) ** 1.5),
      brk = 0.5 + 0.5 * Math.cos((sea.beat.value + 0.45) * 6.2832);
    sound.update({ gust: 0.16, storm: 0, inside: 0, slide: 0, hum: 0, high: 0.4 });
    sound.outdoors({
      river: 0.6 * sh + 1.6 * sh * L,
      fall: sh * (0.035 + 0.13 * L + 0.12 * brk * brk),
      leaves: 0.12 * smooth(-150, -290, eye.x),
    });
    const c = sound.ctx;
    if (c) {
      const l = c.listener,
        f = [-Math.sin(eye.yaw), 0, -Math.cos(eye.yaw)];
      if (l.positionX) {
        l.positionX.value = st.x;
        l.positionY.value = st.y;
        l.positionZ.value = st.z;
        l.forwardX.value = f[0];
        l.forwardY.value = 0;
        l.forwardZ.value = f[2];
        l.upX.value = 0;
        l.upY.value = 1;
        l.upZ.value = 0;
      } else {
        l.setPosition(st.x, st.y, st.z);
        l.setOrientation(f[0], 0, f[2], 0, 1, 0);
      }
    }
  }
}
let fixedT = null;
const draw = full => stage.draw(0, { full });
function settle() {
  camera.snap();
  look(0, clock.now(here()));
  stage.settle(0);
  update(0);
  draw(true);
}

// ---- title, menu, talking
let hud;
const kept = (() => {
  try {
    return JSON.parse(localStorage.getItem('turtle-1'));
  } catch {
    return null;
  }
})();
const people = () => {
  const d = $('people');
  if (!d) return;
  d.replaceChildren(
    ...[...others.keys()]
      .filter(k => !cards.get(k)?.bot && cards.has(k))
      .sort((a, b) => dist(others.get(a).now) - dist(others.get(b).now))
      .slice(0, 30)
      .map(k => {
        const r = document.createElement('div'),
          n = document.createElement('span'),
          b = document.createElement('button');
        n.textContent = cards.get(k).name;
        b.className = 'quiet';
        const w = () => {
          b.textContent = voice.muted.has(k) ? 'Unmute' : 'Mute';
        };
        b.onclick = () => {
          voice.mute(k, !voice.muted.has(k));
          w();
        };
        w();
        r.append(n, b);
        return r;
      }),
  );
  $('peoplehead').hidden = !d.childElementCount;
};
const shell = new Shell({
  id: 'turtle-1',
  title: 'Turtle Day',
  line: 'You have just hatched. The sea is that way. So is everything that wants to eat you.',
  rest: false,
  look: (dx, dy) => {
    st.yaw -= dx;
    st.pitch = Math.max(-1.1, Math.min(0.7, st.pitch - dy));
  },
  touchHow:
    'Left thumb crawls, pushed all the way it sprints. Right thumb looks. Dig hides you in the sand. In the sea you swim where you look, and Dive takes you straight down. Help bites whatever has hold of a friend.',
  keysHow:
    'W A S D to crawl, Shift to sprint. The mouse looks. Space digs into the sand. In the sea you swim where you look, and Space takes you straight down. E bites whatever has hold of a friend. V to talk, 1 to 6 to call out.',
  onPlay: () => {
    sound.vol = shell.prefs.vol;
    sound.start();
    if (sound.ctx) voice.attach(sound.ctx, sound.ctx.destination);
    if (tester.on) return;
    if (ghost || (!joined && !link)) server && !solo ? dial() : alone();
  },
  test: () => tester,
  onPause: () => {
    if (!online) sound.mute(true);
    talk(false);
    people();
  },
  report: () =>
    [stage.report(), online && `${Math.round(clock.rough * 1000)} ms rough line, ${others.size} in sight`]
      .filter(Boolean)
      .join('. '),
  extras: [
    {
      label: 'Voices of those near you',
      sliders: [['Voices', 0, 1.5, () => voice.volume, v => voice.setVolume(v)]],
      buttons: [
        ['Hands free', () => handsfree(!voice.open), () => voice.open],
        [
          'Microphone off',
          () => {
            voice.open = false;
            voice.stop();
            micShow();
          },
          () => voice.state !== 'on',
        ],
      ],
    },
    ...(server
      ? [
          {
            label: 'Alone',
            buttons: [
              [
                'Practise alone',
                () => {
                  solo = true;
                  alone();
                },
                () => solo,
              ],
              [
                'Join the others',
                () => {
                  solo = false;
                  dial();
                },
                () => !solo,
              ],
            ],
          },
        ]
      : []),
    {
      label: 'For testing',
      fold: true,
      buttons: [
        [
          'Speed test',
          () =>
            setTimeout(
              () =>
                show(bench).then(() => {
                  ghost = false;
                  alone();
                  shell.pause();
                }),
              50,
            ),
        ],
      ],
    },
  ],
});
let solo = false;
$('extras').insertAdjacentHTML(
  'afterbegin',
  '<p id="peoplehead" hidden>Who is near</p><div id="people"></div>',
);
hud = new Hud({ touch: shell.hands.touch, saved: kept, onCall: n => link?.send({ t: 'call', n }) });
shell.onVolume = v => sound.setVolume(v);
shell.state = () => ({ name: hud.me.name, look: hud.me.look });
shell.load();
function micShow() {
  const b = $('talk'),
    S = voice.state;
  b.classList.toggle('on', voice.talking || voice.held || (voice.open && S === 'on'));
  b.setAttribute('aria-pressed', S === 'on');
  if (S === 'refused') hud.say('No microphone here: it was not allowed. Calls still work', 4, 5);
  else if (S === 'none' || S === 'failed') hud.say('No microphone found. Calls still work', 4, 5);
}
async function talk(on) {
  if (on && voice.state !== 'on') {
    if (voice.state === 'refused' && voice.told)
      return hud.say('The microphone is not allowed on this page. Calls still work', 4, 4);
    voice.held = true;
    const ok = await voice.turnOn();
    if (!ok) {
      voice.held = false;
      voice.told = true;
    } else
      hud.say(
        TOUCH
          ? 'Hold Talk to speak to whoever is near. The gull listens too'
          : 'Hold V to speak to whoever is near. The gull listens too',
        4,
        5,
      );
    return micShow();
  }
  voice.held = on;
  micShow();
}
async function handsfree(on) {
  voice.open = on;
  if (on && voice.state !== 'on') {
    voice.open = await voice.turnOn();
  }
  micShow();
}
const hold = (b, f) => {
  b.addEventListener('pointerdown', e => {
    e.preventDefault();
    try {
      b.setPointerCapture(e.pointerId);
    } catch {
      /* already lifted */
    }
    b.classList.add('on');
    f(true);
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
    b.addEventListener(t, () => {
      b.classList.remove('on');
      f(false);
    });
  b.addEventListener('contextmenu', e => e.preventDefault());
};
$('view').addEventListener('pointerdown', () => {
  $('calls').hidden = true;
});
const next = () => {
  if (mine.state.state < DEAD || ghost) return;
  const l = [...others.keys()].filter(k => others.get(k).s.state < DEAD);
  if (l.length) {
    watch = l[(l.indexOf(watch) + 1) % l.length];
    link?.send({ t: 'watch', id: watch });
    camera.snap();
  }
};
hold($('dig'), on => {
  pressDig = on;
  if (on) next();
});
hold($('help'), on => (pressHelp = on));
hold($('talk'), talk);
addEventListener('keydown', e => {
  if (!shell.playing || e.repeat || e.target.tagName === 'INPUT') return;
  if (e.code === 'KeyV' && online) talk(true);
  if (e.code === 'Space') next();
  const n = /^Digit([1-6])$/.exec(e.code);
  if (n) link?.send({ t: 'call', n: n[1] - 1 });
});
addEventListener('keyup', e => {
  if (e.code === 'KeyV') talk(false);
});
addEventListener('blur', () => talk(false));

// ---- views that are timed and looked at after every change
function pose({
  n = 40,
  x = -200,
  z = 0,
  yaw = SEAWARD,
  pitch = -0.1,
  T = 0.05,
  spread = 14,
  act,
  state = LAND,
  t = 0,
}) {
  alone({ n, hatch: 0.1 });
  for (let i = 0; i < 6; i++) {
    room.step();
  }
  room.late.length = 0;
  let k = 0;
  for (const p of room.players.values()) {
    const a = k * 2.399,
      r = k ? 1.6 + spread * Math.sqrt(k / n) : 0;
    Object.assign(
      p,
      newborn({
        x: x + Math.cos(a) * r,
        z: z + Math.sin(a) * r,
        yaw: SEAWARD,
        state: k && r > 1 ? state : state,
        born: room.now,
      }),
      { born: room.now - 20 },
    );
    if (p.bot) k++;
    else {
      p.x = x - 3.5;
      p.z = z;
    }
    p.y =
      state === SWIM ? ground(p.x, p.z) * (p.bot ? 0.2 + 0.6 * ((k * 0.618) % 1) : 0.5) : ground(p.x, p.z);
    room.crawling.add(p);
  }
  room.focus.x = x;
  room.focus.z = z;
  room.now += t;
  act?.(room);
  room.left = room.run - 1;
  for (let i = 0; i < 8; i++) steps(STEP);
  st.yaw = yaw;
  st.pitch = pitch;
  fixedT = T;
  camera.snap();
  st.y = mine.state.y;
  settle();
}
const over = () => {
    fixedT = null;
  },
  scenes = [
    { name: 'Hatching', set: () => pose({ x: -262, T: 0.018, pitch: -0.05 }), end: over },
    { name: 'Open beach', set: () => pose({ x: -150, T: 0.05, n: 60, spread: 22 }), end: over },
    {
      name: 'The gull dives',
      set: () =>
        pose({
          x: -120,
          z: 20,
          T: 0.06,
          pitch: 0.12,
          act: r => {
            r.left = r.run - 20;
            r.step();
            const g = r.gulls[0],
              me = [...r.players.values()].find(p => !p.bot);
            if (g) {
              Object.assign(g, {
                x: me.x + 24,
                y: 19,
                z: me.z + 6,
                vx: -22,
                vy: -14,
                vz: -3,
                yaw: 1.7,
                pitch: -0.5,
                mark: me,
                state: 2,
                t: 5,
                speed: 9,
                fixed: null,
              });
            }
          },
        }),
      end: over,
    },
    { name: 'The surf', set: () => pose({ x: -8, z: -30, T: 0.07, t: 3 }), end: over },
    { name: 'Out at sea', set: () => pose({ x: 90, z: 0, T: 0.09, state: SWIM, n: 30 }), end: over },
    {
      name: 'Three hundred',
      set: () => pose({ x: -190, n: 299, T: 0.045, spread: 40, pitch: -0.2 }),
      end: over,
    },
  ];
const bench = new Bench({
  stage,
  scenes,
  update,
  draw,
  keep: () => {
    const p = shell.playing;
    shell.playing = true;
    return () => {
      shell.playing = p;
      over();
    };
  },
});
// The automatic test. Everything it does happens on a beach of its own. Alone, the player then finds their beach as they left it; among
// others they are taken off for the while, so as not to be eaten standing still, and come back by hatching again.
function aside() {
  const was = { ...st },
    all = [others, cards, beasts, calls].map(m => [m, [...m]]),
    lists = [gulls, cups].map(l => [l, [...l]]),
    k = {
      link,
      room,
      bots,
      online,
      id,
      clock,
      mine,
      simT,
      due,
      unsent,
      phase,
      left,
      runs,
      home,
      alive,
      watch,
      diedAt,
      free,
      heldAt,
      ghost,
      joined,
      fuses,
      holes,
      fixedT,
      slowT,
      at: { ...at },
      self: { ...self },
      out: camera.out,
    };
  if (online) link?.close();
  link = null;
  leave();
  online = false;
  return () => {
    leave();
    camera.snap();
    over();
    if (k.online) {
      Object.assign(st, was);
      return dial();
    }
    for (const [m, e] of all) for (const [a, b] of e) m.set(a, b);
    for (const [l, e] of lists) l.push(...e);
    ({
      link,
      room,
      bots,
      online,
      id,
      clock,
      mine,
      simT,
      due,
      unsent,
      phase,
      left,
      runs,
      home,
      alive,
      watch,
      diedAt,
      free,
      heldAt,
      ghost,
      joined,
      fuses,
      holes,
      fixedT,
      slowT,
    } = k);
    Object.assign(at, k.at);
    Object.assign(self, k.self);
    update(0);
    draw(true);
    Object.assign(st, was);
  };
}
let looked = 0;
const tester = new Tour({
  game: 'turtle',
  shell,
  bench,
  keep: aside,
  at: () => [st.x, st.z],
  stops: () => tour({ pose, alone, over, small: TOUCH })(() => room),
  more: () => ({
    turtles: alive,
    corrections: mine.corrections,
    triangles: stage.renderer.info.render.triangles,
  }),
  wrong: () => {
    const t = performance.now(),
      dt = Math.min(0.1, (t - looked) / 1000);
    looked = t;
    return wrong(
      { state: mine.state, eye: { x: eye.x, y: eye.y, z: eye.z, beat: sea.beat.value }, sunk, off: mine.off },
      dt,
    );
  },
});
window.game = {
  tester,
  camera,
  beastAt: seal => [...beasts].find(([k]) => seal === beasts.get(k).now.x > 30)?.[1].now,
  look: dt => look(dt, clock.now(here())),
  bench,
  st,
  stage,
  shell,
  update,
  draw,
  settle,
  sample,
  hud,
  voice,
  pose,
  set: o => {
    Object.assign(st, o);
  },
  get room() {
    return room;
  },
  get mine() {
    return mine;
  },
  get others() {
    return others;
  },
  get link() {
    return link;
  },
  get gulls() {
    return gulls;
  },
  get clock() {
    return clock;
  },
  get id() {
    return id;
  },
  force: v => (forced = v),
  over,
  get phase() {
    return phase;
  },
};

alone({ n: 110, looking: true, hatch: 1.5 });
for (let i = 0; i < 260; i++) steps(STEP);
settle(); // the title: a morning already under way
await stage.compile?.();
draw(true);
shell.open({
  saved: !!kept?.look,
  go: 'Hatch',
  home: server ? 'Leave and hatch again' : 'Start a new beach',
  onGo: () => {},
  onAgain: () => {
    solo = true;
    ghost = true;
    leave();
  },
  onHome: () => {
    leave();
    ghost = true;
  },
});
$('go').textContent = server ? 'Join the others' : 'Hatch';
$('again').textContent = 'Practise alone';
$('again').hidden = !kept?.look && !server;
if (!server)
  $('title').querySelector('p').textContent +=
    ' This is the practice beach: the other hatchlings are led by the computer.';
let last = performance.now();
if (!window.BASE_TEST)
  stage.run(dt => {
    const t = performance.now(),
      real = Math.min(0.25, (t - last) / 1000);
    last = t;
    if (shell.paused && !online) return false;
    update(dt, real);
    draw(false);
    if (shell.playing) quality.update(dt);
    return shell.playing;
  });
if (new URLSearchParams(location.search).has('bench')) show(bench);
