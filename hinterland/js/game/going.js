// Being somewhere else at once: put down on the ground, taken up into the air, asleep until morning, away for years.
import { PACE } from 'base/gait.js';
import { sample, out, water, clock as dunes } from '../map.js';
import { shares, ERG } from '../lands.js';
import * as atlas from '../atlas.js';
import { DAY } from '../peoples.js';
import { START } from '../visit.js';

export function going(g) {
  const { stage, st, body, one, camera, prints, grove, ways, weather, skies, look } = g,
    { old, vale, woods, lands, here, folk, inside, hush, later, arrive, ground, walls } = g,
    { eye, U } = stage;
  let named = 0; // how long until the names seen from the air are looked up again
  function view(first) {
    st.first = first;
    g.hands().runAt = PACE[+first].runAt;
    camera.snap();
    one.lastYaw = undefined;
    if (!first) one.yaw = st.yaw;
  }
  const sleep = long =>
    g.shell.blink(() => {
      const now = st.T % 1;
      st.T = long ? Math.floor(st.T) + (now > 0.05 ? 1 : 0) + 0.03 : st.T + 0.08;
      st.hp = 1;
      for (const p of folk()) p.advance();
      hush();
      g.jumped();
      g.shell.hint(
        long ? 'Morning. Nobody came to the door.' : 'You sit for a while with your back to the logs.',
        5,
      );
    });
  // Up in the air. The traveller is not there: only the look is, and where it is counts as where they are.
  function aloft(dt) {
    one.mesh.visible = stage.bodySeen = false;
    U.uMan.value.w = 0;
    eye.y = st.y;
    eye.yaw = st.yaw;
    eye.pitch = st.pitch;
    eye.roll = 0;
    stage.rise(g.flight.lift);
    if (st.first) return;
    if ((named -= dt) < 0) {
      named = 0.4;
      g.signs.list = atlas.signs(eye, g.flight.lift);
    }
  }
  // To the air over a place, `h` metres up. Looking along yaw from a little way back, so that the place is in the middle of the picture.
  function soar(x, z, h, yaw = st.yaw, pitch = -0.5) {
    old.quit();
    vale.rooms.empty();
    weather.clear();
    hush();
    st.hp = 1;
    const y = Math.max(sample(x, z), water(x, z)),
      back = h / Math.tan(-pitch);
    x += Math.sin(yaw) * back;
    z += Math.cos(yaw) * back;
    if (!g.flight.on) g.flight.show(true);
    g.signs.show(true);
    Object.assign(st, { x, z, y: Math.max(y + h, g.flight.ground(x, z) + 30), yaw, pitch });
    Object.assign(body, { vx: 0, vz: 0, vy: 0, ground: true, room: 0, bob: 0, dip: 0, slide: 0 });
    eye.x = x;
    eye.y = st.y;
    eye.z = z;
    g.flight.lift = st.y - g.flight.ground(x, z);
    stage.bodySeen = one.mesh.visible = false;
    prints.n = 0;
    stage.rise(g.flight.lift, true);
    arrive();
    named = 0;
    settle(true);
  }
  function land() {
    if (!g.flight.on) return;
    g.flight.show(false);
    g.signs.show(false);
    stage.rise(0, true);
  }
  // The nearest dry and fairly level place under the eye.
  function foothold(x, z) {
    for (let k = 0; k < 3000; k++) {
      const a = k * 2.4,
        r = 4 * Math.sqrt(k),
        X = x + Math.cos(a) * r,
        Z = z + Math.sin(a) * r,
        h = sample(X, Z);
      if (
        water(X, Z) > h - 0.1 ||
        Math.abs(sample(X + 2, Z) - h) + Math.abs(sample(X, Z + 2) - h) > 1.6 ||
        lands.some(
          p =>
            here(p) &&
            p !== vale &&
            p.around(X, Z, 0).some(e => (e.solids ?? []).some(s => Math.hypot(e.d.x - X, e.d.z - Z) < 3)),
        )
      )
        continue;
      return { x: X, z: Z };
    }
    return { x, z };
  }
  const down = () => g.shell.blink(() => visit({ ...foothold(st.x, st.z), yaw: st.yaw, pitch: 0 })),
    up = () => g.shell.blink(() => soar(st.x, st.z, 260));
  function settle(filled) {
    one.place(st, st.yaw);
    camera.snap();
    eye.x = st.x;
    eye.z = st.z;
    if (!inside()) {
      g.wake(0, true);
      if (!filled) stage.settle(g.landT);
      dunes.T = stage.clip.lv[0].T;
      g.tend(0, true);
      ways.update(0, true);
    }
    skies.jump();
    sample(st.x, st.z);
    look.shade = inside() ? 0 : Math.max(0, out.hue);
    g.settled();
  }
  // Going somewhere at once. p: { x, z, yaw, pitch }, and y where it is not the ground; drop: down onto whatever is under y; inside: the end of the valley's one room.
  function visit(p) {
    land();
    old.quit();
    vale.rooms.empty();
    weather.clear();
    p ??= START();
    if (p.inside !== undefined) {
      visit(p.from);
      vale.rooms.enter(p.door?.() ?? vale.rooms.doors[0].w, p.inside);
      Object.assign(st, {
        x: st.x + (p.side ?? 0),
        z: st.z + (p.z ?? 0) * (p.inside ? -1 : 1),
        yaw: p.inside ? 0 : Math.PI,
        pitch: 0.06,
      });
      st.y = vale.rooms.ground.h(st.x, st.z);
      one.yaw = st.yaw;
      one.place(st, st.yaw);
      camera.snap();
      g.update(0);
      return g.draw(true);
    }
    const { drop, ...q } = p;
    Object.assign(st, q);
    eye.x = st.x;
    eye.z = st.z;
    Object.assign(body, { vx: 0, vz: 0, vy: 0, ground: true, bob: 0, dip: 0, slide: 0 });
    one.yaw = st.yaw;
    prints.n = 0;
    arrive();
    if (p.y === undefined) {
      // trees stand where they like: one step aside, if somebody has been put down inside one
      if (shares(st.x, st.z)[ERG] < 0.5) {
        grove.update(true);
        const solid = woods.stage.on ? woods.homes : null;
        for (let k = 0; k < 40; k++) {
          const a = k * 2.4,
            r = 0.55 * Math.sqrt(k),
            x = q.x + Math.cos(a) * r,
            z = q.z + Math.sin(a) * r;
          if (
            grove.around(x, z, 2.4).length ||
            solid
              ?.around(x, z, 0)
              .some(e => e.reach < 40 && !e.d.type && Math.hypot(e.d.x - x, e.d.z - z) < 2)
          )
            continue;
          st.x = x;
          st.z = z;
          break;
        }
      }
      st.y = sample(st.x, st.z);
      const top = st.y + 12;
      for (const e of walls(st.x, st.z, 3))
        if (!e.tree)
          st.y = Math.max(st.y, Math.min(top, body.under(st.x, st.z, st.y + 1, { h: () => -1e9 }, [e])));
    } else if (drop) {
      const y = p.y;
      st.y = ground.h(st.x, st.z);
      for (const e of walls(st.x, st.z, 3))
        st.y = Math.max(st.y, body.under(st.x, st.z, y, { h: () => -1e9 }, [e]));
    }
    settle(true);
  }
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
  function deer(at) {
    visit(at);
    const { beasts } = woods;
    beasts.update(0, st, 0);
    let b = null,
      e = 1e9;
    for (const h of beasts.herds.values()) {
      const q = Math.hypot(h.x - at.x, h.z - at.z);
      if (q < e) {
        e = q;
        b = h;
      }
    }
    if (!b) return;
    visit({ x: b.x, z: b.z, yaw: 0, pitch: 0 });
    const q = b.list[0];
    visit(sight(q.x, q.z, 23));
  }
  function meeting(land, at) {
    visit(at);
    const p = land.realms.meeting(st, DAY);
    if (!p) return;
    visit(p);
    if (land === woods) visit(sight(p.x - Math.sin(p.yaw) * 19, p.z - Math.cos(p.yaw) * 19, 12));
  } // two bands that are about to come to blows
  function pass(days) {
    later(days);
    hush();
    visit({ x: st.x, z: st.z, yaw: st.yaw, pitch: st.pitch });
  }
  // Out of a room again, into the open.
  function outside() {
    camera.snap();
    settle(true);
    stage.settle(g.landT);
    g.draw(true);
    stage.exposure *= stage.sky.sun.y > 0 ? 2.2 : 0.5;
  }
  return { view, outside, sleep, aloft, soar, land, foothold, down, up, settle, visit, deer, meeting, pass };
}
