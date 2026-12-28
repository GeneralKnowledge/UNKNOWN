// The building as it sounds: the hum of its lamps, steps on its floors, doors, and what goes on in other rooms,
// which reaches you by whatever doorways lie between (base/hear.js).
import { Sound } from 'base/sound.js';
import { Ears } from 'base/hear.js';

export class Halls extends Sound {
  constructor(graph) {
    super();
    this.graph = graph;
    this.steady = new Map();
  }
  start() {
    const had = !!this.ctx;
    super.start();
    if (had || !this.ctx) return;
    const c = this.ctx;
    this.far = 9;
    this.ears = new Ears(c, this.out, this.verb, this.graph);
    this.mains = c.createGain();
    this.mains.gain.value = 0;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 210;
    f.Q.value = 0.6;
    f.connect(this.mains);
    this.mains.connect(this.out);
    for (const [hz, v] of [
      [100, 0.5],
      [200, 0.35],
      [300.4, 0.14],
      [401, 0.06],
    ]) {
      const o = c.createOscillator(),
        g = c.createGain();
      o.type = 'triangle';
      o.frequency.value = hz;
      g.gain.value = v;
      o.connect(g);
      g.connect(f);
      o.start();
    }
  }
  listen(dt, ear) {
    this.ears?.update(dt, ear);
  }
  // lit 0..1; big: how large the room is, 0..1; damp: a room of cloth and carpet, 0..1
  room({ lit, big, damp }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime,
      set = (p, v, k = 0.5) => p.setTargetAtTime(v, t, k);
    set(this.mains.gain, 0.03 * lit * (1 - 0.4 * damp));
    set(this.low.g, 0.06 + 0.08 * big);
    set(this.low.f, 95);
    set(this.mid.g, 0.008);
    set(this.hiss.g, 0);
    set(this.slip.g, 0);
    set(this.verbG.gain, (0.06 + 0.75 * big) * (1 - 0.8 * damp));
  }
  // Rooms that are never quiet: [{ id, kind, x, y, z }]. Machinery and water can be found by ear.
  going(list) {
    if (!this.ears) return;
    const c = this.ctx,
      on = new Set(list.map(r => r.id));
    for (const [id, s] of this.steady)
      if (!on.has(id)) {
        s.nodes.forEach(n => n.stop());
        s.v.stop();
        this.steady.delete(id);
      }
    for (const r of list) {
      if (this.steady.has(r.id)) continue;
      const v = this.ears.voice(
          { room: r.id, x: r.x, y: r.y, z: r.z },
          { gain: r.kind === 'plant' ? 0.5 : 0.3, near: 3, reach: 50 },
        ),
        nodes = [],
        loop = (type, hz, q, g) => {
          const s = c.createBufferSource(),
            f = c.createBiquadFilter(),
            a = c.createGain();
          s.buffer = this.noise;
          s.loop = true;
          f.type = type;
          f.frequency.value = hz;
          f.Q.value = q;
          a.gain.value = g;
          s.connect(f);
          f.connect(a);
          a.connect(v.in);
          s.start(0, Math.random() * 5);
          nodes.push(s);
          return a;
        };
      if (r.kind === 'plant') {
        loop('lowpass', 160, 0.5, 0.9);
        for (const [hz, g] of [
          [49, 0.22],
          [98.5, 0.12],
          [147, 0.05],
        ]) {
          const o = c.createOscillator(),
            a = c.createGain();
          o.type = 'sawtooth';
          o.frequency.value = hz + (r.id % 7) * 0.6;
          a.gain.value = g * 0.5;
          o.connect(a);
          a.connect(v.in);
          o.start();
          nodes.push(o);
        }
      } else {
        const a = loop('bandpass', 620, 0.6, 0.25),
          l = c.createOscillator(),
          d = c.createGain();
        l.frequency.value = 0.21;
        d.gain.value = 0.14;
        l.connect(d);
        d.connect(a.gain);
        l.start();
        nodes.push(l);
      }
      this.steady.set(r.id, { v, nodes });
    }
  }
  #hit(to, f, len, v, at = 0, dull = 9000, q = 1) {
    const c = this.ctx,
      t = c.currentTime + at,
      s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      l = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.noise;
    s.playbackRate.value = 1 + Math.random() * 0.2;
    b.type = 'bandpass';
    b.frequency.value = f;
    b.Q.value = q;
    l.type = 'lowpass';
    l.frequency.value = dull;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(b);
    b.connect(l);
    l.connect(g);
    g.connect(to);
    s.start(t, Math.random() * 4, len + 0.1);
  }
  #tone(to, f0, f1, len, v, at = 0) {
    const c = this.ctx,
      t = c.currentTime + at,
      o = c.createOscillator(),
      g = c.createGain();
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g);
    g.connect(to);
    o.start(t);
    o.stop(t + len + 0.1);
  }
  #from(place, seconds, o) {
    const v = this.ears.voice(place, o);
    v.stop(seconds);
    return v.in;
  }
  latch(place, metal) {
    if (!this.ears) return;
    const n = this.#from(place, 1.5);
    this.#hit(n, 1900, 0.05, 0.5, 0, 6000, 2);
    this.#hit(n, 900, 0.07, 0.6, 0.06, 3000, 2);
    this.#hit(n, 260, 0.5, 0.25, 0.1, 700);
    if (metal) this.#tone(n, 330, 300, 0.5, 0.012, 0.05);
  }
  close(place) {
    if (!this.ears) return;
    const n = this.#from(place, 1.5, { near: 4 });
    this.#hit(n, 120, 0.28, 2.0, 0, 500, 0.8);
    this.#hit(n, 1500, 0.05, 0.5, 0.03, 3500, 2);
  }
  chalk() {
    if (!this.ctx) return;
    for (let i = 0; i < 3; i++) this.#hit(this.out, 3600 + 500 * i, 0.13, 0.35, i * 0.17, 9000, 1.4);
  }
  // The walker's own hands: 'apart', 'box', 'hammer' or 'latch'.
  work(kind) {
    if (!this.ctx) return;
    const o = this.out,
      r = Math.random;
    if (kind === 'hammer')
      for (let i = 0; i < 3; i++) {
        const t = i * (0.24 + 0.03 * r());
        this.#hit(o, 420 + 60 * r(), 0.09, 0.8, t, 2600, 1.6);
        this.#hit(o, 2300, 0.03, 0.25, t, 5000, 2);
      }
    else if (kind === 'apart') {
      this.#tone(o, 190 + 40 * r(), 150, 0.16, 0.05);
      for (let i = 0; i < 4; i++)
        this.#hit(o, 700 + 900 * r(), 0.05 + 0.05 * r(), 0.45, 0.05 + i * 0.09 + 0.04 * r(), 3500, 2);
      this.#hit(o, 170, 0.2, 0.9, 0.42, 900);
    } else if (kind === 'latch') {
      this.#hit(o, 2100, 0.04, 0.45, 0, 6000, 3);
      this.#hit(o, 1100, 0.07, 0.5, 0.09, 4000, 2);
    } else {
      this.#hit(o, 900, 0.12, 0.35, 0, 2600, 0.8);
      this.#hit(o, 260, 0.14, 0.7, 0.13, 900);
    }
  }
  // Every so often something happens in one of these rooms: [{ id, kind, x, y, z }].
  distant(dt, rooms) {
    if (!this.ears || !rooms.length) return;
    this.far -= dt;
    if (this.far > 0) return;
    this.far = 20 + Math.random() * 45;
    const r = rooms[Math.floor(Math.random() * rooms.length)],
      at = { room: r.id, x: r.x, y: r.y + 1, z: r.z },
      k = Math.random(),
      O = { near: 7, reach: 90 };
    if (k < 0.25 && ['office', 'waiting', 'sitting'].includes(r.kind)) {
      const n = 5 + Math.floor(Math.random() * 5),
        to = this.#from(at, n * 4.2 + 2, { ...O, gain: 0.8 });
      this.far += n * 4;
      for (let i = 0; i < n; i++)
        for (const b of [0, 0.62])
          for (let j = 0; j < 9; j++) {
            this.#tone(to, 1180, 1176, 0.1, 0.1, i * 4.1 + b + j * 0.047);
            this.#tone(to, 1490, 1484, 0.08, 0.06, i * 4.1 + b + j * 0.047);
          }
    } // a telephone
    else if (k < 0.45) {
      const to = this.#from(at, 2, O);
      this.#hit(to, 110, 0.5, 2.6, 0, 900);
      this.#hit(to, 300, 0.25, 1.0, 0.04, 2000);
    } // a door
    else if (k < 0.72) {
      const n = 5 + Math.floor(Math.random() * 7),
        gap = 0.52 + Math.random() * 0.16,
        to = this.#from(at, n * gap + 1, O);
      for (let i = 0; i < n; i++) {
        const v = Math.sin((Math.PI * (i + 1)) / (n + 1));
        this.#hit(to, 190 + 40 * (i % 2), 0.12, 1.4 * v, i * gap, 1500);
        this.#hit(to, 1300, 0.03, 0.3 * v, i * gap, 4000);
      }
    } // someone walking
    else if (k < 0.9) {
      const to = this.#from(at, 4, O);
      for (let i = 0; i < 3 + Math.random() * 3; i++) {
        const f = 210 + 60 * (i % 2);
        this.#tone(to, f, f * 0.985, 0.9, 0.1, i * (0.3 + 0.2 * Math.random()));
      }
    } // a pipe
    else this.#tone(this.#from(at, 5, O), 62, 48, 3.5, 0.3); // something large settling
  }
}
