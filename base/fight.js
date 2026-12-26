// Blows for the one who is playing: a sword or bare hands, being hurt, being knocked out and waking up later. There is no dying and no
// starting again: whoever falls wakes where they fell, or near it, some hours later and poorer. What it does to the world is the world's business (world.js).
import * as THREE from 'base/vendor/three.module.min.js';
const TIME = 0.55;
function blade() { // hilt at the origin, point along +y
  const P = [], C = [], tri = (a, b, c, k) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) C.push(...k); }, bar = (x, y0, y1, z, k, t = 1) => { const q = [[-x, y0, -z], [x, y0, -z], [x, y0, z], [-x, y0, z], [-x * t, y1, -z * t], [x * t, y1, -z * t], [x * t, y1, z * t], [-x * t, y1, z * t]]; for (const [a, b, c, d] of [[0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0]]) { tri(q[a], q[b], q[c], k); tri(q[a], q[c], q[d], k); } };
  bar(0.018, -0.12, 0.05, 0.018, [0.10, 0.06, 0.04]); bar(0.10, 0.05, 0.075, 0.018, [0.16, 0.13, 0.09]); bar(0.026, 0.075, 0.80, 0.006, [0.34, 0.34, 0.33]); bar(0.026, 0.80, 0.93, 0.006, [0.34, 0.34, 0.33], 0.05); bar(0.03, -0.16, -0.12, 0.03, [0.16, 0.13, 0.09]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
}
const V = `attribute vec3 aCol;varying vec3 vP,vN,vC;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=mat3(modelMatrix)*normal;vC=aCol;gl_Position=projectionMatrix*viewMatrix*w;}`;
export class Fight {
  // people: People. st: where the player is; keeps hp (0 to 1), sword, helmet, plates. one: Traveller. onOut(): goes dark; the game moves time on and calls wake().
  constructor(stage, people, st, one, { frag, sound, hint, onOut }) {
    Object.assign(this, { stage, people, st, one, sound, hint, onOut, t: 9, hit: true, sore: 0 }); st.hp ??= 1; st.sword ??= 0; st.wear ??= 0;
    this.mesh = new THREE.Mesh(blade(), stage.mat(V, `${frag}
varying vec3 vP,vN,vC;void main(){vec3 n=normalize(vN),V=-normalize(vP);if(dot(n,V)<0.)n=-n;float sh=softSand(vP.xz,vP.y+uCam.y);vec3 c=vC*uLightCol*sh*sat(dot(n,uLight))*.33+vC*mix(uAmbSide,uAmbUp,n.y*.5+.5)*.4+uLightCol*sh*pow(sat(dot(n,normalize(uLight+V))),40.)*.3+skyAt(reflect(-V,n))*.10;gl_FragColor=vec4(film(air(c,vP)),1.);}`, {}, { side: THREE.DoubleSide }));
    this.red = document.createElement('div'); this.red.id = 'hurt'; document.getElementById('view').after(this.red);
    this.at = { x: 0, y: 0, z: 0 }; this.mesh.visible = false; stage.put(this.mesh, this.at); people.onBlow = (o, n) => this.#hurt(o, n); people.onClash = (x, z) => this.#ring(x, z, 0.5); this.y = new THREE.Vector3(0, 1, 0); this.v = new THREE.Vector3();
  }
  #ring(x, z, k) { const { eye } = this.stage, dx = x - eye.x, dz = z - eye.z, d = Math.hypot(dx, dz); this.sound.clang?.(k / (1 + (d / 14) ** 2), Math.sin(Math.atan2(dx, -dz) + eye.yaw) * 0.7); }
  strike() { if (this.t < TIME || this.st.out) return; this.t = 0; this.hit = false; this.sound.swish?.(); }
  #hurt(o, n) { const { st } = this; if (st.out || this.gone) return; if (Math.hypot(o.x - st.x, o.z - st.z) > 2.5) return; st.hp -= n * (st.wear & 32 ? 0.5 : 1) * (st.wear & 16 ? 0.75 : 1); this.sore = 1; this.#ring(st.x, st.z, st.wear ? 0.9 : 0.4); if (st.hp <= 0) { st.hp = 0; st.out = true; this.onOut(o); } }
  wake(hp = 0.45) { this.st.out = false; this.st.hp = hp; this.sore = 0; this.people.fray.clear(); }
  // reach: with a sword one hits from further off, and harder.
  update(dt) {
    const { st, one, mesh } = this; this.t += dt; this.sore = Math.max(0, this.sore - dt * 0.7); if (!st.out) st.hp = Math.min(1, st.hp + dt * (this.people.hunted ? 0.004 : 0.022)); one.swing = this.t < TIME ? this.t / TIME : 0; one.armed = !!st.sword; const red = Math.min(0.95, this.sore * 0.5 + Math.max(0, 0.75 - st.hp) * 0.9); if (Math.abs(red - (this.was ?? 0)) > 0.02) this.red.style.opacity = this.was = red;
    if (!this.hit && this.t > TIME * 0.5) { this.hit = true; const r = this.people.struck(st, st.first ? st.yaw : one.yaw, st.sword ? 2.6 : 1.8, st.sword ? 0.42 + 0.2 * Math.random() : 0.14); if (r) { this.#ring(st.x, st.z, r.who.wear || r.who.world.kin(r.who.p) === 'machine' ? 1 : 0.35); if (r.dead) this.onKill?.(r); } }
    const arm = one.J?.arms?.[1]; mesh.visible = !!(st.sword && arm && one.mesh.visible); if (!mesh.visible) return; const [, , h, , fa] = arm, F = one.J.F, k = this.t < TIME ? 1 : 0.0; Object.assign(this.at, { x: h[0] + fa[0] * 0.05, y: h[1] + fa[1] * 0.05, z: h[2] + fa[2] * 0.05 }); this.v.set(fa[0] * 0.6 * k + F[0] * (1 - 0.4 * k), fa[1] * k * 0.6 - 0.35 * (1 - k) + 0.25 * k, fa[2] * 0.6 * k + F[2] * (1 - 0.4 * k)).normalize(); mesh.quaternion.setFromUnitVectors(this.y, this.v);
  }
}
