// Measures a game's scenes in a browser: node base/tools/bench.mjs game [out.json] [--before old.json] [--scenes 'a,b'] [--root folder]
// In the cloud there is no graphics card, so "flat out" is a software renderer: good for before and after on
// one machine, no guide to real frame rates. For those, open the game with ?bench on the real device.
import http from 'http';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2),
  opt = n => {
    const i = args.indexOf(n);
    return i < 0 ? null : args.splice(i, 2)[1];
  },
  before = opt('--before'),
  only = opt('--scenes')?.split(','),
  root = path.resolve(opt('--root') ?? path.resolve(import.meta.dirname, '../..')),
  [game, out] = args;
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' };
const srv = http
  .createServer((q, r) => {
    const f = path.join(root, decodeURI(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    fs.readFile(f, (e, d) => {
      r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] ?? 'text/plain' });
      r.end(d);
    });
  })
  .listen(0);
const b = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  }),
  p = await b.newPage({ viewport: { width: 480, height: 270 } });
p.on('pageerror', e => {
  console.log('PAGE', e.message);
  process.exitCode = 1;
});
await p.addInitScript(() => {
  window.BASE_TEST = true;
});
await p.goto(`http://localhost:${srv.address().port}/${game}/`);
await p.waitForFunction(() => window.game?.bench && !document.getElementById('go').disabled, null, {
  timeout: 60000,
});
p.on(
  'console',
  m => m.text().startsWith('scene ') && console.error(((Date.now() - began) / 1000).toFixed(1), m.text()),
);
const began = Date.now();
const r = await p.evaluate(
  only => game.bench.run({ paced: false, frames: 6, sizes: [], only, tell: t => console.log('scene ' + t) }),
  only,
);
await b.close();
srv.close();
const old = before && JSON.parse(fs.readFileSync(before, 'utf8'));
console.log('start', JSON.stringify(r.start));
for (const q of r.rows) {
  const o = old?.rows.find(x => x.name === q.name),
    d = k => (o ? ` (was ${o[k]})` : '');
  console.log(
    `${q.name.padEnd(20)} flat out ${q.cost} ms${d('cost')}  processor ${q.cpu} ms${d('cpu')}  calls ${q.calls}${d('calls')}  triangles ${q.triangles}${d('triangles')}  first ${q.first} ms`,
  );
}
if (out) fs.writeFileSync(out, JSON.stringify(r, null, 1) + '\n');
