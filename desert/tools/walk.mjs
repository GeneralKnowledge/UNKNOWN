// Walks the real walking code to places and says how it went: node desert/tools/walk.mjs
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(import.meta.dirname, '../..'), types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] ?? 'text/plain' }); r.end(d); }); }).listen(0);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const opened = async () => {
  const p = await b.newPage({ viewport: { width: 320, height: 200 } }); p.on('pageerror', e => { console.log('PAGE', e.message); process.exitCode = 1; });
  await p.addInitScript(() => { window.BASE_TEST = true; window.BASE_DETAIL = 64; window.go = (s, pts, max, jog) => { // follow a list of local or world points
    const { st, walk, sample, clip } = erg, want = { x: 0, z: -1, jog: !!jog }; let t = 0, low = 0, worst = 0, py = st.y; const log = [];
    for (const [x, z] of pts) { while (Math.hypot(x - st.x, z - st.z) > 2.5 && t < max) { st.yaw = Math.atan2(st.x - x, st.z - z); walk(1 / 30, want); t += 1 / 30; low = Math.min(low, st.y - Math.min(sample(st.x, st.z, clip.lv[0].T), st.y + 9)); worst = Math.max(worst, Math.abs(st.y - py)); py = st.y; } log.push([Math.round(st.x), Math.round(st.y - erg.home.y), Math.round(st.z)]); }
    return { arrived: t < max && Number.isFinite(st.x + st.y + st.z), seconds: Math.round(t), sunk: +low.toFixed(2), jump: +worst.toFixed(2), log }; }; });
  await p.goto(`http://localhost:${srv.address().port}/desert/`); await p.waitForFunction(() => window.erg && !document.getElementById('go').disabled, null, { timeout: 90000 }); return p;
};
const runs = [], run = (name, fn) => runs.push([name, fn]);
const one = async p => { while (runs.length) { const [name, fn] = runs.shift();
  const r = await p.evaluate(fn); console.log(name, JSON.stringify(r)); if (r.arrived === false) process.exitCode = 1; } await p.close(); };
run('temple to ring', () => { erg.set({ x: 27, z: 0, T: 0.055, y: erg.home.y + 14 }); return go(0, [[-20, 0], [-64, 0], [-115, 0], [-1080, -330]], 500); });
  run('back up and in', () => { erg.set({ x: -250, z: 40 }); return go(0, [[-125, 0], [-64, 0], [-20, 0], [20, 0], [25, 8]], 200); });
  run('buried room, day 4', () => { erg.set({ x: 0, z: -120, T: 3.6 }); return go(0, [[0, -75], [0, -58], [4, -50]], 60); });
  run('buried room, day 1 (true = the sand kept the walker out)', () => { erg.set({ x: 0, z: -120, T: 0.2 }); const r = go(0, [[0, -75], [0, -50]], 40); return { ...r, arrived: !r.arrived }; });
  run('down into the vault', () => { const d = erg.builtNear(1500, 700, 50)[0], w = (x, z) => [d.x + x * Math.cos(d.yaw) + z * Math.sin(d.yaw), d.z - x * Math.sin(d.yaw) + z * Math.cos(d.yaw)]; const a = w(0, -40); erg.set({ x: a[0], z: a[1] }); const r = go(0, [w(0, -26), w(0, -12), w(3.5, 1)], 60); return { ...r, depth: +(erg.st.y - d.y).toFixed(1) }; });
  run('temple to the mountain, jogging', () => { erg.set({ x: -200, z: 100 }); return go(0, [[-4050, 3250]], 1500, true); });
  run('cost of a frame of walking', () => { erg.set({ x: -500, z: 200 }); const t = performance.now(); let worst = 0; for (let i = 0; i < 600; i++) { const a = performance.now(); erg.st.T += 1 / 60 / 2400; erg.walk(1 / 60, { x: 0, z: -1 }); erg.clip.update(erg.st.x, erg.st.z, erg.st.T, 2.5); worst = Math.max(worst, performance.now() - a); } return { ms: +((performance.now() - t) / 600).toFixed(2), worst: +worst.toFixed(1) }; });
// three at a time, each page reused
await Promise.all([1, 2, 3].map(async () => one(await opened())));
await b.close(); srv.close();
