// Puts one game and the base side by side in a folder that can be served or shared: node base/tools/pack.mjs game out-folder
// Prints the files as the publishing tool wants them.
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
const root = path.resolve(import.meta.dirname, '../..'), LEAVE = ['tools', 'server', 'starter', 'bench', 'game.json'];

// Which base this is: the last commit that touched it, and its day. "+" means it has changed since.
export function baseStamp() {
  if (process.env.BASE_STAMP) return process.env.BASE_STAMP;
  const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' }).trim();
  try { return git('log', '-1', '--format=%h, %cs', '--', 'base') + (git('status', '--porcelain', '--', 'base') ? '+' : ''); } catch { return 'unknown'; }
}
// The files of the base a game loads, found by following its page and its imports; the licence goes with three.js.
function reach(game) {
  const seen = new Set(), base = path.join(root, 'base'), go = f => {
    if (seen.has(f) || !fs.existsSync(f)) return; seen.add(f); const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(/(?:from\s*|import\s*\(?\s*|new URL\(\s*|(?:src|href)=)["']([^"'\n]+)["']/g)) { const n = m[1]; if (n.startsWith('base/')) go(path.join(base, n.slice(5))); else if (!/^[a-z]+:|^#|^\//i.test(n)) go(path.resolve(path.dirname(f), n)); }
  };
  go(path.join(root, game, 'index.html')); seen.add(path.join(base, 'vendor/THREE-LICENSE.txt')); return seen;
}
export function pack(game, out) {
  const files = [], used = reach(game), copy = (from, to) => { for (const e of fs.readdirSync(from, { withFileTypes: true })) { const a = path.join(from, e.name); if (/^\./.test(e.name) || LEAVE.includes(e.name) || e.name.endsWith('.md') || used && !e.isDirectory() && a.startsWith(path.join(root, 'base') + path.sep) && !used.has(a)) continue; const b = path.join(to, e.name); if (e.isDirectory()) copy(a, b); else { fs.mkdirSync(to, { recursive: true }); fs.copyFileSync(a, b); files.push(b); } } };
  copy(path.join(root, game), out); copy(path.join(root, 'base'), path.join(out, 'base'));
  const i = path.join(out, 'index.html'), s = fs.readFileSync(i, 'utf8').replace(/(\.\.\/)+base\//g, './base/');
  fs.writeFileSync(i, s.replace('</head>', () => `<meta name="base" content="${baseStamp()}">\n</head>`));
  return files.map(f => ({ as: path.relative(out, f), path: path.resolve(f) }));
}
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const [, , game, out] = process.argv; if (!game || !out || fs.existsSync(out)) { console.error('Give a game and a folder that does not exist yet'); process.exit(1); }
  console.log(JSON.stringify(pack(game, out)));
}
