// Drawing in 2D: a plain canvas with a camera, for games seen side-on or from above. No graphics card work, so it opens at
// once anywhere. World units are metres. Side-on, y is up; from above, y is taken from the game's z, which runs down the screen.
import { noise, hash } from './random.js';
import { Frame, TOUCH } from './frame.js';

export class Flat extends Frame {
  // stars, ridges and tiles are kept as pictures and drawn again only when their colours change.
  constructor(canvas) {
    super();
    this.canvas = canvas;
    this.g = canvas.getContext('2d', { alpha: false });
    this.cam = { x: 0, y: 0, s: 40 };
    this.up = true;
    this.kept = new Map();
    this.wide = 24;
    this.tall = 13;
    const kept = this.kept;
    this.renderer = {
      domElement: canvas,
      getContext: () => null,
      info: {
        memory: {
          geometries: 0,
          get textures() {
            return kept.size;
          },
        },
        render: { calls: 0 },
      },
    };
  } // renderer: what the tests ask of any stage
  // up: whether y goes up the screen (side-on). wide, tall: how many metres must fit across and down.
  begin(x, y, { up = true, wide = this.wide, tall = this.tall } = {}) {
    const f = this.fixed,
      w = f?.w ?? innerWidth,
      h = f?.h ?? innerHeight,
      px = f?.px ?? Math.min(devicePixelRatio || 1, 2) * this.size.scale,
      W = Math.max(1, Math.round(w * px)),
      H = Math.max(1, Math.round(h * px));
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }
    Object.assign(this.size, { w, h, px });
    this.up = up;
    const s = Math.max(Math.min(w / wide, h / tall), Math.max(w / (wide * 1.9), h / (tall * 2.2)));
    Object.assign(this.cam, { x, y, s });
    this.w = w;
    this.h = h;
    this.g.setTransform(px, 0, 0, px, 0, 0);
    this.g.globalCompositeOperation = 'source-over';
    this.g.globalAlpha = 1;
    return this.g;
  }
  X(x) {
    return this.w / 2 + (x - this.cam.x) * this.cam.s;
  }
  Y(y) {
    return this.h * (this.up ? 0.6 : 0.5) + (y - this.cam.y) * this.cam.s * (this.up ? -1 : 1);
  }
  // The piece of the world in sight, with some to spare: [x0, x1, y0, y1].
  sight(more = 2) {
    const { cam: c, w, h } = this,
      a = this.up ? 0.6 : 0.5,
      y0 = this.up ? c.y - (h * (1 - a)) / c.s : c.y - (h * a) / c.s;
    return [c.x - w / 2 / c.s - more, c.x + w / 2 / c.s + more, y0 - more, y0 + h / c.s + more];
  }
  keep(key, w, h, paint) {
    let k = this.kept.get(key);
    if (!k) {
      if (this.kept.size > 24) this.kept.clear();
      k = document.createElement('canvas');
      k.width = w;
      k.height = h;
      paint(k.getContext('2d'), w, h);
      this.kept.set(key, k);
    }
    return k;
  }
  sky(top, low) {
    const { g, w, h } = this,
      k = g.createLinearGradient(0, 0, 0, h * 0.75);
    k.addColorStop(0, top);
    k.addColorStop(1, low);
    g.fillStyle = k;
    g.fillRect(0, 0, w, h);
  }
  stars(n = 140, a = 1) {
    const { g, w, h } = this;
    g.fillStyle = '#fff';
    for (let i = 0; i < n; i++) {
      g.globalAlpha = a * (0.25 + 0.75 * hash(i, 3, 71));
      const r = 0.5 + 1.1 * hash(i, 4, 71);
      g.fillRect(hash(i, 1, 71) * w, hash(i, 2, 71) * h * 0.72, r, r);
    }
    g.globalAlpha = 1;
  }
  disc(x, y, r, colour) {
    const { g } = this;
    g.fillStyle = colour;
    g.beginPath();
    g.arc(x, y, r, 0, 6.2832);
    g.fill();
  }
  // Hills far off. slow: how little they move as the camera does (0 stays put, 1 moves with the ground). f(x), if given, is their height.
  ridge(colour, { slow = 0.3, high = 90, amp = 60, seed = 1, long = 260, f = null } = {}) {
    const { g, w, h, cam } = this,
      off = cam.x * cam.s * slow,
      base = h * 0.6 - high + cam.y * cam.s * slow * 0.5;
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w + 8; x += 8) {
      const u = x + off;
      g.lineTo(
        x,
        base -
          (f ? f(u) : amp * (noise(u / long, 0.5, seed) + 0.35 * noise((u / long) * 3.1, 0.5, seed + 1))),
      );
    }
    g.lineTo(w, h);
    g.fill();
  }
  // Light round something, drawn over whatever is there.
  glow(x, y, r, colour, a = 1) {
    const { g } = this,
      k = this.keep('glow' + colour, 64, 64, c => {
        const q = c.createRadialGradient(32, 32, 0, 32, 32, 32);
        q.addColorStop(0, colour);
        q.addColorStop(1, colour.slice(0, 7) + '00');
        c.fillStyle = q;
        c.fillRect(0, 0, 64, 64);
      });
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = a;
    g.drawImage(k, x - r, y - r, r * 2, r * 2);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }
  // Everything so far seen in another light: a colour laid over it as a filter.
  tint(colour) {
    const { g } = this;
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = colour;
    g.fillRect(0, 0, this.w, this.h);
    g.globalCompositeOperation = 'source-over';
  }
  // Ground seen from above: a square picture laid edge to edge. paint(c, n) draws it once, n dots across; size in metres.
  tiles(key, size, paint) {
    const n = TOUCH ? 512 : 768,
      k = this.keep(key, n, n, c => paint(c, n)),
      { g, cam } = this,
      [x0, x1, y0, y1] = this.sight(0),
      d = size * cam.s;
    for (let i = Math.floor(x0 / size); i * size < x1; i++)
      for (let j = Math.floor(y0 / size); j * size < y1; j++)
        g.drawImage(k, this.X(i * size), this.Y(j * size), d + 0.6, d + 0.6);
  }
  round(x, y, w, h, r) {
    const { g } = this;
    g.beginPath();
    g.roundRect ? g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)) : g.rect(x, y, w, h);
  }
}
