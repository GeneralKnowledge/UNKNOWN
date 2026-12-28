// Wind, sand underfoot, and now and then a few plucked notes. All of it made here.
import { Steps } from './steps.js';

export class Sound {
  constructor() {
    this.ctx = null;
    this.vol = 0.8;
    this.nextNote = 40;
    this.bar = 0;
  }
  start() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const c = (this.ctx = new C()),
      out = (this.out = c.createGain());
    out.gain.value = this.vol;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -10;
    out.connect(lim);
    lim.connect(c.destination);
    this.lim = lim;
    const n = c.sampleRate * 7,
      nb = (this.noise = c.createBuffer(2, n, c.sampleRate));
    for (let k = 0; k < 2; k++) {
      const d = nb.getChannelData(k);
      let b = 0;
      for (let i = 0; i < n; i++) {
        b = b * 0.97 + (Math.random() * 2 - 1) * 0.12;
        d[i] = b;
      }
      for (let i = 0; i < 4000; i++) {
        const t = i / 4000;
        d[i] = d[i] * t + d[n - 4000 + i] * (1 - t);
      }
    }
    const loop = (type, f, q) => {
      const s = c.createBufferSource();
      s.buffer = nb;
      s.loop = true;
      s.loopEnd = 7 - 4000 / c.sampleRate;
      const b = c.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      s.connect(b);
      b.connect(g);
      g.connect(out);
      s.start(0, Math.random() * 5);
      return { f: b.frequency, g: g.gain };
    };
    this.low = loop('lowpass', 190, 0.3);
    this.mid = loop('bandpass', 480, 0.7);
    this.hiss = loop('highpass', 3200, 0.3);
    this.slip = loop('bandpass', 1500, 0.5);
    this.wash = loop('bandpass', 620, 0.35);
    this.spray = loop('highpass', 1900, 0.2);
    this.leaves = loop('bandpass', 2600, 0.5);
    this.drops = loop('highpass', 2600, 0.1);
    // the hum a dune makes when its face slides: real sand does this
    this.humG = c.createGain();
    this.humG.gain.value = 0;
    const hf = c.createBiquadFilter();
    hf.type = 'lowpass';
    hf.frequency.value = 420;
    hf.connect(this.humG);
    this.humG.connect(out);
    this.hum = [73.4, 74.1, 146.9, 220.6].map((f, i) => {
      const o = c.createOscillator(),
        g = c.createGain();
      o.type = i < 2 ? 'sawtooth' : 'sine';
      o.frequency.value = f;
      g.gain.value = [0.3, 0.3, 0.35, 0.12][i];
      o.connect(g);
      g.connect(hf);
      o.start();
      return o;
    });
    // a very large, very empty space
    const rn = c.sampleRate * 4.5,
      ir = c.createBuffer(2, rn, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const d = ir.getChannelData(k);
      let l = 0;
      for (let i = 0; i < rn; i++) {
        const t = i / rn;
        l += (Math.random() * 2 - 1 - l) * (0.6 - 0.5 * t);
        d[i] = l * Math.exp(-5.2 * t) * Math.min(1, i / 900);
      }
    }
    this.verb = c.createConvolver();
    this.verb.buffer = ir;
    this.verbG = c.createGain();
    this.verbG.gain.value = 0.55;
    this.verb.connect(this.verbG);
    this.verbG.connect(out);
    this.steps = new Steps(c, out, this.verb);
  }
  setVolume(v) {
    this.vol = v;
    if (this.out) this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }
  mute(m) {
    if (this.ctx) m ? this.ctx.suspend() : this.ctx.resume();
  }
  // Everything heard as if through water or ringing ears: 0 is clear, 1 is only the low rumble left. s: how many seconds it takes.
  muffle(k, s = 0.12) {
    const c = this.ctx;
    if (!c || (!this.veil && k <= 0)) return;
    if (!this.veil) {
      const f = (this.veil = c.createBiquadFilter());
      f.type = 'lowpass';
      f.Q.value = 0.5;
      f.frequency.value = 18000;
      this.out.disconnect();
      this.out.connect(f);
      f.connect(this.lim);
    }
    this.veil.frequency.setTargetAtTime(18000 * (420 / 18000) ** Math.min(1, k), c.currentTime, s);
  }
  update(s) {
    // gust 0..1, storm 0..1, inside 0..1, slide 0..1, height above the hollows 0..1
    if (!this.ctx) return;
    const t = this.ctx.currentTime,
      set = (p, v, k = 0.4) => p.setTargetAtTime(v, t, k),
      o = 1 - 0.8 * s.inside;
    set(this.low.g, (0.1 + 0.34 * s.gust + 0.7 * s.storm) * (1 - 0.45 * s.inside));
    set(this.low.f, 130 + 180 * s.gust + 160 * s.storm);
    set(this.mid.g, (0.02 + 0.22 * s.gust * s.gust * (0.4 + 0.6 * s.high) + 0.5 * s.storm) * o);
    set(this.mid.f, 330 + 420 * s.gust);
    set(this.hiss.g, (0.05 * s.gust * s.gust + 0.5 * s.storm) * o);
    set(this.slip.g, 0.8 * s.slide, 0.12);
    set(this.humG.gain, 0.1 * s.hum, 0.9);
  }
  // Water and weather, each 0..1: a river near by, a fall, leaves in the wind, rain.
  outdoors({ river = 0, fall = 0, leaves = 0, rain = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime,
      set = (p, v) => p.setTargetAtTime(v, t, 0.5);
    set(this.wash.g, 0.16 * river + 1.1 * fall);
    set(this.wash.f, 700 - 330 * fall);
    set(this.spray.g, 0.018 * river + 0.13 * fall);
    set(this.leaves.g, 0.11 * leaves);
    set(this.drops.g, 0.16 * rain);
  }
  // A bird, from its size and a number that stays its own: a few notes that slide. kind: song or alarm. near 0..1.
  bird(kind, size, own, near, pan = 0) {
    const c = this.ctx;
    if (!c || near < 0.02) return;
    const t = c.currentTime + 0.02,
      out = c.createGain(),
      p = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    if (p.pan) p.pan.value = pan;
    out.gain.value = near * 0.05;
    out.connect(p);
    p.connect(this.out);
    const w = c.createGain();
    w.gain.value = 0.5;
    p.connect(w);
    w.connect(this.verb);
    const base = (size > 0.8 ? 620 : 2100 + 1700 * own) * (size > 0.45 && size <= 0.8 ? 0.6 : 1),
      n = kind === 'alarm' ? 3 + Math.floor(own * 4) : 2 + Math.floor(own * 5),
      gap = kind === 'alarm' ? 0.09 : 0.13 + 0.1 * ((own * 7) % 1);
    let at = t;
    for (let i = 0; i < n; i++) {
      const o = c.createOscillator(),
        g = c.createGain(),
        k = (own * (i + 3) * 17.3) % 1,
        f = base * (kind === 'alarm' ? 1.15 : 0.85 + 0.5 * k),
        len = gap * (0.45 + 0.5 * k) * (size > 0.8 ? 3 : 1);
      o.frequency.setValueAtTime(f, at);
      o.frequency.exponentialRampToValueAtTime(f * (k > 0.5 ? 1.28 : 0.78), at + len);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(1, at + len * 0.2);
      g.gain.linearRampToValueAtTime(0, at + len);
      o.connect(g);
      g.connect(out);
      o.start(at);
      o.stop(at + len + 0.02);
      at += gap * (size > 0.8 ? 2.6 : 1) * (0.9 + 0.3 * k);
    }
  }
  // Something burning close by, 0..1: a low flutter, and a crackle now and then.
  burn(k) {
    const c = this.ctx;
    if (!c || (k <= 0 && !this.fire)) return;
    const t = c.currentTime;
    if (!this.fire) {
      const s = c.createBufferSource(),
        f = c.createBiquadFilter(),
        g = (this.fire = c.createGain());
      g.gain.value = 0;
      s.buffer = this.noise;
      s.loop = true;
      s.playbackRate.value = 0.8;
      f.type = 'lowpass';
      f.frequency.value = 520;
      s.connect(f).connect(g).connect(this.out);
      s.start(0, 2);
    }
    this.fire.gain.setTargetAtTime(k * (0.1 + 0.05 * Math.sin(t * 9) * Math.sin(t * 5.3)), t, 0.06);
    if (Math.random() < k * 0.1) {
      const s = c.createBufferSource(),
        f = c.createBiquadFilter(),
        g = c.createGain();
      s.buffer = this.noise;
      f.type = 'bandpass';
      f.frequency.value = 1500 + 2600 * Math.random();
      f.Q.value = 2.5;
      g.gain.setValueAtTime(k * (0.15 + 0.35 * Math.random() ** 3), t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.03 + 0.03 * Math.random());
      s.connect(f).connect(g).connect(this.out);
      s.start(t, Math.random() * 6);
      s.stop(t + 0.08);
    }
  }
  thunder(d, loud = 1) {
    // near ones crack, far ones roll
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime,
      k = Math.min(1, d / 1800),
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain(),
      len = 2.4 + 5 * k;
    s.buffer = this.noise;
    s.playbackRate.value = 0.55 + 0.2 * Math.random();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(4200 * (1 - k) ** 2 + 260, t);
    f.frequency.exponentialRampToValueAtTime(70, t + len);
    const v = 2.6 * loud * (1 - 0.72 * k);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.01 + 0.5 * k);
    for (let i = 1; i < 6; i++)
      g.gain.linearRampToValueAtTime(
        v * (1 - i / 6) * (0.35 + 0.8 * Math.random()),
        t + 0.05 + (len * i) / 6,
      );
    g.gain.linearRampToValueAtTime(0, t + len);
    s.connect(f);
    f.connect(g);
    g.connect(this.out);
    const w = c.createGain();
    w.gain.value = 0.5;
    g.connect(w);
    w.connect(this.verb);
    s.start(t, Math.random() * 3, len + 0.1);
  }
  // Something electric, close by: a dry snap with a buzz after it.
  zap(v = 1, pan = 0) {
    const c = this.ctx;
    if (!c || v < 0.02) return;
    const t = c.currentTime + 0.01,
      p = c.createStereoPanner(),
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    p.pan.value = pan;
    p.connect(this.out);
    p.connect(this.verb);
    s.buffer = this.noise;
    s.playbackRate.value = 1.7;
    f.type = 'highpass';
    f.frequency.setValueAtTime(3800, t);
    f.frequency.exponentialRampToValueAtTime(900, t + 0.3);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.9 * v, t + 0.004);
    for (let i = 1; i < 9; i++)
      g.gain.linearRampToValueAtTime(0.5 * v * (1 - i / 9) * Math.random(), t + 0.02 + i * 0.035);
    g.gain.linearRampToValueAtTime(0, t + 0.4);
    s.connect(f).connect(g).connect(p);
    s.start(t, Math.random() * 5);
    s.stop(t + 0.45);
  }
  // Stone dragged over stone, for so many seconds, and what it does when it stops.
  grind(len = 5, v = 1) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + 0.02,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain(),
      n = Math.ceil(len * 11),
      w = c.createGain();
    s.buffer = this.noise;
    s.loop = true;
    s.playbackRate.value = 0.5;
    f.type = 'bandpass';
    f.frequency.value = 210;
    f.Q.value = 0.8;
    g.gain.setValueAtTime(0, t);
    for (let i = 1; i < n; i++) {
      const k = i / n;
      g.gain.linearRampToValueAtTime(
        v * 1.5 * Math.min(1, k * 8) * (0.45 + 0.55 * Math.random() ** 2),
        t + k * len,
      );
      f.frequency.linearRampToValueAtTime(150 + 160 * Math.random(), t + k * len);
    }
    g.gain.linearRampToValueAtTime(0, t + len + 0.1);
    s.connect(f);
    f.connect(g);
    g.connect(this.out);
    w.gain.value = 0.5;
    g.connect(w);
    w.connect(this.verb);
    s.start(t, Math.random() * 3);
    s.stop(t + len + 0.2);
  }
  // An open hand, or a bare foot, coming down on something that gives. pan: -1 to 1.
  slap(v = 1, pan = 0) {
    const c = this.ctx;
    if (!c || v < 0.02) return;
    const t = c.currentTime + 0.005,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain(),
      p = c.createStereoPanner();
    s.buffer = this.noise;
    s.playbackRate.value = 0.7 + 0.5 * Math.random();
    f.type = 'bandpass';
    f.Q.value = 0.9;
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(190, t + 0.07);
    p.pan.value = pan;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.5 * v, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.13);
    s.connect(f).connect(g).connect(p);
    p.connect(this.out);
    p.connect(this.verb);
    s.start(t, Math.random() * 5);
    s.stop(t + 0.16);
  }
  thud(v = 1) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime,
      o = c.createOscillator(),
      g = c.createGain();
    o.frequency.setValueAtTime(78, t);
    o.frequency.exponentialRampToValueAtTime(31, t + 0.5);
    g.gain.setValueAtTime(0.9 * v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    o.connect(g);
    g.connect(this.out);
    g.connect(this.verb);
    o.start(t);
    o.stop(t + 1.2);
  }
  // kind: sand, gravel or stone. loud: 1 is an ordinary step.
  // Iron on iron, or on something softer: loud 0..1.
  clang(loud, pan = 0) {
    const c = this.ctx;
    if (!c || loud < 0.02) return;
    const t = c.currentTime + 0.01,
      g = c.createGain(),
      p = c.createStereoPanner(),
      k = 0.85 + 0.3 * Math.random();
    p.pan.value = pan;
    g.gain.setValueAtTime(0.16 * loud, t);
    g.gain.exponentialRampToValueAtTime(0.0004, t + 0.5);
    g.connect(p).connect(this.out);
    for (const f of [1130, 1870, 2960]) {
      const o = c.createOscillator(),
        h = c.createGain();
      o.type = 'triangle';
      o.frequency.value = f * k;
      h.gain.value = 0.3;
      o.connect(h).connect(g);
      o.start(t);
      o.stop(t + 0.52);
    }
    const s = c.createBufferSource(),
      n = c.createGain();
    s.buffer = this.noise;
    s.playbackRate.value = 0.5;
    n.gain.setValueAtTime(0.5 * loud, t);
    n.gain.exponentialRampToValueAtTime(0.0004, t + 0.09);
    s.connect(n).connect(p);
    s.start(t, Math.random() * 5);
    s.stop(t + 0.1);
  }
  whoosh() {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.noise;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(260, t);
    f.frequency.exponentialRampToValueAtTime(1300, t + 0.26);
    f.frequency.exponentialRampToValueAtTime(200, t + 0.7);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.55, t + 0.24);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random() * 5);
    s.stop(t + 0.8);
  } // a flame swung through the air
  swish() {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.noise;
    f.type = 'bandpass';
    f.Q.value = 1.6;
    f.frequency.setValueAtTime(500, t + 0.1);
    f.frequency.exponentialRampToValueAtTime(1900, t + 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.24);
    g.gain.linearRampToValueAtTime(0.0001, t + 0.42);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random() * 5);
    s.stop(t + 0.45);
  }
  step(kind, loud, how) {
    this.steps?.play(kind, loud, how);
  }
  pluck(freq, when, v, pan = 0) {
    // one string
    const c = this.ctx,
      t = c.currentTime + when,
      p = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    if (p.pan) p.pan.value = pan;
    p.connect(this.out);
    p.connect(this.verb);
    [
      [1, 1, 3.4],
      [2.003, 0.42, 2.0],
      [3.01, 0.2, 1.1],
      [4.03, 0.09, 0.6],
    ].forEach(([m, a, d]) => {
      const o = c.createOscillator(),
        g = c.createGain();
      o.frequency.value = freq * m;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v * a, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g);
      g.connect(p);
      o.start(t);
      o.stop(t + d + 0.1);
    });
  }
  // Their tune. Seven notes, and the last one is always missing.
  tune(v = 0.16, pan = 0, odd = 0) {
    if (!this.ctx) return;
    const base = 146.83,
      seq = [0, 7, 5, 9, 7, 2],
      at = [0, 0.9, 1.35, 2.25, 3.6, 4.5];
    seq.forEach((n, i) =>
      this.pluck(
        base * 2 ** ((n + (odd && i === 3 ? -1 : 0)) / 12) * (i % 2 ? 1 : 1),
        at[i] * 1.15,
        v * (0.75 + 0.25 * Math.random()),
        pan,
      ),
    );
    this.pluck(base / 2, 0, v * 0.8, pan);
  }
  quiet(dt, odd) {
    // long gaps, then a phrase or two
    if (!this.ctx) return;
    this.nextNote -= dt;
    if (this.nextNote > 0) return;
    this.nextNote = 55 + Math.random() * 90;
    const S = [0, 2, 5, 7, 9, 12, 14],
      b = 146.83;
    let t = 0,
      k = 2 + ((Math.random() * 3) | 0);
    const n = 3 + ((Math.random() * 4) | 0);
    for (let i = 0; i < n; i++) {
      this.pluck(
        b * 2 ** ((S[k] - (odd > 0.5 && Math.random() < 0.3 ? 1 : 0)) / 12),
        t,
        0.06 + 0.04 * Math.random(),
        Math.random() - 0.5,
      );
      k = Math.min(6, Math.max(0, k + (Math.random() < 0.6 ? -1 : 2)));
      t += 0.7 + Math.random() * 1.6;
    }
  }
}
