// Turns openly licensed animation clips (glTF, Mesh2Motion's human skeleton) into base/moves-data.js: how a body of ours is held, moment by moment.
//   node base/tools/moves.mjs <folder with skeleton.glb and clips/*.glb> <three's meshopt_decoder.module.js>
// Where the clips come from and what may be done with them: base/moves.md. Only wanted for adding clips; games use the result.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [dir, dec] = process.argv.slice(2);
const { MeshoptDecoder } = await import(pathToFileURL(path.resolve(dec)));
await MeshoptDecoder.ready;
// ---- small sums with turns
const mul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ],
  inv = q => [-q[0], -q[1], -q[2], q[3]];
const turn = (q, v) => {
    const p = mul(mul(q, [...v, 0]), inv(q));
    return [p[0], p[1], p[2]];
  },
  unit = v => {
    const l = Math.hypot(...v) || 1;
    return v.map(x => x / l);
  },
  sub = (a, b) => a.map((x, i) => x - b[i]),
  add = (a, b) => a.map((x, i) => x + b[i]);
const between = (a, b) => {
    const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    return unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], 1 + d]);
  },
  nlerp = (a, b, t) => {
    const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
    return unit(a.map((x, i) => x + (b[i] * s - x) * t));
  };
// ---- glTF
const KIND = {
    5120: Int8Array,
    5121: Uint8Array,
    5122: Int16Array,
    5123: Uint16Array,
    5125: Uint32Array,
    5126: Float32Array,
  },
  SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function open(file) {
  const b = fs.readFileSync(file),
    n = b.readUInt32LE(12),
    j = JSON.parse(b.subarray(20, 20 + n)),
    bin = b.subarray(28 + n),
    views = {};
  const view = i =>
    (views[i] ??= (() => {
      const v = j.bufferViews[i],
        e = v.extensions?.EXT_meshopt_compression;
      if (!e) return new Uint8Array(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
      const out = new Uint8Array(e.count * e.byteStride);
      MeshoptDecoder.decodeGltfBuffer(
        out,
        e.count,
        e.byteStride,
        new Uint8Array(bin.subarray(e.byteOffset ?? 0, (e.byteOffset ?? 0) + e.byteLength)),
        e.mode,
        e.filter,
      );
      return out;
    })());
  const read = i => {
    const a = j.accessors[i],
      T = KIND[a.componentType],
      k = SIZE[a.type],
      v = j.bufferViews[a.bufferView],
      raw = view(a.bufferView),
      step = v.byteStride ?? v.extensions?.EXT_meshopt_compression?.byteStride ?? T.BYTES_PER_ELEMENT * k,
      w = T.BYTES_PER_ELEMENT,
      d = new DataView(raw.buffer),
      get = {
        5126: 'getFloat32',
        5122: 'getInt16',
        5120: 'getInt8',
        5121: 'getUint8',
        5123: 'getUint16',
        5125: 'getUint32',
      }[a.componentType],
      max = { 5122: 32767, 5120: 127, 5121: 255, 5123: 65535 }[a.componentType] ?? 1,
      st = a.type === 'SCALAR' ? w : Math.max(step, w * k),
      o = [];
    for (let n = 0; n < a.count; n++) {
      const r = [];
      for (let c = 0; c < k; c++) {
        const x = d[get]((a.byteOffset ?? 0) + n * st + c * w, true);
        r.push(a.normalized ? Math.max(-1, x / max) : x);
      }
      o.push(k === 1 ? r[0] : r);
    }
    return o;
  };
  return { j, read };
}
const S = open(path.join(dir, 'skeleton.glb')).j,
  id = Object.fromEntries(S.nodes.map((n, i) => [n.name, i])),
  parent = {};
S.nodes.forEach((n, i) =>
  n.children?.forEach(c => {
    parent[c] = i;
  }),
);
// Everything in the world of the skeleton: where each bone is and how it is turned. Theirs faces +z, ours -z.
function world(local) {
  const done = {},
    go = i =>
      (done[i] ??= (() => {
        const n = local(i),
          p = parent[i];
        if (p === undefined) return { q: n.r, p: n.t };
        const P = go(p);
        return { q: mul(P.q, n.r), p: add(P.p, turn(P.q, n.t)) };
      })());
  return k => go(id[k]);
}
const rest = i => ({ r: S.nodes[i].rotation ?? [0, 0, 0, 1], t: S.nodes[i].translation ?? [0, 0, 0] }),
  R0 = world(rest),
  flip = v => [-v[0], v[1], -v[2]],
  flipQ = q => [-q[0], q[1], -q[2], q[3]];
// ours: name, their bone, the bone at its far end, and which way it points in our rest pose (nothing: left as it is)
export const BONES = [
  ['hips', 'pelvis'],
  ['thighL', 'thigh_l', 'calf_l', [0, -1, 0]],
  ['thighR', 'thigh_r', 'calf_r', [0, -1, 0]],
  ['shinL', 'calf_l', 'foot_l', [0, -1, 0]],
  ['shinR', 'calf_r', 'foot_r', [0, -1, 0]],
  ['armL', 'upperarm_l', 'lowerarm_l', [-0.1, -0.995, 0]],
  ['armR', 'upperarm_r', 'lowerarm_r', [0.1, -0.995, 0]],
  ['foreL', 'lowerarm_l', 'hand_l', [-0.04, -0.999, 0]],
  ['foreR', 'lowerarm_r', 'hand_r', [0.04, -0.999, 0]],
  ['head', 'head'],
  ['chest', 'spine_03'],
  ['handL', 'hand_l', 'middle_01_l', [0, -1, 0]],
  ['handR', 'hand_r', 'middle_01_r', [0, -1, 0]],
  ['footL', 'foot_l'],
  ['footR', 'foot_r'],
];
const fit = BONES.map(([, a, b, d]) => {
    const q = inv(flipQ(R0(a).q)),
      far = d && unit(flip(sub(R0(b).p, R0(a).p)));
    return { a, back: q, set: d ? between(unit(d), far) : [0, 0, 0, 1] };
  }),
  LEG = 0.85 / (R0('thigh_l').p[1] - R0('foot_l').p[1]),
  hip0 = flip(R0('pelvis').p);
console.error(
  'rest: hips',
  hip0.map(x => +x.toFixed(3)),
  'upper arm points',
  unit(flip(sub(R0('lowerarm_l').p, R0('upperarm_l').p))).map(x => +x.toFixed(2)),
  'leg scale',
  LEG.toFixed(3),
);
const clips = {},
  data = [];
let frames = 0;
for (const f of fs
  .readdirSync(path.join(dir, 'clips'))
  .filter(f => f.endsWith('.glb'))
  .sort()) {
  const name = f.slice(0, -4),
    g = open(path.join(dir, 'clips', f)),
    A = g.j.animations[0],
    ch = A.channels.map(c => ({
      bone: id[g.j.nodes[c.target.node].name],
      path: c.target.path,
      t: g.read(A.samplers[c.sampler].input),
      v: g.read(A.samplers[c.sampler].output),
    })),
    long = Math.max(...ch.map(c => c.t.at(-1))),
    quick =
      /^(sword|dagger|spear|one-hand-slash|two-|punch|hit|kick|melee|roll|dodge|jump|chop|weapon|sprint|jog|polearm-run)/.test(
        name,
      ),
    fps = quick ? 24 : /^walk/.test(name) ? 18 : 10,
    n = Math.max(2, Math.round(long * fps) + 1),
    by = {};
  for (const c of ch) (by[c.bone] ??= {})[c.path] = c;
  const at = (c, t) => {
    if (!c) return null;
    let i = 0;
    while (i < c.t.length - 2 && c.t[i + 1] < t) i++;
    if (c.t.length < 2) return c.v[0];
    const u = Math.max(0, Math.min(1, (t - c.t[i]) / (c.t[i + 1] - c.t[i] || 1)));
    return c.v[0].length === 4
      ? nlerp(c.v[i], c.v[i + 1], u)
      : c.v[i].map((x, k) => x + (c.v[i + 1][k] - x) * u);
  };
  const feet = [],
    was = [];
  for (let k = 0; k < n; k++) {
    const t = (k / (n - 1)) * long,
      W = world(i => ({ r: at(by[i]?.rotation, t) ?? rest(i).r, t: at(by[i]?.translation, t) ?? rest(i).t })),
      h = flip(W('pelvis').p);
    data.push(...h.map((x, i) => Math.round((x - hip0[i]) * LEG * 8192)));
    fit.forEach((b, i) => {
      let q = unit(mul(mul(flipQ(W(b.a).q), b.back), b.set));
      if (was[i] && q[0] * was[i][0] + q[1] * was[i][1] + q[2] * was[i][2] + q[3] * was[i][3] < 0)
        q = q.map(x => -x);
      was[i] = q;
      data.push(...q.map(x => Math.round(x * 32767)));
    });
    feet.push(['foot_l', 'foot_r'].map(b => flip(W(b).p)));
  }
  // How fast the ground goes by under it, and when in the round the left foot comes down.
  let speed = 0,
    beat = 0;
  if (/^(walk|jog|sprint|polearm-run)/.test(name)) {
    const v = [0, 1].map(s => {
      const z = feet.map(f => f[s][2]),
        lo = z.indexOf(Math.min(...z)),
        hi = z.indexOf(Math.max(...z)),
        go = ((/backwards/.test(name) ? lo - hi : hi - lo) + n - 1) % (n - 1) || 1;
      return (z[hi] - z[lo]) / ((go / (n - 1)) * long);
    });
    speed = ((v[0] + v[1]) / 2) * LEG;
    let far = 9;
    feet.forEach((f, k) => {
      if (f[0][2] - f[1][2] < far) {
        far = f[0][2] - f[1][2];
        beat = k / (n - 1);
      }
    });
  }
  clips[name] = [frames, n, +long.toFixed(3), +speed.toFixed(2), +beat.toFixed(2)];
  frames += n;
}
const raw = Buffer.from(Int16Array.from(data).buffer);
fs.writeFileSync(
  new URL('../moves-data.js', import.meta.url),
  `// Made by base/tools/moves.mjs from Mesh2Motion's animations, which are in the public domain (CC0). See base/moves.md. Do not edit.\n// name: [first frame, frames, seconds, metres a second, when the left foot comes down]\nexport const CLIPS = ${JSON.stringify(clips)};\nexport const FRAMES = '${raw.toString('base64')}';\n`,
);
console.error(Object.keys(clips).length, 'clips,', frames, 'frames,', Math.round(raw.length / 1024), 'KB');
console.error(
  Object.entries(clips)
    .filter(c => c[1][3])
    .map(([k, c]) => `${k} ${c[3]} m/s ${c[4]}`)
    .join(', '),
);
