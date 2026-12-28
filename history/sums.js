// Chance and arithmetic that come out the same on every machine.
// Math.exp, Math.pow, Math.log and Math.sin may differ in the last digit between browsers, and one digit is enough to send
// 150 years another way. So nothing in land.js or years.js uses them: only + - * /, Math.sqrt, and these.
export function hash(...parts) {
  let h = 2166136261;
  for (const p of parts) { const s = String(p); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ 31, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); return (h ^ (h >>> 16)) >>> 0;
}
// One stream of chance for each kind of thing, so a new rule for one leaves the others as they were.
export function stream(...parts) {
  let a = hash(...parts) | 0;
  const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.pick = l => l[Math.floor(r() * l.length)];
  r.span = (lo, hi) => lo + r() * (hi - lo);
  r.int = (lo, hi) => Math.floor(lo + r() * (hi - lo + 1));
  r.bell = () => (r() + r() + r() + r() - 2) * 1.732; // about a normal spread, never beyond 3.5
  r.mix = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  return r;
}
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const far = (x, y) => Math.sqrt(x * x + y * y);
export function exp(x) { // e to the x, by halving until small
  if (x < -40) return 0; let n = 0; while (x > 0.5 || x < -0.5) { x /= 2; n++; }
  let s = 1, t = 1; for (let i = 1; i < 12; i++) { t *= x / i; s += t; } while (n--) s *= s; return s;
}
export function ln(x) { // natural logarithm for x > 0
  let k = 0; while (x > 1.5) { x /= 2; k++; } while (x < 0.75) { x *= 2; k--; }
  const z = (x - 1) / (x + 1), q = z * z; let s = 0, t = z; for (let i = 1; i < 25; i += 2) { s += t / i; t *= q; } return 2 * s + k * 0.6931471805599453;
}
