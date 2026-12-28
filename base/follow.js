// A camera that walks behind someone. It turns with the look, trails a little, lets the land fill the frame,
// climbs over a dune that gets in the way and comes closer when there is a wall behind it.
const wrap = a => a - 6.2831853 * Math.round(a / 6.2831853),
  R = 0.36; // R: how much room the lens needs

export class Follow {
  // far: how far behind. head: how high above the feet it looks, less for something small.
  constructor(eye, { far = 7.5, head = 1.5 } = {}) {
    Object.assign(this, { eye, far, head, height: 0, at: null, yaw: 0, out: far, rise: 0 });
  }
  snap() {
    this.at = null;
  }
  // p: the feet. yaw, pitch: the look. ground(x, z); things: [{ d: { x, y, z, yaw }, solids, gates }] near by.
  update(dt, p, yaw, pitch, ground, things) {
    const { eye } = this,
      head = this.head + this.height * 0.25,
      fresh =
        !this.at || !(Math.hypot(p.x - this.at.x, p.z - this.at.z) <= 5 && Math.abs(p.y - this.at.y) <= 5), // written so that a place that is not a number does not stay one
      ease = k => (fresh ? 1 : 1 - Math.exp(-dt * k));
    if (fresh) {
      if (!Number.isFinite(this.rise)) this.rise = 0;
      if (!Number.isFinite(this.out)) this.out = this.far;
      this.at = { x: p.x, y: p.y, z: p.z };
      this.yaw = yaw;
    }
    const a = this.at;
    a.x += (p.x - a.x) * ease(7);
    a.z += (p.z - a.z) * ease(7);
    a.y += (p.y - a.y) * ease(6);
    this.yaw += wrap(yaw - this.yaw) * ease(13);
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw),
      low = Math.max(-0.1, Math.min(1.35, 0.13 + this.height * 0.09 - pitch));
    let need = low;
    const y0 = a.y + head;
    // up over the ground behind, unless it stands up like a wall: then nearer
    let reach = 1;
    for (let i = 1; i <= 7; i++) {
      const r = (this.far * i) / 7,
        g =
          ground(a.x + s * r * Math.cos(low), a.z + c * r * Math.cos(low)) + 0.5 * Math.min(1, r / 2.5) - y0,
        up = Math.atan2(g, r);
      if (up > 0.95 && up > low + 0.5) {
        reach = Math.max(0.2, (i - 1) / 7);
        break;
      }
      need = Math.max(need, up);
    }
    this.rise += (need - low - this.rise) * ease(need - low > this.rise ? 9 : 2.2);
    const el = low + this.rise,
      ce = Math.cos(el),
      dir = [s * ce, Math.sin(el), c * ce];
    // nearer, if something built is in between
    const from = [p.x, p.y + head, p.z],
      to = [a.x + dir[0] * this.far, y0 + dir[1] * this.far, a.z + dir[2] * this.far],
      t = Math.min(reach, this.clear(from, to, things)),
      want = this.far * t;
    this.out = fresh || want < this.out ? want : this.out + (want - this.out) * ease(1.7);
    const k = this.out / this.far;
    eye.x = from[0] + (to[0] - from[0]) * k;
    eye.y = from[1] + (to[1] - from[1]) * k;
    eye.z = from[2] + (to[2] - from[2]) * k;
    const g = ground(eye.x, eye.z) + 0.32;
    if (eye.y < g) eye.y = g;
    eye.yaw = this.yaw;
    eye.pitch = Math.max(-1.5, pitch - this.rise * 0.9);
    return (this.near = Math.hypot(eye.x - p.x, eye.z - p.z, eye.y - p.y - this.head * 0.8));
  }
  // How far along from a to b (0..1) a ball of radius R gets before it meets anything built.
  clear(a, b, things) {
    let best = 1;
    for (const e of things) {
      const { d } = e,
        C = Math.cos(d.yaw),
        S = Math.sin(d.yaw),
        L = q => {
          const x = q[0] - d.x,
            z = q[2] - d.z;
          return [x * C - z * S, q[1] - d.y, x * S + z * C];
        },
        p = L(a),
        q = L(b),
        v = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
        lo = p.map((n, i) => Math.min(n, q[i]) - R),
        hi = p.map((n, i) => Math.max(n, q[i]) + R);
      for (const h of e.solids) {
        if (
          h.lo[0] > hi[0] ||
          h.hi[0] < lo[0] ||
          h.lo[1] > hi[1] ||
          h.hi[1] < lo[1] ||
          h.lo[2] > hi[2] ||
          h.hi[2] < lo[2]
        )
          continue;
        let t0 = -1e9,
          t1 = 1e9;
        for (const n of h.planes) {
          const s = n[0] * p[0] + n[1] * p[1] + n[2] * p[2] - n[3] - R,
            r = n[0] * v[0] + n[1] * v[1] + n[2] * v[2];
          if (Math.abs(r) < 1e-9) {
            if (s > 0) {
              t0 = 2;
              break;
            }
          } else if (r < 0) t0 = Math.max(t0, -s / r);
          else t1 = Math.min(t1, -s / r);
        }
        if (t0 > 0 && t0 < t1 && t0 < best) best = t0;
      }
      for (const g of e.gates ?? []) {
        if (v[2] <= 0 || p[2] > g.z0) continue;
        const t = (g.z0 - 0.1 - p[2]) / v[2],
          x = p[0] + v[0] * t;
        if (
          t > 0 &&
          t < best &&
          Math.abs(x - g.x) < g.w + 0.5 &&
          p[1] + v[1] * t < (g.y ?? 0) - d.y + g.w * 3
        )
          best = t;
      } // a doorway into the dark is not see-through
    }
    return Math.max(0.09, best);
  }
}
