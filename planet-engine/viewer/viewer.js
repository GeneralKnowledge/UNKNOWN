// Shows recorded simulations. Nothing here decides what happens to a planet; it only reads the runs.
const $ = (id) => document.getElementById(id);
import { createLife, feeding } from './life.js';
const COLOURS = { ice: 'var(--ice)', ocean: 'var(--ocean)', deep: 'var(--deepice)' };
const JUMPS = [['Start', 0], ['1 million', 1e6], ['100 million', 1e8], ['500 million', 5e8], ['1 billion', 1e9], ['4 billion', 4e9]];
const PULLS = {
  ice_viscosity: 'Stiffness of warm ice', radiogenic_factor: 'Radioactive rock',
  initial_temperature_shift: 'Heat at the start', mantle_viscosity: 'Stiffness of the mantle',
  vent_efficiency: 'Water reaching new crust', origin_rate: 'How often life can start',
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
const [data, runs] = await Promise.all([load('about'), load('runs')]);
const own = await load(`seed-${runs[0].seed}`);
const END = own.years.at(-1);
const F = Object.fromEntries(data.fields.map((name, i) => [name, i]));
let world = own, nereid = own, years = own.years, now = 0, playing = 0, globe = null, grid = null;
const choice = { mass: 0.35, depth: 80, heat: 0.7, tectonics: 'moderate' };

// One moment of the run, between two recorded samples.
function at(t) {
  let i = 1;
  while (i < years.length - 1 && years[i] < t) i++;
  const f = Math.min(1, Math.max(0, (t - years[i - 1]) / (years[i] - years[i - 1] || 1)));
  return (name) => { const track = world.tracks[F[name]]; return track[i - 1] + (track[i] - track[i - 1]) * f; };
}

function drawNow() {
  const v = at(now);
  const ice = v('ice_thickness'), ocean = v('ocean_depth'), deep = v('deep_ice');
  $('age').textContent = age(now);
  const facts = [
    ['Surface', `${Math.round(v('surface_temperature') - 273.15)} °C`],
    ['Ice shell', km(ice)],
    ['Liquid ocean', km(ocean)],
    ['Dense ice on the sea floor', km(deep)],
    ['Heat from below', `${trim(v('heat_flux') * 1000, 0)} mW/m²`],
    ['Mantle', `${Math.round(v('mantle_temperature') - 273.15).toLocaleString('en')} °C`],
    ['Energy microbes could use', power(v('chemical_power'))],
  ];
  $('facts').replaceChildren(...facts.map(([k, x]) => { const d = el('div'); d.append(el('dt', k), el('dd', x)); return d; }));
  for (const b of $('history').querySelectorAll('button')) b.classList.toggle('past', Number(b.dataset.t) <= now);
  const c = $('column');
  c.setAttribute('aria-valuenow', Math.round(now / 1e6));
  c.setAttribute('aria-valuetext', `${age(now)}, ice ${km(ice)}, ocean ${km(ocean)}`);
  if (chart) { const x = chart.x(now); chart.cursor.setAttribute('x1', x); chart.cursor.setAttribute('x2', x); }
  life.now(now);
  if (globe) {
    const total = ice + ocean + deep || 1;
    // Water is a thin skin on a real planet, so its layers are drawn thicker than they are; the page says so.
    const skin = Math.min(0.2, Math.max(0.05, 0.05 + 0.13 * Math.sqrt(world.depth / 80)));
    const rock = 1 - skin, radius = world.radius_km * 1000;
    globe.set({
      core: rock * world.core_km / world.radius_km, rock, bed: rock + skin * deep / total,
      sea: 1 - skin * ice / total, lid: rock * v('lithosphere') / radius,
      heat: Math.min(1, Math.max(0.15, (v('mantle_temperature') - 1350) / 600)),
      melt: Math.min(1, Math.log10(1 + v('melt_rate') * 0.3)), frost: 1,
      size: 0.72 + 0.28 * Math.min(1, world.radius_km / 8900),
    });
  }
}

let chart = null;
const life = createLife(data, (t) => { stop(); now = t; drawNow(); });
function drawColumn() {
  const svg = $('column').firstElementChild, w = svg.clientWidth, h = svg.clientHeight;
  if (!w) return;
  const left = 46, right = 10, top = 26, bottom = 26;
  const [ice, ocean, deep] = ['ice_thickness', 'ocean_depth', 'deep_ice'].map((n) => world.tracks[F[n]]);
  const most = Math.max(...years.map((_, i) => ice[i] + ocean[i] + deep[i]));
  const x = (t) => left + (w - left - right) * t / END, y = (m) => top + (h - top - bottom) * m / most;
  const area = (upper, lower) => `M${years.map((t, i) => `${x(t).toFixed(1)},${y(upper(i)).toFixed(1)}`).join('L')}L${
    years.map((t, i) => `${x(t).toFixed(1)},${y(lower(i)).toFixed(1)}`).reverse().join('L')}Z`;
  svg.replaceChildren(
    node('rect', { x: left, y: top, width: w - left - right, height: h - top - bottom, fill: 'var(--rock)' }),
    node('path', { d: area(() => 0, (i) => ice[i]), fill: COLOURS.ice }),
    node('path', { d: area((i) => ice[i], (i) => ice[i] + ocean[i]), fill: COLOURS.ocean }),
    node('path', { d: area((i) => ice[i] + ocean[i], (i) => ice[i] + ocean[i] + deep[i]), fill: COLOURS.deep }));
  for (let b = 0; b <= 5; b++) svg.append(node('text', { x: x(b * 1e9), y: h - 6, 'text-anchor': b ? b === 5 ? 'end' : 'middle' : 'start' }, b === 5 ? (w < 500 ? '5 bn' : '5 billion years') : b));
  const step = [1, 2, 5, 10, 20, 50].find((s) => most / 1000 / s <= 5) || 100;
  for (let d = 0; d * 1000 <= most; d += step) svg.append(node('text', { x: left - 8, y: y(d * 1000) + 4, 'text-anchor': 'end' }, d ? `${d} km` : '0'));
  for (const [t, kind, text] of world.events) if (['sealed', 'frozen', 'churn', 'volcanoes end', 'thawed'].includes(kind) && t > 0) {
    const mark = node('path', { d: `M${x(t) - 5},${top - 12}h10l-5,8z`, fill: 'var(--hot)' });
    mark.append(node('title', {}, text));
    svg.append(mark);
  }
  const cursor = node('line', { y1: top - 4, y2: h - bottom, stroke: 'var(--hot)', 'stroke-width': 3 });
  svg.append(cursor);
  chart = { x, cursor, time: (px) => Math.min(END, Math.max(0, (px - left) / (w - left - right) * END)) };
  life.tree(left, right);
  drawNow();
}

function lede() {
  const when = (kind) => world.events.find((e) => e[1] === kind)?.[0];
  const frozen = when('frozen'), sealed = when('sealed');
  if (world.seed != null) {
    const began = when('life'), last = world.life?.moments.at(-1).reduce((sum, h) => sum + h[1], 0);
    const water = `Its ocean freezes solid after ${(frozen / 1e9).toFixed(1)} billion years.`;
    if (began == null) return `${water} In this run life never starts.`;
    return `Life starts at its hot vents after ${age(began)}. ${water} ${last ? 'Microbes in the warm rock below are still alive at five billion.' : 'By five billion years nothing is left alive.'}`;
  }
  const contact = sealed == null ? frozen : sealed;
  if (frozen == null && sealed == null) return 'This planet keeps a liquid ocean touching warm rock for all five billion years, without any sun.';
  if (sealed === 0) return `Dense ice covers this planet's sea floor from the start, so its ocean never touches rock. ${frozen == null ? 'The ocean stays liquid for all five billion years.' : `It freezes solid after ${age(frozen)}.`}`;
  if (frozen == null) return `The ocean stays liquid for five billion years, but dense ice cuts it off from the rock after ${age(sealed)}.`;
  return contact < frozen ? `The ocean loses touch with the rock after ${age(contact)} and freezes solid after ${age(frozen)}.` : `The ocean freezes solid after ${age(frozen)}.`;
}

function show(next, times) {
  world = next; years = times;
  $('name').textContent = world.seed != null ? 'Nereid, a planet without a sun' : 'Another planet without a sun';
  $('lede').textContent = lede();
  $('verdict').textContent = world.seed != null ? '' : `${lede()} Its gravity is ${world.gravity} times Earth's. Life is not calculated for these planets yet.`;
  life.show(world);
  for (const b of $('runs').children) b.setAttribute('aria-pressed', Number(b.dataset.seed) === world.seed);
  $('history').replaceChildren(...world.events.map(([t, , text]) => {
    const li = el('li'), b = el('button');
    b.dataset.t = t;
    b.append(el('span', age(t)), el('span', text));
    b.onclick = () => { stop(); now = t; drawNow(); };
    li.append(b);
    return li;
  }));
  drawColumn();
}

function stop() { cancelAnimationFrame(playing); playing = 0; $('play').textContent = 'Play'; }
$('play').onclick = () => {
  if (playing) return stop();
  if (now >= END) now = 0;
  $('play').textContent = 'Pause';
  let last = performance.now();
  const tick = (t) => {
    now = Math.min(END, now + (t - last) / 25000 * END);
    last = t;
    drawNow();
    if (now >= END) stop(); else playing = requestAnimationFrame(tick);
  };
  playing = requestAnimationFrame(tick);
};
$('jumps').append(...JUMPS.map(([text, t]) => { const b = el('button', text); b.onclick = () => { stop(); now = t; drawNow(); }; return b; }));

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
    const by = { ArrowRight: 5e7, ArrowUp: 5e7, ArrowLeft: -5e7, ArrowDown: -5e7, PageUp: 5e8, PageDown: -5e8, Home: -END, End: END }[e.key];
    if (by) { e.preventDefault(); stop(); now = Math.min(END, Math.max(0, now + by)); drawNow(); }
  });
}

// Other planets
const LABELS = {
  mass: ['Mass', (v) => `${v} × Earth`], depth: ['Water, if it were all liquid', (v) => `${v} km deep`],
  heat: ['Radioactive rock', (v) => `${v} × Earth`],
};
async function pick() {
  if (Object.entries({ mass: 0.35, depth: 80, heat: 0.7, tectonics: 'moderate' }).every(([k, v]) => choice[k] === v)) return show(nereid, nereid.years);
  if (!grid) {
    $('verdict').textContent = 'Loading the other planets.';
    try { grid ??= await load('grid'); } catch { $('verdict').textContent = 'The other planets could not be loaded. Try again.'; return; }
  }
  const found = grid.find((g) => Object.keys(choice).every((k) => g[k] === choice[k]));
  if (found) show(found, data.grid_years);
}
function controls() {
  const box = $('controls');
  box.replaceChildren();
  for (const key of ['mass', 'depth', 'heat']) {
    const steps = data.options[key], [name, format] = LABELS[key];
    const wrap = el('div', null, 'control'), label = el('label', name), out = el('output', format(choice[key])), input = el('input');
    Object.assign(input, { type: 'range', id: `set-${key}`, min: 0, max: steps.length - 1, step: 1, value: steps.indexOf(choice[key]) });
    input.setAttribute('aria-valuetext', format(choice[key]));
    label.htmlFor = input.id;
    label.append(out);
    input.oninput = () => { choice[key] = steps[input.value]; out.textContent = format(choice[key]); input.setAttribute('aria-valuetext', out.textContent); pick(); };
    wrap.append(label, input);
    box.append(wrap);
  }
  const set = el('fieldset', null, 'control'), row = el('div', null, 'choice');
  set.append(el('legend', 'Moving plates'), row);
  for (const [value, text] of [['low', 'None'], ['moderate', 'Sluggish'], ['high', 'Like Earth']]) {
    const b = el('button', text);
    b.type = 'button';
    b.setAttribute('aria-pressed', choice.tectonics === value);
    b.onclick = () => { choice.tectonics = value; for (const o of row.children) o.setAttribute('aria-pressed', o === b); pick(); };
    row.append(b);
  }
  box.append(set);
}
$('reset').onclick = () => { Object.assign(choice, { mass: 0.35, depth: 80, heat: 0.7, tectonics: 'moderate' }); controls(); pick(); };

// The same planet with other seeds
$('runs').append(...runs.map((run) => {
  const b = el('button', String(run.seed));
  b.dataset.seed = run.seed;
  b.title = run.life == null ? 'No life in this run' : `Life from ${age(run.life)}`;
  b.append(el('i', run.life == null ? 'no life' : `${run.species.toLocaleString('en')} species`));
  b.onclick = async () => {
    stop();
    try { nereid = await load(`seed-${run.seed}`); } catch { $('runsNote').textContent = 'That run could not be loaded. Try again.'; return; }
    Object.assign(choice, { mass: 0.35, depth: 80, heat: 0.7, tectonics: 'moderate' });
    controls();
    show(nereid, nereid.years);
  };
  return b;
}));

// Four hundred seeds
const LINES = [['living', 'Something is alive', 'var(--feed-dead)'], ['ocean', 'Still has an ocean', 'var(--ocean)'], ['contact', 'Ocean still touches rock', 'var(--hot)']];
function drawAlive() {
  const svg = $('alive').firstElementChild, w = svg.clientWidth, h = svg.clientHeight, s = data.seeds;
  if (!w) return;
  const left = 42, right = 10, top = 10, bottom = 26;
  const x = (t) => left + (w - left - right) * t / END, y = (v) => top + (h - top - bottom) * (1 - v);
  svg.replaceChildren();
  svg.setAttribute('aria-label', `Share of ${s.count} runs that still have an ocean at each age`);
  for (const v of [0, 0.5, 1]) svg.append(node('line', { x1: left, x2: w - right, y1: y(v), y2: y(v), stroke: 'var(--line)' }), node('text', { x: left - 8, y: y(v) + 4, 'text-anchor': 'end' }, `${v * 100}%`));
  for (let b = 0; b <= 5; b++) svg.append(node('text', { x: x(b * 1e9), y: h - 6, 'text-anchor': b ? b === 5 ? 'end' : 'middle' : 'start' }, b === 5 ? (w < 500 ? '5 bn' : '5 billion years') : b));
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
  $('lifeTitle').textContent = `Life started in ${s.began} of the ${s.count} runs, and in ${s.alive_at_end === s.began ? 'all' : s.alive_at_end} of them something is still alive at the end.`;
  const rows = [['It spread into the rock', e['settles rock']], ['It lived in the open ocean', e['settles open water']],
    ['Something fed on dead matter', e['feeds dead matter with carbon dioxide']], ['Hunters appeared', e.hunters], ['Bodies of eight cells or more', e.bodies]];
  $('lifeCounts').replaceChildren(...rows.map(([k, n]) => { const d = el('div'); d.append(el('dt', k), el('dd', share(n || 0))); return d; }));
  $('lifePull').append(...bars(Object.entries(s.life_influence).map(([k, v]) => [PULLS[k], Math.abs(v)]).sort((a, b) => b[1] - a[1]).slice(0, 3)));
}
const key = (items) => items.map(([text, colour]) => { const s = el('span', text), i = el('i'); i.style.background = colour; s.prepend(i); return s; });
$('legend').append(...key([['Ice shell', COLOURS.ice], ['Liquid ocean', COLOURS.ocean], ['Dense ice', COLOURS.deep], ['Rock', 'var(--rock)'], ['Turning point', 'var(--hot)']]));
$('treeLegend').append(...key(feeding.map(({ text, colour }) => [text, colour])));
$('aliveLegend').append(...key(LINES.map(([, text, colour]) => [text, colour])));
{
  const s = data.seeds, [low, , high] = s.ocean_ends.map((t) => (t / 1e9).toFixed(1));
  const kept = Math.round(s.ocean.at(-1) * s.count);
  $('luckTitle').textContent = `In ${s.count} runs with different seeds, ${kept ? `${kept} kept` : 'none kept'} an ocean for five billion years. Nine in ten froze solid between ${low} and ${high} billion.`;
  const pulls = Object.entries(s.influence).filter(([, v]) => Math.abs(v) > 0.1).map(([k, v]) => [PULLS[k], Math.abs(v)]).sort((a, b) => b[1] - a[1]);
  const bars = (rows) => rows.map(([name, v]) => { const d = el('div'), track = el('span'), b = el('b'); b.style.cssText = `display:block;width:${v * 100}%`; track.append(b); d.append(el('span', name), track, el('em', v.toFixed(2))); return d; });
  $('pull').append(...bars(pulls));
  lifeInSeeds(s, bars);
}

controls();
now = 1.2e9;
show(own, own.years);
const resized = new ResizeObserver(() => { drawColumn(); drawAlive(); });
resized.observe($('column')); resized.observe($('tree')); resized.observe($('alive'));
try {
  globe = (await import('./globe.js')).createGlobe($('globe'));
  drawNow();
} catch (error) {
  console.warn('No 3D here', error);
  $('globe').append(el('p', 'This browser cannot draw the 3D planet. The timeline below shows the same layers.', 'quiet'));
}
