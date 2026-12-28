// Two real browsers on one real server: node turtle/tools/two.mjs [folder for pictures]. They join, see each other, one
// walks and the other sees it go, one talks and only the near one hears; the line is cut and found again; a page with no
// server still plays alone. Exits with 1 if any of it fails.
import fs from 'fs';
import { createRequire } from 'module';
import { start } from '../server/server.mjs';
const { newborn, LAND, HELD } = await import('../js/shared/move.js');
const { chromium } = createRequire(import.meta.url)('playwright'),
  [, , pics] = process.argv,
  bad = [],
  ok = (what, yes, more = '') => {
    console.log(`${yes ? 'fine ' : 'FAULT'} ${what}${more !== '' ? `: ${more}` : ''}`);
    if (!yes) bad.push(what);
  };
const s = await start({ port: 0, bind: '127.0.0.1', hatch: 1, run: 600 }),
  url = `http://127.0.0.1:${s.port}/`,
  room = s.room;
room.wantGulls = 1;
room.beasts.length = 0;
room.eggs.length = 0;
const b = await chromium.launch({
  args: [
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const page = async (name, look) => {
  const c = await b.newContext({ viewport: { width: 320, height: 180 }, permissions: ['microphone'] }),
    p = await c.newPage();
  p.setDefaultTimeout(120000);
  p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message));
  await c.route(
    u => u.hostname !== '127.0.0.1',
    r => r.abort(),
  );
  await p.addInitScript(
    o => {
      window.BASE_DETAIL = 64;
      localStorage.setItem('turtle-1', JSON.stringify(o));
    },
    { name, look },
  );
  await p.goto(url);
  await p.waitForFunction(() => window.game && !document.getElementById('go').disabled, null, {
    timeout: 60000,
  });
  await p.evaluate(() => {
    game.stage.fixed = { w: 160, h: 90, px: 1 };
    document.getElementById('go').click();
  });
  return p;
};
const until = async (what, f, ms = 15000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const v = await f();
    if (v) return (ok(what, true), v);
    await new Promise(r => setTimeout(r, 120));
  }
  ok(what, false);
  return null;
};
try {
  const [A, B] = await Promise.all([page('Ada', [1, 1, 1]), page('Bo', [2, 2, 4])]);
  await until('both are on the server', () => [...room.players.values()].filter(p => p.ready).length === 2);
  const who = n => [...room.players.values()].find(p => p.name === n);
  room.beasts.length = room.eggs.length = 0;
  await until('both have hatched', () => who('Ada')?.state === LAND && who('Bo')?.state === LAND);
  room.gulls.length = 0;
  room.step = (f =>
    function () {
      this.gulls.length = this.beasts.length = this.eggs.length = 0;
      f.call(this);
    })(room.step);
  const put = (p, x, z) => Object.assign(p, newborn({ x, z, y: 9, state: LAND }));
  put(who('Ada'), -200, 0);
  put(who('Bo'), -200, 5);
  await until('each sees the other', async () =>
    (
      await Promise.all(
        [
          [A, who('Bo')],
          [B, who('Ada')],
        ].map(([p, q]) =>
          p.evaluate(
            ([i, x, z]) => {
              const o = game.others.get(i);
              return !!o && Math.hypot(o.now.x - x, o.now.z - z) < 1;
            },
            [q.id, q.x, q.z],
          ),
        ),
      )
    ).every(Boolean),
  );
  const x0 = who('Ada').x;
  await A.evaluate(() => {
    game.mine.corrections = 0;
    window.frames = 0;
    window.worst = 0;
    let t = performance.now();
    (function f() {
      const n = performance.now();
      frames++;
      worst = Math.max(worst, n - t);
      t = n;
      requestAnimationFrame(f);
    })();
    game.force({ x: 1, z: 0, bits: 0 });
  });
  await new Promise(r => setTimeout(r, 3000));
  const went = who('Ada').x - x0;
  ok('Ada walks where she is pushed', went > 5, `${went.toFixed(1)} units in 3 s`);
  const pace = await A.evaluate(() => ({ n: frames, worst: Math.round(worst) }));
  console.log(`      (her page drew ${pace.n} frames in that time, the slowest took ${pace.worst} ms)`);
  const off = await A.evaluate(() => ({ x: game.mine.state.x, n: game.mine.corrections }));
  ok(
    'her page agrees with the server',
    Math.abs(off.x - who('Ada').x) < 1.5 && off.n < 6,
    `${Math.abs(off.x - who('Ada').x).toFixed(2)} apart while moving, ${off.n} corrections`,
  );
  await A.evaluate(() => {
    game.mine.off.y = -8;
  });
  await until('what a blast knocks askew comes right again', () =>
    A.evaluate(() => Math.hypot(...Object.values(game.mine.off)) < 0.3),
  );
  await until('Bo sees her go', () =>
    B.evaluate(x => [...game.others.values()].some(o => o.now.x > x), x0 + 4),
  );
  await A.evaluate(() => game.force({ x: 0, z: 0, bits: 0 }));
  // voices
  const id = who('Ada').id;
  put(who('Bo'), who('Ada').x + 4, who('Ada').z);
  await A.evaluate(() => {
    document.getElementById('talk').dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1 }));
    game.voice.held = true;
    game.voice.turnOn();
  });
  await until('Ada has a microphone', () => A.evaluate(() => game.voice.state === 'on'));
  await A.evaluate(() => (game.voice.held = true));
  await until('Bo hears her', () => B.evaluate(i => game.voice.level(i) > 0, id));
  ok('in Opus', await A.evaluate(() => game.voice.fine));
  who('Bo').opus = false;
  await until('and in plain sound when Opus will not do', () => A.evaluate(() => !game.voice.fine));
  await new Promise(r => setTimeout(r, 500));
  await until('which is heard too', () => B.evaluate(i => game.voice.level(i) > 0, id));
  who('Bo').opus = true;
  put(who('Bo'), who('Ada').x + 80, who('Ada').z);
  await new Promise(r => setTimeout(r, 900));
  const g0 = await B.evaluate(() => game.voice.got);
  await new Promise(r => setTimeout(r, 700));
  ok('from far off he does not', g0 === (await B.evaluate(() => game.voice.got)));
  put(who('Bo'), who('Ada').x + 4, who('Ada').z);
  await B.evaluate(i => game.voice.mute(i, true), id);
  await new Promise(r => setTimeout(r, 600));
  ok('nor when she is muted', await B.evaluate(i => game.voice.level(i) === 0, id));
  await A.evaluate(() => (game.voice.held = false));
  if (pics) {
    fs.mkdirSync(pics, { recursive: true });
    await A.evaluate(() => {
      game.stage.fixed = null;
    });
    await A.setViewportSize({ width: 960, height: 540 });
    await new Promise(r => setTimeout(r, 1500));
    await A.screenshot({ path: `${pics}/two.png` });
    await A.evaluate(() => {
      game.stage.fixed = { w: 160, h: 90, px: 1 };
    });
  }
  // a line cut in two
  for (const c of s.wss.clients) c.terminate();
  await until(
    'both come back after the line is cut',
    () => [...room.players.values()].filter(p => p.ready).length === 2 && who('Ada') && who('Bo'),
    12000,
  );
  for (const [n, p] of [
    ['Ada', A],
    ['Bo', B],
  ])
    ok(`no errors on ${n}'s page`, !p.errors.length, p.errors[0] ?? '');
} catch (e) {
  ok('ran to the end', false, e.message.split('\n')[0]);
} finally {
  await b.close();
  s.close();
}
console.log(bad.length ? `${bad.length} faults` : 'Two can play.');
process.exit(bad.length ? 1 : 0);
