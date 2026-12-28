// Walking: what is underfoot and in the way, one step after the other, and the figure that is seen doing it.
import { gait } from 'base/gait.js';
import { WIND } from 'base/dunes.js';
import { smooth } from 'base/random.js';
import { sample, out, water } from '../map.js';

const wrap = a => a - 6.2831853 * Math.round(a / 6.2831853);

export function walking(g) {
  const {
      stage,
      st,
      body,
      one,
      camera,
      sound,
      prints,
      grove,
      weather,
      air,
      look,
      ring,
      old,
      vale,
      lands,
      here,
      inside,
    } = g,
    { U, eye } = stage;
  let onBody = false;
  const ground = {
    h: (x, z) => {
      if (old.deep) return old.deep.y;
      if (vale.rooms.now) return vale.rooms.ground.h(x, z);
      const s = sample(x, z);
      if (!old.on) return ((onBody = false), s);
      const b = old.height(x, z, st.y);
      onBody = b > s;
      return onBody ? b : s;
    },
    rock: () => (inside() || onBody ? 1 : Math.max(0, out.rock)),
  };
  const walls = (x, z, r) => {
      if (inside()) return (old.deep ?? vale.rooms.now).things;
      let l = grove.around(x, z, r + 2);
      for (const p of lands) if (here(p)) l = l.concat(p.around(x, z, r));
      return l;
    },
    around = r => walls(st.x, st.z, r),
    wetness = (x, z) => (inside() ? -Infinity : water(x, z));
  function onStep({ stone, rock, up: rise, jog, side, heading }) {
    const wet = wetness(st.x, st.z) > st.y - 0.02,
      dry = air.dry > 0.5;
    sound.step(
      stone ? 'stone' : wet || rock > (dry ? 0.12 : 0.14) ? 'gravel' : 'sand',
      wet ? 1.5 : dry ? 1 : 0.8,
      { jog, up: rise, side },
    );
    if (st.first && !stone && dry)
      prints.add(
        st.x + Math.cos(heading) * 0.13 * side,
        st.z - Math.sin(heading) * 0.13 * side,
        heading,
        -side,
      );
  }
  function walk(dt, want = g.shell.hands.want()) {
    if (g.flight.on) return g.flight.step(dt);
    old.lent = Math.min(1, Math.hypot(want.x, want.z));
    if (weather.held || st.out) return;
    want = gait(dt, want, { st, one, body, looked: look.since });
    const deep = Math.max(0, wetness(st.x, st.z) - st.y),
      slow = 1 - 0.6 * smooth(0.22, 1.1, deep);
    body.walk *= slow;
    body.jog *= slow;
    if (old.on && body.ground) old.doorways();
    const { x, y, z } = st,
      stood = body.ground;
    st.walked += body.step(dt, want, {
      ground,
      around,
      onStep,
      onLand: v => v > 3 && sound.step('sand', 2.2),
      still: g.shell.hands.resting,
    });
    if (vale.rooms.step() || inside() || !stood) return;
    const v = Math.hypot(body.vx, body.vz) || 1,
      ax = st.x + (body.vx / v) * 0.3,
      az = st.z + (body.vz / v) * 0.3,
      level = water(ax, az);
    if (level < -1e6) return;
    const wet = level - body.under(ax, az, y, ground, around(1));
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
    const near = around(12),
      aloft = !!weather.held || !body.ground,
      h = ground.h(st.x, st.z),
      onLand = !inside() && st.y < h + 0.12,
      slope = onLand ? [(ground.h(st.x + 0.5, st.z) - h) * 2, (ground.h(st.x, st.z + 0.5) - h) * 2] : [0, 0],
      b = U.uBreeze.value,
      blow =
        body.room || inside()
          ? 0.2
          : (2.2 + 8 * air.gust + 12 * air.storm) * air.dry * (1 - ring.calm) +
            (1 + 4 * b.z * (0.5 + 0.5 * Math.sin(g.clock * 0.7))) * (1 - air.dry) * (1 - ring.calm);
    one.update(dt, st, body, {
      under: (x, z, y) => body.under(x, z, y, ground, near),
      sit: look.sit,
      air: aloft,
      slope,
      wind:
        ring.wind && !body.room
          ? ring.wind.map(v => v * 5)
          : weather.held
            ? [Math.cos(g.clock * 3) * 14, Math.sin(g.clock * 3) * 14]
            : [WIND[0] * blow, WIND[1] * blow],
      gaze: Math.abs(wrap(st.yaw - one.yaw)) < 2 ? wrap(st.yaw - one.yaw) : 0,
      onPlant:
        st.first || air.dry < 0.5
          ? null
          : (x, z, yaw, side) => {
              if (!inside() && body.under(x, z, st.y, ground, near) < ground.h(x, z) + 0.03)
                prints.add(x, z, yaw + Math.PI, side);
            },
    });
    sample(st.x, st.z);
    const wood = inside() ? 0 : Math.max(0, out.hue);
    look.shade += (wood - look.shade) * (1 - Math.exp(-dt * 0.9));
    one.uShade.value +=
      (body.shade * (1 - 0.45 * smooth(0.15, 0.6, wood)) - one.uShade.value) * (1 - Math.exp(-dt * 4));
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
          (x, z) =>
            old.deep ? old.deep.y : inside() ? st.y - 3 : Math.max(ground.h(x, z), water(x, z) + 0.15),
          near.filter(e => !e.tree),
        ) > 0.8;
    }
    one.mesh.visible = stage.bodySeen;
    if (inside()) g.fight.carry(dt);
    else g.fight.update(dt);
    U.uMan.value.set(st.x - eye.x, st.y - eye.y, st.z - eye.z, stage.bodySeen && !aloft ? 1 : 0);
  }
  return { ground, walls, walk, figure };
}
