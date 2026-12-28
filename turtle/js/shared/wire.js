// What goes over the wire. Small things that happen now and then are JSON; what is sent all the time is packed.
// Nothing here knows how it is carried, so a page, a desktop program and the server can all use it. README.md has it in words.
import { FIELDS } from './move.js';
export const VERSION = 2,
  INPUT = 1,
  VOICE = 2,
  SNAP = 3;
const deg = 32768 / Math.PI,
  turn = a => Math.round((a - Math.PI * 2 * Math.round(a / (Math.PI * 2))) * deg * 0.9999),
  clamp = v => Math.max(-32768, Math.min(32767, Math.round(v)));
const buf = new ArrayBuffer(65536),
  V = new DataView(buf);

// Page to server: the last few steps of input, each with its number.
export function packInput(first, steps) {
  V.setUint8(0, INPUT);
  V.setUint16(1, first & 65535, true);
  V.setUint8(3, steps.length);
  steps.forEach((s, i) => {
    const o = 4 + i * 4;
    V.setInt8(o, Math.round(s.x * 127));
    V.setInt8(o + 1, Math.round(s.z * 127));
    V.setInt8(o + 2, Math.round((s.rise ?? 0) * 127));
    V.setUint8(o + 3, s.bits);
  });
  return new Uint8Array(buf.slice(0, 4 + steps.length * 4));
}
export function readInput(d) {
  if (d.length < 4) return null;
  const n = d[3];
  if (n > 12 || d.length !== 4 + n * 4) return null;
  const s = [];
  for (let i = 0; i < n; i++) {
    const o = 4 + i * 4,
      f = k => Math.max(-1, ((d[o + k] << 24) >> 24) / 127);
    s.push({ x: f(0), z: f(1), rise: f(2), bits: d[o + 3] & 7 });
  }
  return { first: d[1] | (d[2] << 8), steps: s };
}
// The same rounding the wire does, so that the page's own guess starts from what the server will see.
export const round = s => ({
  x: Math.round(s.x * 127) / 127,
  z: Math.round(s.z * 127) / 127,
  rise: Math.round((s.rise ?? 0) * 127) / 127,
  bits: s.bits,
});

const F = FIELDS.length;
// Server to page. me: this player's turtle, exactly. gulls: always. others: whichever crabs, seals and turtles are due.
export function packSnap({ now, ack, me, free, need, gulls, beasts, turtles }) {
  let o = 0;
  const u8 = v => {
      V.setUint8(o, v);
      o += 1;
    },
    i8 = v => {
      V.setInt8(o, v);
      o += 1;
    },
    u16 = v => {
      V.setUint16(o, v, true);
      o += 2;
    },
    i16 = v => {
      V.setInt16(o, clamp(v), true);
      o += 2;
    },
    f32 = v => {
      V.setFloat32(o, v, true);
      o += 4;
    };
  u8(SNAP);
  V.setFloat64(o, now, true);
  o += 8;
  u16(ack);
  u8(me.state);
  u8(me.was);
  for (const k of FIELDS) f32(me[k]);
  u8(Math.round(Math.min(1, free / need) * 255));
  u8(gulls.length);
  for (const g of gulls) {
    u8(g.state);
    i16(g.x * 32);
    i16(g.y * 32);
    i16(g.z * 32);
    i16(turn(g.yaw));
    i16(turn(g.pitch));
    i16(turn(g.roll));
    u16(g.target ?? 0);
  }
  u8(beasts.length);
  for (const b of beasts) {
    u8(b.id);
    u8(b.state);
    i16(b.x * 32);
    i16(b.y * 32);
    i16(b.z * 32);
    i8(turn(b.yaw) >> 8);
  }
  u16(turtles.length);
  for (const t of turtles) {
    const up = t.state === 2 || t.state === 3 || t.state === 5 || t.state === 7;
    u16(t.id);
    u8(t.state | (up ? 8 : 0) | (t.dig > 0.5 ? 16 : 0) | (t.bits & 1 ? 32 : 0));
    i16(t.x * 64);
    i16(t.z * 64);
    i8(turn(t.yaw) >> 8);
    if (up) i16(t.y * 64);
  }
  return new Uint8Array(buf.slice(0, o));
}
export function readSnap(d) {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  let o = 1;
  const u8 = () => v.getUint8(o++),
    i8 = () => v.getInt8(o++),
    u16 = () => ((o += 2), v.getUint16(o - 2, true)),
    i16 = () => ((o += 2), v.getInt16(o - 2, true)),
    f32 = () => ((o += 4), v.getFloat32(o - 4, true));
  const s = { now: v.getFloat64(o, true) };
  o += 8;
  s.ack = u16();
  const me = (s.me = { state: u8(), was: u8() });
  for (const k of FIELDS) me[k] = f32();
  s.free = u8() / 255;
  s.gulls = Array.from({ length: u8() }, () => ({
    state: u8(),
    x: i16() / 32,
    y: i16() / 32,
    z: i16() / 32,
    yaw: i16() / deg,
    pitch: i16() / deg,
    roll: i16() / deg,
    target: u16(),
  }));
  s.beasts = Array.from({ length: u8() }, () => ({
    id: u8(),
    state: u8(),
    x: i16() / 32,
    y: i16() / 32,
    z: i16() / 32,
    yaw: (i8() * 256) / deg,
  }));
  s.turtles = Array.from({ length: u16() }, () => {
    const id = u16(),
      k = u8(),
      t = {
        id,
        state: k & 7,
        low: !!(k & 16),
        run: !!(k & 32),
        x: i16() / 64,
        z: i16() / 64,
        yaw: (i8() * 256) / deg,
      };
    t.y = k & 8 ? i16() / 64 : null;
    return t;
  });
  return s;
}
// A scrap of someone's voice. codec 0: ADPCM, 16 kHz, which every browser can make and play. 1: Opus.
export function packVoice(codec, data, who) {
  const h = who === undefined ? 2 : 4,
    a = new Uint8Array(h + data.length);
  a[0] = VOICE;
  if (who === undefined) a[1] = codec;
  else {
    a[1] = who & 255;
    a[2] = who >> 8;
    a[3] = codec;
  }
  a.set(data, h);
  return a;
}
