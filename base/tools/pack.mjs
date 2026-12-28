// Puts one game and the base side by side in a folder that can be served or shared: node base/tools/pack.mjs game out-folder
// Prints the files as the publishing tool wants them.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
const root = path.resolve(import.meta.dirname, '../..'),
  LEAVE = ['tools', 'server', 'starter', 'bench', 'game.json'];

// Which base this is: the last commit that touched it, and its day. "+" means it has changed since.
export function baseStamp() {
  if (process.env.BASE_STAMP) return process.env.BASE_STAMP;
  const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' }).trim();
  try {
    return (
      git('log', '-1', '--format=%h, %cs', '--', 'base') +
      (git('status', '--porcelain', '--', 'base') ? '+' : '')
    );
  } catch {
    return 'unknown';
  }
}
// Other folders a game loads from: those its page's import map names, such as "valley/": "../valley/". The base is always one.
const others = game => [
  ...new Set([
    'base',
    ...[
      ...fs
        .readFileSync(path.join(root, game, 'index.html'), 'utf8')
        .matchAll(/"([\w-]+)\/":\s*"(?:\.\.\/)+\1\/"/g),
    ].map(m => m[1]),
  ]),
];
// The files of the base, and of any other folder, that a game loads, found by following its page and its imports; the licence goes with three.js.
function reach(game) {
  const seen = new Set(),
    base = path.join(root, 'base'),
    names = others(game),
    go = f => {
      if (seen.has(f) || !fs.existsSync(f)) return;
      seen.add(f);
      const s = fs.readFileSync(f, 'utf8');
      for (const m of s.matchAll(
        /(?:from\s*|import\s*\(?\s*|new URL\(\s*|(?:src|href)=)["']([^"'\n]+)["']/g,
      )) {
        const n = m[1];
        if (names.includes(n.split('/')[0]) && n.includes('/')) go(path.join(root, n));
        else if (!/^[a-z]+:|^#|^\//i.test(n)) go(path.resolve(path.dirname(f), n));
      }
    };
  go(path.join(root, game, 'index.html'));
  seen.add(path.join(base, 'vendor/THREE-LICENSE.txt'));
  return seen;
}
export function pack(game, out) {
  const files = [],
    used = reach(game),
    copy = (from, to) => {
      for (const e of fs.readdirSync(from, { withFileTypes: true })) {
        const a = path.join(from, e.name);
        if (
          /^\./.test(e.name) ||
          LEAVE.includes(e.name) ||
          e.name.endsWith('.md') ||
          (used &&
            !e.isDirectory() &&
            from !== path.join(root, game) &&
            !a.startsWith(path.join(root, game) + path.sep) &&
            !used.has(a))
        )
          continue;
        const b = path.join(to, e.name);
        if (e.isDirectory()) copy(a, b);
        else {
          fs.mkdirSync(to, { recursive: true });
          fs.copyFileSync(a, b);
          files.push(b);
        }
      }
    };
  copy(path.join(root, game), out);
  for (const o of others(game)) copy(path.join(root, o), path.join(out, o));
  const i = path.join(out, 'index.html'),
    s = fs
      .readFileSync(i, 'utf8')
      .replace(new RegExp(`(\\.\\./)+(${others(game).join('|')})/`, 'g'), './$2/');
  fs.writeFileSync(
    i,
    s.replace('</head>', () => `<meta name="base" content="${baseStamp()}">\n</head>`),
  );
  return files.map(f => ({ as: path.relative(out, f), path: path.resolve(f) }));
}
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const [, , game, out] = process.argv;
  if (!game || !out || fs.existsSync(out)) {
    console.error('Give a game and a folder that does not exist yet');
    process.exit(1);
  }
  console.log(JSON.stringify(pack(game, out)));
}
