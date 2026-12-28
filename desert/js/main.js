// The desert. What every game shares is in base/; this file is only what is this one's own.
import * as THREE from 'base/vendor/three.module.min.js';
import { Stage } from 'base/stage.js';
import { Shell } from 'base/shell.js';
import { Walker } from 'base/walker.js';
import { Prints } from 'base/prints.js';
import { Scatter } from 'base/scatter.js';
import { Sound } from 'base/sound.js';
import { Traveller } from 'base/traveller.js';
import { Follow } from 'base/follow.js';
import { Mason, DARK } from 'base/blocks.js';
import { hash, smooth } from 'base/random.js';
import { sample, out, builtNear, WIND, placedType } from './world.js';
import { build, watcher } from './places.js';
import { stops } from './visit.js';
import { Giants, doorOn } from './giant.js';
import { Strider } from './strider.js';
import { Riser } from './riser.js';
import { Slabs } from './slabs.js';
import { INSIDE } from './insides.js';
import { Weather } from 'base/weather.js';
import { Bench, show } from 'base/bench.js';
import { scenes } from './scenes.js';
import { Tour } from 'base/tour.js';
import { tour } from './tour.js';

const wrap = a => a - 6.2831853 * Math.round(a / 6.2831853);
const DAY = 2400,
  START = { x: 27, z: 0, yaw: Math.PI / 2, pitch: 0.02, T: 0.055 }; // a day is forty minutes
const st = {
  ...START,
  y: 60,
  walked: 0,
  played: 0,
  far: 0,
  seen: {},
  night: null,
  stir: {},
  open: {},
  first: false,
  back: 7.5,
  high: 0,
}; // first: through the traveller's own eyes; back, high: how far off the camera stands
const stage = new Stage(document.getElementById('view'), { sample, out, wind: WIND }),
  { eye, U, sky } = stage,
  sound = new Sound(),
  body = new Walker(st),
  prints = new Prints(stage),
  scatter = new Scatter(stage, sample, out),
  weather = new Weather(stage, sound, body, {
    wind: WIND,
    tall: (x, z) =>
      builtNear(eye.x, eye.z, 1800)
        .filter(b => ['needle', 'temple', 'ring', 'blades'].includes(b.type))
        .find(b => Math.hypot(b.x - x, b.z - z) < 700),
  });
// How far the desert has gone from being only beautiful. Nothing at all for most of the first hour.
const odd = () =>
  Math.max(smooth(2700, 7200, st.played) * 0.8, smooth(3800, 11000, st.far)) * smooth(900, 2400, st.played);

// ------------------------------------------------------------------ what was built
const strider = new Strider(stage),
  riser = new Riser(stage),
  slabs = new Slabs(stage),
  giants = new Giants(stage),
  stirred = (id, more = 0) => (st.stir[id] = (st.stir[id] ?? 0) + more); // how often each has moved while no one looked
const live = new Map(),
  home = builtNear(0, 0, 10, 10)[0];
function unbuild(id, e) {
  stage.take(e.on);
  e.mesh.geometry.dispose();
  if (e.mesh.material !== stage.stone) e.mesh.material.dispose();
  live.delete(id);
  giants.remove(id);
  slabs.remove(id);
}
function tend(all) {
  const near = builtNear(st.x, st.z, 4300, 17000),
    keep = new Set(near.map(d => d.id));
  for (const [id, e] of live) if (!keep.has(id)) unbuild(id, e);
  near.sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z));
  for (const d of near)
    if (!live.has(d.id)) {
      const b = build(d, st.T),
        mesh = new THREE.Mesh(
          b.geometry(),
          b.rooms.length || d.type === 'dusk' ? stage.stoneMat(b.rooms) : stage.stone,
        );
      mesh.rotation.y = d.yaw;
      mesh.renderOrder = 1;
      live.set(d.id, { d, mesh, solids: b.solids, rooms: b.rooms, gates: b.gates, on: stage.put(mesh, d) });
      if (b.slab) slabs.add(d, b.slab, live.get(d.id), st.open[d.id] !== undefined);
      if (d.type === 'giant') giants.add(d, stirred);
      if (!all) break;
    }
  if (all) giants.tend(st, true);
}
const one = new Traveller(stage),
  camera = new Follow(eye);
stage.body = one.mesh;
one.mesh.visible = false;
stage.put(one.mesh, st); // the walker: a figure in third person, only a shadow in first

// ------------------------------------------------------------------ walking
const T0 = () => stage.clip.lv[0].T;
let onBody = false;
const ground = {
  h: (x, z) => {
    if (deep) return deep.y;
    const s = sample(x, z, T0()),
      g = giants.h(x, z, st.y);
    onBody = g > s;
    return onBody ? g : s;
  },
  rock: () => (deep || onBody ? 1 : out.rock),
};
const around = r => {
  if (deep) return deep.things;
  const L = [];
  for (const e of live.values())
    if (
      Math.hypot(e.d.x - st.x, e.d.z - st.z) <
      r + e.mesh.geometry.boundingSphere.radius + e.mesh.geometry.boundingSphere.center.length()
    )
      L.push(e);
  if (slabs.live.size) L.push(...slabs.things());
  return L;
};
function onStep({ stone, rock, up, jog, side, heading }) {
  sound.step(stone ? 'stone' : rock > 0.14 ? 'gravel' : 'sand', 1, { jog, up, side });
  if (st.first && !stone)
    prints.add(
      st.x + Math.cos(heading) * 0.13 * side,
      st.z - Math.sin(heading) * 0.13 * side,
      heading,
      -side,
    );
}

// ------------------------------------------------------------------ through the dark of a doorway
let deep = null; // the room the walker is in, if it is one of those under the ruins
const local = (d, x, z) => {
    const c = Math.cos(d.yaw),
      s = Math.sin(d.yaw),
      a = x - d.x,
      b = z - d.z;
    return [a * c - b * s, a * s + b * c];
  },
  world = (d, x, z) => {
    const c = Math.cos(d.yaw),
      s = Math.sin(d.yaw);
    return [d.x + x * c + z * s, d.z - x * s + z * c];
  };
const turn = a => {
  one.yaw += a;
  one.lastYaw = undefined;
  const c = Math.cos(a),
    s = Math.sin(a),
    { vx, vz } = body;
  st.yaw += a;
  body.vx = vx * c + vz * s;
  body.vz = -vx * s + vz * c;
};
function empty() {
  if (!deep) return;
  for (const e of deep.on) {
    stage.take(e);
    e.object.geometry.dispose();
  }
  deep = null;
  stage.enter(null);
  stage.spin = 0;
  one.mesh.material = one.outside;
  stage.solid.add(one.mesh);
}
function goIn(d, gate, n) {
  const way = deep?.way ?? { d, gate, yaw: d.yaw },
    was = deep,
    q = INSIDE[d.type](d, st, n);
  empty();
  if (!was) turn(-d.yaw);
  const at = { x: d.x, y: d.y - 400, z: d.z, yaw: 0 },
    mesh = new THREE.Mesh(q.b.geometry(), stage.deepStone),
    on = [stage.put(mesh, at, false)],
    things = [{ d: at, solids: q.b.solids, rooms: [{ c: [0, 0, 0], h: [900, 900, 900] }] }],
    stand = [];
  if (q.stand) {
    const w = new Mason(0.4);
    watcher(w, 1.05, 0, 1.6, 0, { course: 1.5 });
    w.block(0, 0, 0, 6, 1.6, 6, { mat: DARK });
    for (const [x, z, yaw] of q.stand) {
      const m = new THREE.Mesh(w.geometry(), stage.deepStone),
        p = { x: at.x + x, y: at.y, z: at.z + z, yaw: yaw + Math.PI };
      m.rotation.y = p.yaw;
      on.push(stage.put(m, p, false));
      things.push({ d: p, solids: w.solids });
      stand.push({ d: p, m });
    }
  }
  for (const g of q.more ?? []) on.push(stage.put(new THREE.Mesh(g, stage.deepStone), at, false));
  one.mesh.material = one.within;
  stage.scene.add(one.mesh);
  deep = { ...q, on2: q.on, way, d, n: n ?? 0, y: at.y, at, on, things, stand };
  stage.enter({
    things,
    objects: [...on.map(e => e.object), one.mesh],
    sky: q.sky,
    ambient: q.ambient,
    fog: q.fog,
    thick: q.thick,
    lamps: q.lamps.map(l => ({ ...l, at: [at.x + l.at[0], at.y + l.at[1], at.z + l.at[2]] })),
  });
  st.x = at.x + Math.max(-q.w * 0.6, Math.min(q.w * 0.6, was ? st.x - at.x : 0));
  st.z = at.z - 1.2;
  st.y = at.y;
  if (q.sky) update(0);
  stage.exposure = 0.02;
}
let fresh = false; // the next picture is worked out in full, because the sky or the hour has jumped
const dazzle = () => {
  look.inside = 0;
  hour = null;
  update(0);
  fresh = true;
  stage.exposure *= sky.sun.y > 0 ? 2.2 : 0.5;
};
// Some rooms have a second way on. It comes out in a room that is nowhere near, and from there the way out is that room's own.
const wayInto = d =>
  d.type === 'giant'
    ? { d, gate: doorOn(d), yaw: d.yaw }
    : { d, gate: { x: 0, w: 1.2, z0: -0.7, z1: 0.8, y: d.y - 5.75 }, yaw: d.yaw };
function goOn() {
  const to = placedType(deep.leads);
  deep.way = wayInto(to);
  if (to.type === 'giant') st.open[to.id] ??= 0;
  st.seen[to.id] ??= Math.round(st.T * 100) / 100;
  eye.x = to.x;
  eye.z = to.z;
  goIn(to, null, 0);
}
function goOut() {
  const { d, gate } = deep.way;
  empty();
  const p = world(d, gate.x, gate.z0 - 0.9);
  if (!live.has(d.id) || (slabs.live.has(d.id) && st.open[d.id] !== undefined)) {
    slabs.remove(d.id);
    eye.x = p[0];
    eye.z = p[1];
    st.x = p[0];
    st.z = p[1];
    stage.settle(st.T);
    tend(true);
    prints.n = 0;
  }
  st.x = p[0];
  st.z = p[1];
  st.y = gate.y;
  turn(d.yaw);
  body.ground = true;
  dazzle();
}
// The great door has no other side. Walk straight on through the dark and you are walking out of it, and the day has gone.
function goRound(e) {
  const d = e.d,
    [x, z] = local(d, st.x, st.z),
    p = world(d, -x, Math.min(z, 20.4)),
    f = st.T - Math.floor(st.T);
  st.x = p[0];
  st.z = p[1];
  turn(Math.PI);
  if (st.night === null) st.T = Math.floor(st.T) + (f < 0.62 ? 0.79 : 1.03);
  weather.clear();
  eye.x = st.x;
  eye.z = st.z;
  stage.settle(st.T);
  prints.n = 0;
  dazzle();
  stage.exposure = 0.02;
  for (let i = 0; i < 70; i++) {
    const u = 0.5 * Math.sin(i * 0.05) + 0.14 * ((i % 2) * 2 - 1),
      q = world(d, 2.5 + u, -24 - i * 0.9);
    prints.add(q[0], q[1], d.yaw + Math.PI, i % 2 ? 1 : -1, 1);
  } // someone has just left. They get as far as the open sand.
}
function doorways() {
  if (deep) {
    const z = st.z - deep.at.z,
      x = st.x - deep.at.x;
    if (z < -2.2) return goOut();
    if (deep.on2 && z > deep.on2 + 2.2 && Math.abs(x) < deep.w + 0.5)
      return deep.leads ? goOn() : goIn(deep.d, null, deep.next);
    return;
  }
  for (const e of around(4))
    for (const g of e.gates ?? []) {
      const [x, z] = local(e.d, st.x, st.z);
      if (Math.abs(x - g.x) > g.w || z < g.z0 || z > g.z1) continue;
      if (e.d.type === 'door') return goRound(e);
      g.y = st.y;
      st.seen[e.d.id] ??= Math.round(st.T * 100) / 100;
      return goIn(e.d, g);
    }
}
let rate = 1,
  looked = 9; // looked: seconds since the view was last turned by hand
// In third person the body turns towards where it is sent and then goes the way it faces, and the view comes round behind it in its own time.
const PACE = [
  { walk: 2.1, jog: 5.2, stride: v => Math.max(0.46, 0.5 + 0.205 * v), runAt: 1.55 },
  { walk: 4, jog: 7, stride: null, runAt: 1 },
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
let lent = 0,
  felt1 = 0;
function walk(dt, want = shell.hands.want()) {
  lent = Math.min(1, Math.hypot(want.x, want.z));
  if (weather.held) return;
  Object.assign(body, {
    walk: PACE[+st.first].walk,
    jog: PACE[+st.first].jog,
    stride: PACE[+st.first].stride,
  });
  if (st.first) {
    body.grip = 9;
    one.yaw = st.yaw;
  } else want = steer(dt, want);
  if (body.ground) doorways();
  st.walked += body.step(dt, want, {
    ground,
    around,
    onStep,
    onLand: v => v > 3 && sound.step('sand', 2.2),
    still: shell.hands.resting,
  });
  st.far = Math.max(st.far, Math.min(st.walked, Math.hypot(st.x, st.z)));
} // only what was walked: jumping about does not make the desert strange sooner

// ------------------------------------------------------------------ things that are not quite right
let other = 200;
const facing = (x, z) => Math.cos(Math.atan2(-(x - st.x), -(z - st.z)) - st.yaw) > 0.2;
function unease(dt) {
  if (deep) {
    for (const { d, m } of deep.stand)
      if (!facing(d.x, d.z)) {
        const want = Math.atan2(d.x - st.x, d.z - st.z),
          a = ((want - d.yaw + 9.42478 + 6.28319) % 6.28319) - 3.14159;
        d.yaw += Math.sign(a) * Math.min(Math.abs(a), dt * 0.9);
        m.rotation.y = d.yaw;
      }
    return;
  }
  const o = odd();
  stage.stars.material.uniforms.uGone.value = 0.45 * smooth(0.45, 1, o);
  if (o < 0.12) return;
  // The watchers turn, but never while looked at.
  for (const e of live.values())
    if (e.d.type === 'statue' && e.d.k < 1.5) {
      const D = Math.hypot(e.d.x - st.x, e.d.z - st.z);
      if (D < 25 || D > 900 || facing(e.d.x, e.d.z)) continue;
      const want = Math.atan2(e.d.x - st.x, e.d.z - st.z),
        a = ((want - e.d.yaw + 9.42478) % 6.28319) - 3.14159;
      e.d.yaw += Math.sign(a) * Math.min(Math.abs(a), dt * 0.05);
      e.mesh.rotation.y = e.d.yaw;
    }
  // Now and then your trail, when you turn round, is two trails.
  other -= dt;
  if (o > 0.3 && other < 0 && body.ground && !body.room && Math.hypot(body.vx, body.vz) > 3) {
    const h = Math.atan2(body.vx, body.vz),
      sx = Math.cos(h),
      sz = -Math.sin(h);
    if (!facing(st.x + Math.sin(h) * 20, st.z + Math.cos(h) * 20)) return;
    other = 420 + 500 * Math.random();
    const side = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < 90; i++) {
      const b = 11 + i * 0.95,
        w = side * (2.6 + 0.13 * ((i % 2) * 2 - 1) + Math.sin(i * 0.07));
      prints.add(st.x - Math.sin(h) * b + sx * w, st.z - Math.cos(h) * b + sz * w, h, i % 2 ? 1 : -1, 1);
    }
  }
}
// The figure and where it is seen from.
function figure(dt) {
  const near = around(12),
    air = !!weather.held || !body.ground,
    h = ground.h(st.x, st.z),
    onSand = st.y < h + 0.12,
    slope =
      onSand && !deep ? [(ground.h(st.x + 0.5, st.z) - h) * 2, (ground.h(st.x, st.z + 0.5) - h) * 2] : [0, 0],
    blow = body.room ? 0.3 : 2.2 + 8 * weather.gust + 12 * weather.storm;
  one.update(dt, st, body, {
    under: (x, z, y) => body.under(x, z, y, ground, near),
    sit: look.sit,
    air,
    slope,
    wind: weather.held
      ? [Math.cos(clock * 3) * 14, Math.sin(clock * 3) * 14]
      : [WIND[0] * blow, WIND[1] * blow],
    gaze: Math.abs(wrap(st.yaw - one.yaw)) < 2 ? wrap(st.yaw - one.yaw) : 0,
    onPlant: st.first
      ? null
      : (x, z, yaw, side) => {
          if (!deep && body.under(x, z, st.y, ground, near) < ground.h(x, z) + 0.03)
            prints.add(x, z, yaw + Math.PI, side);
        },
  });
  one.uShade.value += (body.shade - one.uShade.value) * (1 - Math.exp(-dt * 4));
  if (st.first) {
    stage.bodySeen = false;
  } else {
    camera.far = st.back;
    camera.height = st.high;
    stage.bodySeen = camera.update(dt, st, st.yaw, st.pitch, ground.h, near) > 0.8;
  }
  one.mesh.visible = stage.bodySeen;
  U.uMan.value.set(st.x - eye.x, st.y - eye.y, st.z - eye.z, stage.bodySeen && !air ? 1 : 0);
}
let arrive = 0;
function noticing(dt) {
  if ((arrive -= dt) > 0) return;
  arrive = 1;
  for (const e of live.values()) {
    const D = Math.hypot(e.d.x - st.x, e.d.z - st.z),
      r = { mountain: 750, giant: 900, span: 300, arena: 200 }[e.d.type] ?? 75;
    if (D < r && !st.seen[e.d.id]) {
      st.seen[e.d.id] = Math.round(st.T * 100) / 100;
      if (e.d.type !== 'arch' && e.d.type !== 'shaft') {
        const a = Math.atan2(e.d.x - st.x, -(e.d.z - st.z)) + st.yaw;
        sound.tune(0.13, Math.sin(a) * 0.6, odd() > 0.4);
      }
    }
  }
}

// ------------------------------------------------------------------ one frame
const wave = (t, s) => {
  const i = Math.floor(t),
    f = t - i,
    u = f * f * (3 - 2 * f);
  return hash(i, s, 60) * (1 - u) + hash(i + 1, s, 60) * u;
};
const look = { inside: 0, sit: 0 };
let clock = 0,
  shake = 0;
// Night walk: the sky stays at night while the desert's own time goes on. The hour drifts a little back and
// forth, so the stars still turn, and the night chosen is the next one with a good moon.
const lit = d => {
  sky.place(d + 0.8);
  return sky.moon.y > 0.35 && sky.moonBright > 0.45;
};
function nightWalk(on) {
  if (!on) st.night = null;
  else if (st.night === null) {
    let d = Math.floor(st.T);
    for (let i = 0; i < 9 && !lit(d); i++) d++;
    st.night = d;
  }
}
let hour = null; // the time the sky shows
function skyTime(dt) {
  const want = st.night === null ? st.T : st.night + 0.8 + 0.05 * Math.sin(st.T * 6.28318);
  if (hour === null || dt === 0) return (hour = want);
  if (Math.abs(want - hour) < 0.004) return (hour = want);
  let from = Math.floor(want) + hour - Math.floor(hour);
  if (from > want + 0.004) from -= 1; // always forwards, through at most one day
  return (hour =
    from + Math.max(Math.min(want - from, dt * 0.004), (want - from) * (1 - Math.exp(-dt * 1.1))));
}
function update(dt) {
  const resting = shell.hands.resting,
    playing = shell.playing;
  clock += dt;
  rate += ((resting ? 75 : 1) - rate) * (1 - Math.exp(-dt * 0.9));
  st.T += (dt * rate) / DAY;
  if (playing) {
    st.played += dt;
    walk(dt);
    unease(dt);
    noticing(dt);
  }
  felt1 = deep ? 0 : slabs.update(dt, st, playing ? lent : 0, st.first ? st.yaw : one.yaw, sound);
  lent = 0;
  if (deep?.beat !== undefined) {
    const t = (deep.beat = (deep.beat + dt / 3.1) % 1),
      k = 0.16 + Math.exp(-(((t - 0.12) / 0.06) ** 2)) + 0.6 * Math.exp(-(((t - 0.3) / 0.09) ** 2));
    deep.pulse = k;
    deep.lamps.forEach((l, i) => {
      if (l.flicker) {
        l.full ??= [...l.c];
        l.full.forEach((v, j) => {
          l.c[j] = v * (0.35 + 0.75 * k);
        });
      }
    });
  }
  const now = deep?.sky ? 4.82 : skyTime(dt),
    f = now - Math.floor(now);
  U.uTime.value = clock % 3600;
  weather.update(dt, rate, now, playing, body.room);
  U.uHaze.value = 1 / (5200 + 6500 * wave(st.T * 1.7, 5));
  U.uFrost.value = smooth(0.86, 0.985, f) + (1 - smooth(0, 0.035, f));
  if (st.T < 1) U.uFrost.value *= f < 0.5 ? 0.3 : 1;
  U.uHeat.value = smooth(0.12, 0.3, f) * (1 - smooth(0.42, 0.58, f)) * (1 - stage.overcast);
  look.inside += (body.room - look.inside) * (1 - Math.exp(-dt / 1.1));
  look.sit += ((resting ? 1 : 0) - look.sit) * (1 - Math.exp(-dt * 2.2));
  body.dip *= Math.exp(-dt * 5);
  const felt = deep ? 0 : giants.update(dt, st, facing, stirred);
  if (!deep && giants.now > 0.12 && giants.now < 0.8 && Math.random() < dt * 14)
    for (const e of giants.live.values()) {
      const p = world(e.d, -154 + 40 * Math.random(), 392 + 40 * Math.random());
      weather.plumes.fall(p[0], e.d.y + 16 + 16 * Math.random(), p[1], 6);
    }
  if (!deep) {
    giants.tend(st);
    const calm = playing && weather.storm < 0.2;
    strider.update(dt, st, calm && st.played > 1200 && !riser.on);
    riser.update(dt, st, calm && !strider.on && !body.room);
  }
  shake = weather.roar * (body.room ? 0.2 : 1) + 0.5 * felt + 0.35 * felt1;
  shell.hands.poll(dt);
  looked += dt;
  eye.x = st.x;
  eye.z = st.z;
  eye.y = st.y + 1.68 - body.dip - look.sit * 0.78 + Math.abs(Math.sin(body.bob)) * 0.045 - body.slide * 0.1;
  eye.yaw = st.yaw + shake * 0.0022 * Math.sin(clock * 23);
  eye.pitch = st.pitch + shake * 0.0022 * Math.sin(clock * 31 + 1);
  eye.roll =
    Math.sin(body.bob) * 0.0016 +
    shake * 0.003 * Math.sin(clock * 17) +
    (weather.held ? 0.22 * Math.sin(clock * 1.3) : 0);
  figure(dt);
  if (!st.first) {
    eye.yaw += shake * 0.0015 * Math.sin(clock * 23);
    eye.pitch += shake * 0.0015 * Math.sin(clock * 31 + 1);
    eye.roll = shake * 0.002 * Math.sin(clock * 17);
  }
  if (deep?.sky) stage.spin = clock * 0.02;
  const was = stage.exposure;
  stage.light(now, dt, { inside: look.inside, storm: weather.storm });
  if (deep)
    U.uExp.value = stage.exposure = was + (1.15 * (deep.bright ?? 1) - was) * (1 - Math.exp(-dt * 1.3));
  for (const e of live.values())
    if (e.d.type === 'dusk') {
      const y = sky.sun.y,
        u = e.mesh.material.uniforms;
      u.uSeen.value = Math.max(stage.eclipse, smooth(-0.32, -0.16, y) * (1 - smooth(0.05, 0.13, y)));
      u.uCarve.value = 0.8 * (1 - smooth(-0.08, 0.02, y));
      e.mesh.visible = u.uSeen.value > 0.01;
    }
  prints.update(dt, (0.6 + 1.2 * weather.gust + 40 * weather.storm ** 2) * rate);
  scatter.update(T0());
  const o = odd();
  sound.update({
    gust: weather.gust,
    storm: Math.max(weather.storm, weather.roar * 0.8),
    inside: look.inside,
    slide: body.slide * Math.min(1, Math.hypot(body.vx, body.vz) / 3),
    hum:
      body.slide * 0.8 +
      0.5 * smooth(0.35, 0.9, o) * smooth(0.62, 0.95, wave(clock / 90, 7)) +
      0.7 * stage.eclipse +
      1.1 * giants.shudder +
      0.9 * (deep?.pulse ?? 0),
    high: smooth(-6, 10, st.y - sample(st.x + 40, st.z + 40, st.T)),
  });
  if (playing) sound.quiet(dt * Math.min(rate, 3), o);
}
function draw(full) {
  if (fresh && !deep) {
    full = true;
    fresh = false;
  }
  if (!deep && (full || stage.frame % 20 === 0)) tend(full);
  stage.draw(st.T, { full, budget: shell.hands.resting ? 9 : 2.5, fast: rate > 3 });
}
function settle(filled) {
  one.place(st, st.yaw);
  camera.snap();
  eye.x = st.x;
  eye.z = st.z;
  look.inside = 0;
  if (!filled) stage.settle(st.T);
  hour = null;
  update(0);
  scatter.update(T0(), true);
  draw(true);
}

// ------------------------------------------------------------------ beginning
const shell = new Shell({
  id: 'erg-1',
  title: 'Erg',
  line: 'You wake in a temple. Outside, there is sand in every direction.',
  touchHow:
    'Left thumb walks, and further out goes faster. Right thumb looks. Tap the left side twice to keep walking. Hold Rest and time passes. How the traveller is seen can be changed under Pause.',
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
      label: 'Go to, for testing',
      fold: true,
      buttons: stops.map(([n, find]) => [n, () => shell.blink(() => visit(find(st)))]),
    },
    {
      label: 'The sky',
      buttons: [
        ['Day and night', () => nightWalk(false), () => st.night === null],
        ['Night walk', () => nightWalk(true), () => st.night !== null],
      ],
    },
    {
      label: 'Call up the weather',
      buttons: [
        ['Dust storm', 'wall'],
        ['Tornado', 'tornado'],
        ['Lightning', 'thunder'],
        ['Dust devil', 'devil'],
        ['Something stranger', 'strange'],
      ]
        .map(([n, k]) => [n, () => weather.start(k, true)])
        .concat([
          [
            'Something far off',
            () => {
              riser.stop();
              strider.start(st, 2400);
            },
          ],
          [
            'Something that sits up',
            () => {
              strider.stop();
              riser.start(st, 3000);
            },
          ],
        ]),
    },
    { label: 'How fast it runs here', buttons: [['Speed test, about two minutes', () => show(bench)]] },
  ],
});
function view(first) {
  st.first = first;
  shell.hands.runAt = PACE[+first].runAt;
  camera.snap();
  one.lastYaw = undefined;
  if (!first) one.yaw = st.yaw;
}
shell.hands.runAt = PACE[0].runAt;
shell.hands.wheel = k => {
  if (!st.first) st.back = Math.max(3, Math.min(16, st.back * (k > 0 ? 1.1 : 0.91)));
};
addEventListener('keydown', e => {
  if (e.code === 'KeyV' && !e.repeat && shell.playing) view(!st.first);
});
shell.onVolume = v => sound.setVolume(v);
shell.state = () => {
  const { x, y, z, yaw, pitch, T, walked, played, far, seen, night, maps, first, back, high, stir } = st,
    out = deep?.way,
    p = out && world(out.d, out.gate.x, out.gate.z0 - 0.9);
  if (p)
    return {
      x: p[0],
      y: out.gate.y,
      z: p[1],
      yaw: yaw + out.d.yaw,
      pitch: 0,
      T,
      walked,
      played,
      far,
      seen,
      night,
      maps,
      first,
      back,
      high,
      stir,
      open: st.open,
    };
  return {
    maps,
    x,
    y,
    z,
    yaw,
    pitch,
    T,
    walked,
    played,
    far,
    seen,
    night,
    first,
    back,
    high,
    stir,
    open: st.open,
  };
};
function wake() {
  const { T, ...p } = START;
  Object.assign(st, p);
  st.y = home.y + 14;
  Object.assign(body, { vx: 0, vz: 0, vy: 0, ground: true });
}
function visit(p) {
  empty();
  strider.stop();
  riser.stop();
  if (!p) {
    wake();
    weather.clear();
    return settle();
  }
  weather.clear();
  const { drop, ...q } = p;
  Object.assign(st, q);
  Object.assign(body, { vx: 0, vz: 0, vy: 0, ground: true, bob: 0, dip: 0 });
  settle();
  if (drop) {
    st.y = ground.h(st.x, st.z);
    for (const e of live.values()) st.y = Math.max(st.y, body.under(st.x, st.z, p.y, { h: () => -1e9 }, [e]));
    one.place(st, st.yaw);
    camera.snap();
    draw(true);
  }
}
const teach = () => setTimeout(() => shell.hint(shell.how, 11), 2500);
async function begin() {
  const s = shell.load(),
    saved = s && typeof s.x === 'number' && s.played > 20;
  wake();
  if (saved) for (const k of Object.keys(shell.state())) st[k] = s[k] ?? st[k];
  view(st.first);
  eye.x = st.x;
  eye.z = st.z;
  const programs = stage.compile(); // the card builds its programs while the ground is worked out
  for (let l = stage.clip.lv.length - 1; l >= 0; l--) {
    stage.settle(st.T, l);
    await new Promise(r => setTimeout(r));
  }
  stage.mark('ground');
  await programs;
  stage.mark('programs');
  stage.frame = 0;
  settle(true);
  stage.mark('first picture');
  shell.open({
    saved,
    go: 'Walk',
    home: 'Wake in the temple',
    onGo: () => {
      if (!saved && st.played < 5) teach();
    },
    onAgain: () => {
      weather.clear();
      weather.n = 0;
      weather.next = 100;
      empty();
      Object.assign(st, {
        T: START.T,
        walked: 0,
        played: 0,
        far: 0,
        seen: {},
        stir: {},
        open: {},
        night: null,
        maps: 0,
      });
      prints.n = 0;
      wake();
      settle();
      teach();
    },
    onHome: () => {
      weather.clear();
      empty();
      wake();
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
  if (/[?&]bench/.test(location.search)) {
    shell.play();
    show(bench);
  }
}
// Puts everything back as it was after the speed test.
function keep() {
  if (deep) goOut();
  const was = structuredClone(st),
    { n, next, t } = weather,
    ready = shell.ready;
  shell.ready = false;
  shell.playing = true;
  document.body.classList.remove('play');
  return () => {
    weather.clear();
    strider.stop();
    riser.stop();
    empty();
    Object.assign(weather, { n, next, t });
    for (const k of Object.keys(st)) st[k] = was[k];
    Object.assign(body, { vx: 0, vz: 0, vy: 0, ground: true });
    prints.n = 0;
    for (const [id, e] of live) unbuild(id, e);
    view(st.first);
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
  scenes: scenes({ st, body, weather, shell, stage, update, settle, sample, home }),
});
const tester = new Tour({
  game: 'erg',
  shell,
  stage,
  bench,
  update,
  draw,
  keep,
  at: () => [st.x, st.z],
  stops: () =>
    tour({
      st,
      one,
      weather,
      strider,
      riser,
      body,
      live,
      hands: () => shell.hands,
      settle,
      update,
      visit,
      goIn,
      goOn,
      view,
      sample,
    }),
  wrong: () =>
    !Number.isFinite(st.x + st.y + st.z + st.yaw + st.pitch)
      ? 'where the traveller is has stopped being a number'
      : weather.held
        ? ''
        : deep
          ? st.y < deep.y - 1 && 'fell through the floor of a room'
          : st.y < sample(st.x, st.z, T0()) - 1.2 && !body.room && 'under the sand',
});
// For the test tools: put the walker anywhere, at any hour, and draw.
window.game = window.erg = {
  tester,
  riser,
  slabs,
  goOn,
  strider,
  giants,
  ground,
  view,
  one,
  camera,
  steer,
  nightWalk,
  visit,
  stops,
  sound,
  goIn,
  goOut,
  get deep() {
    return deep;
  },
  scatter,
  get hour() {
    return hour;
  },
  bench,
  st,
  stage,
  U,
  sky,
  live,
  eye,
  body,
  weather,
  prints,
  shell,
  walk,
  update,
  draw,
  settle,
  builtNear,
  sample,
  odd,
  home,
  clip: stage.clip,
  set: o => {
    Object.assign(st, o);
    if (o.y === undefined) st.y = sample(st.x, st.z, st.T);
    settle();
  },
};
begin();
