// One frame of the game, from the hour down to the picture. Everything that moves by itself is moved from here, in this order.
import { smooth } from 'base/random.js';
import { clock as dunes } from '../map.js';
import { VERDURE, ERG, LAKE } from '../lands.js';
import { level, DAY } from '../peoples.js';

export function frame(g) {
  const {
      stage,
      st,
      body,
      prints,
      scatter,
      air,
      look,
      ways,
      ring,
      old,
      vale,
      standing,
      craft,
      errands,
      quality,
    } = g,
    { folk, inside, date, cult } = g,
    { sky, eye, U } = stage;
  let clock = 0, // seconds since the page was opened
    rate = 1, // how fast time goes by: faster for somebody who rests
    fresh = false, // the next picture has to be complete
    lit = 0.02,
    hour = null; // the time the sky shows
  const moonlit = d => {
    sky.place(d + 0.8);
    return sky.moon.y > 0.35 && sky.moonBright > 0.45;
  };
  function nightWalk(on) {
    if (!on) st.night = null;
    else if (st.night === null) {
      let d = Math.floor(st.T);
      for (let i = 0; i < 9 && !moonlit(d); i++) d++;
      st.night = d;
    }
  } // the sky stays at night while everything else goes on
  function skyTime(dt) {
    const want = st.night === null ? st.T : st.night + 0.8 + 0.05 * Math.sin(st.T * 6.28318);
    if (hour === null || dt === 0 || Math.abs(want - hour) < 0.004) return (hour = want);
    let from = Math.floor(want) + hour - Math.floor(hour);
    if (from > want + 0.004) from -= 1;
    return (hour =
      from + Math.max(Math.min(want - from, dt * 0.004), (want - from) * (1 - Math.exp(-dt * 1.1)))); // always forwards, through at most one day
  }
  function update(dt) {
    const resting = g.shell.hands.resting,
      playing = g.shell.playing;
    clock += dt;
    rate += ((resting && !cult.kneeling ? 70 : 1) - rate) * (1 - Math.exp(-dt * 0.9));
    st.T += (dt * rate) / DAY;
    dunes.T = stage.clip.lv[0].T;
    if (playing) {
      st.played += dt;
      g.walk(dt);
      g.within(dt);
    }
    g.wake(dt);
    const felt = old.on
        ? old.step(dt, {
            playing: playing && !g.flight.on,
            inside: g.share[ERG] > 0.5,
            sky,
            storm: air.storm,
          })
        : 0,
      { deep } = old,
      now = deep?.sky ? 4.82 : skyTime(dt),
      room = vale.rooms.now;
    U.uTime.value = clock % 3600;
    if (deep?.sky) stage.spin = clock * 0.02;
    ring.update(inside() ? 0 : dt * Math.min(rate, 2), {
      playing: playing && !inside() && rate < 3,
      lift: g.flight.lift,
    });
    air.update(dt, {
      rate,
      now,
      playing,
      room: inside() ? 1 : body.room,
      share: g.share,
      canopy: look.shade,
      level: g.share[VERDURE] > 0.5 ? level(Math.min(st.z, LAKE.z - 200)) + 2 : st.y + 1 - g.flight.lift,
    });
    if (g.flight.on) {
      const h = g.flight.lift,
        k = smooth(20, 900, h);
      U.uHaze.value = 1 / ((1 / U.uHaze.value) * (1 - k) + Math.max(1 / U.uHaze.value, 40000) * k);
      U.uMist.value.x /= 1 + h / 150;
    }
    U.uCover.value.y = Math.max(1200, eye.y + 900); // the higher, the further one sees; and the clouds stay overhead
    if (playing) standing.fade(dt / DAY);
    look.inside += (body.room - look.inside) * (1 - Math.exp(-dt / 1.1));
    look.sit += ((resting ? 1 : 0) - look.sit) * (1 - Math.exp(-dt * 2.2));
    body.dip *= Math.exp(-dt * 5);
    g.shell.hands.poll(dt);
    look.since += dt;
    const shake = 0.45 * ring.roar + air.roar * (body.room ? 0.2 : 1) + felt;
    eye.x = st.x;
    eye.z = st.z;
    eye.y =
      st.y + 1.68 - body.dip - look.sit * 0.78 + Math.abs(Math.sin(body.bob)) * 0.045 - body.slide * 0.1;
    eye.yaw = st.yaw + shake * 0.0022 * Math.sin(clock * 23);
    eye.pitch = st.pitch + shake * 0.0022 * Math.sin(clock * 31 + 1);
    eye.roll =
      Math.sin(body.bob) * 0.0016 +
      shake * 0.003 * Math.sin(clock * 17) +
      (air.weather.held ? 0.22 * Math.sin(clock * 1.3) : 0);
    if (g.flight.on) g.aloft(dt);
    else g.figure(dt);
    if (!st.first && !g.flight.on) {
      eye.yaw += shake * 0.0015 * Math.sin(clock * 23);
      eye.pitch += shake * 0.0015 * Math.sin(clock * 31 + 1);
      eye.roll = shake * 0.002 * Math.sin(clock * 17);
    }
    g.friends?.step(dt, playing);
    const v = Math.hypot(body.vx, body.vz),
      how = { day: date(), playing, rate, mist: air.mist, v, calm: sky.sun.y > 0 ? 1 - 0.8 * air.rain : 0.1 };
    if (playing && !g.flight.on && !inside()) errands.update(dt);
    craft.update(dt, { day: how.day, playing: playing && !g.flight.on && !inside() });
    for (const p of folk())
      if (!deep && (!room || p === vale)) p.update(dt, g.flight.on ? { ...how, playing: false } : how);
    const was = stage.exposure;
    stage.light(now, dt, { inside: Math.max(look.inside, 0.6 * look.shade), storm: air.storm });
    if (deep)
      U.uExp.value = stage.exposure = was + (1.15 * (deep.bright ?? 1) - was) * (1 - Math.exp(-dt * 1.3));
    else if (room)
      U.uExp.value = stage.exposure = lit += (0.95 * (room.bright ?? 1) - lit) * (1 - Math.exp(-dt * 1.3));
    else lit = 0.02;
    if (playing) quality.update(dt);
    ways.update(dt);
    if (air.dry > 0 || prints.n) prints.update(dt, (0.6 + 1.2 * air.gust + 40 * air.storm ** 2) * rate);
    if (air.dry > 0 && !inside() && g.flight.lift < 120) scatter.update(dunes.T);
    if (air.dry <= 0 || g.flight.lift >= 120) bare();
    cult.update(dt, { playing: playing && !g.flight.on, kneel: look.sit, rate });
    g.hear(dt, playing, deep, room);
    cult.hear(playing && !g.flight.on);
  }
  const bare = () => {
    for (const t of scatter.tiers) for (const e of t.sets) e.object.visible = false;
  }; // no desert stones and straw where there is no desert
  function draw(full) {
    if (g.flight.on) g.signs.update();
    if (fresh && !inside()) {
      full = true;
      fresh = false;
    }
    if (!inside()) g.tend(1 / 60, false);
    stage.draw(g.landT, { full, budget: g.shell.hands.resting ? 6 : 2.5, fast: rate > 3 });
  }
  // The hour has jumped: the sky is there at once, and the next picture is a complete one.
  function jumped() {
    hour = null;
    update(0);
    fresh = true;
  }
  // The same on coming into the light or out of it: for a moment the eye is wrong.
  function dazzle() {
    look.inside = 0;
    jumped();
    stage.exposure *= sky.sun.y > 0 ? 2.2 : 0.5;
  }
  // Somebody has been put down somewhere else altogether.
  function settled() {
    look.inside = 0;
    hour = null;
    update(0);
    scatter.update(dunes.T, true);
    if (air.dry <= 0) bare();
    draw(true);
  }
  return {
    update,
    draw,
    nightWalk,
    jumped,
    dazzle,
    settled,
    get clock() {
      return clock;
    },
    get rate() {
      return rate;
    },
  };
}
