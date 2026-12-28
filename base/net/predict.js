// Keeping a page in step with a server that owns the world.

// The server's clock as seen from here. The quickest messages tell the truth; slow ones only say how rough the line is.
export class Clock {
  constructor() {
    this.off = null;
    this.rough = 0.03;
  }
  heard(server, here) {
    const o = server - here;
    if (this.off === null || Math.abs(o - this.off) > 2) {
      this.off = o;
      return;
    }
    this.rough += (Math.min(0.4, Math.max(0, this.off - o)) - this.rough) * 0.06;
    this.off += (o - this.off) * (o > this.off ? 0.25 : 0.01);
  }
  now(here) {
    return here + (this.off ?? 0);
  }
}

// Your own body, moved at once and put right when the server answers. step(state, input, time) must do just what the server does.
export class Mine {
  constructor({ step, fields, state, dt }) {
    Object.assign(this, {
      step,
      fields,
      dt,
      state,
      was: { ...state },
      seq: 0,
      sent: [],
      off: { x: 0, y: 0, z: 0 },
      corrections: 0,
    });
  }
  push(input, now) {
    this.seq = (this.seq + 1) & 65535;
    const s = { n: this.seq, input, now };
    this.sent.push(s);
    if (this.sent.length > 90) this.sent.shift();
    this.was = { ...this.state };
    this.step(this.state, input, now);
    return s;
  }
  // The server's word on it, after it had taken input number ack. free: whether the page may run ahead just now.
  heard(server, ack, free) {
    const { state: s, off } = this,
      old = { x: s.x, y: s.y, z: s.z };
    while (this.sent.length && ((ack - this.sent[0].n) & 65535) < 32768) this.sent.shift();
    Object.assign(s, server);
    if (free) for (const q of this.sent) this.step(s, q.input, q.now);
    const dx = old.x - s.x,
      dy = old.y - s.y,
      dz = old.z - s.z,
      d = Math.hypot(dx, dy, dz);
    if (d > 0.05) this.corrections++;
    if (d > 12) {
      off.x = off.y = off.z = 0;
    } else {
      off.x += dx;
      off.y += dy;
      off.z += dz;
    }
    this.was.x -= dx;
    this.was.y -= dy;
    this.was.z -= dz;
  }
  ease(dt, k = 9) {
    const e = Math.exp(-dt * k);
    for (const a in this.off) this.off[a] *= e;
  }
  // Where to draw it: part of the way (0..1) into the present step, with what was wrong fading out.
  at(part) {
    const { was: a, state: b, off: o } = this,
      m = k => a[k] + (b[k] - a[k]) * part + o[k];
    return { x: m('x'), y: m('y'), z: m('z') };
  }
}

// Someone else's body, drawn a moment late, between two things we were told. Those told of seldom are drawn later still.
export class Theirs {
  constructor() {
    this.a = null;
    this.b = null;
    this.gap = 0.1;
    this.late = 0.15;
    this.seen = 0;
  }
  heard(now, s) {
    const q = { ...s, now };
    if (this.b && now <= this.b.now) return;
    if (this.b && now - this.b.now > 3) this.b = null;
    if (this.b) this.gap += (Math.min(1.2, now - this.b.now) - this.gap) * 0.3;
    this.a = this.b ?? q;
    this.b = q;
    this.seen = now;
  }
  at(now, rough, o) {
    const { a, b } = this,
      want = this.gap * 1.15 + rough + 0.02;
    this.late += (want - this.late) * 0.05;
    const t = now - this.late,
      k = b.now > a.now ? Math.max(0, Math.min(1.25, (t - a.now) / (b.now - a.now))) : 1,
      turn = b.yaw - a.yaw;
    o.x = a.x + (b.x - a.x) * k;
    o.z = a.z + (b.z - a.z) * k;
    o.y = a.y === null || b.y === null ? null : a.y + (b.y - a.y) * k;
    o.yaw = a.yaw + (turn - Math.PI * 2 * Math.round(turn / (Math.PI * 2))) * Math.min(1, k);
    o.speed = b.now > a.now && k < 1.25 ? Math.hypot(b.x - a.x, b.z - a.z) / (b.now - a.now) : 0;
    o.k = k;
    return o;
  }
}
