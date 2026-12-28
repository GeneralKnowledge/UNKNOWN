// The old desert, where nobody lives: what stands there, the ways into it, the one that is buried, and what is not quite right.
// All of it is Erg's own (desert/); this is what its main.js does, for the part of the map that is Erg's.
import * as THREE from 'base/vendor/three.module.min.js';
import { Mason, DARK } from 'base/blocks.js';
import { hash, smooth } from 'base/random.js';
import { HOME, own, builtNear, placedType } from 'desert/js/world.js';
import { build, watcher } from 'desert/js/places.js';
import { Giants, doorOn } from 'desert/js/giant.js';
import { Strider } from 'desert/js/strider.js';
import { Riser } from 'desert/js/riser.js';
import { Slabs } from 'desert/js/slabs.js';
import { INSIDE } from 'desert/js/insides.js';
import { clock } from './map.js';

const wave = (t, s) => {
  const i = Math.floor(t),
    f = t - i,
    u = f * f * (3 - 2 * f);
  return hash(i, s, 60) * (1 - u) + hash(i + 1, s, 60) * u;
};
const local = (d, x, z) => {
    const c = Math.cos(d.yaw),
      s = Math.sin(d.yaw),
      a = x - d.x,
      b = z - d.z;
    return [a * c - b * s, a * s + b * c];
  },
  world = (d, x, z) => {
    const c = Math.cos(d.yaw),
      s = Math.sin(d.yaw);
    return [d.x + x * c + z * s, d.z - x * s + z * c];
  };
const REACH = { mountain: 750, giant: 900, span: 300, arena: 200 };

export class OldDesert {
  constructor(g) {
    const { st, body, one, sound, weather, prints } = g;
    Object.assign(this, { g, st, body, one, sound, weather, prints });
    this.main = g.stage;
    const stage = (this.stage = g.stage.part());
    this.live = new Map();
    this.strider = new Strider(stage);
    this.riser = new Riser(stage);
    this.slabs = new Slabs(stage);
    this.giants = new Giants(stage);
    this.stirred = (id, more = 0) => (this.st.stir[id] = (this.st.stir[id] ?? 0) + more);
    this.deep = null;
    this.other = 200;
    this.arrive = 0;
    this.felt = 0;
    this.beating = 0;
    this.lent = 0;
    this.home = builtNear(...HOME, 10, 10)[0];
    this.facing = (x, z) => Math.cos(Math.atan2(-(x - this.st.x), -(z - this.st.z)) - this.st.yaw) > 0.2;
  }
  get on() {
    return this.stage.on;
  }
  // How far it has gone from being only beautiful. Nothing at all for most of the first hour that somebody spends in it.
  odd() {
    const { alone, far } = this.st;
    return Math.max(smooth(2700, 7200, alone) * 0.8, smooth(3800, 11000, far)) * smooth(900, 2400, alone);
  }
  #unbuild(id, e) {
    const { stage } = this;
    stage.take(e.on);
    e.mesh.geometry.dispose();
    if (e.mesh.material !== stage.stone) e.mesh.material.dispose();
    this.live.delete(id);
    this.giants.remove(id);
    this.slabs.remove(id);
  }
  hide() {
    this.clear();
  }
  clear() {
    for (const [id, e] of this.live) this.#unbuild(id, e);
  }
  // near: 1 when the walker is in this desert, less when it is only in sight.
  tend(all, near = 1) {
    const { st, live, stage } = this,
      list = builtNear(st.x, st.z, near > 0.5 ? 4300 : 2600, near > 0.5 ? 17000 : 7000),
      keep = new Set(list.map(d => d.id));
    for (const [id, e] of live) if (!keep.has(id)) this.#unbuild(id, e);
    list.sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z));
    for (const d of list)
      if (!live.has(d.id)) {
        const b = build(d, clock.T),
          mesh = new THREE.Mesh(
            b.geometry(),
            b.rooms.length || d.type === 'dusk' ? stage.stoneMat(b.rooms) : stage.stone,
          );
        mesh.rotation.y = d.yaw;
        mesh.renderOrder = 1;
        live.set(d.id, { d, mesh, solids: b.solids, rooms: b.rooms, gates: b.gates, on: stage.put(mesh, d) });
        if (b.slab) this.slabs.add(d, b.slab, live.get(d.id), st.open[d.id] !== undefined);
        if (d.type === 'giant') this.giants.add(d, this.stirred);
        if (!all) break;
      }
    if (all) this.giants.tend(st, true);
  }
  around(x, z, r) {
    if (this.deep) return this.deep.things;
    const L = [];
    for (const e of this.live.values())
      if (
        Math.hypot(e.d.x - x, e.d.z - z) <
        r + e.mesh.geometry.boundingSphere.radius + e.mesh.geometry.boundingSphere.center.length()
      )
        L.push(e);
    if (this.slabs.live.size) L.push(...this.slabs.things());
    return L;
  }

  // ---------------------------------------------------------------- through the dark of a doorway
  #turn(a) {
    const { one, st, body } = this;
    one.yaw += a;
    one.lastYaw = undefined;
    const c = Math.cos(a),
      s = Math.sin(a),
      { vx, vz } = body;
    st.yaw += a;
    body.vx = vx * c + vz * s;
    body.vz = -vx * s + vz * c;
  }
  empty() {
    const { deep, main, one } = this;
    if (!deep) return;
    for (const e of deep.on) {
      main.take(e);
      e.object.geometry.dispose();
    }
    this.deep = null;
    main.enter(null);
    main.spin = 0;
    one.mesh.material = one.outside;
    main.solid.add(one.mesh);
  }
  goIn(d, gate, n) {
    const { st, main, one } = this,
      way = this.deep?.way ?? { d, gate, yaw: d.yaw },
      was = this.deep,
      q = INSIDE[d.type](d, st, n);
    this.empty();
    if (!was) this.#turn(-d.yaw);
    const at = { x: d.x, y: d.y - 400, z: d.z, yaw: 0 },
      on = [main.put(new THREE.Mesh(q.b.geometry(), main.deepStone), at, false)],
      things = [{ d: at, solids: q.b.solids, rooms: [{ c: [0, 0, 0], h: [900, 900, 900] }] }],
      stand = [];
    if (q.stand) {
      const w = new Mason(0.4);
      watcher(w, 1.05, 0, 1.6, 0, { course: 1.5 });
      w.block(0, 0, 0, 6, 1.6, 6, { mat: DARK });
      for (const [x, z, yaw] of q.stand) {
        const m = new THREE.Mesh(w.geometry(), main.deepStone),
          p = { x: at.x + x, y: at.y, z: at.z + z, yaw: yaw + Math.PI };
        m.rotation.y = p.yaw;
        on.push(main.put(m, p, false));
        things.push({ d: p, solids: w.solids });
        stand.push({ d: p, m });
      }
    }
    for (const g of q.more ?? []) on.push(main.put(new THREE.Mesh(g, main.deepStone), at, false));
    one.mesh.material = one.within;
    main.scene.add(one.mesh);
    this.deep = { ...q, on2: q.on, way, d, n: n ?? 0, y: at.y, at, on, things, stand };
    main.enter({
      things,
      objects: [...on.map(e => e.object), one.mesh],
      sky: q.sky,
      ambient: q.ambient,
      fog: q.fog,
      thick: q.thick,
      lamps: q.lamps.map(l => ({ ...l, at: [at.x + l.at[0], at.y + l.at[1], at.z + l.at[2]] })),
    });
    st.x = at.x + Math.max(-q.w * 0.6, Math.min(q.w * 0.6, was ? st.x - at.x : 0));
    st.z = at.z - 1.2;
    st.y = at.y;
    if (q.sky) this.g.update(0);
    main.exposure = 0.02;
  }
  // Some rooms have a second way on. It comes out in a room that is nowhere near, and from there the way out is that room's own.
  goOn() {
    const { st, main } = this,
      to = placedType(this.deep.leads);
    this.deep.way =
      to.type === 'giant'
        ? { d: to, gate: doorOn(to), yaw: to.yaw }
        : { d: to, gate: { x: 0, w: 1.2, z0: -0.7, z1: 0.8, y: to.y - 5.75 }, yaw: to.yaw };
    if (to.type === 'giant') st.open[to.id] ??= 0;
    st.seen[to.id] ??= Math.round(st.T * 100) / 100;
    main.eye.x = to.x;
    main.eye.z = to.z;
    this.goIn(to, null, 0);
  }
  goOut() {
    const { st, main, live, slabs } = this,
      { d, gate } = this.deep.way;
    this.empty();
    const p = world(d, gate.x, gate.z0 - 0.9);
    if (!live.has(d.id) || (slabs.live.has(d.id) && st.open[d.id] !== undefined)) {
      slabs.remove(d.id);
      main.eye.x = st.x = p[0];
      main.eye.z = st.z = p[1];
      main.settle(clock.T);
      this.tend(true);
      this.prints.n = 0;
    }
    st.x = p[0];
    st.z = p[1];
    st.y = gate.y;
    this.#turn(d.yaw);
    this.body.ground = true;
    this.g.dazzle();
  }
  // The great door has no other side. Walk straight on through the dark and you are walking out of it, and the day has gone.
  #goRound(e) {
    const { st, main, prints } = this,
      d = e.d,
      [x, z] = local(d, st.x, st.z),
      p = world(d, -x, Math.min(z, 20.4)),
      f = st.T - Math.floor(st.T);
    st.x = p[0];
    st.z = p[1];
    this.#turn(Math.PI);
    if (st.night === null) st.T = Math.floor(st.T) + (f < 0.62 ? 0.79 : 1.03);
    clock.T = st.T;
    this.weather.clear();
    main.eye.x = st.x;
    main.eye.z = st.z;
    main.settle(clock.T);
    prints.n = 0;
    this.g.dazzle();
    main.exposure = 0.02;
    for (let i = 0; i < 70; i++) {
      const u = 0.5 * Math.sin(i * 0.05) + 0.14 * ((i % 2) * 2 - 1),
        q = world(d, 2.5 + u, -24 - i * 0.9);
      prints.add(q[0], q[1], d.yaw + Math.PI, i % 2 ? 1 : -1, 1);
    } // someone has just left. They get as far as the open sand.
  }
  doorways() {
    const { st, deep } = this;
    if (deep) {
      const z = st.z - deep.at.z,
        x = st.x - deep.at.x;
      if (z < -2.2) return this.goOut();
      if (deep.on2 && z > deep.on2 + 2.2 && Math.abs(x) < deep.w + 0.5)
        return deep.leads ? this.goOn() : this.goIn(deep.d, null, deep.next);
      return;
    }
    for (const e of this.around(st.x, st.z, 4))
      for (const g of e.gates ?? []) {
        const [x, z] = local(e.d, st.x, st.z);
        if (Math.abs(x - g.x) > g.w || z < g.z0 || z > g.z1) continue;
        if (e.d.type === 'door') return this.#goRound(e);
        g.y = st.y;
        st.seen[e.d.id] ??= Math.round(st.T * 100) / 100;
        return this.goIn(e.d, g);
      }
  }
  place() {
    const { deep } = this;
    if (!deep) return null;
    const { d, gate } = deep.way,
      p = world(d, gate.x, gate.z0 - 0.9);
    return { x: p[0], y: gate.y, z: p[1], yaw: this.st.yaw + d.yaw, pitch: 0 };
  } // where to be written down as being

  // ---------------------------------------------------------------- things that are not quite right
  #unease(dt) {
    const { st, deep, body, prints, facing } = this;
    if (deep) {
      for (const { d, m } of deep.stand)
        if (!facing(d.x, d.z)) {
          const want = Math.atan2(d.x - st.x, d.z - st.z),
            a = ((want - d.yaw + 9.42478 + 6.28319) % 6.28319) - 3.14159;
          d.yaw += Math.sign(a) * Math.min(Math.abs(a), dt * 0.9);
          m.rotation.y = d.yaw;
        }
      return;
    }
    const o = this.odd();
    this.main.stars.material.uniforms.uGone.value = 0.45 * smooth(0.45, 1, o);
    if (o < 0.12) return;
    for (const e of this.live.values())
      if (e.d.type === 'statue' && e.d.k < 1.5) {
        // the watchers turn, but never while looked at
        const D = Math.hypot(e.d.x - st.x, e.d.z - st.z);
        if (D < 25 || D > 900 || facing(e.d.x, e.d.z)) continue;
        const want = Math.atan2(e.d.x - st.x, e.d.z - st.z),
          a = ((want - e.d.yaw + 9.42478) % 6.28319) - 3.14159;
        e.d.yaw += Math.sign(a) * Math.min(Math.abs(a), dt * 0.05);
        e.mesh.rotation.y = e.d.yaw;
      }
    this.other -= dt;
    if (o > 0.3 && this.other < 0 && body.ground && !body.room && Math.hypot(body.vx, body.vz) > 3) {
      // now and then your trail, when you turn round, is two trails
      const h = Math.atan2(body.vx, body.vz),
        sx = Math.cos(h),
        sz = -Math.sin(h);
      if (!facing(st.x + Math.sin(h) * 20, st.z + Math.cos(h) * 20)) return;
      this.other = 420 + 500 * Math.random();
      const side = Math.random() < 0.5 ? -1 : 1;
      for (let i = 0; i < 90; i++) {
        const b = 11 + i * 0.95,
          w = side * (2.6 + 0.13 * ((i % 2) * 2 - 1) + Math.sin(i * 0.07));
        prints.add(st.x - Math.sin(h) * b + sx * w, st.z - Math.cos(h) * b + sz * w, h, i % 2 ? 1 : -1, 1);
      }
    }
  }
  #noticing(dt) {
    if ((this.arrive -= dt) > 0) return;
    this.arrive = 1;
    const { st } = this;
    for (const e of this.live.values()) {
      const D = Math.hypot(e.d.x - st.x, e.d.z - st.z);
      if (D < (REACH[e.d.type] ?? 75) && !st.seen[e.d.id]) {
        st.seen[e.d.id] = Math.round(st.T * 100) / 100;
        if (e.d.type !== 'arch' && e.d.type !== 'shaft') {
          const a = Math.atan2(e.d.x - st.x, -(e.d.z - st.z)) + st.yaw;
          this.sound.tune(0.13, Math.sin(a) * 0.6, this.odd() > 0.4);
        }
      }
    }
  }
  // inside: whether the walker is in this desert, and not only near it. Returns how much the ground shakes.
  step(dt, { playing, inside, sky, storm }) {
    const { st, body, deep, giants, slabs, strider, riser, weather, facing, stirred, live } = this;
    if (playing && inside) {
      st.alone += dt;
      if (!deep) st.far = Math.max(st.far, Math.min(st.walked, Math.hypot(st.x - HOME[0], st.z - HOME[1])));
      this.#unease(dt);
      this.#noticing(dt);
    } else if (!inside) this.main.stars.material.uniforms.uGone.value = 0; // only what was walked counts: jumping about does not make it strange sooner
    const lean = deep
      ? 0
      : slabs.update(dt, st, playing ? this.lent : 0, st.first ? st.yaw : this.one.yaw, this.sound);
    this.lent = 0;
    if (deep?.beat !== undefined) {
      const t = (deep.beat = (deep.beat + dt / 3.1) % 1),
        k = 0.16 + Math.exp(-(((t - 0.12) / 0.06) ** 2)) + 0.6 * Math.exp(-(((t - 0.3) / 0.09) ** 2));
      deep.pulse = k;
      deep.lamps.forEach(l => {
        if (l.flicker) {
          l.full ??= [...l.c];
          l.full.forEach((v, j) => {
            l.c[j] = v * (0.35 + 0.75 * k);
          });
        }
      });
    }
    const felt = deep ? 0 : giants.update(dt, st, facing, stirred);
    if (!deep && giants.now > 0.12 && giants.now < 0.8 && Math.random() < dt * 14)
      for (const e of giants.live.values()) {
        const p = world(e.d, -154 + 40 * Math.random(), 392 + 40 * Math.random());
        weather.plumes.fall(p[0], e.d.y + 16 + 16 * Math.random(), p[1], 6);
      }
    if (!deep) {
      giants.tend(st);
      const calm = playing && inside && storm < 0.2;
      strider.update(dt, st, calm && st.alone > 1200 && !riser.on);
      riser.update(dt, st, calm && !strider.on && !body.room);
    }
    for (const e of live.values())
      if (e.d.type === 'dusk') {
        const y = sky.sun.y,
          u = e.mesh.material.uniforms;
        u.uSeen.value = Math.max(this.main.eclipse, smooth(-0.32, -0.16, y) * (1 - smooth(0.05, 0.13, y)));
        u.uCarve.value = 0.8 * (1 - smooth(-0.08, 0.02, y));
        e.mesh.visible = u.uSeen.value > 0.01;
      }
    return 0.5 * felt + 0.35 * lean;
  }
  hum(clock1) {
    const o = this.odd();
    return (
      0.5 * smooth(0.35, 0.9, o) * smooth(0.62, 0.95, wave(clock1 / 90, 7)) +
      0.7 * this.main.eclipse +
      1.1 * this.giants.shudder +
      0.9 * (this.deep?.pulse ?? 0)
    );
  }
  height(x, z, y) {
    return this.giants.h(x, z, y);
  }
  quit() {
    this.empty();
    this.strider.stop();
    this.riser.stop();
  }
}
export { own };
