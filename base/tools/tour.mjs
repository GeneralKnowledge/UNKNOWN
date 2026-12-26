// Plays a game's automatic test here before it is given to anyone: node base/tools/tour.mjs game [from to] [picture.jpg]
// There is no graphics card in the cloud, so the times mean little; what it finds wrong does count.
import fs from 'fs'; import { serve, browser } from './browser.mjs'; import { root } from './games.mjs';
const [, , game, from = 0, to = 999, picture] = process.argv, s = await serve(root), b = await browser(), c = await b.newContext({ viewport: { width: 110, height: 220 }, hasTouch: true, isMobile: true }), p = await c.newPage();
await c.route(u => u.hostname !== 'localhost' && /^http/.test(u.protocol), r => r.abort()); p.on('pageerror', e => console.log('PAGE', e.stack.slice(0, 400)));
await p.addInitScript(() => { window.BASE_DETAIL = 128; window.kept = {}; window.claude = { use: async n => n === 'db' ? { doc: q => ({ set: async v => { kept[q] = v; } }) } : n === 'assets' ? { upload: x => new Promise(f => { const r = new FileReader(); r.onload = () => { window.sheet = r.result; f({ id: 'here' }); }; r.readAsDataURL(x); }) } : null }; });
await p.goto(`${s.url}${game}/`); await p.waitForFunction(() => window.game?.tester && document.getElementById('test0')?.disabled === false, null, { timeout: 120000 });
const where = () => p.evaluate(([a, b]) => { const t = game.tester; if (!t.cut) { const f = t.stops; t.stops = () => f().slice(a, b); t.cut = true; } return JSON.stringify(game.st, (k, v) => ['T', 'played'].includes(k) ? undefined : v); }, [+from, +to]), was = await where();
await p.tap('#test0'); await p.waitForFunction(() => document.querySelector('#bench.done'), null, { timeout: 0, polling: 1000 });
const r = await p.evaluate(() => ({ r: Object.values(kept).at(-1), sheet: window.sheet })); let bad = r.r.faults.filter(f => !/heat/.test(f)).length;
for (const q of r.r.rows) { bad += q.faults.length; console.log(`${q.faults.length ? 'FAULT' : 'fine '} ${q.name.padEnd(38)} there in ${q.arrive} ms, ${q.fps} fps, sums ${q.work} ms ${q.faults.join('; ')}`); } for (const f of r.r.faults) console.log('  ', f);
if (await where() !== was) { bad++; console.log('FAULT the player was not put back as they were'); } if (picture && r.sheet) fs.writeFileSync(picture, Buffer.from(r.sheet.split(',')[1], 'base64')); await b.close(); s.close(); process.exit(bad ? 1 : 0);
