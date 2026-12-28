// Two real browsers on one real server: node hinterland/tools/friends.mjs [walk|sky|admin|rooms|cave|line, or all] [folder for pictures]. The one who looks after it and a friend
// join, see each other walk, strike and rest, share the hour and the weather; going to them, bringing them, looking round unseen; what a
// friend may not do; a cut line; a stranger. Needs npm install in hinterland/server. Exits with 1 if any of it fails.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { start } from '../server/server.mjs';
import { DAY } from '../server/room.mjs';
import { browser } from '../../base/tools/browser.mjs';
const [, , part = 'all', pics] = process.argv,
  on = p => part === 'all' || part === p,
  bad = [],
  ok = (what, yes, more = '') => {
    console.log(`${yes ? 'fine ' : 'FAULT'} ${what}${more !== '' ? `: ${more}` : ''}`);
    if (!yes) bad.push(what);
  },
  rest = ms => new Promise(r => setTimeout(r, ms));
const admin = 'the-one-who-looks-after-it',
  friend = 'only-a-friend-of-theirs',
  kept = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'friends-')), 'kept.json'),
  s = await start({ port: 0, admin, friend, kept }),
  url = `http://127.0.0.1:${s.port}/`,
  { room } = s,
  b = await browser();
ok(
  'a day is as long on the server',
  fs.readFileSync(new URL('../js/peoples.js', import.meta.url), 'utf8').includes(`DAY = ${DAY};`),
);
const open = async key => {
  const c = await b.newContext({ viewport: { width: 320, height: 180 } }),
    p = await c.newPage();
  p.setDefaultTimeout(120000);
  p.errors = [];
  p.on('pageerror', e => {
    p.errors.push(e.stack);
    console.log('PAGE', e.stack);
  });
  await c.route(
    u => u.hostname !== '127.0.0.1',
    r => r.abort(),
  );
  await p.addInitScript(() => {
    window.BASE_DETAIL = 64;
    HTMLCanvasElement.prototype.requestPointerLock = undefined;
  });
  await p.goto(url + (key ? '#k=' + key : ''));
  await p.waitForFunction(() => window.game && document.getElementById('go')?.disabled === false);
  await p.evaluate(() => {
    game.stage.fixed = { w: 160, h: 90, px: 1 };
    game.quality.auto = false;
    game.quality.use('low');
  });
  return p;
};
const until = async (what, f, ms = 15000) => {
  const t = Date.now();
  let v;
  while (Date.now() - t < ms) {
    v = await f();
    if (v) {
      ok(what, true, v === true ? '' : JSON.stringify(v));
      return v;
    }
    await rest(200);
  }
  ok(
    what,
    false,
    JSON.stringify(
      await Promise.all(
        [A, B].map(p =>
          p.evaluate(() => ({
            n: game.stage.frame,
            room: game.friends.all.size && [...game.friends.all.values()][0].at,
            mine: [game.st.x, game.st.y, game.st.z],
            figures: game.friends.figures.map(f => [f.p?.name, f.seen, f.room !== null]),
          })),
        ),
      ).catch(e => e.message),
    ),
  );
  return null;
};
const who = n => [...room.here.values()].find(p => p.name === n),
  other = p =>
    p.evaluate(() => {
      const f = [...game.friends.all.values()][0];
      return (
        f && {
          name: f.name,
          x: f.now?.x,
          y: f.now?.y,
          z: f.now?.z,
          d: f.d,
          sword: f.sword,
          bits: f.bits,
          seen: game.friends.figures.some(g => g.p === f && g.seen),
        }
      );
    }),
  me = p =>
    p.evaluate(() => ({
      x: game.st.x,
      y: game.st.y,
      z: game.st.z,
      T: game.st.T,
      seed: game.st.seed,
      sky: game.skies.kind,
      T0: game.friends.world?.T,
    })),
  near = (a, b, r) => Math.hypot(a.x - b.x, a.z - b.z) < r;
const go = async (p, name) => {
    await p.fill('#who input', name);
    await p.click('#go');
  },
  push = (p, z) =>
    p.evaluate(z => {
      game.shell.hands.want = () => ({ x: 0, z, jog: false });
    }, z);
let A, B;
try {
  A = await open(admin);
  B = await open(friend);
  ok('the key is taken off the address', !(await A.evaluate(() => location.href)).includes('#'));
  await go(A, 'Ada');
  await until('the first is walking', () => who('Ada')?.in);
  await A.evaluate(() => {
    const g = game;
    g.visit({ x: g.st.x + 300, z: g.st.z + 60, yaw: 1, pitch: 0 });
  });
  await rest(3000);
  await go(B, 'Bo');
  await until('the second starts beside the first', async () => {
    const [a, c] = [await me(A), await me(B)];
    return who('Bo')?.in && near(a, c, 6);
  });
  for (const [n, p] of [
    ['Ada', A],
    ['Bo', B],
  ])
    await until(`${n} sees the other`, async () => {
      const o = await other(p);
      return o?.seen && o;
    });
  {
    const [a, c] = [await me(A), await me(B)];
    ok(
      'one world',
      a.seed === c.seed && a.seed === room.world.seed && Math.abs(a.T - c.T) < 0.002,
      `seed ${a.seed}, ${Math.abs(a.T - c.T).toFixed(5)} days apart`,
    );
  }
  if (on('walk')) {
    const a0 = await me(A);
    await push(A, -1);
    await until('Ada walks', async () => !near(a0, await me(A), 3), 60000);
    await push(A, 0);
    await rest(1500);
    const a1 = await me(A);
    await until('Bo sees Ada go', async () => {
      const o = await other(B);
      return near(a0, a1, 2)
        ? false
        : near(o, a1, 1.5) &&
            Math.abs(o.y - a1.y) < 0.6 &&
            `${Math.hypot(a1.x - a0.x, a1.z - a0.z).toFixed(1)} m`;
    });
    await A.evaluate(() => game.fight.strike());
    await until('and strike', () => B.evaluate(() => game.friends.figures[0].arm.t < 3));
    await A.evaluate(() => {
      game.st.sword = 1;
    });
    await until('and what is in her hand', async () => (await other(B)).sword === 1);
    if (pics) {
      fs.mkdirSync(pics, { recursive: true });
      await A.evaluate(() => {
        game.visit();
        game.shell.pause();
      });
      const q = await me(A);
      await B.evaluate(({ x, z }) => {
        game.st.sword = 1;
        const a = 0.85;
        game.visit({
          x: x - Math.sin(a) * 2.6 + Math.cos(a) * 1.5,
          z: z - Math.cos(a) * 2.6 - Math.sin(a) * 1.5,
          yaw: a + 2.4,
          pitch: 0,
        });
      }, q);
      await rest(3000);
      await A.evaluate(() => {
        game.shell.play();
        game.st.back = 4.5;
        game.quality.use('high');
        game.stage.fixed = null;
      });
      await A.setViewportSize({ width: 960, height: 540 });
      await rest(12000);
      await A.screenshot({ path: `${pics}/two.png`, timeout: 120000 });
      await A.evaluate(() => {
        game.stage.fixed = { w: 160, h: 90, px: 1 };
        game.shell.pause();
        document.getElementById('menu').scrollTop = 0;
      });
      await A.screenshot({ path: `${pics}/menu.png`, timeout: 120000 });
    }
  }
  if (on('sky')) {
    await A.evaluate(() => {
      game.shell.pause();
    });
    await until('that she has paused', async () => (await other(B)).bits & 16 && true);
    const t0 = room.world.T;
    await A.evaluate(() => {
      [...document.querySelectorAll('#extras button')].find(b => b.textContent === 'Sunset').click();
    });
    await until(
      "the hour Ada sets is everybody's",
      async () => {
        const c = await me(B);
        return (
          room.world.T > t0 + 0.2 && Math.abs(c.T - room.world.T) < 0.01 && Math.abs((c.T % 1) - 0.605) < 0.02
        );
      },
      60000,
    );
    await A.evaluate(() => {
      [...document.querySelectorAll('#extras button')].find(b => b.textContent === 'Thunderstorm').click();
    });
    await until('and the weather', async () => room.world.sky === 'storm' && (await me(B)).sky === 'storm');
    ok(
      'Bo has no buttons for either',
      await B.evaluate(() =>
        [...document.querySelectorAll('#extras > *')]
          .filter(e => /^(The hour|The weather|Go away)/.test(e.textContent))
          .every(e => e.hidden),
      ),
    );
    {
      const T = room.world.T;
      await B.evaluate(() => {
        game.friends.link.send({ t: 'world', T: game.st.T + 9, sky: 'clear' });
        game.friends.link.send({ t: 'bring', id: [...game.friends.all.keys()][0] });
        game.st.T += 3;
      });
      await rest(1500);
      ok(
        'nor can he do it another way',
        room.world.T < T + 0.1 &&
          room.world.sky === 'storm' &&
          Math.abs((await me(B)).T - room.world.T) < 0.02,
      );
    }
    for (const p of [A, B])
      p.evaluate(() => {
        game.shell.hands.held;
        Object.defineProperty(game.shell.hands, 'resting', {
          get: () => window.sit ?? false,
          set() {},
          configurable: true,
        });
      });
    await A.evaluate(() => {
      window.sit = true;
    });
    await until(
      'Ada rests alone and time does not hurry',
      async () => (await other(B)).bits & 1 && room.world.rate === 1,
    );
    await B.evaluate(() => {
      window.sit = true;
    });
    await until('both rest and it does', () => room.world.rate === 70);
    for (const p of [A, B])
      await p.evaluate(() => {
        window.sit = false;
      });
    await until('until one gets up', () => room.world.rate === 1);
  }
  // the one who looks after it
  const goto = n =>
    A.evaluate(n => {
      game.shell.pause();
      [...document.querySelectorAll('#friends button')].find(b => b.textContent.startsWith(n)).click();
    }, n);
  if (on('admin')) {
    const far = { x: 4500, z: 4300 };
    await B.evaluate(f => game.visit({ ...game.foothold(f.x, f.z), yaw: 0, pitch: 0 }), far);
    await until('Ada is told Bo is far off', async () => (await other(A)).d > 1500 && !(await other(A)).seen);
    await until('the button is there', () =>
      A.evaluate(
        () => !document.getElementById('togo').hidden && document.getElementById('togo').textContent,
      ),
    );
    const c0 = Date.now();
    await goto('Go to');
    await until(
      'she goes to him',
      async () =>
        near(await me(A), await me(B), 6) &&
        (await other(A)).seen &&
        `${((Date.now() - c0) / 1000).toFixed(1)} s here`,
    );
    await A.evaluate(() => game.visit({ ...game.foothold(-3000, 5000), yaw: 0, pitch: 0 }));
    await rest(1500);
    await goto('Bring');
    await until('she brings him to her', async () => {
      const [a, c] = [await me(A), await me(B)];
      return near(a, c, 6) && Math.abs(a.x + 3000) < 200;
    });
    await goto('Nobody sees');
    await until('nobody sees her', () =>
      B.evaluate(() => game.friends.all.size === 0 && !game.friends.figures.some(f => f.seen)),
    );
    await until('while she sees him', async () => (await other(A))?.seen);
    await goto('Nobody sees');
    await until('and she is back', async () => (await other(B))?.seen);
  }
  if (on('rooms')) {
    // up a wall, in the air, and in a room away from the world
    await B.evaluate(() => {
      const l = game.places.flatMap(p => p.list),
        [, f] = l.find(q => q[0].includes('gate'));
      game.visit(f());
    });
    await rest(2500);
    await goto('Go to');
    await until('up on the gate', async () => {
      const [a, c] = [await me(A), await me(B)];
      return near(a, c, 5) && Math.abs(a.y - c.y) < 1.5;
    });
    await B.evaluate(() => {
      const l = game.places.flatMap(p => p.list),
        [, f] = l.find(q => q[0].includes('what is inside'));
      game.visit(f());
    });
    await until('he goes into a room, and is not drawn outside', async () => {
      const o = await other(A);
      return (
        !o.seen &&
        o.bits >= 0 &&
        (await A.evaluate(() => [...game.friends.all.values()][0].at[7] === 'valley'))
      );
    });
    await A.evaluate(() => {
      const l = game.places.flatMap(p => p.list),
        [, f] = l.find(q => q[0].includes('what is inside'));
      game.visit(f());
    });
    await until('there they see each other', async () => (await other(A)).seen && (await other(B)).seen);
    await B.evaluate(() => game.visit());
    await until('and he is gone from it', async () => !(await other(A)).seen);
    await A.evaluate(() => game.visit());
    await B.evaluate(() => game.soar(game.st.x, game.st.z, 300));
    await until('in the air he is only a name', async () => {
      const o = await other(A);
      return o.bits & 4 && !o.seen;
    });
    await goto('Go to');
    await until('she can go there too', () => A.evaluate(() => game.flight.on && game.flight.lift > 100));
    for (const p of [A, B]) await p.evaluate(() => game.visit());
  }
  if (on('cave')) {
    // down in the hill: not the valley's room, though both hold somebody; kneeling there together doesn't hurry the hour, and the robe is seen
    const stop = (p, n) =>
        p.evaluate(n => {
          const [, f] = game.places.flatMap(q => q.list).find(q => q[0].includes(n));
          game.visit(f());
          game.st.hp = 1;
        }, n),
      rest = on =>
        Promise.all(
          [A, B].map(p =>
            p.evaluate(on => {
              Object.defineProperty(game.shell.hands, 'resting', {
                get: () => on,
                set() {},
                configurable: true,
              });
            }, on),
          ),
        );
    for (const p of [A, B])
      await p.evaluate(() => {
        game.st.cult = true;
      });
    await stop(B, 'Secret: the way down');
    await until(
      'he goes down into the hill',
      async () =>
        String(await A.evaluate(() => [...game.friends.all.values()][0].at[7])).startsWith('den ') &&
        !(await other(A)).seen,
    );
    await stop(A, 'what is inside');
    await until(
      "from the valley's room he is not seen",
      async () =>
        (await A.evaluate(() => !!game.vale.rooms.now && !game.cult.here)) && !(await other(A)).seen,
    );
    await stop(A, 'Secret: the way down');
    await until('down there they see each other', async () => (await other(A)).seen && (await other(B)).seen);
    ok(
      'on the same floor',
      Math.abs((await other(A)).y - (await me(B)).y) < 0.6,
      `${((await other(A)).y - (await me(B)).y).toFixed(2)} m`,
    );
    await until('in the robe', () =>
      A.evaluate(() => {
        const c = game.friends.figures.find(f => f.p).one.outside.uniforms.uCloth.value,
          r = game.cult.robe;
        return Math.abs(c.x - r.r) + Math.abs(c.y - r.g) + Math.abs(c.z - r.b) < 1e-6;
      }),
    );
    for (const [p, d] of [
      [A, 0],
      [B, 1.6],
    ])
      await p.evaluate(d => {
        const { at } = game.vale.rooms.now;
        game.st.z = at.z + 90;
        game.st.x = at.x + game.cult.mid(90) + d;
        game.st.y = game.vale.rooms.ground.h(game.st.x, game.st.z);
      }, d);
    await rest(true);
    await until('both kneel', async () => (await other(A)).bits & 32 && (await other(B)).bits & 32 && true);
    {
      const T = room.world.T;
      await new Promise(r => setTimeout(r, 3000));
      ok('and the hour does not hurry', room.world.rate === 1 && room.world.T - T < 0.01);
    }
    if (pics) {
      fs.mkdirSync(pics, { recursive: true });
      await A.evaluate(() => {
        game.st.z -= 3.5;
        game.quality.use('high');
        game.stage.fixed = null;
      });
      await A.setViewportSize({ width: 960, height: 540 });
      await new Promise(r => setTimeout(r, 12000));
      await A.screenshot({ path: `${pics}/cave.png`, timeout: 120000 });
      await A.evaluate(() => {
        game.quality.use('low');
        game.stage.fixed = { w: 160, h: 90, px: 1 };
      });
    }
    await rest(false);
    for (const p of [A, B])
      await p.evaluate(() => {
        game.st.cult = false;
        game.visit();
      });
  }
  if (on('line')) {
    // a line that is cut, and a page that is left
    for (const c of s.wss.clients) c.terminate();
    await until(
      'both come back after the line is cut',
      async () => who('Ada')?.in && who('Bo')?.in && (await other(A))?.seen && (await other(B))?.seen,
    );
    await B.evaluate(() => {
      game.st.played = 60;
      game.shell.save();
    });
    await B.reload();
    await B.waitForFunction(() => window.game && document.getElementById('go')?.disabled === false);
    ok(
      'his place and name are kept',
      await B.evaluate(
        () =>
          document.getElementById('go').textContent === 'Keep going' &&
          document.querySelector('#who input').value === 'Bo',
      ),
    );
    await until('and she sees he has left', () => A.evaluate(() => game.friends.all.size === 0));
    for (const p of [A, B]) await p.context().close();
    const C = await open('a-key-that-is-not-right');
    await C.click('#go');
    await rest(1500);
    ok(
      'a stranger plays alone',
      (await C.evaluate(() => game.friends.lone && game.shell.playing)) && !room.here.size,
    );
    ok('no errors on their page', !C.errors.length, C.errors[0] ?? '');
  }
  for (const [n, p] of [
    ['Ada', A],
    ['Bo', B],
  ])
    ok(`no errors on ${n}'s page`, !p.errors.length, p.errors[0] ?? '');
} catch (e) {
  ok('ran to the end', false, e.stack);
} finally {
  await b.close();
  s.close();
}
ok('the day is kept', JSON.parse(fs.readFileSync(kept, 'utf8')).T === room.world.T);
console.log(bad.length ? `${bad.length} faults` : 'Friends can walk together.');
process.exit(bad.length ? 1 : 0);
