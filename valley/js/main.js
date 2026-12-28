// The green valley. What every game shares is in base/; this file is only what is this one's own.
import * as THREE from 'base/vendor/three.module.min.js';
import { Stage, TOUCH } from 'base/stage.js';
import { Shell } from 'base/shell.js';
import { Walker } from 'base/walker.js';
import { Sound } from 'base/sound.js';
import { Traveller } from 'base/traveller.js';
import { Follow } from 'base/follow.js';
import { sandV } from 'base/glsl.js';
import { turfF } from 'base/glsl-green.js';
import { greenery } from 'base/plants.js';
import { Shafts, Motes, Skies } from 'base/air.js';
import { smooth } from 'base/random.js';
import { sample, out, sites, water, level, river, middle, half, SIDE } from './land.js';
import { growing, forest } from './grows.js';
import { Birds } from 'base/birds.js';
import { Quality } from 'base/quality.js';
import { Bench, show } from 'base/bench.js';
import { scenes } from './scenes.js';
import { Tour } from 'base/tour.js';
import { tour } from './tour.js';
import { Ruins } from './ruins.js';
import { Waters } from './waters.js';
import { World, YEAR } from 'base/world.js';
import { Fight } from 'base/fight.js';
import { FRAG } from 'base/glsl.js';
import { setting, homes as places } from './folk.js';
import { Homes } from './homes.js';
import { People } from 'base/people.js';
import { Rooms } from 'base/rooms.js';
import { hollow, outside, mouth, head } from './hollow.js';

const wrap = a => a - 6.2831853 * Math.round(a / 6.2831853),
  DAY = 1800,
  START = { yaw: 0.25, pitch: 0.03, T: 0.1 };
const st = { x: 0, y: 0, z: 0, ...START, walked: 0, played: 0, era: 0, first: false, back: 6.5, high: 0 };
const stage = new Stage(document.getElementById('view'), {
    sample,
    out,
    wind: [0.45, 0.89],
    land: { v: sandV, f: turfF },
    tall: 1500,
    dust: [0.5, 0.55, 0.58],
    haze: 0.007,
    gain: 1.75,
    moss: true,
    uniforms: greenery({ snow: 900 }),
  }),
  { eye, U, sky } = stage;
U.uBreeze.value.set(0.45, 0.89, 0.5, 0);
const sound = new Sound(),
  body = new Walker(st),
  plants = growing(stage),
  grove = forest(stage, TOUCH ? 1500 : 1900),
  waters = new Waters(stage),
  skies = new Skies(stage, { high: 1250 });
U.uTurf.value.x = grove.far * 0.92;
const shafts = new Shafts(stage, (x, z) => {
    sample(x, z);
    return out.rock < 0.2 ? out.hue : 0;
  }),
  motes = new Motes(stage);
const one = new Traveller(stage),
  camera = new Follow(eye);
stage.body = one.mesh;
stage.put(one.mesh, st);

const ruins = new Ruins(stage),
  homes = new Homes(stage),
  people = new People(
    stage,
    homes,
    {
      up,
      clear: (x, z) => Math.abs(x - river(z)) > half(z) + 3,
      posts: setting.roads
        .filter(r => r.crossing)
        .map(r => {
          const g = r.gate,
            side = g[0] > river(g[1]) ? 1 : -1;
          return {
            world: () => world,
            road: r.id,
            at: i => ({
              x: g[0] + side * (2.5 + 1.4 * i),
              z: g[1] + (i % 2 ? -2.4 : 2.6),
              yaw: (side * -Math.PI) / 2 + i * 0.5,
            }),
          };
        }),
    },
    { day: DAY },
  );
const fight = new Fight(stage, people, st, one, {
  frag: FRAG,
  sound,
  onOut: o =>
    shell.blink(() => {
      st.T += 0.4;
      catchUp();
      fight.wake();
      if (st.sword && Math.random() < 0.5) st.sword = 0;
      const h = places.reduce((a, b) =>
          Math.hypot(b.x - st.x, b.z - st.z) < Math.hypot(a.x - st.x, a.z - st.z) ? b : a,
        ),
        a = Math.atan2(st.x - h.x, st.z - h.z);
      Object.assign(st, { x: h.x + Math.sin(a) * 58, z: h.z + Math.cos(a) * 58 });
      visit({ x: st.x, z: st.z, yaw: a + Math.PI, pitch: 0 });
      shell.hint('You wake at the edge of the fields. Somebody dragged you out here.', 7);
    }),
});
const span = sites.find(q => q.id === 'bridge'),
  hw = half(span.z) + 9;
function up(x, z) {
  let y = stage.clip.h(x, z);
  if (Math.abs(z - span.z) < 9 && Math.abs(x - span.x) < hw + 16) {
    const e = Math.abs(x - span.x);
    y = Math.max(
      y,
      span.y +
        (e < hw ? 1.1 + 3.6 * Math.cos((e / hw) * 1.45) : (1.1 + 3.6 * Math.cos(1.45)) * (1 - (e - hw) / 16)),
    );
  }
  return y;
} // the bridge counts as ground
const take = w => {
  world = w;
  for (const h of places) h.world = w;
};
// The people of the valley and all that befalls them go on whether or not anyone is there: base/world.js. era: the world's day when T was 0.
let world = null,
  looking = 0;
const BEGIN = YEAR * 3 + 30,
  date = () => st.era + st.T;
function newWorld(seed = window.BASE_TEST ? 10 : Math.floor(Math.random() * 1e6)) {
  take(new World(setting, seed));
  st.era = BEGIN - Math.floor(st.T);
}
people.onSay = (line, s) => shell.hint(`“${line}”`, s);
// Birds sit in the tree tops and on whatever is left standing.
const ledges = [];
const birds = new Birds(stage, {
  max: TOUCH ? 130 : 220,
  ground: (x, z) => Math.max(stage.clip.h(x, z), water(x, z)),
  perches: (x, z, r, n) => {
    const near = ledges.filter(p => Math.hypot(p.x - x, p.z - z) < r * 1.6);
    if (near.length > 3 && Math.random() < 0.7)
      return Array.from({ length: n }, () => near[Math.floor(Math.random() * near.length)]);
    return grove.tops(x, z, r, n);
  },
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
});
const quality = new Quality(
  stage,
  {
    plants: v => {
      for (const k in plants) plants[k].amount = v;
      homes.crop.amount = v;
      grove.amount = 0.45 + 0.55 * v;
      grove.near = 26 + 32 * v;
      grove.mid = 95 + 70 * v;
    },
    shadows: v => stage.shadowSize(v),
    clouds: v => {
      waters.spray.amount = waters.banks.amount = waters.low.amount = v;
      shafts.mesh.material.visible = v > 0.35;
    },
  },
  { start: TOUCH ? 'medium' : 'high' },
);
function hatch() {
  // who lives where
  for (const s of sites) {
    const e = ruins.list.find(q => q.d === s);
    if (!e) continue;
    for (const h of e.solids)
      if (h.hi[1] > 3.5 && h.hi[1] < 90) {
        const x = (h.lo[0] + h.hi[0]) / 2,
          z = (h.lo[2] + h.hi[2]) / 2,
          c = Math.cos(s.yaw),
          q = Math.sin(s.yaw);
        if (
          e.solids.every(
            o =>
              o === h || x < o.lo[0] || x > o.hi[0] || z < o.lo[2] || z > o.hi[2] || o.hi[1] < h.hi[1] + 0.05,
          )
        )
          for (const t of [-0.35, 0, 0.35]) {
            const X =
                x +
                t * (h.hi[0] - h.lo[0]) * (Math.abs(h.hi[0] - h.lo[0]) > Math.abs(h.hi[2] - h.lo[2]) ? 1 : 0),
              Z =
                z +
                t * (h.hi[2] - h.lo[2]) * (Math.abs(h.hi[0] - h.lo[0]) > Math.abs(h.hi[2] - h.lo[2]) ? 0 : 1);
            ledges.push({ x: s.x + X * c + Z * q, y: s.y + h.hi[1] + 0.08, z: s.z - X * q + Z * c });
          }
      }
  }
  const at = (id, r) => {
    const s = sites.find(q => q.id === id);
    return { x: s.x, z: s.z, r };
  };
  birds.flock({ n: 18, look: 'dark', size: 0.55, home: at('gate', 60), high: 16, shy: 15 });
  birds.flock({ n: 26, look: 'white', size: 0.8, home: at('aqueduct', 150), high: 48, shy: 26, speed: 11 });
  birds.flock({ n: 20, look: 'dark', size: 0.6, home: at('temple', 80), high: 34, shy: 24 });
  birds.flock({ n: 14, look: 'bright', size: 0.42, home: at('temple', 60), high: 22, shy: 14, speed: 8 });
  birds.flock({ n: 14, look: 'bright', size: 0.4, home: at('round', 70), high: 16, shy: 14, speed: 8 });
  birds.flock({
    n: 30,
    look: 'white',
    size: 0.95,
    home: { x: river(-1190), z: -1190, r: 130 },
    high: 42,
    sits: false,
    speed: 11,
    spread: 1.8,
  });
  birds.flock({
    n: 3,
    look: 'dark',
    size: 2.3,
    home: { x: middle(150), z: 150, r: 330 },
    high: 190,
    sits: false,
    speed: 13,
    spread: 6,
  });
  for (let i = 0; i < 9; i++) {
    const z = 520 - i * 200,
      x = middle(z) + (i % 2 ? 1 : -1) * 150;
    birds.flock({
      n: 9 + (i % 4) * 3,
      look: i % 3 ? 'dark' : 'bright',
      size: 0.36 + 0.08 * (i % 3),
      home: { x, z, r: 70 },
      high: 20,
      shy: 17,
      speed: 8.5,
    });
  }
}
// The one place here with an inside, and the two ways into it.
const rooms = new Rooms(stage, {
    st,
    body,
    one,
    out: () => {
      camera.snap();
      settle(true);
      stage.settle(0);
      draw(true);
      stage.exposure *= sky.sun.y > 0 ? 2.2 : 0.5;
    },
  }),
  hidden = outside(stage);
rooms.add(mouth, head, () => hollow(ruins.face));
const ground = {
  h: (x, z) => (rooms.now ? rooms.ground.h() : sample(x, z)),
  rock: () => (rooms.now ? 1 : Math.max(0, out.rock)),
};
const around = r => {
  if (rooms.now) return rooms.now.things;
  const L = grove.around(st.x, st.z, r + 2);
  return L.concat(
    ruins.around(st.x, st.z, r),
    homes.around(st.x, st.z, r),
    hidden.filter(e => Math.hypot(e.d.x - st.x, e.d.z - st.z) < e.r + r),
  );
};
function onStep({ stone, rock, up, jog, side }) {
  const wet = !rooms.now && water(st.x, st.z) > st.y - 0.02;
  sound.step(stone ? 'stone' : wet || rock > 0.14 ? 'gravel' : 'sand', wet ? 1.5 : 0.8, { jog, up, side });
}
let looked = 9;
const PACE = [
  { walk: 2.1, jog: 5.2, stride: v => Math.max(0.46, 0.5 + 0.205 * v), runAt: 1.55 },
  { walk: 3.4, jog: 6.5, stride: null, runAt: 1 },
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
  const P = PACE[+st.first],
    deep = rooms.now ? 0 : Math.max(0, water(st.x, st.z) - st.y),
    slow = 1 - 0.62 * smooth(0.25, 1.1, deep);
  Object.assign(body, { walk: P.walk * slow, jog: P.jog * slow, stride: P.stride });
  if (st.first) {
    body.grip = 9;
    one.yaw = st.yaw;
  } else want = steer(dt, want);
  const x = st.x,
    y = st.y,
    z = st.z,
    stood = body.ground;
  st.walked += body.step(dt, want, {
    ground,
    around,
    onStep,
    onLand: v => v > 3 && sound.step('sand', 2.2),
    still: shell.hands.resting,
  });
  if (rooms.step()) return;
  const v = Math.hypot(body.vx, body.vz) || 1,
    ax = st.x + (body.vx / v) * 0.3,
    az = st.z + (body.vz / v) * 0.3,
    wet = rooms.now || !stood ? 0 : water(ax, az) - body.under(ax, az, y, ground, around(1));
  if (wet > 1.15 && wet > water(x, z) - y) {
    if (!body.ground) {
      st.y = y;
      body.vy = 0;
      body.ground = true;
    }
    st.x = x;
    st.z = z;
    body.vx *= 0.5;
    body.vz *= 0.5;
  } // too deep to go on
}
function figure(dt) {
  const near = around(9),
    air = !body.ground,
    h = ground.h(st.x, st.z),
    onLand = !rooms.now && st.y < h + 0.12,
    slope = onLand ? [(ground.h(st.x + 0.5, st.z) - h) * 2, (ground.h(st.x, st.z + 0.5) - h) * 2] : [0, 0],
    w = U.uBreeze.value,
    blow = 1.5 + 6 * w.z * (0.5 + 0.5 * Math.sin(clock * 0.7));
  one.update(dt, st, body, {
    under: (x, z, y) => body.under(x, z, y, ground, near),
    sit: look.sit,
    air,
    slope,
    wind: rooms.now ? [0, 0] : [w.x * blow, w.y * blow],
    gaze: Math.abs(wrap(st.yaw - one.yaw)) < 2 ? wrap(st.yaw - one.yaw) : 0,
    onPlant: null,
  });
  sample(st.x, st.z);
  if (rooms.now) out.hue = 0;
  wood = out.hue;
  const shade = body.shade * (1 - 0.45 * smooth(0.15, 0.6, out.hue));
  one.uShade.value += (shade - one.uShade.value) * (1 - Math.exp(-dt * 4));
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
        (x, z) => (rooms.now ? st.y - 3 : Math.max(sample(x, z), water(x, z) + 0.15)),
        near.filter(e => !e.tree),
      ) > 0.8;
  }
  one.mesh.visible = stage.bodySeen;
  if (!rooms.now) fight.update(dt);
  U.uMan.value.set(st.x - eye.x, st.y - eye.y, st.z - eye.z, air ? 0 : 1);
}
const look = { inside: 0, sit: 0 };
let clock = 0,
  rate = 1,
  under = 0,
  wood = 0,
  lit = 0.02;
function update(dt) {
  const resting = shell.hands.resting,
    playing = shell.playing;
  clock += dt;
  rate += ((resting ? 60 : 1) - rate) * (1 - Math.exp(-dt * 0.9));
  st.T += (dt * rate) / DAY;
  if (playing) {
    st.played += dt;
    walk(dt);
  }
  const f = st.T - Math.floor(st.T);
  U.uTime.value = clock % 3600;
  skies.update(dt * Math.min(rate, 8), f);
  U.uHaze.value = 1 / (15000 - 7000 * Math.min(1, skies.mist * 0.35));
  U.uMist.value.set(0.001 * skies.mist, level(st.z) + 2, 26, 0.1 + 0.22 * (1 - Math.min(1, sky.sun.y * 2.5)));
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
  live(dt, playing);
  if (rooms.now) out.hue = 0;
  under += (0.55 * out.hue - under) * (1 - Math.exp(-dt * 0.9));
  stage.light(st.T, dt, { inside: Math.max(look.inside, under) });
  if (rooms.now) U.uExp.value = stage.exposure = lit += (0.95 - lit) * (1 - Math.exp(-dt * 1.3));
  else {
    lit = 0.02;
    birds.update(
      dt * Math.min(rate, 4),
      { x: st.x, y: st.y, z: st.z, v: Math.hypot(body.vx, body.vz) },
      sky.sun.y > 0 ? 1 - 0.8 * skies.now.rain : 0.1,
    );
  }
  if (playing) quality.update(dt);
  if (rooms.now) {
    const q = st.z - rooms.now.at.z;
    sound.outdoors({
      river: 0,
      fall: 0.5 / (1 + (Math.max(0, q) / 9) ** 2),
      leaves: 0.12 * smooth(24, 40, q),
      rain: 0,
    });
  } else {
    let fall = 0;
    for (const m of waters.marks)
      fall += m.loud / (1 + (Math.hypot(m.x - eye.x, m.y - eye.y, m.z - eye.z) / m.r) ** 2);
    const dr = Math.max(0, Math.abs(st.x - river(st.z)) - half(st.z));
    sound.outdoors({
      river: 1 / (1 + (dr / 16) ** 2),
      fall: Math.min(1, fall),
      leaves: Math.min(1, out.hue + 0.25) * skies.now.wind,
      rain: skies.now.rain,
    });
  }
  shafts.power.value =
    (1 - stage.overcast) * (0.5 + 0.5 * Math.min(1, skies.mist)) * (sky.sun.y > 0.04 ? 1 : 0.15);
  motes.update(skies.now.rain);
  waters.update(dt, st, skies.mist);
  sound.update({
    gust: 0.18 + 0.3 * skies.now.wind,
    storm: 0,
    inside: look.inside,
    slide: 0,
    hum: 0,
    high: 0.4,
  });
  if (playing) sound.quiet(dt, 0);
}
// The world moves on, and what can be seen of it with it. Things that would be seen to jump wait until nobody is near.
function live(dt, playing, all) {
  world.advance(date());
  if ((looking -= dt) <= 0 || all) {
    looking = 1;
    homes.tend(st, all);
    const y = ((date() % YEAR) / YEAR) * 4;
    U.uTurf.value.y = 900 - 640 * smooth(2.7, 3.2, y) * (1 - smooth(3.75, 4, y));
  }
  if (rooms.now) return;
  people.update(dt, date(), st, playing);
  homes.update(dt, date(), people.carts, people.camps, { x: U.uBreeze.value.x, y: U.uBreeze.value.y });
  if (playing) leaving();
}
function catchUp() {
  world.advance(date());
  if (homes.ground()) for (const h of places) grove.renew(h.x, h.z, 95);
}
// Going away and coming back. days: whole ones, so that it is the same hour.
function away(days) {
  st.T += days;
  const m = setting.places.mouth.at;
  catchUp();
  Object.assign(st, { x: m[0] - 4, z: m[1] - 62, yaw: 0.12, pitch: 0.02 });
  warned = true;
  visit({ x: st.x, z: st.z, yaw: st.yaw, pitch: st.pitch });
  live(0, false, true);
  draw(true);
}
let warned = false;
const EDGE = 958; // where the road leaves the valley
function leaving() {
  if (st.z < EDGE - 90) warned = false;
  else if (!warned && st.z > EDGE - 60) {
    warned = true;
    shell.hint('The road goes on, out of the valley. Follow it and you will be gone a season.', 8);
  }
  if (st.z > EDGE && !shell.busy && !going) {
    going = true;
    shell.blink(() => {
      away(YEAR / 4);
      going = false;
    });
  }
}
let going = false;
function draw(full) {
  if (fresh) {
    full = true;
    fresh = false;
  }
  if (!rooms.now) ruins.tend(st, full);
  stage.draw(0, { full, budget: 2.5, fast: rate > 3 });
}
function settle(filled) {
  one.place(st, st.yaw);
  camera.snap();
  eye.x = st.x;
  eye.z = st.z;
  look.inside = 0;
  if (!filled) stage.settle(0);
  skies.jump();
  update(0);
  live(0, false, true);
  draw(true);
}
function home() {
  rooms.empty();
  const g = sites[0];
  Object.assign(st, START, { x: g.x - 3, z: g.z - 8 });
  st.y = g.y + 0.4;
  Object.assign(body, { vx: 0, vz: 0, vy: 0, ground: true });
}
// Places to go to: where to stand, and which way to look.
const face =
  (id, a, b, turn = 0, pitch = 0.08) =>
  () => {
    const s = sites.find(q => q.id === id),
      c = Math.cos(s.yaw),
      q = Math.sin(s.yaw);
    return { x: s.x + a * c + b * q, z: s.z - a * q + b * c, yaw: s.yaw + Math.PI + turn, pitch };
  };
const STOPS = [
  ['The gate', () => null],
  ['The bridge', () => ({ x: river(352) + 44, z: 364, yaw: 0.95, pitch: 0.02 })],
  ['The high fall', () => ({ x: SIDE.x + 78, z: SIDE.z - 22, yaw: 1.85, pitch: 0.22 })],
  ['Under the aqueduct', () => ({ x: middle(20) - 60, z: 150, yaw: -0.1, pitch: 0.14 })],
  ['The seat above the valley', face('seat', 0, -5, Math.PI, 0)],
  ['The temple in the tree', face('temple', 8, -62, 0.08, 0.14)],
  ['The face by the river', face('head', 5, -28, 0.1, 0.08)],
  ['The ring in the wood', face('round', 4, -30)],
  ...places.map(h => [
    setting.places[h.id].name.replace('the S', 'The S'),
    () => ({ x: h.x - h.side * 26, z: h.z + 30, yaw: h.side > 0 ? -0.72 : 0.72, pitch: 0.0 }),
  ]),
  ['The great fall', () => ({ x: river(-1085) - 34, z: -1085, yaw: 0, pitch: 0.18 })],
];
// Only the test goes here by itself. In the list they say what they are, so that nobody is told who would rather find them.
const SECRET = [
  ['Secret: behind the water', () => ({ x: mouth.x + 1, z: mouth.z - 10, yaw: Math.PI * 1.02, pitch: 0.06 })],
  ['Secret: what is inside', () => ({ inside: 0, z: 9 })],
  ['Secret: where it comes out', () => ({ x: head.x + 5, z: head.z + 3, yaw: -1.35, pitch: -0.12 })],
];
let fresh = false;
function visit(p) {
  rooms.empty();
  if (p?.inside !== undefined) {
    visit(SECRET[0][1]());
    rooms.enter(rooms.doors[0].w, p.inside);
    Object.assign(st, {
      z: st.z + (p.z ?? 0) * (p.inside ? -1 : 1),
      x: st.x + (p.x ?? 0),
      yaw: p.inside ? 0 : Math.PI,
      pitch: 0.06,
    });
    one.yaw = st.yaw;
    one.place(st, st.yaw);
    camera.snap();
    update(0);
    return draw(true);
  }
  if (!p) {
    home();
    return settle();
  }
  Object.assign(st, p);
  st.y = sample(st.x, st.z);
  Object.assign(body, { vx: 0, vz: 0, vy: 0, ground: true, bob: 0, dip: 0 });
  settle();
  for (const e of around(3)) st.y = Math.max(st.y, body.under(st.x, st.z, st.y + 2, { h: () => -1e9 }, [e]));
  one.yaw = st.yaw;
  one.place(st, st.yaw);
  camera.snap();
  draw(true);
}
const shell = new Shell({
  id: 'valley-1',
  title: 'Verdure',
  line: 'A valley that has had a long time to itself.',
  touchHow:
    'Left thumb walks, and further out goes faster. Right thumb looks. Tap the left side twice to keep walking. Hold Rest and time passes.',
  keysHow:
    'W A S D to walk, Shift to go faster, F to keep walking. The mouse looks. The wheel moves the camera nearer or further, and V changes the view. Hold R to rest while time passes. Escape pauses.',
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
  acts: [{ id: 'strike', label: 'Strike', key: 'KeyE', click: true, press: () => fight.strike() }],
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
      buttons: [...STOPS, ...SECRET].map(([n, f]) => [n, () => shell.blink(() => visit(f()))]),
    },
    {
      label: 'Leave the valley, and come back after',
      buttons: [
        ['A season', YEAR / 4],
        ['A year', YEAR],
        ['Five years', YEAR * 5],
      ].map(([n, d]) => [n, () => shell.blink(() => away(d))]),
    },
    {
      label: 'The hour',
      buttons: [
        ['Sunrise', 0.985],
        ['Morning', 0.1],
        ['Noon', 0.32],
        ['Sunset', 0.6],
        ['Dusk', 0.665],
        ['Night', 0.8],
      ].map(([n, T]) => [
        n,
        () => {
          st.T = Math.floor(st.T) + T;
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
        ['Clouds and mist', 0, 1, () => quality.set.clouds, v => quality.put('clouds', v)],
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
shell.state = () => ({ ...st, ...rooms.place(), world: world?.save() });
async function begin() {
  const s = shell.load(),
    saved = s && typeof s.x === 'number' && s.played > 20;
  home();
  if (saved) for (const k of Object.keys(st)) st[k] = s[k] ?? st[k];
  view(st.first);
  eye.x = st.x;
  eye.z = st.z;
  try {
    if (saved && s.world) take(new World(setting, 0, JSON.parse(s.world)));
  } catch {
    world = null;
  }
  if (!world) newWorld();
  for (let d = world.day; d < date(); d += 12) {
    world.advance(Math.min(d, date()));
    if (d % 48 < 12) await new Promise(r => setTimeout(r));
  }
  world.advance(date());
  homes.ground();
  const programs = stage.compile();
  for (let l = stage.clip.lv.length - 1; l >= 0; l--) {
    stage.settle(0, l);
    await new Promise(r => setTimeout(r));
  }
  stage.mark('ground');
  for (const _ of ruins.build()) await new Promise(r => setTimeout(r));
  hatch();
  quality.push();
  stage.mark('ruins');
  await programs;
  stage.mark('programs');
  stage.frame = 0;
  settle(true);
  stage.mark('first picture');
  shell.open({
    saved,
    go: 'Walk',
    home: 'Back to the gate',
    onAgain: () => {
      home();
      newWorld();
      world.advance(date());
      catchUp();
      settle();
    },
    onHome: () => {
      home();
      settle();
    },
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
  const was = { ...st, ...rooms.place() },
    ready = shell.ready,
    auto = quality.auto,
    sky0 = { ...skies.now },
    folk = world.save(),
    kind = skies.kind,
    held = skies.held;
  quality.auto = false;
  shell.ready = false;
  shell.playing = true;
  document.body.classList.remove('play');
  return () => {
    Object.assign(st, was);
    take(new World(setting, 0, JSON.parse(folk)));
    homes.ground();
    quality.auto = auto;
    Object.assign(skies.now, sky0);
    skies.kind = kind;
    skies.held = held;
    settle();
    shell.ready = ready;
    document.body.classList.add('play');
  };
}
const bench = new Bench({
  stage,
  update,
  draw,
  keep,
  scenes: scenes({ st, body, skies, STOPS, visit, one, camera }),
});
const tester = new Tour({
  game: 'verdure',
  shell,
  stage,
  bench,
  update,
  draw,
  at: () => [st.x, st.z],
  more: () => ({
    plants: +quality.now('plants').toFixed(2),
    shadows: +quality.now('shadows').toFixed(2),
    clouds: +quality.now('clouds').toFixed(2),
  }),
  keep() {
    const { auto, name } = quality,
      set = { ...quality.set },
      cut = { ...quality.cut },
      back = keep();
    quality.auto = auto;
    return () => {
      back();
      view(st.first);
      quality.name = name;
      Object.assign(quality.set, set);
      quality.cut = cut;
      quality.auto = auto;
      quality.push();
    };
  },
  stops: () =>
    tour({
      st,
      skies,
      quality,
      STOPS,
      SECRET,
      visit,
      view,
      update,
      places,
      away,
      people,
      fight,
      one,
      hands: () => shell.hands,
    }),
  wrong: () =>
    !Number.isFinite(st.x + st.y + st.z + st.yaw + st.pitch)
      ? 'where the traveller is has stopped being a number'
      : rooms.now
        ? st.y < rooms.now.at.y - 1 && 'fell through the floor of a room'
        : st.y < sample(st.x, st.z) - 1.2 && 'under the ground',
});
window.game = {
  rooms,
  hidden,
  get world() {
    return world;
  },
  set world(w) {
    take(w);
  },
  homes,
  people,
  away,
  live,
  places,
  fight,
  tester,
  birds,
  quality,
  bench,
  visit,
  STOPS,
  sound,
  st,
  stage,
  U,
  sky,
  eye,
  body,
  shell,
  plants,
  grove,
  waters,
  skies,
  shafts,
  motes,
  ruins,
  one,
  camera,
  view,
  walk,
  update,
  draw,
  settle,
  sample,
  out,
  water,
  level,
  river,
  sites,
  set: o => {
    Object.assign(st, o);
    if (o.y === undefined) st.y = sample(st.x, st.z);
    one.yaw = st.yaw;
    settle();
  },
};
begin();
