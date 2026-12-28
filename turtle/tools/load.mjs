// Fills a beach with connections and says how it bears up: node turtle/tools/load.mjs [players 100] [seconds 40] [talking 10] [ws://address/play]
// Each is a real connection that sends what a page sends and reads all it is told, but nobody is at the controls. With no
// address it starts a server of its own, in another process.
import '../server/base.mjs';
import { fork } from 'child_process';
import { createRequire } from 'module';
const WebSocket = createRequire(new URL('../server/package.json', import.meta.url))('ws'),
  { VERSION, packInput, packVoice, readSnap, round } = await import('../js/shared/wire.js'),
  { Bot } = await import('../js/shared/bot.js'),
  { DEAD, SAFE } = await import('../js/shared/move.js');
const [, , n = 100, secs = 40, talkers = 10, at] = process.argv;
let url = at,
  kid;
if (process.send && process.argv[2] === 'server') {
  const { start } = await import('../server/server.mjs'),
    s = await start({
      port: 0,
      bind: '127.0.0.1',
      most: 600,
      each: 1000,
      hatch: 4,
      fill: +(process.env.FILL ?? 0),
    });
  let c0 = process.cpuUsage(),
    t0 = performance.now();
  process.send({ port: s.port });
  process.on('message', m => {
    if (m === 'zero') {
      c0 = process.cpuUsage();
      t0 = performance.now();
      s.counts.up = s.counts.down = s.counts.dropped = 0;
      s.late.n = s.late.worst = 0;
      s.room.worst = 0;
      return;
    }
    const c = process.cpuUsage(c0);
    process.send({
      cpu: (c.user + c.system) / 10 / (performance.now() - t0),
      step: s.room.cost,
      ...s.counts,
      late: s.late,
      mem: process.memoryUsage().rss / 1048576,
      ...s.room.status(),
    });
  });
} else {
  const ask = m =>
    new Promise(r => {
      kid.once('message', r);
      kid.send(m);
    });
  if (!url) {
    kid = fork(import.meta.filename, ['server']);
    url = `ws://127.0.0.1:${(await new Promise(r => kid.once('message', r))).port}/play`;
  }
  const all = [],
    stats = { snaps: 0, voices: 0, gap: [], sized: [], errors: 0, crowd: [] },
    scrap = new Uint8Array(100);
  for (let i = 0; i < n; i++) {
    const s = new WebSocket(url);
    s.binaryType = 'nodebuffer';
    const p = { s, b: new Bot(), seq: 0, me: null, now: 0, last: 0, talks: i < talkers };
    all.push(p);
    s.on('error', () => stats.errors++);
    s.on('close', () => (p.gone = true));
    s.on('open', () =>
      s.send(
        JSON.stringify({
          t: 'hello',
          v: VERSION,
          name: `Test ${i}`,
          look: [i % 10, i % 3, i % 5],
          opus: true,
        }),
      ),
    );
    s.on('message', (d, bin) => {
      if (!bin) return;
      if (d[0] === 3) {
        const q = readSnap(d),
          t = performance.now();
        p.me = q.me;
        p.now = q.now;
        p.hunted = q.gulls.some(g => g.target === p.id && g.state === 2);
        if (stats.on) {
          stats.snaps++;
          stats.sized.push(d.length);
          stats.crowd.push(q.turtles.length);
          if (p.last) stats.gap.push(t - p.last);
        }
        p.last = t;
      } else if (d[0] === 2 && stats.on) stats.voices++;
    });
    if (i % 25 === 24) await new Promise(r => setTimeout(r, 60));
  }
  let k = 0;
  const timer = setInterval(() => {
      k++;
      for (const p of all) {
        if (p.gone || !p.me || p.s.readyState !== 1) continue;
        if (p.me.state < DEAD) {
          const a = [0, 1].map(() => round(p.b.think(1 / 30, p.me, p.now, p.hunted)));
          p.s.send(packInput(p.seq + 1, a));
          p.seq = (p.seq + 2) & 65535;
        }
      }
    }, 1000 / 15),
    chat = setInterval(() => {
      for (const p of all) if (p.talks && !p.gone && p.s.readyState === 1) p.s.send(packVoice(1, scrap));
    }, 40);
  await new Promise(r => setTimeout(r, 7000));
  if (kid) kid.send('zero');
  stats.on = true;
  await new Promise(r => setTimeout(r, secs * 1000));
  stats.on = false;
  clearInterval(timer);
  clearInterval(chat);
  const r = kid ? await ask('tell') : {},
    sort = a => a.sort((x, y) => x - y),
    pc = (a, q) => (a.length ? a[Math.floor((a.length - 1) * q)] : 0);
  sort(stats.gap);
  sort(stats.sized);
  const lost = all.filter(p => p.gone).length,
    res = {
      connected: all.length - lost,
      lost,
      errors: stats.errors,
      snapshotsEachSecond: +(stats.snaps / secs / n).toFixed(1),
      gapMs: {
        usual: Math.round(pc(stats.gap, 0.5)),
        slowest1in100: Math.round(pc(stats.gap, 0.99)),
        worst: Math.round(pc(stats.gap, 1)),
      },
      snapBytes: { usual: pc(stats.sized, 0.5), most: pc(stats.sized, 1) },
      voiceScrapsHeard: stats.voices,
      ...(kid && {
        serverCpuPercentOfOneCore: Math.round(r.cpu),
        stepMs: +r.step.toFixed(2),
        outKbitPerPlayer: Math.round((r.down * 8) / 1000 / secs / n),
        outMbit: +((r.down * 8) / 1e6 / secs).toFixed(1),
        inKbitPerPlayer: Math.round((r.up * 8) / 1000 / secs / n),
        dropped: r.dropped,
        stumbles: r.late.n,
        memoryMb: Math.round(r.mem),
        crawling: r.crawling,
      }),
    };
  console.log(JSON.stringify(res, null, 1));
  for (const p of all) p.s.terminate();
  kid?.kill();
  process.exit(0);
}
