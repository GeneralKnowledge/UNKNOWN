// The games name their files the way a page does ('base/world.js'); this lets node find them. Import it first.
import { registerHooks } from 'node:module';

const root = new URL('../../', import.meta.url).href;
registerHooks({
  resolve: (s, c, next) =>
    /^(base|desert|ashlar|valley|weald|hinterland)\//.test(s)
      ? { url: root + s, shortCircuit: true }
      : next(s, c),
});
// Every number in it is a number; if not, where the first is that is not.
export function wrong(o, at = '') {
  if (typeof o === 'number') return Number.isFinite(o) ? null : at;
  if (!o || typeof o !== 'object') return null;
  for (const k in o) {
    const w = wrong(o[k], `${at}.${k}`);
    if (w) return w;
  }
  return null;
}
export const copy = o => JSON.parse(JSON.stringify(o));
