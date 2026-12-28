// Things made of people that climb. They go over whatever a game calls ground: floor, wall and roof are one to them.
// A surface is { at(u, v): { p, n, s, t } the place, the way out of it, and which way u and v go there; wide(u): how many metres one v is;
// find(p, u, v): [u, v] of the place on it nearest to p }.
// Two rules hold for every one of them. A limb moves only when it has to, and is on its way in time to be where the body will be.
// Everything is of human length: what is wrong is how many there are and how they are joined.
import {
  Mould,
  Limbs,
  Parts,
  head,
  trunk,
  frame,
  reach,
  add,
  sub,
  dot,
  cross,
  unit,
  mix,
  len,
  ARM,
  LEG,
} from './flesh.js';

const wrap = a => a - 6.2831853 * Math.round(a / 6.2831853),
  ease = t => t * t * (3 - 2 * t);
const SIZE = 1.12,
  TALL = 0.43;
// shoulder or hip: to the side, along, and where that hand or foot likes to be. The last says it is a leg.
const LIMBS = [
  [0.135, 0.72, 0.42, 0.98, 0],
  [0.125, 0.44, 0.5, 0.55, 0],
  [0.09, -0.14, 0.72, 0.0, 1],
  [0.135, -0.68, 0.48, -0.94, 0],
].flatMap(([a, b, c, d, leg]) => [-1, 1].map(s => ({ a: a * s, b, c: c * s, d, leg, s })));
let shapes = null;
function climber() {
  if (shapes) return shapes;
  const m = new Mould([-0.36, -0.34, -1.12], [0.36, 0.3, 1.0], 0.0165),
    down = [0, -1, 0];
  trunk(m, [0, 0, 0.8], frame([0, 0, 1], down), 1.05, { ribs: 2 });
  trunk(m, [0, -0.01, -0.8], frame([0, 0, -1], down), 1.05, { ribs: 2 });
  m.egg([0, 0.02, 0], [0.12, 0.1, 0.34], 0.1);
  head(m, [0.02, -0.03, -0.97], frame([0.2, 0.25, -0.9], [0.15, 0.9, 0.3]), 0.98, { mouth: 0.7, neck: 0.08 });
  m.bone([0, 0, 0.74], [0, 0.03, 0.92], 0.056, 0.05, 0.05); // the second head hangs backwards and looks at the sky
  const h = head(
    new Mould([-0.12, -0.2, -0.14], [0.12, 0.15, 0.15], 0.0088),
    [0, 0, 0],
    frame([0, 1, 0], [0, 0, 1]),
    1,
    { mouth: 0.25, neck: 0.03 },
  );
  return (shapes = { trunk: m.geometry(0.035), head: h.geometry(0.014) });
}
export const heads = () => climber().head;

export class Climber {
  // light(p): where the light of a place is worked out beforehand (Limbs, GLOW). mat: see Limbs. slap(p, how hard) whenever a hand or a foot comes down.
  constructor(mat, surface, { slap = () => {}, rough = false, light = null } = {}) {
    this.arms = new Limbs(mat, 6, { rough });
    this.legs = new Limbs(mat, 2, { leg: true, rough });
    const c = climber();
    this.body = new Parts(mat, c.trunk, 1);
    this.face = new Parts(mat, c.head, 1);
    this.meshes = [this.arms.mesh, this.legs.mesh, this.body.mesh, this.face.mesh];
    this.light = light;
    this.slap = slap;
    this.surface = surface;
    this.feet = LIMBS.map(l => ({ ...l, at: null, from: null, to: null, t: 1, n: [0, 1, 0] }));
    this.h = 0;
    this.v = 0;
    this.want = 0;
    this.turn = 0;
    this.gaze = [0, 0, 1];
    this.hurt = 0;
    this.rear = 0;
    this.put(0, 0, 0);
  }
  put(u, v, h = this.h) {
    Object.assign(this, { u, v, h, v0: 0 });
    this.v_ = 0;
    this.speed = 0;
    this.n = null;
    this.#pose(0);
    for (const f of this.feet) {
      f.at = this.#land(f, 0);
      f.t = 1;
    }
    this.#draw(null);
    if (this.light) {
      this.arms.lend(6, this.light);
      this.legs.lend(2, this.light);
      this.body.lend(this.light);
      this.face.lend(this.light);
    }
  }
  // Where it stands, and which way is forward and right there.
  #pose(dt) {
    const g = this.surface.at(this.u, this.v),
      c = Math.cos(this.h),
      s = Math.sin(this.h),
      F = unit(
        add(
          g.s.map(q => q * c),
          g.t,
          s,
        ),
      );
    const k = this.n ? 1 - Math.exp(-dt * 5) : 1;
    this.n = unit(this.n ? mix(this.n, g.n, k) : g.n);
    this.F = unit(add(F, this.n, -dot(F, this.n)));
    this.R = cross(this.F, this.n);
    this.p = add(g.p, this.n, TALL * SIZE + 0.02 * Math.sin((this.clock ?? 0) * 1.1) + 0.45 * this.rear);
    this.ground = g.p;
  }
  #land(f, ahead) {
    const { p, R, F, n } = this,
      q = add(add(add(p, R, f.c * SIZE), F, f.d * SIZE + ahead), n, -TALL * SIZE),
      [u, v] = this.surface.find(q, this.u, this.v),
      g = this.surface.at(u, v);
    f.n = g.n;
    return g.p;
  }
  // to: heading wanted, speed wanted in metres a second. look: a place to turn the face to, or null.
  update(dt, to, speed, look) {
    dt = Math.min(dt, 0.05);
    this.clock = (this.clock ?? 0) + dt;
    this.hurt = Math.max(0, this.hurt - dt);
    this.speed += (speed - this.speed) * (1 - Math.exp(-dt * 2.4));
    const d = wrap(to - this.h),
      most = (0.5 + 1.1 * Math.min(1, this.speed)) * dt;
    if (this.speed > 0.05 || speed > 0) this.h += Math.max(-most, Math.min(most, d));
    const go = this.speed * dt * Math.max(0.15, Math.cos(d));
    this.u += Math.cos(this.h) * go;
    this.v += (Math.sin(this.h) * go) / this.surface.wide(this.u);
    this.#pose(dt);
    const last = 0.46 / (0.75 + 0.45 * this.speed),
      stride = 0.16 + 0.16 * Math.min(2, this.speed);
    let up = this.feet.filter(f => f.t < 1).length;
    const order = this.feet
      .map((f, i) => {
        const g = this.#land(f, this.speed * last * 0.9);
        return { f, i, g, n: f.n, far: len(sub(g, f.at)) };
      })
      .sort((a, b) => b.far - a.far);
    for (const { f, i, g, n, far } of order)
      if (
        f.t >= 1 &&
        up < 3 &&
        far > stride &&
        this.feet[i ^ 1].t >= 1 &&
        (this.feet[i + 2]?.t ?? 1) >= 0.6 &&
        (this.feet[i - 2]?.t ?? 1) >= 0.6
      ) {
        f.from = f.at;
        f.to = g;
        f.on = n;
        f.t = 0;
        f.lift = Math.min(0.2, 0.07 + far * 0.18);
        up++;
      }
    for (const f of this.feet)
      if (f.t < 1) {
        f.t += dt / last;
        const k = ease(Math.min(1, f.t));
        f.at = add(mix(f.from, f.to, k), f.on, f.lift * Math.sin(Math.PI * Math.min(1, f.t)));
        if (f.t >= 1) {
          f.at = f.to;
          this.slap(f.to, 0.4 + 0.3 * Math.min(2, this.speed));
        }
      }
    this.#draw(look, dt);
    if (this.light && (this.lit = (this.lit ?? 0) + 1) % 5 === 0) {
      const q = this.light(this.p);
      for (let i = 0; i < 6; i++) this.arms.relight(i, q);
      this.legs.relight(0, q);
      this.legs.relight(1, q);
      this.body.relight(0, q);
      this.face.relight(0, q);
    }
  }
  #draw(look, dt = 0) {
    const { p, R, F, n } = this,
      at = (a, b, c) => add(add(add(p, R, a * SIZE), F, b * SIZE), n, c * SIZE);
    this.body.put(0, p, [R.map(v => -v), n, F], SIZE);
    let k = 0,
      l = 0;
    this.feet.forEach((f, i) => {
      const s = at(f.a, f.b, 0.0),
        b = f.leg ? LEG : ARM,
        wrist = add(f.at, n, (f.leg ? 0.06 : 0.035) * SIZE),
        pole = unit(add(add(n, R, 0.9 * f.s), F, f.b > 0 ? -0.35 : 0.35)),
        [e, w] = reach(s, wrist, b[0] * SIZE, b[1] * SIZE, pole),
        out = unit(add(sub(w, s), n, -dot(sub(w, s), n))),
        fing = unit(add(add(out, F, f.leg ? 0.8 : 0.5), n, f.t < 1 ? -0.5 * Math.cos(f.t * 3) : 0)),
        o = { size: SIZE, side: f.s, curl: f.t < 1 ? 0.35 : 0.06, seed: i * 0.13 };
      if (f.leg) this.legs.set(l++, s, e, w, f.t < 1 ? n : f.n, fing, o);
      else this.arms.set(k++, s, e, w, f.t < 1 ? n : f.n, fing, o);
    });
    this.arms.show(k);
    this.legs.show(l);
    const c = at(0, 0.98, 0.09);
    let to = add(F, n, -0.15);
    if (look) {
      const v = unit(sub(look, c));
      if (dot(v, F) > -0.25) to = v;
    }
    this.gaze = unit(mix(this.gaze, unit(to), 1 - Math.exp(-dt * 2.2)));
    const roll = Math.sin((this.clock ?? 0) * 0.23) * 0.5;
    this.face.put(0, c, frame(unit(add(n, R, roll)), this.gaze), SIZE * 0.98);
  }
}

// Hands by themselves. They keep still, then all at once are somewhere else. Whoever comes near sends them off, unless they know them.
export class Hands {
  constructor(
    mat,
    surface,
    n,
    {
      rough = true,
      spread = [
        [0, 1],
        [0, 6.283],
      ],
      light,
    } = {},
  ) {
    this.surface = surface;
    this.limbs = new Limbs(mat, n, { loose: true, rough });
    this.mesh = this.limbs.mesh;
    this.list = Array.from({ length: n }, (_, i) => ({
      i,
      u: spread[0][0] + Math.random() * (spread[0][1] - spread[0][0]),
      v: spread[1][0] + Math.random() * (spread[1][1] - spread[1][0]),
      h: Math.random() * 6.283,
      go: 0,
      wait: Math.random() * 6,
      size: 0.86 + 0.3 * Math.random(),
      side: i % 2 ? 1 : -1,
    }));
    this.spread = spread;
    this.light = light;
    this.stir = 0;
    this.turn = 0;
  }
  // who: { u, v, h } where somebody is and which way they go. known: they are one of us.
  update(dt, who, known) {
    dt = Math.min(dt, 0.05);
    const { surface, spread } = this;
    let busy = 0;
    for (const o of this.list) {
      const w = surface.wide(o.u),
        du = who ? o.u - who.u : 99,
        dv = who ? wrap(o.v - who.v) * w : 99,
        d = Math.hypot(du, dv);
      o.wait -= dt;
      if (who && !known && d < 3.4 && o.go < 0.3) {
        o.go = 0.8 + 0.7 * Math.random();
        o.h = Math.atan2(dv, du) + (Math.random() - 0.5);
        o.fast = 3.6 + Math.random();
        o.wait = 1.5 + 3 * Math.random();
      } else if (o.wait < 0 && o.go <= 0) {
        o.wait = 2 + 7 * Math.random();
        o.go = 0.25 + 0.5 * Math.random();
        o.fast = 1.3;
        let a = Math.random() * 6.283;
        if (who && d < 16) {
          const back = known ? 0 : 5.5,
            q = (i => 1.3 + ((i * 0.618) % 1) * 1.6)(o.i),
            tu = who.u - Math.cos(who.h) * back + Math.cos(o.i * 2.4) * q - o.u,
            tv = wrap(who.v + (Math.sin(o.i * 2.4) * q) / w - o.v) * w;
          if (Math.hypot(tu, tv) > 0.6) {
            a = Math.atan2(tv, tu);
            o.go = Math.min(1.1, Math.hypot(tu, tv) / 1.7);
            o.fast = 1.7;
            o.wait = 0.6 + 2 * Math.random();
          }
        }
        o.h = a;
      }
      const on = o.go > 0;
      if (on) {
        o.go -= dt;
        busy++;
        const k = o.fast * dt;
        o.u = Math.max(spread[0][0], Math.min(spread[0][1], o.u + Math.cos(o.h) * k));
        o.v += (Math.sin(o.h) * k) / surface.wide(o.u);
      }
      o.y = (o.y ?? o.h) + wrap(o.h - (o.y ?? o.h)) * (1 - Math.exp(-dt * 14));
      const g = surface.at(o.u, o.v),
        F = unit(
          add(
            g.s.map(q => q * Math.cos(o.y)),
            g.t,
            Math.sin(o.y),
          ),
        ),
        c = add(add(g.p, g.n, 0.05 * o.size), F, -0.08 * o.size);
      this.limbs.set(o.i, c, c, c, unit(add(g.n, F, 0.18)), unit(add(F, g.n, -0.1)), {
        size: o.size,
        side: o.side,
        curl: 0.42,
        seed: o.i * 0.37,
        stir: on ? 0.9 : 0,
      });
    }
    this.limbs.show(this.list.length);
    if (this.light) {
      if (!this.limbs.g.attributes.aGlow) this.limbs.lend(this.list.length, this.light);
      const { iC: C } = this.limbs.a;
      for (let k = 0; k < 5; k++) {
        const i = (this.turn = (this.turn + 1) % this.list.length);
        this.limbs.relight(i, this.light([C.getX(i), C.getY(i), C.getZ(i)]));
      }
    }
    this.stir += (busy / this.list.length - this.stir) * (1 - Math.exp(-dt * 6));
  }
}
