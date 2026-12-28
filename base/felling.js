// Cutting trees down: blows on a trunk, the fall, the log's worth of wood, and the stump that stays until the tree has grown back, years later.
// What was cut is in the ledger (ledger.js), so it stays cut when its square is planted again. The Grove must be made with `stands`.
//   new Felling(stage, grove, () => ledger, { years(x, z, tree), sound, wood(n, tree) })
import * as THREE from './vendor/three.module.min.js';
const UP = new THREE.Vector3(0, 1, 0);
export class Felling {
  constructor(stage, grove, ledger, { years = () => 6, sound, onWood, onHit }) {
    Object.assign(this, { stage, grove, ledger, years, sound, onWood, onHit });
    this.cuts = new Map();
    this.down = [];
    this.axis = new THREE.Vector3();
  }
  thick(t) {
    return this.grove.kinds[t.kind].trunk * t.s;
  }
  // The trunk in front of somebody, if there is one within reach.
  before(st, yaw, reach = 1.5) {
    let best = null,
      b = 1e9;
    for (const e of this.grove.around(st.x, st.z, reach + 2.2)) {
      const dx = e.d.x - st.x,
        dz = e.d.z - st.z,
        t = this.grove.at(e.d.x, e.d.z),
        d = Math.hypot(dx, dz) - (t ? this.thick(t) : 0);
      if (!t || d > reach) continue;
      const a = Math.abs(((Math.atan2(-dx, -dz) - yaw + 9.424778) % 6.2831853) - 3.1415927);
      if (a < 1.1 && d < b) {
        b = d;
        best = t;
      }
    }
    return best;
  }
  // One blow, n strong. Returns the tree, and true once it falls.
  hit(st, yaw, day, n = 1) {
    const t = this.before(st, yaw);
    if (!t) return null;
    const k = t.x + ',' + t.z,
      c = (this.cuts.get(k) ?? 0) + n,
      need = Math.min(9, 2 + this.thick(t) * 6);
    this.cuts.set(k, c);
    this.sound?.thud?.(0.5);
    if (c < need) return { tree: t, done: c / need };
    this.cuts.delete(k);
    this.grove.take(t);
    this.ledger().fell(t.x, t.z, day, this.years(t.x, t.z, t));
    const m = this.grove.single(t),
      d = Math.atan2(t.x - st.x, t.z - st.z),
      at = { x: t.x, y: t.y, z: t.z };
    const e = this.stage.put(m, at, false);
    this.down.push({ m, e, t, at, a: 0.02, v: 0.05, dir: d + (Math.random() - 0.5) * 0.5, left: 9 });
    return { tree: t, done: 1, wood: Math.max(2, Math.min(12, Math.round(this.thick(t) * t.s * 9))) };
  }
  update(dt) {
    for (const f of [...this.down]) {
      f.v += Math.sin(f.a) * 1.5 * dt;
      const was = f.a;
      f.a = Math.min(1.5, f.a + f.v * dt);
      if (was < 1.5 && f.a >= 1.5) this.sound?.thud?.(1.4);
      if (f.a >= 1.5) f.left -= dt;
      if (f.left < 2) f.at.y -= dt * 1.2;
      this.axis.set(Math.cos(f.dir), 0, -Math.sin(f.dir));
      f.m.quaternion
        .setFromAxisAngle(this.axis, f.a)
        .multiply((this.q ??= new THREE.Quaternion()).setFromAxisAngle(UP, f.t.yaw));
      if (f.left < 0) {
        this.stage.take(f.e);
        this.down.splice(this.down.indexOf(f), 1);
      }
    }
  }
  // Stumps within r, for whoever draws them: [{ x, z, r }]
  stumps(x, z, r, day) {
    return this.ledger().stumps(x, z, r, day);
  }
}
