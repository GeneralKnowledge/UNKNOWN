// Animals on four legs that mind their own business: deer that graze, look up and are gone; wolves that keep level with a walker
// after dark and never come closer, unless a game lets them (`hunt`). Each is a body, a head on a neck and four legs, drawn all together.
import * as THREE from './vendor/three.module.min.js';
import { all, skin, capsule as cap, egg } from './forms.js';
import { hash } from './random.js';
import { homeV, homeF } from './glsl-folk.js';

const wrap = a => a - 6.2831853 * Math.round(a / 6.2831853),
  DYE = 10,
  COATS = [0x45301d, 0x8d7a5c, 0x3b3a38, 0x6f6a5f]; // a deer's back and belly, a wolf's
// tall: height at the hip; long: half the body. The head hangs from `neck`, the legs from hip and shoulder.
const KINDS = {
  deer: {
    tall: 0.98,
    long: 0.5,
    wide: 0.2,
    coat: DYE,
    under: DYE + 1,
    neck: [0, 1.12, -0.52],
    up: 0.1,
    down: 1.75,
    walk: 0.9,
    run: 9.5,
    legs: [0.15, 0.42, 0.44],
    head: k => [
      cap([0, 0, 0.02], [0, 0.5, -0.2], 0.12, 0.075),
      cap([0, 0.52, -0.2], [0, 0.42, -0.5], 0.085, 0.045),
      cap([-0.05, 0.58, -0.17], [-0.17, 0.66, -0.12], 0.03, 0.02),
      cap([0.05, 0.58, -0.17], [0.17, 0.66, -0.12], 0.03, 0.02),
      ...(k
        ? [-1, 1].flatMap(s => [
            cap([s * 0.04, 0.6, -0.2], [s * 0.2, 0.86, -0.06], 0.02, 0.016),
            cap([s * 0.2, 0.86, -0.06], [s * 0.26, 1.14, -0.2], 0.018, 0.012),
            cap([s * 0.12, 0.74, -0.12], [s * 0.15, 0.86, -0.3], 0.016, 0.01),
            cap([s * 0.21, 0.9, -0.07], [s * 0.36, 1.06, -0.02], 0.016, 0.01),
            cap([s * 0.23, 1.0, -0.13], [s * 0.15, 1.16, -0.1], 0.014, 0.01),
          ])
        : []),
    ],
    tail: [cap([0, 1.12, 0.56], [0, 0.98, 0.64], 0.05, 0.03)],
  },
  wolf: {
    tall: 0.66,
    long: 0.42,
    wide: 0.15,
    coat: DYE + 2,
    under: DYE + 3,
    neck: [0, 0.74, -0.44],
    up: 0.75,
    down: 1.2,
    walk: 1.3,
    run: 8,
    legs: [0.11, 0.36, 0.34],
    head: () => [
      cap([0, 0, 0.05], [0, 0.26, -0.12], 0.13, 0.1),
      egg([0, 0.29, -0.17], [0.1, 0.09, 0.12]),
      cap([0, 0.27, -0.24], [0, 0.23, -0.4], 0.055, 0.034),
      cap([-0.05, 0.36, -0.12], [-0.075, 0.46, -0.1], 0.032, 0.01),
      cap([0.05, 0.36, -0.12], [0.075, 0.46, -0.1], 0.032, 0.01),
    ],
    tail: [cap([0, 0.7, 0.46], [0, 0.42, 0.72], 0.06, 0.035)],
  },
};
export class Beasts {
  // land: { h(x, z), trunks(x, z, r): [{ x, z }], dark(): 0..1 how dark it is, home(i, j): whether a herd lives in that square of 420 m, or where: { x, z } }
  // hunt, for a game where wolves are to be feared and deer can be hunted: { fire(x, z): how far the nearest fire is, bite(b, n), brave: 0..1 how
  // quickly they dare, smell(): whether the walker carries meat }. Then struck() hits what is near, and `dead` holds what lies there, with `meat` on it.
  hunt = null;
  dead = [];
  constructor(stage, homes, land) {
    const coats = Array.from({ length: 16 }, (_, i) => new THREE.Color(COATS[i % 4])),
      mat = stage.mat(homeV, homeF, { ...homes.U, uFolk: { value: coats } }, { defines: { FOLKS: 16 } });
    this.stage = stage;
    this.land = land;
    this.herds = new Map();
    this.pack = null;
    this.packIn = 40;
    this.at = { x: 0, y: 0, z: 0 };
    this.sets = {};
    for (const [name, K] of Object.entries(KINDS)) {
      const { tall: h, long: l, wide: w } = K,
        coat = ([, y], n) => ({ mat: n[1] < -0.55 ? K.under : K.coat, u: 0.3, v: y }),
        geo = (parts, cell) =>
          all(skin({ parts, cell, melt: 0.09, most: 0.02, mark: coat, seed: 0.4 })).geometry;
      const body = geo(
          [
            egg([0, h + 0.1, -l * 0.62], [w * 1.08, 0.25 * h + 0.03, l * 0.55]),
            egg([0, h + 0.1, 0], [w, 0.23 * h, l * 0.9]),
            egg([0, h + 0.12, l * 0.7], [w * 1.05, 0.24 * h, l * 0.5]),
            ...K.tail,
          ],
          0.055,
        ),
        leg = geo(
          [
            cap([0, 0.05, 0], [0, -h * 0.42, 0.03], 0.085 * h + 0.01, 0.045 * h),
            cap([0, -h * 0.42, 0.03], [0, -h * 0.93, -0.02], 0.036 * h + 0.004, 0.028 * h),
            cap([0, -h * 0.93, -0.02], [0, -h * 0.98, -0.06], 0.036 * h, 0.03 * h),
          ],
          0.035,
        );
      const set = (g, n) => {
        const m = new THREE.InstancedMesh(g, mat, n);
        m.count = 0;
        m.visible = false;
        m.frustumCulled = false;
        m.renderOrder = 1;
        stage.put(m, this.at);
        return m;
      };
      this.sets[name] = {
        K,
        body: set(body, 24),
        leg: set(leg, 96),
        heads: [
          set(geo(K.head(false), 0.032), 24),
          name === 'deer' ? set(geo(K.head(true), 0.024), 8) : null,
        ],
      };
    }
    this.m = new THREE.Matrix4();
    this.b = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler(0, 0, 0, 'YXZ');
    this.p = new THREE.Vector3();
    this.s = new THREE.Vector3(1, 1, 1);
  }
  #beast(kind, x, z, k) {
    return {
      kind,
      x,
      z,
      y: this.land.h(x, z),
      yaw: k * 6.28,
      v: 0,
      step: k * 9,
      low: 0.5,
      size: 0.86 + 0.24 * k,
      stag: kind === 'deer' && k > 0.8,
      goal: null,
      wait: 6 * k,
      seed: k,
      bank: 0,
    };
  }
  // who: the walker { x, z }, and how fast it goes.
  update(dt, who, speed) {
    const { land, herds } = this,
      C = 420,
      ci = Math.floor(who.x / C),
      cj = Math.floor(who.z / C);
    dt = Math.min(dt, 0.1);
    if (this.ci !== ci || this.cj !== cj) {
      this.ci = ci;
      this.cj = cj;
      for (let i = ci - 1; i <= ci + 1; i++)
        for (let j = cj - 1; j <= cj + 1; j++) {
          const k = i + ',' + j;
          if (herds.has(k)) continue;
          const l = land.home(i, j);
          if (!l) continue;
          const x = l.x ?? (i + 0.2 + 0.6 * hash(i, j, 921)) * C,
            z = l.z ?? (j + 0.2 + 0.6 * hash(i, j, 922)) * C,
            n = 3 + Math.floor(5 * hash(i, j, 923));
          herds.set(k, {
            i,
            j,
            x,
            z,
            mood: 'graze',
            t: 0,
            list: Array.from({ length: n }, (_, q) =>
              this.#beast(
                'deer',
                x + 14 * (hash(q, i, 924 + j) - 0.5),
                z + 14 * (hash(q, j, 925 + i) - 0.5),
                hash(q, i * 31 + j, 926),
              ),
            ),
          });
        }
      for (const [k, h] of herds) if (Math.abs(h.i - ci) > 2 || Math.abs(h.j - cj) > 2) herds.delete(k);
    }
    const out = [];
    for (const h of herds.values()) {
      let near = 1e9;
      for (const b of h.list) near = Math.min(near, Math.hypot(b.x - who.x, b.z - who.z));
      h.near = near;
      if (near > 330) continue;
      h.t -= dt;
      if (h.mood === 'graze' && near < (speed > 3 ? 62 : speed > 0.5 ? 44 : 20)) {
        h.mood = 'look';
        h.t = 1.4 + 2.2 * Math.random();
      } else if (h.mood === 'look' && ((h.t < 0 && near < 40) || near < 15)) {
        h.mood = 'flee';
        h.t = 7;
        h.way = Math.atan2(who.x - h.list[0].x, who.z - h.list[0].z) + (Math.random() - 0.5) * 0.9;
      } else if (h.mood === 'look' && h.t < -5) h.mood = 'graze';
      else if (h.mood === 'flee' && h.t < 0 && near > 95) {
        h.mood = 'graze';
        h.x = h.list[0].x;
        h.z = h.list[0].z;
        for (const b of h.list) b.goal = null;
      }
      for (const b of h.list) {
        const K = KINDS.deer;
        let v = 0,
          to = b.yaw,
          low = 1;
        if (h.mood === 'flee') {
          v = K.run * (0.85 + 0.3 * b.seed);
          to = h.way + (b.seed - 0.5) * 0.7;
          low = 0;
        } else if (h.mood === 'look') {
          low = 0;
          to = b.yaw + Math.max(-1, Math.min(1, wrap(Math.atan2(b.x - who.x, b.z - who.z) - b.yaw))) * 0.3;
        } else {
          if ((b.wait -= dt) < 0) {
            b.goal = b.goal ? null : [h.x + 22 * (Math.random() - 0.5), h.z + 22 * (Math.random() - 0.5)];
            b.wait = b.goal ? 9 : 5 + 14 * Math.random();
          }
          if (b.goal) {
            const dx = b.x - b.goal[0],
              dz = b.z - b.goal[1];
            if (Math.hypot(dx, dz) > 1) {
              v = K.walk;
              to = Math.atan2(dx, dz);
              low = 0.75;
            } else {
              b.goal = null;
              b.wait = 8;
            }
          }
        }
        this.#move(b, dt, v, to, low);
        if (near < 260) out.push(b);
      }
    }
    this.#wolves(dt, who, out);
    for (const b of this.dead) {
      b.gone += dt;
      b.fall = Math.min(1, (b.fall ?? 0) + dt * 2.6);
      if (Math.hypot(b.x - who.x, b.z - who.z) < 260) out.push(b);
    }
    if (this.dead.length && (this.dead[0].gone > 900 || this.dead.length > 8)) this.dead.shift();
    this.#draw(out);
    this.shown = out;
  }
  // Three or four of them, after dark, some way off to one side. They stop when one stops, and look.
  #wolves(dt, who, out) {
    const dark = this.land.dark();
    if (!this.pack) {
      if (dark > 0.7 && (this.packIn -= dt) < 0) {
        const a = Math.random() * 6.283;
        this.pack = {
          side: Math.random() < 0.5 ? 1 : -1,
          list: Array.from({ length: 3 + Math.floor(2 * Math.random()) }, (_, i) =>
            this.#beast(
              'wolf',
              who.x + Math.sin(a) * (85 + 5 * i),
              who.z + Math.cos(a) * (85 + 5 * i),
              Math.random(),
            ),
          ),
        };
      }
      return;
    }
    if (this.hunt && this.#stalk(dt, who, out, dark)) return;
    let gone = true;
    this.pack.list.forEach((b, i) => {
      const dx = b.x - who.x,
        dz = b.z - who.z,
        d = Math.hypot(dx, dz) || 1,
        a = Math.atan2(dx, dz),
        want = dark > 0.5 ? 36 + 9 * i : 400,
        face = Math.atan2(dx, dz);
      let v = 0,
        to = face;
      if (d < want - 7) {
        to = face + Math.PI + 0.4;
        v = d < want - 16 ? 6.5 : 2.2;
      } else if (d > want + 9) {
        to = face;
        v = d > want + 25 ? 5.5 : 1.8;
      } else if ((b.wait -= dt) < 0) {
        b.wait = 5 + 9 * Math.random();
        b.stroll = !b.stroll;
      }
      if (!v && b.stroll) {
        to = a + this.pack.side * 1.57;
        v = 1.3;
      }
      this.#move(b, dt, v, to, v ? 0.35 : 0);
      if (d < 260) gone = false;
      out.push(b);
    });
    if (gone) {
      this.pack = null;
      this.packIn = 120 + 200 * Math.random();
    }
  }
  // They come closer ring by ring, as long as nothing burns near by; then one at a time they run in, bite and turn away. Once half are dead the rest are gone.
  #stalk(dt, who, out, dark) {
    const { hunt, pack } = this,
      fire = hunt.fire(who.x, who.z),
      safe = fire < 13 || dark < 0.5 || hunt.off?.(),
      beaten = pack.lost > 0 && pack.list.length <= Math.max(1, pack.lost);
    pack.dare = Math.max(
      0,
      Math.min(
        1,
        (pack.dare ?? 0) +
          dt * (safe ? -0.12 : beaten ? -1 : (hunt.brave ?? 0.02) * (hunt.smell?.() ? 2 : 1)),
      ),
    );
    this.near = 1e9;
    if (!pack.dare && !pack.run) {
      this.closing = false;
      return false;
    }
    this.closing = pack.dare > 0.25;
    if (beaten) pack.run = (pack.run ?? 0) + dt;
    pack.t = (pack.t ?? 3) - dt;
    const ring = 34 - 25 * Math.min(1, pack.dare * 1.3),
      go = pack.dare > 0.75 && pack.t < 0 && !pack.list.some(b => b.rush);
    if (go) {
      const b = pack.list.reduce((a, q) =>
        Math.hypot(q.x - who.x, q.z - who.z) < Math.hypot(a.x - who.x, a.z - who.z) ? q : a,
      );
      b.rush = 3.2;
      pack.t = 1.6 + 2.2 * Math.random();
      this.onRush?.(b);
    }
    let all = true;
    pack.list.forEach((b, i) => {
      const dx = b.x - who.x,
        dz = b.z - who.z,
        d = Math.hypot(dx, dz) || 1,
        face = Math.atan2(dx, dz);
      this.near = Math.min(this.near, d);
      let v = 0,
        to = face;
      if (beaten || pack.run) {
        to = face + Math.PI;
        v = 8;
      } else if (b.rush > 0) {
        b.rush -= dt;
        v = 8.6;
        if (d < 1.5) {
          b.rush = 0;
          b.off = 2.4;
          if (!safe) hunt.bite(b, 0.11 + 0.06 * Math.random());
        }
        if (safe) b.rush = 0;
      } else if (b.off > 0) {
        b.off -= dt;
        to = face + Math.PI - 0.7 * pack.side;
        v = 6;
      } else {
        const want = safe ? Math.max(32 - fire * 0.5, 24) + 4 * i : ring + 2.5 * i,
          e = d - want;
        to = face + pack.side * (1.57 - Math.max(-1, Math.min(1, e / 6)) * 1.3);
        v = Math.abs(e) > 14 ? 6 : 2.1;
      }
      this.#move(b, dt, v, to, v > 5 ? 0.3 : 0.45);
      if (d < 200) all = false;
      out.push(b);
    });
    if (all) {
      this.pack = null;
      this.packIn = 200 + 260 * Math.random();
      this.closing = false;
    }
    return true;
  }
  // A blow at whatever stands in front, or an arrow's worth of luck: returns the beast that was hit, or null.
  struck(st, yaw, reach, hurt) {
    if (!this.hunt) return null;
    let who = null,
      best = reach + 0.5;
    for (const b of this.shown ?? []) {
      if (b.fall) continue;
      const dx = b.x - st.x,
        dz = b.z - st.z,
        d = Math.hypot(dx, dz),
        a = Math.abs(wrap(Math.atan2(-dx, -dz) - yaw));
      if (d < best && (a < 0.95 || d < 1)) {
        best = d;
        who = b;
      }
    }
    if (!who) return null;
    who.hp = (who.hp ?? (who.kind === 'wolf' ? 0.7 : 0.5)) - hurt;
    who.rush = 0;
    who.off = 1.8;
    if (who.hp > 0) return who;
    this.kill(who);
    return who;
  }
  kill(b) {
    for (const h of this.herds.values()) {
      const i = h.list.indexOf(b);
      if (i >= 0) {
        h.list.splice(i, 1);
        h.mood = 'flee';
        h.t = 8;
        h.way = Math.random() * 6.283;
      }
    }
    const l = this.pack?.list,
      i = l?.indexOf(b) ?? -1;
    if (i >= 0) {
      l.splice(i, 1);
      this.pack.lost = (this.pack.lost ?? 0) + 1;
      if (!l.length) {
        this.pack = null;
        this.packIn = 400;
        this.closing = false;
      }
    }
    b.fall = 0.01;
    b.gone = 0;
    b.v = 0;
    b.meat = b.kind === 'deer' ? 5 : 1;
    this.dead.push(b);
  }
  #move(b, dt, v, to, low) {
    const { land } = this;
    if (v > 0.1) {
      if ((b.see = (b.see ?? 0) - dt) < 0) {
        b.see = 0.15;
        let turn = 0;
        for (const t of land.trunks(
          b.x - Math.sin(b.yaw) * 3,
          b.z - Math.cos(b.yaw) * 3,
          v > 3 ? 4.5 : 1.8,
        )) {
          const a = wrap(Math.atan2(b.x - t.x, b.z - t.z) - b.yaw);
          if (Math.abs(a) < 1.3) turn -= Math.sign(a || 1) * (1.3 - Math.abs(a)) * 0.9;
        }
        b.turn = Math.max(-1.2, Math.min(1.2, turn));
      }
      to += b.turn ?? 0;
    }
    const off = wrap(to - b.yaw);
    b.yaw += off * (1 - Math.exp(-dt * (v > 3 ? 4 : 2)));
    b.bank += ((v > 3 ? -off * 0.25 : 0) - b.bank) * (1 - Math.exp(-dt * 4));
    b.v += (v - b.v) * (1 - Math.exp(-dt * (v > b.v ? 2.6 : 2)));
    b.x -= Math.sin(b.yaw) * b.v * dt;
    b.z -= Math.cos(b.yaw) * b.v * dt;
    b.y += (land.h(b.x, b.z) - b.y) * (1 - Math.exp(-dt * 14));
    b.low += (low - b.low) * (1 - Math.exp(-dt * (low < b.low ? 5 : 1.6)));
    b.step += dt * (b.v < 3 ? b.v * 4.2 : 11 + b.v * 0.4);
  }
  #draw(list) {
    const { at, m, b: B, q, e, p, s } = this,
      n = {};
    at.x = Math.round(this.stage.eye.x);
    at.y = Math.round(this.stage.eye.y);
    at.z = Math.round(this.stage.eye.z);
    for (const k in this.sets) n[k] = [0, 0, 0];
    for (const o of list) {
      const S = this.sets[o.kind],
        { K } = S,
        c = n[o.kind];
      if (c[0] >= 24) continue;
      const run = Math.min(1, Math.max(0, (o.v - 2.6) / 3)),
        t = o.step,
        g = 0.6,
        sl = Math.atan2(
          this.land.h(o.x - Math.sin(o.yaw) * g, o.z - Math.cos(o.yaw) * g) -
            this.land.h(o.x + Math.sin(o.yaw) * g, o.z + Math.cos(o.yaw) * g),
          2 * g,
        ),
        hop = run * Math.max(0, Math.sin(t)) * 0.32;
      if (o.fall)
        B.compose(
          p.set(o.x - at.x, o.y - at.y + K.wide * o.size * o.fall * 0.9, o.z - at.z),
          q.setFromEuler(e.set(sl, o.yaw, 1.5 * o.fall)),
          s.setScalar(o.size),
        );
      else
        B.compose(
          p.set(o.x - at.x, o.y - at.y + hop, o.z - at.z),
          q.setFromEuler(e.set(sl * 0.9 + run * 0.16 * Math.cos(t), o.yaw, o.bank)),
          s.setScalar(o.size),
        );
      S.body.setMatrixAt(c[0]++, B);
      const antlers = o.stag && S.heads[1] && c[2] < 8,
        H = S.heads[+antlers],
        nod =
          K.up +
          (K.down - K.up) * o.low +
          (o.low > 0.6 ? 0.05 * Math.sin(t * 0.6 + performance.now() / 260 + o.seed * 9) : 0) +
          run * 0.35;
      m.compose(p.set(...K.neck), q.setFromEuler(e.set(-nod, 0, 0)), s.setScalar(1));
      m.premultiply(B);
      H.setMatrixAt(antlers ? c[2]++ : c[1]++, m);
      const [w, f, r] = K.legs,
        amp = Math.min(0.55, o.v * 0.3) * (1 - run) + run * 0.85;
      for (let i = 0; i < 4; i++) {
        const front = i < 2,
          side = i % 2 ? 1 : -1,
          ph = run ? (front ? 0 : 2.5) + side * 0.25 : front === side > 0 ? 0 : Math.PI;
        m.compose(
          p.set(side * w, K.tall, front ? -f : r),
          q.setFromEuler(e.set(amp * Math.sin(t + ph), 0, 0)),
          s.setScalar(1),
        );
        m.premultiply(B);
        S.leg.setMatrixAt((c[0] - 1) * 4 + i, m);
      }
    }
    for (const k in this.sets) {
      const S = this.sets[k],
        c = n[k];
      for (const [M, v] of [
        [S.body, c[0]],
        [S.leg, c[0] * 4],
        [S.heads[0], c[1]],
        [S.heads[1], c[2]],
      ])
        if (M) {
          M.count = v;
          M.visible = v > 0;
          if (v) M.instanceMatrix.needsUpdate = true;
        }
    }
  }
}
