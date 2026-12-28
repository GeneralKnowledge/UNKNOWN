// Plays any mix by itself: behind the list, so there is always a game going, and in the tests, to prove that every mix can be won.
const wrap = a => a - 6.2831853 * Math.round(a / 6.2831853),
  clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Bot {
  constructor(sim) {
    this.s = sim;
    this.stuck = 0;
    this.dodge = 0;
    this.t = 0;
    this.hop = 0;
  }
  // The next thing worth going to.
  goal() {
    const { s } = this,
      { st, level: L } = s,
      n = L.need,
      d = s.done,
      far = q => Math.hypot(q.x - st.x, q.z - st.z),
      first = l =>
        l.reduce(
          (a, q) =>
            !a ||
            (L.pads
              ? Math.abs((q.pad ?? 0) - s.pad) * 100 + far(q) < Math.abs((a.pad ?? 0) - s.pad) * 100 + far(a)
              : far(q) < far(a))
              ? q
              : a,
          null,
        ),
      all = [];
    if (L.open) {
      this.go ??= 0;
      const m = s.marks[this.go % Math.max(1, s.marks.length)] ?? L.start;
      if (far(m) < 3 * s.B.size) this.go++;
      return m;
    }
    if (d.stones < n.stones && d.stones > 0) return s.stones[d.stones];
    if (d.gems < n.gems) all.push(first(s.gems.filter(g => !g.got && !this.skip?.has(g))));
    if (d.foes < n.foes) all.push(first(s.foes.filter(f => f.hp > 0)));
    if (d.stones < n.stones) all.push(s.stones[d.stones]);
    if (d.arches < n.arches) all.push(L.arches[d.arches]);
    return first(all.filter(Boolean)) ?? L.finish;
  }
  // The way over open ground: how far every square metre is from the goal, worked out once a goal, then downhill.
  path(g, x, z) {
    const { st, B, level: L } = this.s,
      F = L.fence,
      c = B.size,
      N = Math.ceil((F.x1 - F.x0) / c),
      I = v => clamp(Math.floor((v - F.x0) / c), 0, N - 1),
      J = v => clamp(Math.floor((v - F.z0) / c), 0, N - 1),
      X = i => F.x0 + (i + 0.5) * c,
      m = B.r + 0.35;
    if (!this.wall) {
      this.wall = new Uint8Array(N * N);
      for (const b of L.boxes)
        for (let j = J(b.z0 - m); j <= J(b.z1 + m); j++)
          for (let i = I(b.x0 - m); i <= I(b.x1 + m); i++)
            if (X(i) > b.x0 - m && X(i) < b.x1 + m && X(j) > b.z0 - m && X(j) < b.z1 + m)
              this.wall[j * N + i] = 1;
    }
    if (this.to !== g || Math.hypot(this.tx - x, this.tz - z) > 2 * c) {
      this.to = g;
      this.tx = x;
      this.tz = z;
      const D = (this.D = new Float32Array(N * N).fill(1e9)),
        q = [J(z) * N + I(x)];
      D[q[0]] = 0;
      for (let h = 0; h < q.length; h++) {
        const k = q[h],
          i = k % N,
          j = (k - i) / N;
        for (const [a, b] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const u = i + a,
            v = j + b,
            n = v * N + u;
          if (u < 0 || v < 0 || u >= N || v >= N || this.wall[n] || D[n] < 1e9) continue;
          D[n] = D[k] + 1;
          q.push(n);
        }
      }
    }
    // the furthest square downhill that can be reached in a straight line
    const free = (a, b) => {
      const n = Math.ceil(Math.hypot(a - st.x, b - st.z) / (c * 0.5));
      for (let i = 1; i <= n; i++)
        if (this.wall[J(st.z + ((b - st.z) * i) / n) * N + I(st.x + ((a - st.x) * i) / n)]) return false;
      return true;
    };
    if (free(x, z)) {
      this.bend = 0;
      return [x, z];
    }
    let i = I(st.x),
      j = J(st.z),
      best = null;
    for (let k = 0; k < 40; k++) {
      let D = this.D[j * N + i],
        n = null;
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) {
          const u = i + a,
            v = j + b;
          if (u < 0 || v < 0 || u >= N || v >= N) continue;
          if (this.D[v * N + u] < D) {
            D = this.D[v * N + u];
            n = [u, v];
          }
        }
      if (!n) break;
      [i, j] = n;
      if (!best || free(X(i), X(j))) best = [X(i), X(j)];
      else if (k > 6) break;
    }
    this.bend = 1;
    return best;
  }
  // Where to steer for on the way there.
  want(dt) {
    const { s } = this,
      { st, p, B, level: L } = s,
      w = { x: 0, z: 0, jump: false, fire: false };
    this.t += dt;
    const g = this.goal(),
      foe = s.foes.includes(g);
    let tx = g.x,
      tz = g.z,
      ty = g.y,
      slow = Infinity;
    if (L.pads) {
      const a = L.pads[s.pad],
        to = g.pad ?? L.pads.length - 1;
      if (to !== s.pad) {
        const b = L.pads[s.pad + Math.sign(to - s.pad)];
        const X = Math.sign(b.x - a.x) * (Math.abs(b.x - a.x) - a.h - b.h > 0 ? 1 : 0),
          Z = Math.sign(b.z - a.z) * (Math.abs(b.z - a.z) - a.h - b.h > 0 ? 1 : 0);
        // line up with the next stand on this one, then go
        const lo = v => Math.max(a[v] - a.h * 0.8, b[v] - b.h * 0.6),
          hi = v => Math.min(a[v] + a.h * 0.8, b[v] + b.h * 0.6),
          mid = v =>
            lo(v) < hi(v) ? clamp(st[v], lo(v), hi(v)) : clamp(b[v], a[v] - a.h * 0.8, a[v] + a.h * 0.8);
        if (p.ground) {
          const edge = X ? (a.x + X * a.h - st.x) * X : (a.z + Z * a.h - st.z) * Z,
            off = L.side ? 0 : X ? st.z - mid('z') : st.x - mid('x'),
            over = X ? (st.x - a.x) * X > a.h * 0.35 : (st.z - a.z) * Z > a.h * 0.35,
            lined = Math.abs(off) < (s.car ? 1.6 : 0.5);
          if (!lined && over && !s.car) {
            tx = X ? a.x : mid('x');
            tz = X ? mid('z') : a.z;
          } else {
            tx = X ? b.x : mid('x');
            tz = X ? mid('z') : b.z;
            slow = s.car
              ? clamp((Math.hypot(b.x - a.x, b.z - a.z) - a.h) / ((2 * B.jump) / L.g), 5, 12)
              : Infinity;
          }
          const run = Math.max(1.2, p.speed) * 0.09;
          if (edge < Math.max(0.25, run) && (lined || s.car)) w.jump = true;
        } else {
          tx = b.x;
          tz = b.z;
          w.jump = p.vy > 0;
          const d = Math.hypot(b.x - st.x, b.z - st.z);
          slow = Math.max(0, d * 2.4);
        }
      } else if (s.car) slow = Math.max(3, Math.hypot(tx - st.x, tz - st.z) * 1.7);
      else slow = Math.max(1.2, Math.hypot(tx - st.x, tz - st.z) * 5);
      if (p.ground && !w.jump && to === s.pad && !foe && ty > st.y + 1.9) w.jump = true;
    } else if (L.holes) {
      // through the next opening on the way
      const v = L.side ? 'x' : 'z',
        sg = L.side ? 1 : -1,
        me = st[v] * sg,
        to = g[v] * sg,
        on = to > me,
        H = L.holes
          .filter(h => (on ? h[v] * sg > me - 1.4 && h[v] * sg < to : h[v] * sg < me + 1.4 && h[v] * sg > to))
          .sort((a, b) => (a[v] - b[v]) * sg * (on ? 1 : -1))[0];
      if (H) {
        const y = H.y ?? st.y,
          off = Math.hypot(L.side ? 0 : H.x - st.x, H.y === null ? 0 : y - st.y - 0.45),
          gap = Math.abs(H[v] - st[v]);
        tx = H.x;
        tz = H.z;
        ty = y;
        if (L.side) tx = gap < 4.5 && off > 0.9 && gap > 1.3 ? st.x : H.x + (on ? 4 : -4);
        else tz = gap < 4.5 && off > 0.9 && gap > 1.3 ? st.z : H.z + (on ? -4 : 4);
      }
    } else if (s.car && !L.side) slow = Math.max(4.5, Math.hypot(tx - st.x, tz - st.z) * 1.3);
    let dx = tx - st.x,
      dz = L.side ? 0 : tz - st.z,
      d = Math.hypot(dx, dz);
    if (foe) {
      slow = s.car && L.pads ? 9 : slow;
      const f = Math.hypot(g.x - st.x, g.z - st.z);
      if (f < 17 && (!L.pads || g.pad === s.pad)) {
        w.fire = true;
        if (f < 9 && !s.car && s.sees(g)) {
          const k = Math.sin(this.t * 1.9) > 0 ? 1.4 : -1.4;
          dx = L.side ? 0 : (-(g.z - st.z) / f) * k;
          dz = L.side ? 0 : ((g.x - st.x) / f) * k;
          if (L.pads) {
            const a = L.pads[s.pad];
            dx += (a.x - st.x) * 0.35;
            dz += L.side ? 0 : (a.z - st.z) * 0.35;
          }
          if (f < 3.6 && !L.pads) {
            dx = st.x - g.x;
            dz = L.side ? 0 : st.z - g.z;
          }
        }
        if (!L.holes || s.sees(g)) ty = g.y;
      }
    }
    // step aside for a shot that is coming
    let duck = null;
    if (!s.car)
      for (const q of s.shots)
        if (!q.mine) {
          const rx = st.x - q.x,
            ry = st.y + B.h / 2 - q.y,
            rz = st.z - q.z,
            l = Math.hypot(q.vx, q.vy, q.vz),
            t = (rx * q.vx + ry * q.vy + rz * q.vz) / (l * l);
          if (t < 0 || t > 0.9) continue;
          const mx = rx - q.vx * t,
            mz = rz - q.vz * t,
            my = ry - q.vy * t;
          if (Math.hypot(mx, my, mz) < B.r + 0.9)
            duck = {
              x: (-q.vz / l) * (mx * -q.vz + mz * q.vx > 0 ? 1 : -1),
              z: (q.vx / l) * (mx * -q.vz + mz * q.vx > 0 ? 1 : -1),
              t,
            };
        }
    // round whatever is in the way
    if (!L.pads && !L.holes && !L.side && d > 0.1 && (dx || dz)) {
      const q = this.path(g, tx, tz);
      if (q) {
        dx = q[0] - st.x;
        dz = q[1] - st.z;
        if (s.car && this.bend > 0.5) slow = Math.min(slow, 7);
      }
    }
    if (duck && !L.side && (!L.pads || (p.ground && g.pad === s.pad))) {
      dx = duck.x * 3;
      dz = duck.z * 3;
      if (L.pads) {
        const a = L.pads[s.pad];
        dx += (a.x - st.x) * 0.6;
        dz += (a.z - st.z) * 0.6;
      }
    } else if (duck && L.side && !s.wings && duck.t < 0.32 && p.ground && (!L.pads || g.pad === s.pad))
      w.jump = true;
    const moving = Math.hypot(dx, dz) > 0.25;
    if (moving && p.speed < 0.7 && !L.holes) this.stuck += dt;
    else this.stuck = Math.max(0, this.stuck - dt * 2);
    if (this.stuck > 0.35 && !s.wings) {
      w.jump = this.t % 0.9 < 0.55;
    }
    if (this.stuck > 1.4) {
      this.stuck = 0;
      this.dodge = 1.1;
      this.turn = -(this.turn ?? 1);
    }
    if (this.dodge > 0) {
      this.dodge -= dt;
      if (!L.side && !L.pads) {
        const x = dx;
        dx = -dz * this.turn;
        dz = x * this.turn;
      }
    }
    d = Math.hypot(dx, dz);
    const m = moving ? Math.min(1, slow / B.v, L.holes || s.wings ? d / 2.2 : 9) : 0;
    if (d > 0.01) {
      dx *= m / d;
      dz *= m / d;
    } else dx = dz = 0;
    if (s.wings) {
      w.jump = ty > st.y + 0.45 + p.vy * 0.16;
      if (duck && L.side && !L.holes) w.jump = ty + 3 > st.y;
    }
    if (L.side) {
      w.x = dx;
      if (!L.pads && !s.wings && ty > st.y + 1.8 && Math.abs(g.x - st.x) < (s.car ? 4.5 : 1.8) && p.ground)
        w.jump = this.t % 0.7 < 0.4;
      else if (!s.wings && !p.ground && p.vy > 0) w.jump = true;
      return w;
    }
    const way = Math.atan2(-dx, -dz);
    if (s.car && s.looks) {
      if (m > 0) {
        const o = wrap(way - p.face),
          f = p.speed;
        w.x = clamp(-o * 2.2, -1, 1);
        const v = m * B.v * (Math.abs(o) > 0.5 ? 0.35 : 1);
        const back = Math.abs(o) > 1.1 && Math.hypot(tx - st.x, tz - st.z) < 7;
        if (back) w.x = clamp(o * 2.2, -1, 1);
        w.z = back ? 0.7 : f > v + 1 ? 0.6 : -clamp(v / B.v, 0.22, 1);
      }
      if (this.dodge > 0 && !L.pads) {
        w.z = 0.9;
        w.x = this.turn;
      }
      st.pitch += (0 - st.pitch) * dt;
      return w;
    }
    if (s.looks) {
      const look = foe && w.fire ? Math.atan2(-(g.x - st.x), -(g.z - st.z)) : m > 0.1 ? way : st.yaw;
      st.yaw += wrap(look - st.yaw) * (1 - Math.exp(-dt * (foe && w.fire ? 7 : 3.2)));
      const c = Math.cos(st.yaw),
        q = Math.sin(st.yaw);
      w.x = dx * c - dz * q;
      w.z = dx * q + dz * c;
      return w;
    }
    w.x = dx;
    w.z = dz;
    return w;
  }
}
