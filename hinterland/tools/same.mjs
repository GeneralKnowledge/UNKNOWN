// Does a tidied copy still play exactly like the one before it? The same hands play both, with the same luck and the same clock, and
// everything that can be told from outside is written down and compared: where the traveller and the camera are, what is heard, said and
// offered, every light and colour the shaders are given, every list and page, and what would be saved.
//   node hinterland/tools/same.mjs old-folder [new-folder] [part ...]      each folder a whole copy of the repository; new-folder: this one
// `git worktree add --detach ../old some-commit` gives an old copy. It ends with "The same." or with the first thing that differs.
// Not for a change that is meant to be felt: there it will only say that there is one.
import { serve, browser } from '../../base/tools/browser.mjs';
import path from 'node:path';

const [, , before, ...rest] = process.argv;
const here = path.resolve(import.meta.dirname, '../..');
if (!before) throw Error('Which folder holds the old copy?');
const after = rest[0]?.includes('/') ? rest.shift() : here;

// ------------------------------------------------------------------ what goes on inside the page
// Before the game starts: chance, time and timers that go the same way every time.
function rig() {
  window.BASE_TEST = true;
  window.BASE_DETAIL = 64;
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'])
    WebGL2RenderingContext.prototype[k] = () => {}; // nobody looks at the picture here
  let a = 1;
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const really = window.setTimeout.bind(window);
  let now = 0,
    held = null;
  window.rigged = () => {
    // from here on nothing hangs on how fast this machine is
    a = 12345;
    held = [];
    performance.now = () => (now += 0.01);
    window.setTimeout = (f, ms = 0) => held.push({ f, at: now + ms }) + 1e6;
    window.clearTimeout = id => id > 1e6 && (held[id - 1e6 - 1].f = null);
  };
  window.wait = ms => {
    now += ms;
    for (let i = 0; i < held.length; i++) {
      const t = held[i];
      if (t.f && t.at <= now) {
        const { f } = t;
        t.f = null;
        f();
      }
    }
  };
  window.really = really;
}

function tools() {
  const g = window.game,
    { st, stage, shell } = g;
  window.log = [];
  const short = v =>
    typeof v === 'number'
      ? Number.isInteger(v)
        ? v
        : +v.toPrecision(12)
      : typeof v === 'function'
        ? 'f'
        : v?.isTexture || v?.isRenderTarget
          ? 'T'
          : v && typeof v === 'object'
            ? Array.isArray(v) || ArrayBuffer.isView(v)
              ? Array.from(v, short)
              : Object.fromEntries(
                  Object.entries(v)
                    .filter(([, x]) => typeof x !== 'object' || x === null || Array.isArray(x))
                    .map(([k, x]) => [k, short(x)]),
                )
            : v;
  const text = v => JSON.stringify(v);
  const hash = s => {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0;
    return h.toString(36) + '/' + s.length;
  };
  for (const k of Object.getOwnPropertyNames(Object.getPrototypeOf(g.sound))) {
    const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(g.sound), k);
    if (k === 'constructor' || typeof d.value !== 'function') continue;
    g.sound[k] = (...args) => {
      heard.push(k + text(args.map(short)));
      return d.value.apply(g.sound, args);
    };
  }
  let heard = [];
  window.note = (what, all) => {
    const { eye, U } = stage,
      l = {
        st: text({ ...st, book: 0, taken: 0, task: 0 }),
        eye: text(short(eye)),
        light: text(
          Object.keys(U)
            .sort()
            .map(k => [k, short(U[k].value)]),
        ),
        said: document.getElementById('hint').textContent,
        offered: text([...document.querySelectorAll('button.hud')].map(b => [b.id, b.hidden, b.textContent])),
        heard: text(heard),
        crowd: text(g.crowd.list.map(o => [o.p.name, short(o.x), short(o.z), short(o.yaw)])),
        placed: stage.placed.size,
        frame: text(
          [stage.frame, stage.exposure, g.landT, g.share, g.flight.lift, g.lands.map(p => p.stage.on)].map(
            short,
          ),
        ),
      };
    heard = [];
    if (all) {
      l.kept = JSON.stringify(shell.state());
      l.menu = document.getElementById('extras').innerHTML;
      l.memory = text(stage.renderer.info.memory);
    }
    log.push([what, ...Object.entries(l).map(([k, v]) => [k, String(v).length > 90 ? hash(String(v)) : v])]);
  };
  // So many frames, with the stick held one way.
  window.play = (what, n, want = { x: 0, z: 0, jog: false }, each) => {
    shell.playing = true;
    const { hands } = shell,
      was = hands.want;
    hands.want = () => want;
    for (let i = 0; i < n; i++) {
      wait(33);
      each?.(i);
      g.update(1 / 30);
      g.draw(false);
      if (i % 5 === 4) note(`${what}, frame ${i}`);
    }
    hands.want = was;
  };
  window.press = words => {
    const b = [...document.querySelectorAll('#extras button, .leaf button, #menu button')].find(
      b => b.textContent === words,
    );
    if (!b) return log.push(`no button: ${words}`);
    b.click();
    wait(100);
  };
  window.key = code => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); // as a real key does: the window hears it on its way in first
    wait(100);
    document.body.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
  };
  window.page = what =>
    log.push([
      what,
      ['page', hash([...document.querySelectorAll('.leaf')].map(e => e.innerText + e.hidden).join())],
    ]);
}

const FORWARD = '{ x: 0, z: -1, jog: true }';
const PARTS = {
  // Every place there is to go to, and a few steps in each.
  ...Object.fromEntries(
    [0, 1, 2, 3].map(k => [
      `places${k + 1}`,
      `
    const all = [...document.querySelectorAll('#extras details button')].map(b => b.textContent);
    for (const [i, n] of all.entries()) if (i % 4 === ${k}) { press(n); note(n, true); play(n, 15, ${FORWARD}); }`,
    ]),
  ),
  // Every other button of the menu, wherever that leads.
  menu: `
    const all = [...document.querySelectorAll('#extras > div button')].map(b => b.textContent).filter(n => !n.startsWith('Speed test'));
    for (const at of ['lake', 'ring']) { press([...document.querySelectorAll('#extras details button')].map(b => b.textContent).find(n => n.toLowerCase().includes(at))); for (const n of all) { press(n); page(n); game.shell.play(); play(n, 10, ${FORWARD}); note(n, true); if (game.flight.on) { game.down(); wait(100); } } }`,
  // The things hands do: striking, taking, building, making a fire, sleeping, being laid out, flying.
  hands: `
    const g = game, { st } = g, where = [...document.querySelectorAll('#extras details button')].map(b => b.textContent);
    st.bag.wood = 40; st.bag.coin = 9; st.sword = 1; press('Morning'); key('KeyB'); page('plans'); press('Peg it out here'); play('pegged', 20); for (let i = 0; i < 5; i++) { key('KeyT'); play('build', 10); }
    press('Night'); play('dark', 10); key('KeyB'); play('fire', 30); key('KeyT'); play('by the fire', 20);
    st.sword = 2; press('Morning'); for (let i = 0; i < 8; i++) { key('KeyE'); play('strike', 12, ${FORWARD}); }
    for (const [i, n] of ['two bands', ', a clearing', 'gate'].entries()) { press(where.find(w => w.includes(n))); play(n, 150, { x: 0, z: 0, jog: false }); for (let k = 0; k < 6; k++) { key('KeyE'); play('fight', 8, ${FORWARD}); key('KeyT'); } }
    st.wear = 3; st.sword = 1; g.fight.blow?.({ x: st.x, z: st.z, yaw: 0 }, 5); st.hp = 0; g.fight.onOut?.(null); wait(100); play('woke', 30);
    g.shell.hands.resting = true; play('rest', 120); g.shell.hands.resting = false; play('up', 20);
    key('KeyV'); play('eyes', 40, ${FORWARD}); key('KeyV'); play('behind', 20, ${FORWARD});
    key('KeyG'); play('air', 60, ${FORWARD}); note('air', true); g.down(); wait(100); play('down', 20);
    key('KeyM'); log.push(['map', JSON.stringify(g.chart.o?.things?.(g.st, 9) ?? 0).length]); key('KeyM'); play('end', 10); note('end', true);`,
  // Years go by, a new game is begun over it, and what was kept is taken up again.
  kept: `
    const g = game; for (const n of ['A season', 'A year', 'Five years']) { press(n); note(n, true); play(n, 10, ${FORWARD}); }
    press([...document.querySelectorAll('#extras details button')].map(b => b.textContent).find(n => n.includes(', a clearing'))); play('there', 40, ${FORWARD}); const back = g.bench.keep(); press('A year'); play('away', 20, ${FORWARD}); back(); note('back', true); play('back', 40, ${FORWARD});
    press('You, and the world'); page('leaf'); g.shell.play(); document.getElementById('again').click(); wait(100); play('again', 40, ${FORWARD}); note('again', true);
    for (const s of ['fly', 'walk']) { if (s === 'fly') g.soar(-600, 2600, 300, 1, -0.4); play(s, 10); log.push([s, JSON.stringify(g.saved()).length]); note(s, true); if (s === 'fly') { g.down(); wait(100); } }`,
};
const parts = rest.length ? rest : Object.keys(PARTS);

async function live(b, url, part) {
  const p = await (await b.newContext({ viewport: { width: 320, height: 200 } })).newPage(),
    faults = [];
  p.setDefaultTimeout(280000);
  let broke;
  const broken = new Promise((_, no) => (broke = no)),
    open = () =>
      Promise.race([
        p.waitForFunction(() => window.game && document.getElementById('go')?.disabled === false),
        broken,
      ]);
  broken.catch(() => {});
  p.on('pageerror', e => {
    faults.push(e.message);
    broke(Error(`${url} ${part}: ${e.stack}`));
  });
  await p.addInitScript(rig);
  await p.goto(url + 'hinterland/');
  await open();
  const log = await p.evaluate(
    `(() => { (${tools})(); rigged(); game.shell.play(); game.quality.auto = false; try { ${PARTS[part]} } catch (e) { log.push('threw ' + e.message); } return log; })()`,
  );
  // And once more from what was saved, as after closing the page.
  const saved = await p.evaluate(() => {
    game.st.played = 99;
    game.shell.save();
    return localStorage.getItem(game.shell.id)?.length;
  });
  log.push(['saved', saved]);
  await p.reload();
  await open();
  log.push(
    ...(await p.evaluate(
      `(() => { (${tools})(); rigged(); game.shell.play(); game.quality.auto = false; note('loaded', true); play('loaded', 40, ${FORWARD}); return log; })()`,
    )),
  );
  await p.context().close();
  return [...faults.map(f => 'fault ' + f), ...log].map(l => JSON.stringify(l));
}

const servers = [await serve(before), await serve(after)],
  b = await browser();
let wrong = 0;
const todo = [...parts];
await Promise.all(
  [0, 1].map(async () => {
    for (let part; (part = todo.shift());) {
      const t = Date.now(),
        [x, y] = await Promise.all(servers.map(s => live(b, s.url, part))),
        i = x.findIndex((l, i) => l !== y[i]);
      if (i < 0 && x.length === y.length)
        console.log(`same      ${part}: ${x.length} looks, ${Math.round((Date.now() - t) / 1000)} s`);
      else {
        wrong++;
        const A = JSON.parse(x[i] ?? '["nothing"]'),
          B = JSON.parse(y[i] ?? '["nothing"]');
        console.log(`DIFFERENT ${part}, at look ${i} of ${x.length}: ${A[0]}`);
        for (let k = 0; k < Math.max(A.length, B.length); k++)
          if (JSON.stringify(A[k]) !== JSON.stringify(B[k]))
            console.log('   was', JSON.stringify(A[k]), '\n   is ', JSON.stringify(B[k]));
      }
    }
  }),
);
await b.close();
for (const s of servers) s.close();
console.log(wrong ? `${wrong} of ${parts.length} differ.` : 'The same.');
process.exitCode = wrong ? 1 : 0;
