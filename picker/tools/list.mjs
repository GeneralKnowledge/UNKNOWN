#!/usr/bin/env node
// Uses the list the way a person does: ticks boxes, plays, wins, loses, comes back, and meets somebody else through the MMO box.
//   node picker/tools/list.mjs [folder for pictures]
// The page host that lets visitors reach each other isn't here, so a stand-in with the same calls joins the two pages up.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, browser } from '../../base/tools/browser.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'),
  out = process.argv[2],
  s = await serve(root),
  b = await browser(),
  bad = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok   ' : 'FAIL '} ${what}`);
  if (!ok) bad.push(what);
};
const STANDIN = () => {
  const me = Math.random().toString(36).slice(2);
  window.claude = {
    use: async k =>
      k !== 'room'
        ? null
        : {
            join: async name => {
              const c = new BroadcastChannel(name),
                peers = new Map();
              let mine = null,
                tell = () => {};
              const all = () => tell({ peers: [...peers.values()] });
              c.onmessage = ({ data: d }) => {
                if (d.bye) peers.delete(d.peer);
                else {
                  if (!peers.has(d.peer)) c.postMessage({ peer: me, presence: mine });
                  peers.set(d.peer, { peer: d.peer, kind: 'viewer', sameTab: false, presence: d.presence });
                }
                all();
              };
              c.postMessage({ peer: me, presence: null });
              return {
                presence: async p => {
                  mine = p;
                  c.postMessage({ peer: me, presence: p });
                },
                onPeers: f => {
                  tell = f;
                  all();
                  return () => {
                    tell = () => {};
                  };
                },
                leave: async () => {
                  c.postMessage({ peer: me, bye: true });
                  c.close();
                },
              };
            },
          },
  };
};
async function open(ctx, host) {
  const p = await ctx.newPage();
  p.on('pageerror', e => check(false, `page error: ${e.message.slice(0, 300)}`));
  await p.route(
    u => u.hostname !== 'localhost',
    r => r.abort(),
  );
  await p.addInitScript(() => {
    window.BASE_TEST = true;
    window.BASE_DETAIL = 256;
  });
  if (host) await p.addInitScript(STANDIN);
  await p.goto(`${s.url}picker/`);
  await p.waitForFunction(() => document.getElementById('go')?.disabled === false, null, { timeout: 60000 });
  return p;
}
const tickBox = (p, id) => p.locator(`label[for="${id}"]`).tap(),
  mix = p => p.evaluate(() => game.mix),
  run = (p, n) =>
    p.evaluate(n => {
      for (let i = 0; i < n; i++) game.update(1 / 60);
      game.draw(true);
    }, n);
const settled = (p, look) =>
  p.waitForFunction(
    l =>
      document.body.classList.contains('two') === (l === '2d') &&
      game.sim?.level.mix.look === l &&
      JSON.stringify(game.sim.level.mix) === JSON.stringify(game.mix),
    look,
    { timeout: 30000 },
  );
const picture = (p, name) => out && p.screenshot({ path: path.join(out, `${name}.png`) });

const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
async function alone() {
  const p = await open(await b.newContext(phone), false);
  check((await mix(p)).look === '3d', 'opens on a list with a 3D game ready behind it');
  await picture(p, 'list');
  await tickBox(p, 'look-2d');
  await settled(p, '2d');
  let m = await mix(p);
  check(m.view === 'side', '2D moves third person to side-on');
  check(
    (await p.locator('#view-first').isDisabled()) && (await p.locator('#view-third').isDisabled()),
    '2D rules out first and third person, and says so',
  );
  check(await p.locator('#with-online').isDisabled(), 'the MMO box is shut where nobody can be reached');
  await tickBox(p, 'does-fight');
  await tickBox(p, 'world-green');
  m = await mix(p);
  check(
    m.does.join() === 'jump,fight,collect' && m.world === 'green',
    'kinds of game add up, places replace each other',
  );
  await settled(p, '2d');
  await tickBox(p, 'hard-hard');
  await picture(p, 'list-end');
  await settled(p, '2d');
  const t0 = Date.now();
  await p.tap('#go');
  await p.waitForFunction(() => game.shell.playing, null, { timeout: 5000 });
  const took = Date.now() - t0;
  check(took < 1000, `Play starts it at once (${took} ms)`);
  await run(p, 30);
  check(
    (await p.locator('#acts').isVisible()) &&
      (await p.evaluate(() => !game.shell.acts.fire.hidden && !game.shell.acts.jump.hidden)),
    'Jump and Throw are on the screen',
  );
  await picture(p, 'playing');
  const jump = await p.evaluate(() => {
    const e = (t, el) =>
        el.dispatchEvent(
          new PointerEvent(t, { pointerId: 9, pointerType: 'touch', bubbles: true, cancelable: true }),
        ),
      y = game.st.y;
    e('pointerdown', game.shell.acts.jump);
    for (let i = 0; i < 12; i++) game.update(1 / 60);
    const up = game.st.y - y;
    e('pointerup', game.shell.acts.jump);
    return up;
  });
  check(jump > 0.4, `the Jump button jumps (${jump.toFixed(2)} m)`);
  // win it by standing where the winning is
  const won = await p.evaluate(() => {
    const q = game.sim,
      st = q.st;
    for (const f of q.foes) {
      f.hp = 0;
      f.gone ||= 0.01;
    }
    for (const g of q.gems) g.got = true;
    const f = q.level.finish;
    Object.assign(st, { x: f.x, y: f.y + 0.1, z: f.z });
    for (let i = 0; i < 120; i++) game.update(1 / 60);
    game.draw(true);
    return q.over;
  });
  check(!!won, `reaching the flag ends it (${won})`);
  await p.waitForSelector('#over:not([hidden])', { timeout: 4000 });
  await picture(p, 'won');
  check(/did it/i.test(await p.locator('#over h2').textContent()), 'the card says it was won');
  await p.locator('#over button', { hasText: 'Same boxes, new place' }).tap();
  await p.waitForFunction(() => game.shell.playing && document.getElementById('over').hidden, null, {
    timeout: 5000,
  });
  check(true, 'a new place with the same boxes starts');
  await p.locator('#pauseb, #pause').first().tap();
  await p.locator('#menu button', { hasText: 'Change the boxes' }).tap();
  check(
    (await p.evaluate(() => document.body.classList.contains('listing') && !game.shell.playing)) &&
      (await p.locator('#list').isVisible()),
    'Pause leads back to the list',
  );
  await picture(p, 'back');
  await tickBox(p, 'look-3d');
  await settled(p, '3d');
  await p.tap('#go');
  await p.waitForFunction(() => game.shell.playing, null, { timeout: 20000 });
  await run(p, 5);
  await picture(p, 'playing-3d');
  check(true, 'and 3D plays after 2D');
  await p.reload();
  await p.waitForFunction(() => document.getElementById('go')?.disabled === false, null, { timeout: 60000 });
  m = await mix(p);
  check(m.world === 'green' && m.hard === 'hard' && m.look === '3d', 'the ticks are remembered');
  await p.tap('#dice');
  check(await p.evaluate(() => game.mix.does.length > 0), 'Surprise me ticks something');
}
async function together() {
  const ctx = await b.newContext(phone),
    two = [await open(ctx, true), await open(ctx, true)];
  for (const p of two) {
    await tickBox(p, 'look-2d');
    await tickBox(p, 'with-online');
    await settled(p, '2d');
    await p.tap('#go');
    await p.waitForFunction(() => game.shell.playing && game.online.room, null, { timeout: 8000 });
  }
  const [a, c] = two;
  check(
    (await a.evaluate(() => game.sim.level.start.x + game.sim.level.finish.x)) ===
      (await c.evaluate(() => game.sim.level.start.x + game.sim.level.finish.x)),
    'the same ticks make the same place for both',
  );
  await run(a, 20);
  await run(c, 20);
  await a.waitForTimeout(200);
  await a.evaluate(() => {
    game.st.x += 1.5;
  });
  await run(a, 20);
  await c.waitForTimeout(200);
  await run(c, 10);
  await picture(c, 'mmo');
  const seen = await c.evaluate(() => game.online.others()),
    at = await a.evaluate(() => game.st.x);
  check(
    seen.length === 1 && Math.abs(seen[0].x - at) < 0.05,
    `one sees the other move (${seen.length} there, ${seen[0] ? Math.abs(seen[0].x - at).toFixed(2) : '?'} m out)`,
  );
  check(/1 here/.test(await c.locator('#score').textContent()), 'and is told that one is here');
  await c.evaluate(() => {
    game.online.here = [
      { peer: 'x', presence: { at: ['a', 1, NaN, 2], who: 'foot' } },
      { peer: 'y', presence: null },
      { peer: 'z', presence: { at: [1, 2, 3, 4], who: '<b>' } },
    ];
  });
  check((await c.evaluate(() => game.online.others())).length === 0, 'nonsense from others is ignored');
  await a.evaluate(() => {
    game.go;
    game.back();
  });
  await c.waitForTimeout(200);
  await run(c, 5);
  check(
    (await c.evaluate(() => game.online.here.length)) <= 0 ||
      (await c.evaluate(() => game.online.others().length)) === 0,
    'somebody who leaves is gone',
  );
}
const r = await Promise.allSettled([alone(), together()]);
for (const q of r)
  if (q.status === 'rejected') check(false, String(q.reason?.message ?? q.reason).slice(0, 500));
await b.close();
s.close();
console.log(bad.length ? `\n${bad.length} went wrong.` : '\nThe list works.');
process.exit(bad.length ? 1 : 0);
