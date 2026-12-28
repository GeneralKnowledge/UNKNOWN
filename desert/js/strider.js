// Something walking, a long way off. It crosses, and is gone. It is never any nearer than it wants to be.
import * as THREE from 'base/vendor/three.module.min.js';
import { skin, all, capsule as cap, egg } from 'base/forms.js';
import { bend } from 'base/traveller.js';
import { noise, smooth } from 'base/random.js';

const UPPER = 62,
  LOWER = 74,
  HIPS = [
    [-34, -20],
    [-34, 20],
    [38, -18],
    [38, 18],
  ],
  SPEED = 8.5,
  STEP = 58; // metres
const rough = (x, y, z) => 1.6 * noise(x / 21, (y + z) / 21, 81) + 0.7 * noise((x + z) / 8, y / 8, 82),
  up = new THREE.Vector3(0, 1, 0),
  dir = new THREE.Vector3();
export class Strider {
  constructor(stage) {
    this.stage = stage;
    this.on = null;
    this.next = 1500;
  }
  #make() {
    const g = (parts, cell) => all(skin({ parts, rough, cell, melt: 7, most: 3 })).geometry,
      m = (this.mat = this.stage.stoneMat([])),
      mesh = q => new THREE.Mesh(q, m);
    this.body = mesh(
      g(
        [
          egg([0, 6, 0], [58, 22, 27]),
          egg([-26, 20, 0], [27, 20, 20]),
          egg([22, 16, 3], [24, 15, 18]),
          cap([52, 6, 0], [86, -10, 0], 13, 9),
          egg([94, -16, 0], [17, 10, 9]),
          cap([-52, 4, 0], [-74, -6, 0], 9, 4),
          ...HIPS.map(([x, z]) => egg([x, -2, z * 0.9], [15, 17, 11])),
        ],
        4.2,
      ),
    );
    const a = g([cap([0, 0, 0], [0, UPPER, 0], 10.5, 7)], 3.4),
      b = g([cap([0, 0, 0], [0, LOWER, 0], 7.5, 4.2), egg([0, LOWER, 0], [9, 5, 9])], 3.2);
    this.legs = HIPS.map(() => [mesh(a), mesh(b)]);
    this.group = new THREE.Group();
    this.group.add(this.body, ...this.legs.flat());
    for (const o of this.group.children) o.renderOrder = 1;
  }
  // D: how far off. It walks across the view, not towards it.
  start(st, D = 2700 + 1300 * Math.random(), needs = 0) {
    this.stop();
    if (!this.body) this.#make();
    let a = st.yaw,
      best = -9;
    const eye = this.stage.sample(st.x, st.z, st.T) + 2; // where in view the dunes hide the least of it
    for (let i = 0; i < 15; i++) {
      const q = st.yaw + (i - 7) * 0.085,
        X = st.x - Math.sin(q) * D,
        Z = st.z - Math.cos(q) * D,
        foot = this.stage.sample(X, Z, st.T);
      let hid = -9;
      for (let k = 1; k < 30; k++) {
        const t = k / 30;
        hid = Math.max(
          hid,
          (this.stage.sample(st.x + (X - st.x) * t, st.z + (Z - st.z) * t, st.T) - eye) / t,
        );
      }
      const seen = foot + 125 - eye - Math.max(hid, foot - eye) - Math.abs(i - 7) * 1.5;
      if (seen > best) {
        best = seen;
        a = q;
      }
    }
    if (needs && best < needs) return false;
    const side = Math.random() < 0.5 ? -1 : 1,
      x = st.x - Math.sin(a) * D,
      z = st.z - Math.cos(a) * D,
      h = a + side * (1.45 + 0.25 * Math.random()); // it faces h
    this.at = { x: x + Math.sin(h) * 420, y: 0, z: z + Math.cos(h) * 420 };
    this.h = h;
    this.t = 0;
    this.gone = 0;
    this.on = this.stage.put(this.group, this.at, false);
    this.u = 0;
    return true;
  }
  stop() {
    if (this.on) {
      this.stage.take(this.on);
      this.on = null;
    }
  }
  // allowed: whether one may appear by itself now
  update(dt, st, allowed) {
    if (!this.on) {
      if (allowed && (this.next -= dt) < 0) {
        this.next = this.start(st, undefined, 55) === false ? 20 : 1100 + 1500 * Math.random();
      }
      return;
    }
    const { at, h, stage } = this,
      ground = (x, z) => stage.sample(x, z, st.T),
      f = [-Math.sin(h), 0, -Math.cos(h)],
      r = [Math.cos(h), 0, -Math.sin(h)];
    this.t += dt;
    at.x += f[0] * SPEED * dt;
    at.z += f[2] * SPEED * dt;
    this.u += (SPEED * dt) / (STEP * 2);
    if (Math.hypot(at.x - st.x, at.z - st.z) < 1300 || this.t > 210) this.gone += dt / 9;
    this.mat.uniforms.uSeen.value = smooth(0, 14, this.t) * (1 - Math.min(1, this.gone));
    if (this.gone >= 1) return this.stop();
    let base = 0;
    for (const s of [-60, 0, 60]) base += ground(at.x + f[0] * s, at.z + f[2] * s) / 3;
    at.y +=
      (base + 103 + 2.6 * Math.cos(this.u * 12.566) - at.y) * (this.t < dt * 2 ? 1 : 1 - Math.exp(-dt * 0.6));
    const roll = 0.035 * Math.sin(this.u * 6.2832);
    this.body.rotation.set(0, h + Math.PI / 2, roll, 'YXZ'); // built head towards +x
    this.legs.forEach((l, i) => {
      const [bx, bz] = HIPS[i],
        p = (this.u + [0, 0.5, 0.75, 0.25][i]) % 1,
        D = 0.7,
        go = p < D ? 0.5 - p / D : -0.5 + smooth(0, 1, (p - D) / (1 - D)),
        reach = go * STEP * 2 * D,
        lift = p < D ? 0 : 19 * Math.sin((Math.PI * (p - D)) / (1 - D)),
        hip = [f[0] * bx + r[0] * bz, -4, f[2] * bx + r[2] * bz],
        fx = hip[0] + f[0] * reach + r[0] * bz * 0.35,
        fz = hip[2] + f[2] * reach + r[2] * bz * 0.35,
        foot = [fx, ground(at.x + fx, at.z + fz) - at.y + 3 + lift, fz],
        [knee, end] = bend(hip, foot, UPPER, LOWER, [
          f[0] * (bx > 0 ? 1 : -1),
          0.15,
          f[2] * (bx > 0 ? 1 : -1),
        ]);
      for (const [m, a, b] of [
        [l[0], hip, knee],
        [l[1], knee, end],
      ]) {
        m.position.set(...a);
        m.quaternion.setFromUnitVectors(up, dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize());
      }
    });
  }
}
