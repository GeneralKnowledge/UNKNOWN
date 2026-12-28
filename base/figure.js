// Somebody else who is playing: the same figure as the traveller's own, moved by what we are told of them.
import { Traveller } from './traveller.js';
import { Fight } from './fight.js';
import { PACE } from './gait.js';
const wrap = a => a - 6.2831853 * Math.round(a / 6.2831853),
  SWING = 0.55;

export class Figure {
  // frag: FRAG from glsl.js. cloth: the cloak's colour.
  constructor(stage, { frag, cloth }) {
    this.stage = stage;
    this.cloth = cloth;
    this.one = new Traveller(stage, { cloth });
    this.at = { x: 0, y: 0, z: 0, yaw: 0, sword: 0 };
    this.body = { vx: 0, vz: 0, due: 0, side: 1, strideNow: 0.8, slide: 0, ground: true };
    this.room = null;
    this.on = stage.put(this.one.mesh, this.at);
    (stage.figures ??= []).push(this.one.mesh);
    const nobody = { list: [], lying: [], hunted: 0, fray: new Map(), struck: () => null };
    this.arm = new Fight(stage, nobody, this.at, this.one, { frag, sound: {} });
    this.arm.red.remove();
    this.hide(); // only what it does with the thing in the hand is wanted
  }
  get seen() {
    return this.one.mesh.visible;
  }
  hide() {
    this.one.mesh.visible = this.arm.mesh.visible = false;
    this.arm.flame.out();
    this.fresh = true;
  }
  strike() {
    this.arm.t = 0;
  }
  // Another colour for the cloak, { r, g, b }, or null for the first one.
  wear(c) {
    this.one.outside.uniforms.uCloth.value.set(...(c ? [c.r, c.g, c.b] : this.cloth));
  }
  // Into the room that is open now, away from the world, or back out of it.
  into(room) {
    const { stage, one } = this;
    if (room === this.room) return;
    this.room = room;
    one.mesh.material = room ? one.within : one.outside;
    (room ? stage.scene : stage.solid).add(one.mesh);
    if (room) stage.deep.objects.push(one.mesh);
    this.fresh = true;
  }
  // q: { x, y, z, yaw, gaze, sit, air, sword }. under(x, z, y): the height of what a foot would stand on. wind: [x, z].
  update(dt, q, { under, wind = [0, 0], shade = 1 }) {
    const { at, body, one, arm } = this,
      moved = Math.hypot(q.x - at.x, q.z - at.z);
    Object.assign(at, { x: q.x, y: q.y, z: q.z, yaw: q.yaw, sword: q.sword });
    if (this.fresh || moved > 3) {
      this.fresh = false;
      one.place(at, q.yaw);
      body.due = 0;
    } else if (dt > 0) {
      const v = moved / dt;
      body.vx = (q.x - (this.x ?? q.x)) / dt;
      body.vz = (q.z - (this.z ?? q.z)) / dt;
      body.strideNow = PACE[0].stride(v);
      body.due += moved;
      if (body.due > body.strideNow) {
        body.due = 0;
        body.side *= -1;
      }
    }
    this.x = q.x;
    this.z = q.z;
    body.ground = !q.air;
    one.yaw += wrap(q.yaw - one.yaw);
    one.uShade.value += (shade - one.uShade.value) * (1 - Math.exp(-dt * 4));
    arm.t += dt;
    one.swing = arm.t < SWING ? arm.t / SWING : 0;
    one.armed = !!q.sword;
    one.mesh.visible = true;
    one.update(dt, at, body, { under, sit: q.sit ? 1 : 0, air: q.air, wind, gaze: q.gaze });
    arm.carry(dt);
  }
}
