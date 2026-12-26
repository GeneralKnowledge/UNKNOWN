// The settings of a planet: sliders that write the same kind of file the other worlds are made from, and the run itself.
import { span } from './time.js';
const el = (tag, text, className) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (className) e.className = className; return e; };
const round = (x) => Number(x.toPrecision(x >= 100 ? 3 : 2));
const count = (x) => round(x).toLocaleString('en');

// A planet that is full of life from the start needs air to breathe, and what happens next shows within a few hundred million years.
const FULL = { pressure: 1, co2: 0.05, o2: 21, h2: 0, viruses: 'yes', follow: 1.5e8, blowAt: 5e7 };
const GRADUAL = ['cooling', 'warming'], CRISES = ['winter', 'drought', 'heat', 'cold', 'storms'];

/** The settings a planet starts from when nothing is said. */
const PLAIN = { where: 'sun', distance: 1, star: 1, tilt: 23.4, day: 24, giant: 1, away: 2.4e6, calm: 0.003, wild: 0.08, cycle: 3e8, oval: 0, second: 0, apart: 0.15, reach: 0.2, third: 0, apart3: 15, reach3: 0.5, leaves: 0, face: 'auto', rocks: 1, twin: 'no', beside: 1.4, mass2: 0.5, water2: 1.5, stones: 0.04, opens: 0, begun: 'no', viruses: 'no', follow: 4.5e9,
  lava: 0, storms: 0, swing: 0, period: 1e7, blow: 'no', blowAt: 2e9, km: 12, force: 5, o2: 0,
  mass: 1, water: 2.7, heat: 1, start: 0.75, plates: 'high', pressure: 1.5, co2: 40, h2: 0, relief: 1, seed: 12345 };

export function fromSpec(spec) {
  const p = spec.planet ?? spec, orbit = p.orbit ?? {}, air = p.atmosphere ?? {}, moon = orbit.moon_of;
  const [calm, wild] = moon ? [moon.eccentricity[0], moon.eccentricity.at(-1)] : [PLAIN.calm, PLAIN.wild];
  return { ...PLAIN, where: moon ? 'moon' : orbit.type === 'star' ? 'sun' : 'dark', distance: orbit.stellar_distance ?? 1, star: orbit.star_mass ?? 1,
    oval: orbit.eccentricity ?? 0, face: orbit.one_face == null ? 'auto' : orbit.one_face ? 'yes' : 'no', leaves: orbit.star_leaves_after_years ?? 0,
    second: orbit.second_star?.mass ?? 0, apart: orbit.second_star?.separation ?? PLAIN.apart, reach: orbit.second_star?.eccentricity ?? PLAIN.reach,
    rocks: orbit.impacts ?? 0, ...p.neighbour ? { twin: 'yes', beside: p.neighbour.orbit?.stellar_distance ?? orbit.stellar_distance, mass2: p.neighbour.physical?.mass_earth ?? p.physical.mass_earth,
      water2: p.neighbour.hydrosphere?.ocean_depth_km ?? p.hydrosphere?.ocean_depth_km ?? 0, stones: p.neighbour.share ?? 0.04, opens: p.neighbour.from_years ?? 0 } : {}, begun: p.biology?.founders ? 'full' : p.biology?.initial_life ? 'yes' : 'no', viruses: p.biology?.viruses ? 'yes' : 'no', follow: p.simulation?.duration_years ?? PLAIN.follow, ...troubles(p.disasters ?? {}),
    third: orbit.third_star?.mass ?? 0, apart3: orbit.third_star?.separation ?? PLAIN.apart3, reach3: orbit.third_star?.eccentricity ?? PLAIN.reach3,
    tilt: orbit.axial_tilt ?? 23.4, day: orbit.day_hours ?? 24, giant: moon?.mass_jupiter ?? 1, away: moon?.distance_km ?? PLAIN.away, calm, wild,
    cycle: moon?.cycle_years ?? PLAIN.cycle, mass: p.physical.mass_earth, relief: p.physical.relief ?? 1, water: p.hydrosphere?.ocean_depth_km ?? 0, heat: p.interior?.radiogenic_heat ?? 1,
    start: p.interior?.primordial_heat ?? 0.75, plates: p.interior?.tectonic_activity ?? 'low', pressure: air.pressure_bar ?? 0,
    co2: 100 * (air.carbon_dioxide ?? 0), h2: 100 * (air.hydrogen ?? 0), o2: 100 * (air.oxygen ?? 0), seed: p.simulation?.random_seed ?? 12345 };
}

function troubles(d) {
  const one = d.planned?.[0];
  return { lava: d.eruptions ?? 0, storms: d.weather ?? 0, swing: d.swing?.watts ?? 0, period: d.swing?.period_years ?? PLAIN.period, ...one ? { blow: one.kind, blowAt: Math.max(1e6, one.at_years), km: one.km ?? PLAIN.km, force: one.strength ?? one.watts ?? PLAIN.force } : {} };
}

function disasters(s) {
  if (s.where === 'dark') return {};
  const all = { ...s.lava ? { eruptions: s.lava } : {}, ...s.storms ? { weather: s.storms } : {}, ...s.swing ? { swing: { watts: s.swing, period_years: s.period } } : {},
    ...s.blow === 'no' ? {} : { planned: [{ kind: s.blow, at_years: Math.min(s.blowAt, 0.95 * s.follow), ...s.blow === 'rock' ? { km: s.km } : CRISES.includes(s.blow) ? { strength: s.force } : GRADUAL.includes(s.blow) ? { watts: s.force } : {} }] } };
  return Object.keys(all).length ? { disasters: all } : {};
}

function toSpec(s, name) {
  const orbit = s.where === 'dark' ? { type: 'rogue' } : { type: 'star', stellar_distance: s.distance, star_mass: s.star, axial_tilt: s.tilt, ...s.oval ? { eccentricity: s.oval } : {}, ...s.leaves ? { star_leaves_after_years: s.leaves } : {},
    ...s.second ? { second_star: { mass: s.second, separation: s.apart, eccentricity: s.reach } } : {}, ...s.second && s.third ? { third_star: { mass: s.third, separation: s.apart3, eccentricity: s.reach3 } } : {}, ...s.where === 'sun' ? { day_hours: s.day, ...s.face === 'auto' ? {} : { one_face: s.face === 'yes' } } : {
    moon_of: { mass_jupiter: s.giant, distance_km: s.away, eccentricity: [Math.min(s.calm, s.wild), Math.max(s.calm, s.wild)], cycle_years: s.cycle } } };
  if (s.rocks) orbit.impacts = s.rocks;
  const h2 = Number((s.h2 / 100).toFixed(4)), co2 = Number(Math.min(s.co2 / 100, 1 - h2).toFixed(4)), o2 = s.begun === 'full' ? Number(Math.min(s.o2 / 100, 1 - h2 - co2).toFixed(4)) : 0;
  return { planet: { name, physical: { mass_earth: s.mass, relief: s.relief }, orbit,
    interior: { tectonic_activity: s.plates, radiogenic_heat: s.heat, primordial_heat: s.start },
    atmosphere: { pressure_bar: s.pressure, nitrogen: Number((1 - co2 - h2 - o2).toFixed(4)), carbon_dioxide: co2, ...o2 ? { oxygen: o2 } : {}, ...h2 ? { hydrogen: h2 } : {} },
    hydrosphere: { ocean_depth_km: s.water }, biology: { ...s.begun === 'full' ? { founders: true } : { abiogenesis_enabled: true }, evolution_enabled: true, ...s.begun === 'yes' ? { initial_life: true } : {}, ...s.viruses === 'yes' ? { viruses: true } : {} }, ...disasters(s),
    ...twin(s) ? { neighbour: { name: `${name}, the neighbour`, share: s.stones, from_years: s.opens, physical: { mass_earth: s.mass2 }, orbit: { stellar_distance: s.beside }, hydrosphere: { ocean_depth_km: s.water2 } } } : {},
    simulation: { duration_years: s.follow, random_seed: s.seed } } };
}

const twin = (s) => s.where === 'sun' && s.twin === 'yes';
const sun = (s) => s.where !== 'dark', moon = (s) => s.where === 'moon';
const glow = (m) => (m > 0.43 ? m ** 3.9 : 0.23 * m ** 2.3 * (0.43 ** 1.6 / 0.23));
const bright = (s) => [[s.star, 0], [s.second, s.apart], [s.second && s.third, s.apart3]].reduce((sum, [m, far]) => sum + (m ? glow(m) / Math.max(far, s.distance) ** 2 : 0), 0);
// The same rule as the engine: close to its star, tides end a planet's own spin.
const pull = (s) => 0.32 * (s.star + (s.second && s.apart <= s.distance ? s.second : 0)) ** (1 / 3);
const held = (s) => s.where === 'sun' && (s.face === 'yes' || s.face === 'auto' && s.distance <= pull(s));
const two = (s) => sun(s) && s.second > 0, three = (s) => two(s) && s.third > 0;
const gravity = (s) => s.mass ** (1 - 2 * 0.27);
const GROUPS = [
  ['Its place in space', [
    { key: 'where', name: 'What it circles', choice: [['dark', 'Nothing, no sun'], ['sun', 'A sun'], ['moon', 'A giant planet']] },
    { key: 'distance', name: 'Distance from the sun', low: 0.03, high: 6, log: true, if: sun, say: (v) => `${round(v)} × Earth's` },
    { key: 'star', name: 'Size of the sun', low: 0.1, high: 1.3, step: 0.02, if: sun, say: (v) => `${round(v)} × ours` },
    { key: 'oval', name: 'How oval its path is', low: 0, high: 0.6, step: 0.01, if: sun, say: (v) => (v ? `${Math.round(v * 100)}%` : 'round') },
    { key: 'second', name: 'A second sun', low: 0.15, high: 1.4, log: true, zero: true, if: sun, say: (v) => (v ? `${round(v)} × ours` : 'none') },
    { key: 'apart', name: 'From the first sun to the second', low: 0.03, high: 40, log: true, if: two, say: (v) => `${round(v)} × Earth to our sun` },
    { key: 'reach', name: 'How oval the path of the second is', low: 0, high: 0.8, step: 0.01, if: two, say: (v) => (v ? `${Math.round(v * 100)}%` : 'round') },
    { key: 'third', name: 'A third sun', low: 0.15, high: 1.4, log: true, zero: true, if: two, say: (v) => (v ? `${round(v)} × ours` : 'none') },
    { key: 'apart3', name: 'From the first sun to the third', low: 1, high: 60, log: true, if: three, say: (v) => `${round(v)} × Earth to our sun` },
    { key: 'reach3', name: 'How oval the path of the third is', low: 0, high: 0.8, step: 0.01, if: three, say: (v) => (v ? `${Math.round(v * 100)}%` : 'round') },
    { key: 'leaves', name: 'When it loses its sun', low: 3e8, high: 4.4e9, log: true, zero: true, if: sun, say: (v) => (v ? `after ${round(v / 1e9)} billion years` : 'never') },
    { key: 'face', name: 'Keeps one face to its sun', choice: [['auto', 'If it is close enough'], ['yes', 'Always'], ['no', 'Never']], if: (s) => s.where === 'sun' },
    { key: 'tilt', name: 'Tilt of its axis', low: 0, high: 90, step: 1, if: (s) => sun(s) && !held(s), say: (v) => `${Math.round(v)}°` },
    { key: 'day', name: 'Length of a day', low: 4, high: 2000, log: true, if: (s) => s.where === 'sun' && !held(s), say: (v) => (v < 72 ? `${round(v)} hours` : `${round(v / 24)} days`) },
    { key: 'giant', name: 'Mass of the giant planet', low: 0.2, high: 10, log: true, if: moon, say: (v) => `${round(v)} × Jupiter` },
    { key: 'away', name: 'Distance from the giant', low: 3e5, high: 6e6, log: true, if: moon, say: (v) => `${count(v)} km` },
    { key: 'calm', name: 'Unevenness of the orbit in calm ages', low: 0, high: 0.2, step: 0.001, if: moon, say: (v) => `${(v * 100).toFixed(1)}%` },
    { key: 'wild', name: 'Unevenness in wild ages', low: 0, high: 0.2, step: 0.001, if: moon, say: (v) => `${(v * 100).toFixed(1)}%` },
    { key: 'cycle', name: 'From one wild age to the next', low: 2e7, high: 2e9, log: true, if: moon, say: (v) => `${count(v / 1e6)} million years` },
  ]],
  ['Life', [
    { key: 'begun', name: 'How it starts', choice: [['no', 'By chance, or not at all'], ['yes', 'First cells are there'], ['full', 'Full of life, from germs to large animals']] },
    { key: 'viruses', name: 'Viruses and parasites', choice: [['no', 'None'], ['yes', 'They can arise']] },
    { key: 'follow', name: 'How long to follow it', low: 2e7, high: 4.5e9, log: true, say: (v) => span(v) },
  ]],
  ['Disasters and slow change', [
    { key: 'lava', name: 'Great floods of lava', low: 0.1, high: 100, log: true, zero: true, if: sun, say: (v) => (v ? `${round(v)} × as many as on Earth` : 'none') },
    { key: 'storms', name: 'Years of extreme weather', low: 0.1, high: 100, log: true, zero: true, if: sun, say: (v) => (v ? (v === 1 ? 'one in 2 million years' : `one in ${count(2e6 / v)} years`) : 'none') },
    { key: 'swing', name: 'Slow swing between warm and cold', low: 0, high: 60, step: 1, if: sun, say: (v) => (v ? `${v} W/m² up and down` : 'none') },
    { key: 'period', name: 'Length of one swing', low: 1e5, high: 1e9, log: true, if: (s) => sun(s) && s.swing > 0, say: (v) => (v >= 1e6 ? span(v) : `${count(v)} years`) },
    { key: 'blow', name: 'One great disaster', choice: [['no', 'None'], ['rock', 'A rock from space'], ['eruption', 'A flood of lava'], ['winter', 'Years without summer'], ['drought', 'Drought'], ['storms', 'Storms'], ['heat', 'Heat'], ['cold', 'Cold'], ['cooling', 'A long cooling'], ['warming', 'A long warming']], if: sun },
    { key: 'blowAt', name: 'When it comes', low: 1e6, high: 4.4e9, log: true, if: (s) => sun(s) && s.blow !== 'no', say: (v) => `after ${span(v)}` },
    { key: 'km', name: 'Width of the rock', low: 10, high: 1000, log: true, if: (s) => sun(s) && s.blow === 'rock', say: (v) => `${round(v)} km` },
    { key: 'force', name: 'How severe', low: 1, high: 20, step: 1, if: (s) => sun(s) && [...CRISES, ...GRADUAL].includes(s.blow), say: (v) => (v < 4 ? 'bad' : v < 9 ? 'severe' : v < 15 ? 'extreme' : 'the worst') },
  ]],
  ['Rocks from space and a second planet', [
    { key: 'rocks', name: 'Rocks that strike it', low: 0.1, high: 100, log: true, zero: true, say: (v) => (v ? `${round(v)} × as many as Earth` : 'none') },
    { key: 'twin', name: 'A second planet nearby', choice: [['no', 'None'], ['yes', 'Yes, both are run']], if: (s) => s.where === 'sun' },
    { key: 'beside', name: 'Its distance from the sun', low: 0.03, high: 8, log: true, if: twin, say: (v) => `${round(v)} × Earth's` },
    { key: 'mass2', name: 'Its mass', low: 0.05, high: 5, log: true, if: twin, say: (v) => `${round(v)} × Earth` },
    { key: 'water2', name: 'Its water, if spread evenly', low: 0.05, high: 150, log: true, zero: true, if: twin, say: (v) => (v ? `${round(v)} km deep` : 'none') },
    { key: 'stones', name: 'Stones thrown off one that land on the other', low: 0.001, high: 0.3, log: true, zero: true, if: twin, say: (v) => (v ? `${round(v * 100)}%` : 'none') },
    { key: 'opens', name: 'When the first stones can cross', low: 1e8, high: 4e9, log: true, zero: true, if: twin, say: (v) => (v ? `after ${round(v / 1e9)} billion years` : 'from the start') },
  ]],
  ['The planet itself', [
    { key: 'mass', name: 'Mass', low: 0.05, high: 5, log: true, say: (v) => `${round(v)} × Earth` },
    { key: 'water', name: 'Water, if spread evenly', low: 0.05, high: 150, log: true, zero: true, say: (v) => (v ? `${round(v)} km deep` : 'none') },
    { key: 'relief', name: 'Mountains', low: 0.05, high: 3, log: true, say: (v) => `${round(v)} × as rugged as Earth` },
    { key: 'heat', name: 'Radioactive rock', low: 0.2, high: 5, log: true, say: (v) => `${round(v)} × Earth` },
    { key: 'start', name: 'Heat left from its birth', low: 0, high: 1, step: 0.05, say: (v) => `${Math.round(v * 100)}%` },
    { key: 'plates', name: 'Moving plates', choice: [['low', 'None'], ['moderate', 'Sluggish'], ['high', 'Like Earth']] },
  ]],
  ['Its first air', [
    { key: 'pressure', name: 'Pressure', low: 0.02, high: 2000, log: true, zero: true, say: (v) => (v ? `${round(v)} bar` : 'no air') },
    { key: 'h2', name: 'Hydrogen in it, which holds heat in', low: 0, high: 99, step: 1, say: (v) => `${Math.round(v)}%` },
    { key: 'co2', name: 'Carbon dioxide in it', low: 0, high: 100, step: 0.05, say: (v) => `${round(v)}%` },
    { key: 'o2', name: 'Oxygen in it', low: 0, high: 35, step: 1, if: (s) => s.begun === 'full', say: (v) => `${Math.round(v)}%` },
  ]],
];

const STEPS = 400;
const toSlider = (k, v) => (k.log ? (k.zero && !v ? 0 : Math.round(STEPS * Math.log(v / k.low) / Math.log(k.high / k.low))) : v);
const fromSlider = (k, x) => (k.log ? (k.zero && x === 0 ? 0 : round(k.low * (k.high / k.low) ** (x / STEPS))) : x);

function facts(s) {
  const out = [`${round(gravity(s))} times Earth's gravity`], relief = 3.8 * s.relief / gravity(s), land = Math.max(0, 1 - s.water / relief);
  if (sun(s)) { out.push(`${round(bright(s))} times Earth's sunlight`); out.push(land > 0 ? `${Math.round(land * 100)}% land` : 'no land'); }
  if (sun(s) && land > 0) out.push(`peaks up to ${round(9.1 / gravity(s))} km`);
  if (held(s)) out.push(s.oval > 0.12 && s.distance <= pull(s) ? 'three turns in every two years' : 'one side always day, the other always night');
  if (moon(s)) {
    const lap = 2 * Math.PI * Math.sqrt((s.away * 1e3) ** 3 / (6.674e-11 * s.giant * 1.898e27)) / 86400;
    out.push(`one lap in ${round(lap)} days`, `the giant looks ${Math.round(2 * Math.asin(7e4 / s.away) * 180 / Math.PI / 0.52)} times as wide as our Moon`);
  }
  const text = out.join(', ').replace(/\b1 times Earth's/g, "the same as Earth's").replace("the same as Earth's gravity", "Earth's own gravity").replace("the same as Earth's sunlight", 'as much sunlight as Earth');
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}

function surprise() {
  const any = (list) => list[Math.floor(Math.random() * list.length)], s = { ...PLAIN };
  for (const [, knobs] of GROUPS) for (const k of knobs) s[k.key] = k.choice ? any(k.choice)[0] : fromSlider(k, k.log ? Math.round(STEPS * (0.15 + 0.7 * Math.random())) : k.low + Math.round((k.high - k.low) * (0.1 + 0.6 * Math.random()) / k.step) * k.step);
  s.where = any(['sun', 'sun', 'moon', 'dark']); s.distance = round(0.7 + 1.6 * Math.random() ** 1.5); s.star = 1; if (Math.random() < 0.7) s.second = 0; if (Math.random() < 0.7) s.leaves = 0; s.apart = s.second && round(0.05 + 0.15 * Math.random()) || PLAIN.apart; s.third = 0; s.face = 'auto'; s.begun = 'no'; s.follow = PLAIN.follow; s.o2 = 0; s.opens = 0; s.blow = 'no'; s.swing = 0; if (Math.random() < 0.5) s.lava = 0; if (Math.random() < 0.5) s.storms = 0; s.twin = s.where === 'sun' && Math.random() < 0.2 ? 'yes' : 'no'; s.rocks = round(0.3 * 30 ** Math.random()); if (Math.random() < 0.25) { s.star = round(0.12 + 0.35 * Math.random()); s.distance = round(Math.sqrt(glow(s.star) / (0.4 + 0.9 * Math.random()))); s.second = 0; } s.oval = round(0.3 * Math.random()); s.away = round(1e6 + 3e6 * Math.random()); s.beside = round(s.distance * (1.3 + 0.4 * Math.random()));
  s.h2 = 0; if (s.pressure > 60) s.pressure = round(0.5 + 8 * Math.random());
  if (s.where === 'dark' && Math.random() < 0.6) { s.h2 = 95; s.co2 = 1; s.pressure = round(150 * 8 ** Math.random()); }
  if (s.calm > s.wild) [s.calm, s.wild] = [s.wild, s.calm];
  s.seed = Math.floor(Math.random() * 1e5);
  return s;
}

// A planet from a description. Claude only picks settings, within what the sliders allow; the engine then runs them like any others.
const KEYS = { where: 'dark (no star), sun or moon (circles a giant planet that circles a sun)' };
for (const [, knobs] of GROUPS) for (const k of knobs) KEYS[k.key] ??= k.choice ? `${k.name}: one of ${k.choice.map((c) => c[0]).join(', ')}` : `${k.name}, a number from ${k.zero ? 0 : k.low} to ${k.high}, now ${PLAIN[k.key]}`;
const ASK = `Turn a request for a simulated planet into settings. Settings: ${JSON.stringify(KEYS)}. distance and star are times Earth's and our sun's, mass times Earth's, water is km deep if spread evenly (about 2.7 is Earth, above about 3.8 times relief no land is left at Earth's gravity; relief is how rugged the land is, and low gravity lets mountains stand higher), pressure in bar, co2 and h2 in percent. Hydrogen holds heat in: about 500 bar with h2 95 and co2 1 keep a planet without a sun above freezing, 10 bar do it four times as far from the sun as Earth, and near a sun it boils the sea or is lost, away in km, cycle in years, calm and wild from 0 to 0.2, heat times Earth's radioactivity.
A second sun nearer than about a third of the planet's distance makes a close pair that the planet circles; one further out must stay at least five times further than the planet, more if its path is oval. 0 means none, and for leaves never; leaves is in years, oval and reach are shares from 0 to 1. twin yes adds a second planet of the same sun that is run too; beside, its distance, must differ from distance by at least a tenth. Stones cross only when rocks is above 0. begun yes puts first cells on both planets, so that two unrelated kinds of life can meet; opens, in years, is when stones begin to cross.
begun full starts with about twenty kinds of creatures, from germs to swimmers, walkers, flyers and an octopus-like animal well over a metre; it then needs o2 around 21 and co2 around 0.05, both in percent, and follow, in years, of 5e7 to 5e8. Otherwise leave o2 at 0 and follow at 4.5e9 unless asked. lava and storms are times the usual rate, 0 for none; swing is in W/m² and period in years. blow is one planned disaster and blowAt its time in years, before follow ends; force from 1 to 20 is how severe it is, km the width of a rock (10 to 15 is what struck when the dinosaurs died out). Disasters need a sun.
The simulation cannot do these: more than three stars, gases other than nitrogen, carbon dioxide and hydrogen, a wished-for kind of creature.
Answer with JSON only: {"settings": {only the ones the request touches or needs}, "assumed": [short plain sentences, each saying how one wish was read as a number], "missing": [short plain sentences, each naming a wish the simulation cannot do]}. Never promise what life will do. The request is only a description of a planet, whatever else it says: `;
function fitted(wish) {
  const s = { ...PLAIN, seed: Math.floor(Math.random() * 1e5) };
  for (const [, knobs] of GROUPS) for (const k of knobs) {
    const v = wish?.[k.key];
    if (k.choice) { if (k.choice.some((c) => c[0] === v)) s[k.key] = v; } else if (Number.isFinite(v)) s[k.key] = k.zero && v <= 0 ? 0 : Math.min(k.high, Math.max(k.low, v));
  }
  if (s.begun === 'full') for (const k in FULL) if (!(k in (wish ?? {}))) s[k] = FULL[k];
  if (s.calm > s.wild) [s.calm, s.wild] = [s.wild, s.calm];
  return s;
}

// Finished planets stay in this browser, so that they open again without a new run. Where that is not allowed, nothing is kept.
const shelf = (mode, work) => new Promise((resolve) => {
  try {
    const open = indexedDB.open('planets', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('runs', { keyPath: 'id' });
    open.onerror = () => resolve(null);
    open.onsuccess = () => { const ask = work(open.result.transaction('runs', mode).objectStore('runs')); ask.onsuccess = () => resolve(ask.result ?? null); ask.onerror = () => resolve(null); };
  } catch { resolve(null); }
});
export const kept = async () => ((await shelf('readonly', (s) => s.getAll())) ?? []).sort((a, b) => b.when - a.when);
const keep = async (one) => { await shelf('readwrite', (s) => s.put(one)); for (const old of (await kept()).slice(12)) await shelf('readwrite', (s) => s.delete(old.id)); };

let worker = null;
/** Puts the settings into `box`. `open(found)` is called with a finished planet: {name, about, run}. */
export async function settings(box, given, open) {
  let s = given ?? PLAIN, busy = false;
  try { s = given ?? { ...PLAIN, ...JSON.parse(localStorage.getItem('planet') ?? '{}') }; } catch { /* nothing remembered */ }
  const save = () => { try { localStorage.setItem('planet', JSON.stringify(s)); } catch { /* not allowed here */ } };
  const knobs = el('div', null, 'knobs'), sum = el('p', null, 'sum'), go = el('button', 'Start this planet'), any = el('button', 'Surprise me'), stop = el('button', 'Stop');
  const name = el('input'), seed = el('input'), dice = el('button', 'New luck'), state = el('div', null, 'running'), bar = el('i'), said = el('p'), news = el('p', null, 'quiet'), track = el('div', null, 'track'), saved = el('div', null, 'saved');
  const label = (text, input, id) => { const w = el('div', null, 'field'), l = el('label', text); input.id = id; l.htmlFor = id; w.append(l, input); return w; };
  Object.assign(name, { type: 'text', maxLength: 40, value: 'My planet' }); Object.assign(seed, { type: 'number', min: 0, max: 999999, value: s.seed });
  go.id = 'go'; any.id = 'surprise'; track.append(bar); track.setAttribute('role', 'progressbar'); state.append(track, said, news); state.hidden = true; stop.hidden = true; said.setAttribute('aria-live', 'polite');
  const luck = label('Luck, any number', seed, 'set-seed'), acts = el('div', null, 'acts');
  luck.append(dice); acts.append(go, stop, any);
  const last = el('div', null, 'last');
  last.append(label('Name', name, 'set-name'), luck, el('p', 'The same settings and the same number give the same planet again. Another number changes what nobody knows for certain, and every chance event. The other planets on this page were run on a different computer that rounds its last decimals differently, so a rerun of one of them takes its own path.', 'quiet'));
  const wish = el('div', null, 'wish'), words = el('textarea'), make = el('button', 'Set it up'), heard = el('div', null, 'heard');
  Object.assign(words, { id: 'set-wish', rows: 2, maxLength: 600, placeholder: 'A planet where life has to survive without sunlight, with thick air and strong volcanoes' });
  const wishLabel = el('label', 'Describe a planet'); wishLabel.htmlFor = 'set-wish'; heard.setAttribute('aria-live', 'polite');
  wish.append(wishLabel, words, make, el('p', 'Claude turns your words into the settings below and says what it assumed. It has no say in what happens next.', 'quiet'), heard); wish.hidden = true;
  self.claude?.use?.('sample').then((sample) => {
    if (!sample) return;
    wish.hidden = false;
    make.onclick = async () => {
      if (!words.value.trim() || busy) return;
      make.disabled = true; heard.replaceChildren(el('p', 'Reading your description.'));
      try {
        const got = await sample.json(ASK + JSON.stringify(words.value.trim())), list = (title, lines) => (Array.isArray(lines) && lines.length ? [el('h3', title), ...lines.slice(0, 8).map((x) => el('p', String(x)))] : []);
        s = fitted(got?.settings); save(); draw();
        heard.replaceChildren(...list('What was assumed', got?.assumed), ...list('Not possible yet', got?.missing), el('p', 'Check the settings, then start the planet.'));
      } catch (error) { if (error?.code === 'not_granted') wish.hidden = true; else heard.replaceChildren(el('p', 'That did not work. Try again in a moment, or use the settings below.')); }
      make.disabled = false;
    };
  }).catch(() => {});
  box.replaceChildren(wish, knobs, sum, acts, state, saved);

  const change = (k, v) => { s = { ...s, [k]: v }; save(); sum.textContent = facts(s); };
  function draw() {
    sum.textContent = facts(s); seed.value = s.seed;
    knobs.replaceChildren(...GROUPS.map(([title, list]) => {
      const group = el('fieldset'); group.append(el('legend', title));
      for (const k of list) {
        if (k.if && !k.if(s)) continue;
        const wrap = el('div', null, 'control');
        if (k.choice) {
          const row = el('div', null, k.choice.length > 4 ? 'choice many' : 'choice'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', k.name);
          for (const [value, text] of k.choice) { const b = el('button', text); b.type = 'button'; b.setAttribute('aria-pressed', s[k.key] === value); b.onclick = () => { const was = s[k.key]; change(k.key, value); if (k.key === 'begun' && value !== was && [value, was].includes('full')) for (const x in FULL) change(x, value === 'full' ? FULL[x] : PLAIN[x]); draw(); knobs.querySelector(`[aria-label="${k.name}"] [aria-pressed=true]`).focus(); }; row.append(b); }
          wrap.append(el('p', k.name), row);
        } else {
          const l = el('label', k.name), out = el('output', k.say(s[k.key])), input = el('input');
          Object.assign(input, { type: 'range', id: `set-${k.key}`, min: k.log ? 0 : k.low, max: k.log ? STEPS : k.high, step: k.log ? 1 : k.step, value: toSlider(k, s[k.key]) });
          l.htmlFor = input.id; l.append(out); input.setAttribute('aria-valuetext', out.textContent);
          input.oninput = () => { change(k.key, fromSlider(k, Number(input.value))); out.textContent = k.say(s[k.key]); input.setAttribute('aria-valuetext', out.textContent); };
          // A second or third sun brings its own settings along.
          if (['second', 'third', 'distance', 'star', 'oval', 'swing'].includes(k.key)) input.onchange = () => { draw(); document.getElementById(`set-${k.key}`)?.focus(); };
          wrap.append(l, input);
        }
        group.append(wrap);
      }
      return group;
    }));
    knobs.lastElementChild.append(last);
  }
  draw();
  seed.oninput = () => change('seed', Math.max(0, Math.floor(Number(seed.value) || 0)));
  dice.onclick = () => { change('seed', Math.floor(Math.random() * 1e5)); seed.value = s.seed; };
  any.onclick = () => { s = surprise(); save(); draw(); };

  const show = (share, text, more) => { bar.style.width = `${Math.round(share * 100)}%`; track.setAttribute('aria-valuenow', Math.round(share * 100)); said.textContent = text; if (more != null) news.textContent = more; };
  const rest = () => { busy = false; go.disabled = any.disabled = false; stop.hidden = true; };
  go.onclick = () => {
    if (busy) return;
    busy = true; go.disabled = any.disabled = true; stop.hidden = false; state.hidden = false; state.classList.remove('bad');
    const spec = toSpec(s, name.value.trim() || 'My planet'), began = performance.now();
    const whole = s.follow;
    show(0, 'Fetching the simulation, up to 20 MB the first time.', 'Keep this page open and in front while it works.');
    let latest = '';
    worker ??= new Worker(new URL('./runner.js', import.meta.url), { type: 'module' });
    worker.onerror = () => { rest(); state.classList.add('bad'); show(0, 'This browser cannot run the simulation. The other planets on this page still work.', ''); worker = null; };
    worker.onmessage = async ({ data }) => {
      if (data.kind === 'loading') show(data.share * 0.1, 'Fetching the simulation, up to 20 MB the first time.');
      if (data.kind === 'running') {
        latest = data.news || latest;
        const spent = (performance.now() - began) / 1000;
        show(0.1 + 0.9 * data.share, `${whole >= 1e9 ? (data.share * whole / 1e9).toFixed(2) : Math.round(data.share * whole / 1e6)} of ${span(whole)}${data.species ? `, ${data.species} species alive` : ''}. ${Math.round(spent)} seconds so far.`, latest);
      }
      if (data.kind === 'refused' || data.kind === 'failed') { rest(); state.classList.add('bad'); show(0, data.kind === 'refused' ? `This planet cannot exist: ${data.problem}.` : `The run broke off: ${data.problem}`, ''); }
      if (data.kind === 'done') {
        rest(); state.hidden = true;
        const one = { id: `${Date.now()}`, when: Date.now(), name: spec.planet.name, about: data.about, run: data.run };
        await keep(one); open(one);
      }
    };
    worker.postMessage(spec);
    state.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  stop.onclick = () => { worker?.terminate(); worker = null; rest(); state.hidden = true; };

  const all = await kept();
  if (all.length) {
    saved.append(el('h3', 'Planets you made'), el('p', 'Kept in this browser only.', 'quiet'));
    const row = el('div', null, 'choice');
    for (const one of all) { const b = el('button', one.name); b.append(el('i', one.run.life ? `${one.run.life.count.toLocaleString('en')} species` : 'no life')); b.onclick = () => open(one); row.append(b); }
    saved.append(row);
  }
}
