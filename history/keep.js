// Keeping a world. What is kept is the finished world itself, land and all, not only its seed: a later change to the rules must never move a coast or a town.
import { N, ALL } from './land.js';
import { VERSION, SPAN, Years } from './years.js';
const u8 = (a, k) => Uint8Array.from(a, v => Math.round(v * k)), enc = a => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const dec = s => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; };
const squeeze = async (bytes, how) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(how)).arrayBuffer());
export function plain(w) { // a grown world as plain data. Every name is written down, so a change to how names are made changes nobody
  const { land: L, s, film } = w; for (let i = 1; i < s.people.length; i++) w.name(i); const list = (l, f) => l.map(x => x && Object.fromEntries(Object.entries(x).filter(([k]) => !f.includes(k))));
  return { form: 1, rules: VERSION, seed: s.seed, past: s.past, s: { ...s, places: list(s.places, ['cand', 'row', 'takes', 'tops', 'pay', 'fields']) },
    land: { n: N, sea: L.sea, iron: L.iron, salt: L.salt, h: enc(Int16Array.from(L.h, v => Math.round(v * 4))), kind: enc(L.kind), flow: enc(Float32Array.from(L.flow)), to: enc(L.to), soil: enc(u8(L.soil, 250)), wood: enc(u8(L.wood, 250)), rain: enc(u8(L.rain, 190)) },
    film: film.map(f => ({ g: enc(f.ground), r: enc(Int32Array.from(f.roads)), t: f.trade })) }; }
export function open(o) {
  const l = o.land, b = (k, T) => new T(dec(l[k]).buffer), back = (k, m) => Float32Array.from(b(k, Uint8Array), v => v / m); if (l.n !== N) throw new Error('This world has another size.');
  return { s: o.s, kept: true, name: id => o.s.people[id].name, land: { seed: o.seed, sea: l.sea, iron: l.iron, salt: l.salt, h: Float32Array.from(b('h', Int16Array), v => v / 4), kind: b('kind', Uint8Array), flow: b('flow', Float32Array), to: b('to', Int32Array), soil: back('soil', 250), wood: back('wood', 250), rain: back('rain', 190) }, film: o.film.map(f => ({ ground: new Uint16Array(dec(f.g).buffer), roads: new Int32Array(dec(f.r).buffer), trade: f.t })) }; }
export const pack = async o => enc(await squeeze(new TextEncoder().encode(JSON.stringify(o)), new CompressionStream('gzip')));
export const unpack = async t => JSON.parse(new TextDecoder().decode(await squeeze(dec(t), new DecompressionStream('gzip'))));
// Events in the form Hinterland uses: day 0 is the first day of play, 96 days to a year, everything here lies before it.
export const forHinterland = s => ({ ...s, events: s.events.filter(Boolean).map(({ id, year, kind, w, why, by, to, who, what, n, place, ...rest }) => ({ id, day: (year - SPAN) * 96, kind, by, to, who, what, n, place, at: place ? [s.places[place].at % N * 100, Math.floor(s.places[place].at / N) * 100] : undefined, why, w, more: rest })) });
void ALL; void Years;
