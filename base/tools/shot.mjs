// Stills of any game, anywhere, at any hour: node base/tools/shot.mjs game-folder out-folder '[{"name":"a","x":0,"z":0,"yaw":0,"pitch":0,"T":0.1}]' [width height]
import http from 'http';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(import.meta.dirname, '../..'),
  [, , game, dir, list, w = 960, h = 540] = process.argv;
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
  p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on(
  'console',
  m =>
    /error|warn/i.test(m.type()) &&
    !/GPU stall|not valid/.test(m.text()) &&
    console.log(m.type(), m.text().replace(/\s+/g, ' ').slice(0, 400)),
);
p.on('pageerror', e => console.log('PAGE', e.stack));
await p.addInitScript(() => {
  window.BASE_TEST = true;
});
await p.addInitScript(() => {
  window.G = (k, s) => {
    const g = game;
    g.shell.playing = true;
    const x = g.st.x,
      z = g.st.z;
    g.weather.start(k, true);
    for (let i = 0; i < s * 10; i++) g.update(0.1);
    g.shell.playing = false;
    Object.assign(g.st, { x, z, y: g.sample(x, z, g.st.T) });
    g.eye.x = x;
    g.eye.z = z;
    g.update(0.001);
    g.draw(true);
  };
});
await p.goto(`http://localhost:${srv.address().port}/${game}/index.html`);
await p.waitForFunction(() => window.game && !document.getElementById('go').disabled, null, {
  timeout: 120000,
});
fs.mkdirSync(dir, { recursive: true });
for (const s of JSON.parse(list)) {
  const url = await p.evaluate(s => {
    const t = performance.now();
    if (!s.title) document.getElementById('title').hidden = true;
    if (s.js) eval(s.js);
    const { name, js, title, after, ...o } = s;
    if (Object.keys(o).length) game.set(o);
    if (s.after) eval(s.after);
    game.draw(false);
    const u = document.getElementById('view').toDataURL('image/jpeg', 0.9);
    console.log('ms', performance.now() - t);
    return u;
  }, s);
  fs.writeFileSync(path.join(dir, s.name + '.jpg'), Buffer.from(url.split(',')[1], 'base64'));
  console.log(s.name);
}
await b.close();
srv.close();
