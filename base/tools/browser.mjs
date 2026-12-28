// A folder served over http and a browser to open it in, for the tools.
import http from 'http';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const types = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm',
};

// Serves root on a free port. missing: collects what was asked for and is not there. Under /blob/ helpers may only be
// started from memory and under /alone/ not at all, as some places a game is shown will have it.
export async function serve(root, missing = []) {
  root = path.resolve(root);
  const s = http.createServer((q, r) => {
    const [, way, rest] = q.url.match(/^\/(blob|alone)(\/.*)$/) ?? [, '', q.url],
      name = decodeURIComponent(rest.split('?')[0]).replace(/\/$/, '/index.html'),
      f = path.join(root, name);
    fs.readFile(f, (e, d) => {
      if (e && name !== '/favicon.ico') missing.push(name);
      r.writeHead(e ? 404 : 200, {
        'content-type': types[path.extname(f)] ?? 'text/plain',
        ...(way && { 'content-security-policy': `worker-src ${way === 'blob' ? 'blob:' : "'none'"}` }),
      });
      r.end(d);
    });
  });
  await new Promise(done => s.listen(0, done));
  return { url: `http://localhost:${s.address().port}/`, missing, close: () => s.close() };
}
// There is no graphics card in the cloud: everything is drawn by the processor.
export const browser = () =>
  createRequire(import.meta.url)('playwright').chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
