// What is written over the picture: the way still to go, breath, names, calls, the voice of the documentary, the end of a round.
import { HOME, NESTS } from './shared/beach.js';
import { SHELLS, HATS } from './critters.js';
const $ = id => document.getElementById(id),
  el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
export const CALLS = ['BIRD!', 'RUN!', 'Wait for me', 'This way', 'Help!', 'We can do this'];
export const css = c => `rgb(${c.map(v => Math.round(255 * Math.min(1, v * 1.35) ** 0.4545)).join(' ')})`;
const NAMES = [
  'Shelly',
  'Flap Jack',
  'Tiny Dave',
  'Sandy',
  'Speedy-ish',
  'Scoot',
  'Waddles',
  'Crouton',
  'Little Legs',
  'Pancake',
];

export class Hud {
  constructor({ touch, onCall, onLook, saved }) {
    this.touch = touch;
    this.tags = new Map();
    this.me = saved?.look
      ? { name: saved.name, look: saved.look }
      : {
          name: NAMES[Math.floor(Math.random() * NAMES.length)],
          look: [Math.floor(Math.random() * SHELLS.length), Math.floor(Math.random() * 3), 0],
        };
    if (!touch) document.body.classList.add('keys');
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div id="hud"><div id="alarm"></div><div id="point"></div><div id="tags"></div>
<div id="top"><div class="line"><span id="left"></span><span id="alive"></span><span id="clock"></span></div><div id="way"><span id="crowd"></span><i class="me"></i></div><div id="breath"><i></i></div></div>
<div id="count"></div><div id="say" role="status"></div><div id="free" hidden><i></i></div>
<div id="thumbs"><button class="thumb" id="help" hidden>Help!</button><button class="thumb" id="call">Call</button><button class="thumb" id="talk">Talk</button><button class="thumb" id="dig">Dig</button></div>
<div id="calls" hidden></div><section id="end" hidden><h2></h2><ul></ul><p></p></section></div>`,
    );
    if (!touch) {
      $('help').textContent = 'E  help';
      $('call').textContent = '1-6  call out';
      $('talk').textContent = 'V  talk';
      $('dig').textContent = 'Space  dig';
    }
    CALLS.forEach((c, i) => {
      const b = el('button', '', c);
      b.onclick = () => {
        onCall(i);
        $('calls').hidden = true;
      };
      $('calls').append(b);
    });
    $('call').onclick = () => {
      $('calls').hidden = !$('calls').hidden;
    };
    // who you are, on the title
    const who = el('div');
    who.id = 'who';
    const name = el('input');
    Object.assign(name, { value: this.me.name, maxLength: 16, autocomplete: 'off', spellcheck: false });
    name.setAttribute('aria-label', 'Your name');
    name.oninput = () => {
      this.me.name = name.value;
      onLook?.();
    };
    name.onkeydown = e => {
      if (e.key === 'Enter') name.blur();
    };
    who.append(name);
    const pick = el('div', 'pick');
    SHELLS.forEach((c, i) => {
      const b = el('button');
      b.style.background = css(c);
      b.setAttribute('aria-label', `Shell ${i + 1}`);
      b.onclick = () => {
        this.me.look[0] = i;
        show();
      };
      pick.append(b);
    });
    who.append(pick);
    const pat = el('button', 'quiet word'),
      hat = el('button', 'quiet word');
    pat.onclick = () => {
      this.me.look[1] = (this.me.look[1] + 1) % 3;
      show();
    };
    hat.onclick = () => {
      this.me.look[2] = (this.me.look[2] + 1) % HATS.length;
      show();
    };
    who.append(pat, hat);
    const show = () => {
      [...pick.children].forEach((b, i) => b.setAttribute('aria-pressed', i === this.me.look[0]));
      pat.textContent = `Shell: ${['plain', 'striped', 'spotted'][this.me.look[1]]}`;
      hat.textContent = `Hat: ${HATS[this.me.look[2]].toLowerCase()}`;
      onLook?.();
    };
    show();
    $('title').querySelector('.row').before(who);
    this.marks = Array.from({ length: 24 }, () => $('crowd').appendChild(el('i')));
  }
  // The documentary. A line of more weight pushes out a lighter one; the rest wait their turn or are dropped.
  say(text, weight = 1, s = 4.2) {
    const t = performance.now();
    if (t < this.until && weight <= this.weight) return;
    this.until = t + s * 1000;
    this.weight = weight;
    const e = $('say');
    e.textContent = text;
    e.style.opacity = 1;
    clearTimeout(this.st);
    this.st = setTimeout(() => {
      e.style.opacity = 0;
      this.weight = 0;
    }, s * 1000);
  }
  big(text, s = 1.6) {
    const e = $('count');
    if (this.bigText !== text) {
      this.bigText = text;
      e.textContent = text;
    }
    e.style.opacity = 1;
    clearTimeout(this.bt);
    this.bt = setTimeout(() => {
      e.style.opacity = 0;
      this.bigText = null;
    }, s * 1000);
  }
  // Ten times a second.
  show({ x, wind, tired, alive, home, left, phase, others, out }) {
    const far = Math.max(0, HOME - x),
      k = v => Math.max(0, Math.min(1, (v - NESTS[0]) / (HOME - NESTS[0]))) * 100;
    const text = (id, t) => {
      const e = $(id);
      if (e.textContent !== t) e.textContent = t;
    };
    text(
      'left',
      out
        ? ''
        : x < 0
          ? `${Math.round(-x * 0.05 * 10) / 10} m to the sea`
          : `${Math.round(far * 0.05 * 10) / 10} m to safety`,
    );
    text('alive', `${alive} on the beach`);
    text(
      'clock',
      phase === 'run'
        ? `${Math.floor(Math.max(0, left) / 60)}:${String(Math.floor(Math.max(0, left) % 60)).padStart(2, '0')}`
        : home
          ? `${home} home`
          : '',
    );
    $('way').lastElementChild.style.cssText = out ? 'display:none' : `left:${k(x)}%`;
    others.length = Math.min(others.length, this.marks.length);
    this.marks.forEach((m, i) => {
      m.style.display = i < others.length ? '' : 'none';
      if (i < others.length) m.style.left = k(others[i]) + '%';
    });
    $('breath').style.opacity = out || wind > 0.985 ? 0 : 1;
    $('breath').firstElementChild.style.transform = `scaleX(${wind})`;
    $('breath').classList.toggle('low', !!tired);
  }
  hunted(level, way) {
    $('alarm').style.opacity = level * 0.75;
    $('point').style.opacity = level > 0.3 ? 1 : 0;
    if (level) $('point').style.transform = `rotate(${way}rad)`;
  }
  held(part) {
    $('free').hidden = part === null;
    if (part !== null) $('free').firstElementChild.style.transform = `scaleX(${part})`;
  }
  // Names: list of { id, name, x, y (0..1 of the screen), loud, call, bird }
  names(list) {
    const seen = new Set();
    for (const n of list) {
      let t = this.tags.get(n.id);
      if (!t) {
        const e = el('div', 'tag'),
          a = el('span', '', n.name),
          b = el('b');
        e.append(b, a);
        $('tags').append(e);
        t = { e, b, a };
        this.tags.set(n.id, t);
      }
      seen.add(n.id);
      if (t.name !== n.name) t.a.textContent = t.name = n.name;
      if (t.call !== (n.call ?? '')) t.b.textContent = t.call = n.call ?? '';
      if (t.loud !== !!n.loud) t.e.classList.toggle('loud', (t.loud = !!n.loud));
      if (n.bird) t.e.classList.add('bird');
      t.e.style.transform = `translate(${(n.x * innerWidth).toFixed(1)}px,${(n.y * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
    }
    for (const [id, t] of this.tags)
      if (!seen.has(id)) {
        t.e.remove();
        this.tags.delete(id);
      }
  }
  help(on, word) {
    if ($('help').hidden === on) $('help').hidden = !on;
    if (on && this.touch && $('help').textContent !== word) $('help').textContent = word;
  }
  dig(word) {
    if (!this.touch) word = `Space  ${word.toLowerCase()}`;
    if ($('dig').textContent !== word) $('dig').textContent = word;
  }
  over(m) {
    // the end of a round
    const e = $('end'),
      A = m.awards,
      L = [],
      how = { gull: 'by the gull', crab: 'by a crab', seal: 'by a seal' };
    e.querySelector('h2').textContent = m.home
      ? `${m.home} of ${m.of} reached the deep water`
      : `None of the ${m.of} made it`;
    if (m.first)
      L.push([
        'First to safety',
        `${m.first.name}, ${Math.floor(m.first.s / 60)}:${String(m.first.s % 60).padStart(2, '0')}`,
      ]);
    if (A.breakfast) L.push(['First to be eaten', `${A.breakfast.name}, ${how[A.breakfast.how]}`]);
    if (A.helper) L.push(['Best friend', `${A.helper.name}, ${A.helper.n} saved`]);
    if (A.flown) L.push(['Furthest flown', `${A.flown.name}, ${(A.flown.n * 0.05).toFixed(1)} m`]);
    if (A.hunted) L.push(['Most wanted by the gull', `${A.hunted.name}, ${A.hunted.n} dives`]);
    if (A.blown) L.push(['Worst luck with eggs', `${A.blown.name}, ${A.blown.n} blasts`]);
    e.querySelector('ul').replaceChildren(
      ...L.map(([a, b]) => {
        const li = el('li');
        li.append(el('span', '', a), el('span', '', b));
        return li;
      }),
    );
    e.querySelector('p').textContent =
      m.home / m.of > 0.3
        ? 'A good year for the species.'
        : m.home
          ? 'In the wild, this counts as going well.'
          : 'The gull has asked for seconds.';
    e.hidden = false;
    document.body.classList.add('ended');
  }
  fresh() {
    $('end').hidden = true;
    document.body.classList.remove('ended');
  }
}
