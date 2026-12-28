// Is the step through a doorway really seamless? Walks the walker's own code through doorways and compares the
// picture just before each crossing with the one just after: node building/tools/seams.mjs [doors] [folder for the worst]
import http from 'http';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright'),
  root = path.resolve(import.meta.dirname, '../..'),
  types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' },
  [, , count = 24, out] = process.argv;
const srv = http
  .createServer((q, r) => {
    const f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html'));
    fs.readFile(f, (e, d) => {
      r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] ?? 'text/plain' });
      r.end(d);
    });
  })
  .listen(0);
const b = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  }),
  p = await b.newPage({ viewport: { width: 400, height: 260 } });
p.on('pageerror', e => {
  console.log('PAGE', e.stack);
  process.exitCode = 1;
});
await p.addInitScript(() => {
  window.BASE_TEST = true;
  window.BASE_DETAIL = 128;
});
await p.goto(`http://localhost:${srv.address().port}/building/`);
await p.waitForFunction(() => window.game && !document.getElementById('go').disabled, null, {
  timeout: 60000,
});
await p.evaluate(() => {
  const g = game;
  g.shell.playing = true;
  document.getElementById('title').hidden = true;
  g.stage.fixed = { w: 400, h: 260, px: 1 };
  const c = Object.assign(document.createElement('canvas'), { width: 400, height: 260 }).getContext('2d', {
      willReadFrequently: true,
    }),
    v = document.getElementById('view');
  const shot = () => {
    g.draw();
    c.drawImage(v, 0, 0, 400, 260);
    return c.getImageData(0, 0, 400, 260).data;
  };
  // Goes from inside door a to door b of the room it is in by holding forward, as a player would, and says what happened at the crossing.
  window.through = async (i, off, turn) => {
    const { st, cells, body } = g,
      c = cells.get(st.room),
      d = c.built.doors[i],
      S = Math.sin(d.yaw),
      C = Math.cos(d.yaw),
      want = g.shell.hands;
    await g.ready(1.1);
    const from = st.room,
      to = c.rec.doors[i];
    Object.assign(st, {
      x: d.x - S * 1.5 + C * off,
      z: d.z - C * 1.5 - S * off,
      y: d.y,
      yaw: d.yaw + Math.PI,
      pitch: 0.04,
    });
    Object.assign(body, { vx: 0, vz: 0 });
    want.want = () => ({ x: 0, z: 0 });
    for (let k = 0; k < 60; k++) g.update(1 / 60);
    want.want = () => ({ x: 0, z: -1 });
    let k = 0;
    const near = () => S * (st.x - d.x) + C * (st.z - d.z);
    while (st.room === from && near() < -0.05 && k++ < 300) g.update(1 / 120);
    if (k > 299) return { from: g.T.name(from), i, stuck: near(), kind: c.rec.kind };
    st.yaw += turn;
    const keep = [st.x, st.y, st.z];
    want.want = () => ({ x: 0, z: 0 });
    const at = near();
    // the same spot, seen from each side of the threshold
    st.x -= S * (at + 0.0008);
    st.z -= C * (at + 0.0008);
    const A = shot(),
      pic = v.toDataURL('image/png'),
      v0 = [body.vx, body.vz];
    body.vx = S * 0.9;
    body.vz = C * 0.9;
    const tides = g.st.t;
    g.update(1 / 500);
    g.st.t = tides;
    void v0;
    void keep;
    if (g.st.room !== to.room) return { from: g.T.name(from), i, kind: c.rec.kind, lost: true };
    const B = shot(),
      pic2 = v.toDataURL('image/png');
    let sum = 0,
      big = 0;
    for (let q = 0; q < A.length; q += 4) {
      const e = Math.abs(A[q] - B[q]) + Math.abs(A[q + 1] - B[q + 1]) + Math.abs(A[q + 2] - B[q + 2]);
      sum += e / 3;
      if (e > 90) big++;
    }
    return {
      from: g.T.name(from),
      to: g.T.name(to.room),
      kind: c.rec.kind + ' to ' + cells.get(to.room).rec.kind,
      i,
      open: to.open,
      mean: sum / (A.length / 4),
      big: big / (A.length / 4),
      pics: [pic, pic2],
    };
  };
});
const seen = [];
let worst = 0;
for (let k = 0; k < +count; k++) {
  const r = await p.evaluate(k => {
    const n = game.cells.get(game.st.room).rec.doors.length;
    return through((k * 7 + 3) % n, [0, 0.12, -0.12][k % 3], [0, 0.5, -0.5, 1.2][k % 4]);
  }, k);
  if (r.stuck !== undefined || r.lost) {
    console.log('FAILED', JSON.stringify(r));
    process.exitCode = 1;
    await p.evaluate(() => game.place(game.T.home));
    continue;
  }
  seen.push(r);
  if (r.big > 0.02)
    console.log(`${r.from} door ${r.i}, ${r.kind}: ${(r.big * 100).toFixed(1)}% of the picture jumps`);
  if (out && r.big > worst) {
    worst = r.big;
    fs.mkdirSync(out, { recursive: true });
    r.pics.forEach((u, n) =>
      fs.writeFileSync(path.join(out, `seam-${n}.png`), Buffer.from(u.split(',')[1], 'base64')),
    );
  }
}
seen.sort((a, b) => a.big - b.big);
console.log(
  `${seen.length} doorways crossed. Picture change at the crossing, 0 to 255: middle ${seen[seen.length >> 1].mean.toFixed(2)}, worst ${Math.max(...seen.map(s => s.mean)).toFixed(2)}; share of the picture that jumps: worst ${(seen.at(-1).big * 100).toFixed(1)}%`,
);
await b.close();
srv.close();
