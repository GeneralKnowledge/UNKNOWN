// Footsteps, made grain by grain. Each kind of ground gets a dozen different ones, painted when the sound
// starts; none is played twice within a few steps, and each is bent a little by pace and slope.
const KINDS = {
  // heel: how soft the landing is. push: the second, lighter sound as the foot leaves. grains: how many are heard on their own.
  sand: {
    len: 0.5,
    dull: [520, 1050],
    heel: [0.05, 0.075],
    push: [0.17, 0.09, 0.42],
    grains: 150,
    bright: 0.16,
    thump: 0.3,
  },
  gravel: {
    len: 0.46,
    dull: [700, 1500],
    heel: [0.018, 0.06],
    push: [0.15, 0.07, 0.5],
    grains: 70,
    bright: 0.75,
    thump: 0.28,
  },
  stone: {
    len: 0.4,
    dull: [380, 820],
    heel: [0.004, 0.028],
    push: [0.12, 0.035, 0.3],
    grains: 16,
    bright: 0.22,
    thump: 0.75,
  },
};
const LEVEL = { sand: 0.062, gravel: 0.058, stone: 0.055 };
const TAU = Math.PI * 2,
  R = (a, b) => a + (b - a) * Math.random();

function paint(kind, rate) {
  const K = KINDS[kind],
    n = Math.floor(K.len * rate),
    d = new Float32Array(n),
    at = K.push[0] * R(0.8, 1.25),
    pushed = K.push[2] * R(0.15, 1.6),
    rise = K.heel[0] * R(0.6, 1.5),
    fall = K.heel[1] * R(0.6, 1.5),
    fall2 = K.push[1] * R(0.7, 1.4);
  const env = t =>
    (t < rise ? 0.5 - 0.5 * Math.cos((Math.PI * t) / rise) : Math.exp(-(t - rise) / fall)) +
    (t > at ? pushed * (1 - Math.exp(-(t - at) / 0.02)) * Math.exp(-(t - at) / fall2) : 0);
  // the bulk of it: noise with the edge taken off, duller as the foot sinks
  const f0 = R(...K.dull);
  let a = 0,
    b = 0,
    h = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate,
      k = 1 - Math.exp((-TAU * f0 * (1 - (0.45 * t) / K.len)) / rate);
    a += (Math.random() * 2 - 1 - a) * k;
    b += (a - b) * k;
    h += (b - h) * ((TAU * 110) / rate);
    d[i] = (b - h) * env(t) * 2.2;
  }
  // single grains
  for (let g = 0; g < K.grains; g++) {
    const t0 = R(0, K.len * 0.8),
      v = env(t0) * K.bright * Math.random() ** 3;
    if (v < 0.004) continue;
    const f = R(1300, 3600),
      l = Math.floor(rate * R(0.001, 0.005)),
      o = Math.floor(t0 * rate),
      w = (TAU * f) / rate;
    for (let i = 0; i < l * 3 && o + i < n; i++)
      d[o + i] += v * Math.sin(w * i) * Math.exp(-i / l) * Math.min(1, i / 6);
  }
  // weight
  const low = kind === 'stone' ? R(120, 165) : R(58, 82),
    len = kind === 'stone' ? 0.03 : 0.05;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    d[i] +=
      K.thump * 0.35 * Math.sin(TAU * low * t * (1 - 0.6 * t)) * Math.min(1, t / 0.006) * Math.exp(-t / len);
  }
  let e = 0;
  for (const v of d) e += v * v;
  const s = 0.1 / Math.sqrt(e / n);
  for (let i = 0; i < n; i++) d[i] *= s * Math.min(1, (n - i) / 600);
  return d;
}

export class Steps {
  constructor(ctx, out, verb) {
    this.ctx = ctx;
    this.out = out;
    this.verb = verb;
    this.sets = { sand: [], gravel: [], stone: [] };
    this.recent = [];
    const todo = [];
    for (let i = 0; i < 12; i++) for (const k in this.sets) todo.push(k);
    const one = () => {
      const k = todo.shift();
      if (!k) return;
      const d = paint(k, ctx.sampleRate),
        b = ctx.createBuffer(1, d.length, ctx.sampleRate);
      b.getChannelData(0).set(d);
      this.sets[k].push(b);
    };
    for (let i = 0; i < 6; i++) one();
    const more = () => {
      one();
      if (todo.length) setTimeout(more, 25);
    };
    more();
  }
  // up: how steeply it climbs, -1 to 1. side: which foot.
  play(kind, loud = 1, { jog = false, up = 0, side = 1 } = {}) {
    const c = this.ctx,
      set = this.sets[kind] ?? this.sets.sand,
      fresh = set.filter(b => !this.recent.includes(b)),
      b = (fresh.length ? fresh : set)[Math.floor(Math.random() * (fresh.length || set.length))];
    if (!b) return;
    this.recent.push(b);
    if (this.recent.length > Math.min(5, set.length - 1)) this.recent.shift();
    const s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain(),
      t = c.currentTime + R(0, 0.012);
    s.buffer = b;
    s.playbackRate.value = R(0.88, 1.12) * (jog ? 1.12 : 1) * (1 - 0.12 * Math.max(0, up)); // slower and deeper uphill
    f.type = 'lowpass';
    f.frequency.value = R(2300, 4200) * (jog ? 1.25 : 1);
    g.gain.value = loud * LEVEL[kind] * R(0.45, 1) * (jog ? 1.35 : 1) * (1 + 0.25 * Math.abs(up));
    s.connect(f);
    f.connect(g);
    let end = g;
    if (c.createStereoPanner) {
      end = c.createStereoPanner();
      end.pan.value = side * R(0.04, 0.16);
      g.connect(end);
    }
    end.connect(this.out);
    if (kind === 'stone') {
      const w = c.createGain();
      w.gain.value = 0.35;
      g.connect(w);
      w.connect(this.verb);
    }
    s.start(t);
  }
}
