// Small things lying about over endless land: the same one always lies in the same place, until somebody picks it up.
// kinds: { name: { can: what one can take it as, far: seen from further off, low: flat enough to lie in the road itself (with verge), wide: needing room beside it, make(mason) } }. choose(i, j, x, z, h): what lies in one
// square of 22 m, [n, k => the name of the k-th], or null; h is that square's own luck. road, waysNear: see lanes.js.
// ok(x, z), if given: whether anything may lie just there. verge, 0..1: how many of the things within reach of a road lie right beside it.
import * as THREE from './vendor/three.module.min.js';
import { Mason } from './blocks.js';
import { hash } from './random.js';

const BIG = 22,
  MOST = 46;
export class Things {
  constructor(stage, mat, taken, { kinds, choose, sample, road, waysNear, ok, verge = 0 }) {
    Object.assign(this, { kinds, choose, sample, road, waysNear, ok, verge, names: Object.keys(kinds) });
    this.stage = stage;
    this.taken = taken;
    this.sets = {};
    this.cells = new Map();
    this.solidsOf = {};
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
    this.p = new THREE.Vector3();
    this.s = new THREE.Vector3();
    this.base = { x: 0, y: 0, z: 0 };
    this.n = 0;
    this.names.forEach((k, i) => {
      const b = new Mason((i * 0.37) % 1);
      kinds[k].make(b);
      this.solidsOf[k] = b.solids;
      const m = new THREE.InstancedMesh(b.geometry(), mat, MOST);
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      m.renderOrder = 1;
      stage.put(m, this.base);
      this.sets[k] = m;
    });
    this.last = null;
    this.amount = 1;
  }
  // What lies in one cell: nothing, one thing, or a few. Worked out once.
  cell(i, j) {
    const key = i + ',' + j;
    let c = this.cells.get(key);
    if (c) return c;
    if (this.cells.size > 6000) this.cells.clear();
    c = [];
    this.cells.set(key, c);
    const { kinds, sample, road } = this,
      got = this.choose(i, j, (i + 0.5) * BIG, (j + 0.5) * BIG);
    if (!got) return c;
    const [n, which] = got;
    for (let k = 0; k < n; k++) {
      const h = q => hash(i * 7 + k, j, 784 + q),
        kind = which(h);
      if (!kind) continue;
      let x = (i + h(3)) * BIG,
        z = (j + h(4)) * BIG;
      const d = road(x, z);
      if (d < 3.6 || (d < 14 && h(8) < this.verge)) {
        const w = this.#beside(
          x,
          z,
          !this.verge
            ? 4.4
            : kinds[kind].low
              ? 0.3 + 2.1 * h(9)
              : kinds[kind].wide
                ? 5 + 2 * h(9)
                : 2.2 + 3 * h(9) ** 1.8,
        );
        x = w[0];
        z = w[1];
      }
      if (this.ok && !this.ok(x, z)) continue;
      const o = kinds[kind],
        e = o.wide ? 2.2 : 0.7,
        by = [sample(x + e, z), sample(x - e, z), sample(x, z + e), sample(x, z - e)],
        slope = [by[0] - by[1], by[2] - by[3]].map(v => v / e / 2);
      if (Math.hypot(...slope) > (o.wide ? 0.3 : 0.5)) continue;
      let y = sample(x, z);
      if (o.wide) {
        const flat = (by[0] + by[1] + by[2] + by[3]) / 4;
        if (Math.abs(flat - y) > 0.3) continue;
        y = Math.min(y, flat) - 0.05;
      } // what is wide lies on the ground all round, or not at all
      const bury = o.wide ? 0 : o.far ? 0.35 * h(5) ** 2 : 0.05 * h(5);
      c.push({
        id: key + ':' + k,
        kind,
        x,
        z,
        y: y - bury,
        yaw: h(6) * 6.283,
        slope,
        can: o.can,
        far: !!o.far,
        d: { x, y: y - bury, z, yaw: h(6) * 6.283 },
      });
    }
    return c;
  }
  #beside(x, z, off) {
    let b = null,
      e = 1e9;
    for (const s of this.waysNear(x, z, this.verge ? 16 : 8)) {
      const vx = s[2] - s[0],
        vz = s[3] - s[1],
        t = Math.max(0, Math.min(1, ((x - s[0]) * vx + (z - s[1]) * vz) / (vx * vx + vz * vz || 1))),
        px = s[0] + vx * t,
        pz = s[1] + vz * t,
        d = Math.hypot(x - px, z - pz);
      if (d < e) {
        e = d;
        const l = Math.hypot(vx, vz) || 1,
          side = (x - px) * -vz + (z - pz) * vx > 0 ? 1 : -1;
        b = [px - (vz / l) * off * side, pz + (vx / l) * off * side];
      }
    }
    return b ?? [x, z];
  }
  near(x, z, r) {
    const l = [];
    for (let i = Math.floor((x - r) / BIG); i <= Math.floor((x + r) / BIG); i++)
      for (let j = Math.floor((z - r) / BIG); j <= Math.floor((z + r) / BIG); j++)
        for (const o of this.cell(i, j)) if (!this.taken[o.id] && Math.hypot(o.x - x, o.z - z) < r) l.push(o);
    return l;
  }
  around(x, z, r) {
    return this.near(x, z, r + 3)
      .filter(o => this.solidsOf[o.kind].length)
      .map(o => ({ d: { ...o.d }, solids: this.solidsOf[o.kind], rooms: [] }));
  }
  update(force) {
    const { eye } = this.stage,
      cx = Math.floor(eye.x / 11),
      cz = Math.floor(eye.z / 11),
      key = cx + ',' + cz + ',' + this.n;
    if (!force && this.last === key) return;
    this.last = key;
    const R = 175 * (0.5 + 0.5 * this.amount),
      r = 78 * (0.5 + 0.5 * this.amount),
      count = {};
    this.base.x = cx * 11;
    this.base.z = cz * 11;
    this.base.y = this.sample(this.base.x, this.base.z);
    const all = this.near(eye.x, eye.z, R)
      .map(o => [Math.hypot(o.x - eye.x, o.z - eye.z), o])
      .filter(([d, o]) => d < (o.far ? R : r))
      .sort((a, b) => a[0] - b[0]);
    for (const [, o] of all) {
      const n = count[o.kind] ?? 0;
      if (n >= MOST) continue;
      count[o.kind] = n + 1;
      this.e.set(-Math.atan(o.slope[1]), 0, Math.atan(o.slope[0]));
      this.q.setFromEuler(this.e);
      this.q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.yaw));
      this.m.compose(
        this.p.set(o.x - this.base.x, o.y - this.base.y, o.z - this.base.z),
        this.q,
        this.s.setScalar(1),
      );
      this.sets[o.kind].setMatrixAt(n, this.m);
    }
    for (const k of this.names) {
      const m = this.sets[k],
        n = count[k] ?? 0;
      m.count = n;
      m.visible = n > 0;
      if (n) m.instanceMatrix.needsUpdate = true;
    }
    this.shown = all.length;
    this.stage.dirty();
  }
  take(o) {
    this.taken[o.id] = 1;
    this.n++;
    this.update(true);
  }
}
