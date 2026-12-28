// The beach, for real people: node server.mjs. It gives out the game and runs it, at one address.
// PORT (8080), BIND (0.0.0.0), MOST players (300), EACH: most from one address (30), FILL: how many turtles there should be on the beach,
// the rest led by the computer (200, or 0 for people only), PROXIED=1 behind Cloudflare or the like, FILES: a folder made by
// base/tools/pack.mjs; without it the repository's own files are packed at the start.
import './base.mjs';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { WebSocketServer } from 'ws';
const { company } = await import('../js/shared/bot.js'),
  { Room } = await import('../js/shared/room.js'),
  { STEP } = await import('../js/shared/move.js'),
  { host } = await import('base/net/host.js');

// Steps the room thirty times a second, catching up after a stumble but not after a long sleep.
export async function start({
  port = 8080,
  bind,
  most = 300,
  proxied,
  files,
  origins,
  fill = 0,
  ...rules
} = {}) {
  if (!files) {
    const { pack } = await import('../../base/tools/pack.mjs');
    files = fs.mkdtempSync(path.join(os.tmpdir(), 'turtle-'));
    pack('turtle', files);
  }
  const room = new Room({ most, ...rules }),
    web = await host({
      WebSocketServer,
      room,
      files,
      port,
      bind,
      proxied,
      origins,
      most: rules.each ?? 12,
      page: s => s.replace('</head>', '<meta name="turtle-server" content="same">\n</head>'),
    });
  // Turtles led by the computer make up the numbers while there are few people, and leave as more arrive.
  const led = company(room, 0),
    crew = () => {
      let n = 0;
      for (const p of room.players.values()) if (!p.bot && p.ready && !p.ghost) n++;
      led.size(n ? Math.max(0, fill - n) : 0);
    };
  let last = performance.now(),
    owed = 0;
  const late = { worst: 0, n: 0 },
    timer = setInterval(() => {
      const t = performance.now(),
        d = (t - last) / 1000;
      last = t;
      owed = Math.min(0.5, owed + d);
      if (d > 0.1) {
        late.n++;
        late.worst = Math.max(late.worst, d);
      }
      while (owed >= STEP) {
        owed -= STEP;
        if (room.tick % 10 === 0) crew();
        led.step(STEP);
        room.step();
      }
    }, 8);
  return {
    room,
    late,
    ...web,
    close: () => {
      clearInterval(timer);
      web.close();
    },
  };
}
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const E = process.env,
    s = await start({
      port: +(E.PORT ?? 8080),
      bind: E.BIND ?? '0.0.0.0',
      most: +(E.MOST ?? 300),
      each: +(E.EACH ?? 30),
      fill: +(E.FILL ?? 200),
      proxied: E.PROXIED === '1',
      files: E.FILES,
      origins: E.ORIGINS?.split(',') ?? [],
    });
  console.log(`Turtle Day is on port ${s.port}`);
  for (const k of ['SIGINT', 'SIGTERM'])
    process.on(k, () => {
      s.close();
      process.exit(0);
    });
}
