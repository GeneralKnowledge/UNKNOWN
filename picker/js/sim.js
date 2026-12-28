// The rules, the same for every mix: how each body moves, what it bumps into, and what winning takes.
// It draws nothing. want = { x: right, z: back, jump, fire } is relative to the look (st.yaw, st.pitch) where the player looks round,
// and to the screen where they do not. tell(event, at, more) is called for whatever can be seen or heard.
import { build, BODY, TOP } from './level.js';

const wrap = a => a - 6.2831853 * Math.round(a / 6.2831853),
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  STEP = 1 / 60;

export class Sim {
  constructor(mix, seed, tell = () => {}) {
    this.mix = mix;
    this.tell = tell;
    this.level = build(mix, seed);
    const L = this.level,
      s = L.start;
    this.B = BODY[mix.who];
    this.looks = mix.view === 'first' || mix.view === 'third';
    this.wings = mix.who === 'wings';
    this.car = mix.who === 'car';
    this.st = {};
    this.p = {};
    this.gems = L.gems.map(g => ({ ...g }));
    this.foes = L.foes.map(f => ({ ...f, x0: f.x, y0: f.y, z0: f.z }));
    this.stones = L.stones.map(q => ({ ...q }));
    this.marks = L.marks.map(m => ({ ...m }));
    this.reset();
  }
  // Everything back where it was at the start, in the same place, so that whatever draws it can stay as it is.
  reset() {
    const { level: L, mix } = this,
      s = L.start;
    Object.assign(this.st, {
      x: s.x,
      y: s.y + (this.wings ? 1.5 : 0),
      z: s.z,
      yaw: L.facing,
      pitch: 0,
      room: 0,
    });
    Object.assign(this.p, {
      vx: 0,
      vy: 0,
      vz: 0,
      face: L.facing,
      ground: true,
      coyote: 0,
      ask: 0,
      held: true,
      hurt: 0,
      cool: 0,
      moved: 0,
      speed: 0,
      flap: 0,
      steer: 0,
    });
    this.back = { ...s, pad: 0 };
    this.hearts = L.hearts;
    for (const g of this.gems) g.got = false;
    this.foes.forEach((f, i) =>
      Object.assign(f, {
        x: f.x0,
        y: f.y0,
        z: f.z0,
        hp: mix.hard === 'easy' ? 1 : 2,
        t: i * 1.7,
        cool: 1.5 + (i % 3),
        hit: 0,
        gone: 0,
        face: 0,
      }),
    );
    for (const q of this.stones) q.lit = q.on = false;
    for (const m of this.marks) m.on = false;
    this.lit = 0;
    this.arch = 0;
    this.shots = [];
    this.time = 0;
    this.left = L.time ?? null;
    this.over = null;
    this.acc = 0;
    this.pad = 0;
    this.there = false;
  }
  get done() {
    const n = this.level.need;
    return {
      gems: this.gems.filter(g => g.got).length,
      foes: this.foes.filter(f => f.hp <= 0).length,
      stones: this.lit,
      arches: this.arch,
    };
  }
  get open() {
    const d = this.done,
      n = this.level.need;
    return d.gems >= n.gems && d.foes >= n.foes && d.stones >= n.stones && d.arches >= n.arches;
  }
  step(dt, want) {
    this.acc = Math.min(0.1, this.acc + dt);
    while (this.acc >= STEP - 1e-9) {
      this.acc -= STEP;
      if (!this.over) this.#tick(STEP, want);
    }
  }

  // What there is to stand on at a place, for feet near y. Boxes first, then the land.
  floor(x, z, y, r = 0) {
    let f = this.level.h(x, z);
    if (this.level.sea !== null && f < this.level.sea) f = this.level.pads || this.wings ? this.level.sea : f;
    for (const b of this.near ?? this.level.boxes)
      if (b.y1 <= y + 0.45 && b.y1 > f && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r)
        f = b.y1;
    return f;
  }
  #close(x, z, R) {
    return this.level.boxes.filter(b => x > b.x0 - R && x < b.x1 + R && z > b.z0 - R && z < b.z1 + R);
  }

  #tick(dt, w) {
    const { st, p, B, level: L } = this;
    this.time += dt;
    p.hurt = Math.max(0, p.hurt - dt);
    p.cool -= dt;
    this.near = this.#close(st.x, st.z, 4);
    if (this.left !== null) {
      this.left -= dt;
      if (this.left <= 0) {
        this.left = 0;
        return this.#end('late');
      }
    }
    if (this.wings) this.#fly(dt, w);
    else {
      if (this.car && !L.side) this.#drive(dt, w);
      else this.#run(dt, w);
      this.#fall(dt, w);
    }
    // against walls and the edge of the place
    const x0 = st.x,
      z0 = st.z;
    st.x += p.vx * dt;
    st.z += p.vz * dt;
    for (const b of this.near) {
      if (b.y1 <= st.y + 0.45 || b.y0 >= st.y + B.h) continue;
      const cx = clamp(st.x, b.x0, b.x1),
        cz = clamp(st.z, b.z0, b.z1),
        dx = st.x - cx,
        dz = st.z - cz,
        d = Math.hypot(dx, dz);
      if (d >= B.r) continue;
      let nx, nz, out;
      if (d > 1e-6) {
        nx = dx / d;
        nz = dz / d;
        out = B.r - d;
      } else {
        const e = [
          [st.x - b.x0, -1, 0],
          [b.x1 - st.x, 1, 0],
          ...(L.side
            ? []
            : [
                [st.z - b.z0, 0, -1],
                [b.z1 - st.z, 0, 1],
              ]),
        ].sort((a, c) => a[0] - c[0])[0];
        nx = e[1];
        nz = e[2];
        out = e[0] + B.r;
      }
      st.x += nx * out;
      st.z += nz * out;
      const v = p.vx * nx + p.vz * nz;
      if (v < 0) {
        p.vx -= nx * v;
        p.vz -= nz * v;
        if (v < -6) this.tell('bump', st, -v);
      }
    }
    if (L.side) {
      st.z = 0;
      p.vz = 0;
    }
    const F = L.fence;
    if (F) {
      st.x = clamp(st.x, F.x0 + B.r, F.x1 - B.r);
      st.z = clamp(st.z, F.z0 + B.r, F.z1 - B.r);
    }
    p.speed = Math.hypot(st.x - x0, st.z - z0) / dt;
    p.moved += p.speed * dt;
    if (w.fire && p.cool <= 0 && this.mix.does.includes('fight')) this.#throw();
    this.#shots(dt);
    this.#foes(dt);
    if (!this.over) this.#things();
    if (st.y < (L.sea ?? -1e9) - 0.3 && !L.pads) this.#lost();
  }
  // Which way the thumb points, in the world.
  #way(w) {
    if (this.level.side) return [w.x, 0];
    const a = this.looks ? this.st.yaw : 0,
      s = Math.sin(a),
      c = Math.cos(a);
    return [w.x * c + w.z * s, -w.x * s + w.z * c];
  }
  #run(dt, w) {
    const { p, B } = this,
      [x, z] = this.#way(w),
      m = Math.min(1, Math.hypot(x, z)),
      k = 1 - Math.exp(-dt * (p.ground ? B.grip * (this.car ? 1.6 : 1) : this.car ? 2.4 : B.air));
    p.vx += (x * B.v - p.vx) * k;
    p.vz += (z * B.v - p.vz) * k;
    if (m > 0.1) p.face += wrap(Math.atan2(-x, -z) - p.face) * (1 - Math.exp(-dt * 14));
  }
  // Steered from behind the wheel, or, seen from above, turning towards where the thumb points.
  #drive(dt, w) {
    const { p, B, st } = this;
    let gas = -w.z,
      turn = -w.x;
    if (!this.looks) {
      const m = Math.min(1, Math.hypot(w.x, w.z));
      gas = m;
      turn = m > 0.1 ? clamp(wrap(Math.atan2(-w.x, -w.z) - p.face) * 2.2, -1, 1) : 0;
      if (m > 0.1 && Math.abs(wrap(Math.atan2(-w.x, -w.z) - p.face)) > 1.9) gas = 0.35;
    }
    let f = -(p.vx * Math.sin(p.face) + p.vz * Math.cos(p.face));
    const side = p.vx * Math.cos(p.face) - p.vz * Math.sin(p.face),
      grip = p.ground ? 1 : 0.25;
    const aim = gas * (gas < 0 ? 0.45 : 1) * B.v,
      rate = Math.abs(aim) < Math.abs(f) || aim * f < 0 ? 24 : 13;
    f += clamp(aim - f, -rate * dt * grip, rate * dt * grip);
    const steer =
      turn *
      (this.looks ? 2.1 : 3.4) *
      Math.min(1, Math.abs(f) / 4.5) *
      (f < -0.3 ? -1 : 1) *
      (p.ground ? 1 : 0.6) *
      dt;
    p.face += steer;
    if (this.looks) st.yaw += steer;
    const s = side * Math.exp(-dt * 7 * grip);
    p.vx = -Math.sin(p.face) * f + Math.cos(p.face) * s;
    p.vz = -Math.cos(p.face) * f - Math.sin(p.face) * s;
    p.steer = turn;
  }
  #fall(dt, w) {
    const { st, p, B, level: L } = this;
    p.coyote = p.ground ? 0.1 : p.coyote - dt;
    p.ask = w.jump && !p.held ? 0.13 : p.ask - dt;
    const let1 = p.held && !w.jump;
    p.held = w.jump;
    if (p.ask > 0 && p.coyote > 0) {
      p.vy = B.jump;
      p.ground = false;
      p.coyote = p.ask = 0;
      p.up = true;
      this.tell('jump', st);
    }
    if (let1 && p.up && p.vy > 2.5) p.vy *= 0.55;
    if (p.vy <= 0) p.up = false;
    const y0 = st.y;
    if (!p.ground || p.vy > 0) {
      p.vy = Math.max(-30, p.vy - L.g * dt);
      st.y += p.vy * dt;
    }
    if (p.vy > 0)
      for (const b of this.near)
        if (
          b.y0 > y0 + B.h - 0.3 &&
          b.y0 < st.y + B.h &&
          st.x > b.x0 &&
          st.x < b.x1 &&
          st.z > b.z0 &&
          st.z < b.z1
        ) {
          st.y = b.y0 - B.h;
          p.vy = 0;
        }
    const f = this.floor(st.x, st.z, Math.max(y0, st.y), B.r * 0.55);
    if (p.vy <= 0 && (st.y <= f || (p.ground && st.y - f < 0.4))) {
      if (!p.ground) this.tell('land', st, -p.vy);
      st.y = p.ground ? st.y + (f - st.y) * (1 - Math.exp(-dt * 28)) : f;
      if (Math.abs(st.y - f) < 0.02) st.y = f;
      p.vy = 0;
      p.ground = true;
    } else p.ground = false;
    if (L.pads) {
      if (p.ground && f <= Math.max(L.h(st.x, st.z), L.sea ?? -1e9) + 0.05) return this.#lost(true);
      if (p.ground)
        for (const b of this.near)
          if (
            b.pad !== undefined &&
            Math.abs(b.y1 - st.y) < 0.1 &&
            st.x > b.x0 - B.r &&
            st.x < b.x1 + B.r &&
            st.z > b.z0 - B.r &&
            st.z < b.z1 + B.r
          ) {
            this.pad = b.pad;
            const q = L.pads[b.pad];
            this.back = { x: q.x, y: q.y, z: q.z, pad: b.pad };
          }
    }
  }
  #fly(dt, w) {
    const { st, p, B, level: L } = this;
    const [x, z] = this.#way(w),
      k = 1 - Math.exp(-dt * B.grip);
    p.vx += (x * B.v - p.vx) * k;
    p.vz += (z * B.v - p.vz) * k;
    if (Math.hypot(x, z) > 0.1) p.face += wrap(Math.atan2(-x, -z) - p.face) * (1 - Math.exp(-dt * 6));
    const low = this.floor(st.x, st.z, st.y, B.r * 0.6) + 0.7;
    p.ground = false;
    p.flap += dt * (w.jump ? 13 : 5);
    if (L.flatFly) {
      const y = Math.max(low, L.h(st.x, st.z) + 1.3);
      st.y += (y - st.y) * (1 - Math.exp(-dt * 6));
      p.vy = 0;
      return;
    }
    if (w.jump && !p.held) this.tell('flap', st);
    p.held = w.jump;
    p.vy += ((w.jump ? 7 : -4.4) - p.vy) * (1 - Math.exp(-dt * 4.2));
    st.y += p.vy * dt;
    if (st.y < low) {
      st.y += (low - st.y) * (1 - Math.exp(-dt * 12));
      p.vy = Math.max(0, p.vy);
    }
    if (st.y > TOP) {
      st.y = TOP;
      p.vy = Math.min(0, p.vy);
    }
    if (p.vy > 0)
      for (const b of this.near)
        if (
          b.y0 > st.y - p.vy * dt + B.h - 0.3 &&
          b.y0 < st.y + B.h &&
          st.x > b.x0 - B.r * 0.5 &&
          st.x < b.x1 + B.r * 0.5 &&
          st.z > b.z0 - B.r * 0.5 &&
          st.z < b.z1 + B.r * 0.5
        ) {
          st.y = b.y0 - B.h;
          p.vy = 0;
        }
  }
  // Whether anything solid stands between the thrower and there.
  sees(g) {
    const { st, B, level: L } = this,
      y = st.y + B.h * 0.7,
      n = 24;
    for (let i = 1; i < n; i++) {
      const t = i / n,
        X = st.x + (g.x - st.x) * t,
        Y = y + (g.y + 0.6 - y) * t,
        Z = st.z + (g.z - st.z) * t;
      if (
        Y < L.h(X, Z) ||
        L.boxes.some(b => X > b.x0 && X < b.x1 && Y > b.y0 && Y < b.y1 && Z > b.z0 && Z < b.z1)
      )
        return false;
    }
    return true;
  }
  // Thrown the way you look or face, and a little towards whatever is nearly there.
  #throw() {
    const { st, p, B } = this,
      y = st.y + B.h * 0.7,
      a = this.looks ? st.yaw : p.face,
      up = this.mix.view === 'first' ? st.pitch : 0;
    let d = [-Math.sin(a) * Math.cos(up), Math.sin(up), -Math.cos(a) * Math.cos(up)],
      best = this.looks ? 0.9 : -2,
      near = null;
    p.cool = 0.28;
    let score = -9;
    for (const f of this.foes) {
      if (f.hp <= 0) continue;
      const v = [f.x - st.x, f.y + 0.6 - y, f.z - st.z],
        l = Math.hypot(...v);
      if (l > 34) continue;
      const c = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / l,
        q = c - l / 40;
      if ((c > best || l < 2.6) && q > score && this.sees(f)) {
        score = q;
        near = v.map((n, i) => n / l);
      }
    }
    if (near) {
      d = near;
      if (!this.looks && !this.car) p.face = Math.atan2(-d[0], -d[2]);
    }
    const V = 30;
    this.shots.push({
      x: st.x + d[0] * 0.1,
      y,
      z: this.level.side ? 0 : st.z + d[2] * 0.1,
      vx: d[0] * V,
      vy: d[1] * V,
      vz: d[2] * V,
      t: 1.3,
      mine: true,
    });
    this.tell('throw', st);
  }
  #shots(dt) {
    const { st, B } = this;
    for (const s of this.shots) {
      s.t -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.y < this.level.h(s.x, s.z)) s.t = 0;
      for (const b of this.level.boxes)
        if (s.x > b.x0 && s.x < b.x1 && s.y > b.y0 && s.y < b.y1 && s.z > b.z0 && s.z < b.z1) s.t = 0;
      if (s.mine) {
        for (const f of this.foes)
          if (f.hp > 0 && Math.hypot(f.x - s.x, f.y + 0.6 - s.y, f.z - s.z) < 1.15) {
            s.t = 0;
            this.#strike(f, s.vx, s.vz);
            break;
          }
      } else if (Math.hypot(st.x - s.x, st.y + B.h / 2 - s.y, st.z - s.z) < B.r + 0.45) {
        s.t = 0;
        this.#hurt(s.vx, s.vz);
      }
    }
    this.shots = this.shots.filter(s => s.t > 0);
  }
  #strike(f, x, z, all) {
    f.hp -= all ? 9 : 1;
    f.hit = 0.25;
    this.tell(f.hp > 0 ? 'strike' : 'beat', f);
    if (f.hp <= 0) {
      f.gone = 0.001;
      if (this.hearts < this.level.hearts && (this.mix.hard !== 'hard' || this.done.foes % 2 === 0)) {
        this.hearts++;
        this.tell('heart', this.st);
      }
    }
  }
  #foes(dt) {
    const { st, p, B, level: L } = this,
      hard = { easy: 0, medium: 1, hard: 2 }[this.mix.hard];
    for (const f of this.foes) {
      f.t += dt;
      f.hit = Math.max(0, f.hit - dt);
      if (f.hp <= 0) {
        f.gone += dt;
        continue;
      }
      const dx = st.x - f.x,
        dz = st.z - f.z,
        d = Math.hypot(dx, dz),
        H = f.home,
        inside = st.x > H.x0 - 7 && st.x < H.x1 + 7 && st.z > H.z0 - 7 && st.z < H.z1 + 7,
        v = (f.kind === 'float' ? 1.7 : 2.5) + 0.7 * hard;
      let tx, tz;
      if (inside && d < 22) {
        const keep = f.kind === 'float' && d < 7 ? -0.7 : 1;
        tx = (dx / (d || 1)) * keep;
        tz = (dz / (d || 1)) * keep;
      } else {
        tx = clamp(f.x0 + Math.sin(f.t * 0.5) * 3 - f.x, -1, 1) * 0.5;
        tz = L.side ? 0 : clamp(f.z0 + Math.cos(f.t * 0.43) * 3 - f.z, -1, 1) * 0.5;
      }
      const x = clamp(f.x + tx * v * dt, H.x0, H.x1),
        z = L.side ? 0 : clamp(f.z + tz * v * dt, H.z0, H.z1),
        blocked =
          !L.pads &&
          L.boxes.some(
            b =>
              x > b.x0 - 0.5 &&
              x < b.x1 + 0.5 &&
              z > b.z0 - 0.5 &&
              z < b.z1 + 0.5 &&
              b.y1 > f.y + 0.3 &&
              b.y0 < f.y + 1,
          );
      if (!blocked) {
        f.x = x;
        f.z = z;
      } else if (!L.side) {
        const t = f.x;
        f.x = clamp(f.x + tz * v * dt, H.x0, H.x1);
        f.z = clamp(f.z - tx * v * dt, H.z0, H.z1);
        if (
          L.boxes.some(
            b =>
              f.x > b.x0 - 0.45 &&
              f.x < b.x1 + 0.45 &&
              f.z > b.z0 - 0.45 &&
              f.z < b.z1 + 0.45 &&
              b.y1 > f.y + 0.3 &&
              b.y0 < f.y + 1,
          )
        ) {
          f.x = t;
          f.z += tx * v * dt;
        }
      }
      if (Math.hypot(tx, tz) > 0.05) f.face += wrap(Math.atan2(-dx, -dz) - f.face) * (1 - Math.exp(-dt * 5));
      const g = L.pads ? f.y0 : L.h(f.x, f.z);
      if (f.kind === 'float') {
        const y =
          this.wings && !L.flatFly ? clamp(inside ? st.y : f.y0, g + 0.8, TOP) : g + (L.flatFly ? 1 : 1.1);
        f.y += (y + Math.sin(f.t * 2) * 0.2 - f.y) * (1 - Math.exp(-dt * 1.6));
        f.cool -= dt * (inside ? 1 : 0);
        if (f.cool <= 0 && d < 20) {
          f.cool = [3.4, 2.9, 2.4][hard];
          const Y = st.y + B.h / 2 - f.y - 0.6,
            l = Math.hypot(dx, Y, dz) || 1,
            V = 7 + hard;
          this.shots.push({
            x: f.x,
            y: f.y + 0.6,
            z: f.z,
            vx: (dx / l) * V,
            vy: (Y / l) * V,
            vz: (dz / l) * V,
            t: 3,
            mine: false,
          });
          this.tell('spit', f);
        }
      } else f.y = L.side && !L.pads ? this.level.h(f.x, 0) : g;
      if (d < B.r + 0.6 && st.y < f.y + 1.15 && st.y + B.h > f.y) {
        if (!this.wings && p.vy < -1 && st.y > f.y + 0.45) {
          p.vy = 7;
          p.ground = false;
          this.#strike(f, 0, 0, true);
        } else if (this.car && p.speed > 7) {
          this.#strike(f, p.vx, p.vz, true);
        } else this.#hurt(dx, dz);
      }
    }
  }
  #hurt(x, z) {
    const { p, st } = this;
    if (p.hurt > 0 || this.over) return;
    p.hurt = 1.3;
    const l = Math.hypot(x, z) || 1;
    if (!this.level.pads) {
      p.vx += (x / l) * 6;
      p.vz += (z / l) * 6;
    }
    this.hearts--;
    this.tell('hurt', st);
    if (this.hearts <= 0) this.#end('beaten');
  }
  #lost() {
    const { st, p, back: b, level: L } = this;
    this.tell('fall', st);
    if (L.fallHurts) {
      this.hearts--;
      if (this.hearts <= 0) return this.#end('beaten');
    }
    Object.assign(st, { x: b.x, y: b.y + 0.02, z: b.z });
    Object.assign(p, { vx: 0, vy: 0, vz: 0, ground: true, hurt: 1.2 });
    this.tell('back', st);
  }
  #things() {
    const { st, B, level: L } = this,
      my = st.y + B.h / 2,
      reach = B.r + 0.75;
    for (const g of this.gems)
      if (!g.got && Math.hypot(g.x - st.x, g.z - st.z) < reach && Math.abs(g.y - my) < B.h / 2 + 0.75) {
        g.got = true;
        this.tell('gem', g, this.done.gems);
      }
    for (const s of this.stones) {
      const on =
        Math.hypot(s.x - st.x, s.z - st.z) < s.r + (this.wings ? 0.4 : 0) &&
        (this.wings ? Math.abs(s.y - my) < 1.9 : st.y - s.y < 0.5 && st.y - s.y > -0.6);
      if (on && !s.on && !s.lit) {
        if (s.n === this.lit) {
          s.lit = true;
          this.lit++;
          this.tell('stone', s, s.n);
        } else {
          if (!L.side) {
            this.lit = 0;
            for (const q of this.stones) q.lit = false;
          }
          this.tell('wrong', s);
        }
      }
      s.on = on;
    }
    for (const m of this.marks) {
      const on = Math.hypot(m.x - st.x, m.z - st.z) < 3.2 * B.size;
      if (on && !m.on) this.tell('chime', m);
      m.on = on;
    }
    const a = L.arches[this.arch];
    if (a && Math.hypot(a.x - st.x, a.z - st.z) < a.half) {
      this.arch++;
      this.tell('arch', a, this.arch);
    }
    if (!L.open) {
      const f = L.finish,
        there = Math.hypot(f.x - st.x, f.z - st.z) < 1.6 + B.r && (this.wings || Math.abs(st.y - f.y) < 3);
      if (there && this.open) this.#end('won');
      else if (there && !this.there) this.tell('shut', f);
      this.there = there;
    }
  }
  #end(how) {
    this.over = how;
    this.tell(how, this.st);
  }
}
