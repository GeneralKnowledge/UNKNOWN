// A robot plays every mix that changes the rules and has to win it: node picker/tools/robot.mjs [places per mix] [part of a name]
// Looks, time of day and company change nothing here, so 3D and 2D share a result. Worlds only differ in land and weight.
import { register } from 'node:module';
import { spawn } from 'node:child_process';
register(
  'data:text/javascript,' +
    encodeURIComponent(
      `export const resolve=(s,c,n)=>n(s.startsWith('base/')?${JSON.stringify(new URL('../../', import.meta.url).href)}+s:s,c)`,
    ),
);
const { LIST, mend, name } = await import('../js/mix.js'),
  { Sim } = await import('../js/sim.js'),
  { Bot } = await import('../js/bot.js');
const seeds = +(process.argv[2] ?? 1),
  only = process.argv[3],
  share = process.argv[4],
  of = id => LIST.find(g => g.id === id).of.map(o => o[0]),
  kinds = of('does'),
  lost = {};
let n = 0,
  bad = 0,
  slack = 9;
export function play(mix, seed) {
  const s = new Sim(mix, seed),
    b = new Bot(s),
    most = s.left ?? 400;
  while (!s.over && s.time < most + 1) s.step(1 / 60, b.want(1 / 60));
  return s;
}
if (!share && !only) {
  // each view on its own processor
  const all = await Promise.all(
    of('view').map(
      v =>
        new Promise(done => {
          let o = '';
          const c = spawn(process.execPath, [import.meta.filename, String(seeds), `.${v}.`, 'share']);
          c.stdout.on('data', d => (o += d));
          c.stderr.on('data', d => (o += d));
          c.on('close', code => {
            process.stdout.write(o);
            done([code, ...(o.match(/(\d+) of (\d+) won/) ?? [0, 0, 0]).slice(1).map(Number)]);
          });
        }),
    ),
  );
  console.log(`In all ${all.reduce((a, r) => a + r[1], 0)} of ${all.reduce((a, r) => a + r[2], 0)} won`);
  process.exit(all.some(r => r[0]) ? 1 : 0);
}
for (const view of of('view'))
  for (const who of of('who'))
    for (const world of of('world'))
      for (const hard of of('hard'))
        for (let bits = 1; bits < 2 ** kinds.length; bits++)
          for (let seed = 0; seed < seeds; seed++) {
            const mix = mend({ view, who, world, hard, does: kinds.filter((_, i) => (bits >> i) & 1) }),
              id = name(mix);
            if (only && !only.split(',').every(o => id.includes(o))) continue;
            n++;
            let s, why;
            try {
              s = play(mix, (seed * 0.377 + 0.11) % 1);
              why = s.over;
            } catch (e) {
              why = e.message;
            }
            if (s?.over === 'won') {
              if (s.left !== null) slack = Math.min(slack, s.left / s.level.time);
              continue;
            }
            bad++;
            const key = `${view} ${who} ${why ?? 'not finished'}`;
            (lost[key] ??= []).push(
              `${id} #${seed} ${s ? JSON.stringify(s.done) + '/' + JSON.stringify(s.level.need) + ` pad ${s.pad} at ${[s.st.x, s.st.y, s.st.z].map(v => v.toFixed(1))} hearts ${s.hearts}` : ''}`,
            );
          }
for (const k in lost) console.log(`${k}: ${lost[k].length}\n   ${lost[k].slice(0, 3).join('\n   ')}`);
console.log(`${n - bad} of ${n} won`);
process.exitCode = bad ? 1 : 0;
