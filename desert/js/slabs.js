// Stones that are not part of the wall they stand in. Nothing says so. Lean on one and it goes in, and down.
import * as THREE from 'base/vendor/three.module.min.js';
import { Mason, PALE, GREEN } from 'base/blocks.js';
import { skin } from 'base/forms.js';
import { noise, smooth } from 'base/random.js';
import { smallMark } from './places.js';
import { bones, crown, HOUSE } from './giant.js';
import { placedType } from './world.js';

const LEAN = 1.1,
  BACK = 1.4,
  DOWN = 5.5; // seconds: leaning before it gives, going in, sinking
export class Slabs {
  constructor(stage) {
    this.stage = stage;
    this.live = new Map();
    this.figure = null;
    this.moving = 0;
  }
  // d: the place, spec: what places.js said of the stone, e: what is drawn there, open: whether it has gone already.
  add(d, spec, e, open) {
    if (spec.id === 'temple') this.home = { d, e };
    if (open) {
      if (this.home?.d === d) this.lay();
      return;
    }
    const b = new Mason(0.93),
      { x0, x1, y0, y1, z0, z1, n } = spec,
      w = n[0] ? z1 - z0 : x1 - x0,
      face = n[0] ? [x0, (y0 + y1) / 2, (z0 + z1) / 2] : [(x0 + x1) / 2, (y0 + y1) / 2, z0];
    b.box(x0, x1, y0, y1, z0, z1, { course: 0, mat: PALE, seed: 0.62 });
    smallMark(b, face[0], face[1] + 0.42, face[2], [-n[0], -n[1]], 0.085);
    const solids = b.solids,
      mesh = new THREE.Mesh(b.geometry(), e.mesh.material),
      at = { x: d.x, y: d.y, z: d.z, yaw: d.yaw };
    mesh.rotation.y = d.yaw;
    mesh.renderOrder = 1;
    this.live.set(d.id, { d, spec, w, face, mesh, solids, at, on: this.stage.put(mesh, at), lean: 0, t: 0 });
  }
  #drop(q) {
    this.stage.take(q.on);
    q.mesh.geometry.dispose();
  }
  remove(id) {
    const q = this.live.get(id);
    if (q) {
      this.#drop(q);
      this.live.delete(id);
    }
    if (this.home?.d.id === id) {
      this.home = null;
      if (this.figure?.on) {
        this.stage.take(this.figure.on);
        this.figure.on.object.geometry.dispose();
      }
      this.figure = null;
    }
  }
  things() {
    return [...this.live.values()].map(q => ({ d: q.at, solids: q.solids }));
  }
  // The one who lies in the desert, made small, as it lies now. Someone keeps it true.
  lay() {
    const g = placedType('giant');
    this.figure = { g, n: -1, job: null, on: null };
  }
  #work(st, all) {
    const f = this.figure,
      n = st.stir[f.g.id] ?? 0;
    if (f.n !== n && !f.job && (!f.on || this.unseen)) {
      f.n = n;
      f.parts = bones(n, f.g.seed);
      f.job = skin({
        parts: f.parts,
        rough: (x, y, z) => 1.5 * noise(x / 38, (z + y) / 38, 71),
        cell: 9,
        floor: -13,
        melt: 9,
      });
    }
    if (!f.job) return;
    const t = performance.now();
    for (;;) {
      const r = f.job.next();
      if (r.done) {
        this.#set(f, r.value.geometry);
        return;
      }
      if (!all && performance.now() - t > 2) return;
    }
  }
  #set(f, g) {
    f.job = null;
    if (f.on) {
      this.stage.take(f.on);
      f.on.object.geometry.dispose();
    }
    const { d, e } = this.home,
      k = 0.0034,
      p = g.attributes.position,
      m = g.attributes.normal,
      at = (x, y, z) => [32.38 + (z - 60) * k * 0.72, 14.7 + (y + 10) * k, 50 - x * k]; // on its table in the wall, along it
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, ...at(p.getX(i), p.getY(i), p.getZ(i)));
      m.setXYZ(i, m.getZ(i), m.getY(i), -m.getX(i));
    }
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, e.mesh.material),
      group = new THREE.Group(),
      pin = new Mason(0.2),
      y = crown(f.parts, HOUSE.x, HOUSE.z + 2),
      q = at(HOUSE.x, y, HOUSE.z + 2);
    pin.block(q[0], q[1] - 0.01, q[2], 0.035, 0.1, 0.035, { mat: GREEN });
    group.add(mesh, new THREE.Mesh(pin.geometry(), e.mesh.material));
    group.geometry = g;
    group.rotation.y = d.yaw;
    for (const o of group.children) o.renderOrder = 1;
    f.on = this.stage.put(group, d);
  }
  // want: how hard the walker is trying to walk, 0..1, and yaw: which way. Returns how much is felt, 0..1.
  update(dt, st, want, yaw, sound, all) {
    this.moving = 0;
    if (this.home) this.unseen = Math.hypot(this.home.d.x - st.x, this.home.d.z - st.z) > 60;
    if (this.figure && this.home) this.#work(st, all);
    for (const [id, q] of this.live) {
      const { d, spec, face } = q;
      if (!q.t) {
        if (Math.hypot(d.x - st.x, d.z - st.z) > 260) continue;
        const c = Math.cos(d.yaw),
          s = Math.sin(d.yaw),
          a = st.x - d.x,
          b = st.z - d.z,
          x = a * c - b * s - face[0],
          z = a * s + b * c - face[2],
          y = st.y - d.y - spec.y0,
          [n, m] = spec.n,
          off = -(x * n + z * m),
          side = Math.abs(x * m + z * n),
          go = [-Math.sin(yaw - d.yaw), -Math.cos(yaw - d.yaw)],
          into = go[0] * n + go[1] * m;
        const on =
          want > 0.3 && into > 0.75 && off > 0 && off < 0.62 && side < q.w / 2 + 0.05 && Math.abs(y) < 1.5;
        q.lean = on ? q.lean + dt : Math.max(0, q.lean - dt * 2);
        if (q.lean < LEAN) continue;
        q.t = 0.001;
        sound.grind?.(BACK + DOWN);
        if (spec.id === 'temple' && !this.figure) this.lay();
      }
      q.t += dt;
      const k = smooth(0, BACK, q.t),
        l = Math.max(0, Math.min(1, (q.t - BACK) / DOWN)),
        n = spec.n,
        c = Math.cos(d.yaw),
        s = Math.sin(d.yaw),
        r = 0.16 * k;
      this.moving = 0.5 + 0.5 * Math.sin(q.t * 9) ** 2;
      q.at.x = d.x + (n[0] * c + n[1] * s) * r;
      q.at.z = d.z + (-n[0] * s + n[1] * c) * r;
      q.at.y = d.y - (spec.y1 - spec.y0 + 0.02) * l;
      this.stage.dirty();
      if (l >= 1) {
        st.open[id] = Math.round(st.T * 100) / 100;
        this.#drop(q);
        this.live.delete(id);
        sound.thud?.();
      }
    }
    return this.moving;
  }
}
