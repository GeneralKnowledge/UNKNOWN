// The test that plays by itself: one button, and it goes to every place and effect a game lists, looks round, walks,
// times every frame, says what was going on at each slow one, and looks for faults. Nobody has to hold the phone.
// Unlike the speed test it runs the game exactly as it is played, with sharpness giving way when frames come late.
import { summary } from './bench.js';
const LOOK = 3,
  SIGHT = [24, 16],
  $ = id => document.getElementById(id),
  median = a => {
    const s = [...a].sort((p, q) => p - q);
    return s.length ? s[s.length >> 1] : 0;
  },
  r1 = v => +(+v).toFixed(1),
  rest = ms => new Promise(r => setTimeout(r, ms));
const post = (doc, data) =>
  Promise.race([
    doc.set(data),
    rest(20000).then(() => {
      throw Error('no answer');
    }),
  ]);

// Page errors, wherever they come from, while it listens.
class Ears {
  constructor() {
    this.heard = [];
    const note = m => {
        const s = String(m).replace(/\s+/g, ' ').slice(0, 240);
        if (this.heard.length < 60) this.heard.push(s);
      },
      say = console.error,
      on = (k, f) => {
        addEventListener(k, f);
        return () => removeEventListener(k, f);
      };
    const off = [
      on('error', e => note(e.message || 'something did not load')),
      on('unhandledrejection', e => note(e.reason?.message ?? e.reason)),
    ];
    console.error = (...a) => {
      note(a.map(q => q?.message ?? q).join(' '));
      say.apply(console, a);
    };
    this.end = () => {
      console.error = say;
      off.forEach(f => f());
    };
  }
  take() {
    const h = [...new Set(this.heard)];
    this.heard.length = 0;
    return h;
  }
}

export class Tour {
  // stops: a function giving [{ name, set(), and if wanted: each(dt), end(), go: 'walk' | 'jog' | 'stay', seconds,
  //   flash: the light may jump there, cover: hide the picture from whoever is watching }]
  // keep() returns a function that puts the player back, which may take its time. wrong() says what is not right with where the player is, or nothing.
  // more() adds a game's own figures to each row. at() is where the player is, [x, z].
  // Whatever isn't given is taken from the speed test, so a new game has this test from its first day.
  constructor({
    game,
    shell,
    bench,
    stage = bench.stage,
    update = bench.update,
    draw = bench.draw,
    keep = bench.keep,
    stops = () =>
      bench.scenes.map(s => {
        let t = 0;
        return { ...s, each: s.each && (dt => s.each((t += dt))) };
      }),
    wrong = () => '',
    at = () => [0, 0],
    more = () => ({}),
  }) {
    Object.assign(this, {
      game,
      shell,
      stage,
      bench,
      update,
      draw,
      stops,
      keep,
      wrong,
      at,
      more,
      key: `tour-${game}`,
    });
    this.eyes = Object.assign(document.createElement('canvas'), {
      width: SIGHT[0],
      height: SIGHT[1],
    }).getContext('2d', { willReadFrequently: true });
  }
  // What was being tested when the page last went away in the middle of a test, if it did.
  unfinished() {
    try {
      return JSON.parse(localStorage.getItem(this.key));
    } catch {
      return null;
    }
  }
  #note(v) {
    try {
      if (v) localStorage.setItem(this.key, JSON.stringify(v));
      else localStorage.removeItem(this.key);
    } catch {
      /* no storage here */
    }
  }

  // ---------------------------------------------------------------- one frame, seen from outside
  // Everything that might explain a slow frame, read cheaply after each one.
  #state() {
    const s = this.stage,
      i = s.renderer.info;
    return {
      programs: i.programs?.length ?? 0,
      shapes: i.memory.geometries,
      pictures: i.memory.textures,
      sharp: s.size.px,
      things: s.placed?.size ?? 0,
      wide: s.casc
        ? s.casc
            .slice(1)
            .map(c => c.light.x + c.at.x + c.at.z)
            .join()
        : '',
    };
  }
  // a: how things were a few frames ago, for the graphics chip is late with what it was given. idle: how soon after the last frame the page answered again.
  #why(a, b, raw, work, drew, idle) {
    const w = [];
    if (b.programs > a.programs) w.push(`${b.programs - a.programs} drawing program(s) made`);
    if (b.sharp !== a.sharp) w.push('sharpness changed');
    if (b.things > a.things || b.shapes > a.shapes)
      w.push(`${Math.max(b.things - a.things, b.shapes - a.shapes)} new thing(s) built`);
    if (b.pictures > a.pictures) w.push(`${b.pictures - a.pictures} new texture(s)`);
    if (b.wide !== a.wide) w.push('far shadows redrawn');
    if (work > raw * 0.5)
      w.push(drew > work * 0.5 ? 'the game was busy drawing' : 'the game was busy working things out');
    else
      w.push(
        idle === null || idle > raw * 0.5
          ? 'the page was held up between frames, by the browser or by handing things to the graphics chip'
          : 'the page was free: the graphics chip, or the phone itself',
      );
    return w.join(', ');
  }
  // The picture, very small, as shades of grey. Only right after a frame is drawn.
  #glance() {
    const [w, h] = SIGHT;
    this.eyes.drawImage(this.stage.renderer.domElement, 0, 0, w, h);
    const d = this.eyes.getImageData(0, 0, w, h).data,
      g = new Float32Array(w * h);
    for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3;
    return g;
  }
  #frames(each) {
    // gives each frame to each(raw, work, drew) until it returns true
    return new Promise((done, no) => {
      const { stage } = this;
      stage.watch = (raw, work) => {
        try {
          if (this.stopped || each(raw, work, this.drew ?? 0)) {
            stage.watch = null;
            done();
          }
        } catch (e) {
          stage.watch = null;
          no(e);
        }
        this.drew = 0;
        this.idle = null;
        const t = performance.now();
        this.bell ??= new MessageChannel();
        this.bell.port1.onmessage = e => {
          this.idle = performance.now() - e.data;
        };
        this.bell.port2.postMessage(t);
      };
    });
  }

  // ---------------------------------------------------------------- one stop
  async #visit(s, n) {
    const { shell, stage, bench } = this,
      { hands } = shell,
      row = { name: s.name, faults: [] },
      fault = f => {
        if (!row.faults.includes(f)) row.faults.push(f);
      };
    this.row = row;
    $('tour').classList.toggle('cover', !!s.cover);
    await rest(30);
    let t0 = performance.now();
    try {
      await bench.fair(async () => s.set());
    } catch (e) {
      fault(`could not get there: ${e.message}`);
      s.end?.();
      return row;
    }
    row.arrive = Math.round(performance.now() - t0);
    let turned = 0;
    const seconds = s.seconds ?? 6.5,
      times = [],
      work = [],
      drew = [],
      spikes = [];
    let t = 0,
      lived = 0,
      skip = 3,
      past = [this.#state()],
      tries = 0,
      since = 0,
      from = this.at(),
      begun = null,
      far = 0;
    const go = s.go ?? 'walk';
    await this.#frames((raw, w, d) => {
      if (this.away) {
        this.away = false;
        skip = 3;
      }
      const now = this.#state();
      if (skip-- > 0) {
        past.length = 0;
        past.push(now);
        return false;
      }
      t += raw / 1000;
      lived += Math.min(0.05, raw / 1000);
      times.push(raw);
      work.push(w);
      drew.push(d);
      if (raw > 34 && raw > 1.7 * median(times.slice(-60)))
        spikes.push({
          at: r1(t),
          ms: Math.round(raw),
          work: Math.round(w),
          why: this.#why(past[0], now, raw, w, d, this.idle),
        });
      past.push(now);
      if (past.length > 4) past.shift();
      const bad = this.at().every(Number.isFinite)
        ? this.wrong()
        : 'where the player is has stopped being a number';
      if (bad) fault(bad);
      s.each?.(raw / 1000);
      if (turned < 6.28318 || go === 'stay') {
        const to = Math.min(6.28318, (t / (go === 'stay' ? seconds : LOOK)) * 6.28318);
        hands.turn(turned - to, (0.12 * Math.cos(t * 2.2) * raw) / 1000, 1 / hands.speed);
        turned = to;
      } // once round, up and down a little
      else {
        if (!begun) {
          begun = this.at();
          from = begun;
          since = lived;
        }
        Object.assign(hands.stick, { x: 0, y: -1 });
        hands.pushed = go === 'jog' ? 99 : 0.9;
        const p = this.at();
        far = Math.max(far, Math.hypot(p[0] - begun[0], p[1] - begun[1]));
        if (lived - since > 1.2) {
          if (Math.hypot(p[0] - from[0], p[1] - from[1]) < 0.25) {
            tries++;
            hands.turn(-Math.PI / 2, 0, 1 / hands.speed);
          }
          from = p;
          since = lived;
        } // a wall: try another way
      }
      return t > seconds + 7 || (t > seconds && !(go !== 'stay' && tries && tries < 4 && far < 0.5)); // if it has not got away yet, all four ways are tried
    });
    Object.assign(hands.stick, { x: 0, y: 0 });
    hands.pushed = 0;
    if (this.stopped) {
      s.end?.();
      return row;
    }
    if (go !== 'stay' && tries > 3 && far < 0.5) fault('could not walk away in any direction');
    if (times.length) Object.assign(row, summary(times));
    if (times.length < 5) fault('hardly any frames were drawn');
    Object.assign(row, {
      work: r1(median(work)),
      drew: r1(median(drew)),
      slow: spikes.length,
      spikes: spikes.sort((a, b) => b.ms - a.ms).slice(0, 5),
      sharp: Math.round(stage.size.scale * 100),
      calls: stage.renderer.info.render.calls,
      ...this.more(),
    });
    // Every frame looked at for a second: a picture that goes black, or jumps and jumps back.
    const seen = [],
      { scale, ms } = stage.size;
    let k = 0;
    const until = performance.now() + 2500;
    await this.#frames(() => {
      if (this.away) {
        this.away = false;
        seen.length = 0;
      }
      hands.turn(-0.004, 0, 1 / hands.speed);
      if (k++ === 2) this.#print(n);
      seen.push(this.#glance());
      return seen.length > 50 || (k > 3 && performance.now() > until);
    });
    Object.assign(stage.size, { scale, ms }); // looking is slow, which is not the game's doing
    const diff = (a, b) => a.reduce((q, v, i) => q + Math.abs(v - b[i]), 0) / a.length,
      light = seen.map(a => a.reduce((p, q) => p + q, 0) / a.length),
      spread = a => {
        let lo = 255,
          hi = 0;
        for (const v of a) {
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
        }
        return hi - lo;
      };
    if (seen.length) {
      row.light = Math.round(median(light));
      if (Math.max(...light) < 1.2) fault('the picture is black');
      else if (seen.every(a => spread(a) < 2.5)) fault('the picture is all one shade');
    }
    if (!s.flash) {
      let hits = 0;
      for (let i = 1; i < seen.length - 1; i++) {
        const a = diff(seen[i - 1], seen[i]),
          b = diff(seen[i], seen[i + 1]),
          c = diff(seen[i - 1], seen[i + 1]);
        if (a > 14 && b > 14 && c < 0.4 * Math.min(a, b)) hits++;
      }
      if (hits) fault(`the picture flickered ${hits} time(s) in a second`);
    }
    if (this.stopped) {
      s.end?.();
      return row;
    }
    try {
      row.cost = bench.flat({}, 7);
    } catch (e) {
      fault(e.message);
    } // what a frame takes when nothing makes it wait
    try {
      s.end?.();
    } catch (e) {
      fault(e.message);
    }
    return row;
  }
  // A small picture of each stop on one sheet, for whoever reads the results.
  #print(n) {
    const v = this.stage.renderer.domElement,
      {
        sheet: q,
        cell: [w, h],
        across,
      } = this;
    try {
      q.drawImage(v, (n % across) * w, Math.floor(n / across) * h, w, h);
      q.fillStyle = '#fff';
      q.font = '13px sans-serif';
      q.fillText(String(n + 1), (n % across) * w + 5, Math.floor(n / across) * h + 16);
    } catch {
      /* the figures matter more */
    }
  }

  // ---------------------------------------------------------------- the whole of it
  async run() {
    if (this.on) return;
    this.on = true;
    this.stopped = this.away = false;
    const { shell, stage } = this,
      { hands } = shell,
      d = document.createElement('section'),
      line = document.createElement('p'),
      stop = document.createElement('button');
    shell.busy = true;
    shell.play();
    hands.stop();
    d.id = 'tour';
    line.setAttribute('role', 'status');
    stop.textContent = 'Stop';
    stop.className = 'quiet';
    stop.onclick = () => {
      this.stopped = true;
    };
    d.append(line, stop);
    document.body.append(d);
    document.body.classList.remove('play');
    line.textContent = 'Getting ready';
    const ready = shell.ready;
    shell.ready = false;
    const ears = new Ears(),
      back = this.keep(),
      hide = () => {
        this.away = true;
        if (document.hidden) this.left = (this.left ?? 0) + 1;
        else this.#awake();
      };
    this.left = 0;
    const lost = () => {
        this.dead = true;
        this.stopped = true;
      },
      view = stage.renderer.domElement;
    this.dead = false;
    document.addEventListener('visibilitychange', hide);
    view.addEventListener('webglcontextlost', lost);
    this.#awake();
    const real = stage.draw;
    stage.draw = (...a) => {
      const t = performance.now(),
        r = real.apply(stage, a);
      this.drew = (this.drew ?? 0) + performance.now() - t;
      return r;
    };
    const store = this.#store(),
      id = `${new Date().toISOString().replace(/[:.]/g, '-')}`,
      started = performance.now();
    const list = this.stops();
    const result = (this.last = {
      game: this.game,
      base: document.querySelector('meta[name=base]')?.content ?? '',
      when: new Date().toISOString(),
      device: {
        agent: navigator.userAgent,
        screen: `${innerWidth}x${innerHeight}`,
        dots: +devicePixelRatio.toFixed(2),
        cores: navigator.hardwareConcurrency ?? 0,
        card: this.#card(),
        frame: r1(await this.#pace()),
      },
      start: { ...stage.marks },
      of: list.length,
      doing: '',
      done: false,
      rows: [],
      faults: [],
    });
    const cw = innerWidth > innerHeight ? 230 : 130,
      ch = Math.round((cw * innerHeight) / innerWidth);
    this.across = innerWidth > innerHeight ? 6 : 10;
    this.cell = [cw, ch];
    this.sheet = Object.assign(document.createElement('canvas'), {
      width: cw * this.across,
      height: ch * Math.ceil((list.length + 1) / this.across),
    }).getContext('2d');
    if (list.length) list.push({ ...list[0], name: `${list[0].name}, again at the end`, again: true });
    try {
      for (const [n, s] of list.entries()) {
        if (this.stopped) break;
        const spent = (performance.now() - started) / 1000,
          left = Math.max(1, Math.round(((n ? spent / n : 9.5) * (list.length - n)) / 60));
        line.textContent = `${n + 1} of ${list.length}: ${s.cover ? 'a hidden place, covered so that it stays a secret' : s.name}. About ${left} minute${left > 1 ? 's' : ''} left.${this.wake ? '' : ' Touch the screen now and then so that it stays on.'}`;
        result.doing = s.name;
        this.#note({
          doing: s.cover ? 'a hidden place' : s.name,
          n: n + 1,
          of: list.length,
          when: result.when,
        });
        store.put(id, result);
        let row;
        try {
          row = await this.#visit(s, n);
        } catch (e) {
          row = {
            ...this.row,
            name: s.name,
            faults: [...(this.row?.faults ?? []), `it broke: ${e.message}`],
          };
          stage.hold = null;
        }
        row.faults.push(...ears.take());
        if (!this.stopped || row.fps) result.rows.push(row);
      }
      if (!this.stopped) this.#compare(result);
    } finally {
      stage.watch = stage.hold = null;
      delete stage.draw;
      document.removeEventListener('visibilitychange', hide);
      view.removeEventListener('webglcontextlost', lost);
      Object.assign(hands.stick, { x: 0, y: 0 });
      hands.pushed = 0;
      this.wake?.release?.().catch(() => {});
      this.wake = null;
      if (this.dead) result.faults.push(`the phone took the graphics away during "${result.doing}"`);
      if (this.left) result.faults.push(`the page was left, or the screen went off, ${this.left} time(s)`);
      result.stopped = this.stopped;
      result.done = !this.stopped;
      result.minutes = r1((performance.now() - started) / 60000);
      stage.hold = () => {};
      if (!this.dead)
        try {
          await back();
        } catch (e) {
          result.faults.push(`going back: ${e.message}`);
        }
      stage.hold = null;
      /* nothing moves while it is put back */ ears.end();
      shell.busy = false;
      shell.ready = ready;
      this.on = false;
      this.#note(null);
    }
    shell.pause();
    line.textContent = 'Sending the results';
    stop.hidden = true;
    const sent = await store.end(id, result, this.sheet.canvas);
    d.remove();
    await this.#tell(result, sent);
    return result;
  }
  // The same place first and last: slower means the phone is getting hot, more things kept means something is not let go.
  #compare(r) {
    const all = r.rows.filter(q => q.fps),
      beat = median(all.map(q => q.p50)),
      need = median(all.map(q => q.cost));
    if ((r.capped = beat > 30 && beat < 36 && need < 20))
      r.faults.push(
        `frames come 30 a second though one takes only ${need} ms: the phone is holding it back, as Low Power Mode does`,
      );
    const a = r.rows[0],
      b = r.rows.at(-1);
    if (!a?.fps || !b?.fps || r.rows.length < 3) return;
    if (b.fps < a.fps * 0.88 || b.cost > a.cost * 1.6 || b.sharp < a.sharp - 12)
      r.faults.push(
        `slower at the end than at the start in the same place (${a.fps} then ${b.fps} frames a second, a frame costs ${a.cost} then ${b.cost} ms, sharpness ${a.sharp}% then ${b.sharp}%): most likely heat`,
      );
  }
  #card() {
    try {
      const g = this.stage.renderer.getContext(),
        x = g.getExtension('WEBGL_debug_renderer_info');
      return x ? String(g.getParameter(x.UNMASKED_RENDERER_WEBGL)) : 'not told';
    } catch {
      return 'not told';
    }
  }
  async #pace() {
    const t = [];
    let skip = 6;
    await this.#frames(raw => {
      if (skip-- <= 0) t.push(raw);
      return t.length > 30;
    });
    return median(t);
  } // how long the phone leaves between frames when it can
  async #awake() {
    try {
      if (!document.hidden) this.wake = await navigator.wakeLock.request('screen');
    } catch {
      this.wake = null;
    }
  } // not every phone or app allows it
  // Where a published game can keep its results, so that Claude can read them. Elsewhere they are only shown.
  #store() {
    const db = (async () => {
      try {
        return (await Promise.race([window.claude?.use('db'), rest(60000)])) ?? null;
      } catch {
        return null;
      }
    })();
    let line = Promise.resolve(),
      busy = 0,
      good = false;
    const send = async (id, r) => {
      const D = await db;
      if (!D) return false;
      try {
        await post(D.doc(`runs/${id}`), JSON.parse(JSON.stringify(r)));
        return (good = true);
      } catch (e) {
        this.trouble = e.message ?? e.code;
        return false;
      }
    };
    return {
      put(id, r) {
        if (busy) return;
        busy++;
        line = line.then(() => send(id, r)).finally(() => busy--);
      }, // if the last one is still on its way, this one is left out
      end: async (id, r, sheet) => {
        await Promise.race([line, rest(12000)]);
        if (!(await Promise.race([db, rest(8000)]))) return false;
        try {
          const A = await Promise.race([window.claude.use('assets'), rest(8000)]);
          if (A) {
            const blob = await new Promise(f => sheet.toBlob(f, 'image/jpeg', 0.8));
            r.sheet = (await Promise.race([A.upload(blob), rest(25000)]))?.id ?? '';
          }
        } catch (e) {
          r.sheet = '';
          r.sheetTrouble = String(e.message ?? e.code);
        }
        return (await send(id, r)) || (await rest(1500), await send(id, r)) || (good && 'part');
      },
    };
  }
  // The results for the person who pressed the button: what was wrong, and which places were slow.
  async #tell(r, sent) {
    const d = document.createElement('section');
    d.id = 'bench';
    d.className = 'done';
    document.body.append(d);
    const el = (tag, text, to = d) => {
        const x = document.createElement(tag);
        x.textContent = text;
        to.append(x);
        return x;
      },
      hidden = new Set(
        this.stops()
          .filter(s => s.cover)
          .map(s => s.name),
      ),
      name = q => (hidden.has(q) ? 'A hidden place' : q);
    const rows = r.rows.filter(q => q.fps),
      slow = rows.filter(q => q.fps < (r.capped ? 27 : 53)),
      faults = r.rows.flatMap(q => q.faults.map(f => `${name(q.name)}: ${f}`)).concat(r.faults),
      jolts = rows.reduce((n, q) => n + q.slow, 0);
    el('h2', r.done ? 'The test is finished' : 'The test was stopped');
    el(
      'p',
      sent === true
        ? 'The results have been sent to Claude. There is nothing to copy.'
        : sent
          ? 'Most of the results have been sent to Claude. To be safe, copy them too.'
          : 'The results could not be sent from here. Tap Copy results and paste them to Claude.',
    );
    el(
      'p',
      rows.length
        ? `${rows.length} stops. ${Math.round(rows.reduce((n, q) => n + q.fps, 0) / rows.length)} frames a second on average. ${slow.length ? `Slow in ${slow.length}.` : 'None were slow.'} ${jolts} single slow frame${jolts === 1 ? '' : 's'}. ${faults.length ? `${faults.length} thing${faults.length > 1 ? 's' : ''} that may be wrong.` : 'No faults found.'}`
        : 'No stop was finished.',
    );
    if (faults.length) {
      const u = el('ul', '');
      for (const f of faults.slice(0, 20)) el('li', f, u);
    }
    const wrap = el('div', ''),
      tab = el('table', '', wrap);
    wrap.className = 'wide';
    const line = (c, tag) => {
      const tr = el('tr', '', tab);
      for (const x of c) el(tag, x, tr);
    };
    line(['Place', 'Frames a second', 'Slowest 1%', 'Longest', 'Sharpness'], 'th');
    for (const q of [...rows].sort((a, b) => a.fps - b.fps || b.max - a.max))
      line([name(q.name), q.fps, q.low, `${Math.round(q.max)} ms`, `${q.sharp}%`], 'td');
    const row = el('div', ''),
      copy = el('button', 'Copy results', row),
      close = el('button', 'Close', row);
    row.className = 'row';
    close.className = 'quiet';
    if (sent === true) copy.className = 'quiet';
    copy.onclick = async () => {
      const s = JSON.stringify(r);
      try {
        await navigator.clipboard.writeText(s);
      } catch {
        const t = el('textarea', '');
        t.value = s;
        t.select();
        document.execCommand('copy');
      }
      copy.textContent = 'Copied';
    };
    await new Promise(f => {
      close.onclick = () => {
        d.remove();
        f();
      };
    });
  }
}
