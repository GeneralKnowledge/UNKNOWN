// Starts a new game on the base: node base/tools/new-game.mjs folder "Title"
import fs from 'fs';
import path from 'path';
const root = path.resolve(import.meta.dirname, '../..'),
  [, , name, title = name] = process.argv,
  to = path.join(root, name ?? '');
if (!/^[a-z][a-z0-9-]*$/.test(name ?? '') || fs.existsSync(to)) {
  console.error(name ? `${name}: use a new folder name in small letters` : 'Give a folder name');
  process.exit(1);
}
fs.cpSync(path.join(root, 'base/starter'), to, { recursive: true });
fs.writeFileSync(path.join(to, '.gdignore'), '');
fs.writeFileSync(path.join(to, 'game.json'), JSON.stringify({ title, checks: [] }, null, 2) + '\n');
const edit = (f, g) => {
    const p = path.join(to, f);
    fs.writeFileSync(p, g(fs.readFileSync(p, 'utf8')));
  },
  js = s => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'"),
  html = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
edit('index.html', s =>
  s.replaceAll('../../base/', '../base/').replace('<title>Starter', () => '<title>' + html(title)),
);
edit('js/main.js', s =>
  s
    .replace(
      /^\/\/ The smallest[^]*?\n(?=import)/,
      () => `// ${title}. What every game shares is in base/.\n`,
    )
    .replace("id: 'starter-1', title: 'Starter'", () => `id: '${name}-1', title: '${js(title)}'`)
    .replace("game: 'starter'", () => `game: '${name}'`),
);
console.log(`${name}/ is ready. See it: node base/tools/check.mjs ${name} --pictures /tmp/${name}`);
