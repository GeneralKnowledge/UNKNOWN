// Those who eat hatchlings. Only the server runs this. world is the Room: its turtles, its clock, its news.
import { ground, sea, covered, beat, inKelp, SIDE } from './beach.js';
import { LAND, SWIM, AIR, STUN, HELD, launch } from './move.js';
const TAU = Math.PI * 2,
  wrap = a => a - TAU * Math.round(a / TAU),
  R = (a, b) => a + (b - a) * Math.random(),
  hyp = Math.hypot;
export const SOAR = 0,
  LINE = 1,
  DIVEAT = 2,
  CARRY = 3,
  EAT = 4,
  STUCK = 5,
  CLIMB = 6,
  SQUABBLE = 7; // gulls
export const REACH = 6.2,
  STAND = 4.6; // from the middle of a gull to its beak; how high it stands
export const beak = (g, o = {}) => {
  if (g.state === EAT || g.state === SQUABBLE) {
    o.x = g.x - Math.sin(g.yaw) * 5.4;
    o.z = g.z - Math.cos(g.yaw) * 5.4;
    o.y = g.y + 1.4;
  } else {
    const c = Math.cos(g.pitch);
    o.x = g.x - Math.sin(g.yaw) * c * REACH;
    o.z = g.z - Math.cos(g.yaw) * c * REACH;
    o.y = g.y + Math.sin(g.pitch) * REACH;
  }
  return o;
};
const open = t => t.state === LAND || t.state === SWIM || t.state === STUN,
  hidden = t => t.dig > 0.75 || t.under > 0.6;

// One gull. It watches who strays, who is out of breath, who shouts and who once bit it; it leads its target, learns which
// way each one dodges, and sometimes pulls out of a dive only to come straight back.
export class Gull {
  constructor(world, id) {
    Object.assign(this, {
      world,
      id,
      x: R(-150, 0),
      y: 46,
      z: R(-80, 80),
      vx: 15,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0,
      roll: 0,
      state: SOAR,
      t: R(6, 9),
      turn: R(0, TAU),
      way: Math.random() < 0.5 ? 1 : -1,
      mark: null,
      target: 0,
      prey: null,
      b: {},
    });
  }
  set(state, t) {
    this.state = state;
    this.t = t;
  }
  #fly(dt, x, y, z, speed, hard) {
    // steer towards a place, as something heavy with wings
    const dx = x - this.x,
      dy = y - this.y,
      dz = z - this.z,
      d = hyp(dx, dy, dz) || 1,
      k = 1 - Math.exp(-dt * hard),
      was = Math.atan2(-this.vx, -this.vz);
    this.vx += ((dx / d) * speed - this.vx) * k;
    this.vy += ((dy / d) * speed - this.vy) * k;
    this.vz += ((dz / d) * speed - this.vz) * k;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;
    const g = Math.max(ground(this.x, this.z), 0) + 2;
    if (this.state !== DIVEAT && this.y < g) {
      this.y = g;
      this.vy = Math.max(0, this.vy);
    }
    this.yaw = Math.atan2(-this.vx, -this.vz);
    this.pitch += (Math.atan2(this.vy, hyp(this.vx, this.vz)) - this.pitch) * Math.min(1, dt * 8);
    this.roll +=
      (Math.max(-1.1, Math.min(1.1, (wrap(this.yaw - was) / dt) * 0.55)) - this.roll) * Math.min(1, dt * 5);
    return d;
  }
  // Who looks easiest to eat.
  #choose() {
    const w = this.world;
    let best = null,
      most = -1e9;
    const now = w.now;
    for (const t of w.crawling) {
      if (!open(t) || hidden(t) || t.x > 120 || now - t.born < 7 || covered(t.x, t.z)) continue;
      let company = 0;
      for (const o of w.around(t.x, t.z, 9)) if (o !== t) company++;
      const s =
        1.1 / (1 + company * 0.5) +
        0.8 * (1 - t.wind) +
        (t.state === STUN ? 0.7 : 0) +
        1.4 * (t.bit > now - 60 ? 1 : 0) +
        0.7 * Math.max(0, 1 - (now - t.loud) / 5) +
        0.5 * Math.max(0, 1 - Math.abs(t.x + 60) / 200) -
        hyp(t.x - this.x, t.z - this.z) / 130 -
        1.5 * Math.max(0, 1 - (now - t.hunted) / 25) -
        (w.gulls.some(g => g !== this && g.mark === t) ? 2 : 0) +
        R(0, 0.7);
      if (s > most) {
        most = s;
        best = t;
      }
    }
    return best;
  }
  #aim(t, ahead) {
    // where it will be, allowing for the way this one likes to dodge
    const v = hyp(t.vx, t.vz),
      l = Math.min(ahead, 1.6),
      side = Math.max(-1, Math.min(1, t.dodge)) * 1.5 * Math.min(1, v / 4);
    const ux = v > 0.3 ? t.vx / v : 0,
      uz = v > 0.3 ? t.vz / v : 0;
    return {
      x: t.x + t.vx * l - uz * side,
      z: t.z + t.vz * l + ux * side,
      y: Math.max(ground(t.x, t.z), t.y) + 0.3,
    };
  }
  step(dt) {
    const w = this.world;
    this.t -= dt;
    this.target = this.mark?.id ?? 0;
    const m = this.mark,
      S = this.state;
    if (m && (!w.crawling.has(m) || (!open(m) && S < CARRY))) this.mark = null;
    if (S === SOAR || S === CLIMB) {
      const f = w.focus,
        r = S === CLIMB ? 30 : 34 + 9 * Math.sin(this.turn * 0.4 + this.id),
        h = 38 + 7 * Math.sin(this.turn * 0.7 + this.id * 2);
      this.turn += (this.way * dt * 19) / r;
      this.#fly(
        dt,
        f.x + Math.cos(this.turn) * r,
        h,
        f.z + Math.sin(this.turn) * r,
        S === CLIMB ? 17 : 20,
        1.5,
      );
      if (S === CLIMB && (this.y > 27 || this.t < -5)) this.set(SOAR, R(2.5, 6) / w.keen);
      else if (S === SOAR && this.t < 0) {
        const rob = w.gulls.find(
          g => g !== this && g.prey && g.state === CARRY && hyp(g.x - this.x, g.z - this.z) < 90,
        );
        if (rob && Math.random() < 0.35) {
          this.rob = rob;
          this.set(LINE, 4);
          return;
        }
        this.mark = this.#choose();
        if (!this.mark) {
          this.t = 1;
          return;
        }
        this.rob = null;
        this.feint = Math.random() < 0.28;
        this.set(LINE, 3.2);
        this.mark.hunted = w.now;
      }
    } else if (S === LINE) {
      if (this.rob) {
        const g = this.rob;
        if (!g.prey) {
          this.rob = null;
          return this.set(CLIMB, 2);
        }
        const d = this.#fly(dt, g.x, g.y + 1, g.z, 34, 3.5);
        if (d < 7) {
          w.news({ t: 'squabble', gulls: [g.id, this.id], who: g.prey.id });
          w.free(g.prey, 'squabble');
          for (const q of [g, this]) {
            q.rob = q.mark = null;
            q.set(CLIMB, 2);
            q.vx = R(-14, 14);
            q.vz = R(-14, 14);
            q.vy = 6;
          }
        } else if (this.t < 0) {
          this.rob = null;
          this.set(CLIMB, 2);
        }
        return;
      }
      const t = this.mark;
      if (!t) return this.set(SOAR, R(0.5, 1.5));
      const v = hyp(t.vx, t.vz),
        back = v > 1 ? [-t.vx / v, -t.vz / v] : [0.8, 0.6]; // from behind, and as high as it can
      const d = this.#fly(dt, t.x + back[0] * 32, 33, t.z + back[1] * 32, 25, 2.2);
      if (d < 12 || this.t < 0) {
        this.set(DIVEAT, 6);
        this.speed = 17;
        this.fixed = null;
        this.from = Math.atan2(-t.vx, -t.vz);
        w.news({ t: 'dive', gull: this.id, who: t.id });
        w.stat(t, 'dives');
      }
    } else if (S === DIVEAT) {
      const t = this.mark;
      beak(this, this.b);
      if (!t && !this.fixed) return this.set(CLIMB, 3);
      if (!this.fixed) {
        const d = hyp(t.x - this.b.x, t.y - this.b.y, t.z - this.b.z),
          left = d / this.speed;
        if (hidden(t) || covered(t.x, t.z)) {
          this.set(CLIMB, 3);
          w.news({ t: 'baffled', who: t.id });
          return;
        }
        this.point = this.#aim(t, left);
        if (left < 0.52) {
          this.fixed = { ...this.point };
          this.seen = { x: t.x, z: t.z, vx: t.vx, vz: t.vz };
        }
      }
      this.speed = Math.min(37, this.speed + 24 * dt);
      const q = this.fixed ?? this.point;
      this.#fly(dt, q.x, q.y, q.z, this.speed, this.fixed ? 9 : 5);
      beak(this, this.b);
      if (this.feint && this.y < 15) {
        this.feint = false;
        this.fixed = null;
        this.vy = 13;
        this.y += 0.5;
        this.set(LINE, 1.1);
        w.news({ t: 'feint', who: t?.id ?? 0 });
        return;
      }
      const g = Math.max(ground(this.b.x, this.b.z), sea(this.b.x, this.b.z, beat(w.now)) - 0.3);
      if (this.b.y < g + 0.9 || this.t < 0) this.#strike(g);
    } else if (S === CARRY) {
      const p = this.prey;
      if (!p) return this.set(CLIMB, 2);
      if (this.t > 1.2) this.#fly(dt, this.x + this.vx, 22, this.z + this.vz, 16, 2.5);
      else {
        const x = Math.min(-34, this.spot.x),
          z = this.spot.z,
          y = ground(x, z) + STAND,
          d = this.#fly(
            dt,
            x,
            y + Math.min(9, hyp(x - this.x, z - this.z) * 0.4),
            z,
            Math.max(5, Math.min(18, hyp(x - this.x, z - this.z) * 1.2)),
            4,
          );
        if (d < 2.4 || this.t < -5) {
          this.y = ground(this.x, this.z) + STAND;
          this.vx = this.vy = this.vz = this.pitch = this.roll = 0;
          this.set(EAT, 4.5);
          w.news({ t: 'eating', who: p.id, gull: this.id });
        }
      }
    } else if (S === EAT) {
      if (!this.prey) return this.set(CLIMB, 2);
      this.y = ground(this.x, this.z) + STAND;
      if (this.t < 0) {
        const p = this.prey;
        this.prey = null;
        w.die(p, 'gull');
        this.set(CLIMB, 2);
        this.t = 6;
      }
    } else if (S === STUCK && this.t < 0) {
      this.y += 3;
      this.vy = 8;
      this.set(CLIMB, 2);
    }
    if (this.prey) {
      beak(this, this.b);
      Object.assign(this.prey, {
        x: this.b.x,
        y: this.b.y - 0.2,
        z: this.b.z,
        yaw: this.yaw + 1.57,
        vx: this.vx,
        vy: this.vy,
        vz: this.vz,
      });
    }
  }
  #strike(g) {
    const w = this.world,
      m = this.mark;
    let got = null,
      near = 2.15;
    for (const t of w.around(this.b.x, this.b.z, 4)) {
      if (!open(t) || covered(t.x, t.z) || t.under > 0.6 || (t.dig > 0.75 && Math.random() < 0.8)) continue;
      const d = hyp(t.x - this.b.x, t.z - this.b.z);
      if (d < near) {
        near = d;
        got = t;
      }
    }
    if (m && this.seen) {
      const q = this.seen,
        v = hyp(q.vx, q.vz),
        s = v > 0.5 ? ((m.x - q.x) * -q.vz + (m.z - q.z) * q.vx) / v : 0;
      if (Math.abs(s) > 0.6) m.dodge = m.dodge * 0.5 + Math.sign(s) * 0.7;
    }
    this.mark = null;
    if (got) {
      this.prey = got;
      w.hold(got, this, 'gull');
      this.set(CARRY, 3);
      this.vy = 12;
      this.pitch = 0.4;
      const a = R(0, TAU);
      this.spot = {
        x: this.x - 20 + Math.cos(a) * 22,
        z: Math.max(-SIDE + 20, Math.min(SIDE - 20, this.z + Math.sin(a) * 26)),
      };
      return;
    }
    const wet = this.b.x > -4;
    this.y += g - this.b.y + 0.2;
    for (const t of w.around(this.b.x, this.b.z, 5))
      if (open(t)) {
        const d = hyp(t.x - this.b.x, t.z - this.b.z) || 1;
        launch(t, ((t.x - this.b.x) / d) * 5, 5, ((t.z - this.b.z) / d) * 5, 0.4);
      } // sand and turtles fly
    this.vx = this.vy = this.vz = 0;
    this.pitch = -0.9;
    this.roll = 0;
    if (wet) {
      this.set(CLIMB, 2);
      this.vy = 10;
    } else this.set(STUCK, R(2, 3.1));
    w.news({
      t: 'miss',
      gull: this.id,
      who: m?.id ?? 0,
      x: +this.b.x.toFixed(1),
      z: +this.b.z.toFixed(1),
      wet,
    });
  }
  loose() {
    this.prey = null;
    if (this.state === EAT || this.state === CARRY) this.set(CLIMB, 2);
  }
}

// A crab has a hole. It walks sideways, runs down what comes near, and drags it home.
export class Crab {
  constructor(world, id, x, z) {
    Object.assign(this, {
      world,
      id,
      hx: x,
      hz: z,
      x,
      z,
      y: 0,
      yaw: 0,
      state: 0,
      t: R(1, 5),
      prey: null,
      gx: x,
      gz: z,
    });
  }
  step(dt) {
    const w = this.world;
    this.t -= dt;
    const go = (x, z, sp) => {
      const dx = x - this.x,
        dz = z - this.z,
        d = hyp(dx, dz);
      if (d > 0.1) {
        const k = Math.min(d, sp * dt) / d;
        this.x += dx * k;
        this.z += dz * k;
        const a = Math.atan2(-dx, -dz),
          side = wrap(a + 1.57 - this.yaw),
          other = wrap(a - 1.57 - this.yaw);
        this.yaw += (Math.abs(side) < Math.abs(other) ? side : other) * Math.min(1, dt * 7);
      }
      return d;
    };
    if (this.state === 3) {
      const p = this.prey;
      if (!p) {
        this.state = 2;
        this.t = 3;
      } else {
        const d = go(this.hx, this.hz, 1.15);
        Object.assign(p, {
          x: this.x - Math.sin(this.yaw) * 1.7,
          z: this.z - Math.cos(this.yaw) * 1.7,
          vx: 0,
          vz: 0,
        });
        p.y = ground(p.x, p.z) + 0.7;
        if (d < 0.6 && this.t < 0) {
          this.prey = null;
          w.die(p, 'crab');
          this.state = 2;
          this.t = 8;
        }
      }
    } else {
      if (this.state !== 2) {
        let near = this.state === 1 ? 13 : 8.5,
          t = null;
        for (const o of w.around(this.x, this.z, 13))
          if (open(o) && !hidden(o) && w.now - o.born > 5) {
            const d = hyp(o.x - this.x, o.z - this.z);
            if (d < near) {
              near = d;
              t = o;
            }
          }
        if (t && hyp(t.x - this.hx, t.z - this.hz) < 27) {
          if (this.state !== 1) {
            this.state = 1;
            this.t = 4.5;
            w.news({ t: 'crab', id: this.id, who: t.id });
          }
          go(t.x, t.z, 5.3);
          if (near < 1.7) {
            this.prey = t;
            this.state = 3;
            this.t = 3.5;
            w.hold(t, this, 'crab');
          }
          if (this.t < 0) {
            this.state = 2;
            this.t = 4;
          }
        } else if (this.state === 1) {
          this.state = 0;
          this.t = 1;
        }
      }
      if (this.state === 2) {
        go(this.hx, this.hz, 3);
        if (this.t < 0) this.state = 0;
      } else if (this.state === 0) {
        if (this.t < 0) {
          const a = R(0, TAU),
            r = R(2, 13);
          this.gx = this.hx + Math.cos(a) * r;
          this.gz = this.hz + Math.sin(a) * r;
          this.t = R(3, 8);
        }
        go(this.gx, this.gz, 2.1);
      }
    }
    this.y = ground(this.x, this.z);
  }
  loose() {
    this.prey = null;
    this.state = 2;
    this.t = 4;
  }
}

// A seal keeps to a stretch of water and hunts through all of it, top to bottom. It loses sight of what hides in the kelp, turns
// wider than a hatchling can, tires of a long chase, and goes up for air now and then.
export class Seal {
  constructor(world, id, x, z) {
    Object.assign(this, {
      world,
      id,
      seal: true,
      hx: x,
      hz: z,
      x,
      z,
      y: -5,
      yaw: 0,
      state: 0,
      t: 3,
      a: R(0, TAU),
      prey: null,
      v: 0,
      vy: 0,
      air: R(6, 20),
    });
  }
  step(dt) {
    const w = this.world,
      top = sea(this.x, this.z, beat(w.now)),
      low = ground(this.x, this.z) + 3;
    this.t -= dt;
    const go = (x, z, sp, turn) => {
      const want = Math.atan2(-(x - this.x), -(z - this.z));
      this.yaw = wrap(this.yaw + Math.max(-turn * dt, Math.min(turn * dt, wrap(want - this.yaw))));
      this.v += (sp - this.v) * Math.min(1, dt * 2);
      const nx = this.x - Math.sin(this.yaw) * this.v * dt,
        nz = this.z - Math.cos(this.yaw) * this.v * dt;
      if (nx > 50) this.x = nx;
      else this.yaw += dt * 3;
      this.z = Math.max(-SIDE, Math.min(SIDE, nz));
    };
    const high = Math.max(low, top - 4.5);
    let y = (high + low) / 2 + (high - low) * 0.5 * Math.sin(w.now * 0.31 + this.id * 2),
      quick = 3; // its back stays under, but for a breath
    if (this.state === 3) {
      const p = this.prey;
      go(this.x - Math.sin(this.yaw) * 9, this.z - Math.cos(this.yaw) * 9 + Math.sin(w.now) * 6, 4, 1.5);
      y = top - 0.2;
      quick = 6;
      if (!p) {
        this.state = 2;
        this.t = 4;
      } else {
        Object.assign(p, {
          x: this.x - Math.sin(this.yaw) * 8.8,
          z: this.z - Math.cos(this.yaw) * 8.8,
          y: this.y + 0.9 + Math.sin(w.now * 9) * 0.5,
          vx: 0,
          vz: 0,
        });
        if (this.t < 0) {
          this.prey = null;
          w.die(p, 'seal');
          this.state = 2;
          this.t = 7;
        }
      }
    } else {
      let near = 1e9,
        t = null;
      if (this.state !== 2)
        for (const o of w.around(this.x, this.z, 30))
          if (o.state === SWIM && o.x > 46) {
            const d = hyp(o.x - this.x, o.y - this.y, o.z - this.z);
            if (d < (inKelp(o.x, o.z) ? 7 : 27) && d < near) {
              near = d;
              t = o;
            }
          }
      if (t) {
        if (this.state !== 1) {
          this.state = 1;
          this.t = 6;
          w.news({ t: 'seal', id: this.id, who: t.id });
        }
        y = t.y - 0.4;
        quick = 5.5;
        go(t.x + t.vx * 0.5, t.z + t.vz * 0.5, 7.8, 1.2);
        if (
          hyp(t.x - this.x + Math.sin(this.yaw) * 7, t.z - this.z + Math.cos(this.yaw) * 7) < 3 &&
          Math.abs(t.y - this.y) < 2.8
        ) {
          this.prey = t;
          this.state = 3;
          this.t = 6;
          w.hold(t, this, 'seal');
        } else if (this.t < 0) {
          this.state = 2;
          this.t = 9;
        }
      } else {
        if (this.state === 1) this.state = 0;
        if (this.state === 2 && this.t < 0) this.state = 0;
        this.a += dt * 0.16;
        go(this.hx + Math.cos(this.a) * 22, this.hz + Math.sin(this.a) * 34, 5, 1);
        if ((this.air -= dt) < 0) {
          y = top - 0.6;
          if (this.air < -5) this.air = R(14, 26);
        }
      }
    }
    const want = Math.max(-quick, Math.min(quick, (y - this.y) * 1.6));
    this.vy += (want - this.vy) * Math.min(1, dt * 3);
    this.y = Math.max(low, Math.min(top - 0.2, this.y + this.vy * dt));
    if (low > top - 0.2) this.y = top - 0.2;
  }
  loose() {
    this.prey = null;
    this.state = 2;
    this.t = 5;
  }
}
