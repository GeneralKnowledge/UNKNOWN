// Plays the part where rooms are changed, with real key presses: takes things apart, builds, fits doors, leaves, comes back,
// reloads the page. node building/tools/hands.mjs [folder for pictures]
import fs from 'fs';
import path from 'path';
import { serve, browser } from '../../base/tools/browser.mjs';
const out = process.argv[2],
  s = await serve(path.resolve(import.meta.dirname, '../..')),
  b = await browser(),
  c = await b.newContext({ viewport: { width: 480, height: 270 } }),
  p = await c.newPage();
let bad = 0;
const check = (ok, what) => {
  if (!ok) {
    bad++;
    console.log('FAULT', what);
  }
};
p.on('pageerror', e => {
  check(false, e.stack);
});
await p.addInitScript(() => {
  window.BASE_TEST = true;
  window.BASE_DETAIL = 128;
});
const start = async () => {
    await p.goto(s.url + 'building/');
    await p.waitForFunction(() => window.game && !document.getElementById('go').disabled, null, {
      timeout: 60000,
    });
    await p.click('#go');
    await p.evaluate(() => {
      const { T, st } = game;
      game.stage.fixed = { w: 480, h: 270, px: 1 };
      window.find = f => {
        const q = [T.home],
          s = new Set(q);
        for (const id of q) {
          if (f(T.room(id))) return id;
          for (const d of T.room(id).doors)
            if (!s.has(d.room)) {
              s.add(d.room);
              q.push(d.room);
            }
        }
      };
      window.go = async (id, i = 0) => {
        game.place(id, i);
        await game.ready(1.1);
        await game.settled();
        step(5);
      };
      window.step = n => {
        for (let k = 0; k < n; k++) game.update(1 / 60);
      };
      window.cell = () => game.cells.get(st.room);
      window.keep = () => JSON.stringify(game.works.save());
      window.face = (i, far = 1.7) => {
        const d = cell().built.doors[i];
        Object.assign(st, {
          x: d.x - Math.sin(d.yaw) * far,
          z: d.z - Math.cos(d.yaw) * far,
          y: d.y,
          yaw: d.yaw + Math.PI,
          pitch: 0,
        });
        step(20);
      };
      window.walk = n => {
        const h = game.shell.hands,
          was = h.want;
        h.want = () => ({ x: 0, z: -1 });
        step(n);
        h.want = was;
      };
    });
  },
  ev = (f, a) => p.evaluate(f, a),
  key = k => p.keyboard.press(k),
  rows = () =>
    ev(() =>
      [...document.querySelectorAll('#ask li button')].map(
        b => b.innerText.replace(/\s+/g, ' ') + (b.disabled ? ' (no)' : ''),
      ),
    ),
  pick = async re => {
    const n = (await rows()).findIndex(r => re.test(r) && !r.endsWith('(no)'));
    check(n >= 0, `nothing like ${re} in: ${(await rows()).join(' | ')}`);
    if (n >= 0) await key(`Digit${n + 1}`);
  },
  pic = async n => {
    if (!out) return;
    fs.mkdirSync(out, { recursive: true });
    await ev(() => game.draw());
    await p.screenshot({ path: path.join(out, `${n}.png`) });
  };
await start();

// Furniture gives materials, and what it hid can be walked through.
const office = await ev(async () => {
  const id = find(r => r.kind === 'office');
  await go(id);
  const d = cell().built.items.find(i => i.k === 'desk');
  Object.assign(game.st, { x: (d.lo[0] + d.hi[0]) / 2, z: d.hi[2] + 1.1, yaw: 0, pitch: -0.6 });
  step(20);
  return id;
});
const had = await ev(() => ({
  ...game.works.pack,
  items: cell().built.items.filter(i => i.gone).length,
  solids: cell().built.solids.length,
}));
while (!/desk/.test(await p.innerText('#act'))) {
  await key('KeyE');
  await ev(() => step(20));
  if (await ev(() => game.works.at(game.st.room)?.gone.length > 4)) break;
}
await key('KeyE');
await ev(async () => {
  await game.settled();
  step(5);
});
const has = await ev(() => ({
  ...game.works.pack,
  gone: cell().built.items.filter(i => i.gone).length,
  solids: cell().built.solids.length,
}));
check(
  has.gone > 0 && has.wood > had.wood && has.solids < had.solids,
  `taking a desk apart: ${JSON.stringify([had, has])}`,
);

// A crate goes where the desk was. It can be bumped into, holds things, and is not picked up while it does.
await ev(() => {
  game.works.gain({ wood: 6, metal: 8, cloth: 4 });
  game.st.pitch = -0.75;
  step(5);
});
await key('KeyB');
await pick(/Crate/);
await ev(() => step(5));
check(await ev(() => game.tend.held?.ok), 'no room for a crate where the desk was');
await key('KeyE');
await ev(async () => {
  await game.settled();
  step(20);
});
check(await ev(() => cell().built.items.some(i => i.own?.k === 'crate')), 'the crate is not there');
check(
  /Your crate/.test(await p.innerText('#act')),
  `at the crate the button says ${await p.innerText('#act')}`,
);
await key('KeyE');
await pick(/Put everything in/);
check((await rows()).at(-1).endsWith('(no)'), 'a full crate can be picked up');
await key('KeyX');
check(await ev(() => game.works.carried === 0), 'something was left out of the crate');
await pic('crate');
await ev(() => {
  game.works.pack = { wood: 12, metal: 12, cloth: 6, wire: 4 };
});
const z = await ev(() => {
  walk(90);
  return game.st.z - cell().built.items.find(i => i.own).hi[2];
});
check(z > 0.3, 'walked through the crate');

// Doors. An ordinary one: barricaded, it stops the walker on both sides; from behind it can be broken through.
await ev(() => {
  window.I = cell().rec.doors.findIndex(d => !d.open && !d.restless && d.room !== game.st.room);
  face(I);
});
await key('KeyE');
await pick(/Barricade it/);
await ev(async () => {
  await game.settled();
  face(I);
  walk(120);
});
check(await ev(id => game.st.room === id, office), 'walked through a barricade');
await ev(() => {
  game.st.pitch = 0;
  face(I, 2.4);
});
await pic('barricade');
await ev(async () => {
  const to = cell().rec.doors[I];
  await go(to.room, to.door);
  face(to.door);
  window.J = to.door;
});
const wood = await ev(() => game.works.pack.wood);
await key('KeyE');
await pick(/Break through/);
check((await ev(() => game.works.pack.wood)) === wood + 2, 'breaking through gives half');
await ev(async () => {
  await game.settled();
  face(J);
  walk(120);
});
check(await ev(id => game.st.room === id, office), 'the way is still shut after breaking through');
await ev(() => face(I));
await key('KeyE');
await pick(/Fit a lock/);
await ev(async () => {
  await game.settled();
  step(80);
  face(I);
  walk(100);
});
check(await ev(id => game.st.room === id, office), 'walked through a locked door');
await ev(() => face(I));
await key('KeyE');
await pick(/Unlock/);
await ev(async () => {
  await game.settled();
  face(I);
  walk(120);
});
check(await ev(id => game.st.room !== id, office), 'unlocked, but shut');
await ev(async id => {
  await go(id);
  face(I);
}, office);
await key('KeyE');
await pick(/Wedge/);
await ev(async () => {
  await game.settled();
  const d = cell().built.doors[I];
  Object.assign(game.st, { x: d.x - Math.sin(d.yaw) * 4, z: d.z - Math.cos(d.yaw) * 4 });
  step(120);
});
check(await ev(() => cell().cell.doors[I].open === 1), 'a wedged door does not stay open');
await pic('wedge');

// A loose door leads elsewhere after a sleep; a braced one does not.
await ev(async () => {
  const id = find(r => r.doors.some(d => d.restless));
  await go(id);
  window.D = cell().rec.doors.findIndex(d => d.restless);
  face(D);
});
const leads = () => ev(() => cell().rec.doors[D].room),
  first = await leads();
await key('KeyE');
await pick(/Brace/);
await ev(async () => {
  game.works.gain({ wood: 9, cloth: 9 });
  await game.settled();
  const d = cell().built.doors[D];
  Object.assign(game.st, { x: d.x - Math.sin(d.yaw) * 3.2, z: d.z - Math.cos(d.yaw) * 3.2, pitch: -0.5 });
  step(200);
});
await pic('brace');
await key('KeyB');
await pick(/Bed/);
let laid = false;
for (let k = 0; k < 24 && !laid; k++) {
  laid = await ev(() => {
    game.st.yaw += 0.27;
    step(1);
    return game.tend.held.ok;
  });
}
check(laid, 'nowhere for a bed');
await key('KeyE');
await ev(async () => {
  await game.settled();
  const b = cell().built.items.find(i => i.own?.k === 'bed'),
    x = (b.lo[0] + b.hi[0]) / 2,
    z = (b.lo[2] + b.hi[2]) / 2,
    a = Math.atan2(game.st.x - x, game.st.z - z);
  Object.assign(game.st, { x: x + Math.sin(a) * 1.7, z: z + Math.cos(a) * 1.7, yaw: a, pitch: -0.6 });
  step(200);
});
check(/Your bed/.test(await p.innerText('#act')), `at the bed the button says ${await p.innerText('#act')}`);
const tide = await ev(() => game.tide());
await key('KeyE');
await pick(/Sleep/);
await p.waitForTimeout(400);
await ev(() => step(5));
check((await ev(() => game.tide())) === tide + 1, 'slept, and no doors moved');
check((await leads()) === first, 'a braced door moved');
await pic('bed');
const moved = await ev(async () => {
  const id = game.st.room,
    to = () => game.works.room(id, game.tide()).doors[D].room;
  game.works.unbrace(id, D);
  await go(find(r => r.kind === 'bedroom'));
  step(200);
  const l = [];
  for (let k = 0; k < 3; k++) {
    game.tideTo(game.tide() + 1);
    l.push(to());
  }
  return new Set(l).size;
});
check(moved > 1, 'a loose door never moves');

// Away and back, and the page loaded again: all as it was left.
await ev(async () => {
  game.atlas.start(game.T.home);
});
const kept = await ev(() => keep()),
  look = () =>
    ev(async id => {
      await go(id);
      const B = cell().built;
      return JSON.stringify([
        B.items.filter(i => i.gone).map(i => i.k),
        B.items.filter(i => i.own).map(i => [i.k, i.lo]),
        game.works.save(),
      ]);
    }, office),
  before = await look();
await ev(() => {
  game.cells.delete(game.st.room);
});
await ev(() => go(game.T.home));
check((await look()) === before, 'the room had changed when walked back into');
await ev(() => {
  const d = game.T.room(game.T.home).doors[0];
  game.atlas.walk(game.T.home, 0, d.room, d.door, 0);
  game.shell.save();
});
await start();
check((await ev(() => keep())) === kept, 'not the same after loading the page again');
check((await look()) === before, 'the room is not the same after loading the page again');

// The map's way round: a barricade across the short way.
const way = await ev(() => {
  const { atlas: A, works: W, T } = game;
  A.clear();
  W.clear();
  W.pack.wood = 30;
  const a = T.home,
    q = [a],
    from = new Map([[a, null]]);
  A.start(a);
  for (const id of q) {
    if (q.length > 90) break;
    T.room(id).doors.forEach((d, i) => {
      A.here = id;
      A.walk(id, i, d.room, d.door, 0);
      if (!from.has(d.room)) {
        from.set(d.room, id);
        q.push(d.room);
      }
    });
  }
  A.here = a;
  let tried = 0,
    longer = 0;
  for (const to of q.slice(1, 60)) {
    const r = A.route(a, to);
    if (r.length < 2) continue;
    const k = r[1];
    W.fit(k.room, k.door, 'bar');
    const n = A.route(a, to);
    tried++;
    if (n) {
      if (n.length >= r.length) longer++;
      if (n.some(e => e.room === k.room && e.door === k.door)) return 'goes through it';
    } else longer++;
    W.unfit(k.room, k.door, 'bar');
  }
  return tried === longer && tried > 5 ? '' : `${longer} of ${tried}`;
});
check(!way, `routes and barricades: ${way}`);
console.log(
  bad
    ? `${bad} faults`
    : 'Taken apart, built, fitted, left, come back to and loaded again: all as it should be',
);
process.exitCode = bad ? 1 : 0;
await b.close();
s.close();
