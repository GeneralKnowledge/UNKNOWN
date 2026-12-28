// Trees: grown from a few numbers, planted by a rule, and drawn in three ways. Close by, every branch and spray; further
// off, a plainer tree with a tenth of the parts; far away, a photograph of the first one, taken from eight sides when the game starts.
import * as THREE from 'base/vendor/three.module.min.js';
import * as G from './glsl-green.js';
import { BROAD, FINE, NEEDLE, WILLOW } from './plants.js';
import { hash, rng, lerp } from './random.js';

export const KINDS = [
  {
    name: 'broad',
    high: 19,
    trunk: 0.55,
    bare: 0.24,
    limbs: 9,
    out: [0.55, 1.15],
    reach: 0.46,
    turns: 3,
    layer: BROAD,
    spray: 3.5,
    sprays: 5,
    droop: 0.02,
    tint: [0x14240d, 0x5c7a30],
  },
  {
    name: 'tall',
    high: 27,
    trunk: 0.42,
    bare: 0.4,
    limbs: 13,
    out: [0.5, 1.0],
    reach: 0.19,
    turns: 2,
    layer: FINE,
    spray: 3.0,
    sprays: 4,
    droop: 0,
    tint: [0x1c2e10, 0x7f8f40],
  },
  {
    name: 'fir',
    high: 29,
    trunk: 0.46,
    bare: 0.1,
    limbs: 46,
    out: [1.45, 1.75],
    reach: 0.23,
    turns: 1,
    layer: NEEDLE,
    spray: 3.4,
    sprays: 2,
    droop: 0.12,
    cone: true,
    tint: [0x0c1a10, 0x34502a],
  },
  {
    name: 'willow',
    high: 11,
    trunk: 0.38,
    bare: 0.22,
    limbs: 9,
    out: [0.7, 1.2],
    reach: 0.52,
    turns: 3,
    layer: WILLOW,
    spray: 3.3,
    sprays: 4,
    droop: 0.1,
    hang: true,
    tint: [0x25361a, 0x8a9850],
  },
];
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  UP = V(0, 1, 0);
// The bones of a tree: pieces of wood [from, to, thick, thin, order, sway] and sprays of leaves [middle, size, heading].
export function grow(k, seed = 0.3) {
  const R = rng(seed),
    wood = [],
    leaves = [],
    H = k.high,
    top = V(0, 0, 0);
  const limb = (p, d, len, r, order, sw) => {
    const n = order ? 3 : 7;
    let a = p.clone(),
      dir = d.clone();
    const pts = [a.clone()];
    for (let i = 0; i < n; i++) {
      dir
        .add(
          V(R() - 0.5, (R() - 0.5) * 0.5 + (order ? 0.1 - k.droop * 3 : 0.35), R() - 0.5).multiplyScalar(
            order ? 0.34 : 0.13,
          ),
        )
        .normalize();
      const b = a.clone().addScaledVector(dir, len / n),
        t0 = i / n,
        t1 = (i + 1) / n,
        f = t => r * (1 - 0.82 * t);
      wood.push([
        a.clone(),
        b.clone(),
        f(t0) * (order || i ? 1 : 1.5),
        f(t1),
        order,
        sw + t0 * 0.12 * (order + 1),
        sw + t1 * 0.12 * (order + 1),
      ]);
      a = b;
      pts.push(a.clone());
    }
    const own = wood.slice(-n),
      way = own.map(w => w[1].clone().sub(w[0]).normalize());
    own.forEach((w, i) =>
      w.push(
        way[i]
          .clone()
          .add(way[Math.max(0, i - 1)])
          .normalize(),
        way[i]
          .clone()
          .add(way[Math.min(n - 1, i + 1)])
          .normalize(),
      ),
    ); // which way it runs at each joint, so that two pieces meet without a crack
    return pts;
  };
  const trunk = limb(top, V(0.06 * (R() - 0.5), 1, 0.06 * (R() - 0.5)), H * 0.9, k.trunk, 0, 0),
    at = t => {
      const x = Math.min(6.999, t * 7),
        i = Math.floor(x);
      return trunk[i].clone().lerp(trunk[i + 1], x - i);
    };
  for (let i = 0; i < k.limbs; i++) {
    const t = lerp(k.bare, 0.97, (i + 0.4) / k.limbs),
      a = i * 2.39996 + R() * 0.5,
      el = lerp(k.out[1], k.out[0], t),
      d = V(Math.cos(a) * Math.sin(el), Math.cos(el), Math.sin(a) * Math.sin(el)),
      shape = k.cone
        ? 1.05 - t
        : Math.sin(Math.PI * Math.min(1, 0.3 + (0.72 * (t - k.bare)) / (1 - k.bare))) ** 0.7,
      len = H * k.reach * (0.8 + 0.4 * R()) * Math.max(0.12, shape),
      p = at(t),
      r = k.trunk * (1 - 0.8 * t) * 0.45;
    const L = limb(p, d, len, r, 1, 0.12 * t);
    if (k.cone) {
      for (let q = 1; q <= k.sprays; q++) {
        const c = L[0].clone().lerp(L[3], (q + 0.25) / (k.sprays + 0.5));
        c.y -= len * 0.1 * q;
        leaves.push([c, Math.min(k.spray, len * 0.95 + 0.7), a, 0.4]);
      }
      continue;
    }
    const subs = k.turns > 2 ? 3 : 2;
    for (let q = 0; q < subs; q++) {
      const s = L[1 + (q % 3)],
        b = a + (q % 2 ? 1 : -1) * (0.6 + 0.6 * R()),
        e2 = 0.6 + 0.7 * R(),
        M = limb(
          s,
          V(Math.cos(b) * Math.sin(e2), Math.cos(e2), Math.sin(b) * Math.sin(e2)),
          len * 0.48,
          r * 0.45,
          2,
          0.2,
        );
      for (let j = 0; j < Math.ceil(k.sprays * 0.6); j++)
        leaves.push([
          M[1 + (j % 3)].clone().add(V(R() - 0.5, R() - 0.4, R() - 0.5).multiplyScalar(k.spray * 0.55)),
          k.spray * (0.75 + 0.4 * R()),
          R() * 6.28,
          R(),
        ]);
    }
    for (let j = 0; j < k.sprays; j++)
      leaves.push([
        L[2 + (j % 2)].clone().add(V(R() - 0.5, R() - 0.35, R() - 0.5).multiplyScalar(k.spray * 0.7)),
        k.spray * (0.8 + 0.4 * R()),
        R() * 6.28,
        R(),
      ]);
  }
  if (!k.cone)
    for (let j = 0; j < 5; j++)
      leaves.push([
        trunk[7].clone().add(V(R() - 0.5, R() * 0.5 - 0.5, R() - 0.5).multiplyScalar(k.spray)),
        k.spray,
        R() * 6.28,
        R(),
      ]);
  return { k, wood, leaves };
}
// Bones to a mesh. fine 1: all of it; less: that share of the sprays, each larger, and only the stouter wood.
export function flesh({ k, wood, leaves }, fine = 1, seed = 0.5) {
  const P = [],
    N = [],
    F = [],
    T = [],
    I = [],
    R = rng(seed),
    push = (p, n, f, t) => {
      P.push(p.x, p.y, p.z);
      N.push(n.x, n.y, n.z);
      F.push(...f);
      T.push(...t);
      return P.length / 3 - 1;
    };
  let lo = 1e9,
    hi = 0,
    wide = 0;
  for (const [c] of leaves) {
    lo = Math.min(lo, c.y);
    hi = Math.max(hi, c.y);
    wide = Math.max(wide, Math.hypot(c.x, c.z));
  }
  const mid = V(0, lerp(lo, hi, 0.42), 0),
    half = (hi - lo) / 2 + 1;
  wide += 1;
  for (const [a, b, r0, r1, order, s0, s1, d0, d1] of wood) {
    if (fine < 1 && (order > 1 || (k.cone && order))) continue;
    const sides = fine < 1 ? 4 : order ? (order > 1 ? 3 : 4) : 8,
      row = [];
    for (const [p, r, s, d] of [
      [a, r0, s0, d0],
      [b, r1, s1, d1],
    ])
      for (
        let i = 0,
          x = order ? V(d.z, 0, -d.x) : V(1, 0, 0).addScaledVector(d, -d.x),
          z = (x.lengthSq() < 1e-3 ? x.set(1, 0, 0) : x).normalize() && d.clone().cross(x);
        i <= sides;
        i++
      ) {
        const e = (i / sides) * 6.2832,
          n = x.clone().multiplyScalar(Math.cos(e)).addScaledVector(z, Math.sin(e)),
          flare = order === 0 && p.y < 0.1 ? 1 + 0.35 * Math.max(0, Math.cos(e * 5)) : 1;
        row.push(
          push(
            p
              .clone()
              .addScaledVector(n, r * flare)
              .add(V(0, order === 0 && p.y < 0.1 ? -0.8 : 0, 0)),
            n,
            [i / sides, 0, -1, s],
            [order ? 0.55 : 0.9, 0],
          ),
        );
      }
    for (let i = 0; i < sides; i++)
      I.push(row[i], row[i + sides + 1], row[i + 1], row[i + 1], row[i + sides + 1], row[i + sides + 2]);
  }
  const every = Math.round(1 / fine),
    big = fine < 1 ? Math.sqrt(every) * 0.74 : 1;
  leaves.forEach(([c, size, a, old], i) => {
    if (i % every) return;
    const s = (size * big) / 2,
      X = V(1, 0, 0),
      Y = V(0, 1, 0);
    if (k.cone) {
      X.set(-Math.sin(a), 0, Math.cos(a));
      Y.set(-Math.cos(a) * 0.93, 0.36, -Math.sin(a) * 0.93);
    } else if (k.hang) {
      X.set(Math.cos(a), 0, Math.sin(a));
    } else {
      const e = new THREE.Euler((R() - 0.5) * 2.2, a, (R() - 0.5) * 2.2);
      X.applyEuler(e);
      Y.applyEuler(e);
    }
    const q = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([u, v]) => {
      const p = c
          .clone()
          .addScaledVector(X, u * s)
          .addScaledVector(Y, v * s * (k.hang ? 1.25 : 1)),
        o = V((p.x - mid.x) / wide, (p.y - mid.y) / half, (p.z - mid.z) / wide),
        deep = Math.min(1, o.length()),
        n = o
          .normalize()
          .multiplyScalar(0.85)
          .add(V(0, 0.25, 0))
          .normalize();
      return push(
        p,
        n,
        [u * 0.5 + 0.5, k.cone || k.hang ? 0.5 - v * 0.5 : v * 0.5 + 0.5, k.layer, 0.18 + 0.5 * deep * deep],
        [Math.min(1, 0.18 + 0.82 * deep ** 1.7 * (0.62 + (0.38 * (p.y - lo)) / (hi - lo + 1))), old],
      );
    });
    I.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  });
  const f = (d, n) => new THREE.BufferAttribute(new Float32Array(d), n),
    g = new THREE.BufferGeometry();
  g.setAttribute('position', f(P, 3));
  g.setAttribute('normal', f(N, 3));
  g.setAttribute('aLeaf', f(F, 4));
  g.setAttribute('aTone', f(T, 2));
  g.setIndex(I);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

const CELL = 96,
  SLOTS = 164; // a square of forest, and the most trees it holds
export class Grove {
  // plant(x, z): null, or { kind, size, y } for a tree at that place. spacing: metres between places tried.
  // also(x, z, size): trees that stand in that square come what may, each { x, z, y, s: how big, kind }.
  // stands(x, z), if a game lets trees be cut (felling.js): 1 for a whole tree, 0 for none, or how far it has grown back.
  constructor(stage, { plant, also, stands, spacing = 7.5, far = 1900, kinds = KINDS }) {
    Object.assign(this, {
      stage,
      plant,
      also,
      stands,
      spacing,
      far,
      kinds,
      near: 58,
      mid: 165,
      cells: new Map(),
      queue: [],
      amount: 1,
      dirty: false,
    });
    this.rows = Math.min(2048, Math.ceil(Math.PI * (far / CELL + 1.5) ** 2) + 40);
    this.free = Array.from({ length: this.rows }, (_, i) => this.rows - 1 - i);
    this.data = new Float32Array(SLOTS * 2 * this.rows * 4);
    this.from = { value: new THREE.Vector3() };
    this.tex = new THREE.DataTexture(this.data, SLOTS * 2, this.rows, THREE.RGBAFormat, THREE.FloatType);
    this.tex.needsUpdate = true;
    this.base = { x: 0, y: 0, z: 0 };
    this.bones = kinds.map((k, i) => grow(k, 0.31 + i * 0.17));
    this.close = this.bones.map(b => flesh(b, 1));
    this.plain = this.bones.map(b => flesh(b, 0.24));
    this.#photograph();
    const inst = (g, n) => {
      const q = new THREE.InstancedBufferGeometry();
      for (const a in g.attributes) q.setAttribute(a, g.attributes[a]);
      q.setIndex(g.index);
      q.at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
      q.how = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
      q.at.setUsage(THREE.DynamicDrawUsage);
      q.how.setUsage(THREE.DynamicDrawUsage);
      q.setAttribute('aAt', q.at);
      q.setAttribute('aHow', q.how);
      q.instanceCount = 0;
      q.most = n;
      return q;
    };
    const make = (gs, n, v, f, to, o) =>
      gs.map((g, i) => {
        const q = inst(g, n),
          m = new THREE.Mesh(
            q,
            stage.mat(
              v,
              f,
              {
                uFrom: this.from,
                uTintA: { value: new THREE.Color(kinds[i].tint[0]) },
                uTintB: { value: new THREE.Color(kinds[i].tint[1]) },
                ...(kinds[i].bark && { uBark: { value: new THREE.Vector3(...kinds[i].bark) } }),
              },
              {
                side: THREE.DoubleSide,
                defines: kinds[i].bark ? { FOREST: 1, BARK: 1 } : { FOREST: 1 },
                ...o,
              },
            ),
          );
        m.frustumCulled = false;
        m.renderOrder = 1;
        to.add(m);
        return q;
      });
    this.A = make(this.close, 160, G.treeV, G.treeF, stage.scene);
    this.B = make(this.plain, 900, G.treeV, G.treeF, stage.scene);
    this.S = make(this.plain, 420, G.treeShadeV, G.treeShadeF, stage.shade);
    this.fars = [0, 1].map(i => this.#distant(stage.scene, {}, i));
    this.shadows = this.#distant(stage.shade, { SHADE: 1 }, 1);
    this.toSun = { value: stage.sky.light };
    this.shadows.mesh.material.uniforms.uToSun = this.toSun;
    stage.shadeFor = i => this.#shade(i);
    stage.before.push(full => this.update(full));
    this.box = new THREE.Box3();
  }
  #photograph() {
    const { stage, kinds } = this,
      r = stage.renderer,
      n = 256,
      u = {
        tM: stage.U.tM,
        tL: stage.U.tL,
        uWhat: { value: 0 },
        uTintA: { value: null },
        uTintB: { value: null },
        uBark: { value: new THREE.Vector3(1, 1, 1) },
      },
      mat = new THREE.ShaderMaterial({
        vertexShader: G.photoV,
        fragmentShader: G.photoF,
        uniforms: u,
        side: THREE.DoubleSide,
      }),
      cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200),
      scene = new THREE.Scene(),
      mesh = new THREE.Mesh(this.close[0], mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    this.shape = kinds.map((k, i) => {
      const b = this.close[i].boundingBox,
        w = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z);
      return new THREE.Vector4(w, b.max.y + 1, -0.6, 0);
    });
    const was = r.getClearAlpha(),
      col = r.getClearColor(new THREE.Color());
    this.photos = [0, 1].map(what => {
      const rt = new THREE.WebGLRenderTarget(n * 8, n * kinds.length, {
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        anisotropy: 4,
      });
      u.uWhat.value = what;
      r.setRenderTarget(rt);
      r.setClearColor(0, 0);
      r.clear();
      kinds.forEach((k, i) => {
        const q = this.shape[i];
        mesh.geometry = this.close[i];
        u.uTintA.value = new THREE.Color(k.tint[0]);
        u.uBark.value.set(...(k.bark ?? [1, 1, 1]));
        u.uTintB.value = new THREE.Color(k.tint[1]);
        cam.left = -q.x;
        cam.right = q.x;
        cam.bottom = q.z;
        cam.top = q.z + q.y;
        cam.updateProjectionMatrix();
        for (let v = 0; v < 8; v++) {
          const a = (v / 8) * 6.283185;
          cam.position.set(Math.sin(a) * 100, 0, Math.cos(a) * 100);
          cam.lookAt(0, 0, 0);
          cam.updateMatrixWorld();
          rt.viewport.set(v * n, i * n, n, n);
          r.setRenderTarget(rt);
          mat.uniformsNeedUpdate = true;
          r.render(scene, cam);
        }
      });
      rt.viewport.set(0, 0, n * 8, n * kinds.length);
      return rt;
    });
    r.setRenderTarget(null);
    r.setClearColor(col, was);
    mat.dispose();
  }
  #distant(to, defines, thin) {
    const g = new THREE.InstancedBufferGeometry(),
      n = this.rows,
      rows = new Float32Array(n * 2),
      tex = new THREE.DataTexture(rows, n, 1, THREE.RGFormat, THREE.FloatType);
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = 0;
    const read = `uniform sampler2D tTrees,tRows;uniform int uPer;`,
      v = G.farTreeV
        .replace('attribute vec4 aAt,aHow;', read)
        .replace(
          'void main(){',
          `void main(){int row=gl_InstanceID/uPer,ix=gl_InstanceID-row*uPer;vec2 Rw=texelFetch(tRows,ivec2(row,0),0).rg;vec4 aAt=texelFetch(tTrees,ivec2(ix*2,int(Rw.x)),0);if(aAt.w<=0.){gl_Position=vec4(0.,0.,2.,1.);return;}vec4 aHow=texelFetch(tTrees,ivec2(ix*2+1,int(Rw.x)),0);aAt.w*=${thin ? '1.18' : '1.'};`,
        );
    const u = {
        uFrom: this.from,
        uKinds: { value: this.shape },
        uGone: { value: new THREE.Vector2(this.mid - 6, this.far) },
        tPhoto: { value: this.photos[0].texture },
        tFaces: { value: this.photos[1].texture },
        tTrees: { value: this.tex },
        tRows: { value: tex },
        uPer: { value: SLOTS },
      },
      m = new THREE.Mesh(
        g,
        this.stage.mat(v, G.farTreeF, u, {
          defines: { ...defines, KINDS: this.kinds.length },
          side: THREE.DoubleSide,
        }),
      );
    m.frustumCulled = false;
    m.renderOrder = 1;
    to.add(m);
    return { g, rows, tex, u, mesh: m };
  }
  #cell(i, j) {
    const row = this.free.pop();
    if (row === undefined) return null;
    const o = row * SLOTS * 8,
      list = [],
      n = Math.floor(CELL / this.spacing),
      s = CELL / n,
      { data, base } = this;
    data.fill(0, o, o + SLOTS * 8);
    for (let k = 0; k < n * n && list.length < SLOTS; k++) {
      const q = (k * 61) % (n * n),
        a = q % n,
        b = (q - a) / n,
        u = i * n + a,
        v = j * n + b,
        x = (u + 0.1 + 0.8 * hash(u, v, 501)) * s,
        z = (v + 0.1 + 0.8 * hash(u, v, 502)) * s,
        t = this.plant(x, z, hash(u, v, 503), hash(u, v, 504));
      if (t)
        list.push({
          x,
          z,
          y: t.y,
          s: t.size,
          yaw: hash(u, v, 505) * 6.283,
          tone: hash(u, v, 506),
          kind: t.kind,
        });
    }
    for (const t of this.also?.(i * CELL, j * CELL, CELL) ?? [])
      if (list.length < SLOTS)
        list.push({
          yaw: hash(Math.round(t.x), Math.round(t.z), 505) * 6.283,
          tone: hash(Math.round(t.x), Math.round(t.z), 506),
          ...t,
        });
    if (this.stands)
      for (let k = list.length; k--;) {
        const v = this.stands(list[k].x, list[k].z);
        if (v <= 0) list.splice(k, 1);
        else if (v < 1) list[k].s *= v;
      }
    let lo = 1e9,
      hi = -1e9;
    list.forEach((t, k) => {
      const p = o + k * 8;
      data[p] = t.x - base.x;
      data[p + 1] = t.y - base.y;
      data[p + 2] = t.z - base.z;
      data[p + 3] = t.s;
      data[p + 4] = t.yaw;
      data[p + 5] = t.tone;
      data[p + 6] = t.kind;
      lo = Math.min(lo, t.y);
      hi = Math.max(hi, t.y);
    });
    this.#send(row);
    const c = { i, j, row, list, lo, hi, box: new THREE.Box3() };
    this.cells.set(i * 100000 + j, c);
    return c;
  }
  #send(row) {
    this.tex.addUpdateRange?.(row * SLOTS * 8, SLOTS * 8);
    this.tex.needsUpdate = true;
  }
  // Cells come and go as the eye moves, a few milliseconds at a time. The nearest are planted first.
  #tend(all) {
    if (this.stage.lift > this.far) return;
    const { eye } = this.stage,
      ci = Math.floor(eye.x / CELL),
      cj = Math.floor(eye.z / CELL);
    if (this.ci !== ci || this.cj !== cj) {
      this.ci = ci;
      this.cj = cj;
      const n = Math.ceil(this.far / CELL),
        R = this.far / CELL + 0.8;
      for (const [k, c] of this.cells)
        if (Math.hypot(c.i - ci, c.j - cj) > R + 0.6) {
          this.free.push(c.row);
          this.cells.delete(k);
        }
      if (Math.hypot(eye.x - this.base.x, eye.z - this.base.z) > 6000) {
        this.base = { x: eye.x, y: 0, z: eye.z };
        for (const c of this.cells.values()) this.free.push(c.row);
        this.cells.clear();
      } // keep the numbers small
      this.queue = [];
      for (let a = -n; a <= n; a++)
        for (let b = -n; b <= n; b++) {
          const d = Math.hypot(a, b);
          if (d < R && !this.cells.has((ci + a) * 100000 + cj + b)) this.queue.push([d, ci + a, cj + b]);
        }
      this.queue.sort((p, q) => q[0] - p[0]);
    }
    const t = performance.now();
    let did = 0;
    while (
      this.queue.length &&
      (all || performance.now() - t < 1.6 || this.queue[this.queue.length - 1][0] < 2.2)
    ) {
      const q = this.queue.pop();
      this.#cell(q[1], q[2]);
      did++;
    }
    if (did) this.stage.dirty();
  }
  #put(g, t, z, w) {
    const n = g.instanceCount;
    if (n >= g.most) return;
    const a = g.at.array,
      h = g.how.array,
      b = this.base,
      k = n * 4;
    a[k] = t.x - b.x;
    a[k + 1] = t.y - b.y;
    a[k + 2] = t.z - b.z;
    a[k + 3] = t.s;
    h[k] = t.yaw;
    h[k + 1] = t.tone;
    h[k + 2] = z;
    h[k + 3] = w;
    g.instanceCount++;
  }
  update(all) {
    const { stage, base, near, mid, box, kinds } = this,
      { eye, frustum } = stage;
    this.#tend(all);
    this.from.value.set(base.x - eye.x, base.y - eye.y, base.z - eye.z);
    for (const g of [...this.A, ...this.B]) g.instanceCount = 0;
    const lists = this.fars.map(() => 0),
      high = stage.lift > 0 ? 1 : 0;
    if (stage.lift > this.far) {
      for (const f of this.fars) f.mesh.visible = false;
      return;
    } // from higher up a forest is only its canopy, which the ground draws
    for (const c of this.cells.values()) {
      if (!c.list.length) continue;
      const x = c.i * CELL - eye.x,
        z = c.j * CELL - eye.z;
      box.min.set(x - 9, c.lo - eye.y - 1, z - 9);
      box.max.set(x + CELL + 9, c.hi - eye.y + 42, z + CELL + 9);
      const seen = frustum.intersectsBox(box);
      if (!seen) continue;
      const up = high * Math.max(0, eye.y - c.hi),
        d0 = Math.hypot(Math.max(x, -x - CELL, 0), Math.max(z, -z - CELL, 0), up),
        d1 = Math.hypot(
          Math.max(Math.abs(x), Math.abs(x + CELL)),
          Math.max(Math.abs(z), Math.abs(z + CELL)),
          high * Math.max(0, eye.y - c.lo),
        );
      if (d0 < mid)
        for (const t of c.list) {
          const dx = t.x - eye.x,
            dz = t.z - eye.z,
            d = Math.hypot(dx, dz, high * (eye.y - t.y));
          if (d > mid) continue;
          const r = this.shape[t.kind].x * t.s,
            h = kinds[t.kind].high * t.s;
          box.min.set(dx - r, t.y - eye.y - 1, dz - r);
          box.max.set(dx + r, t.y - eye.y + h + 2, dz + r);
          if (d > r && !frustum.intersectsBox(box)) continue;
          if (d < near) this.#put(this.A[t.kind], t, 0, near);
          if (d > near - 6) this.#put(this.B[t.kind], t, near - 6, mid);
        }
      if (d1 > mid - 6 && d0 < this.far) {
        const w = d0 > 620 ? 1 : 0,
          f = this.fars[w];
        f.rows[lists[w]++ * 2] = c.row;
      }
    }
    this.fars.forEach((f, i) => {
      const per = i ? Math.round(SLOTS * 0.62 * this.amount) : Math.round(SLOTS * Math.max(0.7, this.amount));
      f.u.uPer.value = per;
      f.u.uGone.value.set(mid - 6, this.far);
      f.g.instanceCount = lists[i] * per;
      f.tex.needsUpdate = true;
      f.mesh.visible = lists[i] > 0;
    });
    for (const g of [...this.A, ...this.B]) {
      g.at.needsUpdate = g.how.needsUpdate = true;
    }
  }
  // What throws shadows: near by, plain trees; beyond, their photographs turned to the sun.
  #shade(i) {
    const { eye, lift } = this.stage,
      most = lift ? Math.sqrt(Math.max(0, (this.far * 0.85) ** 2 - lift * lift)) : 1e9;
    for (const g of this.S) g.instanceCount = 0;
    const S = this.shadows,
      R = Math.min([78, 560, this.far][i], most);
    let n = 0;
    for (const c of this.cells.values()) {
      const d0 = Math.hypot(
        Math.max(c.i * CELL - eye.x, eye.x - (c.i + 1) * CELL, 0),
        Math.max(c.j * CELL - eye.z, eye.z - (c.j + 1) * CELL, 0),
      );
      if (d0 > R || !c.list.length) continue;
      if (i) S.rows[n++ * 2] = c.row;
      else
        for (const t of c.list)
          if (Math.hypot(t.x - eye.x, t.z - eye.z) < R) this.#put(this.S[t.kind], t, 0, 1e9);
    }
    const per = i > 1 ? Math.round(SLOTS * 0.62) : SLOTS;
    S.u.uPer.value = per;
    S.g.instanceCount = n * per;
    S.tex.needsUpdate = true;
    S.mesh.visible = i > 0;
    for (const g of this.S) g.at.needsUpdate = g.how.needsUpdate = true;
  }
  // Trunks near a place, as things the walker bumps into.
  around(x, z, r) {
    const L = [];
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++)
        for (const t of this.cells.get(i * 100000 + j)?.list ?? [])
          if (Math.hypot(t.x - x, t.z - z) < r) L.push((t.thing ??= this.#trunk(t)));
    return L;
  }
  #trunk(t) {
    const r = this.kinds[t.kind].trunk * t.s * 1.05,
      planes = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.2832;
      planes.push([Math.cos(a), 0, Math.sin(a), r]);
    }
    planes.push([0, 1, 0, 9], [0, -1, 0, 1]);
    return {
      tree: true,
      d: { x: t.x, y: t.y, z: t.z, yaw: 0 },
      solids: [{ planes, lo: [-r, -1, -r], hi: [r, 9, r] }],
    };
  }
  // Tree tops near a place, for birds. Returns up to n of { x, y, z }.
  // The trees round a place are planted again, because the rule for them has changed there.
  renew(x, z, r) {
    for (const [k, c] of this.cells)
      if (Math.hypot((c.i + 0.5) * CELL - x, (c.j + 0.5) * CELL - z) < r + CELL) {
        this.free.push(c.row);
        this.cells.delete(k);
      }
    this.ci = null;
    this.stage.dirty();
  }
  // The one tree nearest to a place, with its square; and taking it away at once.
  at(x, z, r = 0.1) {
    const c = this.cells.get(Math.floor(x / CELL) * 100000 + Math.floor(z / CELL));
    let best = null,
      d = r;
    for (const t of c?.list ?? []) {
      const e = Math.hypot(t.x - x, t.z - z);
      if (e < d) {
        d = e;
        best = t;
      }
    }
    return best;
  }
  take(t) {
    const c = this.cells.get(Math.floor(t.x / CELL) * 100000 + Math.floor(t.z / CELL)),
      i = c?.list.indexOf(t) ?? -1;
    if (i < 0) return;
    const o = c.row * SLOTS * 8,
      { data, base } = this;
    for (let k = 0; k < SLOTS; k++)
      if (
        data[o + k * 8 + 3] &&
        Math.abs(data[o + k * 8] + base.x - t.x) < 0.02 &&
        Math.abs(data[o + k * 8 + 2] + base.z - t.z) < 0.02
      )
        data[o + k * 8 + 3] = 0;
    c.list.splice(i, 1);
    this.#send(c.row);
    this.stage.dirty();
  }
  // One tree by itself, whole, as a mesh that can be laid over.
  single(t) {
    const k = this.kinds[t.kind],
      m = new THREE.Mesh(
        this.close[t.kind],
        ((this.lone ??= {})[t.kind] ??= this.stage.mat(
          G.treeV,
          G.treeF,
          {
            uTintA: { value: new THREE.Color(k.tint[0]) },
            uTintB: { value: new THREE.Color(k.tint[1]) },
            ...(k.bark && { uBark: { value: new THREE.Vector3(...k.bark) } }),
          },
          { side: THREE.DoubleSide, defines: k.bark ? { BARK: 1 } : {} },
        )),
      );
    m.scale.setScalar(t.s);
    m.frustumCulled = false;
    m.renderOrder = 1;
    return m;
  }
  tops(x, z, r, n, rand = Math.random) {
    const L = [];
    for (const c of this.cells.values())
      if (Math.abs((c.i + 0.5) * CELL - x) < r + 48 && Math.abs((c.j + 0.5) * CELL - z) < r + 48)
        for (const t of c.list) if (Math.hypot(t.x - x, t.z - z) < r) L.push(t);
    const o = [];
    for (let i = 0; i < n && L.length; i++) {
      const t = L[Math.floor(rand() * L.length)],
        a = rand() * 6.28,
        w = this.shape[t.kind].x * t.s * 0.45 * rand();
      o.push({
        x: t.x + Math.cos(a) * w,
        y: t.y + this.kinds[t.kind].high * t.s * (0.97 - 0.1 * rand()),
        z: t.z + Math.sin(a) * w,
      });
    }
    return o;
  }
}
