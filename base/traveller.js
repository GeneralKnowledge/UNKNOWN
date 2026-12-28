// The one who walks, as a figure: seen from behind in third person, and only as a shadow in first.
// Unless a game has recorded movement (`stage.moves`, see moves.js), nothing is a recorded animation; and even then the feet are not. They land where the ground is and stay there until they lift,
// the legs reach for them, the rest of the body answers, and the cloak is cloth.
// Heading: yaw 0 looks along -z. Forward is (-sin, -cos), right is (cos, -sin), as for the eye.
import * as THREE from 'base/vendor/three.module.min.js';
import * as SH from './glsl.js';
import { smooth, lerp } from './random.js';
import { PARTS, LANDS } from './moves.js';

const CLOAK = 0,
  TUNIC = 1,
  WRAP = 2,
  LEATHER = 3,
  SKIN = 4;
const THIGH = 0.45,
  SHIN = 0.45,
  ANKLE = 0.085,
  HIP = 0.925,
  SEG = 12;
const W = 15,
  H = 11,
  LAPS = 5; // the cloak: threads across, threads down, how often it is put right each step
const UPPER = [5, 6, 7, 8, 9, 10, 11, 12],
  UP = [0, 0, 0, 0, 0, 1, 1, 1, 1, 0.6, 1, 1, 1, 0, 0],
  ARM = [0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0]; // parts of moves.js
const wrap = a => a - 6.2831853 * Math.round(a / 6.2831853);
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = a => {
    const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
// Where a knee or an elbow goes: a to c with bones l1 and l2, bending towards pole. Returns [joint, end].
export function bend(a, c, l1, l2, pole) {
  let v = sub(c, a),
    d = Math.hypot(...v);
  const far = (l1 + l2) * 0.998;
  if (d > far) {
    c = add(a, v, far / d);
    v = sub(c, a);
    d = far;
  }
  const u = unit(v),
    k = (l1 * l1 - l2 * l2 + d * d) / (2 * d || 1),
    h = Math.sqrt(Math.max(0, l1 * l1 - k * k)),
    p = unit(add(pole, u, -dot(pole, u)));
  return [add(add(a, u, k), p, h), c];
}

// A circle in so many parts: cosine and sine, one after the other.
const rounds = {},
  round = seg =>
    (rounds[seg] ??= Float64Array.from({ length: (seg + 1) * 2 }, (_, i) =>
      (i % 2 ? Math.sin : Math.cos)(((i >> 1) / seg) * 6.2831853),
    ));

// The skin and the cloth are worked out afresh every frame, a few thousand sums each: those loops use plain
// numbers and flat lists, because small arrays and Math.hypot there cost half of a whole frame's work.
export class Traveller {
  // cloth: the cloak's colour; dust: what the ground leaves on its hem
  constructor(stage, { cloth = [0.235, 0.105, 0.07], dust = [0.55, 0.39, 0.24] } = {}) {
    this.stage = stage;
    this.moves = stage.moves;
    this.yaw = 0;
    this.lean = 0;
    this.tilt = 0;
    this.go = 0;
    this.fast = 0;
    this.pel = HIP;
    this.air = 0;
    this.gaze = 0;
    this.clock = 0;
    this.feet = [-1, 1].map(s => ({
      s,
      at: [0, 0, 0],
      from: [0, 0, 0],
      plant: [0, 0, 0],
      p: s < 0 ? 0 : 0.5,
      step: 1,
      up: 0,
      tip: 0,
      rise: 0,
    }));
    this.sway = [0, 0];
    this.uShade = { value: 1 };
    this.n = 0;
    this.fixed = { f: [], m: [], ix: [] };
    this.building = true;
    this.P = new Float32Array(12000);
    this.N = new Float32Array(12000);
    const c = (this.cloth = {
      x: new Float64Array(W * H * 3),
      o: new Float64Array(W * H * 3),
      pin: [],
      links: [],
    });
    this.home = { x: 0, y: 0, z: 0 };
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const k = j * W + i,
          L = (a, b, s) =>
            c.links.push([k, b * W + a, Math.hypot(...sub(this.#cone(i, j), this.#cone(a, b))), s]);
        if (i + 1 < W) L(i + 1, j, 1);
        if (j + 1 < H) L(i, j + 1, 1);
        if (i + 1 < W && j + 1 < H) L(i + 1, j + 1, 0.35);
        if (i > 0 && j + 1 < H) L(i - 1, j + 1, 0.35);
        if (j + 2 < H) L(i, j + 2, 0.12);
        if (i + 2 < W) L(i + 2, j, 0.12);
      }
    const free = k => (k < 2 * W ? 0 : 1),
      L = c.links.filter(l => free(l[0]) + free(l[1]));
    c.ends = Int32Array.from(L.flatMap(l => [l[0] * 3, l[1] * 3]));
    c.hold = Float64Array.from(
      L.flatMap(([a, b, long, w]) => [long, w / (free(a) + free(b)), w < 1 ? 0.4 : 1, free(a), free(b)]),
    );
    delete c.links;
    c.top = Array.from({ length: 2 * W }, (_, k) => this.#cone(k % W, Math.floor(k / W)));
    this.place({ x: 0, y: 0, z: 0 }, 0);
    this.#shape();
    this.building = false;
    const g = (this.g = new THREE.BufferGeometry()),
      F = this.fixed;
    g.setAttribute(
      'position',
      (this.aP = new THREE.BufferAttribute(this.P.slice(0, this.n * 3), 3).setUsage(THREE.DynamicDrawUsage)),
    );
    g.setAttribute(
      'normal',
      (this.aN = new THREE.BufferAttribute(this.N.slice(0, this.n * 3), 3).setUsage(THREE.DynamicDrawUsage)),
    );
    g.setAttribute('aFace', new THREE.BufferAttribute(new Float32Array(F.f), 4));
    g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(F.m), 4));
    g.setIndex(F.ix);
    this.P = this.aP.array;
    this.N = this.aN.array;
    const o = { side: THREE.DoubleSide },
      worn = {
        uShade: this.uShade,
        uCloth: { value: new THREE.Vector3(...cloth) },
        uDust: { value: new THREE.Vector3(...dust) },
      };
    this.outside = stage.mat(SH.builtV, SH.figF, worn, o);
    this.within = stage.mat(SH.builtV, SH.figF, { ...worn, ...stage.deepU }, { ...o, defines: { DEEP: 1 } });
    this.mesh = new THREE.Mesh(g, this.outside);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    const twin = new THREE.Mesh(g, this.within);
    stage.rehearse(twin);
  }
  // Rest shape of the cloak round an upright body, from the feet: thread i of W, row j of H.
  #cone(i, j) {
    const t = i / (W - 1),
      a = (t - 0.5) * 2 * (j ? 2.05 : 2.3),
      q = Math.max(0, j - 1) / (H - 2),
      rx = j ? 0.235 + 0.19 * q : 0.095,
      rz = j ? 0.15 + 0.23 * q : 0.1;
    return [
      Math.sin(a) * rx,
      j ? 1.4 - 1.05 * q - 0.02 * Math.abs(Math.sin(a)) : 1.53,
      Math.cos(a) * rz + (j ? 0.01 : 0.015),
    ];
  }
  // Puts the traveller somewhere, standing, all at once.
  place(p, yaw) {
    this.act = null;
    this.yaw = yaw;
    this.go = this.fast = this.lean = this.tilt = this.air = 0;
    this.pel = HIP;
    this.home = { x: p.x, y: p.y, z: p.z };
    const f = [-Math.sin(yaw), -Math.cos(yaw)],
      r = [Math.cos(yaw), -Math.sin(yaw)];
    this.was = { x: p.x, z: p.z };
    for (const q of this.feet) {
      q.at = [p.x + r[0] * q.s * 0.1 + f[0] * q.s * 0.05, p.y, p.z + r[1] * q.s * 0.1 + f[1] * q.s * 0.05];
      q.plant = [...q.at];
      q.from = [...q.at];
      q.step = 1;
      q.up = q.tip = 0;
      q.swing = false;
    }
    this.#pose(p, 0, 0);
    const { x, o } = this.cloth;
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const c = this.#cone(i, j),
          k = (j * W + i) * 3;
        x[k] = o[k] = p.x + r[0] * c[0] - f[0] * c[2];
        x[k + 1] = o[k + 1] = p.y + c[1];
        x[k + 2] = o[k + 2] = p.z + r[1] * c[0] - f[1] * c[2];
      }
  }
  // A recorded movement, once: a blow, a stagger. lands: in how many seconds a blow should arrive. hold: stay as it ends, until place() or play() again.
  play(name, { lands, hold = false, rate = 1, arms = false } = {}) {
    if (this.moves?.has(name))
      this.act = {
        name,
        t: 0,
        rate: lands && LANDS[name] ? LANDS[name] / lands : rate,
        long: this.moves.long(name),
        hold,
        arms,
      };
  }
  // body: the Walker. under(x, z, y): the height of what a foot would stand on. onPlant(x, z, yaw, side) each time one lands.
  // sit 0..1 kneels; air: off the ground; wind [x, z] in metres a second; slope [dy/dx, dy/dz] underfoot.
  update(dt, p, body, { under, onPlant, sit = 0, air = false, wind = [0, 0], slope = [0, 0], gaze = 0 }) {
    if (Math.hypot(p.x - this.was.x, p.z - this.was.z) > 3 || Math.abs(p.y - this.home.y) > 6)
      this.place(p, this.yaw);
    if (dt <= 0) {
      this.home = { x: p.x, y: p.y, z: p.z };
      return this.#draw();
    }
    this.clock += dt;
    const v = Math.hypot(p.x - this.was.x, p.z - this.was.z) / dt,
      f = [-Math.sin(this.yaw), -Math.cos(this.yaw)],
      r = [Math.cos(this.yaw), -Math.sin(this.yaw)],
      ease = k => 1 - Math.exp(-dt * k);
    this.was = { x: p.x, z: p.z };
    const moving = v > 0.3 && !air && sit < 0.3;
    this.go += ((moving ? 1 : 0) - this.go) * ease(8);
    this.fast += (smooth(2.6, 4.6, v) - this.fast) * ease(5);
    this.air += ((air ? 1 : 0) - this.air) * ease(air ? 7 : 12);
    const push = Math.max(-1.5, Math.min(1.5, (v - (this.v ?? v)) / dt));
    this.v = (this.v ?? v) + (v - (this.v ?? v)) * ease(5);
    const climb = slope[0] * f[0] + slope[1] * f[1];
    this.lean +=
      ((0.045 + 0.17 * this.fast) * this.go +
        0.03 * push * this.go +
        Math.max(-0.1, Math.min(0.34, climb * 0.5)) * (0.35 + 0.65 * this.go) -
        this.lean) *
      ease(4);
    const turning = wrap(this.yaw - (this.lastYaw ?? this.yaw)) / dt;
    this.lastYaw = this.yaw;
    this.tilt += (Math.max(-0.16, Math.min(0.16, turning * v * 0.018)) - this.tilt) * ease(5);
    const stride = body.strideNow || 0.9,
      u = Math.min(1, body.due / stride),
      lead = -body.side,
      cycle = 2 * stride,
      D = lerp(0.62, 0.38, this.fast),
      wide = lerp(0.085, 0.05, this.fast) + 0.05 * sit;
    this.u = u;
    this.lead = lead;
    for (const q of this.feet) {
      const spot = (ahead, side = wide) => {
        const x = p.x + f[0] * ahead + r[0] * q.s * side,
          z = p.z + f[1] * ahead + r[1] * q.s * side;
        return [x, under(x, z, p.y), z];
      };
      let want,
        tip = 0;
      if (this.air > 0.5) {
        want = [
          p.x + r[0] * q.s * 0.13 - f[0] * (0.12 + 0.12 * Math.sin(this.clock * 2.3 + q.s)),
          p.y + 0.08 + 0.05 * q.s,
          p.z + r[1] * q.s * 0.13 - f[1] * (0.12 + 0.12 * Math.sin(this.clock * 2.3 + q.s)),
        ];
        tip = 0.7;
        q.plant = [...want];
        q.step = 1;
        q.swing = true;
      } else if (moving) {
        const was = q.p;
        q.p = q.s === lead ? u / 2 : 0.5 + u / 2;
        q.step = 1;
        if (q.p < D) {
          if (q.swing || was > q.p + 0.3) {
            q.plant = spot(D * cycle * 0.5);
            q.swing = false;
            onPlant?.(q.plant[0], q.plant[2], this.yaw, q.s);
          }
          if (body.slide > 0.1) {
            q.plant[0] += body.vx * dt * body.slide * 0.6;
            q.plant[2] += body.vz * dt * body.slide * 0.6;
            q.plant[1] = under(q.plant[0], q.plant[2], p.y);
          }
          if (Math.hypot(q.plant[0] - p.x, q.plant[2] - p.z) > D * cycle * 0.5 + 0.35)
            q.plant = spot(D * cycle * (0.5 - q.p / D)); // turned about: do not leave a leg behind
          want = q.plant;
          const e = smooth(0.55, 1, q.p / D);
          tip = 0.75 * e - 0.32 * (1 - smooth(0, 0.16, q.p / D)) * (1 - this.fast);
          q.from = [...q.plant];
          q.up = 0.07 * e;
        } else {
          q.swing = true;
          const t = (q.p - D) / (1 - D),
            to = spot((1 - q.p) * cycle + D * cycle * 0.5),
            e = t * t * (3 - 2 * t),
            g = Math.sin(Math.PI * Math.pow(t, 0.72));
          want = mix(q.from, to, e);
          want[1] =
            Math.max(want[1], lerp(q.from[1], to[1], e)) +
            g * lerp(0.075, 0.26, this.fast) +
            0.05 * Math.max(0, climb) * g;
          q.up = 0.07 * (1 - smooth(0, 0.4, t));
          tip = lerp(0.75, -0.3 * (1 - this.fast), smooth(0.05, 0.85, t));
        }
      } else {
        // standing: a foot that is out of place takes one small step
        const to = sit > 0.3 ? spot(-0.27, 0.12) : spot(q.s * 0.045, 0.1),
          other = this.feet[q.s < 0 ? 1 : 0];
        if (q.swing) {
          q.swing = false;
          q.from = [...q.at];
          q.step = 0;
        }
        if (q.step >= 1 && Math.hypot(q.at[0] - to[0], q.at[2] - to[2]) > 0.14 && other.step >= 1) {
          q.step = 0;
          q.from = [...q.at];
        }
        if (q.step < 1) {
          q.step = Math.min(1, q.step + dt / 0.38);
          const e = smooth(0, 1, q.step);
          want = mix(q.from, to, e);
          want[1] += 0.055 * Math.sin(Math.PI * q.step);
          q.plant = [...to];
          if (q.step >= 1 && sit < 0.1) onPlant?.(to[0], to[2], this.yaw, q.s);
        } else want = q.plant;
        q.up *= 1 - ease(10);
        tip = 1.25 * sit;
        if (sit > 0.3) q.up = 0.03;
      }
      const k = ease(34);
      for (let i = 0; i < 3; i++) q.at[i] += (want[i] - q.at[i]) * k;
      q.tip += (tip - q.tip) * ease(22);
      const toe = under(q.at[0] + f[0] * 0.16, q.at[2] + f[1] * 0.16, p.y),
        rise = Math.max(-0.6, Math.min(0.6, Math.atan2(toe - want[1], 0.16)));
      q.rise = (q.rise ?? 0) + ((q.swing ? 0 : rise) - (q.rise ?? 0)) * ease(16);
    }
    this.gaze = (this.gaze ?? 0) + (Math.max(-1, Math.min(1, gaze)) - (this.gaze ?? 0)) * ease(3);
    const ba = [(p.x - this.home.x) / dt, (p.z - this.home.z) / dt];
    for (const i of [0, 1]) this.sway[i] += (ba[i] - this.sway[i]) * ease(6);
    this.fall = (p.y - this.home.y) / dt;
    this.home = { x: p.x, y: p.y, z: p.z };
    this.#pose(p, dt, sit);
    this.#cloak(dt, wind, slope);
    this.#draw();
  }
  // Hips, spine, head and hands from where the feet are.
  #pose(p, dt, sit) {
    const y = this.yaw,
      F = [-Math.sin(y), 0, -Math.cos(y)],
      R = [Math.cos(y), 0, -Math.sin(y)],
      u = this.u ?? 0,
      q = Math.cos(Math.PI * u) * (this.lead ?? 1) * this.go,
      { fast, go } = this,
      breath = Math.sin(this.clock * 1.5) * (1 - go);
    const bob = -Math.cos(6.2832 * (u - lerp(0.1, 0.36, fast))) * lerp(0.02, 0.042, fast) * go;
    let pel = HIP - 0.012 - 0.035 * fast * go + bob - 0.6 * sit + 0.004 * breath;
    for (const g of this.feet)
      if (!g.swing) {
        const dx = g.at[0] - p.x,
          dz = g.at[2] - p.z,
          reach = Math.sqrt(Math.max(0.1, 0.885 ** 2 - Math.min(0.55, dx * dx + dz * dz)));
        pel = Math.min(pel, g.at[1] + ANKLE + g.up + reach - p.y);
      }
    this.pel += (Math.max(0.28, pel) - this.pel) * (dt ? 1 - Math.exp(-dt * 20) : 1);
    const S = (this.J ??= {});
    const lean = this.lean + 0.1 * sit,
      Up = unit(add(add([0, 1, 0], F, Math.tan(lean)), R, this.tilt - 0.03 * q * (1 - fast))),
      hip = (S.hip = add(
        add([p.x, p.y + this.pel, p.z], F, -0.05 * fast - 0.02),
        R,
        0.018 * (this.lead ?? 1) * Math.sin(Math.PI * u) * go * (1 - fast),
      ));
    const spin = (k, a = F, b = R) => {
        const c = Math.cos(k),
          s = Math.sin(k);
        return [
          add(
            a.map(v => v * c),
            b,
            -s,
          ),
          add(
            b.map(v => v * c),
            a,
            s,
          ),
        ];
      },
      [, hr] = spin(0.1 * q),
      [cf, cr] = spin(-(0.1 + 0.1 * fast) * q); // hips turn with the leg, shoulders against it
    S.F = F;
    S.R = R;
    S.Uh = Up;
    S.hand = null;
    S.hr = hr;
    S.cr = cr;
    S.cf = cf;
    S.Up = Up;
    S.waist = add(hip, Up, 0.16);
    S.chest = add(add(hip, Up, 0.36), F, 0.012 * breath + 0.02 * fast);
    S.neck = add(add(hip, Up, 0.52), F, 0.015 + 0.02 * fast);
    const nod = lerp(0.35, 0.75, fast),
      Hu = (S.Hu = unit(mix(Up, [0, 1, 0], nod)));
    S.head = add(add(S.neck, Hu, 0.17), F, 0.025);
    [S.hf, S.hR] = spin(this.gaze * 0.75);
    S.legs = this.feet.map(g => {
      const h = add(add(hip, hr, g.s * 0.088), [0, 1, 0], -0.02),
        a = [g.at[0], g.at[1] + ANKLE + g.up, g.at[2]],
        [k, e] = bend(h, a, THIGH, SHIN, add(add(F, R, g.s * 0.12), [0, 1, 0], 0.9 * sit));
      return [h, k, e, g];
    });
    S.arms = [-1, 1].map(s => {
      const sh = add(add(S.neck, cr, s * 0.178), Up, -0.075),
        sw = -q * s * lerp(0.42, 0.75, fast) + 0.06 * fast,
        el = lerp(0.28, 1.35, fast) * go + 0.22 * (1 - go) + 0.35 * Math.max(0, sw) * go,
        out = 0.13 + 0.05 * fast;
      let ua = unit(
          add(
            add(
              Up.map(v => -v * Math.cos(sw)),
              cf,
              Math.sin(sw),
            ),
            cr,
            s * out,
          ),
        ),
        fa = unit(
          add(
            add(
              Up.map(v => -v * Math.cos(sw + el)),
              cf,
              Math.sin(sw + el),
            ),
            cr,
            s * (out - 0.28 * el),
          ),
        );
      if (sit > 0) {
        ua = unit(
          mix(
            ua,
            add(
              Up.map(v => -v),
              cf,
              0.45,
            ),
            sit,
          ),
        );
        fa = unit(
          mix(
            fa,
            add(
              add(
                Up.map(v => -v * 0.45),
                cf,
                0.9,
              ),
              cr,
              -s * 0.2,
            ),
            sit,
          ),
        );
      }
      if (this.air > 0) {
        const w = 0.35 * Math.sin(this.clock * 3.1 + s * 1.3);
        ua = unit(
          mix(
            ua,
            add(
              cr.map(v => v * s),
              Up,
              0.35 + w,
            ),
            this.air,
          ),
        );
        fa = unit(
          mix(
            fa,
            add(
              add(
                cr.map(v => v * s),
                Up,
                0.8 + w,
              ),
              cf,
              0.4,
            ),
            this.air,
          ),
        );
      }
      if (s > 0 && this.swing > 0 && !this.moves) {
        const t = this.swing,
          up = t < 0.4 ? t / 0.4 : Math.max(0, 1 - (t - 0.4) / 0.25),
          w = Math.min(1, t * 6, (1 - t) * 4),
          a = lerp(0.5, 2.7, up),
          side = lerp(-0.45, 0.35, up);
        ua = unit(
          mix(
            ua,
            add(
              add(
                Up.map(v => -v * Math.cos(a)),
                cf,
                Math.sin(a),
              ),
              cr,
              side,
            ),
            w,
          ),
        );
        fa = unit(
          mix(
            fa,
            add(
              add(
                Up.map(v => -v * Math.cos(a + 0.5)),
                cf,
                Math.sin(a + 0.5),
              ),
              cr,
              side,
            ),
            w,
          ),
        );
      } // striking: up over the shoulder and down across
      const e = add(sh, ua, 0.27),
        h = add(e, fa, 0.25);
      return [sh, e, h, add(h, fa, 0.13), fa];
    });
    if (this.moves) this.#recorded(p, dt, sit);
  }
  // Back, arms and head as people really carry them, from recorded walks, runs and ways of standing, in step with these feet; and the whole body when it strikes.
  #recorded(p, dt, sit) {
    const M = this.moves,
      S = this.J,
      { go, fast } = this,
      out = (this.scratch ??= new Float32Array(PARTS * 8)),
      left = this.feet[0].p,
      A = (this.A ??= new Float64Array(M.a.length)),
      B = M.b;
    const step = (n, o) => M.sample(n, (left + M.beat(n)) * M.long(n), o);
    if (go < 0.02) this.idle = (this.idle ?? 0) + dt;
    else this.idle = 0;
    const rest = this.held
      ? 'idle-torch'
      : this.armed && this.wary
        ? 'idle-sword'
        : ['idle-a', 'idle-subtle', 'idle-a', 'idle-foldarms'][
            this.armed ? 0 : Math.floor((this.idle ?? 0) / 14) % 4
          ];
    if (rest !== this.stood) {
      this.stoodWas = this.stood;
      this.stood = rest;
      this.turned = 0;
    }
    this.turned = Math.min(1, (this.turned ?? 1) + dt / 0.7);
    M.sample(this.stood, this.clock, A);
    if (this.turned < 1 && this.stoodWas) {
      M.sample(this.stoodWas, this.clock, B);
      M.mix(A, B, 1 - smooth(0, 1, this.turned));
    }
    if (go > 0.01) {
      M.mix(A, step('walk-relaxed', B), Math.min(1, go * 1.2));
      if (fast > 0.01) M.mix(A, step('sprint', B), go * fast);
      if (this.held) M.mix(A, M.sample('idle-torch', this.clock, B), 0.85, ARM);
    }
    M.turn(A, UPPER, -Math.max(-0.2, Math.min(0.4, this.lean - (0.045 + 0.17 * fast) * go)));
    let w = 0,
      legs = 0;
    const act = this.act;
    if (act) {
      act.t += dt * act.rate;
      const end = (act.long - act.t) / act.rate;
      w = Math.min(1, act.t / act.rate / 0.07) * (act.hold ? 1 : smooth(0, 0.22, end));
      if (!act.hold && end <= 0) {
        this.act = null;
        w = 0;
      } else {
        legs = act.arms ? 0 : w * (1 - Math.min(1, go * 1.5));
        M.mix(A, M.sample(act.name, act.t, B), w, act.arms ? UP : legs > 0.5 ? null : UP);
      }
    }
    const at = M.write(A, out, 0),
      y = this.yaw,
      c = Math.cos(y),
      s = Math.sin(y),
      v3 = (i, x, y0, z) => {
        const o = i * 8,
          X = out[o],
          Y = out[o + 1],
          Z = out[o + 2],
          W = out[o + 3],
          tx = 2 * (Y * z - Z * y0),
          ty = 2 * (Z * x - X * z),
          tz = 2 * (X * y0 - Y * x),
          a = x + W * tx + Y * tz - Z * ty,
          b = y0 + W * ty + Z * tx - X * tz,
          d = z + W * tz + X * ty - Y * tx;
        return [c * a + s * d, b, -s * a + c * d];
      };
    const spot = i => {
        const x = at[i * 3],
          z = at[i * 3 + 2];
        return [p.x + (c * x + s * z) * 0.975, p.y + at[i * 3 + 1] * 0.975, p.z + (-s * x + c * z) * 0.975];
      },
      K = (1 - Math.min(1, sit * 2)) * (1 - this.air),
      to = (a, b, k = K) => mix(a, b, k),
      dir = (a, b, k = K) => unit(mix(a, b, k));
    const hip = (S.hip = to(S.hip, spot(0), legs));
    S.Uh = dir(S.Uh, v3(0, 0, 1, 0));
    const Uc = dir(S.Up, v3(10, 0, 1, 0)),
      was = S.neck;
    S.hr = dir(S.hr, v3(0, 1, 0, 0));
    S.cr = dir(S.cr, v3(10, 1, 0, 0));
    S.cf = dir(S.cf, v3(10, 0, 0, -1));
    S.waist = add(hip, S.Uh, 0.16);
    S.chest = add(add(S.waist, unit(add(S.Uh, Uc)), 0.2), S.cf, 0.015);
    S.neck = add(S.chest, Uc, 0.16);
    S.Up = Uc;
    S.Hu = dir(S.Hu, v3(9, 0, 1, 0));
    const g = this.gaze * 0.75,
      cg = Math.cos(g),
      sg = Math.sin(g),
      f = v3(9, 0, 0, -1),
      q = v3(9, 1, 0, 0);
    S.hf = dir(
      S.hf,
      add(
        f.map(e => e * cg),
        q,
        -sg,
      ),
    );
    S.hR = dir(
      S.hR,
      add(
        q.map(e => e * cg),
        f,
        sg,
      ),
    );
    S.head = add(add(S.neck, S.Hu, 0.17), S.hf, 0.025);
    S.arms = S.arms.map((a, i) => {
      const sh = add(add(S.neck, S.cr, (i ? 1 : -1) * 0.178), Uc, -0.075),
        ua = dir(unit(sub(a[1], a[0])), v3(5 + i, 0, -1, 0)),
        fa = dir(a[4], v3(7 + i, 0, -1, 0)),
        ha = dir(a[4], v3(11 + i, 0, -1, 0)),
        e = add(sh, ua, 0.27),
        h = add(e, fa, 0.25);
      return [sh, e, h, add(h, ha, 0.13), fa];
    });
    S.hand = { w: w * K, along: v3(12, 0, 0, -1), edge: v3(12, 0, -1, 0) };
    void was;
    if (legs > 0)
      S.legs = S.legs.map((l, i) => {
        const d = v3(13 + i, 0, 0, -1),
          a = Math.atan2(d[1], Math.hypot(d[0], d[2])),
          g = l[3];
        return [
          to(l[0], spot(1 + i), legs),
          to(l[1], spot(3 + i), legs),
          to(l[2], spot(13 + i), legs),
          { rise: lerp(g.rise - g.tip, a, legs), tip: 0 },
        ];
      });
    else {
      const h = this.feet;
      S.legs = h.map(g => {
        const o = add(add(hip, S.hr, g.s * 0.088), [0, 1, 0], -0.02),
          a = [g.at[0], g.at[1] + ANKLE + g.up, g.at[2]],
          [k, e] = bend(o, a, THIGH, SHIN, add(add(S.F, S.R, g.s * 0.12), [0, 1, 0], 0.9 * sit));
        return [o, k, e, g];
      });
    }
  }
  #cloak(dt, wind, slope) {
    const { x, o, ends, hold, top } = this.cloth,
      S = this.J,
      n = Math.max(1, Math.min(4, Math.ceil(dt * 59))),
      h = dt / n,
      home = this.home,
      drop = add(add(S.waist, S.Uh, -0.5), [this.sway[0] * -0.025, 0, this.sway[1] * -0.025]),
      keep = Math.pow(0.16, h),
      t = this.clock,
      fall = this.fall * this.air * 0.75,
      blow = 0.35 * Math.sqrt(wind[0] * wind[0] + wind[1] * wind[1]);
    // The body as capsules: from, along, one over length squared, first radius, how much the second differs.
    const body = (this.solid ??= new Float64Array(10 * 9));
    let nb = 0;
    const solid = (p, q, r0, r1) => {
      const ux = q[0] - p[0],
        uy = q[1] - p[1],
        uz = q[2] - p[2];
      body[nb++] = p[0];
      body[nb++] = p[1];
      body[nb++] = p[2];
      body[nb++] = ux;
      body[nb++] = uy;
      body[nb++] = uz;
      body[nb++] = 1 / (ux * ux + uy * uy + uz * uz);
      body[nb++] = r0 + 0.018;
      body[nb++] = r1 - r0;
    };
    solid(S.hip, S.neck, 0.15, 0.125);
    solid(S.waist, drop, 0.14, 0.215);
    for (const l of S.legs) {
      solid(l[0], l[1], 0.1, 0.085);
      solid(l[1], l[2], 0.085, 0.07);
    }
    for (const a of S.arms) {
      solid(a[0], a[1], 0.075, 0.065);
      solid(a[1], a[3], 0.065, 0.06);
    }
    const pins = top.map((c, k) =>
      add(add(add(S.neck, S.cr, c[0]), S.cf, -c[2] + (k < W ? 0.01 : 0)), S.Up, c[1] - 1.445),
    );
    for (let s = 1; s <= n; s++) {
      for (let k = 0; k < W * H; k++) {
        const a = k * 3;
        if (k < 2 * W) {
          for (let i = 0; i < 3; i++) {
            o[a + i] = x[a + i];
            x[a + i] += (pins[k][i] - x[a + i]) / (n - s + 1);
          }
          continue;
        }
        const j = Math.floor(k / W),
          i = k % W,
          gx =
            wind[0] * (1 + 0.55 * Math.sin(t * 5.1 + i * 0.55 - j * 0.8) + 0.3 * Math.sin(t * 8.7 + i * 1.3)),
          gz = wind[1] * (1 + 0.55 * Math.sin(t * 4.7 + i * 0.6 - j * 0.7) + 0.3 * Math.sin(t * 9.3 + i)),
          vx = (x[a] - o[a]) / h,
          vy = (x[a + 1] - o[a + 1]) / h,
          vz = (x[a + 2] - o[a + 2]) / h,
          d = 1.7;
        const ax = (gx - vx) * d,
          ay = -9.8 - (vy - fall) * d + blow * (0.5 + 0.5 * Math.sin(t * 6.3 + i * 0.7 - j)),
          az = (gz - vz) * d;
        o[a] = x[a];
        o[a + 1] = x[a + 1];
        o[a + 2] = x[a + 2];
        x[a] += vx * h * keep + ax * h * h;
        x[a + 1] += vy * h * keep + ay * h * h;
        x[a + 2] += vz * h * keep + az * h * h;
      }
      for (let it = 0; it < LAPS; it++)
        for (let k = 0, m = 0; k < ends.length; k += 2, m += 5) {
          const A = ends[k],
            B = ends[k + 1],
            L = hold[m],
            dx = x[B] - x[A],
            dy = x[B + 1] - x[A + 1],
            dz = x[B + 2] - x[A + 2],
            l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6,
            e = ((l - L) / l) * hold[m + 1] * (l < L ? hold[m + 2] : 1),
            ea = e * hold[m + 3],
            eb = e * hold[m + 4];
          x[A] += dx * ea;
          x[A + 1] += dy * ea;
          x[A + 2] += dz * ea;
          x[B] -= dx * eb;
          x[B + 1] -= dy * eb;
          x[B + 2] -= dz * eb;
        }
      for (let a = 6 * W; a < W * H * 3; a += 3) {
        let X = x[a],
          Y = x[a + 1],
          Z = x[a + 2];
        for (let b = 0; b < nb; b += 9) {
          const px = X - body[b],
            py = Y - body[b + 1],
            pz = Z - body[b + 2],
            ux = body[b + 3],
            uy = body[b + 4],
            uz = body[b + 5],
            m = Math.max(0, Math.min(1, (px * ux + py * uy + pz * uz) * body[b + 6])),
            dx = px - ux * m,
            dy = py - uy * m,
            dz = pz - uz * m,
            dd = dx * dx + dy * dy + dz * dz,
            R = body[b + 7] + body[b + 8] * m;
          if (dd < R * R && dd > 1e-10) {
            const d = Math.sqrt(dd),
              e = (R - d) / d;
            X += dx * e;
            Y += dy * e;
            Z += dz * e;
          }
        }
        x[a] = X;
        x[a + 1] = Y;
        x[a + 2] = Z;
        const g = home.y + 0.03 + (X - home.x) * slope[0] + (Z - home.z) * slope[1];
        if (this.air < 0.5 && Y < g) {
          x[a + 1] = g;
          o[a] += (X - o[a]) * 0.5;
          o[a + 2] += (Z - o[a + 2]) * 0.5;
        }
      }
    }
  }
  #draw() {
    this.n = 0;
    this.#shape();
    this.aP.needsUpdate = this.aN.needsUpdate = true;
  }
  // One point of the skin and which way it faces (made one long here). The first time through it also notes what it is made of.
  #v(x, y, z, nx, ny, nz, u, v, mat, seed) {
    const { P, N, home } = this,
      k = this.n++ * 3,
      l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
    P[k] = x - home.x;
    P[k + 1] = y - home.y;
    P[k + 2] = z - home.z;
    N[k] = nx * l;
    N[k + 1] = ny * l;
    N[k + 2] = nz * l;
    if (this.building) {
      this.fixed.f.push(u, v, 9, 9);
      this.fixed.m.push(mat, 0, seed, 0);
    }
  }
  // Rings along a line of points: [centre, half width, half depth]. right says which way width is. clear: capsules
  // [from, along, 1 / length squared, radius] the skin is kept out of, from a little below its top.
  #tube(rings, right, mat, { seg = SEG, clear } = {}) {
    const n0 = this.n,
      m = rings.length,
      turn = round(seg);
    let along = 0;
    for (let i = 0; i < m; i++) {
      const [c, rx, rz] = rings[i],
        a = rings[Math.max(0, i - 1)],
        b = rings[Math.min(m - 1, i + 1)],
        ab = sub(b[0], a[0]),
        long = Math.sqrt(dot(ab, ab)) || 1,
        t = unit(ab),
        B = unit(add(right, t, -dot(right, t))),
        A = cross(t, B);
      if (i) {
        const v = sub(c, a[0]);
        along += Math.sqrt(dot(v, v));
      }
      const g = (-(b[1] - a[1]) / long) * Math.min(rx, rz),
        [cx, cy, cz] = c,
        [bx, by, bz] = B,
        [ax, ay, az] = A,
        gx = t[0] * g,
        gy = t[1] * g,
        gz = t[2] * g,
        off = clear && i / (m - 1) > 0.15;
      for (let s = 0; s <= seg; s++) {
        const cs = turn[s * 2],
          sn = turn[s * 2 + 1],
          p = rx * cs,
          q = rz * sn,
          k = rz * cs,
          l = rx * sn;
        let x = cx + bx * p + ax * q,
          y = cy + by * p + ay * q,
          z = cz + bz * p + az * q;
        if (off)
          for (const [f, v, one, r] of clear) {
            const px = x - f[0],
              py = y - f[1],
              pz = z - f[2],
              h = Math.max(0, Math.min(1, (px * v[0] + py * v[1] + pz * v[2]) * one)),
              dx = px - v[0] * h,
              dy = py - v[1] * h,
              dz = pz - v[2] * h,
              d = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (d < r) {
              const e = r / (d || 1) - 1;
              x += dx * e;
              y += dy * e;
              z += dz * e;
            }
          }
        this.#v(
          x,
          y,
          z,
          bx * k + ax * l + gx,
          by * k + ay * l + gy,
          bz * k + az * l + gz,
          ((s / seg) * 6.28 * (rx + rz)) / 2,
          along,
          mat,
          0.2 + mat * 0.13,
        );
      }
    }
    if (this.building)
      for (let i = 0; i < m - 1; i++)
        for (let s = 0; s < seg; s++) {
          const a = n0 + i * (seg + 1) + s,
            b = a + 1,
            c = a + seg + 1,
            d = c + 1;
          this.fixed.ix.push(a, c, b, b, c, d);
        }
  }
  #shape() {
    const S = this.J,
      { hip, waist, chest, neck, head, Up, F, R, Hu, hf, hR } = S,
      dn = (p, k) => add(p, S.Uh, -k),
      up = S.Uh;
    for (const [h, k, e, g] of S.legs) {
      this.#tube(
        [
          [add(h, [0, 1, 0], 0.02), 0.085, 0.09],
          [mix(h, k, 0.35), 0.082, 0.088],
          [mix(h, k, 0.8), 0.062, 0.066],
          [k, 0.056, 0.06],
          [mix(k, e, 0.2), 0.056, 0.062],
          [mix(k, e, 0.42), 0.053, 0.06],
          [mix(k, e, 0.8), 0.039, 0.042],
          [e, 0.041, 0.045],
        ],
        R,
        WRAP,
      );
      const a = g.rise - g.tip,
        d = add(
          F.map(v => v * Math.cos(a)),
          [0, 1, 0],
          Math.sin(a),
        ),
        un = unit(cross(d, R)).map(v => v * (cross(d, R)[1] < 0 ? -1 : 1)),
        at = (z, y) => add(add(e, d, z), un, y);
      this.#tube(
        [
          [at(-0.075, -0.03), 0.012, 0.014],
          [at(-0.065, -0.038), 0.032, 0.036],
          [at(-0.01, -0.03), 0.042, 0.05],
          [at(0.07, -0.046), 0.046, 0.034],
          [at(0.14, -0.056), 0.045, 0.024],
          [at(0.18, -0.06), 0.03, 0.016],
          [at(0.195, -0.06), 0.008, 0.008],
        ],
        R,
        LEATHER,
        { seg: 10 },
      );
    }
    const cr = S.cr;
    this.#tube(
      [
        [dn(hip, 0.1), 0.13, 0.1],
        [hip, 0.158, 0.115],
        [waist, 0.138, 0.1],
        [add(waist, up, 0.09), 0.146, 0.106],
        [chest, 0.168, 0.118],
        [add(chest, Up, 0.09), 0.172, 0.105],
        [add(chest, Up, 0.135), 0.13, 0.08],
        [neck, 0.062, 0.062],
        [add(neck, Hu, 0.07), 0.052, 0.056],
      ],
      unit(mix(S.hr, cr, 0.6)),
      TUNIC,
      { seg: 16 },
    );
    this.#tube(
      [
        [add(waist, up, -0.03), 0.143, 0.106],
        [add(waist, up, -0.028), 0.153, 0.115],
        [add(waist, up, 0.022), 0.153, 0.115],
        [add(waist, up, 0.024), 0.143, 0.106],
      ],
      S.hr,
      LEATHER,
      { seg: 16 },
    );
    const drift = [-this.sway[0] * 0.028, 0, -this.sway[1] * 0.028],
      legs = S.legs,
      down = unit(mix(up, [0, 1, 0], 0.7)),
      skirt = Array.from({ length: 7 }, (_, i) => {
        const t = i / 6;
        return [
          add(add(add(waist, up, -0.02), down, -0.53 * t), drift, t * t * 1.3),
          0.146 + 0.085 * t,
          0.108 + 0.1 * t,
        ];
      });
    this.#tube(skirt, S.hr, TUNIC, {
      seg: 20,
      clear: legs.flatMap(l =>
        [
          [l[0], l[1], 0.1],
          [l[1], l[2], 0.085],
        ].map(([a, b, r]) => {
          const v = sub(b, a);
          return [a, v, 1 / dot(v, v), r];
        }),
      ),
    });
    for (const [sh, e, h, tip, fa] of S.arms) {
      this.#tube(
        [
          [add(sh, Up, 0.03), 0.03, 0.03],
          [sh, 0.062, 0.066],
          [mix(sh, e, 0.5), 0.055, 0.058],
          [e, 0.047, 0.05],
          [mix(e, h, 0.4), 0.048, 0.05],
          [mix(e, h, 0.95), 0.052, 0.054],
        ],
        S.cr,
        TUNIC,
        { seg: 10 },
      );
      this.#tube(
        [
          [mix(e, h, 0.8), 0.026, 0.026],
          [h, 0.027, 0.03],
          [add(h, fa, 0.05), 0.024, 0.042],
          [add(h, fa, 0.1), 0.02, 0.036],
          [tip, 0.008, 0.012],
        ],
        S.cr,
        SKIN,
        { seg: 8 },
      );
    }
    const hd = (y, z) => add(add(head, Hu, y), hf, z);
    this.#tube(
      [
        [hd(-0.115, 0.03), 0.02, 0.02],
        [hd(-0.1, 0.03), 0.05, 0.055],
        [hd(-0.05, 0.018), 0.066, 0.082],
        [hd(0, 0.008), 0.074, 0.094],
        [hd(0.05, 0), 0.072, 0.092],
        [hd(0.09, -0.004), 0.052, 0.068],
        [hd(0.112, -0.006), 0.014, 0.018],
      ],
      hR,
      SKIN,
      { seg: 14 },
    );
    this.#hood(head, Hu, hf, hR);
    this.#sheet(this.cloth.x, W, H, CLOAK, 0.085);
  }
  // Drawn up over the head, open at the front, its peak falling back a little.
  #hood(head, up, f, r) {
    const A = 14,
      B = 9,
      k = (this.hood ??= Array.from({ length: (A + 1) * (B + 1) }, (_, n) => {
        const a = ((n % (A + 1)) / A - 0.5) * 2 * 2.32,
          t = Math.floor(n / (A + 1)) / B,
          ph = 0.08 + t * 2.25,
          s = Math.sin(Math.min(ph, 1.75)),
          y = t < 0.72 ? Math.cos(ph) * 0.15 : Math.cos(0.08 + 0.72 * 2.25) * 0.15 - (t - 0.72) * 0.36,
          w = t < 0.72 ? 0.108 * s : lerp(0.108, 0.125, (t - 0.72) / 0.28),
          front = Math.cos(a);
        return [y + 0.012, Math.sin(a) * w, 0.018 - front * w * 1.18 - 0.035 * Math.max(0, front) * (1 - t)];
      })),
      g = (this.hoodAt ??= new Float64Array(k.length * 3));
    for (let n = 0; n < k.length; n++)
      for (let i = 0; i < 3; i++) g[n * 3 + i] = head[i] + up[i] * k[n][0] + r[i] * k[n][1] + f[i] * k[n][2];
    this.#sheet(g, A + 1, B + 1, CLOAK, 0.021);
  }
  // A net of points, w across and h down, as one flat list.
  #sheet(g, w, h, mat, size) {
    const n0 = this.n;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const k = (j * w + i) * 3,
          a = i ? k - 3 : k,
          b = i < w - 1 ? k + 3 : k,
          c = j ? k - w * 3 : k,
          d = j < h - 1 ? k + w * 3 : k,
          px = g[b] - g[a],
          py = g[b + 1] - g[a + 1],
          pz = g[b + 2] - g[a + 2],
          qx = g[c] - g[d],
          qy = g[c + 1] - g[d + 1],
          qz = g[c + 2] - g[d + 2];
        this.#v(
          g[k],
          g[k + 1],
          g[k + 2],
          py * qz - pz * qy,
          pz * qx - px * qz,
          px * qy - py * qx,
          i * size * 0.6,
          j * size,
          mat,
          0.31,
        );
      }
    if (this.building)
      for (let j = 0; j < h - 1; j++)
        for (let i = 0; i < w - 1; i++) {
          const a = n0 + j * w + i,
            b = a + 1,
            c = a + w,
            d = c + 1;
          this.fixed.ix.push(a, c, b, b, c, d);
        }
  }
}
