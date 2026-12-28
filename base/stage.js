// The stage every game stands on: open ground, sky, light, shadows, haze, and a
// steady frame rate. A game gives it a height function and tells it where the eye is.
import * as THREE from 'base/vendor/three.module.min.js';
import { Clip, LEVELS, WALK, S0 } from './ground.js';
import { Sky, makeStars } from './sky.js';
import { paintSurfaces } from './surfaces.js';
import { hash, smooth } from './random.js';
import { Mason } from './blocks.js';
import { Meteors } from './storms.js';
import { Frame, TOUCH } from './frame.js';
import { light as roomLight } from './roomlight.js';
import { Helper } from './helper.js';
import * as SH from './glsl.js';

export { TOUCH };

function noiseTexture() {
  const n = 256,
    d = new Uint8Array(n * n * 4),
    f = s => {
      const a = new Float32Array(n * n);
      for (let o = 0, p = 4, w = 0.5; o < 6; o++, p *= 2, w *= 0.56)
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++) {
            const u = (x / n) * p,
              v = (y / n) * p,
              i = Math.floor(u),
              j = Math.floor(v);
            let a1 = u - i,
              b1 = v - j;
            a1 = a1 * a1 * (3 - 2 * a1);
            b1 = b1 * b1 * (3 - 2 * b1);
            const h = (q, r) => hash(q % p, r % p, s + o);
            a[y * n + x] +=
              w *
              ((h(i, j) * (1 - a1) + h(i + 1, j) * a1) * (1 - b1) +
                (h(i, j + 1) * (1 - a1) + h(i + 1, j + 1) * a1) * b1);
          }
      let lo = 9,
        hi = -9;
      for (const q of a) {
        lo = Math.min(lo, q);
        hi = Math.max(hi, q);
      }
      return a.map(q => (q - lo) / (hi - lo));
    };
  const A = f(100),
    B = f(200),
    g = (x, y) => A[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = y * n + x,
        q = v => Math.max(0, Math.min(255, 128 + v * 620));
      d[k * 4] = A[k] * 255;
      d[k * 4 + 1] = B[k] * 255;
      d[k * 4 + 2] = q(g(x - 1, y) - g(x + 1, y));
      d[k * 4 + 3] = q(g(x, y - 1) - g(x, y + 1));
    }
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
const v4 = () => [new THREE.Vector4(), new THREE.Vector4()];

export class Stage extends Frame {
  // sample(x, z, T): ground height; out: where it leaves rock and hue. T is time in days.
  // land: another { v, f } to draw the ground with. tall: how far the highest ground stands over the lowest. dust: the colour of what
  // hangs in the air. haze: how much of it there is. gain: brighter for dark ground such as woods. moss: built things are overgrown;
  // 'mixed' where the ground is green, and not where it is sand (out.hue below 0).
  // torch: whether something burning can be carried (flame.js): it lights what is about it, and costs a little where it does not.
  // wear: [damp, rust, cracks, dust], each 0 to 1, for built things and rooms; leave it out and it costs nothing.
  constructor(
    canvas,
    {
      sample,
      out,
      wind = [1, 0],
      land = { v: SH.sandV, f: SH.sandF },
      tall = 260,
      dust = [0.7, 0.45, 0.25],
      haze = 0.024,
      gain = 1,
      moss = false,
      wear = null,
      torch = false,
      uniforms = {},
    },
  ) {
    super();
    Object.assign(this, {
      landShader: land,
      tall,
      dust,
      gain,
      moss,
      torch,
      flames: [],
      carried: [],
      wear: wear && new THREE.Vector4(...wear),
    });
    this.warm = new THREE.Scene();
    this.mark('code');
    const r = (this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    }));
    r.autoClear = false;
    r.debug.checkShaderErrors = window.BASE_TEST === true; // asking makes the browser wait for each program in turn
    this.cam = new THREE.PerspectiveCamera(62, 1, 0.22, 26000);
    this.cam.rotation.order = 'YXZ';
    this.scene = new THREE.Scene();
    this.solid = new THREE.Group();
    this.scene.add(this.solid); // everything in solid casts shadows
    this.sample = sample;
    this.clip = new Clip(sample, out);
    this.sky = new Sky(haze);
    this.shade = new THREE.Scene();
    this.shadeFor = null;
    this.eye = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
    this.placed = new Set();
    this.frame = 0;
    this.dark = 0;
    this.exposure = 1;
    this.overcast = 0;
    this.eclipse = 0;
    this.wide = [58, 72];
    this.lift = 0;
    this.ceil = new THREE.WebGLArrayRenderTarget(256, 256, LEVELS, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
    });
    this.ceil.texture.wrapS = this.ceil.texture.wrapT = THREE.RepeatWrapping;
    this.casc = [64, 400, 4200].map((R, i) => {
      const n = TOUCH ? (i ? 1024 : 1536) : 2048,
        rt = new THREE.WebGLRenderTarget(n, n, {
          minFilter: THREE.NearestFilter,
          magFilter: THREE.NearestFilter,
          generateMipmaps: false,
        });
      rt.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType);
      rt.depthTexture.compareFunction = THREE.LessEqualCompare;
      rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.LinearFilter;
      return {
        R,
        rt,
        cam: new THREE.OrthographicCamera(-R, R, R, -R, 1, 12000),
        at: new THREE.Vector3(1e9, 0, 0),
        light: new THREE.Vector3(),
        m: new THREE.Matrix4(),
        dirty: true,
      };
    });
    const { sky, casc: C, clip } = this,
      u = v => ({ value: v }),
      col = (...a) => u(new THREE.Color(...a));
    this.U = {
      tH: u(clip.tH),
      tA: u(clip.tA),
      tC: u(this.ceil.texture),
      tSky: u(sky.tex),
      tN: u(noiseTexture()),
      tM: u(paintSurfaces(r, window.BASE_DETAIL ?? 1024)),
      tS0: u(C[0].rt.depthTexture),
      tS1: u(C[1].rt.depthTexture),
      tS2: u(C[2].rt.depthTexture),
      uSM: u(C.map(c => c.m)),
      uSO: u(C.map(() => new THREE.Vector3())),
      uSR: u(new THREE.Vector3(...C.map(c => c.R))),
      uO: u(Array.from({ length: LEVELS }, () => new THREE.Vector2())),
      uLod: u(new THREE.Vector3(0, WALK - 1, 0)),
      uCamMod: u(new THREE.Vector2()),
      uCam: u(new THREE.Vector3()),
      uSun: u(sky.sun),
      uLight: u(sky.light),
      uLightCol: u(sky.lightCol),
      uAmbUp: u(sky.ambUp),
      uAmbSide: u(sky.ambSide),
      uSunDisc: u(sky.sunDisc),
      uDustCol: col(),
      uExp: u(1),
      uHaze: u(1 / 9000),
      uStorm: u(0),
      uTime: u(0),
      uNight: u(0),
      uFrost: u(0),
      uHeat: u(0),
      uGust: u(0.3),
      uWind: u(new THREE.Vector2(...wind)),
      uHorizon: u(0),
      uWall: u(new THREE.Vector4(0, 1, 1, 0)),
      uFlash: u(new THREE.Vector4(0, 1, 0, 0)),
      uFlashCol: col(0.7, 0.82, 1.25),
      uTorch: u(new THREE.Vector4()),
      uEmber: u(new THREE.Vector4()),
      uDim: u(new THREE.Vector3(1, 1, 1)),
      uMan: u(new THREE.Vector4()),
      uUnder: u(new THREE.Vector4(0, 0, 26, 1)),
      uCover: u(new THREE.Vector4(0, 1400, 0, 0)),
      uMist: u(new THREE.Vector4(0, 0, 20, 0.2)),
      uCloud: u(0),
      uStormy: u(0),
      uDusk: u(0),
    };
    Object.assign(this.U, uniforms);
    this.before = []; // called once a frame when the eye is set and before anything is drawn
    this.#ground();
    this.#heavens();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.flat = new THREE.Camera();
    this.ceilMat = new THREE.ShaderMaterial({
      vertexShader: SH.ceilV,
      fragmentShader: SH.ceilF,
      uniforms: {
        tH: this.U.tH,
        uO: this.U.uO,
        uLod: this.U.uLod,
        uLight: this.U.uLight,
        uL: u(0),
        uHard: u(0.12),
        uTall: u(tall),
      },
      depthTest: false,
      depthWrite: false,
    });
    this.depthMat = new THREE.ShaderMaterial({
      vertexShader: SH.depthV,
      fragmentShader: SH.depthF,
      side: THREE.DoubleSide,
    });
    this.deepU = {
      uDeepAmb: u(new THREE.Vector3()),
      uDeepFog: u(new THREE.Vector4()),
      uLampP: u([0, 1, 2].map(() => new THREE.Vector3())),
      uLampC: u([0, 1, 2].map(() => new THREE.Vector4())),
      tLit: u((this.unlit = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1))),
      tBack: u(this.unlit),
      uBakeAt: u(new THREE.Vector3()),
      uBakeSize: u(new THREE.Vector3(1, 1, 1)),
      uBake: u(new THREE.Vector3()),
    };
    this.unlit.needsUpdate = true;
    this.deepStone = this.mat(
      SH.builtV,
      SH.builtF,
      {
        uRoomA: { value: v4() },
        uRoomB: { value: v4() },
        uDoor: { value: v4() },
        uSeen: { value: 1 },
        uCarve: { value: 0 },
        uWear: { value: this.wear },
        ...this.deepU,
      },
      { defines: this.wear ? { DEEP: 1, WEAR: 1 } : { DEEP: 1 } },
    );
    this.rehearse(new THREE.Mesh(new Mason(0.5).block(0, 0, 0, 1, 1, 1).geometry(), this.deepStone));
    this.stone = this.stoneMat();
    this.mark('textures');
  }
  // A part of the world that can be switched off whole, with show(false): give it to whatever is built there in place of the stage.
  part() {
    const g = [this.scene, this.solid, this.shade].map(o => {
        const q = new THREE.Group();
        o.add(q);
        return q;
      }),
      p = Object.assign(Object.create(this), {
        scene: g[0],
        solid: g[1],
        shade: g[2],
        on: true,
        before: { push: f => this.before.push(full => p.on && f(full)) },
      });
    p.show = on => {
      if (p.on === on) return;
      p.on = on;
      for (const q of g) q.visible = on;
      this.dirty();
    };
    return p;
  }
  // Things that are not on stage yet but will be: their programs are built now, not in the middle of play.
  rehearse(...objects) {
    for (const o of objects) {
      o.frustumCulled = false;
      this.warm.add(o);
    }
  }
  async compile() {
    const { renderer: r, scene, cam, warm } = this;
    await Promise.all([r.compileAsync(scene, cam), r.compileAsync(warm, cam, scene)]);
  }
  mat(vertexShader, fragmentShader, extra = {}, o = {}) {
    if (this.torch) o = { ...o, defines: { ...o.defines, TORCH: 1 } };
    return new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { ...this.U, ...extra },
      ...o,
    });
  }
  // Stone, for anything a Mason made. Rooms are dark boxes lit from a doorway.
  stoneMat(rooms = [], o = {}) {
    const A = v4(),
      B = v4(),
      D = v4();
    rooms.slice(0, 2).forEach((r, i) => {
      A[i].set(...r.c, 1);
      B[i].set(...r.h, 0);
      D[i].set(...r.d, r.k);
    });
    return this.mat(
      SH.builtV,
      SH.builtF,
      {
        uRoomA: { value: A },
        uRoomB: { value: B },
        uDoor: { value: D },
        uSeen: { value: 1 },
        uCarve: { value: 0 },
        uWear: { value: this.wear },
      },
      this.moss || this.wear
        ? {
            ...o,
            defines: {
              ...(this.moss && { MOSS: 1 }),
              ...(this.moss === 'mixed' && { MIXED: 1 }),
              ...(this.wear && { WEAR: 1 }),
              ...o.defines,
            },
          }
        : o,
    );
  }
  // Put an object at a place in the world. The eye is always the origin when drawing, so far places stay exact.
  put(object, at, casts = true) {
    (casts ? this.solid : this.scene).add(object);
    const e = { object, at };
    this.placed.add(e);
    if (casts) this.dirty();
    return e;
  }
  take(e) {
    e.object.removeFromParent();
    this.placed.delete(e);
    this.dirty();
  }
  // Sharpness of the shadows, 0..1: how many dots across each of the three maps.
  shadowSize(k) {
    this.casc.forEach((c, i) => {
      const n = Math.max(512, Math.round(((TOUCH ? (i ? 1024 : 1536) : 2048) * k) / 256) * 256);
      if (c.rt.width === n) return;
      c.rt.setSize(n, n);
      c.dirty = true;
    });
    this.fresh = true;
  }
  dirty() {
    for (const c of this.casc) c.dirty = true;
  }
  mesh(mason, at, rooms) {
    const m = new THREE.Mesh(mason.geometry(), rooms?.length ? this.stoneMat(rooms) : this.stone);
    m.renderOrder = 1;
    return this.put(m, at);
  }

  #ground() {
    const Q = 16,
      g = (this.gg = new THREE.InstancedBufferGeometry()),
      p = [],
      ix = [];
    for (let j = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) p.push(i / Q, 0, j / Q);
    for (let j = 0; j < Q; j++)
      for (let i = 0; i < Q; i++) {
        const a = j * (Q + 1) + i,
          b = a + 1,
          c = a + Q + 1,
          d = c + 1;
        ix.push(a, c, b, b, c, d);
      }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
    g.setIndex(ix);
    this.blocks = new THREE.InstancedBufferAttribute(new Float32Array(LEVELS * 64 * 4), 4);
    this.blocks.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aBlock', this.blocks);
    this.land = new THREE.Mesh(g, this.mat(this.landShader.v, this.landShader.f));
    this.land.frustumCulled = false;
    this.land.renderOrder = 2;
    this.scene.add(this.land);
    this.frustum = new THREE.Frustum();
    this.vp = new THREE.Matrix4();
    this.bx = new THREE.Box3();
  }
  #layGround() {
    let n = 0,
      pX = 0,
      pZ = 0,
      pE = -1;
    const a = this.blocks.array,
      { x: ex, y: ey, z: ez } = this.eye,
      { bx, cam } = this;
    this.frustum.setFromProjectionMatrix(
      this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
    );
    for (let l = this.clip.low; l < this.clip.top; l++) {
      const B = 32 * S0 * 2 ** l,
        cx = Math.round(ex / (2 * B)) * 2 * B,
        cz = Math.round(ez / (2 * B)) * 2 * B;
      for (let i = -4; i < 4; i++)
        for (let j = -4; j < 4; j++) {
          const x = cx + i * B,
            z = cz + j * B;
          if (
            pE > 0 &&
            x >= pX - pE - 0.01 &&
            x + B <= pX + pE + 0.01 &&
            z >= pZ - pE - 0.01 &&
            z + B <= pZ + pE + 0.01
          )
            continue;
          bx.min.set(x - ex, -90 - ey, z - ez);
          bx.max.set(x + B - ex, this.tall - ey, z + B - ez);
          if (!this.frustum.intersectsBox(bx)) continue;
          a[n * 4] = x - ex;
          a[n * 4 + 1] = z - ez;
          a[n * 4 + 2] = B;
          a[n * 4 + 3] = l;
          n++;
        }
      pX = cx;
      pZ = cz;
      pE = 4 * B;
    }
    this.gg.instanceCount = n;
    this.blocks.needsUpdate = true;
  }
  #heavens() {
    const { renderer: r, sky, U } = this,
      u = v => ({ value: v }),
      { geometry, pole } = makeStars();
    const milky = new THREE.WebGLRenderTarget(TOUCH ? 1024 : 2048, TOUCH ? 512 : 1024, {
      depthBuffer: false,
      wrapS: THREE.RepeatWrapping,
    });
    const q = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        vertexShader: SH.ceilV,
        fragmentShader: SH.milkyF,
        uniforms: { uPole: u(pole) },
        depthTest: false,
      }),
    );
    q.frustumCulled = false;
    r.setRenderTarget(milky);
    r.render(q, new THREE.Camera());
    r.setRenderTarget(null);
    this.turn = new THREE.Matrix3();
    this.back = new THREE.Matrix3();
    this.wheel = new THREE.Vector3(0, 0.5, -0.87).normalize();
    this.tm = new THREE.Matrix4();
    this.dome = new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
      ),
      this.mat(
        SH.skyV,
        SH.skyF,
        {
          tMilky: u(milky.texture),
          uTurn: u(this.turn),
          uMoon: u(sky.moon),
          uMoonB: u(1),
          uEcl: u(0),
          uAur: u(0),
          uHalo: u(0),
        },
        { side: THREE.DoubleSide, depthWrite: false },
      ),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 5;
    this.scene.add(this.dome);
    this.stars = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        vertexShader: SH.starV,
        fragmentShader: SH.starF,
        uniforms: {
          uBack: u(this.back),
          uMoon: u(sky.moon),
          uPx: u(2),
          uNight: U.uNight,
          uTime: U.uTime,
          uStorm: U.uStorm,
          uGone: u(0),
          uVeil: u(0),
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.stars.frustumCulled = false;
    this.stars.renderOrder = 6;
    this.scene.add(this.stars);
    this.meteors = new Meteors(this);
  }
  // Light and air for this moment. overcast and eclipse (0..1) take the sun away; inside is how far into a dark room the eye is.
  light(T, dt, { inside = 0, storm = 0 } = {}) {
    const { sky, U } = this,
      first = this.frame < 2;
    this.frame++;
    sky.update(T, first);
    const o = this.overcast,
      e = this.eclipse,
      k = (1 - 0.8 * o) * (1 - 0.985 * e),
      a = (1 - 0.62 * o) * (1 - 0.9 * e);
    sky.lightCol.multiplyScalar(k);
    U.uDim.value.set(a, a * (1 - 0.03 * o), a * (1 - 0.05 * o + 0.1 * e));
    this.amb ??= [new THREE.Color(), new THREE.Color()];
    this.amb[0].copy(sky.ambUp).multiplyScalar(a);
    this.amb[1].copy(sky.ambSide).multiplyScalar(a);
    U.uAmbUp.value = this.amb[0];
    U.uAmbSide.value = this.amb[1];
    const A = this.amb[0],
      L = sky.lightCol,
      el = Math.max(0.1, sky.light.y);
    const D = this.dust;
    U.uDustCol.value.setRGB(
      D[0] * (A.r * 0.45 + L.r * el * 0.12),
      D[1] * (A.g * 0.45 + L.g * el * 0.12),
      D[2] * (A.b * 0.4 + L.b * el * 0.12),
    );
    const y = sky.sun.y,
      dusk = (U.uDusk.value = smooth(-0.3, -0.03, y) * (1 - smooth(0.1, 0.36, y)) * (1 - o));
    if (y > -0.03) {
      sky.lightCol.r *= 1 + 0.1 * dusk;
      sky.lightCol.g *= 1 - 0.16 * dusk;
      sky.lightCol.b *= 1 - 0.4 * dusk;
    }
    U.uNight.value = sky.night;
    this.dome.material.uniforms.uMoonB.value = sky.moonBright;
    this.dome.material.uniforms.uEcl.value = e;
    this.tm.makeRotationAxis(this.wheel, T * Math.PI * 2 + (this.spin ?? 0));
    this.back.setFromMatrix4(this.tm);
    this.turn.copy(this.back).transpose();
    const lum =
      0.35 * (L.r * 0.3 + L.g * 0.6 + L.b * 0.1) * Math.max(0.12, sky.light.y) +
      (A.r * 0.3 + A.g * 0.6 + A.b * 0.1);
    let want =
      Math.min(7, (0.52 * (1 + 0.8 * sky.night)) / Math.pow(lum + 0.004, 0.66)) *
      this.gain *
      (1 - 0.38 * o) *
      (1 - 0.45 * e);
    want *= (1 + 2 * inside * (1 - 0.6 * sky.night)) * (1 - 0.35 * storm);
    this.meteors.update(dt, sky.night * (1 - o) * (1 - storm));
    this.exposure = first ? want : this.exposure + (want - this.exposure) * (1 - Math.exp(-dt * 1.6));
    U.uExp.value = this.exposure;
  }
  #shadeDunes(l) {
    const r = this.renderer;
    this.quad.material = this.ceilMat;
    this.ceilMat.uniforms.uL.value = l;
    this.ceilMat.uniformsNeedUpdate = true;
    r.setRenderTarget(this.ceil, l);
    r.render(this.quad, this.flat);
    r.setRenderTarget(null);
  }
  #shadows(force) {
    const { casc, eye, sky, scene, solid, renderer: r } = this;
    casc.forEach((c, i) => {
      const moved = Math.hypot(c.at.x - eye.x, c.at.y - eye.y, c.at.z - eye.z) / c.R,
        turned = c.light.distanceTo(sky.light);
      if (this.lift > c.R * 1.2) return (c.at.x = 1e9); // too high for this one to reach the ground: nothing is asked of it
      if (!(
        force ||
        this.fresh ||
        i === 0 ||
        moved > 0.2 ||
        (this.frame % 7 === i && (c.dirty || moved > 0.13 || turned > (i === 1 ? 0.0022 : 0.006)))
      ))
        return; // the two wide ones never in the same frame, if it can be helped
      c.dirty = false;
      c.at.set(eye.x, eye.y, eye.z);
      c.light.copy(sky.light);
      c.cam.position.copy(sky.light).multiplyScalar(6000);
      c.cam.position.y -= this.lift;
      c.cam.up.set(0, 1, 0);
      c.cam.lookAt(0, -this.lift, 0); // round the place below, for an eye in the air
      c.cam.updateMatrixWorld();
      c.cam.updateProjectionMatrix();
      c.m.multiplyMatrices(c.cam.projectionMatrix, c.cam.matrixWorldInverse);
      if (this.body) this.body.visible = i === 0;
      const out = i ? this.figures?.filter(o => o.visible) : null;
      if (out) for (const o of out) o.visible = false; // other players (figure.js) move too, so only the near map has them
      if (this.small) for (const s of this.small) s.visible = i < 1;
      scene.overrideMaterial = this.depthMat;
      const hid = scene.children.filter(o => o !== solid && o.visible);
      for (const o of hid) o.visible = false;
      r.setRenderTarget(c.rt);
      r.clear();
      r.render(scene, c.cam);
      if (this.shadeFor) {
        this.shadeFor(i);
        r.render(this.shade, c.cam);
      }
      r.setRenderTarget(null);
      for (const o of hid) o.visible = true;
      scene.overrideMaterial = null;
      if (this.body) this.body.visible = !!this.bodySeen;
      if (out) for (const o of out) o.visible = true;
      if (this.small) for (const s of this.small) s.visible = true;
    });
    this.fresh = false;
    casc.forEach((c, i) => this.U.uSO.value[i].set(eye.x - c.at.x, eye.y - c.at.y, eye.z - c.at.z));
  }
  #fit() {
    const f = this.fixed,
      w = f?.w ?? innerWidth,
      h = f?.h ?? innerHeight,
      s = this.size,
      px = f
        ? (f.px ?? Math.min(devicePixelRatio || 1, TOUCH ? 2 : 1.75))
        : Math.min(devicePixelRatio || 1, TOUCH ? 2 : 1.75) * s.scale * (this.sharp ?? 1);
    if (w === s.w && h === s.h && Math.abs(px - s.px) < 0.01) return;
    Object.assign(s, { w, h, px });
    this.renderer.setPixelRatio(px);
    this.renderer.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.fov = this.wide[w > h ? 0 : 1];
    this.cam.updateProjectionMatrix();
  }
  // Somewhere new, all at once.
  // A room of its own, away from the world: only it is drawn, by its own lamps. sky: whether it is open above.
  // lamps: [{ at:[x,y,z] in the world, c:[r,g,b], r: reach }], at most three. null to come back out.
  // things: what the walker bumps into there, [{ d: { x, y, z, yaw }, solids }]. Given these, the room's light is worked
  // out as it opens: lamps throw soft shadows, corners are darker, and walls hand on their colour.
  enter(deep) {
    this.deep = deep;
    const D = this.deepU;
    this.baked?.dispose();
    this.baked = null;
    D.uBake.value.x = 0;
    D.tLit.value = D.tBack.value = this.unlit;
    if (!deep) return;
    if (deep.things) this.#bake(deep);
    D.uDeepAmb.value.fromArray(deep.ambient);
    D.uDeepFog.value.set(...deep.fog, deep.thick);
    for (let i = 0; i < 3; i++)
      D.uLampC.value[i].set(...(deep.lamps[i]?.c ?? [0, 0, 0]), deep.lamps[i]?.r ?? 1);
  }
  // The eye is this many metres above the ground, for a game in which one can fly; 0 for one that walks. From the air less is kept of what
  // is near and more of what is far. now: at once, when somebody has just been put there: call settle() after it.
  rise(lift, now) {
    const { clip, cam, U } = this;
    if (!lift && !this.lift && !now) return;
    this.lift = lift;
    clip.span(lift, lift ? LEVELS : WALK, now);
    U.uLod.value.set(
      lift ? Math.max(clip.low, Math.min(LEVELS - 4, Math.log2(lift / 13))) : clip.low,
      clip.top - 1,
      lift ? 1 : 0,
    );
    const near = lift > 40 ? Math.min(12, lift * 0.012) : 0.22,
      far = lift ? 92000 : 26000;
    if (Math.abs(near - cam.near) > 0.05 * near || far !== cam.far) {
      cam.near = near;
      cam.far = far;
      cam.updateProjectionMatrix();
    }
  }
  settle(T, l) {
    const { x, z } = this.eye;
    const { low, top } = this.clip;
    if (l !== undefined) return l < low || l >= top ? undefined : this.clip.reset(l, x, z, T);
    for (let i = low; i < top; i++) this.clip.reset(i, x, z, T);
    this.frame = 0;
  }
  draw(T, { full = false, budget = 2.5, fast = false } = {}) {
    const { eye: e, U, cam, clip, renderer: r } = this;
    this.#fit();
    clip.update(e.x, e.z, T, budget);
    cam.rotation.set(e.pitch, e.yaw, e.roll);
    cam.position.set(0, 0, 0);
    cam.updateMatrixWorld();
    U.uHorizon.value = -Math.tan(e.pitch) / Math.tan((cam.fov * Math.PI) / 360);
    for (let l = 0; l < LEVELS; l++) {
      const s = S0 * 2 ** l,
        m = v => {
          v = (v / s) % 256;
          return v < 0 ? v + 256 : v;
        };
      U.uO.value[l].set(m(e.x), m(e.z));
    }
    const m = v => ((v % 512) + 512) % 512;
    U.uCamMod.value.set(m(e.x), m(e.z));
    U.uCam.value.set(e.x, e.y, e.z);
    for (const p of this.placed) p.object.position.set(p.at.x - e.x, p.at.y - e.y, p.at.z - e.z);
    if (this.ember) {
      const f = this.lift ? null : this.ember(e);
      if (f)
        U.uEmber.value.set(f[0] - e.x, f[1] - e.y, f[2] - e.z, (0.04 + 0.3 * U.uNight.value) * (f[3] ?? 1));
      else U.uEmber.value.w = 0;
    } // ember(eye): the nearest fire [x, y, z, strength], if a game has any
    const burning = this.flames.filter(f => f.place(e));
    U.uTorch.value.w = 0;
    if (burning.length && !this.lift) {
      const { at, light, power } = burning[0];
      U.uTorch.value.set(
        at.x - e.x,
        at.y - e.y,
        at.z - e.z,
        (0.05 + 0.05 * this.overcast + 0.24 * U.uNight.value) * light * power,
      );
    }
    if (this.deep) return this.#drawDeep();
    const { low, top } = clip,
      n = top - low;
    if (full || low < (this.shaded ?? low)) for (let l = low; l < top; l++) this.#shadeDunes(l);
    else {
      this.#shadeDunes(low + (this.frame % n));
      if (fast) this.#shadeDunes(low + ((this.frame * 3 + 1) % n));
    }
    this.shaded = low;
    this.#layGround();
    for (const f of this.before) f(full);
    this.#shadows(full);
    this.stars.visible = U.uNight.value > 0.01;
    this.stars.material.uniforms.uPx.value = Math.max(1.4, this.size.px * 1.35);
    r.setRenderTarget(null);
    if (!this.warmed) this.#dress();
    r.clear();
    r.render(this.scene, cam);
  }
  // Off to one side, so that nothing waits for it; the light comes up over half a second when it is ready.
  #bake({ things, lamps }) {
    const o = things[0].d,
      lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9],
      id = (this.bakeId = (this.bakeId ?? 0) + 1);
    for (const s of things[0].solids)
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], s.lo[i]);
        hi[i] = Math.max(hi[i], s.hi[i]);
      }
    const room = {
      lo,
      hi,
      things: things.map(({ d, solids }) => ({ solids, yaw: d.yaw, at: [d.x - o.x, d.y - o.y, d.z - o.z] })),
      lamps: lamps.map(l => ({ c: l.c, r: l.r, at: [l.at[0] - o.x, l.at[1] - o.y, l.at[2] - o.z] })),
    };
    const show = (r, x) => {
      if (id !== this.bakeId || !this.deep) return;
      const D = this.deepU,
        tex = d => {
          const t = new THREE.Data3DTexture(d, ...r.N);
          t.minFilter = t.magFilter = THREE.LinearFilter;
          t.needsUpdate = true;
          return t;
        };
      this.baked = {
        ...r,
        lit: tex(r.lit),
        back: tex(r.back),
        from: [o.x + lo[0], o.y + lo[1], o.z + lo[2]],
        dispose() {
          this.lit.dispose();
          this.back.dispose();
        },
      };
      D.tLit.value = this.baked.lit;
      D.tBack.value = this.baked.back;
      D.uBakeSize.value.fromArray(r.size);
      D.uBake.value.set(x, r.top, r.cell);
    };
    if (window.BASE_TEST) return show(roomLight(room), 1); // tests want it at once
    this.bakeShow = show;
    this.baker ??= new Helper(
      new URL('./roomlight.js', import.meta.url),
      m => ({ id: m.id, r: roomLight(m.room) }),
      a => {
        if (a.id === this.bakeId) this.bakeShow(a.r, 0.01);
      },
    );
    this.baker.ask({ id, room });
  }
  #drawDeep() {
    const from = this.carried.map(o => o.parent);
    for (const o of this.carried) this.scene.add(o); // what is in the hand comes along
    const { eye: e, deep, scene, cam, renderer: r, deepU: D, U } = this,
      keep = new Set([...deep.objects, ...this.carried, ...(deep.sky ? [this.dome, this.stars] : [])]),
      torch = U.uTorch.value,
      hid = scene.children.filter(o => o.visible && !keep.has(o));
    if (this.baked) {
      const f = this.baked.from,
        b = D.uBake.value;
      b.x = Math.min(1, b.x + Math.min(0.05, (performance.now() - (this.lastDeep ?? 0)) / 1000) * 2);
      this.lastDeep = performance.now();
      D.uBakeAt.value.set(f[0] - e.x, f[1] - e.y, f[2] - e.z);
    }
    deep.lamps.forEach((l, i) => {
      D.uLampP.value[i].set(l.at[0] - e.x, l.at[1] - e.y, l.at[2] - e.z);
      if (l.flicker) {
        const t = U.uTime.value,
          k =
            1 +
            l.flicker * (Math.sin(t * 9.1) * 0.5 + Math.sin(t * 13.7 + 1) * 0.35 + Math.sin(t * 23.3) * 0.25);
        D.uLampC.value[i].set(l.c[0] * k, l.c[1] * k, l.c[2] * k, l.r);
      }
    });
    if (deep.lamps.length < 3) {
      const i = deep.lamps.length,
        t = U.uTime.value;
      D.uLampP.value[i].copy(torch);
      if (torch.w > 0) {
        const k = 0.92 + 0.08 * Math.sin(t * 11 + 2 * Math.sin(t * 7.3));
        D.uLampC.value[i].set(2.4 * k, 1.05 * k, 0.34 * k, -3.4);
      } else D.uLampC.value[i].set(0, 0, 0, 1);
    } // what is carried lights a room too, where there is a lamp to spare
    for (const o of hid) o.visible = false;
    if (deep.sky) this.stars.visible = U.uNight.value > 0.01;
    else U.uNight.value = 0;
    r.setRenderTarget(null);
    r.setClearColor(0, 1);
    r.clear();
    r.render(scene, cam);
    for (const o of hid) o.visible = true;
    this.carried.forEach((o, i) => from[i]?.add(o));
  }
  // Draws everything once before anyone is looking, hidden things too: some graphics drivers only finish a
  // program when it is first drawn with, which can take a second. What lies outside the view counts too, and what only casts shadows.
  #dress() {
    this.warmed = true;
    const hid = [],
      few = [],
      none = [],
      far = [],
      { scene, shade, casc, warm, cam, renderer: r } = this;
    for (const all of [scene, shade])
      all.traverse(o => {
        if (!o.visible) {
          hid.push(o);
          o.visible = true;
        }
        if (o.frustumCulled) {
          far.push(o);
          o.frustumCulled = false;
        }
        if (o.isInstancedMesh && o.count === 0) {
          none.push(o);
          o.count = 1;
        }
        const g = o.geometry;
        if (g?.isInstancedBufferGeometry && g.instanceCount === 0) {
          few.push(g);
          g.instanceCount = 1;
        }
      });
    r.setRenderTarget(casc[0].rt);
    r.render(shade, casc[0].cam);
    r.setRenderTarget(null);
    this.fresh = true;
    r.clear();
    r.render(scene, cam);
    r.render(warm, cam);
    for (const o of hid) o.visible = false;
    for (const o of far) o.frustumCulled = true;
    for (const o of none) o.count = 0;
    for (const g of few) g.instanceCount = 0;
  }
}
