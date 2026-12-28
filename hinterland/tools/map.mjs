// The map from above, and whether the four lands agree about it: node hinterland/tools/map.mjs [picture.ppm] [middle x] [middle z] [metres across] [dots across]
import { registerHooks } from 'node:module';
import fs from 'node:fs';
const root = new URL('../../', import.meta.url).href;
registerHooks({
  resolve: (s, c, next) =>
    /^(base|desert|ashlar|valley|weald)\//.test(s) ? { url: root + s, shortCircuit: true } : next(s, c),
});
const M = await import('../js/map.js'),
  { shares, NAMES } = await import('../js/lands.js'),
  [, , file, X = 1500, Z = 1500, W = 16000, N = 700] = process.argv,
  faults = [];
const own = {
  erg: await import('desert/js/world.js'),
  ashlar: await import('ashlar/js/land.js'),
  verdure: await import('valley/js/land.js'),
  weald: await import('weald/js/land.js'),
};
const { placedAt } = own.erg,
  { realmsNear } = await import('ashlar/js/realm.js'),
  { shiresNear } = await import('weald/js/shire.js'),
  { sites } = own.verdure,
  { homes } = await import('valley/js/folk.js');
if (file) {
  const n = +N,
    s = W / n,
    x0 = X - W / 2,
    z0 = Z - W / 2,
    px = Buffer.alloc(n * n * 3),
    H = new Float32Array(n * n),
    t = performance.now();
  let k = 0;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++, k++) {
      const x = x0 + i * s,
        z = z0 + j * s,
        h = (H[k] = M.sample(x, z, 0)),
        { hue, rock } = M.out,
        up = j ? h - H[k - n] : 0,
        left = i ? h - H[k - 1] : 0,
        l = Math.max(0.35, Math.min(1.5, 1 - ((up + left) / s) * 0.9));
      let c = hue < 0 ? [205, 165, 105] : [110 - 85 * hue, 140 - 65 * hue, 60 - 25 * hue];
      if (hue < 0 && hue > -1) c = c.map((v, q) => v * -hue + [110, 140, 60][q] * (1 + hue));
      if (rock > 0.3) c = [130, 115, 100];
      if (rock > 0.1 && rock < 0.27) c = [235, 215, 170];
      if (M.water(x, z) > h) c = [50, 110, 170];
      for (let q = 0; q < 3; q++) px[k * 3 + q] = Math.min(255, c[q] * l);
    }
  console.log(`${(((performance.now() - t) / n / n) * 1000).toFixed(1)} microseconds a dot`);
  const dot = (x, z, c, r = 3) => {
    for (let a = -r; a <= r; a++)
      for (let b = -r; b <= r; b++) {
        const i = Math.round((x - x0) / s) + a,
          j = Math.round((z - z0) / s) + b;
        if (i >= 0 && j >= 0 && i < n && j < n)
          c.forEach((v, q) => {
            px[(j * n + i) * 3 + q] = v;
          });
      }
  };
  for (let i = 0; i < 15; i++) {
    const d = placedAt(i);
    dot(d.x, d.z, [255, 40, 200]);
  }
  for (const r of realmsNear(+X, +Z, W / 2)) {
    for (const p of r.places) dot(p.x, p.z, [230, 30, 30]);
    for (const q of r.ruins) dot(q.x, q.z, [40, 40, 40], 1);
  }
  for (const r of shiresNear(+X, +Z, W / 2)) {
    for (const p of r.places) dot(p.x, p.z, [255, 240, 60]);
    for (const q of r.ruins) dot(q.x, q.z, [240, 240, 240], 1);
  }
  for (const p of homes) dot(p.x, p.z, [255, 130, 0]);
  for (const p of sites) dot(p.x, p.z, [240, 240, 255], 2);
  fs.writeFileSync(file, Buffer.concat([Buffer.from(`P6 ${n} ${n} 255\n`), px]));
}
// What each land believes the height to be is what it is, and nothing jumps.
let worst = 0;
for (let k = 0; k < 60000; k++) {
  const x = (Math.random() - 0.4) * 24000,
    z = (Math.random() - 0.4) * 20000,
    w = [...shares(x, z)],
    g = w.indexOf(Math.max(...w)),
    h = M.sample(x, z, 0),
    o = NAMES[g] === 'erg' ? own.erg.sample(x, z, 0) : own[NAMES[g]].sample(x, z);
  if (Math.abs(h - o) > 0.02)
    faults.push(`${NAMES[g]} at ${x | 0}, ${z | 0} thinks ${o.toFixed(2)}, and it is ${h.toFixed(2)}`);
  const sum = w[0] + w[1] + w[2] + w[3];
  if (Math.abs(sum - 1) > 1e-6 || !Number.isFinite(h + M.out.hue + M.out.rock))
    faults.push(`at ${x | 0}, ${z | 0}: shares ${w}, ${h}, ${M.out.hue}`);
  if (w[g] < 0.99) worst = Math.max(worst, Math.abs(M.sample(x + 1, z, 0) - h));
}
console.log(`The steepest metre on a border climbs ${worst.toFixed(2)} m.`);
console.log(faults.length ? faults.slice(0, 12).join('\n') + `\n${faults.length} faults` : 'No faults.');
process.exit(faults.length ? 1 : 0);
