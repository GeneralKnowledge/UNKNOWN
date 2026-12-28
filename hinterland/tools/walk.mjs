// Walks from land to land with the real walking code and says how it went: node hinterland/tools/walk.mjs [only names matching this]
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
    const wrap = a => a - 6.2831853 * Math.round(a / 6.2831853);
    window.frame = dt => {
      const g = game,
        { stage, eye } = g;
      g.update(dt);
      g.tend(dt, false);
      stage.clip.update(eye.x, eye.z, g.landT, 2.5);
      g.grove.update(false);
      stage.frame++;
    };
    // Follows points, going round what is in the way as somebody would, and watches the camera, the feet and the time.
    window.go = (pts, { run = true, max = 800 } = {}) => {
      const g = game,
        { st, eye } = g,
        old = g.shell.hands.want,
        ms = [],
        been = new Set();
      let t = 0,
        under = 0,
        sunk = 0,
        n = 0,
        stuck = null,
        side = 0;
      g.shell.playing = true;
      g.quality.auto = false;
      g.weather.next = 1e9;
      g.shell.hands.want = () => ({ x: side, z: -1, jog: run });
      const from = st.walked;
      for (const [x, z] of pts) {
        let best = 1e9,
          since = t;
        while (Math.hypot(x - st.x, z - st.z) > 3 && t < max) {
          const lost = t - since;
          side = lost > 1.2 ? (Math.floor(lost / 4) % 2 ? 1 : -1) : 0;
          st.yaw += Math.max(-0.1, Math.min(0.1, wrap(Math.atan2(st.x - x, st.z - z) - st.yaw)));
          st.hp = 1;
          const c = performance.now();
          frame(1 / 30);
          ms.push(performance.now() - c);
          t += 1 / 30;
          const d = Math.hypot(x - st.x, z - st.z);
          if (d < best - 0.4) {
            best = d;
            since = t;
          }
          if (++n % 4 === 0) {
            if (eye.y < g.sample(eye.x, eye.z) + 0.05) under++;
            if (st.y < g.sample(st.x, st.z) - 0.4) sunk++;
            g.lands.forEach((p, i) => g.share[i] > 0.6 && been.add('EAVW'[i]));
          }
          if (lost > 24) {
            stuck = [Math.round(st.x), Math.round(st.z)];
            break;
          }
        }
        if (stuck) break;
      }
      g.shell.hands.want = old;
      ms.sort((p, q) => p - q);
      return {
        arrived: !stuck && t < max && !under && !sunk,
        stuck,
        metres: Math.round(st.walked - from),
        seconds: Math.round(t),
        lands: [...been].join(''),
        under,
        sunk,
        ms: +ms[ms.length >> 1].toFixed(2),
        p99: +ms[Math.floor(ms.length * 0.99)].toFixed(1),
        worst: +ms.at(-1).toFixed(1),
      };
    };
    window.along = (way, a = 0, z = way.length) => {
      const l = way.slice(a, z);
      game.visit({ x: l[0][0], z: l[0][1], yaw: 0, pitch: 0 });
      return go(l.slice(1));
    };
    window.listed = land => game.places.find(p => p.id === land).list;
    window.to = (land, n) => {
      const p = listed(land).find(s => s[0].includes(n))[1]();
      if (p) game.visit(p);
    };
  });
  await p.goto(s.url + 'hinterland/');
  await p.waitForFunction(() => window.game && document.getElementById('go')?.disabled === false, null, {
    timeout: 100000,
  });
  return p;
};
const runs = [],
  run = (name, fn) => (!process.argv[2] || new RegExp(process.argv[2]).test(name)) && runs.push([name, fn]);
run('out of the valley to the lake', () => along(game.home.lines[0].way));
run('from the lake to the towns', () => along(game.home.lines[1].way));
run('from the lake into the forest', () => along(game.home.lines[2].way));
run('from the lake towards the old desert', () => along(game.home.lines[3].way, 0, 34));
run('from the towns into the old desert, off the road', () => {
  to('lakes', 'Towns into');
  const { x, z } = game.st;
  return go([
    [x + 10, z - 300],
    [x - 40, z - 600],
    [x, z - 1000],
  ]);
});
run('from the forest into the sand, off the road', () => {
  to('lakes', 'Forest into');
  const { x, z } = game.st;
  return go([
    [x - 100, z],
    [x + 200, z + 10],
    [x + 500, z - 20],
  ]);
});
run('the lake is too deep to walk through', () => {
  const g = game;
  g.visit({ x: 92 + 215, z: 2150, yaw: Math.PI / 2, pitch: 0 });
  g.shell.playing = true;
  const old = g.shell.hands.want;
  g.shell.hands.want = () => ({ x: 0, z: -1, jog: true });
  let deep = 0;
  for (let i = 0; i < 1200; i++) {
    frame(1 / 30);
    deep = Math.max(deep, g.water(g.st.x, g.st.z) - g.st.y);
  }
  g.shell.hands.want = old;
  return { arrived: deep > 0.3 && deep < 1.5, deep, x: g.st.x };
});
run('in at one end behind the water and out at the other', () => {
  const g = game;
  to('vale', 'what is inside');
  const { rooms } = g.vale,
    z = rooms.now.far.z,
    x = rooms.now.at.x + rooms.now.far.x;
  g.st.z = rooms.now.at.z + z - 6;
  g.st.x = x;
  g.st.y = rooms.now.at.y + rooms.now.far.y;
  g.st.yaw = g.one.yaw = Math.PI;
  g.shell.playing = true;
  const old = g.shell.hands.want;
  g.shell.hands.want = () => ({ x: 0, z: -1, jog: false });
  let k = 0;
  while (rooms.now && k++ < 900) g.update(1 / 30);
  for (let i = 0; i < 30; i++) frame(1 / 30);
  g.shell.hands.want = old;
  return {
    arrived: !rooms.now && g.st.y > g.sample(g.st.x, g.st.z) - 1,
    at: [g.st.x, g.st.y, g.st.z],
    ground: g.sample(g.st.x, g.st.z),
  };
});
run('into a room of the old desert and out again', () => {
  const g = game,
    { old, st } = g;
  to('old', 'vault');
  const e = [...old.live.values()]
    .filter(e => e.gates?.length)
    .sort((a, b) => Math.hypot(a.d.x - st.x, a.d.z - st.z) - Math.hypot(b.d.x - st.x, b.d.z - st.z))[0];
  e.gates[0].y = e.d.y - 5.7;
  g.shell.playing = true;
  old.goIn(e.d, e.gates[0]);
  const went = !!old.deep,
    kept = g.shell.state();
  for (let i = 0; i < 60; i++) g.update(1 / 30);
  old.goOut();
  for (let i = 0; i < 60; i++) frame(1 / 30);
  return {
    arrived: went && !old.deep && Math.hypot(kept.x - st.x, kept.z - st.z) < 12,
    at: [st.x, st.z],
    kept: [kept.x, kept.z],
  };
});
for (const [k, n] of [
  ['wood', 'forest'],
  ['towns', 'sand'],
])
  run(
    `two bands meet in the ${n}`,
    `(() => { const g = game; g.shell.playing = true; to('${k}', 'two bands'); let most = 0; for (let i = 0; i < 1400; i++) { g.st.hp = 1; g.update(0.05); if (i % 5 === 0) g.tend(0.25, false); most = Math.max(most, g.lands[${k === 'wood' ? 3 : 1}].people.fray.size); } return { arrived: most > 1, most }; })()`,
  );
run('kept and taken up again', () => {
  const g = game,
    names = () =>
      g.crowd.list
        .map(q => q.p.name)
        .sort()
        .join(),
    out = {};
  for (const [k, n] of [
    ['vale', listed('vale')[8][0]],
    ['wood', ', a clearing'],
    ['towns', listed('towns')[0][0]],
  ]) {
    to(k, n);
    const text = JSON.stringify(g.shell.state()),
      before = names(),
      back = g.bench.keep();
    to(k === 'vale' ? 'wood' : 'vale', k === 'vale' ? 'Deep' : 'gate');
    back();
    const after = names();
    out[n] = {
      same: before === after && before.length > 0,
      people: before.split(',').length,
      size: text.length,
    };
  }
  return { arrived: Object.values(out).every(o => o.same), ...out };
});
run('jumping about leaves nothing behind', () => {
  const m = () => ({ ...game.stage.renderer.info.memory, placed: game.stage.placed.size }),
    all = () => {
      for (const [l, n] of [
        ['vale', 'aqueduct'],
        ['vale', 'what is inside'],
        ['wood', 'Deep'],
        ['towns', 'On the road'],
        ['old', 'ring'],
        ['old', 'vault'],
        ['lakes', 'lake'],
      ])
        to(l, n);
    };
  all();
  all();
  const a = m();
  all();
  const c = m();
  return {
    arrived:
      Math.abs(c.geometries - a.geometries) < 12 &&
      Math.abs(c.textures - a.textures) < 2 &&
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
        r = await p.evaluate(fn).catch(e => ({ arrived: false, error: e.message.slice(0, 400) }));
      console.log(r.arrived ? 'fine  ' : 'BROKEN', name, JSON.stringify(r));
      if (!r.arrived) process.exitCode = 1;
    }
    await p.close();
  }),
);
await b.close();
s.close();
