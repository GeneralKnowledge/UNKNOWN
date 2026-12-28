// Flies over the world, lands, uses the map as a finger would, and leaves in mid-air and comes back: node hinterland/tools/fly.mjs [only names matching this]
import { serve, browser } from '../../base/tools/browser.mjs';
import path from 'node:path';
const s = await serve(path.resolve(import.meta.dirname, '../..')),
  b = await browser(),
  context = () => b.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
const ready = p =>
  p.waitForFunction(() => window.game && document.getElementById('go')?.disabled === false, null, {
    timeout: 100000,
  });
const open = async () => {
  const p = await (await context()).newPage();
  p.on('pageerror', e => {
    console.log('PAGE', e.stack);
    process.exitCode = 1;
  });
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
    // Holds the stick and the buttons for so many frames and says how long the slowest took, without the drawing.
    window.hold = (n, want, held = '') => {
      const { hands } = game.shell,
        w = hands.want,
        h = hands.held,
        ms = [];
      hands.want = () => ({ x: 0, z: 0, jog: false, ...want });
      hands.held = (...a) => a.includes(held);
      for (let i = 0; i < n; i++) {
        const c = performance.now();
        frame(1 / 30);
        ms.push(performance.now() - c);
      }
      hands.want = w;
      hands.held = h;
      ms.sort((p, q) => p - q);
      return {
        middle: +ms[n >> 1].toFixed(1),
        slow: +ms[Math.floor(n * 0.98)].toFixed(1),
        worst: +ms.at(-1).toFixed(1),
      };
    };
    window.ok = () => {
      const { st, sample, water } = game,
        h = sample(st.x, st.z);
      return Number.isFinite(st.y) && st.y > h - 0.4 && st.y < h + 6 && !(water(st.x, st.z) > h + 0.9);
    };
  });
  await p.goto(s.url + 'hinterland/');
  await ready(p);
  await p.evaluate(() => {
    game.shell.play();
    game.quality.auto = false;
  });
  return p;
};
const paint = p =>
    p.evaluate(() => {
      const c = game.chart;
      let n = 0;
      do c.frame(30);
      while ((!c.done || c.more || c.goal) && n++ < 3000);
      return n < 3000;
    }),
  wait = p => p.waitForTimeout(1200);
const runs = [],
  run = (name, fn) => (!process.argv[2] || new RegExp(process.argv[2]).test(name)) && runs.push([name, fn]);
run('frames in the air', async p => {
  const o = {};
  o.foot = await p.evaluate(() => hold(200, { z: -1, jog: true }));
  for (const h of [60, 250, 1200, 6000])
    o[h] = await p.evaluate(h => {
      game.soar(-600, 2600, h, 2.2, -0.4);
      hold(20, {});
      return hold(200, { z: -1 });
    }, h);
  o.down = await p.evaluate(() => hold(260, {}, 'down'));
  o.low = await p.evaluate(() => Math.round(game.flight.lift));
  return [o.low < 30 && Object.values(o).every(q => !(q.worst > 250)), o];
});
run('going up', p =>
  p.evaluate(() => {
    game.soar(700, 1500, 40, 0, -0.4);
    const ms = hold(400, {}, 'up');
    return [game.flight.lift > 3000 && game.st.y <= 9001, { lift: Math.round(game.flight.lift), ...ms }];
  }),
);
const PLACES = [
  ['lake', 92, 2150],
  ['peaks', -1500, -900],
  ['peak', 1700, 300],
  ['river', 20, 400],
  ['town', 4500, 4300],
  ['forest', -3000, 5000],
  ['old desert', 6000, -2000],
  ['far away', -41000, 27000],
];
for (const part of [PLACES.slice(0, 4), PLACES.slice(4)])
  run('landing by ' + part.map(q => q[0]).join(', '), p =>
    p.evaluate(part => {
      const bad = [];
      for (const [n, x, z] of part) {
        game.soar(x, z, 300, 0, -0.5);
        game.st.x = x;
        game.st.z = z;
        hold(3, {});
        game.visit({ ...game.foothold(x, z), yaw: 0, pitch: 0 });
        hold(20, {});
        if (!ok() || game.flight.on) bad.push(n, Math.round(game.st.x), Math.round(game.st.z));
      }
      return [!bad.length, bad];
    }, part),
  );
run('buttons and map', async p => {
  const out = [],
    see = (n, v) => out.push(v ? '' : n);
  await p.locator('#map').tap();
  see('opens', await p.evaluate(() => game.shell.paused && !game.chart.el.hidden));
  see('paints', await paint(p));
  const at = await p.evaluate(() => {
    const c = game.chart;
    c.goal = null;
    Object.assign(c.at, { x: 1500, z: 3800 });
    c.s = 8;
    c.dirty = true;
    let n = 0;
    do c.frame(30);
    while ((!c.done || c.more) && n++ < 3000);
    const q = c.shown.find(
      q => q.mark === 'town' && Math.abs(q.x - c.at.x) < 1100 && Math.abs(q.z - c.at.z) < 1500,
    );
    return {
      name: q.name,
      X: innerWidth / 2 + (q.x - c.at.x) / c.s,
      Y: innerHeight / 2 + (q.z - c.at.z) / c.s,
      x: q.x,
      z: q.z,
    };
  });
  await p.touchscreen.tap(at.X, at.Y);
  await p.waitForTimeout(400);
  see(
    'card ' + at.name,
    await p.evaluate(n => !game.chart.card.hidden && game.chart.name.textContent === n, at.name),
  );
  await p.screenshot({ path: '/tmp/fly-card.png', timeout: 60000 });
  await p.getByRole('button', { name: 'Fly over it' }).tap();
  await wait(p);
  see(
    'flies there',
    await p.evaluate(a => {
      hold(5, {});
      return game.flight.on && game.shell.playing && Math.hypot(game.st.x - a.x, game.st.z - a.z) < 900;
    }, at),
  );
  await p.locator('#land').tap();
  await wait(p);
  see(
    'lands',
    await p.evaluate(() => {
      hold(20, {});
      return !game.flight.on && ok();
    }),
  );
  await p.locator('#map').tap();
  await p.evaluate(() => {
    const c = game.chart;
    c.goal = null;
    c.frame(30);
  });
  await p.touchscreen.tap(at.X, at.Y);
  await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'Go there' }).tap();
  await wait(p);
  see(
    'goes there',
    await p.evaluate(a => {
      hold(20, {});
      return !game.flight.on && ok() && Math.hypot(game.st.x - a.x, game.st.z - a.z) < 120;
    }, at),
  );
  await p.locator('#map').tap();
  await p.getByRole('button', { name: 'Close the map' }).tap();
  see('closes', await p.evaluate(() => game.shell.playing && game.chart.el.hidden && !game.chart.running));
  await p.keyboard.press('KeyM');
  see('M opens', await p.evaluate(() => !game.chart.el.hidden));
  await p.keyboard.press('KeyM');
  see('M closes', await p.evaluate(() => game.chart.el.hidden && game.shell.playing));
  await p.keyboard.press('KeyG');
  await wait(p);
  see('G flies', await p.evaluate(() => game.flight.on));
  const f = out.filter(Boolean);
  return [!f.length, f];
});
run('leaving in mid-air', async p => {
  await p.evaluate(() => {
    game.st.played = 60;
    game.soar(92, 2150, 700, 0, -0.5);
    hold(5, {});
    game.shell.save();
  });
  await p.reload();
  await ready(p);
  return p.evaluate(() => {
    game.shell.play();
    hold(10, {});
    return [
      ok() && !game.flight.on && Math.hypot(game.st.x - 92, game.st.z - 2150) < 2500,
      [Math.round(game.st.x), Math.round(game.st.z)],
    ];
  });
});
const next = async () => {
  for (let r; (r = runs.shift());) {
    const p = await open();
    try {
      const [good, more] = await r[1](p);
      console.log(good ? 'ok  ' : 'FAIL', r[0], JSON.stringify(more));
      if (!good) process.exitCode = 1;
    } catch (e) {
      console.log('FAIL', r[0], e.message.slice(0, 500));
      process.exitCode = 1;
    }
    await p.context().close();
  }
};
await Promise.all([next(), next(), next()]);
await b.close();
s.close();
