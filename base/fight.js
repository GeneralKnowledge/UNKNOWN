// Blows for the one who is playing: a sword or bare hands, being hurt, being knocked out and waking up later. There is no dying and no
// starting again: whoever falls wakes where they fell, or near it, some hours later and poorer. What it does to the world is the world's business (world.js).
import * as THREE from 'base/vendor/three.module.min.js';
import { Flame } from './flame.js';
const TIME = 0.55;
// What can be in the hand, by st.sword: how far it reaches, how hard it hits and by how much that varies.
const HANDS = [{ reach: 1.8, hit: 0.14, more: 0 }, { reach: 2.6, hit: 0.42, more: 0.2 }, { reach: 2.7, hit: 0.6, more: 0.25 }];
// 1 a sword: hilt at the origin, point along +y. 2 an axe, its edge towards +x, red hot.
function blade(kind = 1) {
  const P = [], C = [], tri = (a, b, c, k) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) C.push(...k); }, bar = (x, y0, y1, z, k, t = 1) => { const q = [[-x, y0, -z], [x, y0, -z], [x, y0, z], [-x, y0, z], [-x * t, y1, -z * t], [x * t, y1, -z * t], [x * t, y1, z * t], [-x * t, y1, z * t]]; for (const [a, b, c, d] of [[0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0]]) { tri(q[a], q[b], q[c], k); tri(q[a], q[c], q[d], k); } };
  if (kind === 2) {
    const wood = [0.13, 0.075, 0.04], iron = [0.085, 0.082, 0.085], hot = [2.2, 0.4, 0.1], T = 0.026; bar(0.019, -0.34, 0.70, 0.022, wood, 0.85); bar(0.026, -0.37, -0.33, 0.028, iron); bar(0.030, 0.47, 0.67, 0.034, iron); for (const y of [-0.06, 0.0, 0.06]) bar(0.0235, y - 0.018, y + 0.018, 0.0265, [0.09, 0.045, 0.03]);
    const E = [[0.215, 0.38], [0.262, 0.46], [0.275, 0.55], [0.262, 0.64], [0.20, 0.735]], I = [[0.02, 0.50], [0.02, 0.53], [0.02, 0.57], [0.02, 0.61], [0.02, 0.645]], M = E.map((e, i) => [e[0] * 0.8 + I[i][0] * 0.2, e[1] * 0.8 + I[i][1] * 0.2]);
    const face = (a, b, c, ka, kb, kc) => { P.push(...a, ...b, ...c); C.push(...ka, ...kb, ...kc); }; for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const p = (q, t) => [q[0], q[1], s * t], a = p(I[i], T), b = p(I[i + 1], T), c = p(M[i], T * 0.45), d = p(M[i + 1], T * 0.45), e = p(E[i], 0), f = p(E[i + 1], 0); face(a, c, d, iron, iron, iron); face(a, d, b, iron, iron, iron); face(c, e, f, iron, hot, hot); face(c, f, d, iron, hot, iron); }
    tri([-0.02, 0.50, T], [-0.02, 0.64, T], [-0.17, 0.57, 0], iron); tri([-0.02, 0.50, -T], [-0.02, 0.64, -T], [-0.17, 0.57, 0], iron); tri([-0.02, 0.64, T], [-0.02, 0.64, -T], [-0.17, 0.57, 0], iron); tri([-0.02, 0.50, T], [-0.02, 0.50, -T], [-0.17, 0.57, 0], iron); // a spike behind
  } else {
  bar(0.018, -0.12, 0.05, 0.018, [0.10, 0.06, 0.04]); bar(0.10, 0.05, 0.075, 0.018, [0.16, 0.13, 0.09]); bar(0.026, 0.075, 0.80, 0.006, [0.34, 0.34, 0.33]); bar(0.026, 0.80, 0.93, 0.006, [0.34, 0.34, 0.33], 0.05); bar(0.03, -0.16, -0.12, 0.03, [0.16, 0.13, 0.09]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
}
const V = `attribute vec3 aCol;varying vec3 vP,vN,vC;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=mat3(modelMatrix)*normal;vC=aCol;gl_Position=projectionMatrix*viewMatrix*w;}`;
export class Fight {
  // people: People. st: where the player is; keeps hp (0 to 1), sword (0 none, 1 a sword, 2 a flaming axe), helmet, plates. one: Traveller. onOut(): goes dark; the game moves time on and calls wake().
  constructor(stage, people, st, one, { frag, sound, hint, onOut }) {
    Object.assign(this, { stage, people, st, one, sound, hint, onOut, t: 9, hit: true, sore: 0 }); st.hp ??= 1; st.sword ??= 0; st.wear ??= 0;
    this.mesh = new THREE.Mesh(blade(), stage.mat(V, `${frag}
varying vec3 vP,vN,vC;void main(){vec3 n=normalize(vN),V=-normalize(vP);if(dot(n,V)<0.)n=-n;float hot=sat((vC.x-.5)*.7);vec3 k=min(vC,vec3(.4));float shine=smoothstep(.02,.0,vC.x-vC.z*1.35)*mix(.45,1.,smoothstep(.1,.3,vC.x));float sh=softSand(vP.xz,vP.y+uCam.y);vec3 c=k*uLightCol*sh*sat(dot(n,uLight))*.33+k*mix(uAmbSide,uAmbUp,n.y*.5+.5)*.4+uLightCol*sh*pow(sat(dot(n,normalize(uLight+V))),40.)*.3*shine+skyAt(reflect(-V,n))*.10*shine;gl_FragColor=vec4(film(air(c,vP))+hot*hot*vec3(1.,.42,.10),1.);}`, {}, { side: THREE.DoubleSide }));
    this.arms = [null, this.mesh.geometry, blade(2)]; this.flame = new Flame(stage); stage.carried.push(this.mesh, this.flame.mesh);
    this.red = document.createElement('div'); this.red.id = 'hurt'; document.getElementById('view').after(this.red);
    this.at = { x: 0, y: 0, z: 0 }; this.mesh.visible = false; stage.put(this.mesh, this.at); people.onBlow = (o, n) => this.#hurt(o, n); people.onClash = (x, z) => this.#ring(x, z, 0.5); this.y = new THREE.Vector3(0, 1, 0); this.v = new THREE.Vector3();
  }
  #ring(x, z, k) { const { eye } = this.stage, dx = x - eye.x, dz = z - eye.z, d = Math.hypot(dx, dz); this.sound.clang?.(k / (1 + (d / 14) ** 2), Math.sin(Math.atan2(dx, -dz) + eye.yaw) * 0.7); }
  strike() { if (this.t < TIME || this.st.out) return; this.t = 0; this.hit = false; this.sound.swish?.(); if (this.st.sword === 2) this.sound.whoosh?.(); }
  #hurt(o, n) { const { st } = this; if (st.out || this.gone) return; if (Math.hypot(o.x - st.x, o.z - st.z) > 2.5) return; st.hp -= n * (st.wear & 32 ? 0.5 : 1) * (st.wear & 16 ? 0.75 : 1); this.sore = 1; this.#ring(st.x, st.z, st.wear ? 0.9 : 0.4); if (st.hp <= 0) { st.hp = 0; st.out = true; this.onOut(o); } }
  wake(hp = 0.45) { this.st.out = false; this.st.hp = hp; this.sore = 0; this.people.fray.clear(); }
  // reach: with a sword one hits from further off, and harder.
  update(dt) {
    const { st, one } = this; this.t += dt; one.swing = this.t < TIME ? this.t / TIME : 0; one.armed = !!st.sword; this.feel(dt, this.people.hunted);
    if (!this.hit && this.t > TIME * 0.5) { this.hit = true; const r = this.people.struck(st, st.first ? st.yaw : one.yaw, HANDS[st.sword].reach, HANDS[st.sword].hit + HANDS[st.sword].more * Math.random()); if (r) { this.#ring(st.x, st.z, r.who.wear || r.who.world.kin(r.who.p) === 'machine' ? 1 : 0.35); if (r.dead) this.onKill?.(r); } }
this.carry(dt);
  }
  // Getting over it, sooner when nobody is after you.
  feel(dt, hunted) { const { st } = this; this.sore = Math.max(0, this.sore - dt * 0.7); if (!st.out) st.hp = Math.min(1, st.hp + dt * (hunted ? 0.004 : 0.022)); const red = Math.min(0.95, this.sore * 0.5 + Math.max(0, 0.75 - st.hp) * 0.9); if (Math.abs(red - (this.was ?? 0)) > 0.02) this.red.style.opacity = this.was = red; }
  // Puts what is carried into the hand. By itself for places where nobody fights, such as a room.
  carry(dt) {
    const { st, one, mesh, flame, at, v } = this, arm = one.J?.arms?.[1], seen = !!(st.sword && arm && one.mesh.visible); mesh.visible = seen; if (st.sword && this.arms[st.sword] !== mesh.geometry) { mesh.geometry = this.arms[st.sword]; mesh.scale.setScalar(st.sword === 2 ? 1.18 : 1); }
    if (st.sword !== 2 || !arm) flame.out(); if (!seen) { if (st.sword === 2 && st.first && arm) { const s = Math.sin(st.yaw), c = Math.cos(st.yaw); flame.hidden = true; flame.burn(st.x - s * 0.5 + c * 0.35, st.y + 1.35, st.z - c * 0.5 - s * 0.35, dt); } else flame.out(); return; }
    const [, , h, , fa] = arm, { F, R } = one.J, k = this.t < TIME ? 1 : 0; Object.assign(at, { x: h[0] + fa[0] * 0.05, y: h[1] + fa[1] * 0.05, z: h[2] + fa[2] * 0.05 });
    if (st.sword !== 2) { v.set(fa[0] * 0.6 * k + F[0] * (1 - 0.4 * k), fa[1] * k * 0.6 - 0.35 * (1 - k) + 0.25 * k, fa[2] * 0.6 * k + F[2] * (1 - 0.4 * k)).normalize(); mesh.quaternion.setFromUnitVectors(this.y, v); return; }
    // the axe is held up and out to the side, like a torch, with its edge turned outwards, and comes down edge first
    const up = this.up = (this.up ?? 1) + ((k ? 0 : 1) - (this.up ?? 1)) * (1 - Math.exp(-dt * (k ? 30 : 9))), w = 1 - up; v.set(fa[0] * w + (F[0] * 0.42 + R[0] * 0.34) * up, fa[1] * w + 0.86 * up + 0.25 * w, fa[2] * w + (F[2] * 0.42 + R[2] * 0.34) * up).normalize();
    const X = this.X ??= new THREE.Vector3(), Z = this.Z ??= new THREE.Vector3(), M = this.M ??= new THREE.Matrix4(); X.crossVectors(v, Z.set(R[0], R[1], R[2])).normalize(); X.multiplyScalar(1 - 0.85 * up).addScaledVector(Z, 0.85 * up); X.addScaledVector(v, -X.dot(v)).normalize(); Z.crossVectors(X, v); M.makeBasis(X, v, Z); mesh.quaternion.setFromRotationMatrix(M);
    flame.hidden = false; flame.burn(at.x + v.x * 0.72 + X.x * 0.12, at.y + v.y * 0.72 + X.y * 0.12, at.z + v.z * 0.72 + X.z * 0.12, dt, 1, 1 + w * 0.8);
  }
}
