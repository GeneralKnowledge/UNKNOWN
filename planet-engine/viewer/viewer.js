// Shows recorded simulations. Nothing here decides what happens to a planet; it only reads the runs.
const $ = (id) => document.getElementById(id);
import { createLife, feeding } from './life.js';
import { fromSpec, settings } from './settings.js';
import { span, ticks } from './time.js';
import { showUniverse } from './universe.js';
const COLOURS = { ice: 'var(--ice)', ocean: 'var(--ocean)', deep: 'var(--deepice)' };
const JUMPS = [['Start', 0], ['1 million', 1e6], ['10 million', 1e7], ['50 million', 5e7], ['100 million', 1e8], ['200 million', 2e8], ['500 million', 5e8], ['1 billion', 1e9], ['4 billion', 4e9]];
const PULLS = { burial: 'How much dead matter gets buried', iron_trap: 'Phosphate caught by iron', cooked_gas: 'Gas from buried old life', sea_floor_phosphate: 'Phosphate from the sea floor',
  ice_viscosity: 'Stiffness of warm ice', radiogenic_factor: 'Radioactive rock',
  initial_temperature_shift: 'Heat at the start', mantle_viscosity: 'Stiffness of the mantle',
  vent_efficiency: 'Water reaching new crust', origin_rate: 'How often life can start',
  volcanic_carbon: 'Carbon from volcanoes', weathering_warmth: 'How warmth speeds weathering',
  upkeep: 'Energy cells need to stay alive', mutation_tempo: 'Speed of mutation', rock_carbon: 'Carbon in deep rock',
};

const trim = (x, d) => x.toFixed(d).replace(/\.0+$|(\.\d*?)0+$/, '$1');
const km = (m) => (m <= 0 ? 'none' : m < 1000 ? `${Math.round(m)} m` : `${trim(m / 1000, m < 1e4 ? 1 : 0)} km`);
const age = (y) => (y >= 1e9 ? `${(y / 1e9).toFixed(2)} billion years` : y >= 1e6 ? `${trim(y / 1e6, y < 1e7 ? 1 : 0)} million years`
  : y > 0 ? `${Math.round(y).toLocaleString('en')} years` : 'The start');
const power = (w) => (w <= 0 ? 'none' : w >= 1e9 ? `${trim(w / 1e9, 1)} GW` : w >= 1e6 ? `${trim(w / 1e6, 0)} MW` : `${trim(w / 1e3, 0)} kW`);
const el = (tag, text, className) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (className) e.className = className; return e; };
const node = (tag, attrs, text) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  return e;
};

const load = async (name) => { const r = await fetch(`data/${name}.json`); if (!r.ok) throw new Error(name); return r.json(); };
const PLACES = {
  universe: { tab: 'Universe', what: 'Many worlds at once', title: 'Worlds', start: 4.5e9 },
  garden: { tab: 'Garden', what: 'Full of life at once', title: 'Garden, full of life from the start', start: 2e8 },
  nereid: { tab: 'Nereid', what: 'No sun at all', title: 'Nereid, a planet without a sun', start: 1.2e9 },
  thalassa: { tab: 'Thalassa', what: 'Endless ocean', title: 'Thalassa, an endless ocean', start: 3.6e9 },
  skerra: { tab: 'Skerra', what: 'Only islands', title: 'Skerra, a world of islands', start: 2.5e9 },
  isfell: { tab: 'Isfell', what: 'Holes in the ice', title: 'Isfell, an ocean under ice', start: 2.5e9 },
  ondra: { tab: 'Ondra', what: 'Kneaded moon', title: 'Ondra, the moon of a giant', start: 2e9 },
  earth: { tab: 'Earth', what: 'The check', title: 'Earth, to check the engine', start: 4.5e9 },
  own: { tab: 'Your own', what: 'Set it up yourself', title: 'Make a planet', start: 4.5e9 },
};
const page = document.querySelector('main').innerHTML, top = document.querySelector('header').innerHTML;

// Fills the page with one world. Choosing another world starts again from the empty page.
async function start(place, mine = null, from = null) {
  document.querySelector('header').innerHTML = top;
  document.querySelector('main').innerHTML = page;
  $('worlds').append(...Object.entries(PLACES).map(([id, p]) => {
    const a = el('button', p.tab);
    a.onclick = () => { if (id !== place || mine) go(id); };
    a.append(el('span', p.what));
    if (id === place) a.setAttribute('aria-current', 'page');
    return a;
  }));
  const go = (id, ...more) => { leave(); start(id, ...more).then(() => { scrollTo(0, 0); $('worlds').querySelector('[aria-current]').focus({ preventScroll: true }); }); };
  let leave = () => {};
  $('trust').hidden = place === 'own' && !mine;
  if (place === 'universe') {
    if (!mine) {
      for (const id of ['stage', 'life', 'climate', 'time', 'treeBox', 'past', 'luck']) $(id).hidden = true;
      document.body.classList.remove('sunlit');
      $('universe').hidden = false;
      $('name').textContent = PLACES.universe.title; $('lede').textContent = 'Opening the universe.';
      const visit = async (w, number, when) => {
        const { about, runs } = await load(`universe/${w.id}`), run = runs[w.histories.filter((h) => h.status === 'done').findIndex((h) => h.number === number)];
        go('universe', { name: `World ${String(w.id).padStart(2, '0')}, history ${number}`, about, run, world: w, number, when, visit, finds: seen.index.finds.filter((f) => f.world === w.id && f.number === number) });
      };
      const seen = await showUniverse($('universe'), load, visit);
      $('lede').textContent = `${seen.worlds} planets nobody designed, each run ${seen.histories / seen.worlds} times. ${seen.done < seen.histories ? `${seen.done} of ${seen.histories} histories are finished so far. ` : ''}Life started in ${seen.alive} of ${seen.done} histories. The laboratory compared them all and picked out what was unusual.`;
      return;
    }
    const trail = el('div', null, 'trail'), back = el('button', 'Back to all worlds');
    back.onclick = () => go('universe');
    trail.append(back, ...mine.world.histories.filter((h) => h.status === 'done').map((h) => { const b = el('button', `History ${h.number}`); b.setAttribute('aria-pressed', h.number === mine.number); b.onclick = () => { if (h.number !== mine.number) leave(), mine.visit(mine.world, h.number); }; return b; }));
    $('lede').after(trail);
  }
  // A planet that was run beside another: either of the two can be looked at.
  const pair = mine?.pair ?? (mine?.run.near ? { first: mine, second: { ...mine, name: mine.run.near.about.name, about: mine.run.near.about, run: { ...mine.run.near.run, near: null }, finds: [], when: null } } : null);
  if (pair) {
    const both = el('div', null, 'trail');
    both.append(...[pair.first, pair.second].map((one) => { const b = el('button', one.about.name); b.setAttribute('aria-pressed', one.run === mine.run); b.onclick = () => { if (one.run !== mine.run) go(place, { ...one, pair }); }; return b; }));
    $('lede').after(both);
  }
  if (place === 'own') {
    $('make').hidden = false;
    settings($('make'), mine ? fromSpec((pair?.first ?? mine).run.spec) : from, (one) => go('own', one));
    if (!mine) {
      for (const id of ['stage', 'life', 'climate', 'time', 'treeBox', 'past', 'luck']) $(id).hidden = true;
      document.body.classList.remove('sunlit');
      $('name').textContent = PLACES.own.title;
      $('lede').textContent = 'Choose its sun, its size, its water and its air. Then the simulation runs right here, with nothing decided in advance.';
      return;
    }
    $('trust').after($('make'));               // the result first, the settings for the next one below it
    $('make').prepend(el('h2', 'Change it and run it again'));
  }
  const [data, runs, seeds] = mine ? [mine.about, [], null] : await Promise.all([load(`${place}/about`), load(`${place}/runs`), load(`${place}/seeds`).catch(() => null)]);
  const own = mine ? mine.run : await load(`${place}/own`);
  const END = own.years.at(-1), SUN = data.sun;
  const F = Object.fromEntries(data.fields.map((name, i) => [name, i]));
  let world = own, shown = own, years = own.years, now = 0, playing = 0, globe = null, others = null;
  leave = () => stop();
  document.body.classList.toggle('sunlit', SUN);
  const endText = (w) => span(END, w < 500);
  const HOT = 1000;   // the engine stops working out temperatures once the oceans have boiled
  const celsius = (k) => k > HOT ? 'too hot to calculate' : `${Math.round(k - 273.15)} °C`;
  const gas = (bar) => (bar < 2e-6 ? 'almost none' : bar < 1e-3 ? `${Math.round(bar * 1e6)} ppm` : `${Number(bar.toPrecision(2))} bar`);

  // One moment of the run, between two recorded samples.
  function at(t) {
    let i = 1;
    while (i < years.length - 1 && years[i] < t) i++;
    const f = Math.min(1, Math.max(0, (t - years[i - 1]) / (years[i] - years[i - 1] || 1)));
    return (name) => { const track = world.tracks[F[name]]; return track[i - 1] + (track[i] - track[i - 1]) * f; };
  }

  function drawNow() {
    const v = at(now), F0 = world.tracks[F.ocean_depth][0] + world.tracks[F.ice_thickness][0];
    const ice = v('ice_thickness'), ocean = v('ocean_depth'), deep = v('deep_ice');
    $('age').textContent = age(now);
    const lost = SUN && now >= (world.sky?.leaves ?? Infinity);
    const airy = (v) => (F.hydrogen == null ? [] : [['Hydrogen', v('hydrogen') ? gas(v('hydrogen')) : 'too little to matter'], ['Methane', gas(v('methane'))]]);
    const facts = SUN ? [
      ['Average surface', celsius(v('surface_temperature'))],
      [world.sky?.facing ? 'Deep night side and midday point' : 'Coldest and warmest belt', v('coldest') > 360 ? 'no difference' : `${Math.round(v('coldest') - 273.15)} and ${celsius(v('warmest'))}`],
      ['Under ice', `${Math.round(v('ice_cover') * 100)}%`],
      [v('ice_cover') > 0.99 && v('co2') > 1 ? 'Carbon dioxide, much of it frozen' : 'Carbon dioxide', gas(v('co2'))],
      ...airy(v),
      ['Oxygen', gas(v('oxygen'))],
      [world.sky?.stars.length > 1 ? 'Light of all its stars, Earth now = 100' : 'Sunlight, Earth now = 100', lost ? 'none, the star is gone' : `${Math.round(v('sunlight') / 13.61)}`],
      ['Ocean', ocean < 1 ? (v('surface_temperature') > 360 ? 'boiled away' : 'none') : `${km(ocean)} deep`],
      ...v('high_temperature') && world.heights ? [['Highest peaks', km(world.heights[2])], ['On its high ground', `${Math.round(v('high_temperature') - 273.15)} °C, ${gas(v('high_pressure'))} of air`]] : [],
      ['Heat from below', `${trim(v('heat_flux') * 1000, 0)} mW/m²`],
      ...v('ice_cover') > 0.99 ? [['Ice shell', km(ice)], ['Open to the light', v('openings') > 0 ? `1 part in ${Math.round(Number((1 / v('openings')).toPrecision(1))).toLocaleString('en')}` : 'nowhere']] : [],
      ...world.giant ? [['Unevenness of its orbit', `${(v('eccentricity') * 100).toFixed(1)}%`], ['Heat from being kneaded', `${trim(v('tidal_flux') * 1000, 0)} mW/m²`]] : [],
    ] : [
      ['Surface', `${Math.round(v('surface_temperature') - 273.15)} °C`],
      ...F.hydrogen == null ? [] : [...airy(v), ['Carbon dioxide', gas(v('co2'))]],
      ['Ice shell', ice < 1 ? 'none, the sea is open' : km(ice)],
      ['Liquid ocean', km(ocean)],
      ['Dense ice on the sea floor', km(deep)],
      ['Heat from below', `${trim(v('heat_flux') * 1000, 0)} mW/m²`],
      ['Mantle', `${Math.round(v('mantle_temperature') - 273.15).toLocaleString('en')} °C`],
      ['Energy microbes could use', power(v('chemical_power'))],
    ];
    $('facts').replaceChildren(...facts.map(([k, x]) => { const d = el('div'); d.append(el('dt', k), el('dd', x)); return d; }));
    for (const b of $('history').querySelectorAll('button')) b.classList.toggle('past', Number(b.dataset.t) <= now);
    const c = $('column');
    c.setAttribute('aria-valuemax', Math.round(END / 1e6)); c.setAttribute('aria-valuenow', Math.round(now / 1e6));
    for (const one of climate) { const x = one.x(now); one.cursor.setAttribute('x1', x); one.cursor.setAttribute('x2', x); }
    c.setAttribute('aria-valuetext', `${age(now)}, ice ${km(ice)}, ocean ${km(ocean)}`);
    if (chart) { const x = chart.x(now); chart.cursor.setAttribute('x1', x); chart.cursor.setAttribute('x2', x); }
    life.now(now);
    if (globe) {
      const total = ice + ocean + deep || 1, steam = SUN && v('surface_temperature') > 360 && (F.hydrogen == null || ocean < 1) ? 1 : 0;
      // Water is a thin skin on a real planet, so its layers are drawn thicker than they are; the page says so.
      const skin = Math.min(0.2, Math.max(0.05, 0.05 + 0.13 * Math.sqrt((world.spec.hydrosphere?.ocean_depth_km ?? 0) / 80)));
      const rock = steam ? 0.995 : 1 - skin, radius = world.radius_km * 1000;
      globe.set({
        core: rock * world.core_km / world.radius_km, rock, bed: rock + skin * deep / total,
        sea: 1 - skin * ice / total, lid: rock * v('lithosphere') / radius,
        heat: Math.min(1, Math.max(0.15, (v('mantle_temperature') - 1350) / 600)),
        melt: Math.min(1, Math.log10(1 + v('melt_rate') * 0.3)), frost: SUN && !lost ? 0 : 1,
        steam, oneFace: world.sky?.facing ? 1 : 0, cover: SUN ? v('ice_cover') : F.hydrogen != null && ice < 1 && ocean > 1 ? 0 : 1, land: SUN ? Math.max(0, 1 - (1 - (world.land ?? 0)) * (ocean + ice + deep) / (F0 || 1)) : 0,
        holes: SUN && v('ice_cover') > 0.99 && v('openings') > 0 ? Math.min(1, Math.max(0.15, (Math.log10(v('openings')) + 5) / 3)) : 0, giant: world.giant ? 1 : 0,
        size: 0.72 + 0.28 * Math.min(1, world.radius_km / 8900),
      });
    }
  }

  let chart = null, climate = [];
  const axis = (svg, x, w, h) => {
    // Round numbers, and the end; one that would run into the end's label is left out.
    const room = x(END) - endText(w).length * 7 - 8;
    for (const [t, text] of ticks(0, END)) if (!t || x(t) < room) svg.append(node('text', { x: x(t), y: h - 6, 'text-anchor': t ? 'middle' : 'start' }, text));
    svg.append(node('text', { x: x(END), y: h - 6, 'text-anchor': 'end' }, endText(w)));
  };

  // Temperature and carbon dioxide, one chart each on the same time axis.
  function drawClimate() {
    climate = [];
    if (!SUN) return;
    const track = (name) => world.tracks[F[name]], left = 58, right = 10, top = 10, bottom = 26;
    const plot = (id, low, high, marks, label) => {
      const svg = $(id).firstElementChild, w = svg.clientWidth, h = svg.clientHeight;
      const x = (t) => left + (w - left - right) * t / END, y = (v) => top + (h - top - bottom) * (1 - (Math.min(high, Math.max(low, v)) - low) / (high - low));
      svg.replaceChildren();
      for (const m of marks) if (m >= low && m <= high) svg.append(node('line', { x1: left, x2: w - right, y1: y(m), y2: y(m), stroke: 'var(--line)' }), node('text', { x: left - 8, y: y(m) + 4, 'text-anchor': 'end' }, label(m)));
      axis(svg, x, w, h);
      const line = (values) => `M${values.map((v, i) => `${x(years[i]).toFixed(1)},${y(v).toFixed(1)}`).join('L')}`;
      const cursor = node('line', { y1: top, y2: h - bottom, stroke: 'var(--hot)', 'stroke-width': 2 });
      svg.onpointerdown = svg.onpointermove = (e) => {
        const t = Math.min(END, Math.max(0, (e.clientX - svg.getBoundingClientRect().left - left) / (w - left - right) * END)), v = at(t), tip = $(id).lastElementChild;
        if (e.type === 'pointerdown' || e.buttons) { stop(); now = t; drawNow(); }
        tip.hidden = false;
        tip.replaceChildren(el('strong', age(t)), document.createElement('br'), id === 'warmth' ? v('surface_temperature') > 360 ? 'too hot to calculate' : `${celsius(v('surface_temperature'))} on average, ${Math.round(v('coldest') - 273.15)} to ${celsius(v('warmest'))}` : `${gas(v('co2'))} of carbon dioxide`);
        tip.style.top = '14px'; tip.style.left = `${Math.min(w - tip.offsetWidth - 4, Math.max(4, x(t) + 12))}px`;
      };
      svg.onpointerleave = () => { $(id).lastElementChild.hidden = true; };
      climate.push({ x, cursor });
      return { svg, line, cursor };
    };
    const c = (name) => track(name).map((k) => Math.min(100, k - 273.15)), cold = c('coldest'), warm = c('warmest');
    const low = Math.min(-20, ...cold), high = Math.max(40, ...warm), step = high - low > 130 ? 50 : 20;
    const marks = []; for (let m = Math.ceil(low / step) * step; m <= high; m += step) marks.push(m);
    if (!$('warmth').firstElementChild.clientWidth) return;
    const a = plot('warmth', low, high, marks, (m) => `${m} °C`);
    a.svg.append(node('path', { d: `${a.line(warm)}L${a.line(cold).slice(1).split('L').reverse().join('L')}Z`, fill: 'var(--hot)', opacity: 0.28 }),
      node('path', { d: a.line(c('surface_temperature')), fill: 'none', stroke: 'var(--hot)', 'stroke-width': 2.5 }), a.cursor);
    const levels = track('co2').map((v) => Math.log10(Math.max(1e-7, v))), least = Math.max(-7, Math.floor(Math.min(...levels, -4)));
    const b = plot('carbon', least, Math.max(0, Math.ceil(Math.max(...levels))), [-6, -4, -2, 0, 2, 4], (m) => (m === -6 ? '1 ppm' : m === -4 ? '100 ppm' : m === -2 ? '0.01 bar' : `${10 ** m} bar`));
    b.svg.append(node('path', { d: b.line(levels), fill: 'none', stroke: 'var(--ocean)', 'stroke-width': 2.5 }), b.cursor);
  }

  // How wide each star stands in the sky, in degrees.
  const suns = (sky) => sky?.stars.map((star, i) => ({ mass: star.mass, near: !!star.near, wide: 0.533 * star.mass ** 0.8 / (i === 0 || star.near ? sky.distance : star.separation) }));
  const airAt = (t) => {
    const v = at(t), temperature = v('surface_temperature');
    return SUN && v('sunlight') > 0 ? { sun: true, high: F.high_temperature == null ? 300 : v('high_temperature'), suns: suns(world.sky), co2: v('co2'), oxygen: v('oxygen'), methane: v('methane'), temperature, cold: v('ice_cover') > 0.9, giant: world.giant?.wide, sun_size: world.sun_size } : { sun: false, co2: 0, oxygen: 0, methane: 0, temperature, cold: v('ice_thickness') > 1 };
  };
  const life = createLife(data, (t) => { stop(true); now = t; drawNow(); }, airAt);
  function drawColumn() {
    const svg = $('column').firstElementChild, w = svg.clientWidth, h = svg.clientHeight;
    if (!w) return;
    const left = 46, right = 10, top = 26, bottom = 26;
    const [ice, ocean, deep] = ['ice_thickness', 'ocean_depth', 'deep_ice'].map((n) => world.tracks[F[n]]);
    const most = Math.max(1, ...years.map((_, i) => ice[i] + ocean[i] + deep[i]));
    const x = (t) => left + (w - left - right) * t / END, y = (m) => top + (h - top - bottom) * m / most;
    const area = (upper, lower) => `M${years.map((t, i) => `${x(t).toFixed(1)},${y(upper(i)).toFixed(1)}`).join('L')}L${
      years.map((t, i) => `${x(t).toFixed(1)},${y(lower(i)).toFixed(1)}`).reverse().join('L')}Z`;
    svg.replaceChildren(
      node('rect', { x: left, y: top, width: w - left - right, height: h - top - bottom, fill: 'var(--rock)' }),
      node('path', { d: area(() => 0, (i) => ice[i]), fill: COLOURS.ice }),
      node('path', { d: area((i) => ice[i], (i) => ice[i] + ocean[i]), fill: COLOURS.ocean }),
      node('path', { d: area((i) => ice[i] + ocean[i], (i) => ice[i] + ocean[i] + deep[i]), fill: COLOURS.deep }));
    axis(svg, x, w, h);
    const step = [1, 2, 5, 10, 20, 50].find((s) => most / 1000 / s <= 5) || 100;
    for (let d = 0; d * 1000 <= most; d += step) svg.append(node('text', { x: left - 8, y: y(d * 1000) + 4, 'text-anchor': 'end' }, d ? `${d} km` : '0'));
    for (const [t, kind, text] of world.events) if (t > 0 && (['sealed', 'frozen', 'churn', 'volcanoes end', 'thawed', 'snowball', 'snowball ends', 'steam', 'dry', 'openings', 'openings close', 'kneaded', 'star leaves', 'impact deadly', 'plague fatal'].includes(kind) || kind.startsWith('disaster '))) {
      const mark = node('path', { d: `M${x(t) - 5},${top - 12}h10l-5,8z`, fill: 'var(--hot)' });
      mark.append(node('title', {}, text));
      svg.append(mark);
    }
    const cursor = node('line', { y1: top - 4, y2: h - bottom, stroke: 'var(--hot)', 'stroke-width': 3 });
    svg.append(cursor);
    chart = { x, cursor, time: (px) => Math.min(END, Math.max(0, (px - left) / (w - left - right) * END)) };
    drawClimate();
    life.tree();
    drawNow();
  }

  const full = () => !!world.spec?.biology?.founders;           // full of life from the start: nothing began here
  const beginning = (t) => (full() ? 'It is full of life from the start' : world.spec?.biology?.initial_life ? 'Life is put at its hot vents at the start' : `Life starts at its hot vents after ${age(t)}`);
  function lede() {
    if (F.hydrogen != null) return hydrogenLede();
    if (SUN) return sunlitLede();
    const when = (kind) => world.events.find((e) => e[1] === kind)?.[0], end = span(END);
    const frozen = when('frozen'), began = when('life') ?? when('given'), last = world.life?.moments.at(-1).reduce((sum, h) => sum + h[1], 0);
    const water = at(0)('ocean_depth') + at(0)('ice_thickness') < 1 ? 'It has no water, and no sun.' : frozen == null ? `Its ocean stays liquid under the ice for all ${end}, without any sun.` : frozen === 0 ? 'Its water is frozen solid from the start.' : `Its ocean freezes solid after ${age(frozen)}.`;
    if (began == null) return `${water} In this run life never starts.`;
    return `${beginning(began)}. ${water} ${last ? `Something is still alive below at the end.` : `After ${end} nothing is left alive.`}`;
  }

  function hydrogenLede() {
    const when = (kind) => world.events.find((e) => e[1] === kind)?.[0], v = at(END), gone = when('star leaves'), began = when('life') ?? when('given'), left = world.life?.moments.at(-1).reduce((sum, h) => sum + h[1], 0);
    const star = gone != null ? `It loses its star after ${age(gone)}. ` : SUN ? '' : 'It has no star. ';
    const air = v('hydrogen') > 0 ? `${v('methane') > v('hydrogen') ? 'Most of its hydrogen has been turned into methane' : `Thick air with ${gas(v('hydrogen'))} of hydrogen holds its heat in`}` : `Its hydrogen is lost to space after ${age(when('hydrogen gone') ?? END)}`;
    const sea = v('ocean_depth') < 1 ? (v('ice_thickness') > 1 ? 'the sea is frozen to the bottom' : 'no sea is left') : v('ice_thickness') > 1 || SUN && v('ice_cover') > 0.99 ? `an ocean ${km(v('ocean_depth'))} deep lies under ice` : `an ocean ${km(v('ocean_depth'))} deep lies open`;
    return `${star}${air}. At the end it is ${celsius(v('surface_temperature'))} on average and ${sea}.${began == null ? ' In this run life never starts.' : ` ${beginning(began)}, and ${left ? `${left === 1 ? 'one species is' : `${left} species are`} alive at the end` : 'nothing is alive at the end'}.`}`;
  }

  // What became of a planet that was given its life.
  function ledger() {
    const left = world.life?.moments.at(-1).flatMap((h) => h[2].map((x) => x[0])) ?? [], given = Object.entries(world.life?.species ?? {}).filter(([, s]) => s.given), still = given.filter(([, s]) => s.died == null).length;
    const blows = world.events.filter((e) => e[1].startsWith('disaster ') || e[1] === 'impact deadly').length;
    return `${blows ? ` It is struck ${blows === 1 ? 'once' : `${blows} times`}.` : ''} After ${span(END)} ${!left.length ? 'nothing is alive' : still ? `${still === 1 ? 'one' : still} of the kinds it was given still ${still === 1 ? 'lives' : 'live'}` : 'none of the kinds it was given is left, only their descendants'}.`;
  }

  function sunlitLede() {
    const when = (kind) => world.events.find((e) => e[1] === kind)?.[0];
    const gone = when('star leaves'), v = at(END), steam = when('steam'), dry = when('dry'), end = span(END), began = when('life') ?? when('given');
    const living = began == null ? ' In this run life never starts.' : ` ${beginning(began)}${when('life ends') >= steam ? ' and dies when the oceans boil' : ''}.${full() ? ledger() : ''}`;
    if (gone != null) {
      const left = world.life?.moments.at(-1).reduce((sum, h) => sum + h[1], 0);
      return `It loses its star after ${age(gone)}. The air falls as snow and the surface cools to ${celsius(v('surface_temperature'))}. ${v('ocean_depth') > 1 ? `An ocean ${km(v('ocean_depth'))} deep stays liquid under the ice.` : 'The sea freezes to the bottom.'}${began == null ? ' In this run life never starts.' : ` ${full() ? 'It was full of life from the start' : `Life started after ${age(began)}`}, and ${left ? `${left === 1 ? 'one species is' : `${left} species are`} still alive at the end.` : 'nothing is alive at the end.'}`}`;
    }
    if (steam != null || dry != null || v('surface_temperature') > 360) return `${steam == null || steam < 1e7 ? 'It is too close to its sun from the start' : `Its brightening ${world.sky?.stars.length > 1 ? "suns boil" : "sun boils"} the oceans after ${age(steam)}`}, and the steam ${dry == null ? 'slowly escapes to space' : `is ${dry < 1e7 ? 'soon gone' : `gone after ${age(dry)}`}`}.${living}`;
    const sides = world.sky?.facing ? 'One side always has day, the other always night. ' : '';
    const frozen = world.events.filter((e) => e[1] === 'snowball').length;
    if (world.tracks[F.ocean_depth][0] + world.tracks[F.ice_thickness][0] < 1) return `It has no water, so nothing can live there. It ends at ${celsius(v('surface_temperature'))} on average.`;
    if (v('ice_cover') > 0.99) return `${sides}Ice covers all of it at the end, at ${celsius(v('surface_temperature'))} on average.${v('ocean_depth') > 1 ? ' An ocean survives underneath.' : ''}${when('openings') != null ? ' Volcanoes keep holes in the ice open to the light.' : ''}${living}`;
    const thaw = world.tracks[F.ice_cover][3] > 0.99 && when('snowball ends');
    if (thaw) return `${sides}It starts frozen all over and thaws after ${age(thaw)}, when ${thaw > 3e8 ? 'its sun is brighter and ' : ''}the air is thick with volcanic gas.${when('openings') != null ? ' Until then volcanoes keep holes in the ice open to the light.' : ''} It ends at ${celsius(v('surface_temperature'))} on average.${living}`;
    if (sides) return `${sides}The midday point ends at ${celsius(v('warmest'))}, the deep night side at ${celsius(v('coldest'))}, and ice covers ${Math.round(v('ice_cover') * 100)}% of it.${living}`;
    const brighter = Math.round((v('sunlight') / world.tracks[F.sunlight][0] - 1) * 100);
    return `Volcanoes and weathering keep it liveable for all ${end}${brighter > 4 ? `, although its sun grows ${brighter}% brighter` : ''}. It ends at ${celsius(v('surface_temperature'))} on average${frozen ? `, after freezing over ${frozen === 1 ? 'once' : `${frozen} times`}` : ''}.${living}`;
  }

  function show(next, times) {
    world = next; years = times;
    $('name').textContent = mine ? mine.name : PLACES[place].title;
    $('lede').textContent = lede();
    life.show(world);
    for (const b of $('runs').children) b.setAttribute('aria-pressed', Number(b.dataset.seed) === world.seed);
    $('history').replaceChildren(...gathered(world.events).map(([t, , text]) => {
      const li = el('li'), b = el('button');
      b.dataset.t = t;
      b.append(el('span', age(t)), el('span', text));
      b.onclick = () => { stop(); now = t; drawNow(); };
      li.append(b);
      return li;
    }));
    drawColumn();
  }

  // A planet can freeze and thaw hundreds of times. The list tells the first three times, then how often and until when.
  function gathered(events) {
    const swing = (e) => e[1] === 'snowball' || e[1] === 'snowball ends', freezes = events.filter((e) => e[1] === 'snowball');
    if (freezes.length <= 8) return events;
    const from = freezes[3][0], rest = events.filter((e) => swing(e) && e[0] >= from), last = rest.at(-1);
    const told = [from, 'snowball', `It freezes over ${freezes.length - 3} more times, until ${age(last[0])}, and ${last[1] === 'snowball' ? 'stays frozen after the last' : 'thaws after the last'}`];
    return events.flatMap((e) => !swing(e) || e[0] < from ? [e] : e === rest[0] ? [told] : []);
  }

  function stop(told) { if (told !== true) life.stop(); cancelAnimationFrame(playing); playing = 0; $('play').textContent = 'Play'; }
  $('play').onclick = () => {
    if (playing) return stop();
    if (now >= END) now = 0;
    $('play').textContent = 'Pause';
    let last = performance.now();
    const tick = (t) => {
      now = Math.min(END, now + (t - last) / 25000 * END);
      last = t;
      life.stop();
      drawNow();
      if (now >= END) stop(); else playing = requestAnimationFrame(tick);
    };
    playing = requestAnimationFrame(tick);
  };
  $('jumps').append(...(END < 1e9 ? JUMPS.filter(([, t]) => t <= END) : JUMPS.filter(([, t]) => t < END && ![1e7, 5e7, 2e8].includes(t))).map(([text, t]) => { const b = el('button', text); b.onclick = () => { stop(); now = t; drawNow(); }; return b; }));

  {
    const c = $('column'), tip = $('tip');
    let down = false;
    const move = (e) => {
      const box = c.getBoundingClientRect(), t = chart.time(e.clientX - box.left), v = at(t);
      if (down) { now = t; drawNow(); }
      tip.hidden = false;
      tip.replaceChildren(el('strong', age(t)), document.createElement('br'), `ice ${km(v('ice_thickness'))}, ocean ${km(v('ocean_depth'))}, dense ice ${km(v('deep_ice'))}`);
      tip.style.top = '34px';
      tip.style.left = `${Math.min(box.width - tip.offsetWidth - 4, Math.max(4, e.clientX - box.left + 14))}px`;
    };
    c.addEventListener('pointerdown', (e) => { stop(); down = true; c.setPointerCapture(e.pointerId); move(e); });
    c.addEventListener('pointermove', move);
    for (const k of ['pointerup', 'pointercancel']) c.addEventListener(k, () => { down = false; });
    c.addEventListener('pointerleave', () => { tip.hidden = true; });
    c.addEventListener('keydown', (e) => {
      const by = { ArrowRight: END / 90, ArrowUp: END / 90, ArrowLeft: -END / 90, ArrowDown: -END / 90, PageUp: END / 9, PageDown: -END / 9, Home: -END, End: END }[e.key];
      if (by) { e.preventDefault(); stop(); now = Math.min(END, Math.max(0, now + by)); drawNow(); }
    });
  }

  $('alter').onclick = () => (mine && place === 'own' ? $('make').scrollIntoView({ behavior: 'smooth' }) : go('own', null, fromSpec(world.spec)));
  $('luckRuns').hidden = !!mine;

  // The same planet with other seeds
  $('runs').append(...runs.map((run) => {
    const b = el('button', String(run.seed));
    b.dataset.seed = run.seed;
    if (data.life) b.append(el('i', run.life == null ? 'no life' : `${run.species.toLocaleString('en')} species`));
    b.onclick = async () => {
      stop();
      try { others ??= await load(`${place}/others`); shown = [own, ...others].find((r) => r.seed === run.seed); } catch { $('runsNote').textContent = 'That run could not be loaded. Try again.'; return; }
      show(shown, shown.years);
      life.best();
    };
    return b;
  }));

  // Many seeds, once they have been run
  const LINES = [data.life && ['living', 'Something is alive', 'var(--feed-dead)'], ['good', SUN ? 'Oceans not yet boiled' : 'Still has an ocean', 'var(--ocean)'],
    !SUN && ['contact', 'Ocean still touches rock', 'var(--hot)']].filter(Boolean);
  function drawAlive() {
    const svg = $('alive').firstElementChild, w = svg.clientWidth, h = svg.clientHeight, s = seeds;
    if (!w || !s) return;
    const left = 42, right = 10, top = 10, bottom = 26;
    const x = (t) => left + (w - left - right) * t / END, y = (v) => top + (h - top - bottom) * (1 - v);
    svg.replaceChildren();
    svg.setAttribute('aria-label', `Share of ${s.count} runs at each age: ${LINES.map((l) => l[1].toLowerCase()).join(', ')}`);
    for (const v of [0, 0.5, 1]) svg.append(node('line', { x1: left, x2: w - right, y1: y(v), y2: y(v), stroke: 'var(--line)' }), node('text', { x: left - 8, y: y(v) + 4, 'text-anchor': 'end' }, `${v * 100}%`));
    axis(svg, x, w, h);
    for (const [key, , colour] of LINES) svg.append(node('path', { d: `M${s.ages.map((t, i) => `${x(t)},${y(s[key][i])}`).join('L')}`, fill: 'none', stroke: colour, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
    const rule = node('line', { y1: top, y2: h - bottom, stroke: 'var(--soft)', visibility: 'hidden' }), tip = $('alive').lastElementChild;
    svg.append(rule);
    svg.onpointermove = (e) => {
      const px = e.clientX - svg.getBoundingClientRect().left;
      const i = Math.min(50, Math.max(0, Math.round((px - left) / (w - left - right) * 50)));
      rule.setAttribute('x1', x(s.ages[i])); rule.setAttribute('x2', x(s.ages[i])); rule.setAttribute('visibility', 'visible');
      tip.hidden = false;
      tip.replaceChildren(el('strong', age(s.ages[i])), ...LINES.flatMap(([k, text]) => [document.createElement('br'), `${text}: ${Math.round(s[k][i] * 100)}%`]));
      tip.style.top = '14px'; tip.style.left = `${Math.min(w - tip.offsetWidth - 4, x(s.ages[i]) + 12)}px`;
    };
    svg.onpointerleave = () => { tip.hidden = true; rule.setAttribute('visibility', 'hidden'); };
  }
  function lifeInSeeds(s, bars) {
    const e = s.life_events, share = (n) => `${n} (${Math.round(n / s.began * 100)}%)`;
    $('lifePull').parentElement.hidden = full();
    $('lifeTitle').textContent = full() ? `Full of life from the start in all ${s.count} runs. What came of it afterwards, in how many of them:` : `Life started in ${s.began} of the ${s.count} runs, and in ${s.alive_at_end === s.began ? 'all' : s.alive_at_end || 'none'} of them something is still alive at the end.`.replace('in none of them something is still', 'in none of them is anything');
    const rows = full() ? [['Something was still alive at the end', s.alive_at_end], ['Cells shared out the work in a new way', e.roles], ['A plague nearly ended a species', e.plague], ['Large hunters arose', e['large hunters']], ['Something took to the air', e.flight], ['Land creatures returned to the water', e['back to sea']], ['It froze over', e.snowball]] : [...SUN ? [['It learned to feed on light', e.light], ['It split water, which makes oxygen', e['light 5']], ['Oxygen passed 1% of ours', e.oxygen], ['It settled on land', e['settles land']]]
      : [['It spread into the rock', e['settles rock']], ['It lived in the open ocean', e['settles open water']]],
    ['Hunters appeared', e.hunters], ['Bodies of eight cells or more', e.bodies], ['Creatures large enough to see', e.visible], ['Large hunters', e['large hunters']],
    ...SUN ? [['Creatures on land', e['land bodies']], ['Life settled the mountains', e['settles high ground']], ['Cells that share out the work', e.roles], ['Life settled the clouds', e['settles clouds']], ['The first to fly', e.flight], ['Land creatures returned to the water', e['back to sea']]] : []];
    $('lifeCounts').replaceChildren(...rows.map(([k, n]) => { const d = el('div'); d.append(el('dt', k), el('dd', share(n || 0))); return d; }));
    $('lifePull').append(...bars(Object.entries(s.life_influence).filter(([, v]) => Math.abs(v) > 2.6 / Math.sqrt(s.count)).map(([k, v]) => [PULLS[k], Math.abs(v)]).sort((a, b) => b[1] - a[1]).slice(0, 3)));
  }
  const key = (items) => items.map(([text, colour]) => { const s = el('span', text), i = el('i'); i.style.background = colour; s.prepend(i); return s; });
  $('legend').append(...key([['Ice shell', COLOURS.ice], ['Liquid ocean', COLOURS.ocean], ['Dense ice', COLOURS.deep], ['Rock', 'var(--rock)'], ['Turning point', 'var(--hot)']]));
  $('treeLegend').append(...key(feeding.map(({ text, colour }) => [text, colour])));
  $('aliveLegend').append(...key(LINES.map(([, text, colour]) => [text, colour])));
  $('luck').hidden = !seeds;
  if (seeds) {
    const s = seeds, [low, , high] = s.ends.map((t) => (t / 1e9).toFixed(1));
    const kept = s.count - s.ended, [cool, , hot] = s.last_temperature.map((k) => Math.round(k - 273.15));
    const whole = span(END), froze = s.froze ? ` ${s.froze === 1 ? 'One' : s.froze} froze over at least once.` : ' None froze over.';
    $('luckTitle').textContent = SUN ? (s.ended === 0 ? `In ${s.count} runs with different seeds, none boiled its oceans. Nine in ten end between ${cool} and ${hot} °C on average.${froze}`
      : `In ${s.count} runs with different seeds, ${s.ended === s.count ? 'all' : s.ended} boiled their oceans within ${whole}${s.ended < s.count ? '' : low === high ? `, all at about ${low} billion: its sun alone decides the moment` : `, nine in ten of them between ${low} and ${high} billion`}.${froze}`)
      : `In ${s.count} runs with different seeds, ${kept ? `${kept} kept` : 'none kept'} an ocean for ${whole}. Nine in ten froze solid between ${low} and ${high} billion.`;
    const chance = 2.6 / Math.sqrt(s.count);   // a weaker link than this can be luck
    const pulls = SUN && low === high ? [] : Object.entries(s.influence).filter(([, v]) => Math.abs(v) > chance).map(([k, v]) => [PULLS[k], Math.abs(v)]).sort((a, b) => b[1] - a[1]);
    const bars = (rows) => rows.map(([name, v]) => { const d = el('div'), track = el('span'), b = el('b'); b.style.cssText = `display:block;width:${v * 100}%`; track.append(b); d.append(el('span', name), track, el('em', v.toFixed(2))); return d; });
    $('pull').append(...bars(pulls));
    $('pullTitle').textContent = SUN ? 'What decides when the oceans boil' : 'What decides how long the ocean lasts';
    $('pullBox').hidden = !pulls.length;
    $('pullBox').parentElement.hidden = !s.ended && !data.life;   // a flat line at 100% says nothing the title does not
    $('lifeLuck').hidden = !data.life;
    if (data.life) lifeInSeeds(s, bars);
  }

  now = Math.min(END, mine?.when ?? PLACES[place].start);
  for (const part of document.querySelectorAll('[data-for]')) part.hidden = part.dataset.for !== (SUN ? 'sun' : 'dark');
  $('life').hidden = $('treeBox').hidden = !data.life;
  $('climate').hidden = !SUN;
  show(own, own.years);
  if (mine?.when == null) life.best();
  if (mine?.finds?.length) {
    const why = el('div', null, 'why');
    why.append(el('h2', 'Why this history stood out'), ...mine.finds.map((f) => {
      const b = el('button'); b.append(el('strong', `${f.signal[0].toUpperCase()}${f.signal.slice(1)}. `), `${f.text}.`);
      if (f.years) b.onclick = () => { stop(); now = f.years; drawNow(); }; else b.disabled = true;
      return b;
    }));
    $('lede').parentElement.append(why);
  }
  const resized = new ResizeObserver(() => { drawColumn(); drawAlive(); });
  resized.observe($('column')); resized.observe($('climate')); resized.observe($('tree')); resized.observe($('alive'));
  try {
    globe = (await import('./globe.js')).createGlobe($('globe'));
    drawNow();
  } catch (error) {
    console.warn('No 3D here', error);
    $('globe').append(el('p', 'This browser cannot draw the 3D planet. The timeline below shows the same layers.', 'quiet'));
  }
}

await start(location.hash.slice(1) in PLACES ? location.hash.slice(1) : 'universe');
