// The walker's hands: what is within reach, the thing being carried about before it is stood somewhere, and the sheet
// that asks what to do. It changes only the record of works; main.js makes the rooms follow.
import { piece, words } from './rooms.js';
import { floorAt } from 'base/blocks.js';
import { GOODS, CARRY, HOLDS, YIELDS, BUILD, FITTINGS, price } from './works.js';
const $ = id => document.getElementById(id),
  letter = i => String.fromCharCode(65 + i),
  el = (tag, text, cls) => {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  };
const OUT = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ],
  EYE = 1.64,
  REACH = 2.6,
  list = o =>
    Object.entries(o)
      .filter(([, n]) => n)
      .map(([k, n]) => `${n} ${GOODS[k]}`)
      .join(', ');

// The words of a sign, as large as they will go.
export function letterSign(
  text,
  c = Object.assign(document.createElement('canvas'), { width: 512, height: 192 }),
) {
  const g = c.getContext('2d');
  g.fillStyle = '#efe7d2';
  g.fillRect(0, 0, 512, 192);
  g.fillStyle = '#1a2523';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const w = text.trim().split(/\s+/);
  let best = null;
  for (let cut = 1; cut <= w.length; cut++) {
    const l = [w.slice(0, cut).join(' '), w.slice(cut).join(' ')].filter(Boolean);
    let s = l.length > 1 ? 84 : 120;
    g.font = `900 ${s}px Overpass, Arial, sans-serif`;
    s *= Math.min(1, 470 / Math.max(1, ...l.map(t => g.measureText(t).width)));
    if (!best || s > best.s) best = { s, l };
  }
  g.font = `900 ${best.s}px Overpass, Arial, sans-serif`;
  best.l.forEach((t, i) => g.fillText(t, 256, 100 + (i - (best.l.length - 1) / 2) * best.s * 1.02));
  return c;
}

export class Tend {
  // here(): the room the walker is in, as main.js keeps it. redo(id): a room was changed. door(): { i, to, d, far } when one is within reach.
  constructor({
    stage,
    st,
    works,
    here,
    redo,
    relink,
    door,
    chalk,
    marked,
    title,
    shell,
    sound,
    sleep,
    says,
  }) {
    Object.assign(this, {
      stage,
      st,
      works,
      here,
      redo,
      relink,
      door,
      chalk,
      marked,
      title,
      shell,
      sound,
      sleep,
      says,
    });
    this.aim = null;
    this.held = null;
    this.open = false;
    this.turned = 0;
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div id="hands"><button id="drop" hidden><kbd>X</kbd><span>Never mind</span></button><button id="build"><kbd>B</kbd><span>Build</span></button><button id="act" hidden><kbd>E</kbd><span></span><small></small></button></div>
<section id="ask" hidden aria-label="What to do"><div class="top"><h2></h2><button class="quiet" id="askshut">Close</button></div><p></p><label for="says" hidden>What it says<input id="says" maxlength="28" autocomplete="off" enterkeyhint="done"></label><ul></ul></section>`,
    );
    $('act').onclick = () => this.act();
    $('build').onclick = () => this.second();
    $('drop').onclick = () => this.drop();
    $('askshut').onclick = () => this.shut();
    $('says').onkeydown = e => {
      if (e.key === 'Enter') $('ask').querySelector('li button:not(:disabled)')?.click();
      else if (e.key === 'Escape') this.shut();
    };
    $('view').addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button === 0 && this.held && document.pointerLockElement) this.act();
    });
  }
  key(code) {
    if (this.open) {
      const n = /^(?:Digit|Numpad)(\d)$/.exec(code)?.[1];
      if (n) $('ask').querySelectorAll('li button')[n - 1]?.click();
      else if (['Escape', 'KeyB', 'KeyE', 'KeyX'].includes(code)) this.shut();
      return;
    }
    if (code === 'KeyE') this.act();
    else if (code === 'KeyB') this.second();
    else if (code === 'KeyR' && this.held) this.second();
    else if (code === 'KeyX') this.drop();
  }

  // ---- what is within reach: the thing or door most nearly looked at.
  look() {
    const c = this.here(),
      { st } = this;
    this.aim = null;
    if (!c?.cell || this.held) return this.#face();
    let best = 1e9;
    const cp = Math.cos(st.pitch),
      dir = [-Math.sin(st.yaw) * cp, Math.sin(st.pitch), -Math.cos(st.yaw) * cp],
      eye = [st.x, st.y + EYE, st.z];
    const score = p => {
      const v = p.map((x, i) => x - eye[i]),
        far = Math.hypot(...v),
        flat = Math.hypot(v[0], v[2]);
      if (flat > REACH) return 1e9;
      const a = Math.acos(Math.max(-1, Math.min(1, v.reduce((s, x, i) => s + x * dir[i], 0) / (far || 1))));
      return a > 0.62 && flat > 0.7 ? 1e9 : flat + a * 5;
    };
    c.built.items.forEach((it, i) => {
      if (it.gone || (!it.own && (c.rec.kind === 'landing' || (!YIELDS[it.k] && it.k !== 'carton')))) return;
      const t = Math.max(
          0,
          Math.min(
            3,
            it.lo.reduce((s, x, k) => s + ((x + it.hi[k]) / 2 - eye[k]) * dir[k], 0),
          ),
        ),
        p = eye.map((e, k) => Math.max(it.lo[k], Math.min(it.hi[k], e + dir[k] * t))),
        s = score(p);
      if (s < best) {
        best = s;
        this.aim = { it, i };
      }
    });
    const d = this.door();
    if (d) {
      const s = Math.min(score([d.d.x, d.d.y + 1.2, d.d.z]), d.far < 1.4 ? 6 : 1e9) - 0.3;
      if (s < best) this.aim = { door: d };
    }
    this.#face();
  }
  #face() {
    // what the buttons say
    const { aim, held, works } = this,
      act = $('act'),
      set = (t, s = '') => {
        act.children[1].textContent = t;
        act.children[2].textContent = s;
      };
    act.hidden = !aim && !held;
    $('drop').hidden = !held;
    $('build').children[0].textContent = held ? 'R' : 'B';
    $('build').children[1].textContent = held ? 'Turn it' : 'Build';
    $('build').hidden = !!held && !!BUILD[held.k].wall;
    act.disabled = !!held && !held.ok;
    if (held) return set(held.ok ? 'Put it here' : 'Not here');
    if (!aim) return;
    if (aim.door) {
      const { i, to } = aim.door,
        s = works.door(this.st.room, i, to);
      return set(
        `Door ${letter(i)}`,
        s.barred
          ? 'Barricaded'
          : s.locked
            ? 'Locked'
            : s.braced
              ? 'Braced'
              : to.restless
                ? 'Loose in its frame'
                : '',
      );
    }
    const { it } = aim;
    if (it.own) {
      const B = BUILD[it.k];
      return set(
        it.k === 'bed'
          ? 'Your bed'
          : it.k === 'crate'
            ? 'Your crate'
            : it.k === 'sign'
              ? 'Your sign'
              : `Pick up ${B.of}`,
        it.k === 'crate' ? `${works.stored(it.own)} of ${HOLDS}` : '',
      );
    }
    if (it.k === 'carton') return set('Look in the box');
    const [n, get] = YIELDS[it.k];
    set(`Take apart ${n}`, list(get));
  }
  act() {
    if (!this.shell.playing || this.open) return;
    if (this.held) return this.#stand();
    const { aim, works, st } = this;
    if (!aim) return;
    if (aim.door) return this.#door(aim.door);
    const { it, i } = aim;
    if (!it.own) {
      const get = works.take(st.room, i, it.k);
      if (!get)
        return this.shell.hint(`You can carry ${CARRY} pieces. Build a crate and leave some in it.`, 6);
      this.sound.work(it.k === 'carton' ? 'box' : 'apart');
      this.redo(st.room, { gone: i });
      this.shell.hint(
        `${it.k === 'carton' ? 'In the box: ' : ''}${list(get)}. You carry ${works.carried} of ${CARRY}.`,
        4,
      );
      return this.look();
    }
    if (it.k === 'crate') this.#crate(it.own);
    else if (it.k === 'bed')
      this.ask('Your bed', 'If you leave by the pause menu, this is where you come back to.', [
        [
          'Sleep until the doors move',
          'Only the loose ones do',
          () => {
            this.shut();
            this.sleep();
          },
        ],
        ['Pick it up', '', () => this.#pick(it.own)],
      ]);
    else if (it.k === 'sign')
      this.ask(
        'Your sign',
        '',
        [
          [
            'Write this on it',
            '',
            () => {
              const t = $('says').value.trim();
              if (!t) return;
              it.own.text = t;
              works.touch(st.room);
              this.redo(st.room, { sign: it.own });
              this.shut();
            },
          ],
          ['Pick it up', '', () => this.#pick(it.own)],
        ],
        it.own.text,
      );
    else this.#pick(it.own);
  }
  second() {
    if (!this.shell.playing || this.open) return;
    if (this.held) {
      this.turned = (this.turned + 1) % 4;
      this.carry();
      return;
    }
    this.#catalogue();
  }

  // ---- the sheet. rows: [what, a line about it, what it does or null when it can't be done].
  ask(title, line, rows, says) {
    this.open = true;
    this.shell.hands.stop();
    document.body.classList.add('asking');
    const s = $('ask'),
      ul = s.querySelector('ul');
    s.hidden = false;
    s.querySelector('h2').textContent = title;
    s.querySelector('p').textContent = line;
    s.querySelector('p').hidden = !line;
    ul.textContent = '';
    const i = $('says');
    i.parentNode.hidden = says === undefined;
    i.value = says ?? '';
    rows.forEach(([what, note, f], n) => {
      const li = el('li'),
        b = el('button');
      b.append(el('kbd', n + 1), el('b', what), el('span', note));
      b.disabled = !f;
      b.onclick = f;
      li.append(b);
      ul.append(li);
    });
    s.scrollTop = 0;
    if (says !== undefined) i.focus({ preventScroll: true });
    else if (!this.shell.hands.touch)
      ul.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  }
  shut() {
    if (!this.open) return;
    this.open = false;
    $('ask').hidden = true;
    document.activeElement?.blur();
    document.body.classList.remove('asking');
    if (this.shell.playing) this.shell.hands.start();
    this.look();
  }
  #catalogue() {
    const { works } = this;
    this.ask(
      'Build',
      works.carried
        ? `You carry ${list(works.pack)}.`
        : 'You carry nothing. Take furniture apart, and look in boxes.',
      Object.entries(BUILD).map(([k, b]) => [
        b.name,
        `${price(b.cost)}. ${b.why}`,
        works.can(b.cost)
          ? () =>
              k === 'sign'
                ? this.ask(
                    'Sign',
                    '',
                    [
                      [
                        'Find a wall for it',
                        '',
                        () => {
                          const t = $('says').value.trim();
                          if (t) this.#take({ k, text: t });
                        },
                      ],
                    ],
                    '',
                  )
                : this.#take({ k })
          : null,
      ]),
    );
  }
  #crate(t) {
    const { works } = this,
      s = works.stored(t),
      go = inward => () => {
        const n = works.stow(t, inward);
        if (n) this.sound.work('box');
        this.#crate(t);
      };
    this.ask(
      'Your crate',
      `${s ? `In it: ${list(t.store)}.` : 'It is empty.'} ${works.carried ? `You carry ${list(works.pack)}.` : 'You carry nothing.'}`,
      [
        ['Put everything in', '', works.carried && s < HOLDS ? go(true) : null],
        ['Take out what you can carry', '', s && works.carried < CARRY ? go(false) : null],
        ['Pick it up', s ? 'Empty it first' : '', s ? null : () => this.#pick(t)],
      ],
    );
  }
  #door({ i, to }) {
    const { works, st } = this,
      id = st.room,
      s = works.door(id, i, to),
      m = s.mine,
      c = FITTINGS,
      side = 'From the other side of it.',
      can = k => works.can(c[k]),
      then = (kind, f) => () => {
        f();
        this.sound.work(kind);
        this.redo(id, {});
        this.redo(to.room, {});
        this.relink();
        this.shut();
      },
      rows = [];
    const add = (k, what, note, no) =>
      rows.push([
        what,
        no || (can(k) ? `${price(c[k])}. ${note}` : `Needs ${price(c[k])}`),
        no || !can(k)
          ? null
          : then('hammer', () => (k === 'brace' ? works.brace(id, i, to) : works.fit(id, i, k))),
      ]);
    rows.push([
      ['Chalk an arrow by it', 'Chalk a cross by it', 'Chalk a circle by it', 'Rub the chalk out'][
        this.marked(id, i)
      ],
      '',
      () => {
        this.chalk(i);
        this.shut();
      },
    ]);
    if (!to.open) {
      if (m.wedge) rows.push(['Take the wedge out', '', then('apart', () => works.unfit(id, i, 'wedge'))]);
      else if (!s.wedged)
        add(
          'wedge',
          'Wedge it open',
          'Light and sound come through.',
          s.barred || s.locked ? 'It is shut fast' : to.restless ? 'Too loose in its frame to stay' : '',
        );
      if (m.lock) {
        rows.push([
          m.lock === 1 ? 'Unlock it' : 'Lock it',
          '',
          m.lock !== 1 && s.wedged
            ? null
            : then('latch', () => works.fit(id, i, 'lock', m.lock === 1 ? 2 : 1)),
        ]);
        rows.push([
          'Take the lock off',
          `Gives back ${price(c.lock)}`,
          then('apart', () => works.unfit(id, i, 'lock')),
        ]);
      } else if (s.theirs.lock)
        rows.push([
          s.theirs.lock === 1 ? 'Unlock it' : 'Lock it',
          side,
          then('latch', () => works.fit(to.room, to.door, 'lock', s.theirs.lock === 1 ? 2 : 1)),
        ]);
      else add('lock', 'Fit a lock', 'Only you have the key.', s.wedged ? 'It is wedged open' : '');
    }
    if (m.bar)
      rows.push([
        'Take the barricade down',
        `Gives back ${price(c.bar)}`,
        then('apart', () => works.unfit(id, i, 'bar')),
      ]);
    else if (s.theirs.bar)
      rows.push([
        'Break through the barricade',
        'It is on the other side. Half the wood is lost',
        then('apart', () => works.unfit(to.room, to.door, 'bar', 0.5)),
      ]);
    else
      add(
        'bar',
        'Barricade it',
        'Nothing comes through, and routes go round.',
        s.wedged ? 'It is wedged open' : '',
      );
    if (s.braced)
      rows.push([
        'Take the brace off',
        `Gives back ${price(c.brace)}`,
        then('apart', () => works.unbrace(id, i)),
      ]);
    else if (to.restless) add('brace', 'Brace the frame', 'It will always lead where it leads now.');
    const known = this.says(id, i);
    this.ask(
      `Door ${letter(i)}`,
      [
        known ? `Leads to ${known}.` : 'You have not been through it.',
        s.braced
          ? 'Braced: it cannot move.'
          : to.restless
            ? 'It sits loose in its frame. It will not always lead to the same place.'
            : '',
      ]
        .filter(Boolean)
        .join(' '),
      rows,
    );
  }

  // ---- carrying a thing about, and standing it somewhere
  #take(t) {
    if (this.held) this.#letGo();
    this.shut();
    const o = this.stage.mover(piece(t.k));
    o.shared = true;
    this.held = { ...t, o, ok: false };
    this.turned = 0;
    if (t.k === 'sign') {
      const p = (this.held.face = this.stage.mover(words(), letterSign(t.text)));
      p.shared = true;
    }
    this.carry();
    this.shell.hint(t.k === 'sign' ? 'Look at a wall.' : 'Look at where it should stand.', 4);
  }
  #pick(t) {
    const id = this.st.room;
    this.works.pick(id, t);
    this.sound.work('box');
    this.redo(id, { own: t });
    this.#take({ k: t.k, text: t.text });
  }
  #letGo() {
    const { held } = this;
    for (const o of [held.o, held.face])
      if (o) {
        o.removeFromParent();
        o.geometry.dispose();
        o.material.uniforms.tS.value?.dispose();
        o.material.dispose();
      }
    this.held = null;
  }
  drop() {
    if (!this.held || this.open) return;
    this.#letGo();
    this.look();
  }
  #stand() {
    const { held, works, st } = this;
    this.carry();
    if (!held.ok) return;
    const { x, y, z, q } = held.at,
      r = v => Math.round(v * 1000) / 1000,
      t = { k: held.k, x: r(x), y: r(y), z: r(z), q };
    if (held.text) t.text = held.text;
    if (!works.put(st.room, t, [st.x, st.y, st.z, st.yaw].map(r))) return;
    // What was carried stays as it is until the room has been lit again with the thing in it.
    this.held = null;
    $('hint').style.opacity = 0;
    for (const o of [held.o, held.face])
      if (o) {
        o.shared = false;
        o.own = t;
        for (const u of ['uFlat', 'uBack']) o.material.uniforms[u].value.set(...this.here().mean);
      }
    this.sound.work('hammer');
    this.redo(st.room, {});
    this.look();
  }
  // Where the thing in hand would go, and whether it can.
  carry() {
    const { held, st, stage } = this,
      c = this.here();
    if (!held || !c?.cell) return;
    const B = c.built,
      [w, d, h] = BUILD[held.k].size,
      was = held.ok;
    let at = null,
      ok = false;
    if (BUILD[held.k].wall) {
      at = this.#wall(B, w, h);
      ok = !!at?.ok;
      at ??= {
        x: st.x - Math.sin(st.yaw) * 1.4,
        y: st.y + 1.5,
        z: st.z - Math.cos(st.yaw) * 1.4,
        q: ((Math.round(st.yaw / (Math.PI / 2)) % 4) + 4) % 4,
      };
    } else {
      const q = (((Math.round(st.yaw / (Math.PI / 2)) + this.turned) % 4) + 4) % 4,
        [nx, nz] = OUT[q],
        far = Math.max(1, Math.min(3, st.pitch < -0.12 ? EYE / Math.tan(-st.pitch) : 2.4)),
        W = nx ? d : w,
        D = nx ? w : d,
        snap = v => Math.round(v * 20) / 20,
        near = 0.45 + Math.min(W, D) / 2;
      for (let s = Math.max(far, near); s >= near - 0.01; s -= 0.1) {
        const x = snap(st.x - Math.sin(st.yaw) * s),
          z = snap(st.z - Math.cos(st.yaw) * s),
          y = this.#free(c, x, z, W, D, h),
          p = { x: x - (nx * d) / 2, y: y ?? st.y, z: z - (nz * d) / 2, q };
        at ??= p;
        if (y !== null) {
          at = p;
          ok = true;
          break;
        }
      }
    }
    held.at = at;
    held.ok = ok;
    for (const o of [held.o, held.face]) {
      if (!o) continue;
      if (o.parent !== c.cell.scene) stage.put(c.cell, o);
      o.swing.makeRotationY((at.q * Math.PI) / 2).setPosition(at.x, at.y, at.z);
      const k = Math.max(0.25, ...c.mean);
      for (const u of ['uFlat', 'uBack'])
        o.material.uniforms[u].value.set(...(ok ? [0.7, 1.5, 1.0] : [1.8, 0.25, 0.15]).map(v => v * k));
    }
    if (was !== ok) this.#face();
  }
  // The floor under a rectangle, if a thing h high can stand there.
  #free(c, x, z, W, D, h) {
    const B = c.built,
      { st } = this,
      a = W / 2,
      b = D / 2;
    let y = null;
    for (const [i, j] of [
      [0, 0],
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const f = floorAt(B.solids, x + i * (a - 0.03), st.y + 0.05, z + j * (b - 0.03));
      if (y === null) y = f;
      if (Math.abs(f - y) > 0.02) return null;
    }
    if (Math.abs(y - st.y) > 0.5) return null;
    const lo = [x - a, y + 0.03, z - b],
      hi = [x + a, y + h, z + b],
      hits = (l, u, e) =>
        l[0] < hi[0] - e &&
        u[0] > lo[0] + e &&
        l[1] < hi[1] &&
        u[1] > lo[1] &&
        l[2] < hi[2] - e &&
        u[2] > lo[2] + e;
    if (Math.abs(st.x - x) < a + 0.38 && Math.abs(st.z - z) < b + 0.38) return null;
    if (
      B.solids.some(s => hits(s.lo, s.hi, 0.01)) ||
      B.items.some(i => !i.gone && hits(i.lo, i.hi, 0.01)) ||
      B.keep.some(
        ([p, r, f]) => Math.abs(f - y) < 2 && Math.abs(p - x) < a + 0.85 && Math.abs(r - z) < b + 0.85,
      )
    )
      return null;
    return y;
  }
  // The wall looked at, and whether a board w by h lies flat on it.
  #wall(B, w, h) {
    const { st } = this,
      cp = Math.cos(st.pitch),
      d = [-Math.sin(st.yaw) * cp, Math.sin(st.pitch), -Math.cos(st.yaw) * cp],
      e = [st.x, st.y + EYE, st.z],
      walls = B.solids.slice(B.shell);
    let best = 3.6,
      n = null;
    for (const s of walls) {
      let t0 = -1e9,
        t1 = 1e9,
        k = 0;
      for (let i = 0; i < 3; i++) {
        let a = (s.lo[i] - e[i]) / (d[i] || 1e-9),
          b = (s.hi[i] - e[i]) / (d[i] || 1e-9);
        if (a > b) [a, b] = [b, a];
        if (a > t0) {
          t0 = a;
          k = i;
        }
        t1 = Math.min(t1, b);
      }
      if (t0 < t1 && t0 > 0.2 && t0 < best) {
        best = t0;
        n = k === 1 ? null : k ? [0, -Math.sign(d[2])] : [-Math.sign(d[0]), 0];
      }
    }
    if (!n) return null;
    const p = e.map((v, i) => v + d[i] * best),
      y = Math.max(st.y + 1, Math.min(st.y + 2.1, p[1])),
      [nx, nz] = n,
      q = OUT.findIndex(o => o[0] === nx && o[1] === nz),
      inside = (l, x, y, z) =>
        l.some(s => x > s.lo[0] && x < s.hi[0] && y > s.lo[1] && y < s.hi[1] && z > s.lo[2] && z < s.hi[2]),
      mark = [p[0], y, p[2]];
    let ok = true;
    for (const a of [-1, 0, 1])
      for (const b of [-1, 1]) {
        const x = p[0] + (nz * a * w) / 2,
          z = p[2] + (nx * a * w) / 2,
          Y = y + (b * h) / 2;
        if (
          !inside(walls, x - nx * 0.05, Y, z - nz * 0.05) ||
          inside(B.solids, x + nx * 0.06, Y, z + nz * 0.06)
        )
          ok = false;
        for (const i of B.items)
          if (
            !i.gone &&
            x > i.lo[0] - 0.05 &&
            x < i.hi[0] + 0.05 &&
            Y > i.lo[1] - 0.05 &&
            Y < i.hi[1] + 0.05 &&
            z > i.lo[2] - 0.05 &&
            z < i.hi[2] + 0.05
          )
            ok = false;
      }
    return { x: mark[0], y, z: mark[2], q, ok };
  }
}
