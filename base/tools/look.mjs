// A picture of every scene of a game at one or more sizes, with a check of how dark and bright each is:
// node base/tools/look.mjs game out-folder [--sizes 960x540,390x844] [--scenes 'a,b']. Open sheet.jpg in out-folder.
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
  sizes = (opt('--sizes') ?? '960x540').split(',').map(s => s.split('x').map(Number)),
  only = opt('--scenes')?.split(','),
  root = path.resolve(import.meta.dirname, '../..'),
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
  shots = [];
fs.mkdirSync(out, { recursive: true });
const open = async () => {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  p.on('pageerror', e => {
    console.log('PAGE', e.message);
    process.exitCode = 1;
  });
  p.on(
    'console',
    m =>
      /error|warn/i.test(m.type()) &&
      !/GPU stall|not valid|ERR_/.test(m.text()) &&
      console.log(m.text().slice(0, 300)),
  );
  await p.addInitScript(() => {
    window.BASE_TEST = true;
  });
  await p.goto(`http://localhost:${srv.address().port}/${game}/`);
  await p.waitForFunction(() => window.game?.bench && !document.getElementById('go').disabled, null, {
    timeout: 60000,
  });
  return p;
};
const pages = await Promise.all([open(), open(), open()]),
  names = (await pages[0].evaluate(() => game.bench.scenes.map(s => s.name))).filter(
    n => !only || only.includes(n),
  ),
  jobs = sizes.flatMap(s => names.map(n => [n, ...s]));
await Promise.all(
  pages.map(async p => {
    for (let j; (j = jobs.shift());) {
      const [name, w, h] = j,
        r = await p.evaluate(async ([name, w, h]) => {
          const g = game,
            s = g.bench.scenes.find(q => q.name === name);
          g.shell.playing = true;
          g.stage.fixed = { w, h, px: 1 };
          await g.bench.fair(async () => {
            s.set();
            for (let i = 0; i < 8; i++) {
              s.each(i / 60);
              g.update(1 / 60);
            }
            g.draw(true);
          });
          const v = document.getElementById('view'),
            url = v.toDataURL('image/jpeg', 0.9),
            c = Object.assign(document.createElement('canvas'), { width: 160, height: 90 }).getContext('2d');
          c.drawImage(v, 0, 0, 160, 90);
          const d = c.getImageData(0, 0, 160, 90).data,
            L = [];
          for (let i = 0; i < d.length; i += 4) L.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
          s.end?.();
          L.sort((a, b) => a - b);
          return {
            url,
            dark: Math.round((L.filter(x => x < 6).length / L.length) * 100),
            bright: Math.round((L.filter(x => x > 249).length / L.length) * 100),
            mid: Math.round(L[L.length >> 1]),
          };
        }, j);
      const file = `${name.toLowerCase().replace(/\W+/g, '-')}-${w}x${h}.jpg`;
      fs.writeFileSync(path.join(out, file), Buffer.from(r.url.split(',')[1], 'base64'));
      shots.push({ name, w, h, ...r });
      console.log(`${file}: middle ${r.mid} of 255, black ${r.dark}%, burnt out ${r.bright}%`);
    }
  }),
);
shots.sort(
  (a, b) =>
    sizes.findIndex(s => s[0] === a.w) - sizes.findIndex(s => s[0] === b.w) ||
    names.indexOf(a.name) - names.indexOf(b.name),
);
const sheet = await b.newPage({ viewport: { width: 1500, height: 800 } });
await sheet.setContent(
  `<body style="margin:0;background:#111;color:#fff;font:14px sans-serif;display:flex;flex-wrap:wrap;gap:4px">${shots.map(s => `<div><img src="${s.url}" style="display:block;height:300px">${s.name}</div>`).join('')}`,
);
await sheet.screenshot({ path: path.join(out, 'sheet.jpg'), type: 'jpeg', quality: 85, fullPage: true });
await b.close();
srv.close();
