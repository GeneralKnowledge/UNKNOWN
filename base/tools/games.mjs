// Which games stand on the base. A game is a folder with a game.json:
// { "title", "link", "live": the commit its link shows, "hold": why it must not be published yet, "checks": [its own commands],
// "uses": [other games' folders it loads from], "keeps": what makes a save worth keeping, where a few steps are not enough }
import fs from 'fs';
import path from 'path';
export const root = path.resolve(import.meta.dirname, '../..');
export const games = () =>
  fs
    .readdirSync(root, { withFileTypes: true })
    .filter(e => e.isDirectory() && fs.existsSync(path.join(root, e.name, 'game.json')))
    .map(e => ({
      name: e.name,
      ...JSON.parse(fs.readFileSync(path.join(root, e.name, 'game.json'), 'utf8')),
    }));
// Changes one thing in a game.json and leaves the rest as it was.
export function note(name, change) {
  const f = path.join(root, name, 'game.json'),
    g = { ...JSON.parse(fs.readFileSync(f, 'utf8')), ...change };
  for (const k in g) if (g[k] === null) delete g[k];
  fs.writeFileSync(f, JSON.stringify(g, null, 2) + '\n');
}
