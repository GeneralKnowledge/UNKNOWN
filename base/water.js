// Running water. A game says where the middle of a river is, how wide and how high; this lays the surface,
// hangs a sheet where it falls, and raises the spray.
import * as THREE from 'base/vendor/three.module.min.js';
import * as G from './glsl-green.js';

const attr = (g, name, d, n) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(d), n));
function strip(rows, cols) {
  const I = [];
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i;
      I.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
    }
  return I;
}

export class Water {
  constructor(stage) {
    this.stage = stage;
    this.trees = { value: new THREE.Vector2(0.16, 0) };
    this.mat = stage.mat(
      G.waterV,
      G.waterF,
      { uTrees: this.trees },
      { transparent: true, depthWrite: true, side: THREE.DoubleSide },
    );
    this.sheet = stage.mat(
      G.waterV.replace('vP.y+=.0009*d;', ''),
      G.fallF,
      {},
      { transparent: true, depthWrite: false, side: THREE.DoubleSide },
    );
    this.reaches = new Map();
  }
  #mesh(P, F, R, I, at, mat, order) {
    const g = new THREE.BufferGeometry();
    attr(g, 'position', P, 3);
    attr(g, 'aFlow', F, 4);
    attr(g, 'aRun', R, 2);
    g.setIndex(I);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.renderOrder = order;
    return this.stage.put(m, at, false);
  }
  // path: rows of { x, z, y(side), half, dx, dz, speed, white(side) }: side runs from -half to half across it.
  ribbon(rows, cols = 11, over = 4) {
    const at = { x: rows[0].x, y: rows[0].y(0), z: rows[0].z },
      P = [],
      F = [],
      R = [];
    for (const r of rows) {
      const l = Math.hypot(r.dx, r.dz) || 1,
        fx = r.dx / l,
        fz = r.dz / l;
      for (let i = 0; i < cols; i++) {
        const u = ((i / (cols - 1)) * 2 - 1) * (r.half + over),
          x = r.across ? r.x + u : r.x - fz * u,
          z = r.across ? r.z : r.z + fx * u,
          s = Math.max(0, 1 - (u / (r.half + 1)) ** 2);
        P.push(x - at.x, r.y(u) - at.y, z - at.z);
        F.push(fx, fz, r.speed * (0.25 + 0.75 * s), r.white?.(u) ?? 0);
        R.push(u, 0);
      }
    }
    return this.#mesh(P, F, R, strip(rows.length, cols), at, this.mat, 7);
  }
  // r: how far out it goes, or a function that says so for each direction, for a lake of any shape
  disc(x, y, z, r, white = () => 0, n = 12) {
    const P = [],
      F = [],
      R = [],
      I = [],
      k = r.call ? 90 : 36,
      far = Array.from({ length: k + 1 }, (_, i) => (r.call ? r(((i % k) / k) * 6.2832) : r));
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= k; i++) {
        const a = (i / k) * 6.2832,
          q = (far[i] * j) / n,
          X = Math.cos(a) * q,
          Z = Math.sin(a) * q;
        P.push(X, 0, Z);
        F.push(Math.cos(a), Math.sin(a), 0.5, white(X, Z));
        R.push(0, 0);
      }
    for (let j = 0; j < n; j++)
      for (let i = 0; i < k; i++) {
        const a = j * (k + 1) + i;
        I.push(a, a + 1, a + k + 1, a + 1, a + k + 2, a + k + 1);
      }
    return this.#mesh(P, F, R, I, { x, y, z }, this.mat, 7);
  }
  // lip: points along the edge it goes over, [x, y, z]; out: which way it leaps, how far; body 0..1: thin veil to solid.
  fall(lip, drop, out, reach, body = 0.7, seed = 0.3, spread = 0) {
    const m = 26,
      n = lip.length,
      at = { x: lip[0][0], y: lip[0][1], z: lip[0][2] },
      P = [],
      F = [],
      R = [];
    let mx = 0,
      mz = 0;
    for (const p of lip) {
      mx += p[0] / n;
      mz += p[2] / n;
    }
    for (let j = 0; j <= m; j++) {
      const t = (j / m) ** 1.3,
        k = reach * Math.sqrt(t);
      let run = 0;
      for (let i = 0; i < n; i++) {
        const p = lip[i];
        if (i) run += Math.hypot(p[0] - lip[i - 1][0], p[2] - lip[i - 1][2]);
        const s = 1 + spread * t;
        P.push(
          mx + (p[0] - mx) * s + out[0] * k - at.x,
          p[1] - drop * t - at.y + (j ? 0 : 0.05),
          mz + (p[2] - mz) * s + out[1] * k - at.z,
        );
        F.push(t, Math.min(1, Math.min(i, n - 1 - i) / (n * 0.22)), seed, body);
        R.push(run, drop * t * 0.8);
      }
    }
    return this.#mesh(P, F, R, strip(m + 1, n), at, this.sheet, 8);
  }
}

// Soft white shapes: spray under a fall, mist on a river, clouds hanging against a hillside.
export class Puffs {
  constructor(stage, max, order = 9) {
    this.stage = stage;
    this.max = max;
    this.list = [];
    this.from = { value: new THREE.Vector3() };
    this.origin = { x: 0, y: 0, z: 0 };
    const g = (this.g = new THREE.InstancedBufferGeometry());
    attr(g, 'position', [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3);
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.how = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    g.setAttribute('aAt', this.at);
    g.setAttribute('aHow', this.how);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(
      g,
      stage.mat(G.puffV, G.puffF, { uFrom: this.from }, { transparent: true, depthWrite: false }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    stage.scene.add(this.mesh);
    this.amount = 1;
    stage.before.push(() => this.update());
  }
  // { x, y, z, w, h, thick, climb }: climb above 0 keeps rising and starting again
  add(...l) {
    this.list.push(...l.map(p => ({ seed: Math.random(), climb: 0, ...p })));
  }
  update() {
    const { eye, frustum } = this.stage,
      v = (this.v ??= new THREE.Sphere()),
      L = [];
    this.from.value.set(-eye.x, -eye.y, -eye.z);
    for (const p of this.list) {
      v.center.set(p.x - eye.x, p.y - eye.y, p.z - eye.z);
      v.radius = Math.max(p.w, p.h) + p.climb;
      const d = v.center.length();
      if ((p.far && d > p.far) || p.thick <= 0 || !frustum.intersectsSphere(v)) continue;
      L.push([d, p]);
    }
    L.sort((a, b) => b[0] - a[0]);
    const keep = L.slice(Math.max(0, L.length - Math.round(this.max * this.amount))),
      a = this.at.array,
      h = this.how.array;
    keep.forEach(([, p], k) => {
      a.set([p.x, p.y, p.z, p.w], k * 4);
      h.set([p.h, p.seed % 1, p.thick, p.climb], k * 4);
    });
    this.g.instanceCount = keep.length;
    this.mesh.visible = keep.length > 0;
    this.at.needsUpdate = this.how.needsUpdate = true;
  }
}
