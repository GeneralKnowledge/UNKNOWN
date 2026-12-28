// One lost caravan, lived through several times over from the same moment, with somebody else met first each time: what is said, what is done
// and what the world looks like afterwards. And once with nobody there at all. node hinterland/tools/caravan.mjs [world] [full, for every word]
import { serve, browser } from '../../base/tools/browser.mjs';
import path from 'node:path';
const [, , seed = '', full] = process.argv,
  s = await serve(path.resolve(import.meta.dirname, '../..')),
  b = await browser(),
  bad = [];
const open = async () => {
  const p = await (await b.newContext({ viewport: { width: 320, height: 200 } })).newPage();
  p.on('pageerror', e => {
    console.log('PAGE', e.stack.slice(0, 600));
    bad.push(e.message);
  });
  await p.addInitScript(() => {
    window.BASE_TEST = true;
    window.BASE_DETAIL = 64;
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'])
      WebGL2RenderingContext.prototype[k] = () => {};
  }); // nobody looks, and nothing that is said or done hangs on it
  await p.goto(s.url + 'hinterland/');
  await p.waitForFunction(() => window.game && document.getElementById('go')?.disabled === false, null, {
    timeout: 120000,
  });
  await p.evaluate(seed => {
    const g = game,
      { st, errands } = g,
      K = errands.kinds.caravan,
      T = () => g.roads.trade;
    if (seed) {
      st.seed = +seed;
      st.book = {};
      g.ledger.take(st.book);
      st.task = null;
      g.roads.begin(+seed);
    }
    window.log = [];
    const hint = g.shell.hint.bind(g.shell);
    g.shell.hint = (l, n) => {
      log.push('  | ' + l);
      hint(l, n);
    };
    window.run = (n, dt = 0.1) => {
      g.shell.playing = true;
      for (let i = 0; i < n; i++) {
        st.hp = 1;
        g.update(dt);
      }
    };
    window.hour = h => {
      st.T = Math.floor(st.T) + (h < st.T % 1 ? 1 : 0) + h;
    };
    // Waits for a day on which a cart is really missing, and everybody who could care is there.
    window.wait = () => {
      for (let i = 0; i < 160; i++) {
        g.roads.advance();
        st.task = errands.book.filter(t => t.kind !== 'caravan');
        const men = T().sides.map(s => T().s.sides[s].men);
        for (const e of st.book.deeds) delete e.told;
        if (K.find() && ['merchant', 'captain', 'bandit', 'agent', 'buyer'].every(r => K.t.at[r]))
          return { waited: i, ...K.t };
        if (K.t) {
          st.task = errands.book.filter(t => t.kind !== 'caravan');
          T().sides.forEach((s, i) => (T().s.sides[s].men = men[i]));
        }
        st.T += 1;
      }
      return null;
    };
    window.stand = (x, z) => {
      g.visit({ x, z, yaw: 0, pitch: 0 });
      run(8);
      st.x = x;
      st.z = z;
      run(3);
    };
    // Goes up to somebody, presses the button there is, and says the things given, by the words on the buttons.
    window.talk = (r, ...say) => {
      const a = K.t.at[r];
      if (!a) return log.push(`!! nobody: ${r}`);
      stand(a.x + Math.sin(a.yaw) * 3.4, a.z + Math.cos(a.yaw) * 3.4);
      const seen = g.crowd.list.some(o => o.p.keeps === 'caravan' && o.p.role === r),
        h = errands.hands(st).find(h => h.label.startsWith('Talk'));
      log.push(`${K.t.name[r]} (${r})${seen ? '' : ' !! not to be seen'}`);
      if (!h) return log.push(`!! no way to talk to the ${r}`);
      h.act();
      const page = document.querySelector('.leaf:not([hidden])'),
        words = () => [...page.querySelectorAll('p')].map(e => '  ' + e.textContent),
        all = () => [...page.querySelectorAll('button')].filter(e => !e.classList.contains('shut'));
      log.push(...words());
      log.push(
        '    [' +
          all()
            .map(e => e.textContent)
            .join(' / ') +
          ']',
      );
      for (const w of say) {
        const o = all().find(e => e.textContent.includes(w));
        if (!o) {
          log.push(`!! cannot say "${w}"`);
          continue;
        }
        log.push(`  > ${o.textContent}`);
        o.click();
        log.push(...words());
      }
      page.querySelector('.shut').click();
      g.shell.playing = true;
    };
    window.press = label => {
      const h = errands.hands(st).find(h => h.label.startsWith(label));
      log.push(h ? `* ${h.label}` : `!! no "${label}" here`);
      h?.act();
    };
    window.camp = () => {
      hour(0.8);
      const c = K.sack(),
        o = K.t.camp,
        L = Math.hypot(c.x - o.x, c.z - o.z);
      stand(c.x + ((c.x - o.x) / L) * 1.4, c.z + ((c.z - o.z) / L) * 1.4);
      press('Carry off');
    };
    window.days = n => {
      for (let i = 0; i < n * 4; i++) {
        st.T += 0.25;
        g.roads.advance();
        K.wait = 0;
        K.update(0);
      }
    };
    window.state = () => {
      const t = K.t?.id === W.id ? K.t : { went: 'forgotten', over: 1 },
        N = T().s.nodes[W.node],
        S = T().s.sides[W.side],
        n = v => Math.round(v * 100) / 100;
      return {
        goods: t.went ?? (t.load ? 'carried' : 'in the camp'),
        by: t.wentBy,
        gang: T().gang(W.gang)?.men.length ?? 0,
        town: N.side,
        stock: n(N.stock[W.good]),
        hunger: n(N.hunger),
        loyal: n(N.loyal),
        men: n(S.men),
        between: n(S.regard[W.rival]),
        fame: Object.fromEntries(Object.entries(st.fame).map(([k, v]) => [k, n(v)])),
        coin: st.bag.coin,
        has: [st.blade?.name, st.coat?.name].filter(Boolean),
        over: !!t.over,
        book: g.ledger
          .deeds({ since: W.day }, 200)
          .filter(e => e.why === W.id)
          .map(e => e.kind),
      };
    };
    window.W = wait();
    if (!W) return;
    st.fame = {};
    window.back = JSON.stringify({ state: g.shell.state() });
    window.again = () => {
      document.getElementById('hint').textContent = '';
      log.length = 0;
      const o = JSON.parse(back).state;
      Object.assign(st, structuredClone({ ...o, worlds: undefined }));
      g.ledger.take(st.book);
      g.roads.begin(st.seed, o.worlds.roads);
      K.kept = null;
      g.crowd.clear();
    };
  }, seed);
  return p;
};
const LIVES = {
  'the owner first': () => {
    talk('merchant', 'Where did it happen', 'Who would take it');
    const w = K().wreck();
    stand(w.x + 2, w.z);
    camp();
    talk('merchant', 'Give back', 'Take what is owed');
    days(3);
  },
  'the captain first': () => {
    talk('captain', 'What do you know', 'What about the');
    const w = K().wreck();
    stand(w.x + 2, w.z);
    hour(0.8);
    stand(K().t.camp.x + 40, K().t.camp.z);
    talk('captain', 'I know where they are camped', 'How long');
    for (let i = 0; i < 9 && !K().t.end; i++) days(1);
    talk('captain');
    talk('merchant', 'They kept the other half');
  },
  'the captain first, and an axe': () => {
    talk('captain');
    const T = game.roads.trade,
      G = T.gang(W.gang);
    for (let i = 0; i < 60 && (T.s.parties.some(p => p.gang === W.gang) || T.day % 1 > 0.5); i++) {
      game.st.T += 0.05;
      game.roads.advance();
    }
    stand(G.x + 6, G.z);
    for (let i = 0; i < 900 && game.roads.trade.gang(W.gang); i++) {
      run(1);
      const o = game.crowd.list.filter(o => !o.dead && o.net?.gang === W.gang).sort((a, b) => a.d - b.d)[0];
      if (o) {
        game.st.x = o.x + 1;
        game.st.z = o.z;
        if (i % 6 === 0) o.world.strike(o.p, 0.4);
      }
    }
    run(80);
    camp();
    talk('captain', 'Take what is owed', 'Hand over');
    days(2);
  },
  'the one with a cough first': () => {
    talk('bandit', 'Who are you', 'Carry it to');
    talk('buyer', 'whose this was', 'Sell it');
    talk('bandit', 'Hand over half');
    days(4);
    talk('merchant');
  },
  'the one with a cough, who trusted the wrong person': () => {
    talk('bandit', 'Carry it to');
    talk('merchant', 'Give back', 'Take what is owed');
    days(8);
  },
  'the one with a boot first': () => {
    talk('agent', 'bigger word', 'Who do you work for', 'Take the badge');
    const w = K().wreck();
    stand(w.x + 2, w.z);
    press('Leave the badge');
    days(1);
    talk('agent', 'my part of it');
    talk('merchant');
    days(10);
  },
  'the one with a boot, and then the captain': () => {
    talk('agent', 'bigger word', 'Take the badge');
    talk('captain', 'Show the badge');
    days(4);
  },
  'nobody at all': () => {
    let was = '';
    for (let i = 0; i < 34; i++) {
      days(1);
      const { goods, by, gang, over } = state(),
        now = JSON.stringify({ goods, by, gang: gang > 0, over });
      if (now !== was) log.push(`  day ${i + 1}: ${(was = now)}`);
    }
    if (!state().over) log.push('!! it never came to an end');
    if (K().t?.id === W.id) log.push('!! still talked about after a month');
  },
};
const names = Object.keys(LIVES),
  ends = {},
  pages = await Promise.all([1, 2].map(open));
console.log(
  await pages[0].evaluate(() =>
    W
      ? `The case: ${W.good} of ${W.node}, taken by ${W.band} on day ${W.day}, found after ${W.waited} days of looking.`
      : 'No case.',
  ),
);
await Promise.all(
  pages.map(async p => {
    while (names.length) {
      const n = names.shift(),
        t0 = Date.now(),
        r = await p.evaluate(
          `(() => { if (!window.W) return { log: ['!! no case'], end: {} }; window.K = () => game.errands.kinds.caravan; again(); let e = null; try { (${LIVES[n]})(); } catch (x) { log.push('!! ' + x.stack.slice(0, 500)); } return { log: [...log], end: state(), save: JSON.stringify(game.st.task).length }; })()`,
        );
      ends[n] = r;
      r.took = Date.now() - t0;
    }
  }),
);
for (const n of Object.keys(LIVES)) {
  const r = ends[n],
    wrong = r.log.filter(l => l.includes('!!'));
  console.log(`\n## ${n} (${(r.took / 1000).toFixed(0)} s)`);
  if (full || wrong.length || n.startsWith('nobody')) console.log(r.log.join('\n'));
  console.log(JSON.stringify(r.end));
  if (wrong.length) bad.push(...wrong);
}
const kinds = new Set(
  Object.values(ends).map(r =>
    JSON.stringify([r.end.goods, r.end.by, r.end.gang > 0, r.end.has, r.end.book, r.end.town]),
  ),
);
console.log(
  `\n${kinds.size} different endings out of ${Object.keys(LIVES).length}. ${bad.length ? 'BROKEN: ' + bad.length : 'Nothing broken.'}`,
);
if (bad.length || kinds.size < 6) process.exitCode = 1;
await b.close();
s.close();
