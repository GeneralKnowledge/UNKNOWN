// Hinterland for a few friends: node server.mjs. It gives out the game and keeps those who play it together, at one address.
// ADMIN and FRIEND are the two keys (16 letters or more, not the same): they go on the end of the link, after #k=. Without either the page is a game for one.
// PORT (8080), BIND (127.0.0.1), MOST players at once (8), KEPT: a file for the seed, the day and the weather, PROXIED=1 behind Cloudflare
// or the like, FILES: a folder made by base/tools/pack.mjs; without it the repository's own files are packed at the start.
import './base.mjs';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { WebSocketServer } from 'ws';
import { Room, RATE } from './room.mjs';
const { host } = await import('base/net/host.js');

export async function start({
  port = 8080,
  bind = '127.0.0.1',
  admin,
  friend,
  most = 8,
  kept,
  proxied,
  files,
} = {}) {
  if (!(admin?.length >= 16 && friend?.length >= 16 && admin !== friend))
    throw Error('Give ADMIN and FRIEND, two different keys of at least 16 letters');
  if (!files) {
    const { pack } = await import('../../base/tools/pack.mjs');
    files = fs.mkdtempSync(path.join(os.tmpdir(), 'hinterland-'));
    pack('hinterland', files);
  }
  let was = {};
  if (kept)
    try {
      was = JSON.parse(fs.readFileSync(kept, 'utf8'));
    } catch {
      /* the first time */
    }
  const room = new Room({ admin, friend, most, kept: was }),
    keep = () => {
      if (kept) {
        fs.writeFileSync(kept + '.new', JSON.stringify(room.kept()));
        fs.renameSync(kept + '.new', kept);
      }
    };
  keep();
  const web = await host({
    WebSocketServer,
    room,
    files,
    port,
    bind,
    proxied,
    most: 6,
    page: s =>
      s.replace(
        '</head>',
        '<meta name="company" content="same">\n<meta name="robots" content="noindex">\n<meta name="referrer" content="no-referrer">\n</head>',
      ),
  });
  let last = performance.now();
  const timer = setInterval(() => {
      const t = performance.now();
      room.step(Math.min(0.5, (t - last) / 1000));
      last = t;
    }, 1000 / RATE),
    saver = setInterval(keep, 30000);
  return {
    room,
    ...web,
    close: () => {
      clearInterval(timer);
      clearInterval(saver);
      keep();
      web.close();
    },
  };
}
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const E = process.env,
    s = await start({
      port: +(E.PORT ?? 8080),
      bind: E.BIND,
      admin: E.ADMIN,
      friend: E.FRIEND,
      most: +(E.MOST ?? 8),
      kept: E.KEPT,
      proxied: E.PROXIED === '1',
      files: E.FILES,
    });
  console.log(`Hinterland is on port ${s.port}`);
  for (const k of ['SIGINT', 'SIGTERM'])
    process.on(k, () => {
      s.close();
      process.exit(0);
    });
}
