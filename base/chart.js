// A map of the land that can be dragged and zoomed, however far the land goes. It is painted from the same rule the ground is made by, a
// few tiles at a time, so nothing has to be drawn beforehand and it is never wrong. Open it with shell.aside(chart.el).
const TILE = 128,
  KEEP = 420,
  $ = (tag, more = {}) => Object.assign(document.createElement(tag), more);
export const far = m =>
  m < 950
    ? `${Math.round(m / 10) * 10} m`
    : m < 9950
      ? `${(m / 1000).toFixed(1)} km`
      : `${Math.round(m / 1000).toLocaleString('en')} km`;
export const long = (m, pace = 2.1) => {
  const t = m / pace / 60;
  return t < 1.5
    ? 'a minute'
    : t < 55
      ? `${Math.round(t)} minutes`
      : t < 600
        ? `${Math.floor(Math.round(t / 10) / 6)} h ${(Math.round(t / 10) % 6) * 10 || ''}`.trim()
        : `${Math.round(t / 60).toLocaleString('en')} hours`;
};
export class Chart {
  // paint(x, z, m, rgb): puts the colour of a place into rgb and returns how high it is there; m is how many metres a dot covers.
  // things(box, m): what is drawn over it, { lines: [{ way: [[x, z]..], use, m: seen when a dot is at most this many metres, colour }],
  //   places: [{ x, z, name, note, mark: 'town' | 'ruin' | 'wonder' | 'land', colour, dot, m: name seen up to, bare: a name without a mark }], more: true while there is more to come }.
  // me(): { x, z, yaw }. about(x, z): a name for open country. acts: [[words, f(place)]], buttons for a place that was tapped.
  // first: { x, z, wide }, what is shown when it is opened. key: [[colour, words]]. onShut(): called by its Close button.
  constructor({
    paint,
    things,
    me,
    about = () => 'Open country',
    acts = [],
    first,
    key = [],
    onShut,
    most = 700,
  }) {
    Object.assign(this, {
      paint,
      things,
      me,
      about,
      first,
      most,
      tiles: new Map(),
      at: { x: first.x, z: first.z },
      s: 0,
      picked: null,
      count: 0,
    });
    const el = (this.el = $('section', { id: 'chart', hidden: true }));
    el.append(
      (this.c = $('canvas')),
      (this.told = $('p', { id: 'chart-told' })),
      (this.keys = $('div', { id: 'chart-key' })),
    );
    this.g = this.c.getContext('2d');
    for (const [c, w] of key) {
      const e = $('span', { textContent: w });
      e.style.setProperty('--c', c);
      this.keys.append(e);
    }
    const tools = $('div', { id: 'chart-tools' }),
      b = (words, name, f, to = tools) => {
        const e = $('button', { textContent: words, onclick: f, className: 'quiet' });
        e.setAttribute('aria-label', name);
        to.append(e);
        return e;
      };
    b('+', 'Closer', () => this.zoom(0.5));
    b('−', 'Further', () => this.zoom(2));
    b('Me', 'Where I am', () => {
      const p = me();
      this.look(p.x, p.z, Math.min(this.s, 12));
    });
    b('All', 'All of it', () => this.whole());
    el.append(tools);
    const shut = b('Close', 'Close the map', () => onShut(), el);
    shut.id = 'chart-shut';
    shut.className = '';
    this.card = $('div', { id: 'chart-card', hidden: true });
    this.card.append((this.name = $('h2')), (this.note = $('p')));
    const row = $('div', { className: 'row small' });
    for (const [w, f] of acts) {
      const e = b(w, w, () => f(this.picked), row);
      if (row.children.length < 2) e.className = '';
    }
    this.card.append(row);
    el.append(this.card);
    document.body.append(el);
    this.#hands(onShut);
    this.goal = null;
  }
  get dpr() {
    return Math.min(devicePixelRatio || 1, 2);
  }
  whole() {
    const { x, z, wide } = this.first;
    this.look(x, z, wide / Math.min(innerWidth, innerHeight));
  }
  look(x, z, s) {
    this.goal = { x, z, s: this.#fits(s) };
    if (this.el.hidden || !this.s) {
      Object.assign(this.at, { x, z });
      this.s = this.goal.s;
      this.goal = null;
    }
  }
  zoom(k, X = innerWidth / 2, Y = innerHeight / 2) {
    const from = this.goal ?? { ...this.at, s: this.s },
      s = this.#fits(from.s * k),
      dx = X - innerWidth / 2,
      dz = Y - innerHeight / 2;
    this.goal = { x: from.x + dx * (from.s - s), z: from.z + dz * (from.s - s), s };
  }
  #fits(s) {
    return Math.max(0.7, Math.min(this.most, s));
  }
  start() {
    if (!this.s) this.whole();
    this.goal = null;
    this.running = true;
    this.dirty = true;
    this.pick(null);
    const loop = () => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      this.frame();
    };
    requestAnimationFrame(loop);
  }
  stop() {
    this.running = false;
  }

  // ---------------------------------------------------------------- fingers, mouse, wheel
  #hands(onShut) {
    const { c } = this,
      down = new Map();
    let moved = 0,
      gap = 0,
      mid = null,
      last = 0;
    const spread = () => {
      const [a, b] = [...down.values()];
      return [Math.hypot(a[0] - b[0], a[1] - b[1]), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    };
    c.addEventListener('pointerdown', e => {
      c.setPointerCapture(e.pointerId);
      if (!down.size) moved = 0;
      down.set(e.pointerId, [e.clientX, e.clientY]);
      this.goal = null;
      if (down.size === 2) {
        [gap, ...mid] = spread();
        moved = 99;
      }
    });
    c.addEventListener('pointermove', e => {
      const p = down.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p[0],
        dy = e.clientY - p[1];
      p[0] = e.clientX;
      p[1] = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (down.size === 1) {
        if (moved > 6) {
          this.at.x -= dx * this.s;
          this.at.z -= dy * this.s;
        }
      } else if (down.size === 2) {
        const [d, x, y] = spread(),
          s = this.#fits((this.s * gap) / Math.max(d, 1)),
          W = innerWidth / 2,
          H = innerHeight / 2;
        this.at.x += (mid[0] - W) * this.s - (x - W) * s;
        this.at.z += (mid[1] - H) * this.s - (y - H) * s;
        this.s = s;
        gap = d;
        mid = [x, y];
      }
      this.dirty = true;
    });
    const up = (e, tap) => {
      if (!down.delete(e.pointerId)) return;
      if (down.size || !tap || moved > 6) return;
      const t = performance.now();
      if (t - last < 300) {
        this.zoom(0.4, e.clientX, e.clientY);
        last = 0;
        return;
      }
      last = t;
      this.#tap(e.clientX, e.clientY);
    };
    c.addEventListener('pointerup', e => up(e, true));
    c.addEventListener('pointercancel', e => up(e, false));
    c.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        this.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.006), e.clientX, e.clientY);
      },
      { passive: false },
    );
    for (const t of ['touchstart', 'touchmove', 'contextmenu', 'gesturestart'])
      c.addEventListener(t, e => e.preventDefault(), { passive: false });
    addEventListener(
      'keydown',
      e => {
        if (this.running && (e.code === 'Escape' || e.code === 'KeyM')) {
          e.stopImmediatePropagation();
          onShut();
        }
      },
      true,
    );
  }
  #tap(X, Y) {
    const x = this.at.x + (X - innerWidth / 2) * this.s,
      z = this.at.z + (Y - innerHeight / 2) * this.s;
    let best = null,
      d = 26 * this.s;
    for (const p of this.shown ?? []) {
      const e = Math.hypot(p.x - x, p.z - z) + (p.mark === 'ruin' ? 6 * this.s : 0);
      if (e < d) {
        d = e;
        best = p;
      }
    }
    this.pick(best ?? (this.picked && !this.card.hidden ? null : { x, z, name: this.about(x, z), note: '' }));
  }
  pick(p) {
    this.picked = p;
    this.card.hidden = !p;
    this.dirty = true;
    if (!p) return;
    const m = this.me(),
      d = Math.hypot(p.x - m.x, p.z - m.z);
    this.name.textContent = p.name;
    this.note.textContent = `${p.note ? p.note + '. ' : ''}${d < 40 ? 'You are here.' : `${far(d)} from you: ${long(d)} on foot.`}`;
  }

  // ---------------------------------------------------------------- the land itself
  // A tile is painted a row at a time, light from the north-west, and shown when it is whole.
  *#tile(k, i, j) {
    const m = 2 ** k,
      x0 = i * TILE * m,
      z0 = j * TILE * m,
      c = $('canvas', { width: TILE, height: TILE }),
      g = c.getContext('2d'),
      im = g.createImageData(TILE, TILE),
      d = im.data,
      rgb = [0, 0, 0],
      steep = 0.9 / m ** 0.86;
    let above = new Float32Array(TILE),
      row = new Float32Array(TILE);
    for (let q = 0; q < TILE; q++) above[q] = this.paint(x0 + q * m, z0 - m, m, rgb);
    for (let r = 0; r < TILE; r++) {
      let left = this.paint(x0 - m, z0 + r * m, m, rgb);
      for (let q = 0; q < TILE; q++) {
        const h = (row[q] = this.paint(x0 + q * m, z0 + r * m, m, rgb)),
          a = (h - above[q] + h - left) * steep,
          l = rgb.flat ? 1 : 1 + (0.42 * a) / Math.sqrt(1 + a * a),
          o = (r * TILE + q) * 4;
        left = h;
        d[o] = rgb[0] * l;
        d[o + 1] = rgb[1] * l;
        d[o + 2] = rgb[2] * l;
        d[o + 3] = 255;
      }
      [above, row] = [row, above];
      if (r % 4 === 3) yield;
    }
    g.putImageData(im, 0, 0);
    return c;
  }
  #work(ms) {
    const t = performance.now(),
      { s, at, tiles } = this,
      W = innerWidth,
      H = innerHeight,
      k = Math.max(0, Math.floor(Math.log2(s) + 0.3)),
      key = (k, i, j) => k + ':' + i + ':' + j;
    while (performance.now() - t < ms) {
      if (!this.job) {
        let best = null,
          d = 1e18;
        for (const q of [k + 3, k]) {
          const S = TILE * 2 ** q;
          for (let i = Math.floor((at.x - (W / 2) * s) / S); i <= (at.x + (W / 2) * s) / S; i++)
            for (let j = Math.floor((at.z - (H / 2) * s) / S); j <= (at.z + (H / 2) * s) / S; j++) {
              if (tiles.has(key(q, i, j))) continue;
              const e = Math.hypot((i + 0.5) * S - at.x, (j + 0.5) * S - at.z);
              if (e < d) {
                d = e;
                best = [q, i, j];
              }
            }
          if (best) break;
        }
        if (!best) {
          this.done = true;
          return;
        }
        this.done = false;
        this.job = { id: best, run: this.#tile(...best) };
      }
      const r = this.job.run.next();
      if (r.done) {
        const [q, i, j] = this.job.id;
        tiles.set(key(q, i, j), { q, i, j, c: r.value });
        this.job = null;
        this.dirty = true;
        if (tiles.size > KEEP) tiles.delete(tiles.keys().next().value);
      }
    }
  }

  // ---------------------------------------------------------------- one frame
  frame(ms = 9) {
    const { c, g, at, dpr } = this,
      W = innerWidth,
      H = innerHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
      this.dirty = true;
    }
    if (this.goal) {
      const o = this.goal,
        q = 0.2;
      at.x += (o.x - at.x) * q;
      at.z += (o.z - at.z) * q;
      this.s *= (o.s / this.s) ** q;
      if (Math.abs(o.s / this.s - 1) < 0.004 && Math.hypot(o.x - at.x, o.z - at.z) < this.s) {
        Object.assign(at, { x: o.x, z: o.z });
        this.s = o.s;
        this.goal = null;
      }
      this.dirty = true;
    }
    const s = this.s,
      box = [at.x - (W / 2) * s, at.z - (H / 2) * s, at.x + (W / 2) * s, at.z + (H / 2) * s];
    this.#work(ms);
    if (this.dirty || this.more) {
      const o = (this.over = this.things(box, s));
      this.more = o.more;
      this.dirty = false;
      this.#draw(g, box, W, H, s, dpr);
    }
  }
  #draw(g, box, W, H, s, dpr) {
    const px = x => (x - box[0]) / s,
      pz = z => (z - box[1]) / s;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#3a3226';
    g.fillRect(0, 0, W, H);
    g.imageSmoothingEnabled = true;
    const want = Math.max(0, Math.floor(Math.log2(s) + 0.3));
    for (const t of [...this.tiles.values()].filter(t => t.q >= want).sort((a, b) => b.q - a.q)) {
      const S = TILE * 2 ** t.q,
        x = px(t.i * S),
        y = pz(t.j * S),
        w = S / s;
      if (x < W && y < H && x + w > 0 && y + w > 0) g.drawImage(t.c, x - 0.3, y - 0.3, w + 0.6, w + 0.6);
    }
    const { lines, places } = this.over;
    g.lineJoin = g.lineCap = 'round';
    for (const p of places)
      if (p.tint && s < 26) {
        const r = Math.min(1100 / s, 260),
          x = px(p.x),
          y = pz(p.z);
        if (x < -r || y < -r || x > W + r || y > H + r) continue;
        const q = g.createRadialGradient(x, y, 0, x, y, r);
        q.addColorStop(0, p.colour + '8c');
        q.addColorStop(0.55, p.colour + '55');
        q.addColorStop(1, p.colour + '00');
        g.fillStyle = q;
        g.fillRect(x - r, y - r, 2 * r, 2 * r);
      } // whose country it is
    for (const under of [true, false])
      for (const l of lines) {
        if (s > (l.m ?? 40) || (under && l.colour)) continue;
        g.beginPath();
        l.way.forEach((q, i) => (i ? g.lineTo(px(q[0]), pz(q[1])) : g.moveTo(px(q[0]), pz(q[1]))));
        const w = Math.max(
          (l.wide ?? 0) / s,
          l.colour ? 1.6 : Math.max(0.9, Math.min(4, ((1 + 2 * l.use) * 2.2) / Math.sqrt(s))),
        );
        g.lineWidth = under ? w + 1.6 : w;
        g.strokeStyle = under ? '#3a2a18a0' : (l.colour ?? '#f3dfb4');
        g.stroke();
      }
    // marks, then as many names as fit, those that matter most first
    const had = [],
      free = (x, y, w, h) =>
        !had.some(o => x < o[0] + o[2] && x + w > o[0] && y < o[1] + o[3] && y + h > o[1]),
      shown = (this.shown = []),
      RANK = { land: 0, wonder: 1, town: 2, ruin: 3 },
      dots = [];
    for (const p of places) {
      const x = px(p.x),
        y = pz(p.z);
      if (x < -80 || y < -30 || x > W + 80 || y > H + 30) continue;
      if (p.mark !== 'land') {
        if (s > (p.dot ?? 60)) continue;
        if (p.bare) {
          shown.push(p);
          dots.push([1, p, x, y - 12]);
          continue;
        }
        const r = p.mark === 'town' ? Math.max(3, Math.min(6, 30 / s + 2)) : p.mark === 'wonder' ? 4.5 : 2.6;
        g.beginPath();
        if (p.mark === 'town') g.arc(x, y, r, 0, 7);
        else if (p.mark === 'wonder') {
          g.moveTo(x, y - r - 1);
          g.lineTo(x + r, y + r * 0.8);
          g.lineTo(x - r, y + r * 0.8);
          g.closePath();
        } else g.rect(x - r, y - r, 2 * r, 2 * r);
        g.fillStyle =
          p.mark === 'town' ? (p.colour ?? '#8d8372') : p.mark === 'wonder' ? '#fff4e2' : '#d9cdb8';
        g.strokeStyle = p.mark === 'town' ? '#fff4e2' : '#2a1d14';
        g.lineWidth = p.mark === 'town' ? 1.8 : 1.2;
        g.fill();
        g.stroke();
        shown.push(p);
        had.push([x - r - 1, y - r - 1, 2 * r + 2, 2 * r + 2]);
      }
      if (p.name && s <= (p.m ?? 20) && s >= (p.from ?? 0)) dots.push([RANK[p.mark], p, x, y]);
    }
    dots.sort((a, b) => a[0] - b[0]);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const [k, p, x, y] of dots) {
      const z = [22, 15, 15, 13][k];
      g.font = `${k === 0 ? 'italic ' : ''}${z}px Forum, "Palatino Linotype", Palatino, Georgia, serif`;
      const w = g.measureText(p.name).width + 8,
        Y = k ? y + z * 0.5 + 9 : y;
      if (!free(x - w / 2, Y - z * 0.55, w, z * 1.1)) continue;
      had.push([x - w / 2, Y - z * 0.55, w, z * 1.1]);
      g.lineWidth = 3.4;
      g.strokeStyle = '#21160fd0';
      g.fillStyle = '#fff4e2';
      g.strokeText(p.name, x, Y);
      g.fillText(p.name, x, Y);
    }
    if (this.picked) {
      g.beginPath();
      g.arc(px(this.picked.x), pz(this.picked.z), 13, 0, 7);
      g.lineWidth = 2.5;
      g.strokeStyle = '#fff';
      g.stroke();
    }
    const m = this.me();
    g.save();
    g.translate(px(m.x), pz(m.z));
    g.rotate(-m.yaw);
    g.beginPath();
    g.moveTo(0, -13);
    g.lineTo(8.5, 9);
    g.lineTo(0, 4.5);
    g.lineTo(-8.5, 9);
    g.closePath();
    g.fillStyle = '#e8431f';
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.fill();
    g.stroke();
    g.restore();
    let bar = 10 ** Math.floor(Math.log10(90 * s));
    for (const q of [5, 2])
      if (bar * q <= 110 * s) {
        bar *= q;
        break;
      }
    const bx = 16,
      by = H - 18;
    g.strokeStyle = '#21160fd0';
    g.lineWidth = 5;
    const line = () => {
      g.beginPath();
      g.moveTo(bx, by - 5);
      g.lineTo(bx, by);
      g.lineTo(bx + bar / s, by);
      g.lineTo(bx + bar / s, by - 5);
      g.stroke();
    };
    if (this.card.hidden) {
      line();
      g.strokeStyle = '#fff4e2';
      g.lineWidth = 2;
      line();
      g.textAlign = 'left';
      g.font = '14px Forum, Georgia, serif';
      g.lineWidth = 3;
      g.strokeStyle = '#21160fd0';
      g.fillStyle = '#fff4e2';
      g.strokeText(far(bar), bx + 6, by - 12);
      g.fillText(far(bar), bx + 6, by - 12);
    }
    const t = `${far(W * s)} across, ${long(W * s)} on foot`;
    if (this.told.textContent !== t) this.told.textContent = t;
  }
}
