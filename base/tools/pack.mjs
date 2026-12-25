// Puts one game and the base side by side in a folder that can be served or shared: node base/tools/pack.mjs game out-folder
import fs from 'fs'; import path from 'path';
const root = path.resolve(import.meta.dirname, '../..'), [, , game, out] = process.argv; if (!game || !out || fs.existsSync(out)) { console.error('Give a game and a folder that does not exist yet'); process.exit(1); }
const files = []; const copy = (from, to) => { for (const e of fs.readdirSync(from, { withFileTypes: true })) { if (/^\./.test(e.name) || ['tools', 'starter', 'bench'].includes(e.name) || e.name.endsWith('.md')) continue; const a = path.join(from, e.name), b = path.join(to, e.name); if (e.isDirectory()) copy(a, b); else { fs.mkdirSync(to, { recursive: true }); fs.copyFileSync(a, b); files.push(b); } } };
copy(path.join(root, game), out); copy(path.join(root, 'base'), path.join(out, 'base'));
const i = path.join(out, 'index.html'); fs.writeFileSync(i, fs.readFileSync(i, 'utf8').replaceAll('../base/', './base/'));
console.log(JSON.stringify(files.map(f => ({ as: path.relative(out, f), path: path.resolve(f) }))));
