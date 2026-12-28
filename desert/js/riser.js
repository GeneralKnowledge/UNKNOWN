// Once in a long while, very far off, something that was lying down sits up, looks out over the sand, and lies down again.
import * as THREE from 'base/vendor/three.module.min.js';
import { skin, capsule as cap, egg } from 'base/forms.js';
import { noise, smooth } from 'base/random.js';

const rough = (x, y, z) => 2.4 * noise(x / 34, (y + z) / 34, 91) + 0.9 * noise((x + z) / 12, y / 12, 92),
  UP = 34,
  STAY = 46,
  HIGH = 230;
const PARTS = [
  egg([4, 176, 0], [31, 38, 28]),
  egg([24, 166, 0], [14, 20, 20]),
  cap([0, 150, 0], [-6, 112, 0], 19, 26),
  egg([-6, 62, 0], [46, 74, 66]),
  cap([-4, 104, -66], [-4, 104, 66], 25),
  cap([-2, 100, -84], [10, 6, -104], 25, 18),
  cap([10, 6, -104], [44, -86, -92], 18, 13),
  cap([-2, 100, 84], [2, 8, 100], 25, 18),
  cap([2, 8, 100], [34, -86, 96], 18, 13),
  egg([0, -30, 0], [50, 60, 62]),
]; // it faces +x
export class Riser {
  constructor(stage) {
    this.stage = stage;
    this.on = null;
    this.next = 2400;
    this.job = null;
    this.mesh = null;
  }
  #make(all) {
    this.job ??= skin({ parts: PARTS, rough, cell: 7, melt: 14, floor: -95 });
    const t = performance.now();
    for (;;) {
      const r = this.job.next();
      if (r.done) {
        this.mat = this.stage.stoneMat([]);
        this.mesh = new THREE.Mesh(r.value.geometry, this.mat);
        this.mesh.renderOrder = 1;
        return true;
      }
      if (!all && performance.now() - t > 1.5) return false;
    }
  }
  start(st, D = 3300 + 900 * Math.random(), needs = -1e9) {
    this.stop();
    if (!this.mesh) this.#make(true);
    const { sample } = this.stage,
      eye = sample(st.x, st.z, st.T) + 2;
    let best = null;
    for (let i = 0; i < 17; i++) {
      const a = st.yaw + (i - 8) * 0.07,
        x = st.x - Math.sin(a) * D,
        z = st.z - Math.cos(a) * D,
        y = sample(x, z, st.T);
      let hid = -9;
      for (let k = 1; k < 32; k++) {
        const t = k / 32;
        hid = Math.max(hid, (sample(st.x + (x - st.x) * t, st.z + (z - st.z) * t, st.T) - eye) / t);
      }
      const seen = y + 200 - eye - Math.max(hid, y - eye) - Math.abs(i - 8);
      if (!best || seen > best.seen) best = { seen, x, y, z, a };
    }
    if (best.seen < needs) return false;
    this.at = { x: best.x, y: best.y - HIGH, z: best.z };
    this.low = best.y;
    this.t = 0;
    this.yaw = best.a + Math.PI / 2 + (Math.random() < 0.5 ? 1 : -1) * 0.9;
    this.on = this.stage.put(this.mesh, this.at, false);
    return true; // side on, nearly; it does not look at you. Not at first
  }
  stop() {
    if (this.on) {
      this.stage.take(this.on);
      this.on = null;
    }
  }
  update(dt, st, allowed) {
    if (!this.on) {
      if (!allowed) return;
      if ((this.next -= dt) < 60 && !this.mesh) this.#make();
      if (this.next < 0 && this.mesh)
        this.next = this.start(st, undefined, 90) ? 3600 + 3000 * Math.random() : 25;
      return;
    }
    this.t += dt;
    if (Math.hypot(this.at.x - st.x, this.at.z - st.z) < 1900 && this.t < UP + STAY) this.t = UP + STAY;
    const t = this.t,
      up = smooth(0, UP, t) * (1 - smooth(UP + STAY, UP * 2 + STAY, t)),
      turn = smooth(UP + 14, UP + STAY - 8, t),
      to = Math.atan2(st.x - this.at.x, st.z - this.at.z) - Math.PI / 2,
      off = to - this.yaw - 6.28318 * Math.round((to - this.yaw) / 6.28318);
    this.at.y = this.low - HIGH + (HIGH + 12) * up + 1.6 * Math.sin(t * 0.7) * up;
    this.mesh.rotation.set(0, this.yaw + off * 0.55 * turn, 0.5 * (1 - up));
    if (t > UP * 2 + STAY) this.stop();
  }
}
