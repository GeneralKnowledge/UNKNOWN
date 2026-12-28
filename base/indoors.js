// The stage for places made of rooms, where what is behind a door need not be anywhere near it. Each room has its
// own space, with its own origin. A doorway shows the room behind it by drawing that room, from where the eye would
// be if it had walked through, only inside the doorway's outline. That repeats for the doorways seen through it.
// No pictures of rooms are kept: everything goes straight to the screen, so edges stay sharp and phones keep up.
import * as THREE from 'base/vendor/three.module.min.js';
import { Frame, TOUCH } from './frame.js';
import { DOOR } from './draft.js';
import { M, LAYERS, SURFACE, ALBEDO, paintV, paintF, roomV, roomF, maskV, maskF } from './interior.js';
import { pack, bake } from './bake.js';
import { Helper } from './helper.js';

const LAMPS = 8,
  u = value => ({ value }),
  HOME = new THREE.Matrix4();
const attr = (g, name, data, n) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), n));

// Faces from a Draft, as one mesh.
export function geometry(quads, W = 1) {
  const p = [],
    n = [],
    uv = [],
    lm = [],
    mat = [],
    tint = [],
    ix = [],
    first = [];
  let k = 0;
  for (const q of quads) {
    first.push(ix.length);
    if (q.hidden) continue;
    const whole = q.of ?? q,
      F = q.part ?? [0, 1, 0, 1],
      A = Math.abs(q.n[1]) > 0.7 ? [0, 2] : Math.abs(q.n[0]) > 0.7 ? [2, 1] : [0, 1],
      L = [Math.hypot(...q.u), Math.hypot(...q.v)];
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const P = [0, 1, 2].map(i => q.o[i] + q.u[i] * a + q.v[i] * b);
      p.push(...P);
      n.push(...q.n);
      if (q.uv) uv.push(q.uv[0] + q.uv[2] * a, q.uv[1] + q.uv[3] * b);
      else if (q.round) uv.push(q.u[1] ? b * L[1] : a * L[0], q.u[1] ? a * L[0] : b * L[1]);
      else uv.push(P[A[0]] / q.s, P[A[1]] / q.s);
      lm.push(
        ((whole.lx ?? 0) + 0.5 + (a ? F[1] : F[0]) * ((whole.lw ?? 1) - 1)) / W,
        ((whole.ly ?? 0) + 0.5 + (b ? F[3] : F[2]) * ((whole.lh ?? 1) - 1)) / W,
      );
      mat.push(q.m, q.way ?? 0, q.chalk ?? 0, q.back ?? 0);
      tint.push(...q.c);
    }
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
    k += 4;
  }
  const g = new THREE.BufferGeometry();
  attr(g, 'position', p, 3);
  attr(g, 'normal', n, 3);
  attr(g, 'aUV', uv, 2);
  attr(g, 'aLM', lm, 2);
  attr(g, 'aMat', mat, 4);
  attr(g, 'aTint', tint, 3);
  g.setIndex(ix);
  first.push(ix.length);
  g.userData.first = first;
  return g;
}
// Lights rooms in the background, the one wanted most first.
export class Bakery {
  constructor(n = Math.min(3, Math.max(1, (navigator.hardwareConcurrency ?? 4) - 2))) {
    this.queue = [];
    this.done = new Map();
    this.id = 0;
    this.free = Array.from({ length: n }, () => {
      const h = new Helper(
        new URL('./bake.js', import.meta.url),
        ({ id, job }) => ({ id, ...bake(job) }),
        r => {
          const f = this.done.get(r.id);
          this.done.delete(r.id);
          this.free.push(h);
          f(r);
          this.#next();
        },
      );
      return h;
    });
  }
  light(job, rank, f) {
    this.queue.push({ job, rank, f });
    this.#next();
  }
  #next() {
    while (this.queue.length && this.free.length) {
      this.queue.sort((a, b) => a.rank() - b.rank());
      const { job, f } = this.queue.shift(),
        id = ++this.id;
      this.done.set(id, f);
      this.free.pop().ask({ id, job });
    }
  }
}

export class Indoors extends Frame {
  constructor(canvas) {
    super();
    this.mark('code');
    const r = (this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      stencil: true,
      powerPreference: 'high-performance',
    }));
    r.autoClear = false;
    r.debug.checkShaderErrors = window.BASE_TEST === true;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.wide = [62, 78];
    this.deepest = TOUCH ? 5 : 7;
    this.most = TOUCH ? 12 : 20;
    this.cams = Array.from({ length: 9 }, () => {
      const c = new THREE.PerspectiveCamera(62, 1, 0.04, 160);
      c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false;
      return c;
    });
    this.U = {
      tM: u(this.#paint()),
      uSurf: u([...SURFACE, [1, 0, 1]].slice(0, 16).map(s => new THREE.Vector4(...s, 0))),
      uTorch: u(0),
      uTime: u(0),
      uExp: u(1),
      uFace: u(new THREE.Vector3()),
    };
    const mask = o => {
      const m = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: maskV,
        fragmentShader: maskF,
        uniforms: { uFar: u(o.far ? 1 : 0), uC: u(new THREE.Vector3()) },
        side: o.far ? THREE.DoubleSide : THREE.BackSide,
        colorWrite: false,
        depthWrite: !!o.far,
        depthFunc: o.far ? THREE.AlwaysDepth : THREE.LessEqualDepth,
        stencilWrite: true,
        stencilFunc: o.far ? THREE.GreaterStencilFunc : THREE.EqualStencilFunc,
        stencilZPass: o.far ? THREE.ReplaceStencilOp : THREE.ZeroStencilOp,
      });
      return m;
    };
    const solo = (g, m) => {
      const s = new THREE.Scene(),
        o = new THREE.Mesh(g, m);
      s.matrixWorldAutoUpdate = false;
      o.matrixAutoUpdate = false;
      o.frustumCulled = false;
      s.add(o);
      return { s, o, m };
    };
    const hole = new THREE.BoxGeometry(DOOR.w, DOOR.h, 0.3);
    hole.translate(0, DOOR.h / 2, 0.15);
    this.cut = solo(hole, mask({}));
    this.far = solo(new THREE.PlaneGeometry(1, 1), mask({ far: true }));
    this.v = new THREE.Vector3();
    this.m = new THREE.Matrix4();
    this.half = new THREE.Matrix4().makeRotationY(Math.PI);
    this.drawn = 0;
    this.mark('textures');
  }
  #paint() {
    const n = window.BASE_DETAIL ?? 512,
      rt = new THREE.WebGLArrayRenderTarget(n, n, LAYERS, {
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.RepeatWrapping,
        anisotropy: 8,
      }),
      m = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: paintV,
        fragmentShader: paintF,
        uniforms: { uL: u(0) },
        depthTest: false,
      }),
      q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m),
      c = new THREE.Camera();
    q.frustumCulled = false;
    for (let l = 0; l < LAYERS; l++) {
      m.uniforms.uL.value = l;
      m.uniformsNeedUpdate = true;
      this.renderer.setRenderTarget(rt, l);
      this.renderer.render(q, c);
    }
    this.renderer.setRenderTarget(null);
    m.dispose();
    return rt.texture;
  }
  #material(extra) {
    return new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: roomV,
      fragmentShader: roomF,
      defines: { LAMPS },
      uniforms: { ...this.U, ...extra },
      stencilWrite: true,
      stencilFunc: THREE.EqualStencilFunc,
    });
  }
  #sheet(canvas) {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  #mesh(g, m) {
    const o = new THREE.Mesh(g, m);
    o.matrixAutoUpdate = false;
    o.frustumCulled = false;
    return o;
  }
  // Something that moves inside a room: a door leaf, a person. It is lit all over alike. signs: a canvas for what is written on it.
  mover(quads, signs = null) {
    const m = this.#material({
        tL: u(null),
        tS: u(signs && this.#sheet(signs)),
        uFlat: u(new THREE.Vector3()),
        uBack: u(new THREE.Vector3()),
        uFog: u(new THREE.Vector3()),
        uThick: u(0),
        uOn: u(1),
        uWay: u(0),
        uSwing: u(new THREE.Matrix4()),
        uLa: u((this.dark ??= Array.from({ length: LAMPS }, () => new THREE.Vector4()))),
        uLb: u(this.dark),
      }),
      o = this.#mesh(geometry(quads), m);
    o.swing = m.uniforms.uSwing.value;
    return o;
  }
  // built: a finished room (quads, lights, doors, look). light: what the Bakery gave back. signs: a canvas for its plates.
  room(built, W, light, signs, { fog, thick }) {
    const tL = new THREE.DataTexture(light.map, W, W, THREE.RGBAFormat, THREE.HalfFloatType);
    tL.minFilter = tL.magFilter = THREE.LinearFilter;
    tL.needsUpdate = true;
    const tS = this.#sheet(signs);
    const down = built.lights
        .filter(l => l.n && l.n[1] < 0)
        .sort((a, b) => Math.max(...b.rgb) * b.h[0] * b.h[2] - Math.max(...a.rgb) * a.h[0] * a.h[2])
        .slice(0, LAMPS),
      four = f => Array.from({ length: LAMPS }, (_, i) => (down[i] ? f(down[i]) : new THREE.Vector4()));
    const m = this.#material({
      tL: u(tL),
      tS: u(tS),
      uFlat: u(new THREE.Vector3(-1, 0, 0)),
      uBack: u(new THREE.Vector3()),
      uFog: u(new THREE.Vector3(...fog)),
      uThick: u(thick),
      uOn: u(1),
      uWay: u(0),
      uSwing: u(HOME),
      uLa: u(four(l => new THREE.Vector4(...l.c, l.h[0]))),
      uLb: u(four(l => new THREE.Vector4(...l.rgb.map(v => v / 3.14), l.h[2]))),
    });
    const scene = new THREE.Scene(),
      walls = this.#mesh(geometry(built.quads, W), m);
    scene.matrixWorldAutoUpdate = false;
    scene.add(walls);
    const doors = built.doors.map(d => {
      const f = new THREE.Matrix4().makeRotationY(d.yaw).setPosition(d.x, d.y, d.z);
      return { d, f, back: f.clone().invert(), open: 0, to: null };
    });
    return { scene, m, walls, tL, tS, doors, fog, thick, on: 1 };
  }
  put(cell, mover) {
    cell.scene.add(mover);
    const U = mover.material.uniforms;
    U.uFog.value.set(...cell.fog);
    U.uThick.value = cell.thick;
  }
  // Stops drawing the faces from one place in the room's list to another, until the room is made again without them.
  hide(cell, from, to) {
    const {
      index,
      userData: { first },
    } = cell.walls.geometry;
    index.array.fill(0, first[from], first[to]);
    index.needsUpdate = true;
  }
  drop(cell) {
    cell.scene.traverse(o => {
      if (o.isMesh && !o.shared) {
        o.geometry.dispose();
        o.material.uniforms.tS.value?.dispose();
        o.material.dispose();
      }
    });
    cell.tL.dispose();
    cell.tS.dispose();
  }
  #fit() {
    const f = this.fixed,
      w = f?.w ?? innerWidth,
      h = f?.h ?? innerHeight,
      s = this.size,
      best = Math.min(devicePixelRatio || 1, TOUCH ? 2 : 1.75),
      px = f ? (f.px ?? best) : best * s.scale;
    if (w === s.w && h === s.h && Math.abs(px - s.px) < 0.01) return;
    Object.assign(s, { w, h, px });
    this.renderer.setPixelRatio(px);
    this.renderer.setSize(w, h, false);
    for (const c of this.cams) {
      c.aspect = w / h;
      c.fov = this.wide[w > h ? 0 : 1];
    }
  }
  // eye: where, in cell's own space, and which way.
  draw(eye, cell) {
    this.#fit();
    const { renderer: r, cams } = this,
      c = cams[0];
    c.rotation.set(eye.pitch, eye.yaw, eye.roll ?? 0, 'YXZ');
    c.position.set(eye.x, eye.y, eye.z);
    c.updateMatrix();
    c.matrixWorld.copy(c.matrix);
    c.matrixWorldInverse.copy(c.matrix).invert();
    c.updateProjectionMatrix();
    r.setClearColor(0, 1);
    r.state.buffers.stencil.setClear(255);
    r.state.buffers.stencil.setMask(255);
    r.state.buffers.depth.setMask(true);
    r.state.buffers.color.setMask(true);
    r.clear(true, true, true);
    this.drawn = 0;
    this.ref = 255;
    this.#go(cell, 0, 255, [-1, -1, 1, 1]);
  }
  #go(cell, depth, ref, view) {
    const { renderer: r, cams, U, v } = this,
      cam = cams[depth],
      e = cam.matrixWorld.elements;
    this.drawn++;
    if (this.guest) this.guest(cell, depth);
    U.uFace.value.set(-e[8], -e[9], -e[10]);
    cell.m.uniforms.uOn.value = cell.on;
    for (const o of cell.scene.children) {
      o.material.stencilRef = ref;
      if (o.material !== cell.m) o.material.uniforms.uOn.value = cell.on;
    }
    r.render(cell.scene, cam);
    const list = [];
    for (const p of cell.doors) {
      if (p.open <= 0) continue;
      v.set(e[12], e[13], e[14]).applyMatrix4(p.back);
      if (v.z > -1e-5) continue;
      const w = this.#seen(p.f, cam, view);
      if (w) list.push([p, w, v.length()]);
    }
    list.sort((a, b) => a[2] - b[2]);
    for (const [p, w] of list) {
      const q = p.to,
        end = !q?.cell || depth + 1 >= this.deepest || this.drawn >= this.most || this.ref < 3,
        n = --this.ref,
        { cut, far } = this;
      cut.o.matrixWorld.copy(p.f);
      cut.m.stencilRef = ref;
      r.render(cut.s, cam);
      far.m.stencilRef = n;
      far.m.colorWrite = end;
      if (end) {
        const f = q?.cell ? q.cell.fog : cell.fog,
          k = q?.cell ? q.cell.on : 0.4;
        far.m.uniforms.uC.value.set(...f.map(x => this.shown(x * k)));
      }
      r.render(far.s, cam);
      if (end) continue;
      const c = cams[depth + 1];
      c.matrixWorld.copy(q.door.f).multiply(this.half).multiply(p.back).multiply(cam.matrixWorld);
      c.matrixWorldInverse.copy(c.matrixWorld).invert();
      c.updateProjectionMatrix();
      this.#clip(c, q.door);
      this.#go(q.cell, depth + 1, n, w);
    }
  }
  shown(c) {
    c *= this.U.uExp.value;
    c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
    return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
  }
  // The part of the view a doorway fills, or null when it is out of sight.
  #seen(f, cam, view) {
    let a = 9,
      b = 9,
      c = -9,
      d = -9,
      near = 0;
    const m = this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(f).elements,
      w = DOOR.w / 2;
    for (const [x, y] of [
      [-w, 0],
      [w, 0],
      [w, DOOR.h],
      [-w, DOOR.h],
    ]) {
      const W = m[3] * x + m[7] * y + m[15];
      if (W < 0.02) {
        near++;
        continue;
      }
      const X = (m[0] * x + m[4] * y + m[12]) / W,
        Y = (m[1] * x + m[5] * y + m[13]) / W;
      a = Math.min(a, X);
      b = Math.min(b, Y);
      c = Math.max(c, X);
      d = Math.max(d, Y);
    }
    if (near === 4) return null;
    if (near) return view;
    const r = [Math.max(a, view[0]), Math.max(b, view[1]), Math.min(c, view[2]), Math.min(d, view[3])];
    return r[2] - r[0] > 0.002 && r[3] - r[1] > 0.002 ? r : null;
  }
  // Tilts the near plane onto the doorway, so nothing of the far room on this side of it is drawn (after Lengyel).
  #clip(cam, door) {
    const f = door.f.elements,
      i = cam.matrixWorldInverse.elements,
      n = [-f[8], -f[9], -f[10]],
      p = [f[12] - n[0] * 0.006, f[13], f[14] - n[2] * 0.006],
      C = [0, 1, 2].map(k => i[k] * n[0] + i[k + 4] * n[1] + i[k + 8] * n[2]),
      q = [0, 1, 2].map(k => i[k] * p[0] + i[k + 4] * p[1] + i[k + 8] * p[2] + i[k + 12]),
      w = -(C[0] * q[0] + C[1] * q[1] + C[2] * q[2]);
    if (w > -0.03) return;
    const P = cam.projectionMatrix.elements,
      s =
        2 /
        ((C[0] * (Math.sign(C[0]) + P[8])) / P[0] +
          (C[1] * (Math.sign(C[1]) + P[9])) / P[5] -
          C[2] +
          (w * (1 + P[10])) / P[14]);
    P[2] = C[0] * s;
    P[6] = C[1] * s;
    P[10] = C[2] * s + 1;
    P[14] = w * s;
  }
  get cam() {
    return this.cams[0];
  }
}
// Keeping pace and telling how it went are the same as out of doors.
export { pack, ALBEDO, DOOR, M };
