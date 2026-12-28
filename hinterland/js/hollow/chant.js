// The singing: people in a room under the ground, heard from further off or nearer. The voices are recordings of a choir (VOICES.txt).
// Two recordings of the same verse run side by side, one made far off and one close by, and distance goes from one to the other.
export class Chant {
  constructor(sound) {
    this.sound = sound;
    this.on = null;
    this.asked = false;
  }
  async #load() {
    this.asked = true;
    try {
      const { ctx: c, out } = this.sound,
        { NEAR, FAR, LONG } = await import('./chant-data.js'),
        read = async s => c.decodeAudioData(Uint8Array.from(atob(s), k => k.charCodeAt(0)).buffer),
        [near, far] = [await read(NEAR), await read(FAR)],
        veil = c.createBiquadFilter(),
        all = c.createGain(),
        t = c.currentTime + 0.1;
      veil.type = 'lowpass';
      veil.frequency.value = 600;
      veil.Q.value = 0.3;
      all.gain.value = 0;
      veil.connect(all);
      all.connect(out);
      const run = b => {
        const s = c.createBufferSource(),
          g = c.createGain();
        s.buffer = b;
        s.loop = true;
        s.loopStart = 0.2;
        s.loopEnd = 0.2 + LONG;
        g.gain.value = 0;
        s.connect(g);
        g.connect(veil);
        s.start(t, 0.2);
        return g;
      };
      this.on = { near: run(near), far: run(far), all, veil };
    } catch (e) {
      console.warn('no singing', e);
    }
  }
  // loud: 0 to 1. close: 0 from far off, 1 in the room with them. clear: how much earth is not in the way.
  hear(loud, close = 0, clear = 1) {
    const { sound, on } = this;
    if (!sound.ctx) return;
    if (!on) {
      if (loud > 0.001 && !this.asked) this.#load();
      return;
    }
    const t = sound.ctx.currentTime,
      set = (p, v) => p.setTargetAtTime(v, t, 0.35);
    set(on.all.gain, loud);
    set(on.near.gain, Math.sin(close * 1.5708));
    set(on.far.gain, Math.cos(close * 1.5708));
    set(on.veil.frequency, 420 * 38 ** clear);
  }
}
