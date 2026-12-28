// Goes down to what the robed people pray to, as a stranger and as one of them, and says how it went: node hinterland/tools/cult.mjs
import { serve, browser } from '../../base/tools/browser.mjs';
import path from 'node:path';
const s = await serve(path.resolve(import.meta.dirname, '../..')),
  b = await browser(),
  bad = [];
let open = 0;
const page = async () => {
  const p = await (await b.newContext({ viewport: { width: 320, height: 200 } })).newPage();
  p.on('pageerror', e => bad.push('PAGE ' + e.message));
  await p.addInitScript(() => {
    window.BASE_TEST = true;
    window.BASE_DETAIL = 64;
    window.frame = dt => {
      const g = game,
        { stage, eye } = g;
      g.update(dt);
      g.tend(dt, false);
      stage.clip.update(eye.x, eye.z, g.landT, 2.5);
      g.grove.update(false);
      stage.frame++;
    };
    window.stop = n => {
      const p = game.places
        .flatMap(q => q.list)
        .find(q => q[0].includes(n))[1]();
      if (p) game.visit(p);
    };
    window.den = () => game.cult.near ?? game.cult.here;
    window.kin = () => {
      const g = game,
        d = den(),
        { world } = g.woods.realms.live.get(d.key);
      return { f: d.folk, world };
    };
    // Walks to z in the cave, or for so many seconds; f is asked every frame, and stops it by saying so.
    window.down = (z, max = 60, f = () => false) => {
      const g = game,
        { st } = g,
        old = g.shell.hands.want;
      g.shell.playing = true;
      g.weather.next = 1e9;
      let t = 0,
        hp = st.hp,
        blows = 0,
        sunk = 0;
      g.shell.hands.want = () => ({ x: 0, z: -1, jog: false });
      const way = Math.sign(z - (st.z - (g.vale.rooms.now?.at.z ?? 0))) || 1;
      while (t < max && g.vale.rooms.now && (z - (st.z - g.vale.rooms.now.at.z)) * way > 0) {
        const { at } = g.vale.rooms.now,
          Z = st.z - at.z;
        st.yaw = Math.atan2(-(g.cult.mid(Z + way * 2) - (st.x - at.x)), -way * 2);
        frame(1 / 30);
        t += 1 / 30;
        if (st.hp < hp - 0.01) blows++;
        hp = st.hp;
        if (g.vale.rooms.now && st.y < g.vale.rooms.ground.h(st.x, st.z) - 0.4) sunk++;
        if (f()) break;
      }
      g.shell.hands.want = old;
      return { z: g.vale.rooms.now ? st.z - g.vale.rooms.now.at.z : null, t, blows, sunk, hp: st.hp };
    };
    window.rest = t => {
      const g = game;
      g.shell.playing = true;
      g.shell.hands.resting = true;
      for (let i = 0; i < t * 30; i++) frame(1 / 30);
      g.shell.hands.resting = false;
    };
  });
  await p.goto(s.url + 'hinterland/', { timeout: 100000 });
  await p.waitForFunction(() => window.game && document.getElementById('go')?.disabled === false, null, {
    timeout: 100000,
  });
  return p;
};
const runs = [],
  run = (name, fn) => (!process.argv[2] || new RegExp(process.argv[2]).test(name)) && runs.push([name, fn]);
run('in at the door on foot, and out again', () => {
  stop('Secret: the hill');
  const g = game,
    { st } = g,
    d = den();
  g.shell.playing = true;
  const old = g.shell.hands.want;
  g.shell.hands.want = () => ({ x: 0, z: -1, jog: false });
  let i = 0;
  for (; i < 900 && !g.cult.here; i++) {
    st.yaw = Math.atan2(st.x - d.q.x, st.z - d.q.z);
    st.hp = 1;
    frame(1 / 30);
  }
  const inside = !!g.cult.here;
  g.shell.hands.want = old;
  const deep = down(8, 30);
  const up = down(-5, 60);
  const e = Math.hypot(st.x - d.x, st.z - d.z);
  return { ok: inside && deep.z > 7.9 && !g.cult.here && e < 5 && !deep.sunk, secs: i / 30, deep, up, e };
});
run('a stranger is caught, and wakes in the wood', () => {
  stop('Secret: the way down');
  const g = game,
    a = down(66, 200, () => !!g.st.out),
    t = Math.round(a.t);
  g.shell.playing = true;
  for (let i = 0; i < 600 && g.st.out; i++) frame(1 / 30);
  return { ok: a.blows > 0 && !g.st.cult, t, a };
});
run('one of them walks to the end untouched', () => {
  game.st.cult = true;
  stop('Secret: the way down');
  const a = down(88, 200);
  return { ok: a.blows === 0 && a.z > 87.9 && !a.sunk, a };
});
run('kneeling makes one of them; striking one ends it', () => {
  stop('Secret: what they pray to');
  const g = game,
    a = down(92, 60),
    n = g.cult.many,
    T = g.st.T;
  rest(16);
  const k = kin(),
    y = k.world.you(k.f),
    joined = g.st.cult,
    fame = { ...g.st.fame },
    kneel = g.cult.kneeling;
  frame(1 / 30);
  k.world.wrong(k.f, -0.3);
  frame(1 / 30);
  return {
    ok: joined && kneel && n > 0 && y > 0.9 && !g.st.cult && !g.cult.safe,
    n,
    y,
    fame,
    after: g.st.fame.hand,
    took: g.st.T - T,
    a,
  };
});
run('the wood at night: a stranger is hunted, one of them is not', () => {
  const g = game,
    { st } = g,
    out = {};
  for (const one of [false, true]) {
    st.cult = one;
    st.hp = 1;
    g.visit({
      ...g.places
        .flatMap(q => q.list)
        .find(q => q[0].includes('Secret: the hill'))[1](),
    });
    st.T = Math.floor(st.T) + 0.8;
    g.shell.playing = true;
    const x = st.x,
      z = st.z;
    let least = 1e9,
      blows = 0;
    for (let i = 0; i < 1500; i++) {
      const hp = st.hp;
      st.T = Math.floor(st.T) + 0.8;
      if (!st.out) Object.assign(st, { x, z });
      frame(1 / 30);
      const w = g.cult.wild;
      if (w) least = Math.min(least, Math.hypot(w.o.x + w.c.v - st.x, w.o.z + w.c.u - st.z));
      if (st.hp < hp - 0.05) {
        blows++;
        if (st.out) break;
      }
    }
    out[one ? 'member' : 'stranger'] = { least, blows, wild: !!g.cult.wild };
  }
  return { ok: out.stranger.blows > 0 && !out.member.blows, ...out };
});
run('at nightfall they go down, and by day only a few keep watch', () => {
  stop('Secret: what they pray to');
  const g = game,
    night = g.cult.many;
  const k = kin(),
    all = k.world.at(den().q.near.id),
    day = Math.floor(g.date());
  const at = t => all.filter(p => k.world.rite(p, day + t)?.k >= 1).length;
  return { ok: night > 2 && at(0.4) < night / 2, night, noon: at(0.4), of: all.length };
});
run('a saved game keeps the robe and wakes at the door', () => {
  stop('Secret: the way down');
  const g = game;
  g.st.cult = true;
  frame(1 / 30);
  const o = JSON.parse(JSON.stringify(g.saved()));
  return {
    ok:
      o.cult === true &&
      Math.abs(o.y ?? 0) < 1000 &&
      Math.hypot(o.x - g.cult.here.x, o.z - g.cult.here.z) < 6,
    x: o.x,
    z: o.z,
    door: [g.cult.here.x, g.cult.here.z],
  };
});
await Promise.all(
  [0, 1, 2].map(async () => {
    while (open < runs.length) {
      const [name, fn] = runs[open++],
        p = await page(),
        t = Date.now();
      let r;
      try {
        r = await p.evaluate(fn);
      } catch (e) {
        r = { ok: false, error: e.message.slice(0, 500) };
      }
      if (!r.ok) bad.push(name);
      console.log(
        r.ok ? 'ok   ' : 'WRONG',
        name,
        JSON.stringify(r),
        `${Math.round((Date.now() - t) / 1000)} s`,
      );
      await p.close();
    }
  }),
);
await b.close();
s.close();
console.log(bad.length ? bad.join('\n') : 'The hill is as it should be.');
process.exit(bad.length ? 1 : 0);
