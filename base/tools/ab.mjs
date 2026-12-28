// Is the new look slower than the old? Two copies of a game take turns, frame by frame, so that a busy
// machine slows both alike: node base/tools/ab.mjs game old-root new-root ['scene a,scene b'] [frames]
import http from 'http';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright'),
  [, , game, A, B, only, n = 14] = process.argv;
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' };
const serve = root =>
  http
    .createServer((q, r) => {
      const f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html'));
      fs.readFile(f, (e, d) => {
        r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] ?? 'text/plain' });
        r.end(d);
      });
    })
    .listen(0);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }),
  S = [serve(A), serve(B)];
const P = await Promise.all(
  S.map(async s => {
    const p = await b.newPage({ viewport: { width: 480, height: 270 } });
    await p.addInitScript(() => {
      window.BASE_TEST = true;
    });
    await p.goto(`http://localhost:${s.address().port}/${game}/`);
    await p.waitForFunction(() => window.game?.bench && !document.getElementById('go').disabled, null, {
      timeout: 60000,
    });
    return p;
  }),
);
const names = only ? only.split(',') : await P[1].evaluate(() => game.bench.scenes.map(s => s.name)),
  mid = a => a.sort((x, y) => x - y)[a.length >> 1];
for (const name of names) {
  for (const p of P)
    await p.evaluate(name => {
      const g = game;
      g.shell.playing = true;
      const s = (window.now = g.bench.scenes.find(s => s.name === name));
      return g.bench.fair(async () => s.set());
    }, name);
  const one = p =>
      p.evaluate(() => {
        const t = performance.now();
        game.bench.one(1 / 60, 0, now);
        game.bench.finish();
        return performance.now() - t;
      }),
    t = [[], []];
  for (let i = 0; i < +n + 2; i++)
    for (const k of i % 2 ? [0, 1] : [1, 0]) {
      const ms = await one(P[k]);
      if (i > 1) t[k].push(ms);
    }
  const r = mid(t[1].map((x, i) => x / t[0][i]));
  console.log(
    `${name.padEnd(20)} old ${Math.min(...t[0]).toFixed(0)} ms, new ${Math.min(...t[1]).toFixed(0)} ms, new is ${r > 1 ? '+' : ''}${((r - 1) * 100).toFixed(0)}%`,
  );
  for (const p of P) await p.evaluate(() => now.end?.());
}
await b.close();
for (const s of S) s.close();
