// Repeatable chance: the same place always gives the same answer, on every machine.
const SEED = 7919;

export function hash(ix, iz, s = 0) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(s + SEED, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function rng(seed) {
  let a = (seed * 4294967296) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// The same for a simulation that is saved and goes on another day, and with a stream of its own for every kind of thing (`of`: 'weather', 'names' ...):
// one more draw for the weather then changes nothing about who is born. s: the simulation's own state, with a `seed`; it keeps where each stream
// has got to in `s.luck`.
export function draw(s, of) {
  const luck = (s.luck ??= {});
  let a = luck[of];
  if (a === undefined) {
    a = Math.imul((s.seed | 0) + 1, 2654435761);
    for (let i = 0; i < of.length; i++) a = Math.imul(a ^ of.charCodeAt(i), 16777619);
  }
  luck[of] = a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
// Smooth value noise, -1..1.
export function noise(x, z, s) {
  const ix = Math.floor(x),
    iz = Math.floor(z);
  let fx = x - ix,
    fz = z - iz;
  fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  fz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hash(ix, iz, s),
    b = hash(ix + 1, iz, s),
    c = hash(ix, iz + 1, s),
    d = hash(ix + 1, iz + 1, s);
  return (a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz) * 2 - 1;
}
export const smooth = (a, b, x) => {
  x = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
export const lerp = (a, b, t) => a + (b - a) * t;
