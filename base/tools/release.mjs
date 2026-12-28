// Which published games are behind, and sending them what is new.
//   node base/tools/release.mjs                 what each game's link still lacks
//   node base/tools/release.mjs out [game ...]  checks every game in full, then lays out the ones that are behind, ready to publish
//   node base/tools/release.mjs --done game     after publishing: notes in its game.json that its link shows this commit
// Works from what is committed. A game on "hold" (unfinished work) goes out as it was last published, on the new base:
// it gets the fixes and none of the unfinished work.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync, spawnSync } from 'child_process';
import { games, note, root } from './games.mjs';
const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', maxBuffer: 1e9 }).trim(),
  args = process.argv.slice(2),
  all = games();

if (args[0] === '--done') {
  const g = all.find(g => g.name === args[1]);
  if (!g) {
    console.error('Which game?');
    process.exit(1);
  }
  const head = git('rev-parse', '--short', 'HEAD');
  note(g.name, g.hold && g.live ? { base: head } : { live: head, base: null });
  console.log(
    `${g.name}: its link shows ${g.hold && g.live ? 'the template of ' : ''}${head}. Commit ${g.name}/game.json.`,
  );
  process.exit();
}
// uses: other games whose files it loads. A change to one of those is a change to it.
// live: the commit its own files are from. base: the commit its base is from, where that is another.
const own = a => [a, `:(exclude)${a}/game.json`, `:(exclude)${a}/README.md`, `:(exclude)${a}/tools`],
  base = ['base', ':(exclude)base/README.md', ':(exclude)base/tools', ':(exclude)base/starter'];
const since = (from, paths) => +git('rev-list', '--count', '--no-merges', `${from}..HEAD`, '--', ...paths);
for (const g of all) {
  g.lacks = g.live
    ? { base: since(g.base ?? g.live, base), own: since(g.live, [g.name, ...(g.uses ?? [])].flatMap(own)) }
    : null;
  g.behind = !!g.lacks && (g.lacks.base > 0 || (g.lacks.own > 0 && !g.hold));
  console.log(
    `${g.name.padEnd(12)} ${!g.live ? 'not published yet' : g.lacks.base || g.lacks.own ? `behind: ${g.lacks.base} changes to the template, ${g.lacks.own} of its own` : 'up to date'}${g.hold ? ` (on hold: ${g.hold})` : ''}`,
  );
}
const [out, ...only] = args;
if (!out) process.exit();
if (fs.existsSync(out)) {
  console.error(`${out} exists already`);
  process.exit(1);
}
if (git('status', '--porcelain')) {
  console.error('Commit first: a release is made from what is committed.');
  process.exit(1);
}
const send = all.filter(g => (only.length ? only.includes(g.name) : g.behind) && (!g.hold || g.live));
if (!send.length) {
  console.log('Nothing to send.');
  process.exit();
}

const tree = fs.mkdtempSync(path.join(os.tmpdir(), 'release-')),
  lay = (commit, ...paths) =>
    execFileSync('tar', ['-x', '-C', tree], {
      input: execFileSync('git', ['-C', root, 'archive', commit, ...paths], { maxBuffer: 1e9 }),
    });
try {
  lay('HEAD', 'base', ...all.map(g => g.name));
  for (const g of all)
    if (g.hold && g.live) {
      fs.rmSync(path.join(tree, g.name), { recursive: true });
      lay(g.live, g.name);
      fs.copyFileSync(path.join(root, g.name, 'game.json'), path.join(tree, g.name, 'game.json'));
    }
  const env = { ...process.env, BASE_STAMP: git('log', '-1', '--format=%h, %cs', '--', 'base') },
    run = (tool, ...a) =>
      spawnSync('node', [path.join(tree, 'base/tools', tool), ...a], {
        env,
        encoding: 'utf8',
        maxBuffer: 1e9,
        stdio: ['ignore', 'pipe', 'inherit'],
      });
  // Unfinished work was checked where it was made; here it is what goes out that counts.
  const c = run('check.mjs', '--full');
  console.log(c.stdout.trim());
  if (c.status) {
    process.exitCode = 1;
    throw 0;
  }
  for (const g of send) {
    const to = path.resolve(out, g.name);
    const p = run('pack.mjs', g.name, to);
    if (p.status) throw Error(p.stdout);
    fs.writeFileSync(path.resolve(out, g.name + '.json'), p.stdout);
    console.log(
      `\n${g.title}: publish the files listed in ${path.join(out, g.name + '.json')} ${g.slug ? `to ${g.slug}, mode replace` : 'as a new page, then put its link and slug in game.json'}. Then: node base/tools/release.mjs --done ${g.name}`,
    );
  }
} catch (e) {
  if (e) throw e;
} finally {
  fs.rmSync(tree, { recursive: true, force: true });
}
