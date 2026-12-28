// The server's door: one address that gives out the game's files and takes the players' lines. Knows nothing of the game.
import http from 'http';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
const TYPES = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.txt': 'text/plain',
};

// room: { join(send, line) → { hear(data), leave() }, full(), status() }. files: the folder to give out. most: lines from one address.
// proxied: behind Cloudflare or the like, which says who is calling in a header. origins: other sites whose pages may join.
// WebSocketServer: from the ws package, which lives with whoever starts this.
export function host({
  WebSocketServer,
  room,
  files,
  port = 8080,
  bind = '0.0.0.0',
  most = 12,
  proxied = false,
  origins = [],
  page = s => s,
}) {
  const packed = new Map(),
    from = new Map(),
    root = path.resolve(files),
    counts = { up: 0, down: 0, dropped: 0 };
  // Every address inside the page carries a mark that changes with the files, so that no browser or go-between keeps old ones.
  let mark = 0;
  for (const f of fs
    .readdirSync(root, { recursive: true })
    .map(f => f.split(path.sep).join('/'))
    .filter(f => /\.(js|css)$/.test(f) && !/(^|\/)(\.|node_modules\/)/.test(f))
    .sort())
    mark = zlib.crc32(fs.readFileSync(path.join(root, f)), zlib.crc32(f, mark));
  mark = `/v-${mark.toString(36)}`;
  const get = name => {
    if (packed.has(name)) return packed.get(name);
    const f = path.join(root, name),
      type = TYPES[path.extname(f)];
    let e = null;
    if (
      type &&
      f.startsWith(root + path.sep) &&
      !name.split('/').some(p => p.startsWith('.')) &&
      fs.existsSync(f)
    ) {
      let d = fs.readFileSync(f);
      if (name.endsWith('/index.html'))
        d = Buffer.from(
          page(d.toString().replace('<head>', `<head><base href="${mark}${name.slice(0, -10)}">`)),
        );
      e = { type, d, z: zlib.gzipSync(d), tag: `"${zlib.crc32(d).toString(36)}"` };
      packed.set(name, e);
    }
    return e;
  };
  const web = http.createServer((q, r) => {
    let name;
    try {
      name = path.posix.normalize(decodeURIComponent(q.url.split('?')[0]));
    } catch {
      r.writeHead(400).end();
      return;
    }
    if (name.endsWith('/')) name += 'index.html';
    if (name === '/status') {
      r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(
        JSON.stringify(room.status()),
      );
      return;
    }
    const fixed = name.startsWith(mark + '/');
    name = name.replace(/^\/v-\w+(?=\/)/, '');
    const e = q.method === 'GET' || q.method === 'HEAD' ? get(name) : null;
    if (!e) {
      r.writeHead(404).end('Not here');
      return;
    }
    const h = {
      'content-type': e.type,
      etag: e.tag,
      'cache-control': fixed ? 'public, max-age=31536000, immutable' : 'no-store',
      'x-content-type-options': 'nosniff',
      vary: 'accept-encoding',
    };
    if (q.headers['if-none-match'] === e.tag) {
      r.writeHead(304, h).end();
      return;
    }
    const z = /gzip/.test(q.headers['accept-encoding'] ?? '');
    r.writeHead(200, z ? { ...h, 'content-encoding': 'gzip' } : h).end(
      q.method === 'HEAD' ? undefined : z ? e.z : e.d,
    );
  });
  const own = q => {
    const o = q.headers.origin;
    if (!o) return true;
    try {
      return new URL(o).host === q.headers.host || origins.includes(o);
    } catch {
      return false;
    }
  }; // no origin: not a web page, such as a desktop program
  const wss = new WebSocketServer({
    server: web,
    path: '/play',
    maxPayload: 2048,
    perMessageDeflate: false,
    verifyClient: ({ req }) => own(req),
  });
  wss.on('connection', (s, q) => {
    const who = (proxied && q.headers['cf-connecting-ip']) || q.socket.remoteAddress,
      n = (from.get(who) ?? 0) + 1;
    from.set(who, n);
    s.on('error', () => {});
    s.on('close', () => {
      const k = from.get(who) - 1;
      k > 0 ? from.set(who, k) : from.delete(who);
    });
    if (n > most) return s.close(4001, 'Too many players from one address');
    if (room.full()) return s.close(4002, 'The beach is full');
    q.socket.setNoDelay(true);
    // A line that cannot keep up misses positions, which are soon out of date anyway, but never news.
    const c = room.join(d => {
      if (s.readyState !== 1) return;
      const bin = typeof d !== 'string';
      if (bin && s.bufferedAmount > 48000) {
        counts.dropped++;
        return;
      }
      counts.down += d.length;
      s.send(d, { binary: bin });
    });
    let left = 150,
      t = Date.now();
    s.alive = true;
    s.on('pong', () => (s.alive = true));
    s.on('close', () => c.leave());
    s.on('message', (d, bin) => {
      const n = Date.now();
      left = Math.min(150, left + (n - t) * 0.09);
      t = n;
      counts.up += d.length;
      if (--left < 0) return s.close(4003, 'Too many messages');
      let m;
      try {
        m = bin ? new Uint8Array(d) : JSON.parse(d);
      } catch {
        return;
      }
      if (m && typeof m === 'object') c.hear(m);
    });
  });
  const beat = setInterval(() => {
    for (const s of wss.clients) {
      if (!s.alive) {
        s.terminate();
        continue;
      }
      s.alive = false;
      s.ping();
    }
  }, 15000);
  return new Promise(done =>
    web.listen(port, bind, () =>
      done({
        port: web.address().port,
        counts,
        wss,
        close: () => {
          clearInterval(beat);
          for (const s of wss.clients) s.terminate();
          wss.close();
          web.close();
          web.closeAllConnections();
        },
      }),
    ),
  );
}
