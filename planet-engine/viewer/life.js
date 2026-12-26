// Shows recorded life: the story, the place you look at, the species you follow, and the family tree.
import { portrait } from './creature.js';
import { createScene, dry, length, PLACES } from './scene.js';
import { span, ticks } from './time.js';
const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const node = (tag, attrs, text) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  return e;
};
const el = (tag, text, className) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (className) e.className = className; return e; };
const HYDROGEN = 0, SULPHATE = 3, ORGANIC = 5;

export const feeding = [
  { text: 'Hydrogen and CO₂', colour: '#338ced' }, { text: 'Hydrogen and sulphate', colour: '#e76624' },
  { text: 'Dead matter', colour: '#00a888' }, { text: 'Sulphide, methane or iron', colour: '#d28e05' },
  { text: 'Mostly other living things', colour: '#e24d8b' }, { text: 'Sunlight', colour: '#9a7bf0' }];

// Turning points worth a chapter, with a short name. Those that never happened in a run are left out.
const CHAPTERS = {
  life: 'First life', light: 'Feeding on light', 'light 5': 'Splitting water with light', 'settles rock': 'Into the rock', 'settles land': 'Onto the land', hunters: 'The first hunter',
  bodies: 'Cells stay together', visible: 'Big enough to see', 'land bodies': 'A creature on land', 'large hunters': 'A large hunter', 'back to sea': 'Back to the water', 'settles high ground': 'Up into the mountains', 'settles clouds': 'Into the clouds', 'settles cold sea': 'Into the cold sea', 'settles cold land': 'Into the cold lands', 'settles far land': 'Over to the far land',
  roles: 'Cells share out the work', 'first virus': 'The first virus', 'first parasite': 'The first parasite', plague: 'A plague', guard: 'Defences against disease', flight: 'The first to fly', legs: 'Up on legs', arms: 'Arms that hold', 'never lands': 'It never lands',
  strangers: 'Strangers from another world', seeded: 'Life from another world', takeover: 'Another tree of life leads',
  centimetre: 'A centimetre across', handful: 'Ten centimetres', metre: 'A metre across' };
const BREATHED = { 'carbon dioxide': 'Breathing carbon dioxide', sulphate: 'Breathing sulphate', oxygen: 'Breathing oxygen' };

const years = (y) => (y >= 1e9 ? `${(y / 1e9).toFixed(2)} billion` : y >= 1e7 ? `${Math.round(y / 1e6)} million` : y >= 1e6 ? `${(y / 1e6).toFixed(1)} million` : Math.round(y).toLocaleString('en'));
// Living matter is counted in mol of carbon, 12 g each.
const mass = (mol) => {
  const kg = mol * 0.012;
  const [value, unit] = kg >= 1e12 ? [kg / 1e12, 'billion tonnes'] : kg >= 1e9 ? [kg / 1e9, 'million tonnes'] : kg >= 1e6 ? [kg / 1e6, 'thousand tonnes'] : kg >= 1e3 ? [kg / 1e3, 'tonnes'] : [kg, 'kg'];
  return `${Number(value.toPrecision(2)).toLocaleString('en')} ${unit} of carbon`;
};
const count = (n) => (n < 1e4 ? Math.round(n).toLocaleString('en') : n < 1e6 ? `${Math.round(n / 1e3)} thousand` : n < 1e9 ? `${(n / 1e6).toPrecision(2) * 1} million` : n < 1e12 ? `${(n / 1e9).toPrecision(2) * 1} billion` : `${(n / 1e12).toPrecision(2) * 1} trillion`);
const reach = (f) => f.size * f.long ** (2 / 3);        // from end to end

export function createLife(about, goTo, airAt) {
  const donor = (r) => about.donors[r[0]], acceptor = (r) => about.acceptors[r[1]];
  const colourOf = (r) => (donor(r) === HYDROGEN ? (acceptor(r) === SULPHATE ? 1 : 0) : donor(r) === ORGANIC ? 2 : 3);
  let life = null, run = null, moment = -1, chosen = null, form = null, place = 1, pinned = false, axis = null, scene = null, chapters = [], chapter = -1, real = [], story = 0, changed = 0, time = 0;

  const began = () => run.events.find((e) => e[1] === 'life' || e[1] === 'given')?.[0] ?? Math.min(...Object.values(life.species).map((x) => x.born));
  const last = (id) => life.species[id].forms.at(-1);
  const kind = (f) => {
    if (f.hunting > 0.5) return 4;
    if (f.lights.reduce((sum, x) => sum + x[3], 0) > 0.5) return 5;
    const best = f.reactions.reduce((a, b) => (a && a[3] >= b[3] ? a : b), null);
    return best ? colourOf(best) : 3;
  };
  const here = () => life.moments[moment][place] ?? [0, 0, [], null];

  // Which chapters this run has. Firsts that the same species reached at the same moment become one chapter.
  function plot() {
    const out = [], breaths = new Set(), told = new Set(), end = run.years.at(-1), given = run.events.find((e) => e[1] === 'given');
    if (given) {                              // a planet that starts full of life opens with the largest creature it was given
      const [id, one] = Object.entries(life.species).filter(([, x]) => x.given).sort((a, b) => reach(b[1].forms[0]) - reach(a[1].forms[0]))[0] ?? [];
      if (one) out.push({ t: given[0], key: 'given', title: 'Full of life already', text: given[2], id: Number(id), form: 0, place: one.home });
    }
    for (const [t, key, text] of run.events) {
      const turn = life.turns[key];
      if (!turn || told.has(key) || given && t < 0.01 * end && key.startsWith('settles ')) continue;      // the given ones only spread out
      told.add(key);
      let title = CHAPTERS[key];
      const breath = key.startsWith('feeds ') && Object.keys(BREATHED).find((b) => key.endsWith(` with ${b}`));
      if (key === 'life') for (const b in BREATHED) if (text.endsWith(` with ${b}`)) breaths.add(b);
      if (breath && !breaths.has(breath)) { breaths.add(breath); title = BREATHED[breath]; }
      if (!title) continue;
      const before = out.at(-1);
      if (before && before.key !== 'life' && before.id === turn[0] && t - before.t < 0.0045 * end && before.key !== 'given') { before.title = title; if (!before.text.includes(text)) before.text += `. ${text}`; continue; }
      out.push({ t, key, title, text, id: turn[0], form: turn[1], place: turn[2] });
    }
    return out;
  }

  function choose(id, pin = true) {
    chosen = Number(id); pinned = pin; form = null; changed = performance.now();
    const spot = life.moments[moment].findIndex((h) => h[2].some((x) => x[0] === chosen));
    if (spot >= 0 && !here()[2].some((x) => x[0] === chosen)) place = spot;
    stage(); card(); mark();
  }

  // The living scene, its caption, the places to look at and who else is there.
  function stage() {
    const now = here(), list = now[2].map(([id, share, n]) => ({ id, share, form: life.species[id].forms[n] })), air = airAt(time);
    const at = chapters[chapter];
    if (at && at.place === place && Math.abs(at.t - time) < 1) {
      const lead = list.find((x) => x.id === at.id), own = life.species[at.id].forms[at.form];
      if (lead) lead.form = own; else list.push({ id: at.id, share: list[0]?.share ?? 1, form: own });
    }
    if (!pinned && !list.some((x) => x.id === chosen)) chosen = list.reduce((a, b) => (a && reach(a.form) >= reach(b.form) ? a : b), null)?.id ?? null;
    const lead = list.find((x) => x.id === chosen) ?? list.reduce((a, b) => (a && reach(a.form) >= reach(b.form) ? a : b), null);
    form = list.find((x) => x.id === chosen)?.form ?? null;
    scene.show({ place, list, focus: lead?.id ?? null, air });
    const words = [air.temperature > 360 ? 'far too hot' : `${Math.round(air.temperature - 273.15)} °C at the surface`];
    if (air.sun) { words.push(air.oxygen < 2e-6 ? 'no oxygen in the air' : air.oxygen < 1e-3 ? `${Math.round(air.oxygen * 1e6)} ppm of oxygen in the air` : `${Number(air.oxygen.toPrecision(2))} bar of oxygen in the air`); if (air.cold) words.push('ice everywhere'); } else words.push('no light');
    $('sceneText').replaceChildren(el('strong', `${PLACES[place]}, ${years(time)} years`), el('span', words.join(', ')));
    $('sceneNote').textContent = lead ? `${(now[1] || list.length) === 1 ? 'One species lives' : `${now[1] || list.length} species live`} here${list.length > 1 ? '. All are drawn at their true size beside each other' : ''}.` : now[3] == null && dry(place) && place !== 6 ? 'There is no bare ground at this moment.' : now[3] == null && place ? 'This place does not exist at this moment.' : 'Nothing lives here at this moment.';
    $('spots').replaceChildren(...life.moments[moment].map((h, i) => {
      if (!real[i]) return null;
      const b = el('button', PLACES[i]);
      b.append(el('i', h[1] ? `${h[1]} species` : 'empty'));
      b.setAttribute('aria-pressed', i === place);
      b.onclick = () => { place = i; pinned = false; chosen = null; chapter = -1; stop(); stage(); card(); mark(); };
      return b;
    }).filter(Boolean));
    $('others').replaceChildren(...list.map(({ id, form: f }) => {
      const b = el('button'), c = el('canvas');
      b.append(c, el('span', length(reach(f))));
      b.setAttribute('aria-pressed', id === chosen); b.setAttribute('aria-label', `Species ${id}, ${length(reach(f))}`);
      b.onclick = () => { stop(); choose(id); };
      requestAnimationFrame(() => portrait(c, f, id, dry(place)));
      return b;
    }));
  }

  function card() {
    const box = $('card'), s = life.species[chosen];
    if (!s) return box.replaceChildren(el('p', 'Choose another place or moment to meet what lives there.', 'quiet'));
    const f = form ?? last(chosen), rows = [], share = (x) => `${Math.round(x * 100)}% of its energy`;
    for (const [d, , , e] of [...f.lights].sort((a, b) => b[3] - a[3])) if (e > 0.005) rows.push([`Sunlight, electrons from ${about.donors[d] < 0 ? 'water' : about.chemicals[about.donors[d]]}`, share(e)]);
    for (const r of [...f.reactions].sort((a, b) => b[3] - a[3])) if (r[3] > 0.005) rows.push([`${about.chemicals[donor(r)]} with ${about.chemicals[acceptor(r)]}`, share(r[3])]);
    if (f.hunting > 0.005) rows.push(['Swallowing others', share(f.hunting)]);
    rows.push(['Length', length(reach(f))], ['Cells', f.cells < 1.5 ? 'one' : count(f.cells)]);
    if (f.cells > 1.5) rows.push(['Each cell', `${length(f.radius * 2)} across`]);
    if (f.speed > 1e-6) rows.push(['Average speed', `${length(f.speed)} a second`]);
    if (s.tree && new Set(Object.values(life.species).map((x) => x.tree)).size > 1) rows.push(['Tree of life', s.tree]);
    if (s.caught) rows.push(['Caught at once, at most', s.caught.map((n, i) => n && `${n} ${['virus', 'parasite'][i]}${n > 1 ? ['es', 's'][i] : ''}`).filter(Boolean).join(' and ')]);
    if (s.given) rows.push(['Given at the start as', s.given]);
    rows.push(['Works best at', `${f.suits} °C`], ['Lived', `${years(s.born)} to ${s.died == null ? 'the end' : years(s.died)}`], ['Most alive at once', mass(s.peak)]);
    const words = { mouth: 'a mouth', sensor: 'senses', armour: 'armour', folds: dry(s.home) || dry(place) ? 'folds to breathe with' : 'gills', frame: 'a stiff frame', skin: 'a tight skin', guard: 'defences against disease', roles: 'cells that share out the work', rest: 'a way to sleep through the dark', swimmer: 'something to move with', intake: 'pores that take food in', wings: f.flies > 0.5 ? 'wings that carry it' : 'flaps that do not lift it' };
    const has = Object.keys(words).filter((k) => f.parts[k]).map((k) => words[k]);
    for (const [n, , flat, stiff] of f.limbs || []) {
      const what = flat > 0.5 ? 'flat fin' : stiff * (1 - flat) > 0.35 ? 'stiff leg' : 'soft arm';
      has.push(`${n} ${what}${n > 1 ? 's' : ''}`);
    }
    if (f.lights.length) has.unshift('pigments');
    const dl = el('dl');
    dl.append(...rows.map(([k, v]) => { const d = el('div'); d.append(el('dt', k[0].toUpperCase() + k.slice(1)), el('dd', v)); return d; }));
    const tag = el('p', feeding[kind(f)].text, 'tag'), dot = el('i');
    dot.style.background = feeding[kind(f)].colour; tag.prepend(dot);
    box.replaceChildren(el('h3', `Species ${chosen}`), tag, dl, el('p', `Its genes give it ${has.join(', ').replace(/, ([^,]*)$/, ' and $1')}.`, 'quiet'));
  }

  function mark() {
    if (chapter < 0) $('chapterText').textContent = '';
    $('chapters').querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', i === chapter));
    if (!axis) return;
    const id = String(chosen);
    for (const [other, line] of axis.lines) line.setAttribute('stroke-width', other === id ? 7 : 4);
    axis.ring.setAttribute('visibility', axis.rows.has(id) ? 'visible' : 'hidden');
    if (axis.rows.has(id)) axis.ring.setAttribute('y', axis.y(axis.rows.get(id)) - 6);
  }

  function open(i) {
    const c = chapters[i];
    chapter = i; place = c.place; chosen = c.id; pinned = true;
    goTo(c.t, true);
    changed = performance.now();
    stage(); card(); mark();
    $('chapterText').textContent = `${c.text}.`;
    const strip = $('chapters'), b = strip.children[i];
    strip.scrollTo({ left: b.offsetLeft - strip.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' });
  }
  function stop() { clearTimeout(story); story = 0; $('tell').textContent = 'Play the story'; }
  function tell(i) {
    if (i >= chapters.length) return stop();
    open(i);
    $('tell').textContent = 'Pause the story';
    story = setTimeout(() => ($('tell').isConnected ? tell(i + 1) : 0), 6000);
  }

  return {
    stop: () => { if (story) stop(); },
    show(next) {
      run = next; life = next.life || null; pinned = false; chosen = null; moment = -1; axis = null; chapter = -1; form = null;
      stop();
      for (const id of ['story', 'treeBox']) $(id).hidden = !life;
      $('lifeNow').textContent = '';
      if (!life) return;
      scene ??= createScene($('scene'));
      $('treeTitle').textContent = `Family tree: ${life.tree.length} of ${life.count.toLocaleString('en')} species`;
      real = life.moments[0].map((_, i) => life.moments.some((m) => m[i][1] || m[i][3] != null));      // places this planet has at some time
      chapters = plot();
      $('chapters').replaceChildren(...chapters.map((c, i) => {
        const b = el('button'), picture = el('canvas');
        b.append(picture, el('strong', c.title), el('span', `${years(c.t)} years`));
        b.onclick = () => { stop(); open(i); };
        requestAnimationFrame(() => portrait(picture, life.species[c.id].forms[c.form], c.id, dry(c.place)));
        return b;
      }));
      $('tell').onclick = () => (story ? stop() : tell(chapter < 0 || chapter === chapters.length - 1 ? 0 : chapter));
      $('scene').onclick = (e) => { const box = $('scene').getBoundingClientRect(), id = scene.pick(e.clientX - box.left, e.clientY - box.top); if (id != null) { stop(); choose(id); } };
    },

    // Opens the chapter with the largest creature, the best first look at a world.
    best() {
      if (!life || !chapters.length) return false;
      const size = (c) => reach(life.species[c.id].forms[c.form]);
      open(chapters.reduce((a, c, i) => (size(c) > size(chapters[a]) ? i : a), 0));
      return true;
    },

    now(t) {
      time = t;
      if (!life) { $('lifeNow').textContent = run?.seed == null ? 'Life is not calculated for changed planets yet.' : 'Nothing ever lives in this run. Try another seed below.'; return; }
      if (axis) { axis.cursor.setAttribute('x1', axis.x(t)); axis.cursor.setAttribute('x2', axis.x(t)); }
      // The first record at or after this moment, so that what has just appeared is in it.
      const first = began();
      let i = 0;
      while (i < run.years.length - 1 && run.years[i] < t) i++;
      if (t < first && i) i--;
      const jumped = chapter >= 0 && Math.abs(chapters[chapter].t - t) > 1;
      if (i === moment && !jumped) return;
      moment = i;
      const total = life.moments[i].reduce((sum, h) => sum + h[0], 0);
      $('lifeNow').textContent = total ? `${mass(total)} is alive ${years(t)} years after the planet formed.` : t < first ? 'Nothing is alive yet.' : 'Nothing is alive.';
      if (jumped) { chapter = -1; pinned = false; }
      // Follow whoever is largest anywhere, but give the eye time while the years rush by.
      const there = (id) => life.moments[i].some((h) => h[2].some((x) => x[0] === id));
      if (chapter < 0 && !(pinned && there(chosen)) && (performance.now() - changed > 2500 || !there(chosen))) {
        const all = life.moments[i].flatMap((h, p) => h[2].map(([id, x, n]) => [reach(life.species[id].forms[n]), x, id, p]));
        const top = all.sort((a, b) => (Math.max(a[0], b[0]) > 1e-4 ? b[0] - a[0] : b[1] - a[1]))[0];
        pinned = false;
        if (top) { if (chosen !== top[2]) changed = performance.now(); chosen = top[2]; place = top[3]; } else chosen = null;
      }
      stage(); card(); mark();
    },

    tree() {
      axis = null;
      const svg = $('tree').firstElementChild, tip = $('tree').lastElementChild, w = svg.clientWidth, h = svg.clientHeight;
      if (!life || !w) return;
      const left = 6, right = 8;
      const end = run.years.at(-1), start = Math.max(0, began() - 0.02 * end);
      const top = 8, bottom = 26, x = (t) => left + (w - left - right) * Math.max(0, t - start) / (end - start);
      const children = new Map(), rows = new Map(), lines = new Map();
      for (const [id, up] of life.tree) children.set(up, [...(children.get(up) || []), id]);
      const walk = (id) => { if (id) rows.set(String(id), rows.size); for (const c of children.get(id) || []) walk(c); };
      walk(0);
      const y = (row) => top + (h - top - bottom) * (row + 0.5) / rows.size;
      svg.replaceChildren();
      const first = began();
      // Lines that share a beginning are joined there; life that came later from elsewhere starts on its own.
      const since = (id) => life.species[id].since ?? first, begins = new Map();
      for (const id of children.get(0) || []) begins.set(since(id), [...(begins.get(since(id)) || []), y(rows.get(String(id)))]);
      for (const [t, ys] of begins) { svg.append(node('line', { x1: x(t), x2: x(t), y1: Math.min(...ys), y2: Math.max(...ys), stroke: 'var(--line)', 'stroke-width': 1.5 })); if (begins.size > 1) svg.append(node('circle', { cx: x(t), cy: Math.min(...ys), r: 5, fill: 'var(--hot)' })); }
      const ring = node('rect', { x: 0, width: w, height: 12, fill: 'var(--lift)', visibility: 'hidden' });
      svg.prepend(ring);
      for (const [id, up] of life.tree) {
        const s = life.species[id], row = y(rows.get(String(id))), from = up ? life.species[up] : null, x0 = x(from ? s.born : since(id));
        if (from) {
          const above = y(rows.get(String(up)));
          if (from.died != null && s.born > from.died) svg.append(node('line', { x1: x(from.died), x2: x0, y1: above, y2: above, stroke: 'var(--line)', 'stroke-width': 1.5 }));
          svg.append(node('line', { x1: x0, x2: x0, y1: above, y2: row, stroke: 'var(--line)', 'stroke-width': 1.5 }));
        } else svg.append(node('line', { x1: x0, x2: x(s.born), y1: row, y2: row, stroke: 'var(--line)', 'stroke-width': 1.5 }));
      }
      for (const [id] of life.tree) {
        const s = life.species[id], row = y(rows.get(String(id))), a = x(s.born), b = Math.max(a + 3, x(s.died ?? end));
        const line = node('line', { x1: a, x2: b, y1: row, y2: row, stroke: feeding[kind(last(id))].colour, 'stroke-width': 4 });
        lines.set(String(id), line);
        svg.append(line);
      }
      $('treeNote').textContent = run.events.some((e) => e[1] === 'given') ? 'The dots are the kinds this planet was given at the start, and when they first found a living. Everything else descends from them.' : begins.size > 1 ? 'Each dot is a separate beginning: life that started here, or cells that came inside a stone from another planet.' : '';
      for (const [t, text] of ticks(start, end)) if (x(t) < w - 110) svg.append(node('text', { x: x(t), y: h - 6, 'text-anchor': x(t) < 12 ? 'start' : 'middle' }, text));
      svg.append(node('text', { x: x(end), y: h - 6, 'text-anchor': 'end' }, span(end, w < 500)));
      const cursor = node('line', { y1: 0, y2: h - bottom, stroke: 'var(--hot)', 'stroke-width': 2 });
      svg.append(cursor);
      svg.setAttribute('aria-label', `Family tree of ${life.tree.length} species. The list of places above has the same species as buttons.`);
      axis = { x, y, rows, lines, ring, cursor };
      const ids = [...rows.keys()];
      const pick = (e) => ids[Math.min(ids.length - 1, Math.max(0, Math.floor((e.clientY - svg.getBoundingClientRect().top - top) / (h - top - bottom) * ids.length)))];
      svg.onpointermove = (e) => {
        const id = pick(e), s = life.species[id];
        tip.hidden = false;
        tip.replaceChildren(el('strong', `Species ${id}`), document.createElement('br'), `${feeding[kind(last(id))].text}, ${years(s.born)} to ${s.died == null ? 'the end' : years(s.died)}`);
        const px = e.clientX - svg.getBoundingClientRect().left;
        tip.style.left = `${Math.max(4, Math.min(w - tip.offsetWidth - 4, px + 14))}px`;
        tip.style.top = `${Math.max(0, y(rows.get(id)) - 62)}px`;
      };
      svg.onpointerleave = () => { tip.hidden = true; };
      svg.onclick = (e) => { const id = pick(e), s = life.species[id]; stop(); chapter = -1; goTo((s.born + (s.died ?? end)) / 2, true); choose(id); };
      mark();
    },
  };
}
