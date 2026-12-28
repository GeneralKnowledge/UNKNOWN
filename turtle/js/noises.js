// Everything on the beach that makes a noise, made here from noise and tones.
const R = (a, b) => a + (b - a) * Math.random();
export class Noises {
  constructor(sound) {
    this.sound = sound;
    this.last = {};
  }
  // Loudness and side of a place as heard from the eye.
  #from(at, reach) {
    const { eye } = this,
      dx = at.x - eye.x,
      dy = (at.y ?? eye.y) - eye.y,
      dz = at.z - eye.z,
      d = Math.hypot(dx, dy, dz);
    return {
      near: 1 / (1 + (d / reach) ** 1.7),
      pan: Math.max(
        -0.85,
        Math.min(0.85, d < 0.5 ? 0 : (dx * Math.cos(eye.yaw) - dz * Math.sin(eye.yaw)) / d),
      ),
    };
  }
  #out(at, reach, loud, far = 0.25) {
    const c = this.sound.ctx;
    if (!c || c.state !== 'running') return null;
    const { near, pan } = at ? this.#from(at, reach) : { near: 1, pan: 0 };
    if (near * loud < 0.004) return null;
    const g = c.createGain(),
      p = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    g.gain.value = near * loud;
    if (p.pan) p.pan.value = pan;
    g.connect(p);
    p.connect(this.sound.out);
    if (far) {
      const w = c.createGain();
      w.gain.value = far;
      p.connect(w);
      w.connect(this.sound.verb);
    }
    return { c, g, t: c.currentTime + 0.005 };
  }
  // rub: filtered noise with a shape. tone: a pitch that slides.
  #rub(o, at, len, type, f0, f1, q, v, rise = 0.01) {
    const { c, g } = o,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      e = c.createGain(),
      t = o.t + at;
    s.buffer = this.sound.noise;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + len);
    e.gain.setValueAtTime(0, t);
    e.gain.linearRampToValueAtTime(v * 4, t + rise);
    e.gain.exponentialRampToValueAtTime(0.0008, t + len);
    s.connect(f);
    f.connect(e);
    e.connect(g);
    s.start(t, Math.random() * 5);
    s.stop(t + len + 0.02);
  }
  #tone(o, at, len, kind, f0, f1, v, { mid = null, q = 0, form = 0, rise = 0.012 } = {}) {
    const { c, g } = o,
      s = c.createOscillator(),
      e = c.createGain(),
      t = o.t + at;
    s.type = kind;
    s.frequency.setValueAtTime(f0, t);
    if (mid) s.frequency.exponentialRampToValueAtTime(mid, t + len * 0.35);
    s.frequency.exponentialRampToValueAtTime(f1, t + len);
    e.gain.setValueAtTime(0, t);
    e.gain.linearRampToValueAtTime(v, t + rise);
    e.gain.setValueAtTime(v, t + Math.max(rise, len * 0.6));
    e.gain.linearRampToValueAtTime(0, t + len);
    let h = s;
    if (form) {
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = form;
      f.Q.value = q;
      s.connect(f);
      h = f;
    }
    h.connect(e);
    e.connect(g);
    s.start(t);
    s.stop(t + len + 0.02);
  }
  cry(at, how = 'far') {
    // a gull: a long falling call, a laugh, or right on top of you
    const o = this.#out(at, how === 'dive' ? 70 : 60, how === 'dive' ? 0.5 : 0.3, 0.5);
    if (!o) return;
    const p = R(0.88, 1.06),
      one = (t, l, a, b, c, v) => {
        for (const [k, u] of [
          [1, 1],
          [1.007, 0.6],
        ])
          this.#tone(o, t, l, 'sawtooth', a * p * k, c * p * k, v * u * 0.5, {
            mid: b * p * k,
            form: 2300 * p,
            q: 1.1,
            rise: 0.02,
          });
        this.#tone(o, t, l, 'triangle', a * p, c * p, v * 0.35, { mid: b * p });
      };
    if (how === 'dive') {
      one(0, 0.95, 900, 1550, 1150, 1);
      this.#rub(o, 0, 1.3, 'bandpass', 500, 1900, 0.8, 0.22, 0.8);
    } else if (how === 'laugh') {
      for (let i = 0; i < 6; i++)
        one(i * 0.21, 0.17, 1000 - i * 25, 1320 - i * 40, 820 - i * 25, 0.8 - i * 0.07);
    } else {
      one(0, 0.55, 780, 1250, 900, 0.7);
      one(0.65, 0.4, 820, 1150, 820, 0.5);
    }
  }
  flap(at) {
    const o = this.#out(at, 26, 0.22, 0);
    if (o) this.#rub(o, 0, 0.32, 'lowpass', 520, 190, 0.6, 0.5, 0.1);
  }
  // A blast, in the order it reaches you: the crack, the blow in the chest, the roar, then everything it threw up coming down.
  // Far ones arrive late and dull, with the roll left and the edge gone. wet: it went off in the sea.
  boom(at, wet = false) {
    const { ctx: c, out, verb } = this.sound,
      { eye } = this;
    if (!c || c.state !== 'running') return;
    const now = c.currentTime;
    this.booms = (this.booms ?? []).filter(t => t > now);
    const d = Math.hypot(at.x - eye.x, (at.y ?? 0) - eye.y, at.z - eye.z);
    if (d > 260 || this.booms.length > (d > 60 ? 2 : 5)) return;
    this.booms.push(now + 1.6);
    if (!this.white) {
      const n = c.sampleRate * 2,
        w = (this.white = c.createBuffer(1, n, c.sampleRate)),
        q = w.getChannelData(0);
      for (let i = 0; i < n; i++) q[i] = Math.random() * 2 - 1;
      this.bend = new Float32Array(513).map((_, i) => Math.tanh((i / 256 - 1) * 2.6));
    }
    const t = now + 0.005 + d / 420,
      close = 1 / (1 + (d / 46) ** 1.5),
      k = R(0.85, 1.15),
      size = R(0.85, 1.15),
      pan = this.#from(at, 1).pan,
      N = (kind, props) => Object.assign(c[`create${kind}`](), props);
    const inn = c.createGain(),
      hard = N('WaveShaper', { curve: this.bend }),
      dull = N('BiquadFilter', { type: 'lowpass' }),
      vol = c.createGain(),
      side = c.createStereoPanner ? c.createStereoPanner() : c.createGain(),
      echo = c.createGain();
    dull.frequency.value = (wet ? 5200 : 15000) * Math.exp(-d / 42) + 260;
    dull.Q.value = 0.4;
    vol.gain.value = 0.26 * close * size;
    if (side.pan) side.pan.value = pan * Math.min(1, d / 14) * 0.8;
    echo.gain.value = 0.18 + 0.5 * Math.min(1, d / 90);
    inn.connect(hard);
    hard.connect(dull);
    dull.connect(vol);
    vol.connect(side);
    side.connect(out);
    side.connect(echo);
    echo.connect(verb);
    const rub = (to, buffer, at0, len, type, f0, f1, q, v, rise = 0.002, curve = 1) => {
      const s = N('BufferSource', { buffer, loop: true }),
        f = N('BiquadFilter', { type }),
        e = c.createGain(),
        T = t + at0;
      f.Q.value = q;
      f.frequency.setValueAtTime(f0, T);
      f.frequency.exponentialRampToValueAtTime(f1, T + len * curve);
      e.gain.setValueAtTime(0, T);
      e.gain.linearRampToValueAtTime(v, T + rise);
      e.gain.setTargetAtTime(0, T + rise, len / 4.6);
      s.connect(f);
      f.connect(e);
      e.connect(to);
      s.start(T, Math.random() * 1.5);
      s.stop(T + len * 1.5);
    };
    const sub = (at0, len, f0, f1, v, type = 'sine') => {
      const o = N('Oscillator', { type }),
        e = c.createGain(),
        T = t + at0;
      o.frequency.setValueAtTime(f0 * k, T);
      o.frequency.exponentialRampToValueAtTime(f1 * k, T + len * 0.45);
      e.gain.setValueAtTime(0, T);
      e.gain.linearRampToValueAtTime(v, T + 0.004);
      e.gain.setTargetAtTime(0, T + len * 0.12, len / 4);
      o.connect(e);
      e.connect(inn);
      o.start(T);
      o.stop(T + len * 1.4);
    };
    const { white } = this,
      red = this.sound.noise,
      near = d < 70;
    if (near) {
      rub(dull, white, 0, 0.09, 'highpass', wet ? 700 : 1500, 900, 0.3, wet ? 0.4 : 1.2, 0.001);
      rub(dull, white, 0.012, 0.22, 'bandpass', 2600 * k, 700, 0.6, wet ? 0.7 : 2.0);
    } // the crack
    sub(0, 1.15, 170, 31, 0.95);
    sub(0.004, 0.32, 95, 48, 0.5, 'triangle');
    rub(dull, white, 0.004, 0.75, 'bandpass', 900 * k, 260, 0.7, wet ? 1.5 : 2.6, 0.006); // the middle of it is what a phone can play
    rub(inn, white, 0.006, wet ? 0.7 : 1.0, 'lowpass', wet ? 1900 : 5200 * k, 110, 0.7, 1.5, 0.004, 0.7);
    rub(inn, white, 0.075 * k, 0.55, 'lowpass', 1500, 130, 0.9, 0.8, 0.012); // the blow, and the second one the ground gives back
    rub(vol, red, 0.1, 3.4, 'lowpass', 260, 62, 0.7, 6.5, 0.16);
    rub(vol, red, 0.55, 2.2, 'lowpass', 150, 70, 1.2, 3.2, 0.35); // the roll
    if (!near) return;
    if (wet) {
      rub(vol, white, 0.1, 1.0, 'bandpass', 700, 2200, 0.5, 0.8, 0.22);
      rub(vol, white, 0.95, 1.5, 'bandpass', 2400, 900, 0.4, 0.8, 0.28);
      for (let i = 0; i < 9; i++) {
        const T = 0.5 + i * 0.09 + R(0, 0.06),
          f = R(120, 420);
        sub(T, 0.09, f, f * 1.8, 0.1);
      }
    } // the column going up, and falling back
    else {
      rub(vol, white, 0.35, 2.3, 'highpass', 2300, 4200, 0.3, 0.16, 0.55);
      for (let i = 0, n = d < 30 ? 22 : 9; i < n; i++) {
        const u = i / n;
        rub(
          vol,
          white,
          0.45 + 1.5 * u ** 1.4 + R(0, 0.08),
          R(0.03, 0.09),
          i % 4 ? 'bandpass' : 'lowpass',
          i % 4 ? R(700, 3400) : R(200, 420),
          i % 4 ? 600 : 90,
          i % 4 ? 2.2 : 0.8,
          (i % 4 ? 1.1 : 2.6) * R(0.3, 1) * (1 - 0.6 * u),
          0.002,
        );
      }
    } // sand and lumps
    if (d < 9) {
      const o = N('Oscillator', { type: 'sine' }),
        e = c.createGain();
      o.frequency.value = 3650;
      e.gain.setValueAtTime(0, t);
      e.gain.linearRampToValueAtTime(0.022, t + 0.05);
      e.gain.setTargetAtTime(0, t + 0.3, 0.5);
      o.connect(e);
      e.connect(out);
      o.start(t);
      o.stop(t + 2.6);
      this.deaf = 1;
    } // right on top of you: ears ring
  }
  bubble(at, n = 3) {
    const o = this.#out(at, 9, 0.22, 0.05);
    if (o)
      for (let i = 0; i < n; i++) {
        const f = R(260, 760);
        this.#tone(o, i * R(0.05, 0.11), R(0.05, 0.09), 'sine', f, f * R(1.5, 2.2), 0.5);
      }
  }
  stroke(at, v = 1) {
    const o = this.#out(at, 9, 0.16 * v, 0);
    if (o) this.#rub(o, 0, 0.5, 'bandpass', 260, 520, 0.7, 0.6, 0.16);
  }
  fizz(at) {
    const o = this.#out(at, 22, 0.55, 0.1);
    if (!o) return;
    this.#rub(o, 0, 1.5, 'highpass', 1800, 4200, 0.4, 0.13, 1.2);
    for (let i = 0; i < 16; i++) {
      const f = R(160, 340) * (1 + i * 0.05);
      this.#tone(o, i * 0.09 + R(0, 0.03), 0.07, 'sine', f, f * 2.1, 0.32);
    }
  }
  splash(at, big = 1) {
    const o = this.#out(at, 16 * big, 0.35 * big, 0.1);
    if (o) {
      this.#rub(o, 0, 0.5 * big, 'bandpass', 900, 420, 0.5, 0.5, 0.012);
      this.#rub(o, 0.05, 0.7 * big, 'highpass', 2400, 3300, 0.4, 0.16, 0.05);
    }
  }
  thud(at, v = 1) {
    const o = this.#out(at, 12, 0.5 * v, 0.05);
    if (o) {
      this.#tone(o, 0, 0.16, 'sine', 130, 55, 0.5);
      this.#rub(o, 0, 0.3, 'lowpass', 1500, 300, 0.5, 0.35);
    }
  }
  crack(at) {
    const o = this.#out(at, 14, 0.4, 0.1);
    if (o)
      for (let i = 0; i < 6; i++)
        this.#rub(o, i * R(0.03, 0.07), 0.04, 'bandpass', R(1800, 4200), 1500, 3, 0.7, 0.002);
  }
  click(at) {
    const o = this.#out(at, 13, 0.3, 0.05);
    if (o)
      for (let i = 0; i < 5; i++)
        this.#rub(o, i * 0.075 + R(0, 0.02), 0.025, 'bandpass', R(2100, 3000), 1700, 6, 1, 0.001);
  }
  bark(at) {
    const o = this.#out(at, 60, 0.4, 0.4);
    if (o)
      for (let i = 0; i < 3; i++)
        for (const k of [1, 1.013])
          this.#tone(o, i * 0.34, 0.2, 'sawtooth', 210 * k, 170 * k, 0.6, {
            mid: 290 * k,
            form: 640,
            q: 1.3,
          });
  }
  nip(at) {
    const o = this.#out(at, 12, 0.35, 0);
    if (o) this.#rub(o, 0, 0.05, 'bandpass', 1400, 700, 3, 0.9, 0.002);
  }
  squeak(at, n = 0, v = 1) {
    const o = this.#out(at, 18, 0.16 * v, 0.1);
    if (!o) return;
    const p = R(0.95, 1.1),
      T = [
        [
          [900, 1500, 1300],
          [1100, 1700, 1300],
        ],
        [
          [1200, 900, 700],
          [1200, 900, 700],
          [1300, 1000, 700],
        ],
        [[800, 950, 1250]],
        [
          [700, 1100, 900],
          [900, 1400, 1300],
        ],
        [[1500, 1900, 900]],
        [
          [900, 1300, 1700],
          [1200, 1600, 2100],
        ],
      ][n % 6];
    T.forEach(([a, b, c], i) => this.#tone(o, i * 0.15, 0.13, 'triangle', a * p, c * p, 1, { mid: b * p }));
  }
  joy() {
    const o = this.#out(null, 1, 0.12, 0.7);
    if (o)
      [523, 659, 784, 1047, 1319].forEach((f, i) => {
        this.#tone(o, i * 0.11, 0.7 - i * 0.05, 'triangle', f, f, 0.8, { rise: 0.01 });
      });
  }
  sad() {
    const o = this.#out(null, 1, 0.13, 0.6);
    if (o)
      [392, 370, 349, 262].forEach((f, i) =>
        this.#tone(o, i * 0.24, i === 3 ? 0.9 : 0.25, 'triangle', f, f * (i === 3 ? 0.94 : 1), 0.8),
      );
  }
}
