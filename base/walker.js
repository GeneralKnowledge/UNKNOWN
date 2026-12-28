// A body that walks: over ground, up steps, against walls, down slip faces.
import { push, floorAt } from './blocks.js';
// want.yaw: the way the body faces, when that is not the way the eye looks. grip: how soon it reaches the speed it wants.
// stride(speed): metres a step, for a figure whose legs are seen. shade: how much of the open sky's light gets to where it stands.

export class Walker {
  constructor(p) {
    this.p = p;
    Object.assign(this, {
      vx: 0,
      vz: 0,
      vy: 0,
      ground: true,
      bob: 0,
      dip: 0,
      slide: 0,
      due: 0,
      side: 1,
      room: 0,
      walk: 4,
      jog: 7,
      wind: null,
      grip: 9,
      stride: null,
      strideNow: 0.82,
      shade: 1,
    });
  }
  // ground: { h(x,z), rock() }; around(r): things near, each { d:{x,y,z,yaw}, solids, rooms }; onStep({ stone, rock, up, jog, side, heading })
  step(dt, want, { ground, around, onStep, onLand, still }) {
    const p = this.p;
    let sp = still ? 0 : want.jog ? this.jog : this.walk;
    const h0 = ground.h(p.x, p.z),
      rock = ground.rock(),
      gx = (ground.h(p.x + 0.4, p.z) - h0) / 0.4,
      gz = (ground.h(p.x, p.z + 0.4) - h0) / 0.4,
      sl = Math.hypot(gx, gz);
    const onSand = this.ground && p.y < h0 + 0.12,
      yaw = want.yaw ?? p.yaw,
      s = Math.sin(yaw),
      c = Math.cos(yaw);
    let wx = want.x * c + want.z * s,
      wz = -want.x * s + want.z * c;
    if (onSand && sl > 0.01) {
      const up = wx * gx + wz * gz;
      sp *= (1 / (1 + 1.5 * Math.max(0, up))) * (1 + 0.35 * Math.max(0, Math.min(0.6, -up)));
    }
    wx *= sp;
    wz *= sp;
    this.slide +=
      ((onSand && rock < 0.3 && sl > 0.5 ? Math.min(1, (sl - 0.5) * 5) : 0) - this.slide) *
      Math.min(1, dt * 4);
    if (this.slide > 0.02 && sl > 0.01 && !still) {
      const k = (this.slide * (wx * gx + wz * gz > 0.1 ? 0.5 : 1.7)) / sl;
      wx -= gx * k;
      wz -= gz * k;
    } // the face gives way, but it can be climbed
    if (this.wind) {
      wx += this.wind[0];
      wz += this.wind[1];
    }
    const k = 1 - Math.exp(-dt * (this.ground ? this.grip : 0.5));
    if (this.ground || wx || wz) {
      this.vx += (wx - this.vx) * k;
      this.vz += (wz - this.vz) * k;
    }
    let nx = p.x + this.vx * dt,
      nz = p.z + this.vz * dt;
    const len = Math.hypot(nx - p.x, nz - p.z),
      hn = ground.h(nx, nz);
    if (hn > p.y + 0.05 && hn - Math.max(h0, p.y - 0.3) > len * 1.35 + 0.02) {
      // too steep: go along it instead
      const g = sl || 1,
        d = ((nx - p.x) * gx + (nz - p.z) * gz) / (g * g);
      if (d > 0) {
        nx -= gx * d;
        nz -= gz * d;
      }
      if (ground.h(nx, nz) - p.y > 0.65) {
        nx = p.x;
        nz = p.z;
      }
    }
    let floor = -1e9;
    this.room = 0;
    this.shade = 1;
    for (const e of around(3)) {
      const C = Math.cos(e.d.yaw),
        S = Math.sin(e.d.yaw),
        a = nx - e.d.x,
        b = nz - e.d.z,
        q = { x: a * C - b * S, y: p.y - e.d.y, z: a * S + b * C };
      if (push(e.solids, q, 0.42)) {
        nx = e.d.x + q.x * C + q.z * S;
        nz = e.d.z - q.x * S + q.z * C;
      }
      floor = Math.max(floor, floorAt(e.solids, q.x, q.y, q.z) + e.d.y);
      for (const r of e.rooms ?? [])
        if (
          Math.abs(q.x - r.c[0]) < r.h[0] &&
          Math.abs(q.y + 1 - r.c[1]) < r.h[1] &&
          Math.abs(q.z - r.c[2]) < r.h[2]
        ) {
          this.room = 1;
          if (r.d)
            this.shade = Math.min(
              this.shade,
              0.09 + 0.8 / (1 + ((q.x - r.d[0]) ** 2 + (q.y + 1 - r.d[1]) ** 2 + (q.z - r.d[2]) ** 2) / r.k),
            );
        }
    }
    const moved = Math.hypot(nx - p.x, nz - p.z);
    p.x = nx;
    p.z = nz;
    const hh = ground.h(nx, nz),
      stone = floor > hh + 0.02 || rock > 0.4,
      g = Math.max(hh, floor);
    if (p.y > g + 0.65 || (!this.ground && p.y > g) || this.vy > 0) {
      this.vy -= 9.8 * dt;
      p.y += this.vy * dt;
      this.ground = false;
      if (p.y <= g) {
        this.dip = Math.min(0.7, -this.vy * 0.05);
        onLand?.(-this.vy);
        p.y = g;
        this.vy = 0;
        this.ground = true;
      }
    } else {
      p.y += (g - p.y) * (1 - Math.exp(-dt * (g > p.y ? 14 : 18)));
      if (g - p.y > 0.6) p.y = g - 0.6;
      this.vy = 0;
      this.ground = true;
    }
    if (this.ground && moved > 0) {
      const stride = (this.strideNow =
        (this.stride && dt > 0 ? this.stride(moved / dt) : want.jog ? 1.15 : 0.82) * (this.uneven ?? 1));
      this.bob += (moved / stride) * Math.PI;
      this.due += moved;
      if (this.due > stride) {
        this.due = 0;
        this.uneven = 0.93 + 0.14 * Math.random();
        this.side *= -1;
        const v = Math.hypot(this.vx, this.vz) || 1,
          up = onSand ? Math.max(-1, Math.min(1, ((this.vx * gx + this.vz * gz) / v) * 1.6)) : 0;
        onStep?.({ stone, up, rock, jog: want.jog, side: this.side, heading: Math.atan2(this.vx, this.vz) });
      }
    }
    return moved;
  }
  // The height of whatever a foot would stand on at (x, z), near height y.
  under(x, z, y, ground, things) {
    let g = ground.h(x, z);
    for (const e of things) {
      const C = Math.cos(e.d.yaw),
        S = Math.sin(e.d.yaw),
        a = x - e.d.x,
        b = z - e.d.z;
      g = Math.max(g, floorAt(e.solids, a * C - b * S, y - e.d.y, a * S + b * C) + e.d.y);
    }
    return g;
  }
}
