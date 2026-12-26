// Shows recorded life: who lives where, the family tree, and bodies drawn from their parts.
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
  { text: 'Dead matter', colour: '#00a888' }, { text: 'Sulphide or methane', colour: '#d28e05' },
  { text: 'Mostly other cells', colour: '#e24d8b' }];

const years = (y) => (y >= 1e9 ? `${(y / 1e9).toFixed(2)} billion` : `${Math.round(y / 1e6)} million`);
// Living matter is counted in mol of carbon, 12 g each.
const mass = (mol) => {
  const kg = mol * 0.012;
  const [value, unit] = kg >= 1e9 ? [kg / 1e9, 'million tonnes'] : kg >= 1e6 ? [kg / 1e6, 'thousand tonnes'] : kg >= 1e3 ? [kg / 1e3, 'tonnes'] : [kg, 'kg'];
  return `${Number(value.toPrecision(2))} ${unit} of carbon`;
};
const size = (m) => (m * 2e6 < 1 ? `${(m * 2e6).toFixed(2)} µm` : m < 5e-4 ? `${(m * 2e6).toPrecision(2)} µm` : `${(m * 2e3).toPrecision(2)} mm`);

export function createLife(about, goTo) {
  const donor = (r) => about.donors[r[0]], acceptor = (r) => about.acceptors[r[1]];
  const colourOf = (r) => (donor(r) === HYDROGEN ? (acceptor(r) === SULPHATE ? 1 : 0) : donor(r) === ORGANIC ? 2 : 3);
  let life = null, run = null, moment = 0, chosen = null, pinned = false, axis = null;

  const kind = (s) => {
    if (s.hunting > 0.5) return 4;
    const best = s.reactions.reduce((a, b) => (a && a[3] >= b[3] ? a : b), null);
    return best ? colourOf(best) : 3;
  };

  // A body from its parts. Every mark stands for a part the genome has, sized by its amount.
  function draw(id, big) {
    const s = life.species[id], p = s.parts, svg = node('svg', { viewBox: '-100 -90 200 180', 'aria-hidden': 'true' });
    let seed = Number(id) * 7919 % 233280;
    const random = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    const count = Math.max(1, Math.min(big ? 90 : 40, Math.round(s.cells)));
    const r = count === 1 ? 44 : Math.min(30, 62 / Math.sqrt(count)), tint = feeding[kind(s)].colour;
    const total = s.reactions.reduce((sum, x) => sum + x[2], 0) || 1;
    if (p.swimmer) {
      const reach = Math.min(46, 16 + 7 * Math.log10(1 + p.swimmer * 1e7)), from = count === 1 ? -r : -62;
      svg.append(node('path', { d: `M${from},0q${-reach / 4},-14 ${-reach / 2},0t${-reach / 2},0`, fill: 'none', stroke: '#bfb0c2', 'stroke-width': 2.5, 'stroke-linecap': 'round' }));
    }
    for (let i = count - 1; i >= 0; i--) {
      const far = count === 1 ? 0 : r * 1.72 * Math.sqrt(i + 0.3), turn = i * 2.39996;
      const g = node('g', { transform: `translate(${far * Math.cos(turn)},${far * Math.sin(turn)}) rotate(${count === 1 ? 0 : random() * 360})` });
      const wide = r * (count === 1 ? 1.18 : 1), hairs = Math.min(44, Math.round(6 + (p.intake || 0) * 150));
      if (p.intake) for (let h = 0; h < hairs; h++) {
        const a = h / hairs * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
        g.append(node('line', { x1: wide * x, y1: r * y, x2: (wide + r * 0.2) * x, y2: (r + r * 0.2) * y, stroke: tint, 'stroke-width': Math.max(0.7, r / 26), opacity: 0.8 }));
      }
      g.append(node('ellipse', { rx: wide, ry: r, fill: tint, 'fill-opacity': 0.2, stroke: p.armour ? '#f3edf1' : tint, 'stroke-width': p.armour ? r * Math.min(0.2, 0.05 + p.armour * 0.4) : Math.max(1, r / 20) }));
      if (count <= 20) for (const reaction of s.reactions) {
        const grains = Math.max(1, Math.round(reaction[2] / total * 9));
        for (let k = 0; k < grains; k++) {
          const a = random() * 6.283, d = Math.sqrt(random()) * 0.72;
          g.append(node('circle', { cx: wide * d * Math.cos(a), cy: r * d * Math.sin(a), r: r * 0.085, fill: feeding[colourOf(reaction)].colour }));
        }
      }
      if (p.mouth) { const m = r * Math.min(0.75, 0.25 + p.mouth * 3); g.append(node('path', { d: `M${wide + r * 0.12},${-m}Q${wide - m * 1.5},0 ${wide + r * 0.12},${m}Z`, fill: 'var(--bg)', stroke: tint, 'stroke-width': Math.max(1, r / 20) })); }
      if (p.sensor) g.append(node('circle', { cx: wide * 0.62, cy: -r * 0.48, r: r * Math.min(0.2, 0.09 + p.sensor), fill: '#f3edf1' }));
      svg.append(g);
    }
    return svg;
  }

  function choose(id, pin = true) {
    chosen = String(id); pinned = pin;
    card(); places(); mark();
  }

  function card() {
    const box = $('card'), s = life.species[chosen];
    if (!s) return box.replaceChildren();
    const rows = [['Lived', `${years(s.born)} to ${s.died == null ? 'the end' : years(s.died)}`], ['Cell', `${size(s.radius)} across`]];
    if (s.cells >= 1.5) rows.push(['Cells that stay together', s.cells > 1e4 ? s.cells.toExponential(0) : String(Math.round(s.cells))]);
    rows.push(['Works best at', `${s.suits} °C`]);
    for (const r of [...s.reactions].sort((a, b) => b[3] - a[3])) if (r[3] > 0.005) rows.push([`${about.chemicals[donor(r)]} with ${about.chemicals[acceptor(r)]}`, `${Math.round(r[3] * 100)}% of its energy`]);
    if (s.hunting > 0.005) rows.push(['Swallowed cells', `${Math.round(s.hunting * 100)}% of that energy`]);
    const parts = { intake: 'hairs that pull food in', mouth: 'a mouth', swimmer: 'a tail to swim', sensor: 'a sensor', armour: 'a tough wall', glue: 'glue between cells' };
    const has = Object.keys(s.parts).filter((k) => parts[k]).map((k) => parts[k]);
    rows.push(['Most alive at once', mass(s.peak)]);
    const dl = el('dl');
    dl.append(...rows.map(([k, v]) => { const d = el('div'); d.append(el('dt', k[0].toUpperCase() + k.slice(1)), el('dd', v)); return d; }));
    box.replaceChildren(el('h3', `Species ${chosen}`), draw(chosen, true),
      el('p', `Drawn from its parts: ${[`${s.reactions.length === 1 ? 'one reaction' : `${s.reactions.length} reactions`} as coloured grains`, ...has].join(', ').replace(/, ([^,]*)$/, ' and $1')}. Colours and shape are ours.`, 'quiet'), dl);
  }

  function places() {
    if (!life) return;
    const texts = ['Open ocean', 'Hot vents', 'Cracks in the rock'];
    $('places').replaceChildren(...life.moments[moment].map(([amount, count, list, hydrogen], i) => {
      const box = el('div', null, 'place'), cells = el('div', null, 'cells');
      const closed = hydrogen == null;
      box.append(el('h3', texts[i]), el('p', closed ? (i ? 'Closed. Ice covers the sea floor or the volcanoes are out.' : 'Frozen solid, or gone.')
        : count ? `${count} ${count === 1 ? 'species' : 'species'}, ${mass(amount)}.` : i ? 'Empty.' : 'Empty. The food is spread too thin here.'));
      cells.append(...list.filter(([, x], n) => n === 0 || x > 1e-3 * list[0][1]).slice(0, 4).map(([id]) => {
        const b = el('button');
        b.append(draw(id, false), el('span', `Species ${id}`));
        b.setAttribute('aria-pressed', String(id) === chosen);
        b.onclick = () => choose(id);
        return b;
      }));
      box.append(cells);
      return box;
    }));
  }

  function mark() {
    if (!axis) return;
    for (const [id, line] of axis.lines) line.setAttribute('stroke-width', id === chosen ? 7 : 4);
    axis.ring.setAttribute('visibility', axis.rows.has(chosen) ? 'visible' : 'hidden');
    if (axis.rows.has(chosen)) axis.ring.setAttribute('y', axis.y(axis.rows.get(chosen)) - 6);
  }

  return {
    show(next) {
      run = next; life = next.life || null; pinned = false; chosen = null; moment = -1; axis = null;
      $('places').hidden = !life;
      document.querySelector('.split.tree').hidden = !life;
      $('lifeNow').textContent = '';
      if (life) $('treeTitle').textContent = `Family tree: ${life.tree.length} of ${life.count.toLocaleString('en')} species`;
    },

    now(t) {
      if (!life) { $('lifeNow').textContent = run?.seed == null ? 'Life is not calculated for changed planets yet.' : 'Nothing ever lives in this run. Try another seed below.'; return; }
      if (axis) { axis.cursor.setAttribute('x1', axis.x(t)); axis.cursor.setAttribute('x2', axis.x(t)); }
      let i = 0;
      while (i < run.years.length - 1 && run.years[i + 1] <= t) i++;
      if (i === moment) return;
      moment = i;
      const here = life.moments[i], total = here.reduce((sum, h) => sum + h[0], 0);
      $('lifeNow').textContent = total ? `${mass(total)} is alive at ${years(run.years[i])} years.` : t < run.events.find((e) => e[1] === 'life')[0] ? 'Nothing is alive yet.' : 'Nothing is alive.';
      if (!pinned || !chosen) {
        const top = here.flatMap((h) => h[2]).sort((a, b) => b[1] - a[1])[0];
        if (top) chosen = String(top[0]); else chosen ??= String(life.tree[0][0]);
        card(); mark();
      }
      places();
    },

    tree() {
      axis = null;
      const svg = $('tree').firstElementChild, tip = $('tree').lastElementChild, w = svg.clientWidth, h = svg.clientHeight;
      if (!life || !w) return;
      const left = 6, right = 8;
      const end = run.years.at(-1), start = Math.max(0, run.events.find((e) => e[1] === 'life')[0] - 0.02 * end);
      const top = 8, bottom = 26, x = (t) => left + (w - left - right) * Math.max(0, t - start) / (end - start);
      const children = new Map(), rows = new Map(), lines = new Map();
      for (const [id, up] of life.tree) children.set(up, [...(children.get(up) || []), id]);
      const walk = (id) => { if (id) rows.set(String(id), rows.size); for (const c of children.get(id) || []) walk(c); };
      walk(0);
      const y = (row) => top + (h - top - bottom) * (row + 0.5) / rows.size;
      svg.replaceChildren();
      const first = run.events.find((e) => e[1] === 'life')[0];
      const roots = (children.get(0) || []).map((id) => y(rows.get(String(id))));
      svg.append(node('line', { x1: x(first), x2: x(first), y1: Math.min(...roots), y2: Math.max(...roots), stroke: 'var(--line)', 'stroke-width': 1.5 }));
      const ring = node('rect', { x: 0, width: w, height: 12, fill: 'var(--lift)', visibility: 'hidden' });
      svg.prepend(ring);
      for (const [id, up] of life.tree) {
        const s = life.species[id], row = y(rows.get(String(id))), from = up ? life.species[up] : null, x0 = x(from ? s.born : first);
        if (from) {
          const above = y(rows.get(String(up)));
          if (from.died != null && s.born > from.died) svg.append(node('line', { x1: x(from.died), x2: x0, y1: above, y2: above, stroke: 'var(--line)', 'stroke-width': 1.5 }));
          svg.append(node('line', { x1: x0, x2: x0, y1: above, y2: row, stroke: 'var(--line)', 'stroke-width': 1.5 }));
        } else svg.append(node('line', { x1: x0, x2: x(s.born), y1: row, y2: row, stroke: 'var(--line)', 'stroke-width': 1.5 }));
      }
      for (const [id] of life.tree) {
        const s = life.species[id], row = y(rows.get(String(id))), a = x(s.born), b = Math.max(a + 3, x(s.died ?? end));
        const line = node('line', { x1: a, x2: b, y1: row, y2: row, stroke: feeding[kind(s)].colour, 'stroke-width': 4 });
        lines.set(String(id), line);
        svg.append(line);
      }
      const step = end - start > 2.5e9 ? 1e9 : 5e8;
      for (let t = Math.ceil(start / step) * step; t <= end; t += step) if (t >= end * 0.999 || x(t) < w - 110) svg.append(node('text', { x: x(t), y: h - 6, 'text-anchor': t >= end ? 'end' : x(t) < 12 ? 'start' : 'middle' }, t >= end * 0.999 ? `${t / 1e9} ${w < 500 ? 'bn' : 'billion years'}` : t / 1e9));
      const cursor = node('line', { y1: 0, y2: h - bottom, stroke: 'var(--hot)', 'stroke-width': 2 });
      svg.append(cursor);
      svg.setAttribute('aria-label', `Family tree of ${life.tree.length} species. The list of places above has the same species as buttons.`);
      axis = { x, y, rows, lines, ring, cursor };
      const ids = [...rows.keys()];
      const pick = (e) => ids[Math.min(ids.length - 1, Math.max(0, Math.floor((e.clientY - svg.getBoundingClientRect().top - top) / (h - top - bottom) * ids.length)))];
      svg.onpointermove = (e) => {
        const id = pick(e), s = life.species[id];
        tip.hidden = false;
        tip.replaceChildren(el('strong', `Species ${id}`), document.createElement('br'), `${feeding[kind(s)].text}, ${years(s.born)} to ${s.died == null ? 'the end' : years(s.died)}`);
        const px = e.clientX - svg.getBoundingClientRect().left;
        tip.style.left = `${Math.max(4, Math.min(w - tip.offsetWidth - 4, px + 14))}px`;
        tip.style.top = `${Math.max(0, y(rows.get(id)) - 62)}px`;
      };
      svg.onpointerleave = () => { tip.hidden = true; };
      svg.onclick = (e) => { const id = pick(e); choose(id); const s = life.species[id]; goTo((s.born + (s.died ?? end)) / 2); };
      mark();
    },
  };
}
