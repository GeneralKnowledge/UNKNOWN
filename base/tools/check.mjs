// Does every game still work on this base? node base/tools/check.mjs [game ...] [--full] [--pictures folder]
// Each game, the starter and a newly made game are packed as they would be published and played in a browser:
//   scenes    every scene of the speed test (or the opening view) is drawn; no errors, no broken shader, no blank picture
//   phone     started by touch, walked with the left thumb, has an automatic test, paused, and found again after the page is reloaded
//   bad save  starts from a save that cannot be read, on a page that allows no helpers, and puts it aside
// --full also runs the checks each game lists in its game.json. Slower, and done before publishing.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync, exec } from 'child_process';
import { serve, browser } from './browser.mjs';
import { games, root } from './games.mjs';
import { pack } from './pack.mjs';

const args = process.argv.slice(2),
  take = (n, value) => {
    const i = args.indexOf(n);
    return i < 0 ? null : args.splice(i, value ? 2 : 1).at(-1);
  };
const full = take('--full'),
  pictures = take('--pictures', true),
  all = games(),
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'check-'));
const unknown = args.filter(a => a !== 'starter' && a !== 'new' && !all.some(g => g.name === a));
if (unknown.length) {
  console.error(`No such game: ${unknown.join(', ')}`);
  process.exit(1);
}
const wanted = n => !args.length || args.includes(n),
  faults = [],
  fault = (game, what) => {
    faults.push(game);
    console.log(`  FAULT ${game}: ${what}`);
  };
const WAIT = 120000,
  READY = () => !!window.game && document.getElementById('go')?.disabled === false;

async function open(b, url, name, { test, ...ctx }, before) {
  const c = await b.newContext(ctx),
    p = await c.newPage(),
    errors = [];
  c.setDefaultTimeout(WAIT);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => {
    if (m.type() === 'error' && !/ERR_|Failed to load resource|Creating a worker from/.test(m.text()))
      errors.push(m.text().replace(/\s+/g, ' ').slice(0, 400));
  });
  await c.route(
    u => u.hostname !== 'localhost' && /^http/.test(u.protocol),
    r => r.abort(),
  ); // fonts: a game has to start without them
  await p.addInitScript(test => {
    window.BASE_DETAIL = 128;
    if (test) window.BASE_TEST = true;
  }, test);
  if (before) await p.addInitScript(before);
  await p.goto(url);
  await Promise.race([
    p.waitForFunction(READY, null, { timeout: WAIT }),
    new Promise((_, no) => p.once('pageerror', () => setTimeout(no, 5000))),
  ]).catch(() => {
    throw Error(`never ready to play. ${errors[0] ?? ''}`);
  });
  return {
    p,
    c,
    errors,
    tell: what => {
      for (const e of new Set(errors)) fault(name, `${what}: ${e}`);
      errors.length = 0;
    },
  };
}

async function scenes(b, url, name) {
  const g = await open(b, url, name, { test: true, viewport: { width: 480, height: 270 } });
  const list = await g.p.evaluate(() =>
    (window.listed = game.bench?.scenes?.length ? game.bench.scenes : (game.scenes?.() ?? [])).map(
      s => s.name,
    ),
  );
  if (!list.length) list.push(null);
  for (const scene of list) {
    const r = await g.p
      .evaluate(async scene => {
        const g = game;
        g.shell.playing = true;
        document.getElementById('title').hidden = true;
        const go = async () => {
            const s = listed.find(s => s.name === scene);
            await s?.set();
            await g.ready?.(1.1);
            for (let i = 0; i < 8; i++) {
              s?.each?.(i / 60);
              g.update(1 / 60);
            }
            g.draw(true);
            return s;
          },
          s = g.bench ? await g.bench.fair(go) : await go();
        const v = g.canvas?.() ?? document.getElementById('view'),
          url = v.toDataURL('image/jpeg', 0.85),
          c = Object.assign(document.createElement('canvas'), { width: 96, height: 54 }).getContext('2d');
        c.drawImage(v, 0, 0, 96, 54);
        await s?.end?.();
        const d = c.getImageData(0, 0, 96, 54).data;
        let lo = 255,
          hi = 0;
        for (let i = 0; i < d.length; i += 4) {
          const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
          lo = Math.min(lo, l);
          hi = Math.max(hi, l);
        }
        const st = g.st ?? {},
          lost = ['x', 'y', 'z', 'yaw', 'pitch'].filter(k => k in st && !Number.isFinite(st[k]));
        return { url, spread: hi - lo, lost };
      }, scene)
      .catch(e => ({ broke: e.message.split('\n')[0] }));
    const at = scene ?? 'opening view';
    if (r.broke) fault(name, `${at}: ${r.broke}`);
    else {
      if (r.spread < 6) fault(name, `${at}: the picture is blank`);
      if (r.lost.length) fault(name, `${at}: ${r.lost.join(', ')} is not a number`);
    }
    if (pictures && r.url) {
      fs.mkdirSync(pictures, { recursive: true });
      fs.writeFileSync(
        path.join(pictures, `${name}-${at.toLowerCase().replace(/\W+/g, '-')}.jpg`),
        Buffer.from(r.url.split(',')[1], 'base64'),
      );
    }
    g.tell(at);
  }
  await g.c.close();
  return list.length;
}

// A helper gives its answer whichever way it had to be started.
async function helpers(b, url) {
  for (const [way, want] of [
    ['', 'file'],
    ['blob/', 'copy'],
    ['alone/', 'here'],
  ]) {
    const g = await open(b, url + way, 'starter', { viewport: { width: 200, height: 120 } });
    const how = await g.p.evaluate(async () => {
      const { Helper } = await import('base/helper.js'),
        { light } = await import('base/roomlight.js'),
        room = { lo: [-3, 0, -3], hi: [3, 3, 3], things: [], lamps: [{ at: [0, 2, 0], c: [1, 1, 1], r: 9 }] };
      return Promise.race([
        new Promise(done => {
          const h = new Helper(
            new URL('base/roomlight.js', document.baseURI),
            m => ({ id: m.id, r: light(m.room) }),
            a => done(a.r?.lit?.length ? h.how : 'empty'),
          );
          h.ask({ id: 1, room });
        }),
        new Promise(r => setTimeout(r, 20000, 'no answer')),
      ]);
    });
    if (how !== want) fault('starter', `helper, ${want}: ${how}`);
    g.tell(`helper, ${want}`);
    await g.c.close();
  }
}

async function phone(b, url, name, keeps) {
  const g = await open(b, url + 'blob/', name, {
      viewport: { width: 390, height: 300 },
      hasTouch: true,
      isMobile: true,
    }),
    { p } = g,
    spot = () =>
      p.evaluate(() => {
        const s = game.st;
        return [s.x, s.z, s.yaw, s.room];
      });
  await p.tap('#go');
  await p.waitForTimeout(500);
  if (!(await p.evaluate(() => game.shell.playing)))
    fault(name, 'phone: tapping the first button does not start it');
  const from = await spot(),
    touch = await g.c.newCDPSession(p),
    send = (type, x, y) =>
      touch.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
      });
  // Forward; if a wall is in the way, the other three directions.
  let moved = false;
  for (const [dx, dy] of [
    [0, -70],
    [0, 70],
    [-70, 0],
    [70, 0],
  ]) {
    await send('touchStart', 100, 200);
    await send('touchMove', 100 + dx, 200 + dy);
    await p.waitForTimeout(1500);
    await send('touchEnd');
    const at = await spot();
    if (
      at.some((v, i) => i !== 2 && (typeof v === 'number' ? Math.abs(v - from[i]) > 0.05 : v !== from[i]))
    ) {
      moved = true;
      break;
    }
  }
  if (!moved) fault(name, 'phone: the left thumb does not walk');
  if (keeps) await p.evaluate(keeps); // enough of a game that it is worth keeping
  if (!(await p.evaluate(() => game.tester?.stops().length > 0 && !!document.getElementById('test0'))))
    fault(name, 'phone: it has no automatic test, or the test goes nowhere');
  await p.evaluate(() => game.shell.pause());
  if (await p.evaluate(() => document.getElementById('menu').hidden))
    fault(name, 'phone: the pause menu does not open');
  const kept = await p.evaluate(() => localStorage.getItem(game.shell.id));
  if (!kept) fault(name, 'phone: nothing is saved');
  g.tell('phone');
  await p.reload();
  await p.waitForFunction(READY, null, { timeout: WAIT });
  if (!(await p.evaluate(() => !document.getElementById('again').hidden)))
    fault(name, 'phone: the save is not found again');
  g.tell('phone, second visit');
  const id = await p.evaluate(() => game.shell.id);
  await g.c.close();
  const bad = await open(
    b,
    url + 'alone/',
    name,
    { viewport: { width: 390, height: 300 } },
    `localStorage.setItem(${JSON.stringify(id)}, '{"x":')`,
  );
  bad.tell('bad save');
  if (
    !(await bad.p.evaluate(
      id =>
        localStorage.getItem(id + ' put aside') === '{"x":' && !document.getElementById('kept')?.hidden,
      id,
    ))
  )
    fault(name, 'bad save: it is not put aside, or nobody is told');
  await bad.c.close();
}

const jobs = [...all.map(g => ({ ...g, dir: g.name })), { name: 'starter', dir: 'base/starter' }].filter(g =>
  wanted(g.name),
);
const made = 'zz-new-game-check';
const b = await browser();
try {
  if (wanted('new')) {
    const r = spawnSync(
      'node',
      [path.join(root, 'base/tools/new-game.mjs'), made, `It's a "test" & <more>`],
      { encoding: 'utf8' },
    );
    if (r.status) fault('new', r.stderr.trim());
    else jobs.push({ name: 'new', dir: made });
  }
  const one = async g => {
    const t = Date.now(),
      out = path.join(tmp, g.name),
      missing = [];
    pack(g.dir, out);
    const s = await serve(out, missing);
    let n = 0;
    // What a game's server needs is not kept in the repository, so a fresh copy has to fetch it before its own checks can run.
    const server = path.join(root, g.dir, 'server');
    if (
      full &&
      fs.existsSync(path.join(server, 'package-lock.json')) &&
      !fs.existsSync(path.join(server, 'node_modules'))
    )
      await new Promise(done =>
        exec('npm ci --omit=dev --ignore-scripts --no-audit --no-fund', { cwd: server }, (e, o, r) => {
          if (e) fault(g.name, `its server's packages could not be fetched: ${r.trim().split('\n').at(-1)}`);
          done();
        }),
      );
    const own = full
      ? (g.checks ?? []).map(
          c => () =>
            new Promise(done =>
              exec(c, { cwd: root, maxBuffer: 1e8 }, (e, o, r) => {
                if (e) fault(g.name, `${c}\n${(o + r).trim().split('\n').slice(-12).join('\n')}`);
                done();
              }),
            ),
        )
      : [];
    try {
      n = await scenes(b, s.url, g.name);
      await phone(b, s.url, g.name, g.keeps);
      if (g.name === 'starter') await helpers(b, s.url);
    } catch (e) {
      fault(g.name, e.message.split('\n')[0]);
    }
    for (const m of new Set(missing)) fault(g.name, `asks for ${m}, which is not in the pack`);
    s.close();
    for (const f of own) await f();
    console.log(
      `${faults.includes(g.name) ? 'BROKEN' : 'fine  '} ${g.name.padEnd(12)} ${n} views${full ? `, ${own.length} checks of its own` : ''}, ${Math.round((Date.now() - t) / 1000)} s`,
    );
  };
  // Two at a time: more, and a page without a graphics card is too slow to answer a touch.
  await Promise.all(
    [0, 1].map(async () => {
      for (let g; (g = jobs.shift());) await one(g);
    }),
  );
} finally {
  await b.close();
  fs.rmSync(path.join(root, made), { recursive: true, force: true });
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(faults.length ? `${faults.length} faults. Do not publish.` : 'Every game works on this base.');
process.exitCode = faults.length ? 1 : 0;
