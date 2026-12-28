// How a body moves: recorded clips (base/moves-data.js, in the public domain), mixed into one another and handed over as where each part of a
// figure is. A game that wants its people to use them says `stage.moves = new Moves()` before it makes them; without it they are posed as before.
import * as THREE from 'base/vendor/three.module.min.js';
import { CLIPS, FRAMES } from './moves-data.js';
import { hash } from './random.js';

// The parts, in the order they are stored in. Our bodies face -z, stand on y = 0 and are 1.8 m tall, with their arms hanging.
export const PART = {
    hips: 0,
    thighL: 1,
    thighR: 2,
    shinL: 3,
    shinR: 4,
    armL: 5,
    armR: 6,
    foreL: 7,
    foreR: 8,
    head: 9,
    chest: 10,
    handL: 11,
    handR: 12,
    footL: 13,
    footR: 14,
    grip: 15,
  },
  PARTS = 16;
const N = 15,
  WIDE = 3 + N * 4;
// Where each part turns about, at rest, and which part carries it.
const JOINT = [
    [0, 0.95, 0],
    [-0.09, 0.93, 0],
    [0.09, 0.93, 0],
    [-0.09, 0.47, 0],
    [0.09, 0.47, 0],
    [-0.185, 1.42, 0],
    [0.185, 1.42, 0],
    [-0.222, 1.13, 0],
    [0.222, 1.13, 0],
    [0, 1.5, 0.01],
    [0, 1.1, 0],
    [-0.23, 0.89, 0],
    [0.23, 0.89, 0],
    [-0.09, 0.085, 0],
    [0.09, 0.085, 0],
  ],
  FROM = [-1, 0, 0, 1, 2, 10, 10, 5, 6, 10, 0, 7, 8, 3, 4],
  ORDER = [0, 10, 1, 2, 3, 4, 13, 14, 5, 6, 7, 8, 11, 12, 9],
  OFF = JOINT.map((j, i) => (FROM[i] < 0 ? j : j.map((x, k) => x - JOINT[FROM[i]][k])));
const LOOPS =
  /^(idle-(a|subtle|fold|talking|listening|lantern|torch|sword)|one-hand|polearm|walk|jog|sprint|sitting|sit-|fixing|hammering|mining|shovel|chop|farm|pray|clapping|drumming|guitar|dance|singing|push|sleeping|fighting|jump-air|angry)/;
// When a blow lands, in seconds from its start.
export const LANDS = {
  'sword-regular-a': 0.27,
  'sword-regular-b': 0.29,
  'sword-regular-c': 0.65,
  'sword-attack': 0.56,
  'spear-thrust': 0.54,
  'two-handed-horizontal-swing': 0.58,
  'two-handed-overhead-slam': 0.7,
  'punch-cross': 0.27,
  'punch-jab': 0.22,
  'melee-hook': 0.27,
  'kick-front': 0.37,
  'chop-tree': 0.15,
};

export class Moves {
  constructor() {
    const s = atob(FRAMES),
      b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    this.d = new Int16Array(b.buffer);
    this.a = new Float64Array(WIDE);
    this.b = new Float64Array(WIDE);
    this.at = new Float64Array(PARTS * 3);
  }
  has(name) {
    return name in CLIPS;
  }
  long(name) {
    return CLIPS[name][2];
  }
  pace(name) {
    return CLIPS[name][3];
  }
  beat(name) {
    return CLIPS[name][4];
  }
  // The pose of a clip t seconds in, into out: how far the hips have moved, then a turn for every part.
  sample(name, t, out = this.a) {
    const [first, n, long] = CLIPS[name],
      d = this.d;
    let u = t / long;
    u = LOOPS.test(name) ? u - Math.floor(u) : Math.max(0, Math.min(1, u));
    const f = u * (n - 1),
      i = Math.min(n - 2, Math.floor(f)),
      k = f - i,
      p = (first + i) * WIDE,
      q = p + WIDE;
    for (let c = 0; c < 3; c++) out[c] = (d[p + c] + (d[q + c] - d[p + c]) * k) / 8192;
    for (let c = 3; c < WIDE; c++) out[c] = (d[p + c] + (d[q + c] - d[p + c]) * k) / 32767;
    return out;
  }
  // Moves pose a towards pose b by w. only: which parts, as a list of weights.
  mix(a, b, w, only) {
    if (!only) for (let c = 0; c < 3; c++) a[c] += (b[c] - a[c]) * w;
    else {
      const k = w * only[0];
      for (let c = 0; c < 3; c++) a[c] += (b[c] - a[c]) * k;
    }
    for (let i = 0; i < N; i++) {
      const p = 3 + i * 4,
        k = only ? w * only[i] : w;
      if (!k) continue;
      const s = a[p] * b[p] + a[p + 1] * b[p + 1] + a[p + 2] * b[p + 2] + a[p + 3] * b[p + 3] < 0 ? -k : k,
        r = 1 - k;
      for (let c = 0; c < 4; c++) a[p + c] = a[p + c] * r + b[p + c] * s;
    }
    return a;
  }
  // Longer or shorter steps than the clip has: the legs, and half as much the arms, swing k times as far.
  stretch(a, k) {
    for (const i of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const p = 3 + i * 4,
        q = i < 5 ? k : 1 + (k - 1) * 0.5,
        s = a[p + 3] < 0 ? -1 : 1;
      for (let c = 0; c < 3; c++) a[p + c] *= q;
      void s;
    }
    return a;
  }
  // Turns one part, or several, by an angle about x (nodding) or y (looking), as seen from the front of the body.
  turn(a, parts, angle, axis = 0) {
    const s = Math.sin(angle / 2),
      c = Math.cos(angle / 2),
      x = axis ? 0 : s,
      y = axis ? s : 0;
    for (const i of parts) {
      const p = 3 + i * 4,
        X = a[p],
        Y = a[p + 1],
        Z = a[p + 2],
        W = a[p + 3];
      a[p] = c * X + x * W + y * Z;
      a[p + 1] = c * Y + y * W - x * Z;
      a[p + 2] = c * Z + x * Y - y * X;
      a[p + 3] = c * W - x * X - y * Y;
    }
    return a;
  }
  // The pose as what the graphics card wants: for every part a turn and a shift that take it from its place at rest to its place now. level: how far what is
  // in the hand is kept as it is at rest, turned only with the body (a spear held upright). Also leaves in `at` where each joint is.
  write(a, out, o, level = 0) {
    const at = this.at;
    for (const i of ORDER) {
      const p = 3 + i * 4,
        l = 1 / (Math.sqrt(a[p] ** 2 + a[p + 1] ** 2 + a[p + 2] ** 2 + a[p + 3] ** 2) || 1),
        x = (a[p] *= l),
        y = (a[p + 1] *= l),
        z = (a[p + 2] *= l),
        w = (a[p + 3] *= l),
        f = FROM[i],
        j = i * 3;
      if (f < 0) {
        at[j] = JOINT[0][0] + a[0];
        at[j + 1] = JOINT[0][1] + a[1];
        at[j + 2] = JOINT[0][2] + a[2];
      } else {
        const g = 3 + f * 4,
          v = OFF[i],
          X = a[g],
          Y = a[g + 1],
          Z = a[g + 2],
          W = a[g + 3],
          tx = 2 * (Y * v[2] - Z * v[1]),
          ty = 2 * (Z * v[0] - X * v[2]),
          tz = 2 * (X * v[1] - Y * v[0]);
        at[j] = at[f * 3] + v[0] + W * tx + Y * tz - Z * ty;
        at[j + 1] = at[f * 3 + 1] + v[1] + W * ty + Z * tx - X * tz;
        at[j + 2] = at[f * 3 + 2] + v[2] + W * tz + X * ty - Y * tx;
      }
      this.#put(out, o + i * 8, x, y, z, w, JOINT[i], at[j], at[j + 1], at[j + 2]);
    }
    const p = 3 + PART.handR * 4,
      k = 1 - level,
      s = a[p + 3] < 0 ? -1 : 1,
      x = a[p] * k,
      y = a[p + 1] * k,
      z = a[p + 2] * k,
      w = a[p + 3] * k + s * level,
      l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1),
      j = PART.handR * 3;
    this.#put(
      out,
      o + PART.grip * 8,
      x * l,
      y * l,
      z * l,
      w * l,
      JOINT[PART.handR],
      at[j],
      at[j + 1],
      at[j + 2],
    );
    return at;
  }
  #put(out, q, x, y, z, w, r, X, Y, Z) {
    const tx = 2 * (y * r[2] - z * r[1]),
      ty = 2 * (z * r[0] - x * r[2]),
      tz = 2 * (x * r[1] - y * r[0]);
    out[q] = x;
    out[q + 1] = y;
    out[q + 2] = z;
    out[q + 3] = w;
    out[q + 4] = X - (r[0] + w * tx + y * tz - z * ty);
    out[q + 5] = Y - (r[1] + w * ty + z * tx - x * tz);
    out[q + 6] = Z - (r[2] + w * tz + x * ty - y * tx);
    out[q + 7] = 1;
  }
  // A table of finished poses for people too far off to be worth mixing: every clip named, a row a moment. at[name] = [first row, rows, seconds].
  table(names, rate = 10) {
    const rows = [];
    const at = {};
    for (const n of names) {
      const long = CLIPS[n][2],
        k = Math.max(2, Math.round(long * rate));
      at[n] = [rows.length, k, long];
      for (let i = 0; i < k; i++) rows.push([n, (i / k) * long]);
    }
    const d = new Float32Array(rows.length * PARTS * 8);
    rows.forEach(([n, t], i) => {
      const a = this.sample(n, t);
      if (/^walk/.test(n)) this.stretch(a, 1.25);
      this.write(a, d, i * PARTS * 8, /^polearm/.test(n) ? 0 : 1);
    });
    return { at, rows: rows.length, texture: poses(d, rows.length) };
  }
}
export function poses(d, rows) {
  const t = new THREE.DataTexture(d, PARTS * 2, rows, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

// ---- what somebody does with themselves
const of = (id, k, list) => list[Math.floor(hash(id, k, 931) * list.length) % list.length],
  SPEAR = 1,
  SWORD = 4,
  TOOL = 0,
  BASKET = 3;
const WORK = {
  farmer: ['shovel-dig', 'farm-harvest', 'farm-plantseed', 'farm-watering'],
  woodcutter: ['chop-tree', 'chop-wood'],
  digger: ['mining', 'shovel-dig'],
  gatherer: ['farm-harvest', 'pick-up'],
  smith: ['hammering'],
  mason: ['hammering', 'fixing-kneeling'],
};
// p: someone as the crowd is told of them; v: how fast they go; t: the time. Returns [clip, how fast it runs, how far the steps stretch, how upright the spear].
export function habit(p, v, t) {
  const g = p.gear ?? -1,
    id = p.id,
    tall = p.tall ?? 1,
    bad = (p.p?.health ?? 1) < 0.5;
  if (p.down) return [of(id, 1, ['death-a', 'death-b', 'death-c', 'death-d']), 1, 1, 0];
  if (v > 0.25 && !p.rides) {
    // rides: carried along by something, so it is not their legs that move them
    const s = v / tall;
    if (s > 2.3) {
      const c = g === SPEAR ? 'polearm-run' : s > 3.4 ? 'sprint' : 'jog',
        k = s / CLIPS[c][3],
        q = Math.min(1.4, Math.sqrt(k));
      return [c, k / q, q, 0];
    }
    const c =
        g === BASKET
          ? 'walk-carry'
          : bad
            ? 'walk-injured'
            : p.act === 'march'
              ? 'walk-formal'
              : of(id, 2, ['walk', 'walk-relaxed', 'walk-relaxed', 'walk-female', 'walk']),
      k = s / CLIPS[c][3],
      q = Math.max(0.8, Math.min(1.5, Math.sqrt(k)));
    return [c, k / q, q, 1];
  }
  if (p.act && p.act in CLIPS) return [p.act, 1, 1, 1];
  const slow = Math.floor(t / 9 + id * 0.37);
  if (p.sit > 0.5)
    return [of(id + slow, 3, ['sit-ground-idle', 'sit-ground-idle', 'sit-ground-idle', 'pray']), 1, 1, 1];
  if (p.fray === 'fight' || (p.work > 0 && p.doing === 'fighting'))
    return [
      g === SPEAR
        ? 'polearm-idle'
        : g === SWORD
          ? 'idle-sword'
          : g === TOOL
            ? 'one-hand-weapon-idle'
            : 'fighting-idle',
      1,
      1,
      0,
    ];
  if (p.work > 0)
    return [of(id + (p.doing === 'farmer' ? slow >> 1 : 0), 4, WORK[p.doing] ?? WORK.farmer), 1, 1, 0];
  if (g === SPEAR) return ['idle-a', 1, 1, 1];
  if (Math.abs(p.look ?? 0) > 0.01 || p.talks) return [slow % 3 ? 'idle-listening' : 'idle-talking', 1, 1, 1];
  return [
    of(id + slow, 5, ['idle-a', 'idle-subtle', 'idle-foldarms', 'idle-a', 'idle-subtle', 'idle-listening']),
    1,
    1,
    1,
  ];
}
const BLOWS = {
  [SPEAR]: ['spear-thrust'],
  [SWORD]: ['sword-regular-a', 'sword-regular-b', 'sword-attack'],
  [TOOL]: ['two-handed-overhead-slam', 'two-handed-horizontal-swing'],
  '-1': ['punch-cross', 'melee-hook', 'kick-front'],
};
// One body going from one thing to the next. show() is called once a frame with what they do now.
export class Mover {
  constructor(id) {
    this.id = id;
    this.now = null;
    this.t = hash(id, 9, 931) * 5;
    this.was = null;
    this.wt = 0;
    this.fade = 1;
    this.level = 1;
    this.blow = 0;
    this.look = 0;
    this.reach = 1;
  }
  #go(name, quick) {
    this.was = this.now;
    this.wt = this.t;
    this.wr = this.rate;
    this.now = name;
    this.fade = this.was ? 0 : 1;
    this.quick = quick;
  }
  // Something done once, over whatever else goes on: a blow, or being hit. lands: in how many seconds the blow should arrive.
  once(name, lands) {
    this.#go(name, 0.09);
    this.t = 0;
    this.busy = CLIPS[name][2];
    this.rate = lands && LANDS[name] ? LANDS[name] / lands : 1;
  }
  show(moves, p, v, dt, time, out, o) {
    const [name, rate, far, level] = habit(p, v, time);
    if (this.busy > 0 && !p.down) {
      this.busy -= dt * this.rate;
      if (this.busy < 0.12) this.busy = 0;
    }
    if (p.wind && !this.wound && !p.down)
      this.once(of(p.id + Math.floor(time * 3), 6, BLOWS[p.gear ?? -1] ?? BLOWS[-1]), p.wind);
    else if (p.stung && !this.stung && !(this.busy > 0.4))
      this.once(hash(p.id, Math.floor(time * 4), 931) < 0.5 ? 'hit-chest' : 'hit-head');
    this.wound = !!p.wind;
    this.stung = !!p.stung;
    if (!(this.busy > 0) && name !== this.now) {
      const keep = /^walk|^jog|^sprint|-run$/,
        step = keep.test(name) && this.now && keep.test(this.now),
        u = step ? this.t / CLIPS[this.now][2] : 0;
      this.#go(name, p.down ? 0.12 : 0.28);
      this.t = step
        ? u * CLIPS[name][2]
        : LOOPS.test(name)
          ? hash(this.id, 8, 931) * CLIPS[name][2]
          : p.dead && p.old
            ? 99
            : 0;
    }
    if (!(this.busy > 0)) this.rate = rate;
    this.t += dt * this.rate;
    this.wt += dt * (this.wr ?? 1);
    this.fade = Math.min(1, this.fade + dt / (this.quick ?? 0.28));
    const e = 1 - Math.exp(-dt * 6);
    this.reach += (far - this.reach) * e;
    this.level += ((this.busy > 0 || p.gear !== SPEAR ? 0 : level) - this.level) * e;
    this.look += (Math.max(-1.1, Math.min(1.1, p.look ?? 0)) - this.look) * (1 - Math.exp(-dt * 4));
    let a = moves.sample(this.now, this.t, moves.a);
    if (/^walk|^jog|^sprint|-run$/.test(this.now)) moves.stretch(a, this.reach);
    if (this.fade < 1) {
      const b = moves.sample(this.was, this.wt, moves.b),
        k = this.fade;
      if (/^walk|^jog|^sprint|-run$/.test(this.was)) moves.stretch(b, this.reach);
      moves.mix(b, a, k * k * (3 - 2 * k));
      a = b;
    }
    if (!p.down) {
      if (this.look) moves.turn(a, [9], -this.look, 1);
      if (p.stoop > 0.03) moves.turn(a, [10, 5, 6, 7, 8, 11, 12], -p.stoop);
    }
    moves.write(a, out, o, this.level);
    return moves.at;
  }
}
