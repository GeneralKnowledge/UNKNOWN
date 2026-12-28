// Loose stones and dry grass round the walker, always the same ones in the same place.
import * as THREE from 'base/vendor/three.module.min.js';
import { hash, rng } from './random.js';
import { ROCK, STRAW } from './blocks.js';
import { TOUCH } from './stage.js';

function finish(p, id) {
  const g = new THREE.BufferGeometry(),
    n = p.length / 3,
    N = [],
    F = [],
    M = [],
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    a.fromArray(p, i * 3);
    b.fromArray(p, i * 3 + 3);
    c.fromArray(p, i * 3 + 6);
    b.sub(a);
    c.sub(a);
    b.cross(c).normalize();
    for (let k = 0; k < 3; k++) {
      N.push(b.x, b.y, b.z);
      F.push(p[(i + k) * 3], p[(i + k) * 3 + 1] + 40, 90, 90);
      M.push(id, 0, 0.37, 0);
    }
  }
  const f = (d, k) => new THREE.BufferAttribute(new Float32Array(d), k);
  g.setAttribute('position', f(p, 3));
  g.setAttribute('normal', f(N, 3));
  g.setAttribute('aFace', f(F, 4));
  g.setAttribute('aMat', f(M, 4));
  return g;
}
function stone(seed) {
  // a lump, broken by a few flat faces
  const r = rng(seed),
    s = new THREE.IcosahedronGeometry(1, 2).attributes.position.array,
    cuts = Array.from({ length: 7 }, () => {
      const v = new THREE.Vector3(r() - 0.5, r() * 0.9 - 0.35, r() - 0.5).normalize();
      return [v, 0.55 + 0.3 * r()];
    }),
    v = new THREE.Vector3(),
    o = [];
  for (let i = 0; i < s.length; i += 3) {
    v.fromArray(s, i).normalize();
    for (const [n, d] of cuts) {
      const k = v.dot(n) - d;
      if (k > 0) v.addScaledVector(n, -k * 0.92);
    }
    o.push(v.x * 1.15, v.y * 0.78, v.z);
  }
  return finish(o, ROCK);
}
function tuft(seed) {
  const r = rng(seed),
    p = [];
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28,
      l = 0.35 + 0.65 * r(),
      o = 0.1 * r(),
      x = Math.cos(a) * o,
      z = Math.sin(a) * o,
      b = a + (r() - 0.5),
      e = 0.25 + 0.55 * r(),
      w = 0.012,
      sx = -Math.sin(b) * w,
      sz = Math.cos(b) * w,
      mx = x + Math.cos(b) * e * l * 0.35,
      mz = z + Math.sin(b) * e * l * 0.35,
      tx = x + Math.cos(b) * e * l,
      tz = z + Math.sin(b) * e * l;
    p.push(
      x - sx,
      -0.05,
      z - sz,
      x + sx,
      -0.05,
      z + sz,
      mx + sx,
      l * 0.62,
      mz + sz,
      x - sx,
      -0.05,
      z - sz,
      mx + sx,
      l * 0.62,
      mz + sz,
      mx - sx,
      l * 0.62,
      mz - sz,
      mx - sx,
      l * 0.62,
      mz - sz,
      mx + sx,
      l * 0.62,
      mz + sz,
      tx,
      l * 0.86,
      tz,
    );
  }
  return finish(p, STRAW);
}
export class Scatter {
  constructor(stage, sample, out) {
    this.stage = stage;
    this.sample = sample;
    this.out = out;
    const straw = stage.stoneMat([], { side: THREE.DoubleSide });
    const tier = (cell, R, per, geos, mat, size, keep, cast) => ({
      cell,
      R,
      per,
      size,
      keep,
      last: null,
      sets: geos.map(g => {
        const m = new THREE.InstancedMesh(g, mat, 900);
        m.frustumCulled = false;
        m.count = 0;
        m.renderOrder = 1;
        const e = stage.put(m, { x: 0, y: 0, z: 0 }, cast);
        return e;
      }),
    });
    const G = [stone(0.11), stone(0.47), stone(0.83)],
      q = TOUCH ? 0.8 : 1;
    this.tiers = [
      tier(4.5, 42 * q, 3, G, stage.stone, [0.05, 0.3], (r, a) => (r > 0.05 ? 0.35 + 1.6 * r : 0.015), true),
      tier(
        26,
        340 * q,
        2,
        G.map(g => g.clone()),
        stage.stone,
        [0.4, 2.6],
        (r, a) => (r > 0.05 ? 0.25 + 0.8 * r : 0.012),
        true,
      ),
      tier(
        9,
        75 * q,
        3,
        [tuft(0.2), tuft(0.6)],
        straw,
        [0.45, 1.05],
        (r, a) => (r > 0.02 && r < 0.36 && a > 0.55 ? 0.6 : 0.012),
        false,
      ),
    ];
    stage.small = [...this.tiers[0].sets, ...this.tiers[1].sets].map(e => e.object);
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
    this.p = new THREE.Vector3();
    this.s = new THREE.Vector3();
  }
  // bare(x, z): places kept clear, such as streets.
  bare = null;
  update(T, force) {
    const { eye } = this.stage;
    this.tiers.forEach((t, k) => {
      const cx = Math.floor(eye.x / t.cell),
        cz = Math.floor(eye.z / t.cell);
      if (
        !force &&
        t.last &&
        Math.abs(cx - t.last[0]) + Math.abs(cz - t.last[1]) < 1 &&
        Math.abs(T - t.last[2]) < 0.012
      )
        return;
      if (!force && t.last && (this.stage.frame + k) % 3) return;
      t.last = [cx, cz, T];
      const n = Math.ceil(t.R / t.cell),
        count = t.sets.map(() => 0);
      let base = null;
      const ox = cx * t.cell,
        oz = cz * t.cell,
        oy = this.sample(ox, oz, T);
      for (let i = -n; i <= n; i++)
        for (let j = -n; j <= n; j++)
          for (let l = 0; l < t.per; l++) {
            const a = cx + i,
              b = cz + j,
              s = 80 + k * 20 + l * 5,
              x = (a + hash(a, b, s)) * t.cell,
              z = (b + hash(a, b, s + 1)) * t.cell;
            if (Math.hypot(x - eye.x, z - eye.z) > t.R) continue;
            const h = hash(a, b, s + 2);
            if (h > 0.95 || this.bare?.(x, z)) continue;
            const y = this.sample(x, z, T),
              rock = this.out.rock;
            if (h > t.keep(rock, hash(a >> 2, b >> 2, 99))) continue;
            const v = Math.floor(hash(a, b, s + 3) * t.sets.length),
              mesh = t.sets[v].object;
            if (count[v] >= 900) continue;
            const g = hash(a, b, s + 4),
              size = t.size[0] + (t.size[1] - t.size[0]) * g ** 3.2;
            this.e.set((g - 0.5) * 0.5 * (k < 2), h * 97, (hash(a, b, s + 3) - 0.5) * 0.5 * (k < 2));
            this.q.setFromEuler(this.e);
            this.s.set(size, size * (0.75 + 0.5 * g), size);
            this.p.set(x - ox, y - oy - size * (k < 2 ? 0.16 : 0), z - oz);
            mesh.setMatrixAt(count[v]++, this.m.compose(this.p, this.q, this.s));
          }
      t.sets.forEach((e, v) => {
        e.object.count = count[v];
        e.object.instanceMatrix.needsUpdate = true;
        Object.assign(e.at, { x: ox, y: oy, z: oz });
        e.object.visible = count[v] > 0;
      });
    });
  }
}
