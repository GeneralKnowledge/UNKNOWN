// A room away from the world, with a doorway at each end that opens somewhere in it: walk into the dark of one and out of the other.
// A door: { x, y, z, yaw } where it stands, its front to -z, and z0, how far in the dark begins to count, w and tall, its half width and height.
// A room, from what the game builds: { b, near: { x, y, z, w }, far: { x, y, z, w }, ambient, lamps, fog, thick, more }. It lies along +z:
// near's dark is before near.z, far's is after far.z. more: [{ geometry, at: [x, y, z], yaw, size }] for what is not made of blocks.
// Or a room draws itself: { group, solids, floor(x, z), ... } in place of b, with group a THREE.Group that is kept from one visit to the next,
// floor how high the ground is there, and lamps that may move: change now.lit. left() is called on the way out.
import * as THREE from 'base/vendor/three.module.min.js';

const world = (d, x, z) => {
  const c = Math.cos(d.yaw),
    s = Math.sin(d.yaw);
  return [d.x + x * c + z * s, d.z - x * s + z * c];
};
const local = (d, x, z) => {
  const c = Math.cos(d.yaw),
    s = Math.sin(d.yaw),
    a = x - d.x,
    b = z - d.z;
  return [a * c - b * s, a * s + b * c];
};

export class Rooms {
  // turned(angle): the walker's heading has jumped by so much, on the way in. out(door): the walker stands in the world again.
  constructor(stage, { st, body, one, turned, out }) {
    Object.assign(this, { stage, st, body, one, turned, out, now: null, doors: [], next: null });
    this.ground = {
      h: (x, z) => {
        const { at, floor } = this.now;
        return floor ? at.y + floor(x - at.x, z - at.z) : at.y;
      },
      rock: () => 1,
    };
  }
  // One room and its two doors. build() is called each time somebody goes in.
  // far may be null: a room with one way in and out.
  add(near, far, build) {
    const w = { build, ends: [near, far] };
    this.doors.push({ d: near, w, end: 0 });
    if (far) this.doors.push({ d: far, w, end: 1 });
    return w;
  }
  drop(w) {
    this.doors = this.doors.filter(o => o.w !== w);
  }
  // The body has moved. True when it has gone through a doorway, and the next picture must be worked out afresh.
  step() {
    const { st, now } = this;
    if (!now) {
      for (const o of this.doors) {
        const { d } = o;
        if (Math.abs(st.x - d.x) + Math.abs(st.z - d.z) > 12 || st.y < d.y - 1 || st.y > d.y + d.tall)
          continue;
        const [x, z] = local(d, st.x, st.z);
        if (Math.abs(x) < d.w && z > d.z0 && z < d.z0 + 2) {
          this.enter(o.w, o.end, x / d.w);
          return true;
        }
      }
      return false;
    }
    const x = st.x - now.at.x,
      z = st.z - now.at.z,
      y = st.y - now.at.y,
      { near, far } = now;
    if (z < near.z - 2.2) return (this.leave(0, (x - near.x) / near.w), true);
    if (far && z > far.z + 2.2 && Math.abs(y - far.y) < 3) return (this.leave(1, (x - far.x) / far.w), true);
    return false;
  }
  enter(w, end = 0, side = 0) {
    const { stage, st, one } = this,
      d = w.ends[0],
      q = w.build(),
      at = { x: d.x, y: d.y - 400, z: d.z, yaw: 0 },
      on = q.b ? [stage.put(new THREE.Mesh(q.b.geometry(), stage.deepStone), at, false)] : [];
    if (q.group) on.push(stage.put(q.group, at, false));
    for (const m of q.more ?? []) {
      const o = new THREE.Mesh(m.geometry, stage.deepStone);
      o.rotation.y = m.yaw ?? 0;
      o.scale.setScalar(m.size ?? 1);
      on.push(stage.put(o, { x: at.x + m.at[0], y: at.y + m.at[1], z: at.z + m.at[2] }, false));
    }
    this.now = {
      ...q,
      w,
      at,
      on,
      things: [{ d: at, solids: q.solids ?? q.b.solids, rooms: [{ c: [0, 0, 0], h: [900, 900, 900] }] }],
    };
    one.mesh.material = one.within;
    stage.scene.add(one.mesh);
    stage.enter({
      things: q.group ? null : this.now.things,
      objects: [...on.map(e => e.object), one.mesh],
      ambient: q.ambient,
      fog: q.fog,
      thick: q.thick,
      lamps: (this.now.lit = q.lamps.map(l => ({
        ...l,
        at: [at.x + l.at[0], at.y + l.at[1], at.z + l.at[2]],
      }))),
    });
    const g = end ? q.far : q.near;
    Object.assign(st, {
      x: at.x + g.x + Math.max(-0.6, Math.min(0.6, end ? side : -side)) * g.w,
      y: at.y + g.y,
      z: at.z + g.z + (end ? 1.2 : -1.2),
    });
    this.#turn((end ? 0 : Math.PI) - (w.ends[end].yaw + Math.PI));
    stage.exposure = 0.02;
  }
  leave(end = 0, side = 0) {
    const { st } = this,
      d = this.now.w.ends[end];
    this.empty();
    const p = world(d, Math.max(-0.6, Math.min(0.6, end ? side : -side)) * d.w, d.z0 - 0.9);
    Object.assign(st, { x: p[0], z: p[1], y: d.y });
    this.#turn(d.yaw - (end ? Math.PI : 0));
    this.body.ground = true;
    this.out(d);
  }
  empty() {
    const { now, stage, one } = this;
    if (!now) return;
    for (const e of now.on) {
      stage.take(e);
      if (e.object !== now.group && !now.kept?.includes(e.object.geometry)) e.object.geometry.dispose();
    }
    this.now = null;
    now.left?.();
    stage.enter(null);
    one.mesh.material = one.outside;
    stage.solid.add(one.mesh);
  }
  // Where the walker would be standing in the world, to be written down when the game is kept.
  place() {
    const d = this.now?.w.ends[0];
    if (!d) return null;
    const p = world(d, 0, d.z0 - 0.9);
    return { x: p[0], y: d.y, z: p[1], yaw: d.yaw, pitch: 0 };
  }
  #turn(a) {
    const { st, body, one } = this,
      c = Math.cos(a),
      s = Math.sin(a),
      { vx, vz } = body;
    st.yaw += a;
    one.yaw += a;
    one.lastYaw = undefined;
    body.vx = vx * c + vz * s;
    body.vz = -vx * s + vz * c;
    this.turned?.(a);
  }
}
