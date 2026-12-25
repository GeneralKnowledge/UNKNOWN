import * as THREE from '../vendor/three.module.min.js';
import { Clip, LEVELS, S0 } from './clip.js';
import { sample, out, smooth, builtNear, worldToLocal, WIND, hash } from './world.js';
import { Sky, makeStars, DAY_SECONDS } from './sky.js';
import { build, floorAt, push, Mason } from './build.js';
import { Sound } from './sound.js';
import * as SH from './shaders.js';

const $ = id => document.getElementById(id), touch = matchMedia('(pointer:coarse)').matches;
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.autoClear = false; renderer.sortObjects = true;
const cam = new THREE.PerspectiveCamera(62, 1, 0.22, 26000); cam.rotation.order = 'YXZ';
const scene = new THREE.Scene(), built = new THREE.Group(); scene.add(built);
const clip = new Clip(), sky = new Sky(), sound = new Sound();

// ------------------------------------------------------------------ state
const START = { x: 27, z: 0, yaw: Math.PI / 2, pitch: 0.02, T: 0.055 };
const st = { ...START, y: 60, vy: 0, ground: true, walked: 0, played: 0, far: 0, seen: {} };
const prefs = { vol: 0.8, look: 1 };
const KEY = 'erg-1', store = { get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* no storage here: the walk is just not kept */ } } };
const save = () => store.set({ x: st.x, y: st.y, z: st.z, yaw: st.yaw, pitch: st.pitch, T: st.T, walked: st.walked, played: st.played, far: st.far, seen: st.seen, prefs });
// How far the desert has gone from being only beautiful. Nothing at all for most of the first hour.
const odd = () => Math.max(smooth(2700, 7200, st.played) * 0.8, smooth(3800, 11000, st.far)) * smooth(900, 2400, st.played);

// ------------------------------------------------------------------ shared inputs to the shaders
function noiseTexture() {
  const n = 256, d = new Uint8Array(n * n * 4), f = s => {
    const a = new Float32Array(n * n);
    for (let o = 0, p = 4, w = 0.5; o < 6; o++, p *= 2, w *= 0.56) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n * p, v = y / n * p, i = Math.floor(u), j = Math.floor(v); let a1 = u - i, b1 = v - j; a1 = a1 * a1 * (3 - 2 * a1); b1 = b1 * b1 * (3 - 2 * b1);
      const h = (q, r) => hash(q % p, r % p, s + o);
      a[y * n + x] += w * ((h(i, j) * (1 - a1) + h(i + 1, j) * a1) * (1 - b1) + (h(i, j + 1) * (1 - a1) + h(i + 1, j + 1) * a1) * b1);
    }
    let lo = 9, hi = -9; for (const q of a) { lo = Math.min(lo, q); hi = Math.max(hi, q); } return a.map(q => (q - lo) / (hi - lo));
  };
  const A = f(100), B = f(200), g = (x, y) => A[((y + n) % n) * n + (x + n) % n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = y * n + x, q = v => Math.max(0, Math.min(255, 128 + v * 620)); d[k * 4] = A[k] * 255; d[k * 4 + 1] = B[k] * 255; d[k * 4 + 2] = q(g(x - 1, y) - g(x + 1, y)); d[k * 4 + 3] = q(g(x, y - 1) - g(x, y + 1)); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const ceil = new THREE.WebGLArrayRenderTarget(256, 256, LEVELS, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
ceil.texture.wrapS = ceil.texture.wrapT = THREE.RepeatWrapping;

const CASC = [64, 400, 4200].map((R, i) => {
  const n = touch ? (i ? 1024 : 1536) : 2048, rt = new THREE.WebGLRenderTarget(n, n, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  rt.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); rt.depthTexture.compareFunction = THREE.LessEqualCompare; rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.LinearFilter;
  return { R, rt, cam: new THREE.OrthographicCamera(-R, R, R, -R, 1, 12000), at: new THREE.Vector3(1e9, 0, 0), light: new THREE.Vector3(), m: new THREE.Matrix4(), dirty: true };
});
const U = {
  tH: { value: clip.tH }, tA: { value: clip.tA }, tC: { value: ceil.texture }, tSky: { value: sky.tex }, tN: { value: noiseTexture() },
  tS0: { value: CASC[0].rt.depthTexture }, tS1: { value: CASC[1].rt.depthTexture }, tS2: { value: CASC[2].rt.depthTexture },
  uSM: { value: CASC.map(c => c.m) }, uSO: { value: CASC.map(() => new THREE.Vector3()) }, uSR: { value: new THREE.Vector3(...CASC.map(c => c.R)) },
  uO: { value: Array.from({ length: LEVELS }, () => new THREE.Vector2()) }, uCamMod: { value: new THREE.Vector2() }, uCam: { value: new THREE.Vector3() },
  uSun: { value: sky.sun }, uLight: { value: sky.light }, uLightCol: { value: sky.lightCol }, uAmbUp: { value: sky.ambUp }, uAmbSide: { value: sky.ambSide }, uSunDisc: { value: sky.sunDisc },
  uDustCol: { value: new THREE.Color() }, uExp: { value: 1 }, uHaze: { value: 1 / 9000 }, uStorm: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 }, uFrost: { value: 0 }, uHeat: { value: 0 }, uGust: { value: 0.3 },
  uWind: { value: new THREE.Vector2(...WIND) }, uHorizon: { value: 0 },
};
const mat = (vertexShader, fragmentShader, extra = {}, o = {}) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...U, ...extra }, ...o });

// ------------------------------------------------------------------ the ground
const Q = 16, gg = new THREE.InstancedBufferGeometry();
{
  const p = [], ix = []; for (let j = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) p.push(i / Q, 0, j / Q);
  for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const a = j * (Q + 1) + i, b = a + 1, c = a + Q + 1, d = c + 1; ix.push(a, c, b, b, c, d); }
  gg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); gg.setIndex(ix);
}
const blocks = new THREE.InstancedBufferAttribute(new Float32Array(LEVELS * 64 * 4), 4); blocks.setUsage(THREE.DynamicDrawUsage); gg.setAttribute('aBlock', blocks);
const sand = new THREE.Mesh(gg, mat(SH.sandV, SH.sandF)); sand.frustumCulled = false; sand.renderOrder = 2; scene.add(sand);
const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), bx = new THREE.Box3();
function layBlocks() {
  let n = 0; const a = blocks.array;
  frustum.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  let pX = 0, pZ = 0, pE = -1;
  for (let l = 0; l < LEVELS; l++) {
    const B = 32 * S0 * 2 ** l, cx = Math.round(st.x / (2 * B)) * 2 * B, cz = Math.round(st.z / (2 * B)) * 2 * B;
    for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) {
      const x = cx + i * B, z = cz + j * B;
      if (pE > 0 && x >= pX - pE - 0.01 && x + B <= pX + pE + 0.01 && z >= pZ - pE - 0.01 && z + B <= pZ + pE + 0.01) continue;
      bx.min.set(x - st.x, -60 - eye.y, z - st.z); bx.max.set(x + B - st.x, 230 - eye.y, z + B - st.z);
      if (!frustum.intersectsBox(bx)) continue;
      a[n * 4] = x - st.x; a[n * 4 + 1] = z - st.z; a[n * 4 + 2] = B; a[n * 4 + 3] = l; n++;
    }
    pX = cx; pZ = cz; pE = 4 * B;
  }
  gg.instanceCount = n; blocks.needsUpdate = true;
}

// ------------------------------------------------------------------ dune shadows
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; const flatCam = new THREE.Camera();
const ceilMat = new THREE.ShaderMaterial({ vertexShader: SH.ceilV, fragmentShader: SH.ceilF, uniforms: { tH: U.tH, uO: U.uO, uLight: U.uLight, uL: { value: 0 }, uHard: { value: 0.12 } }, depthTest: false, depthWrite: false });
function shadeDunes(l) { quad.material = ceilMat; ceilMat.uniforms.uL.value = l; ceilMat.uniformsNeedUpdate = true; renderer.setRenderTarget(ceil, l); renderer.render(quad, flatCam); renderer.setRenderTarget(null); }

// ------------------------------------------------------------------ what was built
const depthMat = new THREE.ShaderMaterial({ vertexShader: SH.depthV, fragmentShader: SH.depthF, side: THREE.DoubleSide });
const v4 = () => [new THREE.Vector4(), new THREE.Vector4()];
const stoneMat = (rooms = []) => {
  const A = v4(), B = v4(), D = v4(); rooms.slice(0, 2).forEach((r, i) => { A[i].set(...r.c, 1); B[i].set(...r.h, 0); D[i].set(...r.d, r.k); });
  return mat(SH.builtV, SH.builtF, { uRoomA: { value: A }, uRoomB: { value: B }, uDoor: { value: D }, uSeen: { value: 1 }, uCarve: { value: 0 } });
};
const plainStone = stoneMat(), live = new Map(); let look = 0;
function tendBuildings(all) {
  const near = builtNear(st.x, st.z, 4300, 17000), keep = new Set(near.map(d => d.id));
  for (const [id, e] of live) if (!keep.has(id)) { built.remove(e.mesh); e.mesh.geometry.dispose(); if (e.mesh.material !== plainStone) e.mesh.material.dispose(); live.delete(id); }
  near.sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z));
  let n = 0;
  for (const d of near) if (!live.has(d.id)) {
    const b = build(d), own = b.rooms.length || d.type === 'dusk', mesh = new THREE.Mesh(b.geometry(), own ? stoneMat(b.rooms) : plainStone);
    mesh.rotation.y = d.yaw; mesh.renderOrder = 1; built.add(mesh); live.set(d.id, { d, mesh, solids: b.solids, rooms: b.rooms });
    CASC.forEach(c => c.dirty = true);
    if (++n >= (all ? 1e9 : 1)) break;
  }
}
// the walker, who is only ever seen as a shadow
const me = (() => { const b = new Mason(0.5); b.block(-0.12, 0, 0, 0.17, 0.85, 0.2); b.block(0.12, 0, 0, 0.17, 0.85, 0.2); b.block(0, 0.75, 0, 0.62, 0.72, 0.4, { tx: 0.78 }); b.block(0, 1.42, 0, 0.27, 0.36, 0.28, { tx: 0.8 }); const m = new THREE.Mesh(b.geometry(), plainStone); m.visible = false; built.add(m); return m; })();

function castShadows(force) {
  CASC.forEach((c, i) => {
    const moved = Math.hypot(c.at.x - st.x, c.at.y - eye.y, c.at.z - st.z) / c.R, turned = c.light.distanceTo(sky.light);
    if (!(force || i === 0 || c.dirty && frame % 7 === i || moved > 0.14 || turned > (i === 1 ? 0.0022 : 0.006))) return;
    c.dirty = false; c.at.set(st.x, eye.y, st.z); c.light.copy(sky.light);
    c.cam.position.copy(sky.light).multiplyScalar(6000); c.cam.up.set(0, 1, 0); c.cam.lookAt(0, 0, 0); c.cam.updateMatrixWorld(); c.cam.updateProjectionMatrix();
    c.m.multiplyMatrices(c.cam.projectionMatrix, c.cam.matrixWorldInverse);
    me.visible = i === 0;
    scene.overrideMaterial = depthMat; const hid = scene.children.filter(o => o !== built && o.visible); hid.forEach(o => o.visible = false);
    renderer.setRenderTarget(c.rt); renderer.clear(); renderer.render(scene, c.cam); renderer.setRenderTarget(null);
    hid.forEach(o => o.visible = true); scene.overrideMaterial = null; me.visible = false;
  });
  CASC.forEach((c, i) => U.uSO.value[i].set(st.x - c.at.x, eye.y - c.at.y, st.z - c.at.z));
}

// ------------------------------------------------------------------ sky
const milky = new THREE.WebGLRenderTarget(touch ? 1024 : 2048, touch ? 512 : 1024, { depthBuffer: false, wrapS: THREE.RepeatWrapping });
const { geometry: starGeo, pole } = makeStars();
const turn = new THREE.Matrix3(), back = new THREE.Matrix3(), gone = { value: 0 };
quad.material = new THREE.ShaderMaterial({ vertexShader: SH.ceilV, fragmentShader: SH.milkyF, uniforms: { uPole: { value: pole } }, depthTest: false });
renderer.setRenderTarget(milky); renderer.render(quad, flatCam); renderer.setRenderTarget(null);
const dome = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat(SH.skyV, SH.skyF, { tMilky: { value: milky.texture }, uTurn: { value: turn }, uMoon: { value: sky.moon }, uMoonB: { value: 1 } }, { side: THREE.BackSide, depthWrite: false }));
dome.frustumCulled = false; dome.renderOrder = 5; scene.add(dome);
const stars = new THREE.Points(starGeo, new THREE.ShaderMaterial({ vertexShader: SH.starV, fragmentShader: SH.starF, uniforms: { uBack: { value: back }, uPx: { value: 2 }, uNight: U.uNight, uTime: U.uTime, uStorm: U.uStorm, uGone: gone }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
stars.frustumCulled = false; stars.renderOrder = 6; scene.add(stars);
const wheel = new THREE.Vector3(-0.0, 0.5, -0.87).normalize(), tm = new THREE.Matrix4();

// ------------------------------------------------------------------ footprints
const FN = 2600, fg = new THREE.InstancedBufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1.1, 1, 0, -1.1, 1, 0, 1.1, -1, 0, 1.1]), 3)); fg.setIndex([0, 2, 1, 0, 3, 2]);
const fAt = new THREE.InstancedBufferAttribute(new Float32Array(FN * 4), 4), fHow = new THREE.InstancedBufferAttribute(new Float32Array(FN * 4), 4); fg.setAttribute('aAt', fAt); fg.setAttribute('aHow', fHow);
const feet = { n: 0, side: 1, ox: 0, oz: 0, born: new Float64Array(FN), due: 0 }, footO = { value: new THREE.Vector3() };
const prints = new THREE.Mesh(fg, mat(SH.footV, SH.footF, { uFootO: footO }, { transparent: true, depthWrite: false, side: THREE.DoubleSide })); prints.frustumCulled = false; prints.renderOrder = 7; scene.add(prints);
let clock = 0;
function print(x, z, heading, side, bare = 0, age = 0) {
  if (feet.n === 0 || Math.hypot(x - feet.ox, z - feet.oz) > 6000) { feet.ox = Math.round(x); feet.oz = Math.round(z); fHow.array.fill(0); feet.n = 0; }
  const k = feet.n++ % FN, y = sample(x, z, clip.lv[0].T);
  if (out.rock > 0.3) return;
  fAt.setXYZW(k, x - feet.ox, y, z - feet.oz, 0); fHow.setXYZW(k, heading, side, 1, bare); feet.born[k] = clock - age; fAt.needsUpdate = fHow.needsUpdate = true;
}
function agePrints(dt) {
  feet.wear = (feet.wear ?? 0) + dt; if (feet.wear < 0.7) return;
  const w = feet.wear * (0.6 + 1.2 * U.uGust.value + 40 * wind.storm * wind.storm) * rate; feet.wear = 0;
  for (let k = 0; k < Math.min(FN, feet.n); k++) fHow.array[k * 4 + 2] = Math.max(0, fHow.array[k * 4 + 2] - w / 560);
  fHow.needsUpdate = true;
}

// ------------------------------------------------------------------ blown sand
const DN = touch ? 900 : 1600, dg = new THREE.InstancedBufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); dg.setIndex([0, 1, 2, 0, 2, 3]);
dg.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(DN * 4).map(Math.random), 4)); dg.instanceCount = DN;
const drift = new THREE.Vector2(), dustAmt = { value: 0 }, dust = new THREE.Mesh(dg, mat(SH.dustV, SH.dustF, { uDust: dustAmt, uDrift: { value: drift } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide })); dust.frustumCulled = false; dust.renderOrder = 8; scene.add(dust);

// ------------------------------------------------------------------ weather
const wind = { gust: 0.3, storm: 0 };
const wave = (t, s) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return hash(i, s, 60) * (1 - u) + hash(i + 1, s, 60) * u; };
// Storms come about every other day, never on the first.
function stormAt(T) { const d = Math.floor(T); if (d < 1 || hash(d, 1, 70) > 0.55 && d !== 1) return 0; const c = d + 0.2 + 0.5 * hash(d, 2, 70), w = 0.05 + 0.05 * hash(d, 3, 70); return smooth(c - w, c - w * 0.55, T) * (1 - smooth(c + w * 0.5, c + w, T)); }

// ------------------------------------------------------------------ walking
const eye = { y: 60, dip: 0, bob: 0, inside: 0, slide: 0 }, keys = new Set(), stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 }, lookT = { id: null, x: 0, y: 0 };
let rate = 1, resting = false, playing = false, frame = 0, auto = false;
const vel = { x: 0, z: 0 }, groundT = () => clip.lv[0].T;
function around(r) { const L = []; for (const e of live.values()) { const d = Math.hypot(e.d.x - st.x, e.d.z - st.z); if (d < r + e.mesh.geometry.boundingSphere.radius) L.push(e); } return L; }
function walk(dt) {
  let ix = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + stick.x;
  let iz = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) + stick.y;
  if (auto && !iz) iz = -1;
  const m = Math.hypot(ix, iz); if (m > 1) { ix /= m; iz /= m; }
  const jog = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(stick.x, stick.y) > 0.97 || auto && touch;
  let sp = resting ? 0 : jog ? 7 : 4;
  const T = groundT(), h0 = sample(st.x, st.z, T), rock = out.rock, gx = (sample(st.x + 0.4, st.z, T) - h0) / 0.4, gz = (sample(st.x, st.z + 0.4, T) - h0) / 0.4, sl = Math.hypot(gx, gz);
  const onSand = st.ground && st.y < h0 + 0.12;
  const s = Math.sin(st.yaw), c = Math.cos(st.yaw); let wx = ix * c + iz * s, wz = -ix * s + iz * c;
  if (onSand && sl > 0.01) { const up = (wx * gx + wz * gz); sp *= 1 / (1 + 1.5 * Math.max(0, up)) * (1 + 0.35 * Math.max(0, Math.min(0.6, -up))); }
  if (!onSand) sp *= 1.03;
  wx *= sp; wz *= sp;
  // the slip face gives way under you
  eye.slide += ((onSand && rock < 0.3 && sl > 0.5 ? Math.min(1, (sl - 0.5) * 5) : 0) - eye.slide) * Math.min(1, dt * 4);
  if (eye.slide > 0.02 && sl > 0.01 && !resting) { const k = eye.slide * (wx * gx + wz * gz > 0.1 ? 0.5 : 1.7) / sl; wx -= gx * k; wz -= gz * k; } // but it can be climbed
  const k = 1 - Math.exp(-dt * (st.ground ? 9 : 1.5)); vel.x += (wx - vel.x) * k; vel.z += (wz - vel.z) * k;
  let nx = st.x + vel.x * dt, nz = st.z + vel.z * dt;
  const step = Math.hypot(nx - st.x, nz - st.z), hn = sample(nx, nz, T);
  if (hn > st.y + 0.05 && hn - Math.max(h0, st.y - 0.3) > step * 1.35 + 0.02) { // too steep: go along it instead
    const g = sl || 1, d = ((nx - st.x) * gx + (nz - st.z) * gz) / (g * g); if (d > 0) { nx -= gx * d; nz -= gz * d; }
    if (sample(nx, nz, T) - st.y > 0.65) { nx = st.x; nz = st.z; }
  }
  let floor = -1e9, onStone = false; eye.room = 0; eye.under = 0;
  for (const e of around(3)) {
    const [lx, lz] = worldToLocal(e.d, nx, nz), p = { x: lx, y: st.y - e.d.y, z: lz };
    if (push(e.solids, p, 0.42)) { const C = Math.cos(e.d.yaw), S = Math.sin(e.d.yaw); nx = e.d.x + p.x * C + p.z * S; nz = e.d.z - p.x * S + p.z * C; }
    const f = floorAt(e.solids, p.x, p.y, p.z) + e.d.y; if (f > floor) floor = f;
    for (const r of e.rooms) if (Math.abs(p.x - r.c[0]) < r.h[0] && Math.abs(p.y + 1 - r.c[1]) < r.h[1] && Math.abs(p.z - r.c[2]) < r.h[2]) eye.room = 1;
  }
  const moved = Math.hypot(nx - st.x, nz - st.z); st.x = nx; st.z = nz; st.walked += moved;
  const hh = sample(nx, nz, T); if (floor > hh + 0.02) onStone = true;
  const g = Math.max(hh, floor);
  if (st.y > g + 0.65 || !st.ground && st.y > g) { st.vy -= 9.8 * dt; st.y += st.vy * dt; st.ground = false; if (st.y <= g) { eye.dip = Math.min(0.5, -st.vy * 0.05); if (st.vy < -3) sound.step('sand', 0.6); st.y = g; st.vy = 0; st.ground = true; } }
  else { st.y += (g - st.y) * (g > st.y ? 1 - Math.exp(-dt * 14) : 1 - Math.exp(-dt * 18)); if (g - st.y > 0.6) st.y = g - 0.6; st.vy = 0; st.ground = true; }
  if (st.ground && moved > 0) {
    const stride = jog ? 1.15 : 0.82; eye.bob += moved / stride * Math.PI; feet.due += moved;
    if (feet.due > stride) {
      feet.due = 0; feet.side *= -1; const hd = Math.atan2(vel.x, vel.z), stone = onStone || rock > 0.4;
      sound.step(stone ? 'stone' : 'sand', (jog ? 0.2 : 0.13) * (0.8 + 0.4 * Math.random()));
      if (!stone) print(st.x + Math.cos(hd) * 0.13 * feet.side, st.z - Math.sin(hd) * 0.13 * feet.side, hd, -feet.side);
    }
  }
  st.far = Math.max(st.far, Math.hypot(st.x, st.z));
}

// ------------------------------------------------------------------ things that are not quite right
const other = { next: 200 };
const seenFrom = (x, z) => { const a = Math.atan2(-(x - st.x), -(z - st.z)) - st.yaw; return Math.cos(a) > 0.2; };
function unease(dt) {
  const o = odd(); gone.value = 0.45 * smooth(0.45, 1, o);
  if (o < 0.12) return;
  // The watchers turn, but never while looked at.
  for (const e of live.values()) if (e.d.type === 'statue' && e.d.k < 1.5) {
    const D = Math.hypot(e.d.x - st.x, e.d.z - st.z); if (D < 25 || D > 900 || seenFrom(e.d.x, e.d.z)) continue;
    const want = Math.atan2(e.d.x - st.x, e.d.z - st.z), a = ((want - e.d.yaw + 9.42478) % 6.28319) - 3.14159; e.d.yaw += Math.sign(a) * Math.min(Math.abs(a), dt * 0.05); e.mesh.rotation.y = e.d.yaw;
  }
  // Now and then your trail, when you turn round, is two trails.
  other.next -= dt;
  if (o > 0.3 && other.next < 0 && st.ground && !eye.room && Math.hypot(vel.x, vel.z) > 3) {
    const h = Math.atan2(vel.x, vel.z), sx = Math.cos(h), sz = -Math.sin(h);
    if (seenFrom(st.x + Math.sin(h) * 20, st.z + Math.cos(h) * 20)) {
      other.next = 420 + 500 * Math.random();
      const side = Math.random() < 0.5 ? -1 : 1, off = 2.6;
      for (let i = 0; i < 90; i++) { const b = 11 + i * 0.95; print(st.x - Math.sin(h) * b + sx * side * (off + 0.13 * (i % 2 * 2 - 1) + Math.sin(i * 0.07)), st.z - Math.cos(h) * b + sz * side * (off + 0.13 * (i % 2 * 2 - 1) + Math.sin(i * 0.07)), h, i % 2 ? 1 : -1, 1); }
    }
  }
}

// ------------------------------------------------------------------ one frame
const size = { w: 0, h: 0, px: 0, scale: 1, ms: 16 };
function fit() {
  const w = innerWidth, h = innerHeight, px = Math.min(devicePixelRatio || 1, touch ? 2 : 1.75) * size.scale;
  if (w === size.w && h === size.h && Math.abs(px - size.px) < 0.01) return;
  Object.assign(size, { w, h, px }); renderer.setPixelRatio(px); renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w > h ? 58 : 72; cam.updateProjectionMatrix();
}
const turnM = (a) => { tm.makeRotationAxis(wheel, a); back.setFromMatrix4(tm); turn.copy(back).transpose(); };
function uniforms() {
  for (let l = 0; l < LEVELS; l++) { const s = S0 * 2 ** l, m = v => { v = (v / s) % 256; return v < 0 ? v + 256 : v; }; U.uO.value[l].set(m(st.x), m(st.z)); }
  const m = v => ((v % 512) + 512) % 512; U.uCamMod.value.set(m(st.x), m(st.z)); U.uCam.value.set(st.x, eye.y, st.z);
}
function update(dt) {
  clock += dt; frame++;
  rate += ((resting ? 75 : 1) - rate) * (1 - Math.exp(-dt * 0.9));
  st.T += dt * rate / DAY_SECONDS;
  if (playing) { st.played += dt; walk(dt); unease(dt); }
  const f = st.T - Math.floor(st.T);
  wind.storm = stormAt(st.T); wind.gust = Math.min(1, 0.12 + 0.75 * wave(clock / 23, 1) * wave(clock / 71 + 9, 2) + 0.18 * wave(clock / 4, 3) + 0.7 * wind.storm);
  U.uGust.value = wind.gust; U.uStorm.value = 0.021 * wind.storm ** 2; U.uTime.value = clock % 3600;
  drift.x += WIND[0] * dt * (2 + 9 * wind.gust); drift.y += WIND[1] * dt * (2 + 9 * wind.gust); dustAmt.value = 0.12 + 0.7 * wind.gust * wind.gust + wind.storm; dust.visible = !eye.room;
  U.uHaze.value = 1 / (5200 + 6500 * wave(st.T * 1.7, 5));
  U.uFrost.value = smooth(0.86, 0.985, f) + (1 - smooth(0.0, 0.035, f)); if (st.T < 1) U.uFrost.value *= f < 0.5 ? 0.3 : 1; U.uHeat.value = smooth(0.12, 0.3, f) * (1 - smooth(0.42, 0.58, f));
  sky.update(st.T, frame < 2); U.uNight.value = sky.night; dome.material.uniforms.uMoonB.value = sky.moonBright;
  const a = sky.ambUp, L = sky.lightCol, el = Math.max(0.1, sky.light.y); U.uDustCol.value.setRGB(0.66 * (a.r * 0.45 + L.r * el * 0.11), 0.42 * (a.g * 0.45 + L.g * el * 0.11), 0.24 * (a.b * 0.40 + L.b * el * 0.11));
  turnM(st.T * Math.PI * 2);
  eye.inside += ((eye.room || 0) - eye.inside) * (1 - Math.exp(-dt / 1.1));
  const want = sky.targetExposure * (1 + 2.0 * eye.inside * (1 - 0.6 * sky.night)) * (1 - 0.45 * wind.storm); sky.exposure = frame < 3 ? want : sky.exposure + (want - sky.exposure) * (1 - Math.exp(-dt * 1.6)); U.uExp.value = sky.exposure;
  for (const e of live.values()) if (e.d.type === 'dusk') { const y = sky.sun.y, u = e.mesh.material.uniforms; u.uSeen.value = smooth(-0.32, -0.16, y) * (1 - smooth(0.05, 0.13, y)); u.uCarve.value = 0.8 * (1 - smooth(-0.08, 0.02, y)); e.mesh.visible = u.uSeen.value > 0.01; }
  // eyes
  eye.dip *= Math.exp(-dt * 5); eye.sit = (eye.sit ?? 0) + ((resting ? 1 : 0) - (eye.sit ?? 0)) * (1 - Math.exp(-dt * 2.2));
  eye.y = st.y + 1.68 - eye.dip - eye.sit * 0.78 + Math.abs(Math.sin(eye.bob)) * 0.045 - eye.slide * 0.1;
  cam.rotation.set(st.pitch, st.yaw, Math.sin(eye.bob) * 0.0016); cam.position.set(0, 0, 0); cam.updateMatrixWorld();
  U.uHorizon.value = -Math.tan(st.pitch) / Math.tan(cam.fov * Math.PI / 360);
  const high = smooth(-6, 10, st.y - sample(st.x + 40, st.z + 40, st.T));
  const o = odd(); sound.update({ gust: wind.gust, storm: wind.storm, inside: eye.inside, slide: eye.slide * Math.min(1, Math.hypot(vel.x, vel.z) / 3), hum: eye.slide * 0.8 + 0.5 * smooth(0.35, 0.9, o) * smooth(0.62, 0.95, wave(clock / 90, 7)), high });
  if (playing) sound.quiet(dt * Math.min(rate, 3), o);
}
function place() {
  for (const e of live.values()) e.mesh.position.set(e.d.x - st.x, e.d.y - eye.y, e.d.z - st.z);
  me.position.set(0, st.y - eye.y, 0); me.rotation.y = st.yaw; footO.value.set(feet.ox - st.x, -eye.y, feet.oz - st.z); fg.instanceCount = Math.min(FN, feet.n);
}
function draw(full) {
  fit(); clip.update(st.x, st.z, st.T, resting ? 9 : 2.5); uniforms();
  if (full || frame % 20 === 0) tendBuildings(full); place();
  if (full) for (let l = 0; l < LEVELS; l++) shadeDunes(l); else { shadeDunes(frame % LEVELS); if (rate > 3) shadeDunes((frame * 3 + 1) % LEVELS); }
  castShadows(full); layBlocks();
  stars.visible = U.uNight.value > 0.01; stars.material.uniforms.uPx.value = Math.max(1.4, size.px * 1.35);
  renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, cam);
}

// ------------------------------------------------------------------ arriving at things
let arrive = 0;
function noticing(dt) {
  if ((arrive -= dt) > 0) return; arrive = 1;
  for (const e of live.values()) { const D = Math.hypot(e.d.x - st.x, e.d.z - st.z), r = e.d.type === 'mountain' ? 750 : 75; if (D < r && !st.seen[e.d.id]) { st.seen[e.d.id] = Math.round(st.T * 100) / 100; if (e.d.type !== 'arch') { const a = Math.atan2(e.d.x - st.x, -(e.d.z - st.z)) + st.yaw; sound.tune(0.13, Math.sin(a) * 0.6, odd() > 0.4); } } }
}
const hint = (t, s = 7) => { const h = $('hint'); h.textContent = t; h.style.opacity = 1; clearTimeout(hint.t); hint.t = setTimeout(() => h.style.opacity = 0, s * 1000); };

// ------------------------------------------------------------------ hands
const lookBy = (dx, dy, k) => { st.yaw -= dx * k * prefs.look; st.pitch = Math.max(-1.5, Math.min(1.5, st.pitch - dy * k * prefs.look)); };
const cv = $('view');
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (e.code === 'Escape' || e.code === 'KeyP') { if (playing) pause(); else if (e.code === 'KeyP' && !$('menu').hidden) resume(); return; } if (!playing) return; keys.add(e.code); if (e.code === 'KeyF' && !e.repeat) auto = !auto; if (/Arrow|Space/.test(e.code)) e.preventDefault(); if (e.code === 'KeyR') resting = true; if (e.code === 'KeyW' || e.code === 'KeyS') auto = false; });
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'KeyR') resting = false; });
addEventListener('blur', () => { keys.clear(); resting = false; });
let dragging = false, tapped = 0;
cv.addEventListener('pointerdown', e => {
  if (!playing) return;
  if (e.pointerType === 'mouse') { dragging = true; try { cv.requestPointerLock?.()?.catch?.(() => {}); } catch { /* dragging still turns the view */ } return; }
  cv.setPointerCapture(e.pointerId);
  if (e.clientX < innerWidth * 0.45 && stick.id === null) { const t = performance.now(); auto = t - tapped < 320 ? true : false; tapped = t; Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 }); const s = $('stick'); s.style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY}px`; s.firstElementChild.style.transform = ''; }
  else if (lookT.id === null) Object.assign(lookT, { id: e.pointerId, x: e.clientX, y: e.clientY });
});
addEventListener('pointermove', e => {
  if (!playing) return;
  if (e.pointerType === 'mouse') { if (document.pointerLockElement === cv) lookBy(e.movementX, e.movementY, 0.0021); else if (dragging) lookBy(e.movementX, e.movementY, 0.0042); return; }
  if (e.pointerId === stick.id) { let x = (e.clientX - stick.ox) / 52, y = (e.clientY - stick.oy) / 52; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } stick.x = m < 0.12 ? 0 : x; stick.y = m < 0.12 ? 0 : y; $('stick').firstElementChild.style.transform = `translate(${x * 36}px,${y * 36}px)`; }
  else if (e.pointerId === lookT.id) { lookBy(e.clientX - lookT.x, e.clientY - lookT.y, 0.0052); lookT.x = e.clientX; lookT.y = e.clientY; }
});
const lift = e => { if (e.pointerType === 'mouse') dragging = false; if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; $('stick').style.display = 'none'; } if (e.pointerId === lookT.id) lookT.id = null; };
addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
document.addEventListener('pointerlockchange', () => { document.body.classList.toggle('held', !!document.pointerLockElement); if (!document.pointerLockElement && playing && !touch) pause(); });
for (const t of ['touchstart', 'touchmove', 'contextmenu', 'gesturestart']) cv.addEventListener(t, e => e.preventDefault(), { passive: false });
const rb = $('rest'); rb.addEventListener('pointerdown', e => { e.preventDefault(); resting = true; rb.setPointerCapture(e.pointerId); }); for (const t of ['pointerup', 'pointercancel']) rb.addEventListener(t, () => resting = false); rb.addEventListener('contextmenu', e => e.preventDefault());

function resume() { $('title').hidden = $('menu').hidden = true; playing = true; document.body.classList.add('play'); sound.vol = prefs.vol; sound.start(); if (!touch) try { cv.requestPointerLock?.()?.catch?.(() => {}); } catch { /* dragging still turns the view */ } }
function pause() { playing = false; resting = auto = false; keys.clear(); stick.x = stick.y = 0; stick.id = lookT.id = null; $('stick').style.display = 'none'; document.body.classList.remove('play'); $('menu').hidden = false; document.exitPointerLock?.(); sound.mute(true); save(); }
const how = touch ? 'Left thumb walks, and further out goes faster. Right thumb looks. Tap the left side twice to keep walking. Hold Rest and time passes.' : 'W A S D to walk, Shift to go faster, F to keep walking. The mouse looks. Hold R to rest while time passes. Escape pauses.';
$('keys').textContent = how; $('pause').onclick = pause; $('back').onclick = resume;
$('vol').oninput = e => { prefs.vol = +e.target.value; sound.setVolume(prefs.vol); }; $('look').oninput = e => prefs.look = +e.target.value;
function wake() { Object.assign(st, { x: START.x, z: START.z, yaw: START.yaw, pitch: START.pitch, vy: 0 }); st.y = home.y + 14; vel.x = vel.z = 0; }
$('home').onclick = () => { wake(); settle(); resume(); };
$('go').onclick = () => { resume(); if (st.played < 5) { setTimeout(() => hint(how, 11), 2500); } };
$('again').onclick = () => { Object.assign(st, { T: START.T, walked: 0, played: 0, far: 0, seen: {} }); wake(); feet.n = 0; settle(); resume(); setTimeout(() => hint(how, 11), 2500); };
document.addEventListener('visibilitychange', () => { if (document.hidden && playing) pause(); });
addEventListener('pagehide', save); setInterval(() => playing && save(), 15000);

// ------------------------------------------------------------------ beginning
const home = builtNear(0, 0, 10, 10)[0];
function settle() { for (let l = 0; l < LEVELS; l++) clip.reset(l, st.x, st.z, st.T); frame = 0; eye.inside = 0; update(0); draw(true); }
let last = 0, running = true;
function loop(t) {
  if (!running) return; requestAnimationFrame(loop);
  const raw = t - last; last = t; const dt = Math.min(0.05, raw / 1000);
  // Keep it smooth: draw a little coarser when the machine is struggling, finer when it is not.
  if (raw < 700) { size.ms += (raw - size.ms) * 0.03; if (frame % 60 === 59) { if (size.ms > 21) size.scale = Math.max(0.62, size.scale * 0.9); else if (size.ms < 17.4 && size.scale < 1) size.scale = Math.min(1, size.scale * 1.04); } }
  if (!playing && !$('menu').hidden) { return; }
  update(dt); if (playing) { agePrints(dt); noticing(dt); } draw(false);
}
async function begin() {
  const s = store.get(); wake();
  if (s && typeof s.x === 'number') { Object.assign(prefs, s.prefs); if (s.played > 20) { for (const k of ['x', 'y', 'z', 'yaw', 'pitch', 'T', 'walked', 'played', 'far', 'seen']) st[k] = s[k] ?? st[k]; $('go').dataset.back = 1; } }
  $('vol').value = prefs.vol; $('look').value = prefs.look;
  for (let l = LEVELS - 1; l >= 0; l--) { clip.reset(l, st.x, st.z, st.T); await new Promise(r => setTimeout(r)); }
  frame = 0; update(0); draw(true);
  const g = $('go'); g.disabled = false; g.textContent = g.dataset.back ? 'Keep walking' : 'Walk'; $('again').hidden = !g.dataset.back; $('fade').style.opacity = 0;
  if (window.ERG_TEST) return; requestAnimationFrame(t => { last = t; loop(t); });
}
// For the test tools: put the walker anywhere, at any hour, and draw.
window.erg = { st, U, sky, live, clip, eye, wind, size, renderer, CASC, keys, print, walk, update, draw, settle, builtNear, sample, odd, home, set: o => { Object.assign(st, o); if (o.y === undefined) st.y = sample(st.x, st.z, st.T); settle(); }, play: v => { playing = v; }, rest: v => { resting = v; } };
begin();
