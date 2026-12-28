// Does a grown world hold together? node tools/check.mjs [seed ...]
import { readFileSync } from 'fs';
import { Years, SPAN } from '../years.js';
import { plain, open, pack, unpack, forHinterland } from '../keep.js';
let bad = 0; const ok = (t, v, more = '') => { if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', t, more); }, grow = o => { const w = new Years(o); while (w.y < SPAN) w.step(); return w; };
for (const f of ['land.js', 'years.js', 'names.js', 'sums.js']) ok(`${f} uses no arithmetic that differs between browsers`, !/Math\.(random|exp|pow|log|sin|cos|tan|atan2?|hypot|cbrt)\(|\*\*/.test(readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\/\/.*/g, '')));
for (const seed of (process.argv.length > 2 ? process.argv.slice(2) : ['4', '77']).map(Number)) {
  const w = grow({ seed }), s = w.s, P = s.people, H = s.houses, L = s.places.filter(Boolean); console.log('World', seed);
  ok('the same seed gives the same history', JSON.stringify(grow({ seed }).s) === JSON.stringify(s)); ok('the same land with other luck gives another', JSON.stringify(grow({ seed, past: seed + 1 }).s.years) !== JSON.stringify(s.years));
  let off = 0; for (const p of L) p.rows.forEach((r, i) => { const was = i ? p.rows[i - 1][0] : 0; if (was + r[1] - r[2] + r[3] - r[4] !== r[0]) off++; }); ok('births, deaths and moves add up for every place and year', !off, off || '');
  ok('every living person is in one household, and no dead one is', P.every(p => !p || (p.died === null) === H[p.house].in.includes(p.id)) && H.reduce((a, h) => a + (h ? h.in.length : 0), 0) === P.filter(p => p && p.died === null).length);
  ok('parents are older than children and alive at the birth', P.every(p => !p || [p.father, p.mother].every(q => !q || (P[q].born < p.born - 14 && (P[q].died ?? 999) >= p.born)))); ok('nobody is married to two people at once', P.every(p => !p || p.wed.filter(m => m[2] === null).length < 2 && p.wed.every(m => P[m[0]].wed.some(n => n[0] === p.id))));
  ok('every cause comes before what it caused', s.events.every(e => !e || e.why.every(i => i < e.id && s.events[i].year <= e.year))); ok('every place was founded by an event and somebody', L.every(p => s.events[p.event].place === p.id && P[p.by])); ok('every post is held by one person at a time', L.every(p => s.posts.filter(o => o && o.place === p.id && o.until === null).length <= 1));
  const o = plain(w), t = await pack(o), b = open(await unpack(t)); ok('a kept world opens as it was', JSON.stringify(b.s) === JSON.stringify(o.s) && b.film.every((f, y) => f.ground.every((v, i) => v === w.film[y].ground[i])) && b.land.kind.every((v, i) => v === w.land.kind[i]), `${Math.round(t.length / 1024)} KB`); ok('events fit Hinterland’s form, all before day 1', forHinterland(o.s).events.every(e => e.day <= 0 && e.day >= -14400));
}
console.log(bad ? `${bad} failed` : 'Everything holds.'); process.exit(bad ? 1 : 0);
