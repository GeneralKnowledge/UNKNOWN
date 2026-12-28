// Walks the forest with the real walking code and says how it went: node weald/tools/walk.mjs [only names matching this]
import { serve, browser } from '../../base/tools/browser.mjs';
import path from 'node:path';
const s = await serve(path.resolve(import.meta.dirname, '../..')),
  b = await browser();
const open = async () => {
  const p = await (await b.newContext({ viewport: { width: 320, height: 200 } })).newPage();
  p.on('pageerror', e => {
    console.log('PAGE', e.message);
    process.exitCode = 1;
  });
  await p.addInitScript(() => {
    window.BASE_TEST = true;
    window.BASE_DETAIL = 64;
    // Follows points at a walk or a run, going round what is in the way as somebody would, and watches the camera, the feet and the time.
    window.go = (pts, { run = false, max = 400 } = {}) => {
      const g = game,
        { st, eye } = g,
        old = g.shell.hands.want,
        ms = [];
      let t = 0,
        under = 0,
        sunk = 0,
        n = 0,
        stuck = null,
        far = 0,
        x0 = st.x,
        z0 = st.z;
      g.shell.playing = true;
      g.quality.auto = false;
      let side = 0;
      g.shell.hands.want = () => ({ x: side, z: -1, jog: run });
      for (const [x, z] of pts) {
        let best = 1e9,
          since = t;
        while (Math.hypot(x - st.x, z - st.z) > 2.6 && t < max) {
          const a = Math.atan2(st.x - x, st.z - z),
            lost = t - since;
          side = lost > 1 ? (Math.floor(lost / 4) % 2 ? 1 : -1) : 0;
          st.yaw += Math.max(-0.1, Math.min(0.1, ((a - st.yaw + 9.42478 + 62.8318) % 6.28318) - 3.14159));
          const c = performance.now();
          g.update(1 / 30);
          g.realms.tend(st, eye, false);
          g.steads.old(false);
          g.things.update(false);
          g.grove.update(false);
          g.brooks.tend(false);
          ms.push(performance.now() - c);
          t += 1 / 30;
          if (++n % 4 === 0) {
            if (eye.y < g.sample(eye.x, eye.z) + 0.05) under++;
            if (st.y < g.sample(st.x, st.z) - 0.4) sunk++;
          }
          const d = Math.hypot(x - st.x, z - st.z);
          if (d < best - 0.3) {
            best = d;
            since = t;
          }
          if (t - since > 20) {
            stuck = [
              Math.round(st.x),
              +st.y.toFixed(1),
              Math.round(st.z),
              'to',
              Math.round(x),
              Math.round(z),
            ];
            break;
          }
        }
        if (stuck) break;
        far += Math.hypot(st.x - x0, st.z - z0);
        x0 = st.x;
        z0 = st.z;
      }
      g.shell.hands.want = old;
      ms.sort((p, q) => p - q);
      return {
        arrived: !stuck && t < max && !under && !sunk,
        stuck,
        metres: Math.round(far),
        seconds: Math.round(t),
        under,
        sunk,
        ms: +ms[ms.length >> 1].toFixed(2),
        p99: +ms[Math.floor(ms.length * 0.99)].toFixed(1),
        worst: +ms.at(-1).toFixed(1),
      };
    };
  });
  await p.goto(s.url + 'weald/');
  await p.waitForFunction(() => window.game && document.getElementById('go')?.disabled === false, null, {
    timeout: 100000,
  });
  return p;
};
const runs = [],
  run = (name, fn) => (!process.argv[2] || new RegExp(process.argv[2]).test(name)) && runs.push([name, fn]);
run('straight on through the trees', () => {
  const g = game;
  g.visit();
  const { x, z } = g.st;
  return go([
    [x - 70, z - 60],
    [x - 150, z - 110],
    [x - 230, z - 190],
  ]);
});
run('running through the trees', () => {
  const g = game;
  g.visit(g.STOPS[1][1]());
  const { x, z } = g.st;
  return go(
    [
      [x + 90, z + 10],
      [x + 180, z - 40],
      [x + 270, z],
      [x + 360, z + 60],
    ],
    { run: true },
  );
});
run('along a road from place to place', () => {
  const g = game,
    w = g.shire(0, 0).lines[0].way;
  g.visit({ x: w[0][0], z: w[0][1], yaw: 0, pitch: 0 });
  return go(w.slice(1, 40), { run: true });
});
run('over a brook', () => {
  const g = game;
  g.visit(g.STOPS.find(q => q[0] === 'By a brook')[1]());
  const { x, z } = g.st,
    d0 = g.brook(x, z).d;
  let to = null;
  for (let k = 0; k < 32 && !to; k++) {
    const a = k * 0.196,
      X = x + Math.sin(a) * 26,
      Z = z + Math.cos(a) * 26;
    if (g.brook(X, Z).d > d0 && g.brook(x + Math.sin(a) * 9, z + Math.cos(a) * 9).d < 5) to = [X, Z];
  }
  return go([to]);
});
run('two bands meet and come to blows', () => {
  const g = game;
  g.shell.playing = true;
  g.meeting();
  let most = 0;
  for (let i = 0; i < 1400; i++) {
    g.update(0.05);
    if (i % 5 === 0) g.realms.tend(g.st, g.eye, false);
    most = Math.max(most, g.people.fray.size);
  }
  return { arrived: most > 1, most };
});
run('kept and taken up again', () => {
  const g = game;
  g.visit(g.STOPS.find(q => q[0].includes(', a clearing'))[1]());
  const p = g.shell.state(),
    text = JSON.stringify(p),
    before = g.people.list
      .map(q => q.p.name)
      .sort()
      .join(),
    n = g.realms.live.size;
  g.realms.clear();
  g.realms.load(JSON.parse(text).worlds);
  g.visit({ x: g.st.x, z: g.st.z, yaw: 0, pitch: 0 });
  const after = g.people.list
    .map(q => q.p.name)
    .sort()
    .join();
  return {
    arrived: g.realms.live.size > 0 && before === after && before.length > 0,
    before: before === after ? undefined : before,
    after: before === after ? undefined : after,
    size: text.length,
    open: [n, g.realms.live.size],
    people: g.people.list.length,
  };
});
run('jumping about leaves nothing behind', () => {
  const m = () => ({ ...game.stage.renderer.info.memory, placed: game.stage.placed.size }),
    all = () => {
      for (const k of [2, 5, 6, 10]) game.visit(game.STOPS[k][1]());
      game.visit();
    };
  all();
  const a = m();
  all();
  const c = m();
  return {
    arrived:
      Math.abs(c.geometries - a.geometries) < 8 &&
      c.textures === a.textures &&
      Math.abs(c.placed - a.placed) < 12,
    before: a,
    after: c,
  };
});
await Promise.all(
  [1, 2, 3].map(async () => {
    if (!runs.length) return;
    const p = await open();
    while (runs.length) {
      const [name, fn] = runs.shift(),
        r = await p.evaluate(fn).catch(e => ({ arrived: false, error: e.message.slice(0, 300) }));
      console.log(r.arrived ? 'fine  ' : 'BROKEN', name, JSON.stringify(r));
      if (!r.arrived) process.exitCode = 1;
    }
    await p.close();
  }),
);
await b.close();
s.close();
