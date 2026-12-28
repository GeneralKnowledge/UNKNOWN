// Title, pause menu, hints and saving, the same in every game. A game adds its own words and buttons.
import { Hands } from './hands.js';
import { Keep, WORDS } from './keep.js';
const $ = id => document.getElementById(id);

export class Shell {
  // test: gives the game's Tour (tour.js). A button for it is then on the title and in the pause menu.
  // rest: whether there is a button to sit down. id: where the save is kept. how: the controls in words. play/pause: called when the game starts and stops.
  // buttons: [[name, words]] for the right thumb, lowest first; ask hands.held(name). They only show on a touchscreen.
  // version, steps, sound: how what is kept is written down, how older games are brought up to it, and whether one can be gone on with (keep.js).
  // acts: [{ id, label, press, key, click: also the mouse's button, hidden }] for something done once, such as Talk; offer(id, label) shows one, or hides it.
  constructor({
    id,
    title,
    line,
    touchHow,
    keysHow,
    look,
    onPlay,
    onPause,
    report,
    rest = true,
    buttons = [],
    extras = [],
    acts = [],
    test,
    version,
    steps,
    sound,
  }) {
    this.id = id;
    this.keep = new Keep({ id, version, steps, sound });
    this.marks = []; // buttons that show whether they are on. A button whose function returns 'stay' does not start the game again
    this.prefs = { vol: 0.8, look: 1 };
    this.playing = false;
    this.report = report;
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div id="fade"></div><div id="hint" role="status"></div><div id="stick"><i></i></div>
<button class="hud" id="pause">Pause</button><button class="hud" id="rest">Rest</button>
<main id="title"><h1></h1><p></p><div class="row"><button id="go" disabled>One moment</button><button class="quiet" id="again" hidden>Begin again</button></div><p id="kept" hidden></p><p id="testing" hidden></p></main>
<section id="menu" hidden><h2>Paused</h2><div class="row"><button id="back">Keep going</button><button class="quiet" id="home"></button><button class="quiet" id="test" hidden></button></div><p id="unkept" role="status" hidden></p><p id="keys"></p><div id="extras"></div>
<label for="vol">Sound<input type="range" id="vol" min="0" max="1" step="0.01"></label><label for="look">Look speed<input type="range" id="look" min="0.3" max="2.5" step="0.05"></label>
<p id="report"></p></section>`,
    );
    $('title').querySelector('h1').textContent = title;
    $('title').querySelector('p').textContent = line;
    if (test) {
      const b = $('test'),
        c = b.cloneNode();
      c.id = 'test0';
      $('again').after(c);
      for (const x of [b, c]) {
        x.hidden = false;
        x.textContent = 'Run the automatic test';
        x.onclick = () => test().run();
      }
      c.disabled = true;
      this.test = test;
    }
    $('rest').hidden = !rest;
    this.onPlay = onPlay;
    this.onPause = onPause;
    this.hands = new Hands($('view'), {
      stick: $('stick'),
      rest: $('rest'),
      look,
      onPause: () => this.pause(),
      onResume: () => !$('menu').hidden && this.play(),
    });
    const held = document.createElement('div');
    held.id = 'acts';
    this.acts = {};
    for (const [name, words] of buttons) {
      const b = (this.acts[name] = document.createElement('button'));
      b.className = 'hud act';
      b.textContent = words;
      this.hands.button(name, b);
      held.append(b);
    }
    if (buttons.length && this.hands.touch) document.body.append(held);
    Object.assign(
      this.acts,
      Object.fromEntries(
        acts.map((a, i) => {
          const b = document.createElement('button');
          b.className = 'hud offer';
          b.id = 'act-' + a.id;
          b.textContent = a.label;
          b.hidden = !!a.hidden;
          b.style.bottom = 88 + 66 * i + (this.hands.touch ? 98 * buttons.length : 0) + 'px';
          b.addEventListener('pointerdown', e => {
            e.preventDefault();
            if (this.playing) a.press();
          });
          b.addEventListener('contextmenu', e => e.preventDefault());
          $('rest').after(b);
          if (a.key)
            addEventListener('keydown', e => {
              if (e.code === a.key && !e.repeat && this.playing) a.press();
            });
          if (a.click)
            $('view').addEventListener('pointerdown', e => {
              if (e.pointerType === 'mouse' && e.button === 0 && this.playing && document.pointerLockElement)
                a.press();
            });
          return [a.id, b];
        }),
      ),
    );
    this.how = this.hands.touch ? touchHow : keysHow;
    $('keys').textContent = this.how;
    for (const g of extras) {
      // groups of buttons in the pause menu
      const d = document.createElement(g.fold ? 'details' : 'div'),
        p = document.createElement(g.fold ? 'summary' : 'p');
      p.textContent = g.label;
      d.append(p); // fold: a long list, shut until asked for
      const r = document.createElement('div');
      r.className = 'row small';
      d.append(r);
      for (const [name, act, on] of g.buttons ?? []) {
        const b = document.createElement('button');
        b.className = 'quiet';
        b.textContent = name;
        b.onclick = () => {
          if (act() !== 'stay') this.play();
        };
        if (on) this.marks.push(() => b.setAttribute('aria-pressed', on()));
        r.append(b);
      }
      for (const [name, min, max, get, set] of g.sliders ?? []) {
        const l = document.createElement('label'),
          i = document.createElement('input');
        l.textContent = name;
        Object.assign(i, { type: 'range', min, max, step: (max - min) / 100 });
        i.oninput = () => set(+i.value);
        this.marks.push(() => (i.value = get()));
        l.append(i);
        d.append(l);
      }
      $('extras').append(d);
    }
    $('pause').onclick = () => this.pause();
    $('back').onclick = () => this.play();
    $('vol').oninput = e => {
      this.prefs.vol = +e.target.value;
      this.onVolume?.(this.prefs.vol);
    };
    $('look').oninput = e => {
      this.prefs.look = this.hands.speed = +e.target.value;
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.playing) this.pause();
    });
    addEventListener('pagehide', () => this.save());
    let next = 0;
    setInterval(() => {
      const t = performance.now();
      if (!this.playing || t < next) return;
      this.save();
      next = performance.now() + 1500 * (performance.now() - t);
    }, 15000); // a big game saves less often: it holds a frame up
  }
  load() {
    const s = this.keep.read();
    Object.assign(this.prefs, s?.prefs);
    $('vol').value = this.prefs.vol;
    $('look').value = this.hands.speed = this.prefs.look;
    return s;
  }
  // What load() gave turned out to be no good after all: it is put aside, and the title will say so.
  unread() {
    this.keep.aside();
  }
  save() {
    if (!this.ready || !this.state) return;
    const was = this.unkept,
      p = $('unkept');
    this.keep.write(() => ({ ...this.state(), prefs: this.prefs }));
    this.unkept = this.keep.trouble;
    p.hidden = !this.unkept;
    p.textContent = WORDS[this.unkept] ?? '';
    if (this.unkept && this.unkept !== was && this.playing) this.hint(p.textContent, 12);
  }
  open({ saved, go, home, onGo, onAgain, onHome }) {
    // the title is up and the world is ready behind it
    this.ready = true;
    const g = $('go');
    g.disabled = false;
    g.textContent = saved ? 'Keep going' : go;
    $('again').hidden = !saved;
    $('kept').hidden = !this.keep.trouble;
    $('kept').textContent = WORDS[this.keep.trouble] ?? '';
    if (this.test) {
      $('test0').disabled = false;
      const cut = this.test().unfinished(),
        p = $('testing');
      if (cut) {
        p.textContent = `The page closed during the last automatic test, at ${cut.n} of ${cut.of}: ${cut.doing}. Claude can see how far it got.`;
        p.hidden = false;
      }
    }
    $('fade').style.opacity = 0;
    g.onclick = () => {
      onGo?.();
      this.play();
    };
    $('again').onclick = () => {
      onAgain();
      this.play();
    };
    $('home').textContent = home;
    $('home').onclick = () => {
      if (onHome() !== false) this.play();
    }; // an onHome that returns false has gone somewhere of its own, such as the title
  }
  play() {
    if (this.sheet) {
      this.sheet.stop?.();
      this.sheet.el.hidden = true;
      this.sheet = null;
    }
    $('title').hidden = $('menu').hidden = true;
    this.playing = true;
    document.body.classList.add('play');
    this.hands.start();
    this.onPlay?.();
  }
  pause() {
    if (!this.playing || this.busy) return; // busy: a test is playing and must not be stopped by the page being left for a moment
    this.playing = false;
    clearTimeout(this.ht);
    $('hint').style.opacity = 0;
    this.hands.stop();
    document.body.classList.remove('play');
    $('menu').hidden = false;
    for (const f of this.marks) f();
    $('report').textContent = [
      this.report?.(),
      document.querySelector('meta[name=base]') &&
        'Template ' + document.querySelector('meta[name=base]').content,
    ]
      .filter(Boolean)
      .join('. ');
    this.onPause?.();
    this.save();
  }
  // Back to the title, with the game stopped behind it.
  title() {
    if (this.playing) this.pause();
    $('menu').hidden = true;
    $('title').hidden = false;
  }
  get paused() {
    return !this.playing && (!$('menu').hidden || !!this.sheet);
  }
  // Something that takes the whole screen for a while, such as a map, with the game stopped behind it. play() takes it away again. It may have start() and stop().
  aside(o) {
    this.pause();
    $('menu').hidden = $('title').hidden = true;
    this.sheet = o;
    o.el.hidden = false;
    o.start?.();
  }
  // Goes dark, does it, and comes back: for jumping somewhere else.
  blink(act) {
    const f = $('fade');
    f.style.transition = 'none';
    f.style.opacity = 1;
    setTimeout(() => {
      act();
      requestAnimationFrame(() => {
        f.style.transition = '';
        f.style.opacity = 0;
      });
    }, 60);
  }
  // A button that is only there sometimes. label: what it says, or null for not now.
  offer(id, label) {
    const b = this.acts[id];
    if (b.hidden === !label && (!label || b.textContent === label)) return;
    b.hidden = !label;
    if (label) b.textContent = label;
  }
  hint(t, s = 7) {
    const h = $('hint');
    h.textContent = t;
    h.style.opacity = 1;
    clearTimeout(this.ht);
    this.ht = setTimeout(() => (h.style.opacity = 0), s * 1000);
  }
}
