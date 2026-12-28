// Walks the valley with the real walking code and says how it went: node valley/tools/walk.mjs [only names matching this]
import http from 'http';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright'),
  root = path.resolve(import.meta.dirname, '../..'),
  types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' };
const srv = http
    .createServer((q, r) => {
      const f = path.join(root, q.url.replace(/\/$/, '/index.html'));
      fs.readFile(f, (e, d) => {
        r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] ?? 'text/plain' });
        r.end(d);
      });
    })
    .listen(0),
  b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const open = async () => {
  const p = await b.newPage({ viewport: { width: 320, height: 200 } });
  p.on('pageerror', e => {
    console.log('PAGE', e.message);
    process.exitCode = 1;
  });
  await p.addInitScript(() => {
    window.BASE_TEST = true;
    window.BASE_DETAIL = 64;
    // Follows points in the world at a walk or a run, watching the camera, the feet and the time each step takes.
    window.go = (pts, { run = false, max = 300 } = {}) => {
      const g = game,
        { st, eye, camera, one } = g,
        old = g.shell.hands.want;
      let t = 0,
        under = 0,
        wet = 0,
        cost = 0,
        worst = 0,
        n = 0,
        leg = 0,
        stuck = null;
      g.shell.playing = true;
      g.quality.auto = false;
      g.shell.hands.want = () => ({ x: 0, z: -1, jog: run });
      const ms = [];
      for (const [x, z] of pts) {
        let best = 1e9,
          since = 0;
        while (Math.hypot(x - st.x, z - st.z) > 2.2 && t < max) {
          const a = Math.atan2(st.x - x, st.z - z);
          st.yaw += Math.max(-0.08, Math.min(0.08, ((a - st.yaw + 9.42478 + 62.8318) % 6.28318) - 3.14159));
          const c = performance.now();
          g.update(1 / 30);
          g.grove.update(false);
          g.ruins.tend(st);
          const e = performance.now() - c;
          ms.push(e);
          worst = Math.max(worst, e);
          t += 1 / 30;
          n++;
          if (n % 4 === 0) {
            if (eye.y < g.sample(eye.x, eye.z) + 0.08) under++;
            if (eye.y < g.water(eye.x, eye.z)) wet++;
          }
          for (const l of one.J.legs)
            leg = Math.max(leg, Math.hypot(l[2][0] - l[0][0], l[2][1] - l[0][1], l[2][2] - l[0][2]));
          const d = Math.hypot(x - st.x, z - st.z);
          if (d < best - 0.3) {
            best = d;
            since = t;
          }
          if (t - since > 14) {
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
      }
      g.shell.hands.want = old;
      ms.sort((p, q) => p - q);
      return {
        arrived: !stuck && t < max && !under && !wet && Number.isFinite(leg),
        stuck,
        seconds: Math.round(t),
        under,
        wet,
        leg: +leg.toFixed(2),
        ms: +ms[ms.length >> 1].toFixed(2),
        p99: +ms[Math.floor(ms.length * 0.99)].toFixed(1),
        worst: +worst.toFixed(1),
        y: +st.y.toFixed(1),
      };
    };
    window.place = (id, a, b) => {
      const s = game.sites.find(q => q.id === id),
        c = Math.cos(s.yaw),
        q = Math.sin(s.yaw);
      return [s.x + a * c + b * q, s.z - a * q + b * c];
    };
  });
  await p.goto(`http://localhost:${srv.address().port}/valley/`);
  await p.waitForFunction(() => window.game && !document.getElementById('go').disabled, null, {
    timeout: 90000,
  });
  return p;
};
const runs = [],
  run = (name, fn) => (!process.argv[2] || new RegExp(process.argv[2]).test(name)) && runs.push([name, fn]);
run('from the gate down to the river and over the bridge', () => {
  game.visit(null);
  return go([
    place('gate', 0, -20),
    [game.river(420) + 40, 430],
    [game.river(318) + 40, 316],
    [game.river(318) + 18, 318],
    [game.river(318), 318],
    [game.river(318) - 18, 318],
    [game.river(318) - 34, 318],
  ]);
});
run('up the temple steps into the hall', () => {
  const a = place('temple', 0, -60);
  game.visit({ x: a[0], z: a[1], yaw: 0, pitch: 0 });
  const r = go([
    place('temple', 0, -43),
    place('temple', 0, -23),
    place('temple', 0, -14),
    place('temple', 0, 0),
  ]);
  r.up = +(game.st.y - game.sites.find(s => s.id === 'temple').y).toFixed(1);
  r.arrived &&= r.up > 14;
  return r;
});
run('running up the valley through the woods', () => {
  const z = -330;
  game.visit({ x: game.river(z) + 60, z, yaw: 0, pitch: 0 });
  return go(
    [
      [game.river(-610) + 135, -610],
      [game.river(-800) + 60, -800],
      [game.river(-880) + 55, -880],
      [game.river(-960) + 50, -960],
      [game.river(-1040) + 55, -1040],
    ],
    { run: true },
  );
});
run('along the brook to the high fall', () => {
  game.visit({ x: 60, z: 235, yaw: 1.5, pitch: 0 });
  return go([
    [-60, 215],
    [-130, 205],
  ]);
});
run('birds: sit, take fright, come back', () => {
  game.visit(null);
  const f = game.birds.flocks[0],
    p = { ...f.birds[0], v: 5 };
  for (const b of f.birds) {
    b.x = p.x + Math.random() * 6;
    b.z = p.z + Math.random() * 6;
    b.y = p.y;
    b.down = true;
    b.fold = 1;
    b.vx = b.vy = b.vz = 0;
  }
  f.mood = 'sit';
  f.left = 99;
  const far = { x: p.x + 500, y: 0, z: p.z, v: 0 },
    by = { x: p.x + 4, y: p.y, z: p.z, v: 5 };
  for (let i = 0; i < 30; i++) game.birds.update(1 / 30, far);
  const sat = f.mood;
  game.birds.update(1 / 30, by);
  const fled = f.mood;
  let near = 1e9,
    high = 0;
  for (let i = 0; i < 240; i++) {
    game.birds.update(1 / 30, far);
    if (i > 60)
      for (const a of f.birds)
        for (const b of f.birds)
          if (a !== b) near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
    high = Math.max(high, f.birds[0].y - p.y);
  }
  f.left = -1;
  let t = 0;
  while (f.mood !== 'sit' && t < 90) {
    game.birds.update(1 / 30, far);
    t += 1 / 30;
    if (f.mood === 'fly') f.left = Math.min(f.left, 1);
  }
  const down = f.birds.filter(b => b.down).length;
  return {
    arrived:
      sat === 'sit' &&
      fled === 'fly' &&
      high > 2 &&
      f.mood === 'sit' &&
      down === f.birds.length &&
      f.birds.every(b => Number.isFinite(b.x + b.y + b.z)),
    near: +near.toFixed(2),
    high: +high.toFixed(1),
    back: Math.round(t),
  };
});
run('jumping about leaves nothing behind', () => {
  const m = () => ({ ...game.stage.renderer.info.memory, placed: game.stage.placed.size }),
    all = () => {
      for (const [, f] of game.STOPS) {
        game.visit(f());
      }
    };
  all();
  game.visit(null);
  const a = m();
  all();
  game.visit(null);
  const c = m();
  return {
    arrived:
      Math.abs(c.geometries - a.geometries) < 6 &&
      c.textures === a.textures &&
      Math.abs(c.placed - a.placed) < 12,
    before: a,
    after: c,
  };
});
run('the hidden way, in and up and back', () => {
  const g = game,
    { st, rooms } = g,
    [d, o] = rooms.doors.map(q => q.d),
    legs = [];
  g.shell.playing = true;
  const to = (at, x, z) => {
      for (let i = 0; i < 500; i++) {
        const a = at(),
          X = a.x + x - st.x,
          Z = a.z + z - st.z;
        if (Math.hypot(X, Z) < 0.45) return legs.push('ok');
        st.yaw = g.one.yaw = Math.atan2(-X, -Z);
        const was = !!rooms.now;
        g.walk(0.05, { x: 0, z: -1, jog: false });
        if (was !== !!rooms.now) return legs.push('door');
      }
      legs.push(`stuck ${st.x.toFixed(1)} ${st.z.toFixed(1)}`);
    },
    D = () => d,
    O = () => o,
    A = () => rooms.now?.at ?? d;
  g.visit({ x: d.x + 8, z: d.z - 24, yaw: 0, pitch: 0 });
  for (const [x, z] of [
    [0, -18],
    [0, -12],
    [1.5, -7],
    [1.7, 0],
    [-4, 0],
  ])
    to(D, x, z);
  for (const [x, z] of [
    [0, 11],
    [6.7, 13],
    [6.7, 36],
    [6.7, 45],
  ])
    to(A, x, z);
  const top = +(st.y - d.y).toFixed(1);
  for (const [x, z] of [
    [6, 0],
    [-3, 0],
  ])
    to(O, x, z);
  for (const [x, z] of [
    [6.7, 34],
    [6.7, 13],
    [0, 10],
    [0, -6],
  ])
    to(A, x, z);
  return {
    arrived:
      legs.every(l => !l.startsWith('stuck')) && legs.filter(l => l === 'door').length === 4 && !rooms.now,
    top,
    legs: legs.join(' '),
  };
});
await Promise.all(
  [1, 2, 3].map(async () => {
    if (!runs.length) return;
    const p = await open();
    while (runs.length) {
      const [name, fn] = runs.shift(),
        r = await p.evaluate(fn).catch(e => ({ arrived: false, error: e.message.slice(0, 300) }));
      console.log(name, JSON.stringify(r));
      if (r.arrived === false) process.exitCode = 1;
    }
    await p.close();
  }),
);
await b.close();
srv.close();
