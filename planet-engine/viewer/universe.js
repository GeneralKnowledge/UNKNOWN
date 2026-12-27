// The universe: many worlds at once, what was unusual about them, and two of them side by side.
// Every sentence about a history was written by the discovery engine from the record; this page only shows it.
const el = (tag, text, className) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (className) e.className = className; return e; };
const button = (text, act, className) => { const b = el('button', text, className); b.type = 'button'; b.onclick = act; return b; };
const age = (y) => (y >= 1e9 ? `${(y / 1e9).toFixed(2)} billion years` : y >= 1e6 ? `${Math.round(y / 1e6)} million years` : 'the start');
const size = (m) => (m >= 1 ? `${+m.toPrecision(2)} m` : m >= 0.01 ? `${+(m * 100).toPrecision(2)} cm` : m >= 0.0001 ? `${+(m * 1000).toPrecision(2)} mm` : `${+(m * 1e6).toPrecision(2)} thousandth${+(m * 1e6).toPrecision(2) === 1 ? "" : "s"} of a mm`);
const nth = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const label = (w) => `World ${String(w.id).padStart(2, '0')}`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const TURNS = { life: 'Life starts', light: 'Feeds on light', 'light 5': 'Splits water', oxygen: 'Oxygen in the air', hunters: 'Hunters', visible: 'Large enough to see', metre: 'A metre across',
  'settles land': 'Life on land', 'land bodies': 'Creatures on land', 'settles high ground': 'Life in the mountains', 'settles clouds': 'Life in the clouds', 'settles cold sea': 'Life in the cold sea', 'settles far land': 'Life on the far land', roles: 'Cells share out the work', plague: 'A plague', 'plague fatal': 'A plague ends a species', 'disaster eruption': 'A flood of lava', recovered: 'As many species as before', flight: 'First flight', legs: 'Up on legs', arms: 'Arms that hold prey', 'never lands': 'A creature that never lands', 'back to sea': 'Back to the water', 'life ends': 'Life dies out', 'life again': 'Life starts again', snowball: 'Freezes over',
  'snowball ends': 'Thaws', openings: 'Windows in the ice', sealed: 'Sea floor sealed by ice', frozen: 'Sea frozen solid', steam: 'Seas boil', 'impact deadly': 'A rock ends many species', strangers: 'Strangers from another world', seeded: 'Life from another world', takeover: 'Another tree of life leads' };
const OF_LIFE = new Set(['life', 'light', 'light 5', 'oxygen', 'hunters', 'visible', 'metre', 'settles land', 'land bodies', 'flight', 'legs', 'arms', 'settles clouds', 'back to sea', 'settles cold sea', 'settles far land', 'roles', 'recovered', 'life again', 'strangers', 'seeded', 'takeover']);

// A planet as seen from afar at one moment.
function paint(canvas, world, t, px) {
  const ratio = Math.min(3, devicePixelRatio || 1), g = canvas.getContext('2d'), r = px / 2;
  if (canvas.width !== Math.round(px * ratio)) { canvas.width = canvas.height = Math.round(px * ratio); canvas.style.width = canvas.style.height = `${px}px`; }
  g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, px, px);
  const disc = r * 0.72, s = world.looks;
  let ice = 0, warm = 280, sea = 1;
  if (s) { let i = 0; while (i < s.years.length - 1 && s.years[i + 1] <= t) i++; ice = s.ice[i]; warm = s.warm[i]; sea = s.sea[i]; }
  const dark = !world.sunlight, steam = warm > 600;
  g.save(); g.beginPath(); g.arc(r, r, disc, 0, 7); g.clip();
  g.fillStyle = !s ? '#46384f' : steam ? '#d99b6c' : sea > 0 || ice > 0.5 ? '#2f7fb8' : '#8a6350'; g.fillRect(0, 0, px, px);
  if (s && !steam) {
    const land = Math.max(0, 1 - (world.spec.hydrosphere?.ocean_depth_km ?? 0) / 3.8 * world.gravity);
    g.fillStyle = '#8f7350';
    for (let k = 0; k < 9 && land > 0.01; k++) { const a = world.id * 2.4 + k * 2.399, d = disc * Math.sqrt((k + 0.5) / 9); g.beginPath(); g.ellipse(r + Math.cos(a) * d, r + Math.sin(a) * d, disc * 0.42 * Math.sqrt(land) * (0.7 + (k * 7 % 5) / 7), disc * 0.3 * Math.sqrt(land), a, 0, 7); g.fill(); }
    g.fillStyle = dark ? '#a99fc4' : '#e8f1f5';
    const reach = disc * ice;            // on a sphere, equal heights hold equal areas
    if (ice > 0.98) g.fillRect(0, 0, px, px); else { g.fillRect(0, r - disc, px, reach); g.fillRect(0, r + disc - reach, px, reach); }
  }
  const shade = g.createRadialGradient(r - disc * 0.45, r - disc * 0.45, disc * 0.2, r, r, disc * 1.15);
  shade.addColorStop(0, 'rgb(19 14 23/0)'); shade.addColorStop(1, `rgb(19 14 23/${dark ? 0.92 : 0.75})`);
  g.fillStyle = shade; g.fillRect(0, 0, px, px); g.restore();
  // one arc for each history: something is alive, and whether anything is large enough to see
  const n = world.histories.length;
  world.histories.forEach((h, k) => {
    const from = -Math.PI / 2 + k * 2 * Math.PI / n + 0.12, to = from + 2 * Math.PI / n - 0.24;
    g.beginPath(); g.arc(r, r, r * 0.9, from, to); g.lineWidth = Math.max(2, r * 0.13); g.strokeStyle = lives(h, t) ? (h.events.visible?.[0] <= t ? '#e24d8b' : '#00a888') : '#3a2e44'; g.stroke();
  });
}

function lives(h, t) {
  if (!h.events) return false;
  const last = (kind) => Math.max(-1, ...(h.events[kind] ?? []).filter((x) => x <= t));
  const begun = Math.max(last('life'), last('life again'));
  return begun >= 0 && last('life ends') < begun;
}

function about(w) {
  const o = w.spec.orbit, sea = w.spec.hydrosphere.ocean_depth_km;
  const light = o.type === 'rogue' ? 'no star' : `${Math.round(w.sunlight * 100)}% of the light Earth gets`;
  return `${+w.spec.physical.mass_earth.toPrecision(2)} times Earth’s mass, ${light}${o.moon_of ? ', circling a giant planet' : ''}, water ${+sea.toPrecision(2)} km deep if spread evenly, air of ${+w.spec.atmosphere.pressure_bar.toPrecision(2)} bar`;
}

function strip(h, end) {
  const box = el('div', null, 'strip');
  box.setAttribute('role', 'img');
  const told = [];
  for (const [kind, times] of Object.entries(h.events ?? {})) for (const t of times) {
    const i = el('i', null, OF_LIFE.has(kind) ? 'alive' : kind === 'life ends' ? 'end' : ''); i.style.left = `${t / end * 100}%`; i.title = `${TURNS[kind] ?? cap(kind)}, ${age(t)}`; box.append(i); told.push([t, i.title]);
  }
  const spans = [];                      // the bar runs while something is alive
  const starts = [...(h.events?.life ?? []), ...(h.events?.['life again'] ?? [])].sort((a, b) => a - b), stops = h.events?.['life ends'] ?? [];
  for (const s of starts) spans.push([s, stops.find((x) => x > s) ?? end]);
  for (const [a, b] of spans) { const bar = el('b'); bar.style.left = `${a / end * 100}%`; bar.style.width = `${(b - a) / end * 100}%`; box.prepend(bar); }
  box.setAttribute('aria-label', told.sort((a, b) => a[0] - b[0]).map((x) => x[1]).join('. ') || 'Nothing lived here');
  return box;
}

export async function showUniverse(box, load, open) {
  const u = await load('universe/index'), byId = new Map(u.worlds.map((w) => [w.id, w])), named = new Map(u.scenarios.map((s) => [s.id, s]));
  const all = u.worlds.flatMap((w) => w.histories), done = all.filter((h) => h.status === 'done'), alive = done.filter((h) => h.life);
  const span = (w) => w.spec.simulation.duration_years, END = Math.max(...u.worlds.map(span));
  let now = END, chosen = u.finds[0]?.world ?? u.worlds[0].id, playing = 0;
  const scenario = (w) => named.get(w.scenario)?.name ?? 'Set up by hand';

  // Finds
  const finds = el('section', null, 'band'), list = el('div', null, 'finds'), chips = el('div', null, 'chips');
  const kinship = (f) => f.kin < 2 ? '' : f.same >= f.kin ? ` All ${f.kin} histories of this planet stand out here, so the planet itself seems to invite it.`
    : f.same <= 1 ? ' Its other histories do not stand out here, so chance played a large part.' : ` ${f.same} of the ${f.kin} histories of this planet stand out here.`;
  let filter = null;
  const drawFinds = () => {
    for (const b of chips.children) b.setAttribute('aria-pressed', (b.dataset.k || null) === filter);
    const shown = filter ? u.finds.filter((f) => f.signal === filter) : u.finds.filter((f) => f.place === 1);
    list.replaceChildren(...shown.map((f) => {
      const w = byId.get(f.world), row = el('article'), c = el('canvas'), words = el('div'), end = span(w);
      paint(c, w, f.years ?? end, 72);
      words.append(el('p', `${cap(f.signal)}, ${label(w)}`, 'kind'), el('h3', `${f.text}.`), el('p', `${nth(f.place)} of ${alive.length} living histories.${kinship(f)}${f.years ? ` It happened after ${age(f.years)}.` : ''}`, 'quiet'));
      row.append(c, words, button('See what happened', () => open(w, f.number, f.years)));
      return row;
    }));
  };
  chips.append(...[[null, 'The first of each'], ...Object.keys(u.signals).map((k) => [k, cap(k)])].map(([k, text]) => { const b = button(text, () => { filter = k; drawFinds(); }); if (k) { b.dataset.k = k; b.title = u.signals[k]; } return b; }));
  finds.append(el('h2', 'What nobody asked for'), el('p', `Each history was compared with all the others in ${['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][Object.keys(u.signals).length] ?? Object.keys(u.signals).length} ways. There is no overall score: a world with three odd species can stand out more than one full of life.`, 'quiet'), chips, list);

  // The map
  const map = el('section', null, 'band map'), field = el('div', null, 'field-of-worlds'), when = el('p', null, 'when'), slide = el('input'), play = button('Play all worlds', () => { playing ? halt() : run(); }, 'main');
  Object.assign(slide, { type: 'range', min: 0, max: 1000, value: 1000, id: 'universe-time' }); slide.setAttribute('aria-label', 'Time');
  const dots = u.worlds.map((w) => {
    const b = button(null, () => { chosen = w.id; mark(); drawWorld(); panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }), c = el('canvas');
    b.title = `${label(w)}, ${scenario(w)}`; b.setAttribute('aria-label', b.title); b.append(c);
    field.append(b);
    return { w, b, c, x: 0, y: 0, px: 0 };
  });
  const mark = () => { for (const d of dots) d.b.setAttribute('aria-pressed', d.w.id === chosen); };
  const marks = el('div', null, 'marks'); field.append(marks);
  function lay() {
    const W = field.clientWidth, H = field.clientHeight; if (!W) return;
    const small = W < 700, shore = W * 0.17, light = dots.map((d) => d.w.sunlight).filter(Boolean), low = Math.log(Math.min(...light)), high = Math.log(Math.max(...light));
    const pull = dots.map((d) => Math.log(d.w.gravity)), least = Math.min(...pull), most = Math.max(...pull);
    const at = (v) => shore + 30 + (W - shore - 70) * (v - low) / (high - low || 1);
    for (const d of dots) {
      d.px = (small ? 26 : 40) + (small ? 14 : 26) * Math.min(1, d.w.radius / 1.6);
      d.homeX = d.w.sunlight ? at(Math.log(d.w.sunlight)) : shore / 2; d.homeY = 34 + (H - 90) * (1 - (Math.log(d.w.gravity) - least) / (most - least || 1));
      d.x = d.homeX; d.y = d.homeY;
    }
    for (let round = 0; round < 160; round++) for (const a of dots) {
      for (const b of dots) {
        if (a === b) continue;
        const dx = a.x - b.x || 0.1, dy = a.y - b.y || 0.1, far = Math.hypot(dx, dy), want = (a.px + b.px) / 2 + 2;
        if (far < want) { const push = (want - far) / far / 2; a.x += dx * push; a.y += dy * push; b.x -= dx * push; b.y -= dy * push; }
      }
      a.x += (a.homeX - a.x) * 0.02; a.y += (a.homeY - a.y) * 0.02;
      const edge = a.px / 2; a.x = Math.min(W - edge, Math.max(edge, a.x)); a.y = Math.min(H - 34 - edge, Math.max(edge, a.y));
    }
    for (const d of dots) { d.b.style.left = `${d.x - d.px / 2}px`; d.b.style.top = `${d.y - d.px / 2}px`; }
    marks.replaceChildren(...[[shore / 2, 'No star'], ...[1, 0.05, 0.25, 2].filter((v) => Math.log(v) > low && Math.log(v) < high)
      // the mark for Earth is wide: on a narrow screen its neighbours give way
      .filter((v) => v === 1 || Math.abs(at(Math.log(v)) - at(0)) > 80).map((v) => [at(Math.log(v)), v === 1 ? 'Light like Earth’s' : `${v * 100}%`])].map(([x, text]) => { const s = el('span', text); s.style.left = `${x}px`; return s; }));
    drawMap();
  }
  function drawMap() {
    for (const d of dots) if (d.px) paint(d.c, d.w, Math.min(now, span(d.w)), d.px);
    const living = done.filter((h) => lives(h, now)).length;
    when.textContent = `${age(now)}. Something is alive in ${living} of ${done.length} histories.`;
    slide.value = Math.round(now / END * 1000); slide.setAttribute('aria-valuetext', age(now));
  }
  const halt = () => { cancelAnimationFrame(playing); playing = 0; play.textContent = 'Play all worlds'; };
  const run = () => {
    if (now >= END) now = 0;
    play.textContent = 'Pause'; let last = performance.now(), drawn = 0;
    const tick = (t) => {
      if (!field.isConnected) return;
      now = Math.min(END, now + (t - last) / 22000 * END); last = t;
      if (t - drawn > 60 || now >= END) { drawn = t; drawMap(); }
      if (now >= END) halt(); else playing = requestAnimationFrame(tick);
    };
    playing = requestAnimationFrame(tick);
  };
  slide.oninput = () => { halt(); now = Number(slide.value) / 1000 * END; drawMap(); };
  const steer = el('div', null, 'steer'), key = el('div', null, 'legend');
  for (const [colour, text] of [['#00a888', 'something is alive'], ['#e24d8b', 'something is large enough to see'], ['#3a2e44', 'nothing alive']]) { const s = el('span', text), i = el('i'); i.style.background = colour; s.prepend(i); key.append(s); }
  steer.append(play, slide);
  map.append(el('h2', `${u.worlds.length} worlds, ${all.length} histories`), when, field, steer, key, el('p', `More starlight to the right, stronger gravity to the top. The ring around a world has one part for each of its histories: the same planet, other luck.`, 'quiet'));

  // One world
  const panel = el('section', null, 'band world');
  const bars = (h) => { const d = el('div', null, 'profile'); for (const k of Object.keys(u.signals)) { const p = h.profile?.[k], row = el('div'), t = el('span'), b = el('b'); b.style.width = `${(p?.[0] ?? 0) * 100}%`; if (p?.[0] >= 0.95) b.className = 'high'; t.append(b); row.append(el('span', cap(k)), t); row.title = p?.[1] ?? 'Nothing to measure here'; d.append(row); } return d; };
  function drawWorld() {
    const w = byId.get(chosen), pick = el('select'), head = el('div', null, 'head');
    pick.id = 'world-pick'; pick.setAttribute('aria-label', 'World');
    pick.append(...u.worlds.map((x) => new Option(`${label(x)}, ${scenario(x)}`, x.id, false, x.id === chosen)));
    pick.onchange = () => { chosen = Number(pick.value); mark(); drawWorld(); };
    head.append(el('h2', `${label(w)}: ${scenario(w).toLowerCase()}`), pick);
    const rows = el('div', null, 'histories');
    for (const h of w.histories) {
      const one = el('article');
      one.append(el('h3', `History ${h.number}`));
      if (h.status !== 'done') one.append(el('p', h.status === 'failed' ? 'This run broke off.' : `Still running, ${Math.round(h.share * 100)}% done.`, 'quiet'));
      else {
        one.append(el('p', h.life ? `${h.count.toLocaleString('en')} species in all, the largest ${size(h.largest)}. ${h.ends_alive ? 'Something is alive at the end.' : 'Nothing is alive at the end.'}` : 'Life never started.', 'quiet'), strip(h, span(w)));
        if (h.life) one.append(bars(h));
        const acts = el('div', null, 'acts2'); acts.append(button('Open', () => open(w, h.number)), button('Compare', () => { pair[1] = pair[0]; pair[0] = [w.id, h.number]; if (!pair[1]) pair[1] = other(w); drawPair(); duel.scrollIntoView({ behavior: 'smooth' }); })); one.append(acts);
      }
      rows.append(one);
    }
    panel.replaceChildren(head, el('p', named.get(w.scenario)?.question ?? '', 'ask'), el('p', `${about(w)}.`), el('p', w.candidate == null ? 'Set up by hand.' : `Candidate ${w.candidate} of ${u.about.candidates}, chosen ${w.chosen}.`, 'quiet'), rows,
      el('p', 'Bars: the share of living histories that this one beats or equals in each signal. A bright bar means it is among the top 5%.', 'quiet'));
  }

  // Two histories side by side
  const duel = el('section', null, 'band duel'), pair = [null, null];
  const other = (w) => { const o = u.worlds.find((x) => x.id !== w.id && x.scenario === w.scenario && x.histories.some((h) => h.life)) ?? u.worlds.find((x) => x.id !== w.id && x.histories[0].status === 'done'); return o && [o.id, (o.histories.find((h) => h.life) ?? o.histories[0]).number]; };
  function drawPair() {
    const cols = pair.map((p, k) => {
      const col = el('div'), pick = el('select'); pick.setAttribute('aria-label', k ? 'Second history' : 'First history'); pick.id = `pair-${k}`;
      pick.append(...u.worlds.flatMap((w) => w.histories.filter((h) => h.status === 'done').map((h) => new Option(`${label(w)}, history ${h.number}${h.life ? '' : ' (no life)'}`, `${w.id}-${h.number}`, false, p && p[0] === w.id && p[1] === h.number))));
      pick.onchange = () => { pair[k] = pick.value.split('-').map(Number); drawPair(); };
      col.append(pick);
      if (!p) return col;
      const w = byId.get(p[0]), h = w.histories.find((x) => x.number === p[1]), c = el('canvas'), dl = el('dl');
      paint(c, w, span(w), 120);
      const first = (kind) => h.events[kind] ? age(h.events[kind][0]) : 'never';
      for (const [a, b] of [['Scenario', scenario(w)], ['Mass', `${+w.spec.physical.mass_earth.toPrecision(2)} × Earth`], ['Gravity', `${w.gravity} × Earth`], ['Starlight', w.sunlight ? `${Math.round(w.sunlight * 100)}% of Earth’s` : 'none'],
        ['Life starts', first('life')], ['Feeds on light', first('light')], ['Hunters', first('hunters')], ['Large enough to see', first('visible')], ['On land', first('settles land')], ['Species in all', h.count.toLocaleString('en')], ['Largest', h.life ? size(h.largest) : 'nothing'], ['Time with life', h.life ? age(h.alive_years) : 'none']]) { const d = el('div'); d.append(el('dt', a), el('dd', b)); dl.append(d); }
      col.append(c, dl, strip(h, span(w)));
      if (h.life) col.append(bars(h));
      col.append(button('Open', () => open(w, h.number)));
      return col;
    });
    const grid = el('div', null, 'split'); grid.append(...cols);
    duel.replaceChildren(el('h2', 'Two histories side by side'), el('p', 'Compare two histories of one planet to see what luck does. Compare two planets to see what the circumstances do.', 'quiet'), grid);
  }

  // Where the worlds come from
  const source = el('section', null, 'band'), ready = u.scenarios.filter((s) => !s.waits_for), later = u.scenarios.filter((s) => s.waits_for);
  const table = (rows, note) => { const d = el('div', null, 'scenarios'); for (const s of rows) { const a = el('article'); a.append(el('h3', s.name), el('p', s.question), el('p', note(s), 'quiet')); d.append(a); } return d; };
  source.append(el('h2', 'The circumstances'), el('p', 'A scenario sets the circumstances and leaves room to vary. It never asks for a kind of life.', 'quiet'),
    table(ready, (s) => { const n = u.worlds.filter((w) => w.scenario === s.id).length; return `${n} world${n === 1 ? '' : 's'} here`; }),
    el('h2', 'Waiting for new physics'), table(later, (s) => `Needs: ${s.waits_for[0].toLowerCase()}${s.waits_for.slice(1)}.`),
    el('h2', 'How these worlds were chosen'), el('p', `${u.about.candidates} candidates were rolled from experiment seed ${u.about.experiment_seed}. Each got a quick run without life. 30% of the worlds were then taken blindly and the rest for being unlike the others, never for looking promising. Then every world ran in full, ${u.worlds[0].histories.length} times with different luck.`));

  box.replaceChildren(map, finds, panel, duel, source);
  const lead = u.finds.find((f) => f.signal === 'rarity') ?? u.finds[0];
  if (lead) { pair[0] = [lead.world, lead.number]; pair[1] = other(byId.get(lead.world)); }
  mark(); drawFinds(); drawWorld(); drawPair(); lay();
  new ResizeObserver(lay).observe(field);
  return { worlds: u.worlds.length, histories: all.length, done: done.length, alive: alive.length, index: u, name: label, scenario };
}
