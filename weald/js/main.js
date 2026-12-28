// Weald: a forest with no other side, as most of Europe was a thousand years ago. What every game shares is in base/.
import { Stage, TOUCH } from 'base/stage.js';
import { Shell } from 'base/shell.js';
import { Walker } from 'base/walker.js';
import { Sound } from 'base/sound.js';
import { Traveller } from 'base/traveller.js';
import { Follow } from 'base/follow.js';
import { gait, PACE } from 'base/gait.js';
import { sandV, FRAG } from 'base/glsl.js';
import { turfF } from 'base/glsl-green.js';
import { greenery } from 'base/plants.js';
import { Shafts, Motes, Skies } from 'base/air.js';
import { Puffs } from 'base/water.js';
import { Birds } from 'base/birds.js';
import { Beasts } from 'base/beasts.js';
import { Quality } from 'base/quality.js';
import { Bench, show } from 'base/bench.js';
import { Tour } from 'base/tour.js';
import { YEAR } from 'base/world.js';
import { Realms } from 'base/realms.js';
import { People } from 'base/people.js';
import { Fight } from 'base/fight.js';
import { GEAR, WEAR } from 'base/crowd.js';
import { hash, smooth } from 'base/random.js';
import { sample, out, water, glade } from './land.js';
import { shire, shiresNear, brook, SIZE } from './shire.js';
import { growing, forest } from './grows.js';
import { Brooks } from './brooks.js';
import { Steads, stead } from './steads.js';
import { Things } from './things.js';
import { stops, scenes, tour } from './visit.js';

const wrap = a => a - 6.2831853 * Math.round(a / 6.2831853),
  DAY = 2100,
  FIRST = shire(0, 0),
  HISTORY = 130; // a day is thirty-five minutes
const st = {
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0.04,
  T: 0.09,
  walked: 0,
  played: 0,
  era: 0,
  seed: 1,
  first: false,
  back: 6,
  high: 0,
  hp: 1,
  sword: 0,
  wear: 0,
  taken: {},
};
const stage = new Stage(document.getElementById('view'), {
    sample,
    out,
    wind: [0.45, 0.89],
    land: { v: sandV, f: turfF },
    tall: 400,
    dust: [0.46, 0.54, 0.54],
    haze: 0.01,
    gain: 1.9,
    moss: true,
    uniforms: greenery({ snow: 1e5 }),
  }),
  { eye, U, sky } = stage;
U.uBreeze.value.set(0.45, 0.89, 0.5, 0);
const sound = new Sound(),
  body = new Walker(st),
  plants = growing(stage),
  grove = forest(stage, TOUCH ? 620 : 900),
  brooks = new Brooks(stage),
  skies = new Skies(stage, { high: 900 });
U.uTurf.value.x = grove.far * 0.9;
const shafts = new Shafts(stage, (x, z) => {
    sample(x, z);
    return Math.abs(out.rock) < 0.2 ? out.hue * 0.8 : 0;
  }),
  motes = new Motes(stage),
  mist = new Puffs(stage, 26);
const one = new Traveller(stage, { cloth: [0.085, 0.024, 0.018], dust: [0.1, 0.075, 0.045] }),
  camera = new Follow(eye);
stage.body = one.mesh;
stage.put(one.mesh, st);
const steads = new Steads(stage),
  things = new Things(stage, steads.mat, st.taken),
  up = (x, z) => stage.clip.h(x, z),
  dry = (x, z) => {
    const b = brook(x, z);
    return b.d > b.w + 2;
  },
  people = new People(stage, steads, { up, clear: dry }, { day: DAY, max: 70 }),
  date = () => st.era + st.T;
people.onSay = (line, s) => shell.hint(`“${line}”`, s);
const realms = new Realms(steads, {
  size: SIZE,
  near: shiresNear,
  home: stead,
  date,
  seed: () => st.seed,
  history: HISTORY,
});
const beasts = new Beasts(stage, steads, {
  h: (x, z) => sample(x, z),
  trunks: (x, z, r) => grove.around(x, z, r).map(e => e.d),
  dark: () => smooth(0.02, -0.12, sky.sun.y),
  home(i, j) {
    // where there is grass, and nobody lives
    if (hash(i, j, 951) > 0.6) return null;
    for (let k = 0; k < 12; k++) {
      const x = (i + 0.1 + 0.8 * hash(i, j, 960 + k)) * 420,
        z = (j + 0.1 + 0.8 * hash(j, i, 960 + k)) * 420;
      if (
        glade(x, z) > 0.8 &&
        brook(x, z).d > 25 &&
        shiresNear(x, z, 10).every(o => o.places.every(p => Math.hypot(p.x - x, p.z - z) > 190))
      )
        return { x, z };
    }
    return null;
  },
});
// From which side a spot can be seen best, `d` metres off, with the fewest trunks between.
function sight(x, z, d) {
  let best = 1e9,
    to = 0;
  for (let k = 0; k < 24; k++) {
    const a = k * 0.2618,
      X = x + Math.sin(a) * d,
      Z = z + Math.cos(a) * d;
    let bad = water(X, Z) > sample(X, Z) - 0.1 ? 9 : 0;
    bad += 0.3 * Math.abs(sample(X, Z) - sample(x, z)) + (out.hue > 0.5 ? 0.6 : 0);
    for (let r = 3; r < d + 8; r += 3)
      bad += grove.around(x + Math.sin(a) * r, z + Math.cos(a) * r, r > d - 2 ? 2.6 : 1.6).length;
    if (bad < best) {
      best = bad;
      to = a;
    }
  }
  return { x: x + Math.sin(to) * d, z: z + Math.cos(to) * d, yaw: to, pitch: -0.03 };
}
beasts.nearest = () => {
  const c = FIRST.X + SIZE / 2,
    d = FIRST.Z + SIZE / 2;
  visit({ x: c, z: d, yaw: 0, pitch: 0 });
  beasts.update(0, st, 0);
  let b = null,
    e = 1e9;
  for (const h of beasts.herds.values()) {
    const q = Math.hypot(h.x - c, h.z - d);
    if (q < e) {
      e = q;
      b = h;
    }
  }
  if (!b) return { x: c, z: d };
  visit({ x: b.x, z: b.z, yaw: 0, pitch: 0 });
  const q = b.list[0];
  return sight(q.x, q.z, 23);
};

// ------------------------------------------------------------------ birds: a few families that move on as the walker does
const birds = new Birds(stage, {
    max: TOUCH ? 90 : 140,
    ground: (x, z) => Math.max(stage.clip.h(x, z), water(x, z)),
    perches: (x, z, r, n) => grove.tops(x, z, r, n),
    call: (kind, x, y, z, f) => {
      const dx = x - eye.x,
        dz = z - eye.z,
        d = Math.hypot(dx, y - eye.y, dz);
      sound.bird(
        kind,
        f.size,
        (f.seed ??= Math.random()),
        1 / (1 + (d / 28) ** 1.6),
        Math.sin(Math.atan2(dx, -dz) + eye.yaw) * 0.7,
      );
    },
  }),
  FLOCKS = [
    ['dark', 0.5, 12, 24],
    ['bright', 0.36, 9, 15],
    ['bright', 0.4, 8, 14],
    ['dark', 0.7, 7, 30],
    ['bright', 0.34, 10, 15],
    ['dark', 0.42, 9, 17],
  ].map(([look, size, n, shy], i) => ({ look, size, n, shy, home: { x: 0, z: 1e6, r: 60 }, i }));
let flown = 0;
for (const f of FLOCKS)
  birds.flock({ n: f.n, look: f.look, size: f.size, home: f.home, high: 20, shy: f.shy, speed: 9 });
function follow() {
  for (const f of FLOCKS) {
    const h = f.home;
    if (Math.hypot(h.x - st.x, h.z - st.z) < 300) continue;
    const a = f.i * 1.05 + 1.3 * hash(flown++, f.i, 952),
      r = 60 + 150 * hash(flown, f.i, 953);
    h.x = st.x + Math.sin(a) * r;
    h.z = st.z + Math.cos(a) * r;
    const q = birds.flocks?.[f.i];
    if (q) {
      q.mood = 'fly';
      q.left = 3;
      q.goal = { x: h.x, y: 0, z: h.z };
      for (const b of q.birds)
        Object.assign(b, {
          x: h.x + 16 * (Math.random() - 0.5),
          z: h.z + 16 * (Math.random() - 0.5),
          y: sample(h.x, h.z) + 22 + 6 * Math.random(),
          spot: null,
        });
    }
  }
}
const quality = new Quality(
  stage,
  {
    plants: v => {
      for (const k in plants) plants[k].amount = v;
      steads.crops.cover.amount = v;
      things.amount = v;
      grove.amount = 0.45 + 0.55 * v;
      grove.near = 24 + 26 * v;
      grove.mid = 85 + 60 * v;
    },
    shadows: v => stage.shadowSize(v),
    clouds: v => {
      mist.amount = v;
      shafts.mesh.material.visible = v > 0.35;
    },
  },
  { start: TOUCH ? 'medium' : 'high' },
);

// ------------------------------------------------------------------ what is near enough to matter
let looking = 0;
const lie = { x: 1e9, z: 1e9 };
function tend(dt, all) {
  realms.tend(st, eye, all);
  if ((looking -= dt) <= 0 || all) {
    looking = 0.5;
    if (steads.ground()) {
      if (all) stage.settle(0);
      else stage.clip.stale();
      for (const h of steads.list) if (Math.hypot(h.x - eye.x, h.z - eye.z) < 700) grove.renew(h.x, h.z, 95);
    }
    steads.tend(eye, all, 1100);
    follow();
    if (Math.hypot(lie.x - eye.x, lie.z - eye.z) > 60 || all) fog();
  }
  steads.old(all);
  brooks.tend(all);
  things.update(all);
}
function fog() {
  // mist that lies along the brooks and in the hollows
  lie.x = eye.x;
  lie.z = eye.z;
  mist.list.length = 0;
  const C = 34,
    ci = Math.floor(eye.x / C),
    cj = Math.floor(eye.z / C),
    l = [];
  for (let i = ci - 7; i <= ci + 7; i++)
    for (let j = cj - 7; j <= cj + 7; j++) {
      const x = (i + hash(i, j, 954)) * C,
        z = (j + hash(i, j, 955)) * C,
        b = brook(x, z),
        low = b.d < 26 ? 1 : hash(i, j, 956) < 0.14 ? 0.7 : 0;
      if (low)
        l.push({
          x,
          z,
          low,
          y: sample(x, z) + 1.4,
          w: 15 + 14 * hash(i, j, 957),
          h: 2.6 + 2 * hash(i, j, 958),
          seed: hash(i, j, 959),
          thick: 0,
          far: 230,
        });
    }
  mist.add(...l);
}

// ------------------------------------------------------------------ walking
const ground = { h: (x, z) => sample(x, z), rock: () => Math.max(0, out.rock) },
  walls = (x, z, r) => things.around(x, z, r).concat(steads.around(x, z, r)),
  around = r => grove.around(st.x, st.z, r + 2).concat(walls(st.x, st.z, r));
function onStep({ stone, rock, up: rise, jog, side }) {
  const wet = water(st.x, st.z) > st.y - 0.02;
  sound.step(stone ? 'stone' : wet || rock > 0.14 ? 'gravel' : 'sand', wet ? 1.5 : 0.8, {
    jog,
    up: rise,
    side,
  });
}
let looked = 9,
  rate = 1;
function walk(dt, want = shell.hands.want()) {
  if (st.out) return;
  want = gait(dt, want, { st, one, body, looked });
  const deep = Math.max(0, water(st.x, st.z) - st.y),
    slow = 1 - 0.5 * smooth(0.2, 0.9, deep);
  body.walk *= slow;
  body.jog *= slow;
  st.walked += body.step(dt, want, {
    ground,
    around,
    onStep,
    onLand: v => v > 3 && sound.step('sand', 2.2),
    still: shell.hands.resting,
  });
}
let shade = 0;
function figure(dt) {
  const near = around(9),
    air = !body.ground,
    h = ground.h(st.x, st.z),
    onLand = st.y < h + 0.12,
    slope = onLand ? [(ground.h(st.x + 0.5, st.z) - h) * 2, (ground.h(st.x, st.z + 0.5) - h) * 2] : [0, 0],
    w = U.uBreeze.value,
    blow = 0.8 + 3 * w.z * (0.5 + 0.5 * Math.sin(clock * 0.7));
  one.update(dt, st, body, {
    under: (x, z, y) => body.under(x, z, y, ground, near),
    sit: look.sit,
    air,
    slope,
    wind: [w.x * blow, w.y * blow],
    gaze: Math.abs(wrap(st.yaw - one.yaw)) < 2 ? wrap(st.yaw - one.yaw) : 0,
    onPlant: null,
  });
  sample(st.x, st.z);
  shade += (out.hue - shade) * (1 - Math.exp(-dt * 0.9));
  one.uShade.value +=
    (body.shade * (1 - 0.45 * smooth(0.15, 0.6, out.hue)) - one.uShade.value) * (1 - Math.exp(-dt * 4));
  if (st.first) stage.bodySeen = false;
  else {
    camera.far = st.back;
    camera.height = st.high;
    stage.bodySeen =
      camera.update(
        dt,
        st,
        st.yaw,
        st.pitch,
        (x, z) => Math.max(sample(x, z), water(x, z) + 0.15),
        near.filter(e => !e.tree),
      ) > 0.8;
  }
  one.mesh.visible = stage.bodySeen;
  fight.update(dt);
  U.uMan.value.set(st.x - eye.x, st.y - eye.y, st.z - eye.z, air ? 0 : 1);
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
  onOut: () =>
    shell.blink(() => {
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
      realms.tend(st, eye, true);
      fight.wake();
      const a = Math.random() * 6.283;
      visit({ x: st.x + Math.sin(a) * 75, z: st.z + Math.cos(a) * 75, yaw: a, pitch: 0 });
      shell.hint(
        lost.length
          ? `You wake among the ferns. Your ${lost.join(' and ')} ${lost.length > 1 ? 'are' : 'is'} gone.`
          : 'You wake among the ferns. Somebody has dragged you off the path and left you.',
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
  if (playing) {
    st.played += dt;
    walk(dt);
    within(dt);
  }
  const f = st.T - Math.floor(st.T);
  U.uTime.value = clock % 3600;
  skies.update(dt * Math.min(rate, 8), f);
  const day = date() % YEAR;
  U.uHaze.value = 1 / (5200 - 2600 * Math.min(1, skies.mist * 0.35));
  U.uMist.value.set(0.0014 * skies.mist, st.y + 1, 22, 0.1 + 0.22 * (1 - Math.min(1, sky.sun.y * 2.5)));
  for (const p of mist.list) p.thick = p.low * Math.min(0.62, 0.2 * skies.mist * (day > YEAR / 2 ? 1.25 : 1));
  mist.update();
  look.inside += (body.room - look.inside) * (1 - Math.exp(-dt / 1.1));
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
  steads.update(dt, date(), people.carts, people.camps, { x: U.uBreeze.value.x, y: U.uBreeze.value.y });
  const v = Math.hypot(body.vx, body.vz);
  beasts.update(dt * Math.min(rate, 3), st, v);
  birds.update(
    dt * Math.min(rate, 4),
    { x: st.x, y: st.y, z: st.z, v },
    sky.sun.y > 0 ? 1 - 0.8 * skies.now.rain : 0.1,
  );
  stage.light(st.T, dt, { inside: Math.max(look.inside, 0.62 * shade) });
  if (playing) quality.update(dt);
  shafts.power.value =
    (1 - stage.overcast) * (0.75 + 0.5 * Math.min(1, skies.mist)) * (sky.sun.y > 0.04 ? 1 : 0.15);
  motes.update(skies.now.rain);
  const [run, fall] = brooks.sound(st.x, st.z);
  sound.outdoors({
    river: run,
    fall,
    leaves: Math.min(1, 0.35 + 0.65 * shade) * skies.now.wind,
    rain: skies.now.rain,
  });
  sound.update({
    gust: 0.1 + 0.2 * skies.now.wind,
    storm: 0,
    inside: look.inside,
    slide: 0,
    hum: 0,
    high: 0.2,
  });
  if (playing) sound.quiet(dt, 0);
}
function draw(full) {
  if (fresh) {
    full = true;
    fresh = false;
  }
  tend(1 / 60, false);
  stage.draw(0, { full, budget: 2.5, fast: rate > 3 });
}
function settle(filled) {
  one.place(st, st.yaw);
  camera.snap();
  eye.x = st.x;
  eye.z = st.z;
  tend(0, true);
  if (!filled) stage.settle(0);
  skies.jump();
  sample(st.x, st.z);
  shade = out.hue;
  update(0);
  stage.draw(0, { full: true });
}
// Trees stand where they like. One step aside, if somebody has been put down inside one.
function visit(p) {
  if (!p) p = STOPS[0][1]();
  Object.assign(st, p);
  eye.x = st.x;
  eye.z = st.z;
  Object.assign(body, { vx: 0, vz: 0, vy: 0, ground: true, bob: 0, dip: 0 });
  one.yaw = st.yaw;
  tend(0, true);
  for (let k = 0; k < 40; k++) {
    const a = k * 2.4,
      r = 0.55 * Math.sqrt(k),
      x = p.x + Math.cos(a) * r,
      z = p.z + Math.sin(a) * r;
    if (
      grove.around(x, z, 2.4).length ||
      steads.around(x, z, 0).some(e => e.reach < 40 && !e.d.type && Math.hypot(e.d.x - x, e.d.z - z) < 2)
    )
      continue;
    st.x = x;
    st.z = z;
    break;
  }
  st.y = sample(st.x, st.z);
  for (const e of walls(st.x, st.z, 3))
    st.y = Math.max(
      st.y,
      Math.min(sample(st.x, st.z) + 6, body.under(st.x, st.z, st.y + 1, { h: () => -1e9 }, [e])),
    );
  settle();
}
const meeting = () => {
  const p = realms.meeting(st, DAY);
  if (!p) return visit();
  visit(p);
  visit(sight(p.x - Math.sin(p.yaw) * 19, p.z - Math.cos(p.yaw) * 19, 12));
}; // two bands that are about to come to blows
function pass(days) {
  st.T += days;
  realms.advance();
  people.lying.length = 0;
  people.fray.clear();
  visit({ x: st.x, z: st.z, yaw: st.yaw, pitch: st.pitch });
}

const STOPS = stops(FIRST),
  shell = new Shell({
    id: 'weald-1',
    title: 'Weald',
    line: 'Somebody once walked in to see how far it went.',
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
          ['Where there are deer', () => shell.blink(() => visit(beasts.nearest()))],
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
        label: 'The weather',
        buttons: [
          [
            'Left to itself',
            () => {
              skies.held = false;
            },
            () => !skies.held,
          ],
          ...[
            ['Clear', 'clear'],
            ['Fair', 'fair'],
            ['Broken cloud', 'broken'],
            ['Rain', 'rain'],
            ['Misty', 'misty'],
          ].map(([n, k]) => [
            n,
            () => {
              skies.set(k);
              skies.jump();
            },
            () => skies.held && skies.kind === k,
          ]),
        ],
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
      {
        label: 'How much is drawn',
        buttons: [
          ['Less', 'low'],
          ['Middling', 'medium'],
          ['Everything', 'high'],
        ]
          .map(([n, k]) => [n, () => quality.use(k), () => quality.name === k])
          .concat([
            [
              'Ease off when it is slow',
              () => {
                quality.auto = !quality.auto;
                if (!quality.auto) quality.use(quality.name === 'own' ? 'high' : quality.name);
              },
              () => quality.auto,
            ],
          ]),
        sliders: [
          ['Plants', 0.1, 1, () => quality.set.plants, v => quality.put('plants', v)],
          ['Shadows', 0.3, 1, () => quality.set.shadows, v => quality.put('shadows', v)],
          ['Sharpness', 0.45, 1, () => quality.set.sharp, v => quality.put('sharp', v)],
          ['Mist and light', 0, 1, () => quality.set.clouds, v => quality.put('clouds', v)],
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
  Object.assign(st, { T: 0.09, walked: 0, played: 0, hp: 1, sword: 0, wear: 0 });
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
  for (let i = 0; i < 400 && (!realms.live.size || [...realms.live.values()].some(e => !e.ready)); i++) {
    realms.tend(st, eye, false);
    await new Promise(r => setTimeout(r));
  }
  stage.mark('people');
  steads.ground();
  for (let l = stage.clip.lv.length - 1; l >= 0; l--) {
    stage.settle(0, l);
    await new Promise(r => setTimeout(r));
  }
  stage.mark('ground');
  quality.push();
  await programs;
  stage.mark('programs');
  stage.frame = 0;
  const y = st.y;
  if (saved) settle(true);
  else visit({ x: st.x, z: st.z, yaw: st.yaw, pitch: st.pitch });
  if (saved) st.y = y;
  stage.mark('first picture');
  shell.open({
    saved,
    go: 'Walk',
    home: 'Back to where it began',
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
    ready = shell.ready,
    { auto, name } = quality,
    set = { ...quality.set },
    cut = { ...quality.cut },
    now = { ...skies.now },
    { kind, held } = skies;
  quality.auto = false;
  shell.ready = false;
  shell.playing = true;
  document.body.classList.remove('play');
  return () => {
    Object.assign(st, was);
    for (const k in st.taken) if (!taken[k]) delete st.taken[k];
    realms.clear();
    realms.load(worlds);
    people.lying.length = 0;
    people.fray.clear();
    view(st.first);
    quality.name = name;
    Object.assign(quality.set, set);
    quality.cut = cut;
    quality.auto = auto;
    quality.push();
    Object.assign(skies.now, now);
    Object.assign(skies, { kind, held });
    visit({ x: st.x, z: st.z, yaw: st.yaw, pitch: st.pitch });
    shell.ready = ready;
    document.body.classList.add('play');
  };
}
const kit = {
  meeting,
  st,
  body,
  skies,
  quality,
  shell,
  stage,
  update,
  settle,
  sample,
  visit,
  view,
  pass,
  people,
  steads,
  beasts,
  one,
  fight,
  STOPS,
  hands: () => shell.hands,
};
const bench = new Bench({ stage, update, draw, keep, scenes: scenes(kit) }),
  tester = new Tour({
    game: 'weald',
    shell,
    stage,
    bench,
    update,
    draw,
    keep() {
      const back = keep();
      quality.auto = true;
      return back;
    },
    at: () => [st.x, st.z],
    more: () => ({
      plants: +quality.now('plants').toFixed(2),
      shadows: +quality.now('shadows').toFixed(2),
      clouds: +quality.now('clouds').toFixed(2),
    }),
    stops: () => tour(kit),
    wrong: () =>
      !Number.isFinite(st.x + st.y + st.z + st.yaw + st.pitch)
        ? 'where the traveller is has stopped being a number'
        : st.y < sample(st.x, st.z) - 1.2 && 'under the ground',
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
  steads,
  people,
  things,
  realms,
  plants,
  grove,
  brooks,
  beasts,
  birds,
  quality,
  skies,
  mist,
  shafts,
  fight,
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
  out,
  water,
  brook,
  shire,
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
