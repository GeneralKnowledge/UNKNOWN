// Talking to whoever is near. The microphone is cut into scraps, packed small and given to `send`; scraps from others are
// played from where they stand, quieter the further off. Who hears whom is the server's business, so nobody's address
// is ever shown to another player. Opus where the browser can, plain ADPCM where it cannot.
const STEPS = Array.from({ length: 89 }, (_, i) => Math.min(32767, Math.floor(7 * 1.1 ** i + 0.5))),
  SHIFT = [-1, -1, -1, -1, 2, 4, 6, 8];
const OPUS = { codec: 'opus', sampleRate: 48000, numberOfChannels: 1 };

export function squeeze(x) {
  // 16 kHz floats to four bits each; every scrap stands alone, so a lost one harms no other
  let p = Math.max(-32768, Math.min(32767, Math.round((x[0] ?? 0) * 32767))),
    i = 0;
  {
    let m = 0;
    for (let k = 1; k < Math.min(60, x.length); k++) m = Math.max(m, Math.abs(x[k] - x[k - 1]) * 32767);
    while (i < 88 && STEPS[i] < m) i++;
  }
  const o = new Uint8Array(3 + ((x.length + 1) >> 1));
  o[0] = p & 255;
  o[1] = (p >> 8) & 255;
  o[2] = i;
  for (let k = 0; k < x.length; k++) {
    const s = STEPS[i];
    let d = Math.max(-32768, Math.min(32767, x[k] * 32767)) - p,
      c = 0;
    if (d < 0) {
      c = 8;
      d = -d;
    }
    let e = s >> 3;
    if (d >= s) {
      c |= 4;
      d -= s;
      e += s;
    }
    if (d >= s >> 1) {
      c |= 2;
      d -= s >> 1;
      e += s >> 1;
    }
    if (d >= s >> 2) {
      c |= 1;
      e += s >> 2;
    }
    p = Math.max(-32768, Math.min(32767, p + (c & 8 ? -e : e)));
    i = Math.max(0, Math.min(88, i + SHIFT[c & 7]));
    o[3 + (k >> 1)] |= k & 1 ? c << 4 : c;
  }
  return o;
}
export function swell(o) {
  let p = ((o[0] | (o[1] << 8)) << 16) >> 16,
    i = Math.min(88, o[2]);
  const n = (o.length - 3) * 2,
    x = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const s = STEPS[i],
      c = k & 1 ? o[3 + (k >> 1)] >> 4 : o[3 + (k >> 1)] & 15;
    let e = s >> 3;
    if (c & 4) e += s;
    if (c & 2) e += s >> 1;
    if (c & 1) e += s >> 2;
    p = Math.max(-32768, Math.min(32767, p + (c & 8 ? -e : e)));
    i = Math.max(0, Math.min(88, i + SHIFT[c & 7]));
    x[k] = p / 32768;
  }
  return x;
}
export const canOpus = async () => {
  try {
    return !!(window.AudioDecoder && (await AudioDecoder.isConfigSupported(OPUS)).supported);
  } catch {
    return false;
  }
};

export class Voice {
  // send(codec, bytes). reach: how far a voice carries. changed(): the microphone was turned on, off or refused.
  constructor({ send, reach = 36, changed = () => {} }) {
    Object.assign(this, {
      send,
      reach,
      changed,
      ctx: null,
      state: 'off',
      held: false,
      open: false,
      loud: 0,
      volume: 1,
      people: new Map(),
      muted: new Set(),
      plain: false,
      opus: false,
      hang: 0,
      sent: 0,
      got: 0,
    });
  }
  attach(ctx, out) {
    if (this.ctx === ctx) return;
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = this.volume;
    this.out.connect(out);
  }
  setVolume(v) {
    this.volume = v;
    this.out?.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }
  // Asks for the microphone. Only ever from a press.
  async turnOn() {
    if (this.state === 'on' || this.state === 'asking' || !this.ctx) return this.state === 'on';
    this.state = 'asking';
    this.changed();
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(Error(), { name: 'NotFoundError' });
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      if (this.ctx.state !== 'running') await this.ctx.resume();
      await (this.module ??= this.ctx.audioWorklet.addModule(new URL('./mic.js', import.meta.url)));
      this.src = this.ctx.createMediaStreamSource(this.stream);
      this.node = new AudioWorkletNode(this.ctx, 'mic', { numberOfInputs: 1, numberOfOutputs: 1 });
      this.src.connect(this.node);
      if (!this.quiet) {
        this.quiet = this.ctx.createGain();
        this.quiet.gain.value = 0;
        this.quiet.connect(this.ctx.destination);
      }
      this.node.connect(this.quiet); // it only runs while it leads somewhere
    } catch (e) {
      this.why = e.name === 'NotAllowedError' ? 'refused' : e.name === 'NotFoundError' ? 'none' : 'failed';
      this.stop();
      this.state = this.why;
      this.changed();
      return false;
    }
    this.node.port.onmessage = e => this.#scrap(e.data);
    this.#codec();
    this.stream.getAudioTracks()[0].onended = () => {
      this.stop();
      this.changed();
    };
    this.state = 'on';
    this.changed();
    return true;
  }
  async #codec() {
    this.opus = false;
    try {
      const c = { ...OPUS, bitrate: 20000, opus: { frameDuration: 40000 } };
      if (window.AudioEncoder && (await AudioEncoder.isConfigSupported(c)).supported) {
        this.enc = new AudioEncoder({
          output: q => {
            const b = new Uint8Array(q.byteLength);
            q.copyTo(b);
            this.sent++;
            this.send(1, b);
          },
          error: () => {
            this.opus = false;
            this.enc = null;
            this.node?.port.postMessage(16000);
          },
        });
        this.enc.configure(c);
        this.opus = true;
      }
    } catch {
      this.enc = null;
    }
    this.#rate();
  }
  #rate() {
    this.fine = this.opus && !this.plain;
    this.node?.port.postMessage(this.fine ? 48000 : 16000);
  }
  // The server's word on whether everyone near can play Opus.
  speakPlain(v) {
    this.plain = v;
    this.#rate();
  }
  stop() {
    for (const t of this.stream?.getTracks() ?? []) t.stop();
    this.src?.disconnect();
    this.node?.disconnect();
    try {
      this.enc?.close();
    } catch {
      /* already closed */
    }
    this.stream = this.src = this.node = this.enc = null;
    this.state = 'off';
    this.loud = 0;
  }
  get talking() {
    return this.state === 'on' && this.hang > 0;
  }
  #scrap(x) {
    let e = 0;
    for (const v of x) e += v * v;
    e = Math.sqrt(e / x.length);
    this.loud += (e - this.loud) * 0.5; // hands free: only while something is being said
    this.hang = this.held ? 3 : this.open && e > 0.018 ? 9 : this.hang - 1;
    if (this.hang <= 0) return;
    const fine = x.length > 1000;
    if (fine && this.enc) {
      if (this.enc.encodeQueueSize > 4) return;
      this.stamp = (this.stamp ?? 0) + 40000;
      const d = new AudioData({
        format: 'f32',
        sampleRate: 48000,
        numberOfFrames: x.length,
        numberOfChannels: 1,
        timestamp: this.stamp,
        data: x,
      });
      this.enc.encode(d);
      d.close();
    } else if (!fine) {
      this.sent++;
      this.send(0, squeeze(x));
    }
  }
  // A scrap from someone.
  hear(id, codec, data, at) {
    const c = this.ctx;
    if (!c || this.muted.has(id)) return;
    this.got++;
    let p = this.people.get(id);
    if (!p) {
      p = { next: 0, loud: 0, last: 0, pan: c.createPanner() };
      Object.assign(p.pan, {
        panningModel: 'equalpower',
        distanceModel: 'linear',
        refDistance: 4,
        maxDistance: this.reach + 4,
        rolloffFactor: 0.96,
      });
      p.pan.connect(this.out);
      this.people.set(id, p);
    }
    if (at) this.#put(p, at, true);
    p.last = c.currentTime;
    if (codec === 0) return this.#play(p, swell(data), 16000);
    if (!window.AudioDecoder) return;
    if (!p.dec || p.dec.state === 'closed') {
      p.dec = new AudioDecoder({
        output: a => {
          const x = new Float32Array(a.numberOfFrames);
          a.copyTo(x, { planeIndex: 0, format: 'f32-planar' });
          a.close();
          this.#play(p, x, a.sampleRate || 48000);
        },
        error: () => {
          p.dec = null;
        },
      });
      p.dec.configure(OPUS);
    }
    p.stamp = (p.stamp ?? 0) + 40000;
    try {
      p.dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: p.stamp, data }));
    } catch {
      p.dec = null;
    }
  }
  #play(p, x, rate) {
    const c = this.ctx,
      now = c.currentTime;
    let e = 0;
    for (const v of x) e += v * v;
    p.loud = Math.sqrt(e / x.length);
    if (p.next < now + 0.015) {
      p.next = now + 0.09;
      p.tail = x[0];
    }
    if (p.next > now + 0.6) return; // too far behind: let some go
    const n = Math.round((x.length * c.sampleRate) / rate),
      b = c.createBuffer(1, n, c.sampleRate),
      d = b.getChannelData(0),
      k = x.length / n;
    let prev = p.tail ?? 0;
    for (let i = 0; i < n; i++) {
      const q = (i + 1) * k - 1,
        j = Math.floor(q),
        f = q - j,
        a = j < 0 ? prev : x[j];
      d[i] = a + ((x[j + 1] ?? x[x.length - 1]) - a) * f;
    }
    p.tail = x[x.length - 1];
    const s = c.createBufferSource();
    s.buffer = b;
    s.connect(p.pan);
    s.start(p.next);
    p.next += n / c.sampleRate;
  }
  #put(p, a, now) {
    const t = this.ctx.currentTime,
      q = p.pan;
    if (q.positionX)
      for (const k of ['X', 'Y', 'Z']) {
        const v = a[k.toLowerCase()];
        now && !p.set ? (q['position' + k].value = v) : q['position' + k].setTargetAtTime(v, t, 0.06);
      }
    else q.setPosition(a.x, a.y, a.z);
    p.set = true;
  }
  // A few times a second: where each speaker is. where(id) gives { x, y, z } or null.
  place(where) {
    const t = this.ctx?.currentTime ?? 0;
    for (const [id, p] of this.people) {
      if (t - p.last > 6) {
        p.pan.disconnect();
        try {
          p.dec?.close();
        } catch {
          /* closed */
        }
        this.people.delete(id);
        continue;
      }
      const a = where(id);
      if (a) this.#put(p, a);
    }
  }
  // How loud someone is just now, 0 when silent.
  level(id) {
    const p = this.people.get(id);
    return p && this.ctx.currentTime < p.next + 0.05 ? Math.min(1, p.loud * 9 + 0.15) : 0;
  }
  mute(id, on) {
    on ? this.muted.add(id) : this.muted.delete(id);
    if (on) {
      const p = this.people.get(id);
      if (p) {
        p.pan.disconnect();
        this.people.delete(id);
      }
    }
  }
}
