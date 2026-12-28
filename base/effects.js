// Short sounds for things that happen in a game: a jump, a find, a hit. Made here, like the rest of the sound.
// new Effects(sound).play('jump', { pan, far }): far is how many metres away it happened.
const N = {
  // kind: list of [wave or 'noise', from Hz, to Hz, seconds, loudness, starts after]
  jump: [['triangle', 260, 520, 0.16, 0.1]],
  land: [['noise', 420, 160, 0.1, 0.1]],
  bump: [['noise', 300, 90, 0.14, 0.16]],
  flap: [['noise', 900, 260, 0.17, 0.05]],
  gem: [
    ['sine', 880, 880, 0.1, 0.1],
    ['sine', 1318, 1318, 0.26, 0.1, 0.07],
  ],
  heart: [
    ['sine', 523, 523, 0.12, 0.09],
    ['sine', 784, 784, 0.25, 0.09, 0.09],
  ],
  throw: [
    ['square', 720, 210, 0.11, 0.035],
    ['noise', 2400, 700, 0.07, 0.03],
  ],
  spit: [['sine', 190, 420, 0.22, 0.09]],
  strike: [['noise', 1500, 400, 0.08, 0.12]],
  beat: [
    ['square', 330, 70, 0.26, 0.05],
    ['noise', 900, 120, 0.25, 0.14],
  ],
  hurt: [
    ['sawtooth', 210, 80, 0.28, 0.08],
    ['noise', 600, 150, 0.2, 0.14],
  ],
  fall: [['sine', 520, 90, 0.5, 0.1]],
  back: [['sine', 330, 440, 0.18, 0.06]],
  arch: [
    ['triangle', 659, 659, 0.1, 0.09],
    ['triangle', 988, 988, 0.22, 0.09, 0.09],
  ],
  wrong: [
    ['triangle', 196, 185, 0.2, 0.1],
    ['triangle', 156, 147, 0.3, 0.1, 0.14],
  ],
  shut: [
    ['triangle', 220, 220, 0.14, 0.08],
    ['triangle', 220, 220, 0.14, 0.08, 0.2],
  ],
  tick: [['sine', 1000, 1000, 0.04, 0.07]],
  won: [
    [523, 0],
    [659, 0.13],
    [784, 0.26],
    [1047, 0.39],
    [784, 0.58],
    [1047, 0.7],
  ].map(([f, t]) => ['triangle', f, f, 0.42, 0.11, t]),
  lost: [
    [392, 0],
    [330, 0.2],
    [262, 0.4],
  ].map(([f, t]) => ['triangle', f, f * 0.98, 0.45, 0.1, t]),
};
export class Effects {
  constructor(sound) {
    this.sound = sound;
    this.last = {};
  }
  note(i) {
    this.#one(['triangle', 392 * 2 ** ([0, 4, 7, 12, 16][i % 5] / 12), 0, 0.7, 0.14], 1, 0);
  } // one of a rising row
  play(kind, { pan = 0, far = 0 } = {}) {
    const c = this.sound.ctx,
      l = N[kind];
    if (!c || !l || c.state !== 'running') return;
    if (c.currentTime - (this.last[kind] ?? -1) < 0.05) return;
    this.last[kind] = c.currentTime;
    const k = 1 / (1 + (far / 14) ** 2);
    if (k > 0.03) for (const q of l) this.#one(q, k, pan);
  }
  #one([wave, a, b, len, loud, wait = 0], k, pan) {
    const { ctx: c, out, noise } = this.sound;
    if (!c) return;
    const t = c.currentTime + 0.005 + wait,
      g = c.createGain();
    let s;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(loud * k, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0002, t + len);
    if (wave === 'noise') {
      s = c.createBufferSource();
      s.buffer = noise;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 0.8;
      f.frequency.setValueAtTime(a, t);
      f.frequency.exponentialRampToValueAtTime(b, t + len);
      s.connect(f);
      f.connect(g);
      g.gain.linearRampToValueAtTime(loud * k * 4, t + 0.008);
      s.start(t, Math.random() * 4, len + 0.05);
    } else {
      s = c.createOscillator();
      s.type = wave;
      s.frequency.setValueAtTime(a, t);
      if (b) s.frequency.exponentialRampToValueAtTime(b, t + len);
      s.connect(g);
      s.start(t);
      s.stop(t + len + 0.05);
    }
    if (c.createStereoPanner && pan) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      g.connect(p);
      p.connect(out);
    } else g.connect(out);
  }
}
