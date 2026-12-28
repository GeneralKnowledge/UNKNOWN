// Walks the real walking code to places and says how it went: node desert/tools/walk.mjs [only names matching this]
import http from 'http';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(import.meta.dirname, '../..'),
  types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' };
const srv = http
  .createServer((q, r) => {
    const f = path.join(root, q.url.replace(/\/$/, '/index.html'));
    fs.readFile(f, (e, d) => {
      r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] ?? 'text/plain' });
      r.end(d);
    });
  })
  .listen(0);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const opened = async () => {
  const p = await b.newPage({ viewport: { width: 320, height: 200 } });
  p.on('pageerror', e => {
    console.log('PAGE', e.message);
    process.exitCode = 1;
  });
  await p.addInitScript(() => {
    window.BASE_TEST = true;
    window.BASE_DETAIL = 64;
    window.go = (s, pts, max, jog) => {
      // follow a list of local or world points
      const { st, walk, sample, clip } = erg,
        want = { x: 0, z: -1, jog: !!jog };
      let t = 0,
        low = 0,
        worst = 0,
        py = st.y;
      const log = [];
      for (const [x, z] of pts) {
        while (Math.hypot(x - st.x, z - st.z) > 2.5 && t < max) {
          st.yaw = Math.atan2(st.x - x, st.z - z);
          walk(1 / 30, want);
          t += 1 / 30;
          low = Math.min(low, st.y - Math.min(sample(st.x, st.z, clip.lv[0].T), st.y + 9));
          worst = Math.max(worst, Math.abs(st.y - py));
          py = st.y;
        }
        log.push([Math.round(st.x), Math.round(st.y - erg.home.y), Math.round(st.z)]);
      }
      return {
        arrived: t < max && Number.isFinite(st.x + st.y + st.z),
        seconds: Math.round(t),
        sunk: +low.toFixed(2),
        jump: +worst.toFixed(2),
        log,
      };
    };
  });
  await p.goto(`http://localhost:${srv.address().port}/desert/`);
  await p.waitForFunction(() => window.erg && !document.getElementById('go').disabled, null, {
    timeout: 90000,
  });
  await p.evaluate(() => erg.view(true));
  return p; // the routes are walked at the first-person pace
};
const runs = [],
  run = (name, fn) => runs.push([name, fn]);
const one = async p => {
  while (runs.length) {
    const [name, fn] = runs.shift();
    if (process.argv[2] && !new RegExp(process.argv[2]).test(name)) continue;
    const r = await p.evaluate(fn);
    console.log(name, JSON.stringify(r));
    if (r.arrived === false) process.exitCode = 1;
  }
  await p.close();
};
run('temple to ring', () => {
  erg.set({ x: 27, z: 0, T: 0.055, y: erg.home.y + 14 });
  return go(
    0,
    [
      [-20, 0],
      [-64, 0],
      [-115, 0],
      [-1080, -330],
    ],
    500,
  );
});
run('back up and in', () => {
  erg.set({ x: -250, z: 40 });
  return go(
    0,
    [
      [-125, 0],
      [-64, 0],
      [-20, 0],
      [20, 0],
      [25, 8],
    ],
    200,
  );
});
run('buried room, day 4', () => {
  erg.set({ x: 0, z: -120, T: 3.6 });
  return go(
    0,
    [
      [0, -75],
      [0, -58],
      [4, -50],
    ],
    60,
  );
});
run('buried room, day 1 (true = the sand kept the walker out)', () => {
  erg.set({ x: 0, z: -120, T: 0.2 });
  const r = go(
    0,
    [
      [0, -75],
      [0, -50],
    ],
    40,
  );
  return { ...r, arrived: !r.arrived };
});
run('down into the vault', () => {
  const d = erg.builtNear(1500, 700, 50)[0],
    w = (x, z) => [
      d.x + x * Math.cos(d.yaw) + z * Math.sin(d.yaw),
      d.z - x * Math.sin(d.yaw) + z * Math.cos(d.yaw),
    ];
  const a = w(0, -40);
  erg.set({ x: a[0], z: a[1] });
  const r = go(0, [w(0, -26), w(0, -12), w(3.5, 1)], 60);
  return { ...r, depth: +(erg.st.y - d.y).toFixed(1) };
});
// Into each of the rooms under the ruins by its doorway, across it, and back out to where the walker stood.
for (const [name, x, z, far, back] of [
  ['village', -1750, 900, 5, 12],
  ['vault', 1500, 700, 3.2, 12],
  ['needle', 2100, -1700, 5, 12],
  ['mountain', -4350, 3500, 60, 40],
])
  run(
    'in and out: ' + name,
    `(() => {
    const d = erg.builtNear(${x}, ${z}, 50)[0], c = Math.cos(d.yaw), s = Math.sin(d.yaw), w = (a, b) => [d.x + a * c + b * s, d.z - a * s + b * c], g = (erg.set({ x: w(0, -${back})[0], z: w(0, -${back})[1] }), [...erg.live.values()].find(e => e.d.id === d.id).gates[${name === 'mountain' ? 3 : 0}]);
    const from = w(g.x, g.z0 - ${back}), route = '${name}' === 'vault' ? [w(0, -26), w(0, -12), w(0, -5), w(3, 0), w(g.x, g.z0 - 1)] : [w(g.x, g.z0 - 1)], a = '${name}' === 'vault' ? w(0, -40) : from; erg.set({ x: a[0], z: a[1] });
    const until = (test, yaw, max) => { let t = 0; erg.st.yaw = yaw; while (!test() && t < max) { erg.walk(1 / 30, { x: 0, z: -1 }); t += 1 / 30; } return t < max; };
    go(0, route, 90); const near = [erg.st.x, erg.st.z], entered = until(() => erg.deep, d.yaw + Math.PI, 12), z0 = erg.deep?.at.z, crossed = entered && until(() => erg.st.z > z0 + ${far}, Math.PI, 40), left = entered && until(() => !erg.deep, 0, 60);
    const off = Math.hypot(erg.st.x - near[0], erg.st.z - near[1]), stood = [erg.st.x, erg.st.z]; until(() => 0, d.yaw, 3); return { arrived: !!(entered && crossed && left && off < 6), entered, crossed, left, off: +off.toFixed(1), free: +Math.hypot(erg.st.x - stood[0], erg.st.z - stood[1]).toFixed(1) };
  })()`,
  );
run('the village house, all eight rooms and back', () => {
  const d = erg.builtNear(-1750, 900, 50)[0];
  erg.set({ x: d.x, z: d.z });
  const g = [...erg.live.values()].find(e => e.d.id === d.id).gates[0],
    c = Math.cos(d.yaw),
    s = Math.sin(d.yaw),
    w = (a, b) => [d.x + a * c + b * s, d.z - a * s + b * c],
    a = w(0, g.z0 - 2);
  erg.set({ x: a[0], z: a[1] });
  let t = 0;
  erg.st.yaw = d.yaw + Math.PI;
  while (t < 90 && (erg.deep?.n ?? 0) < 7) {
    erg.walk(1 / 30, { x: 0, z: -1 });
    t += 1 / 30;
  }
  const n = erg.deep?.n;
  erg.st.yaw = 0;
  let u = 0;
  while (u < 60 && erg.deep) {
    erg.walk(1 / 30, { x: 0, z: -1 });
    u += 1 / 30;
  }
  return { arrived: n === 7 && !erg.deep, rooms: (n ?? -1) + 1, seconds: Math.round(t + u) };
});
run('through the great door, and out of it', () => {
  const d = erg.builtNear(-3050, -2450, 50)[0],
    c = Math.cos(d.yaw),
    s = Math.sin(d.yaw),
    w = (a, b) => [d.x + a * c + b * s, d.z - a * s + b * c],
    a = w(0, -40);
  erg.set({ x: a[0], z: a[1], T: 0.3 });
  const r = go(0, [w(0, -22), w(0, -8), w(0, 10)], 60);
  let t = 0;
  erg.st.yaw = d.yaw + Math.PI;
  while (t < 60 && erg.st.T < 0.7) {
    erg.walk(1 / 30, { x: 0, z: -1 });
    t += 1 / 30;
  }
  const turned = erg.st.T;
  const e = w(0, -40);
  while (t < 120 && Math.hypot(erg.st.x - a[0], erg.st.z - a[1]) > 12) {
    erg.walk(1 / 30, { x: 0, z: -1 });
    t += 1 / 30;
  }
  return { arrived: r.arrived && turned > 0.7 && t < 120, T: turned, seconds: Math.round(t) };
});
run('up the stair and along the arm of the buried one', () => {
  const d = erg.builtNear(1500, 3650, 50)[0],
    c = Math.cos(d.yaw),
    s = Math.sin(d.yaw),
    w = (a, b) => [d.x + a * c + b * s, d.z - a * s + b * c],
    a = w(-290, 226);
  erg.set({ x: a[0], z: a[1], T: 0.3 });
  const up = [],
    { st } = erg;
  let t = 0;
  for (const [i, j] of [
    [-262, 226],
    [-207, 226],
    [-203, 212],
    [-198, 165],
    [-192, 118],
    [-180, 70],
    [-140, 34],
    [-100, 16],
    [-104, 0],
    [-118, 0],
    [-144, 0],
  ]) {
    const [x, z] = w(i, j);
    while (Math.hypot(x - st.x, z - st.z) > 2.5 && t < 400) {
      st.yaw = Math.atan2(st.x - x, st.z - z);
      erg.walk(1 / 30, { x: 0, z: -1 });
      t += 1 / 30;
    }
    up.push([+(st.y - d.y).toFixed(1), Math.round(t)]);
  }
  return {
    arrived: t < 400 && up.at(-1)[0] > 50,
    up,
    at: [Math.round((st.x - d.x) * c - (st.z - d.z) * s), Math.round((st.x - d.x) * s + (st.z - d.z) * c)],
  };
});
// What is hidden: nothing here is told to the player, so the way in has to work for someone who simply tries it.
run('leaning on the loose stone, and what is behind it', () => {
  const d = erg.home,
    w = (a, b) => [d.x + b, d.z - a];
  erg.visit(erg.stops.find(s => s[0] === 'Secret: the loose stone')[1](erg.st));
  const { st } = erg,
    want = { x: 0, z: -1 },
    old = erg.shell.hands.want;
  erg.shell.playing = true;
  erg.shell.hands.want = () => want;
  const z0 = st.z;
  let t = 0;
  st.yaw += 0.02;
  while (t < 40 && !st.open[d.id]) {
    erg.update(1 / 30);
    t += 1 / 30;
  }
  const opened = t;
  while (t < 60 && Math.abs(st.z - z0) < 6.5) {
    erg.update(1 / 30);
    t += 1 / 30;
  }
  for (let i = 0; i < 400 && !erg.slabs.figure?.on; i++) erg.update(1 / 30);
  erg.shell.hands.want = old;
  const all = [...erg.live.values()].filter(e => e.slab).length;
  return {
    arrived: opened < 40 && Math.abs(st.z - z0) > 6.4 && !!erg.slabs.figure?.on,
    opened: +opened.toFixed(1),
    kept: 'temple:0:0' in erg.shell.state().open,
    deep: +Math.abs(st.z - z0).toFixed(1),
  };
});
run('an ordinary stone beside it stays where it is', () => {
  delete erg.st.open[erg.home.id];
  const p = erg.stops.find(s => s[0] === 'Secret: the loose stone')[1](erg.st);
  erg.visit({ ...p, x: p.x - 3 });
  const old = erg.shell.hands.want;
  erg.shell.playing = true;
  erg.shell.hands.want = () => ({ x: 0, z: -1 });
  for (let i = 0; i < 360; i++) erg.update(1 / 30);
  erg.shell.hands.want = old;
  return { arrived: !erg.st.open[erg.home.id] };
});
run('down between the rocks, on through the giant, and back out on its chest', () => {
  const { st } = erg,
    d = erg.builtNear(559, -1456, 5)[0],
    c = Math.cos(d.yaw),
    s = Math.sin(d.yaw),
    w = (a, b) => [d.x + a * c + b * s, d.z - a * s + b * c],
    a = w(3.5, -19);
  erg.set({ x: a[0], z: a[1], T: 0.3 });
  let t = 0;
  const to = (x, z, r, max) => {
      const e = t + max;
      while (t < e && Math.hypot(x - st.x, z - st.z) > r) {
        st.yaw = Math.atan2(st.x - x, st.z - z);
        erg.walk(1 / 30, { x: 0, z: -1 });
        t += 1 / 30;
      }
      return t < e;
    },
    until = (test, max) => {
      const e = t + max;
      while (t < e && !test()) {
        erg.walk(1 / 30, { x: 0, z: -1 });
        t += 1 / 30;
      }
      return t < e;
    };
  const down = to(...w(0, -15.6), 0.8, 20);
  st.yaw = d.yaw + Math.PI;
  const inn = until(() => erg.deep?.d.type === 'shaft', 20),
    o = erg.deep?.at;
  const past = inn && to(o.x - 15, o.z + 34, 1.5, 40) && to(o.x, o.z + 64, 1.2, 40);
  st.yaw = Math.PI;
  const giant = past && until(() => erg.deep?.d.type === 'giant', 12),
    kept = giant && erg.shell.state();
  st.yaw = 0;
  const out = giant && until(() => !erg.deep, 12),
    g = erg.builtNear(1500, 3650, 5)[0];
  for (let i = 0; i < 60; i++) erg.walk(1 / 30, { x: 0, z: -1 });
  return {
    arrived: !!(out && Math.hypot(st.x - g.x, st.z - g.z) < 230 && st.y - g.y > 55),
    down,
    inn,
    past,
    giant,
    out,
    saved: kept && Math.round(Math.hypot(kept.x - g.x, kept.z - g.z)),
    high: Math.round(st.y - g.y),
    seconds: Math.round(t),
  };
});
run('the house without a door, and out through the rocks', () => {
  const { st } = erg;
  st.T = 0.3;
  delete st.open['giant:1500:3650'];
  erg.visit(erg.stops.find(s => s[0] === 'Secret: the house without a door')[1](st));
  const old = erg.shell.hands.want;
  erg.shell.playing = true;
  erg.shell.hands.want = () => ({ x: 0, z: -1 });
  let t = 0;
  const until = (f, max) => {
    const e = t + max;
    while (t < e && !f()) {
      erg.update(1 / 30);
      t += 1 / 30;
    }
    return t < e;
  };
  const inn = until(() => erg.deep?.d.type === 'giant', 40),
    o = erg.deep?.at;
  erg.shell.hands.want = () => ({ x: 0, z: 0 });
  const to = (x, z, r, max) => {
    const e = t + max;
    while (t < e && Math.hypot(x - st.x, z - st.z) > r) {
      st.yaw = Math.atan2(st.x - x, st.z - z);
      erg.walk(1 / 30, { x: 0, z: -1 });
      t += 1 / 30;
    }
    return t < e;
  };
  const past =
    inn && to(o.x - 4.5, o.z + 12, 1, 20) && to(o.x - 2, o.z + 27.5, 1, 20) && to(o.x, o.z + 30, 0.8, 9);
  st.yaw = Math.PI;
  erg.shell.hands.want = () => ({ x: 0, z: -1 });
  const hall = past && until(() => erg.deep?.d.type === 'shaft', 12);
  st.yaw = 0;
  const out = hall && until(() => !erg.deep, 12);
  until(() => 0, 12);
  erg.shell.hands.want = old;
  const off = Math.hypot(st.x - 559, st.z + 1456);
  return {
    arrived: !!(out && off < 45 && off > 12),
    inn,
    past,
    hall,
    out,
    off: Math.round(off),
    seconds: Math.round(t),
  };
});
// Third person: is the camera ever in the sand or in stone, do planted feet stay put, and what does it cost?
for (const [name, x, z, y, pts, jog] of [
  [
    'dunes',
    -300,
    200,
    null,
    [
      [-420, 330],
      [-300, 480],
      [-160, 380],
    ],
    true,
  ],
  [
    'the temple and out of it',
    25,
    8,
    14,
    [
      [22, 0],
      [-20, 0],
      [-64, 0],
      [-125, 0],
    ],
    false,
  ],
  [
    'round the village',
    -1750,
    850,
    null,
    [
      [-1740, 890],
      [-1766, 893],
      [-1750, 860],
    ],
    false,
  ],
])
  run(
    'third person: ' + name,
    `(() => {
    erg.view(false); erg.set({ x: ${x}, z: ${z}, ...(${y} === null ? {} : { y: erg.home.y + ${y} }) }); const { st, eye, one, camera, sample } = erg, want = { x: 0, z: -1, jog: ${jog} }, old = erg.shell.hands.want; erg.shell.playing = true; erg.shell.hands.want = () => want;
    let t = 0, under = 0, inside = 0, slip = 0, legs = 0, close = 0, frames = 0, cost = 0, worst = 0; const solidAt = (x, y, z) => [...erg.live.values()].some(e => { if (Math.hypot(e.d.x - x, e.d.z - z) > 250) return false; const C = Math.cos(e.d.yaw), S = Math.sin(e.d.yaw), a = x - e.d.x, b = z - e.d.z, p = [a * C - b * S, y - e.d.y, a * S + b * C]; return e.solids.some(s => s.planes.every(n => n[0] * p[0] + n[1] * p[1] + n[2] * p[2] < n[3] - 0.02)); });
    for (const [x, z] of ${JSON.stringify(pts)}) while (Math.hypot(x - st.x, z - st.z) > 3 && t < 200) {
      const to = Math.atan2(st.x - x, st.z - z); st.yaw += Math.max(-0.05, Math.min(0.05, ((to - st.yaw + 9.42478 + 62.8318) % 6.28318) - 3.14159)); const was = one.feet.map(q => [...q.plant, q.swing, q.p]); const a = performance.now(); erg.update(1 / 60); const c = performance.now() - a; cost += c; worst = Math.max(worst, c); t += 1 / 60; frames++;
      one.feet.forEach((q, i) => { if (!q.swing && !was[i][3] && q.p > was[i][4] && erg.body.slide < 0.1 && one.go > 0.9) slip += Math.hypot(q.plant[0] - was[i][0], q.plant[2] - was[i][2]) > 0.05 ? 1 : 0; });
      for (const l of one.J.legs) legs = Math.max(legs, Math.hypot(l[2][0] - l[0][0], l[2][1] - l[0][1], l[2][2] - l[0][2])); if (eye.y < sample(eye.x, eye.z, st.T) + 0.1) under++; if (frames % 5 === 0 && solidAt(eye.x, eye.y, eye.z)) inside++; if (camera.near < 2) close++;
    }
    erg.shell.hands.want = old; erg.view(true); return { arrived: t < 200 && !under && !inside && Number.isFinite(legs), seconds: Math.round(t), under, inside, close: +(close / frames).toFixed(2), slips: slip, leg: +legs.toFixed(2), ms: +(cost / frames).toFixed(2), worst: +worst.toFixed(1) };
  })()`,
  );
run('temple to the mountain, jogging', () => {
  erg.set({ x: -200, z: 100 });
  return go(0, [[-4050, 3250]], 1500, true);
});
run('cost of a frame of walking', () => {
  erg.set({ x: -500, z: 200 });
  const t = performance.now();
  let worst = 0;
  for (let i = 0; i < 600; i++) {
    const a = performance.now();
    erg.st.T += 1 / 60 / 2400;
    erg.walk(1 / 60, { x: 0, z: -1 });
    erg.clip.update(erg.st.x, erg.st.z, erg.st.T, 2.5);
    worst = Math.max(worst, performance.now() - a);
  }
  return { ms: +((performance.now() - t) / 600).toFixed(2), worst: +worst.toFixed(1) };
});
// three at a time, each page reused
await Promise.all([1, 2, 3].map(async () => one(await opened())));
await b.close();
srv.close();
