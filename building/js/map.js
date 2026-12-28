// The map on the wall: every room walked so far, drawn to scale, on a sheet that can be pushed about.
import { SURE, SURE_WHY, placed } from './atlas.js';
import { BUILD } from './works.js';
const $ = id => document.getElementById(id),
  letter = i => String.fromCharCode(65 + i),
  el = (tag, text, cls) => {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  };
const INK = '#f1ead6',
  PAPER = '#12211f',
  FOLD = '#ff6a45';

export class MapSheet {
  // names(id): { kind, room, ward, theme, colour }. onWay(id | null): show the way to a room. far(id): metres apart by address.
  constructor(atlas, { names, onWay, onClose, far, you, works }) {
    Object.assign(this, {
      atlas,
      names,
      onWay,
      onClose,
      far,
      you,
      works,
      at: { x: 0, z: 0, s: 9 },
      open: false,
      chosen: null,
    });
    this.fingers = new Map();
    document.body.insertAdjacentHTML(
      'beforeend',
      `<section id="map" hidden aria-label="Map"><canvas id="sheet"></canvas><header><p id="tally"></p><div class="row small"><button class="quiet" id="find">Find me</button><button id="shut">Close map</button></div></header>
<aside id="card" hidden><div class="top"><h2 id="cname"></h2><button class="quiet" id="cshut" aria-label="Close this room">Close</button></div><p id="cinfo"></p><ul id="cdoors"></ul><label for="note">Your note<input id="note" maxlength="60" autocomplete="off" placeholder="What is worth remembering here"></label><div class="row small"><button id="cway"></button></div></aside></section>`,
    );
    const c = (this.canvas = $('sheet'));
    this.g = c.getContext('2d');
    $('shut').onclick = () => this.onClose();
    $('find').onclick = () => {
      this.centre();
      this.draw();
    };
    $('cshut').onclick = () => {
      this.chosen = null;
      this.show();
      this.draw();
    };
    $('cway').onclick = () => {
      this.onWay(this.way === this.chosen ? null : this.chosen);
      this.show();
      this.draw();
      if (this.way !== null) this.onClose();
    };
    $('note').oninput = e => {
      const r = this.atlas.rooms.get(this.chosen);
      if (r) {
        r.note = e.target.value;
        this.draw();
      }
    };
    $('note').onkeydown = e => {
      if (e.key === 'Enter') e.target.blur();
    };
    c.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        this.zoom(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
        this.draw();
      },
      { passive: false },
    );
    c.addEventListener('pointerdown', e => {
      c.setPointerCapture(e.pointerId);
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.moved = this.fingers.size > 1 ? 99 : 0;
      const id = this.pick(e.clientX, e.clientY);
      this.drag = this.fingers.size === 1 && id !== null && id === this.chosen ? id : null;
    });
    c.addEventListener('pointermove', e => {
      const f = this.fingers.get(e.pointerId);
      if (!f) return;
      const dx = e.clientX - f.x,
        dy = e.clientY - f.y,
        all = [...this.fingers.values()];
      this.moved += Math.abs(dx) + Math.abs(dy);
      if (all.length === 2) {
        const o = all.find(q => q !== f),
          a = Math.hypot(f.x - o.x, f.y - o.y),
          b = Math.hypot(e.clientX - o.x, e.clientY - o.y);
        this.at.x -= dx / 2 / this.at.s;
        this.at.z -= dy / 2 / this.at.s;
        this.zoom(b / Math.max(20, a), (e.clientX + o.x) / 2, (e.clientY + o.y) / 2);
      } else if (this.drag !== null && this.moved > 6) {
        const r = this.atlas.rooms.get(this.drag).at;
        r.x += dx / this.at.s;
        r.z += dy / this.at.s;
        r.off = true;
      } else if (this.drag === null) {
        this.at.x -= dx / this.at.s;
        this.at.z -= dy / this.at.s;
      }
      f.x = e.clientX;
      f.y = e.clientY;
      this.draw();
    });
    const up = e => {
      if (!this.fingers.delete(e.pointerId)) return;
      if (e.type === 'pointerup' && this.moved < 8 && !this.fingers.size) {
        this.chosen = this.pick(e.clientX, e.clientY);
        this.show();
        this.draw();
      }
      this.drag = null;
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    addEventListener('resize', () => this.open && this.draw());
  }
  centre() {
    const y = this.you(),
      [x, z] = placed(this.atlas.rooms.get(this.atlas.here).at, y.x, y.z);
    this.at.x = x;
    this.at.z = z;
    this.at.s = Math.max(this.at.s, 5);
  }
  toggle(on) {
    this.open = on;
    $('map').hidden = !on;
    document.body.classList.toggle('mapping', on);
    if (!on) {
      document.activeElement?.blur();
      return;
    }
    this.chosen = null;
    this.centre();
    this.show();
    this.draw();
  }
  zoom(k, x, y) {
    const a = this.at,
      s = Math.max(0.6, Math.min(40, a.s * k)),
      [w, h] = [innerWidth / 2, innerHeight / 2];
    a.x += (x - w) / a.s - (x - w) / s;
    a.z += (y - h) / a.s - (y - h) / s;
    a.s = s;
  }
  xy(p) {
    return [
      (p[0] - this.at.x) * this.at.s + innerWidth / 2,
      (p[1] - this.at.z) * this.at.s + innerHeight / 2,
    ];
  }
  pick(x, y) {
    const p = [(x - innerWidth / 2) / this.at.s + this.at.x, (y - innerHeight / 2) / this.at.s + this.at.z],
      pad = Math.max(0, 11 / this.at.s - 1);
    for (const [id, r] of [...this.atlas.rooms].reverse()) {
      const b = this.atlas.box(id, r.at);
      if (p[0] > b[0] - pad && p[0] < b[1] + pad && p[1] > b[2] - pad && p[1] < b[3] + pad) return id;
    }
    return null;
  }
  door(id, i) {
    const d = this.atlas.plan(id).doors[i],
      r = this.atlas.rooms.get(id).at,
      p = placed(r, d.x, d.z),
      q = (d.q + r.q) % 4,
      n = [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
      ][q];
    return { p, n };
  }
  title(id) {
    return this.names(id).title;
  }
  changed() {
    if (this.open) {
      this.show();
      this.draw();
    }
  }
  // What people built in a room, and what is written on its walls.
  made(id) {
    const put = this.works.at(id)?.put ?? [],
      n = {};
    for (const t of put) if (t.k !== 'sign') n[t.k] = (n[t.k] ?? 0) + 1;
    const store = put.reduce((s, t) => s + (t.store ? this.works.stored(t) : 0), 0),
      l = Object.entries(n).map(([k, m]) =>
        m === 1 ? `a ${k}` : `${m} ${k === 'bench' ? 'benches' : k + 's'}`,
      );
    return {
      signs: put.filter(t => t.text).map(t => t.text),
      has: n,
      said: l.length ? `Built here: ${l.join(', ')}${store ? `, with ${store} pieces kept` : ''}.` : '',
    };
  }
  // How a known doorway has been fitted, from both its sides.
  fitted(id, i) {
    const L = this.atlas.link(id, i),
      a = this.works.side(id, i),
      b = L?.to ? this.works.side(...L.to) : {};
    return {
      bar: a.bar || b.bar,
      lock: a.lock === 1 || b.lock === 1,
      wedge: a.wedge || b.wedge,
      brace: this.works.held.has(`${id}:${i}`),
    };
  }

  show() {
    const { atlas: A } = this,
      t = A.counts();
    $('tally').textContent =
      `${t.rooms} ${t.rooms === 1 ? 'room' : 'rooms'}, ${t.walked} of ${t.doors} doors walked` +
      (t.folds ? `, ${t.folds} ${t.folds === 1 ? 'place' : 'places'} that cannot be` : '');
    const id = this.chosen,
      card = $('card');
    card.hidden = id === null;
    if (id === null) return;
    const n = this.names(id),
      r = A.rooms.get(id),
      here = id === A.here,
      way = A.route(A.here, id),
      km = this.far(id),
      L = [];
    $('cname').textContent = this.title(id);
    L.push(`${n.ward}, ${n.theme}.`);
    if (here) L.push('You are here.');
    else
      L.push(
        way
          ? `${way.length} ${way.length === 1 ? 'door' : 'doors'} away by the ways you know.`
          : 'No way there that you know of now.',
      );
    if (!here)
      L.push(
        km < 1
          ? 'By its number it is in this ward.'
          : km < 1000
            ? `By its number it is ${Math.round(km)} metres off.`
            : `By its number it is ${Math.round(km / 1000).toLocaleString('en')} km off.`,
      );
    const M = this.made(id);
    if (M.signs.length)
      L.push(
        `The ${M.signs.length > 1 ? 'signs say' : 'sign says'} ${M.signs.map(t => `“${t}”`).join(', ')}.`,
      );
    if (M.said) L.push(M.said);
    $('cinfo').textContent = L.join(' ');
    const ul = $('cdoors');
    ul.textContent = '';
    A.plan(id).doors.forEach((_, i) => {
      const l = A.link(id, i),
        li = el('li'),
        b = el('b', letter(i));
      li.append(b);
      if (!l) li.append(el('span', 'Not seen yet', 'dim'));
      else if (!l.to)
        li.append(el('span', l.lost ? 'No longer leads where it did' : 'Seen, not walked', 'dim'));
      else {
        const go = el('button', this.title(l.to[0]), 'link');
        go.onclick = () => {
          this.chosen = l.to[0];
          const c = A.rooms.get(this.chosen).at;
          Object.assign(this.at, { x: c.x, z: c.z });
          this.show();
          this.draw();
        };
        li.append(
          go,
          el('span', SURE[l.sure] + (l.fold ? ', and it cannot be' : ''), l.fold ? 'fold' : 'dim'),
        );
        li.title = SURE_WHY[l.sure];
      }
      const F = this.fitted(id, i),
        f = [F.bar && 'Barricaded', F.lock && 'Locked', F.wedge && 'Wedged open', F.brace && 'Braced'].filter(
          Boolean,
        );
      if (f.length) li.append(el('span', f.join(', '), 'done'));
      if (l?.was?.length)
        li.append(el('span', `Used to lead to ${this.title(l.was[l.was.length - 1])}`, 'fold'));
      ul.append(li);
    });
    $('note').value = r.note ?? '';
    $('cway').hidden = here || !way;
    $('cway').textContent = this.way === id ? 'Stop showing the way' : 'Show me the way';
  }
  draw() {
    const { canvas: c, g, atlas: A, at } = this,
      px = Math.min(devicePixelRatio || 1, 2),
      W = innerWidth,
      H = innerHeight;
    if (c.width !== Math.round(W * px) || c.height !== Math.round(H * px)) {
      c.width = W * px;
      c.height = H * px;
    }
    g.setTransform(px, 0, 0, px, 0, 0);
    g.fillStyle = PAPER;
    g.fillRect(0, 0, W, H);
    const s = at.s,
      step = s > 4 ? 5 : 25;
    g.strokeStyle = '#ffffff0b';
    g.lineWidth = 1;
    g.beginPath();
    for (let x = Math.floor((at.x - W / 2 / s) / step) * step; x < at.x + W / 2 / s; x += step) {
      const q = Math.round((x - at.x) * s + W / 2) + 0.5;
      g.moveTo(q, 0);
      g.lineTo(q, H);
    }
    for (let z = Math.floor((at.z - H / 2 / s) / step) * step; z < at.z + H / 2 / s; z += step) {
      const q = Math.round((z - at.z) * s + H / 2) + 0.5;
      g.moveTo(0, q);
      g.lineTo(W, q);
    }
    g.stroke();
    const on = new Set(),
      way = this.way !== null && this.way !== undefined ? (A.route(A.here, this.way) ?? []) : [];
    for (const w of way) on.add(A.key(w.room, w.door));
    for (const [id, r] of A.rooms) {
      // floors
      const P = A.plan(id),
        n = this.names(id),
        T = (x, z) => this.xy(placed(r.at, x, z));
      g.fillStyle = n.colour;
      g.globalAlpha = id === this.chosen ? 1 : id === A.here ? 0.95 : 0.62;
      for (const q of P.rects) {
        const a = T(q[0], q[2]),
          b = T(q[1], q[3]);
        g.fillRect(
          Math.min(a[0], b[0]) - 0.3,
          Math.min(a[1], b[1]) - 0.3,
          Math.abs(a[0] - b[0]) + 0.6,
          Math.abs(a[1] - b[1]) + 0.6,
        );
      }
      g.globalAlpha = 1;
      g.strokeStyle = id === this.chosen ? '#fff' : INK;
      g.lineWidth = Math.max(1, Math.min(3.5, s * 0.22));
      g.lineCap = 'square';
      g.beginPath();
      for (const e of P.edges) {
        const a = T(e[0], e[1]),
          b = T(e[2], e[3]);
        g.moveTo(...a);
        g.lineTo(...b);
      }
      g.stroke();
    }
    const ink = (p, w, f) => {
        g.lineWidth = w;
        g.beginPath();
        f(p);
        g.stroke();
      },
      R0 = Math.max(3, Math.min(9, s * 0.42)); // what was built, small, where it stands
    if (s > 2.5)
      for (const id of A.rooms.keys())
        for (const t of this.works.at(id)?.put ?? []) {
          const p = this.xy(placed(A.rooms.get(id).at, t.x, t.z));
          g.strokeStyle = g.fillStyle = '#ffb48f';
          g.lineCap = 'round';
          if (t.k === 'lamp') {
            g.beginPath();
            g.arc(...p, R0 * 0.55, 0, 7);
            g.fill();
            ink(p, 1.5, ([x, y]) => {
              for (let a = 0; a < 6.2; a += 1.047) {
                g.moveTo(x + Math.cos(a) * R0 * 0.9, y + Math.sin(a) * R0 * 0.9);
                g.lineTo(x + Math.cos(a) * R0 * 1.4, y + Math.sin(a) * R0 * 1.4);
              }
            });
          } else if (t.k === 'sign') g.fillRect(p[0] - R0, p[1] - 1.5, R0 * 2, 3);
          else {
            const [w, d] = BUILD[t.k].size,
              q = (t.q + A.rooms.get(id).at.q) % 4,
              [a, b] = q % 2 ? [d, w] : [w, d],
              o = [
                [0, 1],
                [1, 0],
                [0, -1],
                [-1, 0],
              ][q];
            g.lineWidth = 1.6;
            g.strokeRect(
              p[0] + ((o[0] * d) / 2) * s - (a * s) / 2,
              p[1] + ((o[1] * d) / 2) * s - (b * s) / 2,
              a * s,
              b * s,
            );
            if (t.k === 'bed')
              g.fillRect(p[0] + o[0] * 0.3 * s - 0.3 * s, p[1] + o[1] * 0.3 * s - 0.2 * s, 0.6 * s, 0.4 * s);
          }
        }
    const done = new Set(),
      folds = [];
    for (const [k, l] of A.links) {
      // doorways, and lines between those that do not meet
      const [id, i] = k.split(':').map(Number);
      if (!A.rooms.has(id)) continue;
      const { p, n } = this.door(id, i),
        a = this.xy(p),
        t = Math.max(3, 1.5 * s);
      g.lineCap = 'butt';
      g.strokeStyle = l.to ? this.names(id).colour : '#f7c65b';
      g.lineWidth = Math.max(2, 0.36 * s);
      g.beginPath();
      g.moveTo(a[0] - (n[1] * t) / 2 - n[0] * s * 0.15, a[1] - (n[0] * t) / 2 - n[1] * s * 0.15);
      g.lineTo(a[0] + (n[1] * t) / 2 - n[0] * s * 0.15, a[1] + (n[0] * t) / 2 - n[1] * s * 0.15);
      g.stroke();
      const F = this.fitted(id, i),
        X = (d, e) => [a[0] + n[1] * d + n[0] * e, a[1] + n[0] * d + n[1] * e],
        from = -s * 0.15;
      g.strokeStyle = FOLD;
      if (F.bar)
        ink(a, Math.max(2.5, 0.22 * s), () => {
          g.moveTo(...X(-t * 0.6, from - t * 0.35));
          g.lineTo(...X(t * 0.6, from + t * 0.35));
          g.moveTo(...X(-t * 0.6, from + t * 0.35));
          g.lineTo(...X(t * 0.6, from - t * 0.35));
        });
      else if (F.lock) {
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(...X(0, from), Math.max(2.5, 0.28 * s), 0, 7);
        g.fill();
      }
      if (F.brace) {
        g.strokeStyle = '#fff';
        ink(a, Math.max(2, 0.14 * s), () => {
          for (const k of [-1, 1]) {
            g.moveTo(...X(k * t * 0.62, from - 0.3 * s));
            g.lineTo(...X(k * t * 0.62, from + 0.3 * s));
          }
        });
      }
      if (!l.to && s > 3) {
        g.fillStyle = '#f7c65b';
        g.beginPath();
        g.moveTo(a[0] + n[0] * s * 0.9, a[1] + n[1] * s * 0.9);
        g.lineTo(a[0] + n[1] * s * 0.5 + n[0] * s * 0.2, a[1] + n[0] * s * 0.5 + n[1] * s * 0.2);
        g.lineTo(a[0] - n[1] * s * 0.5 + n[0] * s * 0.2, a[1] - n[0] * s * 0.5 + n[1] * s * 0.2);
        g.fill();
      }
      if (l.to && !done.has(k) && !A.meets(id, i)) {
        done.add(A.key(...l.to));
        folds.push([a, n, l, this.door(...l.to), on.has(k) || on.has(A.key(...l.to))]);
      }
    }
    for (const [a, n, l, D, lit] of folds) {
      const b = this.xy(D.p),
        d = Math.max(18, Math.min(160, Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.35));
      g.setLineDash(l.sure < 2 ? [7, 6] : []);
      g.strokeStyle = lit ? '#fff' : FOLD;
      g.lineWidth = lit ? 4 : l.sure > 2 ? 3 : 1.8;
      g.beginPath();
      g.moveTo(...a);
      g.bezierCurveTo(a[0] + n[0] * d, a[1] + n[1] * d, b[0] + D.n[0] * d, b[1] + D.n[1] * d, ...b);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = lit ? '#fff' : FOLD;
      for (const q of [a, b]) {
        g.beginPath();
        g.arc(q[0], q[1], 3.5, 0, 7);
        g.fill();
      }
    }
    if (way.length) {
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.setLineDash([2, 6]);
      g.lineCap = 'round';
      let p = this.xy(placed(A.rooms.get(A.here).at, this.you().x, this.you().z));
      for (const w of way) {
        const a = this.xy(this.door(w.room, w.door).p),
          t = A.link(w.room, w.door).to;
        g.beginPath();
        g.moveTo(...p);
        g.lineTo(...a);
        g.stroke();
        p = this.xy(this.door(...t).p);
      }
      const e = A.box(this.way, A.rooms.get(this.way).at);
      g.beginPath();
      g.moveTo(...p);
      g.lineTo(...this.xy([(e[0] + e[1]) / 2, (e[2] + e[3]) / 2]));
      g.stroke();
      g.setLineDash([]);
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const [id, r] of A.rooms) {
      const b = A.box(id, r.at),
        p = this.xy([(b[0] + b[1]) / 2, (b[2] + b[3]) / 2]),
        n = this.names(id),
        wide = (b[1] - b[0]) * s;
      if (wide < 22 && id !== this.chosen) continue;
      g.fillStyle = INK;
      const size = Math.max(12, Math.min(18, s * 1.5));
      g.font = `700 ${size}px Overpass, sans-serif`;
      g.strokeStyle = '#12211fd0';
      g.lineWidth = 4;
      g.lineJoin = 'round';
      const say = (t, y) => {
        g.strokeText(t, p[0], y);
        g.fillText(t, p[0], y);
      };
      const big = wide > 88;
      const sign = this.made(id).signs[0];
      say(sign ? (big ? sign : sign.slice(0, 10)) : big ? n.kind : n.room, p[1] - (big ? size * 0.5 : 0));
      if (big) {
        g.font = `400 ${size * 0.85}px Overpass, sans-serif`;
        say(r.note || `${n.room}`, p[1] + size * 0.6);
      } else if (r.note && s > 2) {
        g.font = `400 13px Overpass, sans-serif`;
        say(r.note.slice(0, 22), p[1] + size);
      }
    }
    if (s > 11)
      for (const [k] of A.links) {
        const [id, i] = k.split(':').map(Number);
        if (!A.rooms.has(id)) continue;
        const { p, n } = this.door(id, i),
          a = this.xy(p);
        g.font = '700 13px Overpass, sans-serif';
        g.fillStyle = INK;
        g.fillText(letter(i), a[0] - n[0] * s * 0.75, a[1] - n[1] * s * 0.75);
      }
    const y = this.you(),
      R = A.rooms.get(A.here).at,
      p = this.xy(placed(R, y.x, y.z)),
      a = -(y.yaw + (R.q * Math.PI) / 2);
    g.save();
    g.translate(...p);
    g.rotate(a);
    g.fillStyle = '#fff';
    g.strokeStyle = PAPER;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, -12);
    g.lineTo(8, 9);
    g.lineTo(0, 5);
    g.lineTo(-8, 9);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }
}
