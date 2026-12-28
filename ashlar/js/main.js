// Ashlar: an endless desert that has been lived in for a very long time. What every game shares is in base/.
import * as THREE from 'base/vendor/three.module.min.js';
import { Stage } from 'base/stage.js';
import { Shell } from 'base/shell.js';
import { Walker } from 'base/walker.js';
import { Prints } from 'base/prints.js';
import { Scatter } from 'base/scatter.js';
import { Sound } from 'base/sound.js';
import { Traveller } from 'base/traveller.js';
import { Follow } from 'base/follow.js';
import { FRAG } from 'base/glsl.js';
import { WIND } from 'base/dunes.js';
import { Ways, trodden } from 'base/ways.js';
import { Weather } from 'base/weather.js';
import { YEAR } from 'base/world.js';
import { Realms } from 'base/realms.js';
import { People } from 'base/people.js';
import { Fight } from 'base/fight.js';
import { GEAR, WEAR } from 'base/crowd.js';
import { Bench, show } from 'base/bench.js';
import { Tour } from 'base/tour.js';
import { hash, smooth } from 'base/random.js';
import { sample, out, waysNear, extra } from './land.js';
import { realm, realmsNear, SIZE } from './realm.js';
import { Towns, town } from './towns.js';
import { build } from 'base/ruins.js';
import { Things } from './things.js';
import { stops, scenes, tour } from './visit.js';

const wrap = a => a - 6.2831853 * Math.round(a / 6.2831853),
  DAY = 2100,
  FIRST = realm(0, 0),
  HISTORY = 130; // a day is thirty-five minutes. HISTORY: how long a realm has been going, in days, when one first comes to it
const st = {
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0.02,
  T: 0.07,
  walked: 0,
  played: 0,
  era: 0,
  seed: 1,
  first: false,
  back: 6.5,
  high: 0,
  hp: 1,
  sword: 0,
  wear: 0,
  taken: {},
};
const stage = new Stage(document.getElementById('view'), {
    sample,
    out,
    wind: WIND,
    land: trodden(),
    uniforms: Ways.uniforms(),
  }),
  { eye, U, sky } = stage,
  sound = new Sound(),
  body = new Walker(st),
  prints = new Prints(stage),
  scatter = new Scatter(stage, sample, out),
  ways = new Ways(stage, waysNear);
const one = new Traveller(stage),
  camera = new Follow(eye);
stage.body = one.mesh;
stage.put(one.mesh, st);
const towns = new Towns(stage);
towns.U.uFire.value = U.uFire.value; // the same fire lights the ground
const things = new Things(stage, towns.mat, st.taken),
  up = (x, z) => stage.clip.h(x, z),
  people = new People(stage, towns, { up }, { day: DAY, max: 80 }),
  date = () => st.era + st.T;
const ruined = new Map(),
  weather = new Weather(stage, sound, body, {
    wind: WIND,
    tall: (x, z) => [...ruined.values()].map(e => e.d).find(d => Math.hypot(d.x - x, d.z - z) < 500),
  });
people.onSay = (line, s) => shell.hint(`“${line}”`, s);

// ------------------------------------------------------------------ who lives here
const realms = new Realms(towns, {
    size: SIZE,
    near: realmsNear,
    date,
    seed: () => st.seed,
    history: HISTORY,
    home: (p, world, r) => town(p, world, r.folks[p.folk]?.sort ?? 'human'),
    onOpen: e => extra.push(...e.homes),
    onPut(e) {
      for (let i = extra.length; i--;) if (extra[i].world === e.world) extra.splice(i, 1);
    },
  }),
  { live, kept } = realms,
  around1 = all => realms.tend(st, eye, all);
const old1 = new THREE.Color();
let looking = 0;
function tend(dt, all) {
  if ((looking -= dt) <= 0 || all) {
    looking = 0.5;
    towns.tend(eye, all, 1700);
  }
  around1(all);
  const near = realmsNear(eye.x, eye.z, 1700)
      .flatMap(r => r.ruins)
      .filter(q => Math.hypot(q.x - eye.x, q.z - eye.z) < 1700),
    keep = new Set(near.map(q => q.id));
  for (const [id, e] of ruined)
    if (!keep.has(id) && Math.hypot(e.d.x - eye.x, e.d.z - eye.z) > 1900) {
      stage.take(e.on);
      e.mesh.geometry.dispose();
      ruined.delete(id);
    }
  const wait = near.filter(q => !ruined.has(q.id));
  if (wait.length) {
    wait.sort((a, b) => Math.hypot(a.x - eye.x, a.z - eye.z) - Math.hypot(b.x - eye.x, b.z - eye.z));
    for (const q of all ? wait : [wait[0]]) {
      const b = build(q, sample),
        mesh = new THREE.Mesh(b.geometry(), towns.mat);
      mesh.rotation.y = q.yaw;
      mesh.renderOrder = 1;
      ruined.set(q.id, {
        d: q,
        mesh,
        solids: b.solids,
        rooms: [],
        R: mesh.geometry.boundingSphere.radius + mesh.geometry.boundingSphere.center.length(),
        on: stage.put(mesh, q),
      });
    }
  }
  const o = realm(Math.floor(eye.x / SIZE), Math.floor(eye.z / SIZE)).old;
  old1.setRGB(...o);
  if (all) towns.U.uOld.value.copy(old1);
  else towns.U.uOld.value.lerp(old1, 1 - Math.exp(-dt * 0.2));
  things.update(all);
}

// ------------------------------------------------------------------ walking
const ground = { h: (x, z) => sample(x, z), rock: () => out.rock },
  walls = (x, z, r) => {
    const l = things.around(x, z, r);
    for (const e of ruined.values()) if (Math.hypot(e.d.x - x, e.d.z - z) < r + e.R) l.push(e);
    return l.concat(towns.around(x, z, r));
  },
  around = r => walls(st.x, st.z, r);
function onStep({ stone, rock, up: rise, jog, side, heading }) {
  sound.step(stone ? 'stone' : rock > 0.12 ? 'gravel' : 'sand', 1, { jog, up: rise, side });
  if (st.first && !stone)
    prints.add(
      st.x + Math.cos(heading) * 0.13 * side,
      st.z - Math.sin(heading) * 0.13 * side,
      heading,
      -side,
    );
}
let looked = 9,
  rate = 1;
const PACE = [
  { walk: 2.1, jog: 5.4, stride: v => Math.max(0.46, 0.5 + 0.205 * v), runAt: 1.55 },
  { walk: 3.6, jog: 7, stride: null, runAt: 1 },
];
function steer(dt, want) {
  const m = Math.min(1, Math.hypot(want.x, want.z)),
    v = Math.hypot(body.vx, body.vz);
  if (m < 0.01) {
    body.grip = 5;
    return { x: 0, z: 0, jog: false, yaw: one.yaw };
  }
  const to = st.yaw + Math.atan2(-want.x, -want.z),
    off = wrap(to - one.yaw),
    most = (v < 0.6 ? 6 : v < 3 ? 4.2 : 2.7) * dt;
  one.yaw += Math.max(-most, Math.min(most, off * (1 - Math.exp(-dt * 9))));
  body.grip = want.jog ? 2.4 : v > 3 ? 1.8 : 4.5;
  const round = wrap(one.yaw - st.yaw);
  if (looked > 1.4 && want.z < 0.3 && Math.abs(round) < 2.2) st.yaw += Math.sin(round) * 0.42 * m * dt;
  return { x: 0, z: -m * Math.max(0.12, Math.cos(off)), jog: want.jog, yaw: one.yaw };
}
function walk(dt, want = shell.hands.want()) {
  if (weather.held || st.out) return;
  Object.assign(body, {
    walk: PACE[+st.first].walk,
    jog: PACE[+st.first].jog,
    stride: PACE[+st.first].stride,
  });
  if (st.first) {
    body.grip = 9;
    one.yaw = st.yaw;
  } else want = steer(dt, want);
  st.walked += body.step(dt, want, {
    ground,
    around,
    onStep,
    onLand: v => v > 3 && sound.step('sand', 2.2),
    still: shell.hands.resting,
  });
}
function figure(dt) {
  const near = around(10),
    air = !!weather.held || !body.ground,
    h = ground.h(st.x, st.z),
    onSand = st.y < h + 0.12,
    slope = onSand ? [(ground.h(st.x + 0.5, st.z) - h) * 2, (ground.h(st.x, st.z + 0.5) - h) * 2] : [0, 0],
    blow = 2.2 + 8 * weather.gust + 12 * weather.storm;
  one.update(dt, st, body, {
    under: (x, z, y) => body.under(x, z, y, ground, near),
    sit: look.sit,
    air,
    slope,
    wind: [WIND[0] * blow, WIND[1] * blow],
    gaze: Math.abs(wrap(st.yaw - one.yaw)) < 2 ? wrap(st.yaw - one.yaw) : 0,
    onPlant: st.first
      ? null
      : (x, z, yaw, side) => {
          if (body.under(x, z, st.y, ground, near) < ground.h(x, z) + 0.03)
            prints.add(x, z, yaw + Math.PI, side);
        },
  });
  one.uShade.value += (body.shade - one.uShade.value) * (1 - Math.exp(-dt * 4));
  if (st.first) stage.bodySeen = false;
  else {
    camera.far = st.back;
    camera.height = st.high;
    stage.bodySeen = camera.update(dt, st, st.yaw, st.pitch, ground.h, near) > 0.8;
  }
  one.mesh.visible = stage.bodySeen;
  fight.update(dt);
  U.uMan.value.set(st.x - eye.x, st.y - eye.y, st.z - eye.z, stage.bodySeen && !air ? 1 : 0);
}

// ------------------------------------------------------------------ taking things, and being laid out
const LABEL = { sword: 'Take the sword', helmet: 'Take the helmet', armour: 'Take the armour' };
let hand = null,
  reach = 0;
function within(dt) {
  if ((reach -= dt) > 0) return;
  reach = 0.2;
  hand = null;
  const want = k =>
    k === 'sword'
      ? !st.sword
      : k === 'helmet'
        ? !(st.wear & WEAR.helmet)
        : k === 'armour'
          ? !(st.wear & WEAR.plates)
          : false;
  let best = 2.4;
  for (const o of things.near(st.x, st.z, 2.4))
    if (o.can && want(o.can)) {
      const d = Math.hypot(o.x - st.x, o.z - st.z);
      if (d < best) {
        best = d;
        hand = { kind: o.can, act: () => things.take(o) };
      }
    }
  for (const l of people.lying) {
    const d = Math.hypot(l.x - st.x, l.z - st.z),
      g = l.how,
      k =
        want('sword') && g.gear === GEAR.sword
          ? 'sword'
          : want('armour') && g.wear & WEAR.plates
            ? 'armour'
            : want('helmet') && g.wear & WEAR.helmet
              ? 'helmet'
              : null;
    if (k && d < best) {
      best = d;
      hand = {
        kind: k,
        act: () => {
          if (k === 'sword') g.gear = GEAR.none;
          else g.wear -= k === 'helmet' ? WEAR.helmet : WEAR.plates;
        },
      };
    }
  }
  shell.offer('take', hand && LABEL[hand.kind]);
}
function pick() {
  if (!hand) return;
  hand.act();
  sound.clang(0.4);
  if (hand.kind === 'sword') st.sword = 1;
  else st.wear |= hand.kind === 'helmet' ? WEAR.helmet : WEAR.plates;
  hand = null;
  reach = 0;
  shell.offer('take', null);
}
const fight = new Fight(stage, people, st, one, {
  frag: FRAG,
  sound,
  onOut: o =>
    shell.blink(() => {
      // whoever did it takes what they want and leaves
      st.T += 0.35 + 0.3 * Math.random();
      const lost = [];
      if (st.sword && Math.random() < 0.6) {
        st.sword = 0;
        lost.push('sword');
      }
      if (st.wear && Math.random() < 0.4) {
        st.wear = 0;
        lost.push('armour');
      }
      around1(true);
      fight.wake();
      const h = towns.list.reduce(
          (a, b) =>
            Math.hypot(b.x - st.x, b.z - st.z) < Math.hypot((a?.x ?? 1e9) - st.x, (a?.z ?? 1e9) - st.z)
              ? b
              : a,
          null,
        ),
        d = h ? Math.hypot(h.x - st.x, h.z - st.z) : 1e9,
        p = { x: st.x, z: st.z, yaw: st.yaw, pitch: 0 };
      if (d < 110) {
        const a = Math.atan2(st.x - h.x, st.z - h.z);
        Object.assign(p, { x: h.x + Math.sin(a) * 118, z: h.z + Math.cos(a) * 118, yaw: a + Math.PI });
      }
      visit(p);
      shell.hint(
        lost.length
          ? `You wake in the sand. Your ${lost.join(' and ')} ${lost.length > 1 ? 'are' : 'is'} gone.`
          : o?.world?.kin(o.p) === 'machine'
            ? 'You wake in the sand. You have been put down neatly, with your hands folded.'
            : 'You wake in the sand. Whoever it was has lost interest.',
        7,
      );
    }),
});

// ------------------------------------------------------------------ one frame
const look = { inside: 0, sit: 0 };
let clock = 0,
  fresh = false;
function update(dt) {
  const resting = shell.hands.resting,
    playing = shell.playing;
  clock += dt;
  rate += ((resting ? 70 : 1) - rate) * (1 - Math.exp(-dt * 0.9));
  st.T += (dt * rate) / DAY;
  U.uTime.value = clock % 3600;
  if (playing) {
    st.played += dt;
    walk(dt);
    within(dt);
  }
  weather.update(dt, rate, st.T, playing, body.room);
  U.uHaze.value = 1 / (9500 - 3500 * weather.storm);
  look.sit += ((resting ? 1 : 0) - look.sit) * (1 - Math.exp(-dt * 2.2));
  body.dip *= Math.exp(-dt * 5);
  shell.hands.poll(dt);
  looked += dt;
  eye.x = st.x;
  eye.z = st.z;
  eye.y = st.y + 1.68 - body.dip - look.sit * 0.78 + Math.abs(Math.sin(body.bob)) * 0.045;
  eye.yaw = st.yaw;
  eye.pitch = st.pitch;
  eye.roll = Math.sin(body.bob) * 0.0016;
  figure(dt);
  if (!st.first) eye.roll = 0;
  people.update(dt, date(), st, playing);
  towns.update(dt, date(), people.carts, people.camps, { x: WIND[0], y: WIND[1] });
  ways.update(dt);
  stage.light(st.T, dt, { inside: 0, storm: weather.storm });
  prints.update(dt, rate);
  scatter.update(0);
  sound.update({
    gust: weather.gust,
    storm: weather.storm,
    inside: 0,
    slide: body.slide,
    hum: 0,
    high: smooth(20, 90, st.y),
  });
  if (playing && !weather.now && weather.storm < 0.1) sound.quiet(dt, 0);
}
function draw(full) {
  if (fresh) {
    full = true;
    fresh = false;
  }
  tend(1 / 60, false);
  stage.draw(0, { full, budget: 2.5, fast: rate > 3 });
}
function settle() {
  one.place(st, st.yaw);
  camera.snap();
  eye.x = st.x;
  eye.z = st.z;
  stage.settle(0);
  tend(0, true);
  ways.update(0, true);
  update(0);
  scatter.update(0, true);
  stage.draw(0, { full: true });
}
function visit(p) {
  weather.clear();
  if (!p) p = stops(FIRST)[0][1]();
  Object.assign(st, p);
  st.y = sample(st.x, st.z);
  eye.x = st.x;
  eye.z = st.z;
  Object.assign(body, { vx: 0, vz: 0, vy: 0, ground: true, bob: 0, dip: 0 });
  one.yaw = st.yaw;
  prints.n = 0;
  tend(0, true);
  for (const e of around(3))
    st.y = Math.max(
      st.y,
      Math.min(sample(st.x, st.z) + 12, body.under(st.x, st.z, p.y ?? st.y + 1, { h: () => -1e9 }, [e])),
    );
  settle();
}
const meeting = () => visit(realms.meeting(st, DAY));
// Letting time go by: every realm near by lives through it.
function pass(days) {
  st.T += days;
  realms.advance();
  people.lying.length = 0;
  people.fray.clear();
  visit({ x: st.x, z: st.z, yaw: st.yaw, pitch: st.pitch });
}

const STOPS = stops(FIRST),
  shell = new Shell({
    id: 'ashlar-1',
    title: 'Ashlar',
    line: 'Everything here was something else first.',
    touchHow:
      'Left thumb walks, and further out goes faster. Right thumb looks. Tap the left side twice to keep walking. Stop beside people and they may talk. Strike when you have to. Hold Rest and time passes.',
    keysHow:
      'W A S D to walk, Shift to go faster, F to keep walking. The mouse looks, and its button or E strikes. T takes what lies at your feet. V changes the view. Hold R to rest while time passes. Escape pauses.',
    look: (dx, dy) => {
      looked = 0;
      st.yaw -= dx;
      st.pitch = Math.max(-1.5, Math.min(1.5, st.pitch - dy));
    },
    onPlay: () => {
      sound.vol = shell.prefs.vol;
      sound.start();
    },
    onPause: () => sound.mute(true),
    report: () => stage.report(),
    test: () => tester,
    acts: [
      { id: 'strike', label: 'Strike', key: 'KeyE', click: true, press: () => fight.strike() },
      { id: 'take', label: 'Take', key: 'KeyT', hidden: true, press: pick },
    ],
    extras: [
      {
        label: 'The view',
        buttons: [
          ['Behind the traveller', () => view(false), () => !st.first],
          ["Through the traveller's eyes", () => view(true), () => st.first],
        ],
        sliders: [
          ['How far back', 3, 16, () => st.back, v => (st.back = v)],
          ['How high', -2, 6, () => st.high, v => (st.high = v)],
        ],
      },
      {
        label: 'Go to',
        fold: true,
        buttons: [
          ...STOPS.map(([n, f]) => [n, () => shell.blink(() => visit(f()))]),
          ['Where two bands are about to meet', () => shell.blink(meeting)],
        ],
      },
      {
        label: 'Go away, and come back here after',
        buttons: [
          ['A season', YEAR / 4],
          ['A year', YEAR],
          ['Five years', YEAR * 5],
        ].map(([n, d]) => [n, () => shell.blink(() => pass(d))]),
      },
      {
        label: 'The hour',
        buttons: [
          ['Sunrise', 0.99],
          ['Morning', 0.1],
          ['Noon', 0.3],
          ['Sunset', 0.605],
          ['Night', 0.8],
        ].map(([n, T]) => [
          n,
          () => {
            st.T = Math.floor(st.T) + T + (T < st.T % 1 ? 1 : 0);
            stage.frame = 0;
            update(0);
            fresh = true;
          },
        ]),
      },
      {
        label: 'Call up the weather',
        buttons: [
          ['Dust storm', 'wall'],
          ['Tornado', 'tornado'],
          ['Lightning', 'thunder'],
          ['Dust devil', 'devil'],
        ].map(([n, k]) => [n, () => weather.start(k, true)]),
      },
      {
        label: 'In your hands',
        buttons: [
          [
            'A sword',
            () => {
              st.sword = +!st.sword;
            },
            () => !!st.sword,
          ],
          [
            'Helmet and armour',
            () => {
              st.wear = st.wear ? 0 : WEAR.helmet + WEAR.plates;
            },
            () => !!st.wear,
          ],
        ],
      },
      { label: 'How fast it runs here', buttons: [['Speed test, about two minutes', () => show(bench)]] },
    ],
  });
shell.hands.runAt = PACE[0].runAt;
shell.hands.wheel = k => {
  if (!st.first) st.back = Math.max(3, Math.min(16, st.back * (k > 0 ? 1.1 : 0.91)));
};
addEventListener('keydown', e => {
  if (e.code === 'KeyV' && !e.repeat && shell.playing) view(!st.first);
});
function view(first) {
  st.first = first;
  shell.hands.runAt = PACE[+first].runAt;
  camera.snap();
  one.lastYaw = undefined;
  if (!first) one.yaw = st.yaw;
}
shell.onVolume = v => sound.setVolume(v);
shell.state = () => {
  const { out: gone, ...o } = st;
  return { ...o, worlds: realms.save() };
};
function afresh() {
  realms.clear();
  st.seed = window.BASE_TEST ? 5 : Math.floor(Math.random() * 1e6);
  st.era = HISTORY * 2;
  for (const k in st.taken) delete st.taken[k];
  Object.assign(st, { T: 0.07, walked: 0, played: 0, hp: 1, sword: 0, wear: 0 });
  weather.n = 0;
  weather.next = 140;
}
const teach = () => setTimeout(() => shell.hint(shell.how, 12), 2500);
async function begin() {
  const s = shell.load(),
    saved = s && Number.isFinite(s.x) && s.played > 20;
  afresh();
  Object.assign(st, STOPS[0][1]());
  if (saved) {
    const { worlds, taken, ...o } = s;
    for (const k of Object.keys(st)) if (k !== 'taken') st[k] = o[k] ?? st[k];
    Object.assign(st.taken, taken);
    realms.load(worlds);
  } else st.y = sample(st.x, st.z);
  st.out = false;
  view(st.first);
  eye.x = st.x;
  eye.z = st.z;
  const programs = stage.compile();
  for (let l = stage.clip.lv.length - 1; l >= 0; l--) {
    stage.settle(0, l);
    await new Promise(r => setTimeout(r));
  }
  stage.mark('ground');
  for (let i = 0; i < 400 && (!live.size || [...live.values()].some(e => !e.ready)); i++) {
    around1(false);
    await new Promise(r => setTimeout(r));
  }
  stage.mark('people');
  tend(0, true);
  await programs;
  stage.mark('programs');
  stage.frame = 0;
  settle();
  stage.mark('first picture');
  shell.open({
    saved,
    go: 'Walk',
    home: 'Back to the first well',
    onGo: () => {
      if (!saved && st.played < 5) teach();
    },
    onAgain: () => {
      afresh();
      visit();
      teach();
    },
    onHome: () => visit(),
  });
  if (!window.BASE_TEST)
    stage.run(dt => {
      if (!shell.paused) {
        update(dt);
        draw(false);
      }
      return shell.playing;
    });
}
function keep() {
  const { taken, ...was } = structuredClone(st),
    worlds = realms.save(),
    ready = shell.ready;
  shell.ready = false;
  shell.playing = true;
  document.body.classList.remove('play');
  return () => {
    weather.clear();
    Object.assign(st, was);
    for (const k in st.taken) if (!taken[k]) delete st.taken[k];
    realms.clear();
    realms.load(worlds);
    people.lying.length = 0;
    people.fray.clear();
    view(st.first);
    const y = st.y;
    visit({ x: st.x, z: st.z, yaw: st.yaw, pitch: st.pitch });
    st.y = y;
    shell.ready = ready;
    document.body.classList.add('play');
  };
}
const kit = {
  meeting,
  st,
  body,
  weather,
  shell,
  stage,
  update,
  settle,
  sample,
  visit,
  view,
  pass,
  people,
  towns,
  one,
  fight,
  STOPS,
  hands: () => shell.hands,
};
const bench = new Bench({ stage, update, draw, keep, scenes: scenes(kit) }),
  tester = new Tour({
    game: 'ashlar',
    shell,
    stage,
    bench,
    update,
    draw,
    keep,
    at: () => [st.x, st.z],
    stops: () => tour(kit),
    wrong: () =>
      !Number.isFinite(st.x + st.y + st.z + st.yaw + st.pitch)
        ? 'where the traveller is has stopped being a number'
        : !weather.held && st.y < sample(st.x, st.z) - 1.2 && 'under the sand',
  });
window.game = {
  meeting,
  bench,
  tester,
  st,
  stage,
  U,
  sky,
  eye,
  body,
  shell,
  towns,
  people,
  things,
  ruined,
  live,
  kept,
  fight,
  weather,
  one,
  camera,
  view,
  visit,
  pass,
  STOPS,
  sound,
  walk,
  walls,
  update,
  draw,
  settle,
  sample,
  realm,
  date,
  get worlds() {
    return realms.worlds;
  },
  set: o => {
    Object.assign(st, o);
    if (o.y === undefined) st.y = sample(st.x, st.z);
    one.yaw = st.yaw;
    settle();
  },
};
begin();
