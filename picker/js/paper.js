// The 2D look: any mix on a flat canvas, side-on or from above. Drawn in day colours, then seen in the light of the hour;
// whatever shines is drawn last.
import { Flat } from 'base/flat.js';
import { hash } from 'base/random.js';
import { INK } from './ink.js';

// sky above and low down, three rows of hills from far to near, ground and its top edge, stone and its top edge, from above: ground and patches
const LOOK = {
  desert: {
    sky: ['#4fa9d8', '#fbe3b4'],
    far: ['#e2b98a', '#d39a63', '#bd7c48'],
    land: '#c98a4b',
    edge: '#f0c27a',
    rock: '#a5673f',
    top: '#e6ae72',
    floor: '#e0ac68',
    patch: ['#d39a56', '#ecc083'],
  },
  green: {
    sky: ['#4c9fe0', '#dff3f2'],
    far: ['#a9cdb4', '#74ae7c', '#4a8f55'],
    land: '#6b4a32',
    edge: '#63b548',
    rock: '#77705f',
    top: '#8fcf5e',
    floor: '#7cbf57',
    patch: ['#6bae49', '#93cf6c'],
  },
  snow: {
    sky: ['#6aa6d6', '#eef6fb'],
    far: ['#c9dbea', '#a5c0d8', '#84a5c4'],
    land: '#8fa9c2',
    edge: '#ffffff',
    rock: '#6d8199',
    top: '#ffffff',
    floor: '#d3e2ef',
    patch: ['#c6d8e8', '#e2edf6'],
  },
  islands: {
    sky: ['#2f9fe0', '#d6f5f7'],
    far: ['#8fd0dc', '#5fb7a8', '#3f9d72'],
    land: '#c9a262',
    edge: '#f4dc9a',
    rock: '#8d7355',
    top: '#7cc65a',
    floor: '#efd597',
    patch: ['#e4c47e', '#f8e6b4'],
  },
  city: {
    sky: ['#6f8fb5', '#e9dccb'],
    far: ['#a7b0bf', '#7f8a9d', '#5a6579'],
    land: '#3f4652',
    edge: '#8a94a3',
    rock: '#a5503e',
    top: '#d98a6a',
    floor: '#59616d',
    patch: ['#515964', '#636c79'],
  },
  moon: {
    sky: ['#05060d', '#141a2c'],
    far: ['#2b3145', '#4a5168', '#6b728a'],
    land: '#7d8296',
    edge: '#d5d9e6',
    rock: '#565c72',
    top: '#b4bacb',
    floor: '#a5aabb',
    patch: ['#969bad', '#b7bccb'],
  },
};
const HOUR = { day: null, sunset: '#ffb48a', night: '#6474b8' };

export class Paper {
  constructor(canvas) {
    this.flat = new Flat(canvas);
    this.sim = null;
    this.bits = [];
    this.t = 0;
    this.list = [];
    this.c = { x: 0, y: 0 };
  }
  async show(sim) {
    this.sim = this.next = sim;
    this.ready = this.fresh = true;
    this.bits = [];
    return true;
  }
  burst(at, n = 8, up = 4) {
    for (let i = 0; i < n; i++)
      this.bits.push({
        x: at.x,
        y: at.y + 0.5,
        z: at.z,
        v: [(Math.random() - 0.5) * 7, up * (0.4 + Math.random()), (Math.random() - 0.5) * 7],
        t: 0.7,
      });
  }
  others(list) {
    for (const o of list) {
      const was = this.list.find(q => q.id === o.id);
      if (was) Object.assign(o, { sx: was.sx, sy: was.sy, sz: was.sz, run: was.run });
    }
    this.list = list;
  }
  update(dt) {
    const { sim, c } = this;
    if (!sim) return;
    const { st, p, level: L } = sim,
      k = q => (this.fresh ? 1 : 1 - Math.exp(-dt * q));
    this.t += dt;
    const size = sim.B.size ** 0.6;
    this.size = size;
    if (L.side) {
      c.x += (st.x + Math.sign(p.vx) * Math.min(3.4 * size, Math.abs(p.vx) * 0.45) - c.x) * k(3.2);
      c.y += (st.y - c.y) * k(Math.abs(st.y - c.y) > 3 ? 7 : 3.2);
    } else {
      c.x += (st.x + p.vx * 0.3 - c.x) * k(4);
      c.y += (st.z + p.vz * 0.3 - c.y) * k(4);
    }
    this.fresh = false;
    for (const b of this.bits) {
      b.t -= dt;
      b.v[1] -= 12 * dt;
      b.x += b.v[0] * dt;
      b.y += b.v[1] * dt;
      b.z += b.v[2] * dt;
    }
    this.bits = this.bits.filter(b => b.t > 0);
    for (const o of this.list) {
      const q = o.sx === undefined ? 1 : 1 - Math.exp(-dt * 12),
        x = o.sx ?? o.x;
      o.sx = x + (o.x - x) * q;
      o.sy = (o.sy ?? o.y) + (o.y - (o.sy ?? o.y)) * q;
      o.sz = (o.sz ?? o.z) + (o.z - (o.sz ?? o.z)) * q;
      o.run = (o.run ?? 0) + Math.abs(o.sx - x);
    }
    if (p.ground && p.speed > 0.6 && sim.mix.who === 'foot' && Math.floor(p.moved / 1.7) !== this.foot) {
      this.foot = Math.floor(p.moved / 1.7);
      this.onStep?.(this.foot % 2 ? 1 : -1);
    }
  }
  draw() {
    if (!this.sim) return;
    const L = this.sim.level;
    this.hour = this.sim.mix.world === 'moon' ? null : HOUR[this.sim.mix.time];
    if (L.side) this.#side(L);
    else this.#above(L);
  }

  // ---- side-on
  #side(L) {
    const F = this.flat,
      C = LOOK[L.mix.world],
      { sim, t } = this,
      { st, p } = sim,
      g = F.begin(this.c.x, this.c.y, { up: true, wide: 21 * this.size, tall: 11.5 * this.size }),
      s = F.cam.s,
      X = x => F.X(x),
      Y = y => F.Y(y),
      [x0, x1] = F.sight(2),
      dark = this.hour === HOUR.night,
      moon = L.mix.world === 'moon',
      u = F.h / 400;
    F.sky(...C.sky);
    if (moon) {
      F.stars(170, 0.9);
      F.disc(F.w * 0.74, F.h * 0.2, 34 * u, '#3f7fd8');
      g.save();
      g.beginPath();
      g.arc(F.w * 0.74, F.h * 0.2, 34 * u, 0, 6.29);
      g.clip();
      F.disc(F.w * 0.74 + 12 * u, F.h * 0.2 - 8 * u, 15 * u, '#6fc06a');
      F.disc(F.w * 0.74 - 18 * u, F.h * 0.2 + 14 * u, 13 * u, '#6fc06a');
      F.disc(F.w * 0.74 - 46 * u, F.h * 0.2 + 8 * u, 38 * u, '#0a1024a0');
      g.restore();
    } else if (!dark) F.disc(F.w * 0.72, F.h * (L.mix.time === 'sunset' ? 0.42 : 0.17), 26 * u, '#fff6d8');
    if (!moon) {
      g.fillStyle = '#ffffffb8';
      for (let i = 0; i < 5; i++) {
        const w = (90 + 90 * hash(i, 1, 81)) * u,
          x =
            ((((hash(i, 2, 81) * 1.6 * F.w - this.c.x * s * 0.05 + t * 3) % (F.w + 2 * w)) + F.w + 2 * w) %
              (F.w + 2 * w)) -
            w,
          y = F.h * (0.08 + 0.24 * hash(i, 3, 81));
        for (const [a, b, r] of [
          [0, 0, 0.18],
          [0.2, -0.06, 0.24],
          [0.45, -0.02, 0.2],
          [0.65, 0.02, 0.14],
        ]) {
          g.beginPath();
          g.ellipse(x + a * w, y + b * w, r * w, r * w * 0.55, 0, 0, 6.29);
          g.fill();
        }
      }
    }
    const city = L.mix.world === 'city',
      block = (w, h, seed) => q => {
        const i = Math.floor(q / w);
        return (0.25 + 0.75 * hash(i, 5, seed)) * h;
      };
    C.far.forEach((c, i) =>
      F.ridge(c, {
        slow: 0.08 + 0.13 * i,
        high: (city ? 4 : 88 - i * 34) * u,
        amp: (58 - i * 12) * u,
        seed: 40 + i * 7,
        long: (300 - i * 50) * u,
        f: city ? block((46 + 22 * i) * u, (190 - 42 * i) * u, 60 + i) : null,
      }),
    );
    if (L.sea !== null) {
      g.fillStyle = '#2b9fc4';
      g.fillRect(0, Y(L.sea), F.w, F.h);
      g.fillStyle = '#ffffff66';
      for (let i = Math.floor(x0 / 3); i < x1 / 3; i++)
        g.fillRect(X(i * 3 + Math.sin(t + i) * 0.5), Y(L.sea - 0.35 - 0.9 * hash(i, 1, 82)), 1.1 * s, 2);
    }
    // what grows behind, a little smaller and paler for being further off
    for (const q of L.scenery) {
      const k = 1 / (1 + Math.max(0, -q.z - 6) * 0.018),
        x = this.c.x + (q.x - this.c.x) * k;
      if (x < x0 - 3 || x > x1 + 3) continue;
      g.globalAlpha = 0.45 + 0.55 * k;
      this.#grow(q.kind, X(x), Y(L.pads ? L.h(q.x, -7) - 0.1 : L.h(x, 0) - 0.05), q.size * k * s, q.a);
    }
    g.globalAlpha = 1;
    const land = off => {
      g.beginPath();
      g.moveTo(X(x0), F.h + 9);
      for (let x = Math.floor(x0 * 2) / 2; x <= x1; x += 0.5) g.lineTo(X(x), Y(L.h(x, 0) - off));
      g.lineTo(X(x1), F.h + 9);
      g.fill();
    };
    if (!(L.sea !== null && L.pads)) {
      g.fillStyle = C.edge;
      land(0);
      g.fillStyle = C.land;
      land(0.28);
      g.fillStyle = '#0000001a';
      for (let i = Math.floor(x0 / 1.7); i < x1 / 1.7; i++) {
        const x = i * 1.7 + hash(i, 1, 83),
          y = L.h(x, 0) - 0.8 - 2.6 * hash(i, 2, 83);
        F.round(X(x), Y(y), (0.3 + 0.6 * hash(i, 3, 83)) * s, 0.22 * s, 0.1 * s);
        g.fill();
      }
    }
    for (const b of L.boxes) {
      if (b.x1 < x0 || b.x0 > x1) continue;
      const x = X(b.x0),
        w = X(b.x1) - x,
        y = Y(b.y1),
        h = Math.min(Y(b.y0), F.h + 20) - y;
      if (b.kind === 'pad' && w > 0) {
        const q = w * 0.08;
        g.fillStyle = C.rock;
        F.round(x + q, y + 0.2 * s, w - 2 * q, h, 0.15 * s);
        g.fill();
        g.fillStyle = '#00000022';
        for (let j = 1; j * 0.9 * s < h; j++) g.fillRect(x + q, y + j * 0.9 * s, w - 2 * q, 2);
        g.fillStyle = '#00000018';
        g.fillRect(x + w * 0.62, y, w * 0.3, h);
      } else {
        g.fillStyle = C.rock;
        F.round(x, y, w, h, (b.kind === 'wall' ? 0.12 : 0.35) * s);
        g.fill();
        g.fillStyle = '#00000020';
        F.round(x + w * 0.55, y, w * 0.45, h, 0.3 * s);
        g.fill();
      }
      g.fillStyle = C.top;
      F.round(
        x - (b.kind === 'pad' ? 0.06 * s : 0),
        y,
        w + (b.kind === 'pad' ? 0.12 * s : 0),
        0.34 * s,
        0.14 * s,
      );
      g.fill();
      if (b.kind === 'wall' && b.y0 > 0.5) {
        F.round(x, Y(b.y0) - 0.34 * s, w, 0.34 * s, 0.14 * s);
        g.fill();
      }
    }
    for (const q of sim.marks) {
      g.fillStyle = '#5b6675';
      F.round(X(q.x) - 0.45 * s, Y(q.y + 2.4), 0.9 * s, 2.6 * s, 0.4 * s);
      g.fill();
    }
    for (const q of sim.stones) {
      if (sim.wings) continue;
      g.fillStyle = q.lit ? INK.on : '#4a5568';
      F.round(X(q.x - q.r), Y(q.y + 0.2), q.r * 2 * s, 0.3 * s, 0.1 * s);
      g.fill();
    }
    this.#goalSide(L, s);
    for (const f of sim.foes) this.#foe(f, X(f.x), Y(f.y), s, true);
    for (const o of this.list)
      this.#who(o.who, X(o.sx), Y(o.sy), s, {
        face: Math.sin(o.face) > 0 ? -1 : 1,
        run: o.run,
        air: false,
        hue: o.hue,
        flap: this.t * 6,
      });
    if (!(p.hurt > 0 && t % 0.2 < 0.09 && !sim.over))
      this.#who(L.mix.who, X(st.x), Y(st.y), s, {
        face: Math.sin(p.face) > 0 ? -1 : 1,
        run: p.moved,
        still: p.speed < 0.5,
        air: !p.ground,
        up: p.vy,
        flap: p.flap,
        tilt:
          p.ground && sim.car
            ? Math.atan2(sim.floor(st.x + 1, 0, st.y) - sim.floor(st.x - 1, 0, st.y), 2)
            : 0,
      });
    if (this.hour) F.tint(this.hour);
    if (dark) {
      F.stars(90, 0.7);
      F.disc(F.w * 0.72, F.h * 0.17, 20 * u, '#eef2ff');
      F.glow(F.w * 0.72, F.h * 0.17, 80 * u, '#8fa4ff', 0.5);
      for (const q of L.scenery)
        if (q.kind === 'lamp') {
          const k = 1 / (1 + Math.max(0, -q.z - 6) * 0.018),
            x = this.c.x + (q.x - this.c.x) * k;
          F.glow(
            X(x) + 0.95 * q.size * k * s,
            Y(L.h(x, 0) + 5 * q.size * k),
            1.7 * q.size * k * s,
            '#ffd98a',
            0.42,
          );
        }
    } else if (L.mix.time === 'sunset' && !moon) F.glow(F.w * 0.72, F.h * 0.42, 190 * u, '#ffb066', 0.7);
    this.#bright(
      L,
      q => X(q.x),
      q => Y(q.y),
      s,
    );
  }
  #goalSide(L, s) {
    if (L.open) return;
    const F = this.flat,
      { g } = F,
      x = F.X(L.finish.x),
      y = F.Y(L.finish.y),
      on = this.sim.open;
    g.fillStyle = '#e8ebef';
    g.fillRect(x - 0.05 * s, y - 4.6 * s, 0.11 * s, 4.6 * s);
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 4; i++) {
        g.fillStyle = (i + j) % 2 ? '#14181d' : on ? INK.goal : '#c5ccd4';
        const w = Math.sin(this.t * 4 + i * 0.8) * 0.06 * s;
        g.fillRect(x + (0.08 + i * 0.4) * s, y - (4.5 - j * 0.36) * s + w, 0.41 * s, 0.37 * s);
      }
    g.fillStyle = '#39424e';
    F.round(x - 0.7 * s, y - 0.14 * s, 1.4 * s, 0.2 * s, 0.08 * s);
    g.fill();
  }

  // ---- from above
  #above(L) {
    const F = this.flat,
      C = LOOK[L.mix.world],
      { sim, t } = this,
      { st, p } = sim,
      g = F.begin(this.c.x, this.c.y, { up: false, wide: 17 * this.size, tall: 12.5 * this.size }),
      s = F.cam.s,
      X = x => F.X(x),
      Y = z => F.Y(z),
      [x0, x1, y0, y1] = F.sight(4),
      dark = this.hour === HOUR.night,
      city = L.mix.world === 'city',
      sea = L.sea !== null,
      pads = !!L.pads;
    F.tiles((sea && pads ? 'sea' : L.mix.world) + 'ground', 24, (c, n) => {
      const k = n / 24,
        wrap = (x, y, r, f) => {
          for (const a of [-n, 0, n])
            for (const b of [-n, 0, n])
              if (x + a > -r && x + a < n + r && y + b > -r && y + b < n + r) f(x + a, y + b);
        };
      c.fillStyle = sea && pads ? '#2b9fc4' : C.floor;
      c.fillRect(0, 0, n, n);
      if (sea && pads) {
        c.strokeStyle = '#ffffff40';
        c.lineWidth = 2;
        for (let i = 0; i < 46; i++)
          wrap(hash(i, 1, 90) * n, hash(i, 2, 90) * n, 60, (x, y) => {
            c.beginPath();
            c.arc(x, y, 20 + 22 * hash(i, 3, 90), 0.8, 2.3);
            c.stroke();
          });
        return;
      }
      for (let i = 0; i < 90; i++) {
        c.fillStyle = C.patch[i % 2] + '48';
        wrap(hash(i, 1, 91) * n, hash(i, 2, 91) * n, 90, (x, y) => {
          c.beginPath();
          c.ellipse(
            x,
            y,
            (0.6 + 1.5 * hash(i, 3, 91)) * k,
            (0.5 + 1.0 * hash(i, 4, 91)) * k,
            hash(i, 5, 91) * 3,
            0,
            6.29,
          );
          c.fill();
        });
      }
      if (city) {
        c.strokeStyle = '#c9cfd833';
        c.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          c.strokeRect(i * 4 * k, 0, 4 * k, n);
          c.strokeRect(0, i * 4 * k, n, 4 * k);
        }
      } else
        for (let i = 0; i < 170; i++) {
          const x = hash(i, 1, 92) * n,
            y = hash(i, 2, 92) * n,
            r = 0.05 * k * (1 + hash(i, 3, 92));
          c.fillStyle = i % 3 ? '#00000026' : '#ffffff55';
          c.beginPath();
          if (L.mix.world === 'green') c.ellipse(x, y, r * 0.7, r * 2.2, 0.4 * hash(i, 4, 92), 0, 6.29);
          else c.arc(x, y, r, 0, 6.29);
          c.fill();
        }
      if (L.mix.world === 'moon')
        for (let i = 0; i < 9; i++) {
          const r = (0.6 + 1.5 * hash(i, 3, 93)) * k;
          wrap(hash(i, 1, 93) * n, hash(i, 2, 93) * n, r * 1.3, (x, y) => {
            c.fillStyle = '#ffffff40';
            c.beginPath();
            c.arc(x + r * 0.07, y + r * 0.09, r, 0, 6.29);
            c.fill();
            c.fillStyle = '#7f8497';
            c.beginPath();
            c.arc(x, y, r * 0.93, 0, 6.29);
            c.fill();
            c.fillStyle = '#9297aa';
            c.beginPath();
            c.arc(x + r * 0.12, y + r * 0.14, r * 0.74, 0, 6.29);
            c.fill();
          });
        }
    });
    if (sea && !pads) {
      const f = L.fence,
        m = 9,
        w = Math.sin(t) * 0.25;
      g.fillStyle = '#2b9fc4';
      const hole = (a, c2) => {
        g.fillStyle = c2;
        g.beginPath();
        g.rect(-9, -9, F.w + 18, F.h + 18);
        g.roundRect?.(X(f.x0 - a), Y(f.z0 - a), (f.x1 - f.x0 + 2 * a) * s, (f.z1 - f.z0 + 2 * a) * s, 12 * s);
        g.fill('evenodd');
      };
      hole(m - 2.5 + w, '#ffffff90');
      hole(m - 1.9 + w, '#6cc7d6');
      hole(m, '#2b9fc4');
    }
    const shade = h => [h * 0.35 * s, h * 0.45 * s],
      near = q => q.x > x0 && q.x < x1 && q.z > y0 && q.z < y1;
    if (L.fence) {
      const f = L.fence,
        step = 4 * this.size;
      g.fillStyle = city ? '#ffd23f' : '#fff3d0';
      const dot = (x, z) => {
        if (x > x0 && x < x1 && z > y0 && z < y1) {
          g.beginPath();
          g.arc(X(x), Y(z), 0.16 * s, 0, 6.29);
          g.fill();
        }
      };
      for (let x = f.x0; x <= f.x1; x += step) {
        dot(x, f.z0);
        dot(x, f.z1);
      }
      for (let z = f.z0; z <= f.z1; z += step) {
        dot(f.x0, z);
        dot(f.x1, z);
      }
    }
    if (city && !pads) this.#blocks(L, s);
    for (const q of L.arches) this.#archAbove(q, L.arches.indexOf(q), s);
    for (const q of sim.stones) {
      if (!near(q)) continue;
      g.fillStyle = q.lit ? INK.on : '#4a5568';
      g.lineWidth = 0.2 * s;
      g.strokeStyle = q.lit ? INK.on : '#cbd5e1';
      g.beginPath();
      g.arc(X(q.x), Y(q.z), q.r * s, 0, 6.29);
      if (!sim.wings) g.fill();
      g.stroke();
    }
    // stands and rocks: the higher, the longer the shadow and the lighter the top
    for (const b of L.boxes) {
      if (b.x1 < x0 || b.x0 > x1 || b.z1 < y0 || b.z0 > y1) continue;
      const x = X(b.x0),
        z = Y(b.z0),
        w = X(b.x1) - x,
        d = Y(b.z1) - z,
        h = pads ? b.y1 : b.y1 - L.h((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2),
        [a, q] = shade(Math.min(h, 7) * (pads ? 0.55 : 0.8)),
        r = (b.kind === 'pad' ? 0.3 : b.kind === 'wall' ? 0.15 : 0.6) * s;
      g.fillStyle = '#0000002e';
      F.round(x + a, z + q, w, d, r);
      g.fill();
      const lip = Math.min(h, 5) * 0.16 * s;
      g.fillStyle = C.rock;
      F.round(x, z, w, d + lip, r);
      g.fill();
      g.fillStyle = C.top;
      F.round(x, z, w, d, r);
      g.fill();
      g.fillStyle = pads ? `rgba(255,255,255,${Math.max(0, (b.y1 - 4) * 0.035)})` : '#ffffff1c';
      F.round(x + 0.18 * s, z + 0.18 * s, w - 0.36 * s, d - 0.36 * s, r * 0.7);
      g.fill();
    }
    // stones on a stand are drawn over it
    if (pads)
      for (const q of sim.stones)
        if (near(q)) {
          g.fillStyle = q.lit ? INK.on : '#4a5568';
          g.lineWidth = 0.16 * s;
          g.strokeStyle = q.lit ? INK.on : '#cbd5e1';
          g.beginPath();
          g.arc(X(q.x), Y(q.z), q.r * s, 0, 6.29);
          g.fill();
          g.stroke();
        }
    for (const q of sim.marks)
      if (near(q)) {
        g.fillStyle = '#0000002e';
        g.beginPath();
        g.arc(X(q.x) + 0.5 * s, Y(q.z) + 0.6 * s, 0.9 * s, 0, 6.29);
        g.fill();
        g.fillStyle = '#5b6675';
        g.beginPath();
        g.arc(X(q.x), Y(q.z), 0.9 * s, 0, 6.29);
        g.fill();
      }
    if (!L.open) {
      const f = L.finish,
        on = sim.open;
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 6; i++) {
          g.fillStyle = (i + j) % 2 ? '#14181d' : on ? INK.goal : '#c5ccd4';
          g.fillRect(X(f.x - 1.8 + i * 0.6), Y(f.z - 1.2 + j * 0.6), 0.61 * s, 0.61 * s);
        }
    }
    for (const f of sim.foes) if (near(f)) this.#foe(f, X(f.x), Y(f.z), s, false);
    for (const o of this.list)
      this.#top(o.who, X(o.sx), Y(o.sz), s, { face: o.face, run: o.run, h: 0, hue: o.hue, flap: t * 6 });
    const under = sim.floor(st.x, st.z, st.y);
    if (!(p.hurt > 0 && t % 0.2 < 0.09 && !sim.over))
      this.#top(L.mix.who, X(st.x), Y(st.z), s, {
        face: p.face,
        run: p.moved,
        still: p.speed < 0.5,
        h: Math.max(0, st.y - under),
        flap: p.flap,
        steer: p.steer,
      });
    for (const q of L.scenery) if (near(q)) this.#growTop(q, X(q.x), Y(q.z), q.size * s, shade);
    if (this.hour) F.tint(this.hour);
    if (dark) {
      F.glow(X(st.x), Y(st.z), 6 * s, '#6d6250', 0.5);
      for (const q of L.scenery)
        if (q.kind === 'lamp' && near(q)) F.glow(X(q.x + 0.9), Y(q.z), 4 * s, '#ffd98a', 0.55);
    }
    this.#bright(
      L,
      q => X(q.x),
      q => Y(q.z),
      s,
    );
  }
  #blocks(L, s) {
    const F = this.flat,
      { g } = F,
      f = L.fence;
    for (let i = -2; i < 9; i++)
      for (let j = -2; j < 9; j++) {
        const w = 15,
          x = f.x0 - 34 + i * 20,
          z = f.z0 - 34 + j * 20;
        if (x + w > f.x0 - 4 && x < f.x1 + 4 && z + w > f.z0 - 4 && z < f.z1 + 4) continue;
        if (F.X(x) > F.w || F.X(x + w) < -40 || F.Y(z) > F.h || F.Y(z + w) < -40) continue;
        const c = ['#8f4a3c', '#6d7687', '#9a8a70', '#56607a'][Math.floor(hash(i, j, 95) * 4)];
        g.fillStyle = '#00000040';
        F.round(F.X(x + 2), F.Y(z + 2.6), w * s, w * s, 0.4 * s);
        g.fill();
        g.fillStyle = c;
        F.round(F.X(x), F.Y(z), w * s, w * s, 0.4 * s);
        g.fill();
        g.fillStyle = '#ffffff1f';
        F.round(F.X(x + 0.7), F.Y(z + 0.7), (w - 1.4) * s, (w - 1.4) * s, 0.3 * s);
        g.fill();
        g.fillStyle = '#00000033';
        F.round(F.X(x + 3 + 5 * hash(i, j, 96)), F.Y(z + 3 + 5 * hash(i, j, 97)), 3 * s, 2.4 * s, 0.2 * s);
        g.fill();
      }
  }
  #archAbove(a, i, s) {
    const F = this.flat,
      { g } = F,
      L = this.sim.level,
      p = L.arches[i - 1] ?? L.start,
      q = L.arches[i + 1] ?? L.finish,
      t = Math.atan2(q.x - p.x, q.z - p.z),
      c = Math.cos(t),
      n = Math.sin(t),
      now = i === this.sim.arch,
      past = i < this.sim.arch;
    if (past) return;
    g.strokeStyle = now ? INK.goal : '#94a3b8';
    g.lineWidth = 0.3 * s;
    g.setLineDash([0.6 * s, 0.4 * s]);
    g.beginPath();
    g.moveTo(F.X(a.x - c * a.half), F.Y(a.z + n * a.half));
    g.lineTo(F.X(a.x + c * a.half), F.Y(a.z - n * a.half));
    g.stroke();
    g.setLineDash([]);
    for (const k of [-1, 1])
      F.disc(F.X(a.x + k * c * a.half), F.Y(a.z - k * n * a.half), 0.42 * s, now ? INK.goal : '#94a3b8');
  }

  // ---- whatever shines, over the light of the hour
  #bright(L, X, Y, s) {
    const F = this.flat,
      { g } = F,
      { sim, t } = this,
      seen = (x, y) => x > -60 && x < F.w + 60 && y > -60 && y < F.h + 60;
    for (const [i, q] of sim.gems.entries()) {
      if (q.got) continue;
      const x = X(q),
        y = Y(q) - Math.sin(t * 2.4 + i) * 0.1 * s;
      if (!seen(x, y)) continue;
      const w = 0.32 * s * Math.max(0.25, Math.abs(Math.cos(t * 2 + i))),
        h = 0.44 * s;
      F.glow(x, y, 1.1 * s, '#ffb931', 0.42);
      g.fillStyle = '#e08a00';
      g.beginPath();
      g.moveTo(x, y - h);
      g.lineTo(x + w, y);
      g.lineTo(x, y + h);
      g.lineTo(x - w, y);
      g.fill();
      g.fillStyle = INK.gem;
      g.beginPath();
      g.moveTo(x, y - h);
      g.lineTo(x + w * 0.35, y);
      g.lineTo(x, y + h);
      g.lineTo(x - w, y);
      g.fill();
      g.fillStyle = '#fff7da';
      g.beginPath();
      g.moveTo(x, y - h);
      g.lineTo(x - w * 0.2, y - h * 0.1);
      g.lineTo(x - w, y);
      g.fill();
    }
    for (const q of sim.stones) {
      const x = X(q),
        y = Y(q);
      if (!seen(x, y)) continue;
      const c = q.lit ? INK.on : '#ffffff',
        air = sim.wings && L.side;
      if (q.lit) F.glow(x, y, 1.9 * s, INK.on, 0.45);
      if (air) {
        g.strokeStyle = q.lit ? INK.on : '#cbd5e1';
        g.lineWidth = 0.18 * s;
        g.beginPath();
        g.ellipse(x, y, q.r * 0.5 * s, q.r * s, 0, 0, 6.29);
        g.stroke();
      }
      for (let i = 0; i <= q.n; i++)
        F.disc(
          x + (i - q.n / 2) * (L.side ? 0.5 : 0.42) * s,
          L.side ? y - (air ? q.r + 0.55 : 2.4) * s : y,
          (L.side ? 0.18 : 0.15) * s,
          c,
        );
    }
    for (const m of sim.marks) {
      const x = X(m),
        y = Y(m) - (L.side ? 1.7 * s : 0);
      g.strokeStyle = INK.on;
      g.lineWidth = 0.1 * s;
      g.beginPath();
      g.arc(x, y, 0.35 * s, 0, 6.29);
      g.stroke();
      F.glow(x, y, (m.on ? 3 : 1.2) * s, INK.on, 0.5);
    }
    const a = L.arches[sim.arch];
    if (a) F.glow(X(a), Y(a), 3.2 * s, INK.goal, 0.3);
    if (!L.open && sim.open)
      F.glow(X(L.finish), Y(L.finish) - (L.side ? 2.4 * s : 0), 4 * s, INK.goal, 0.3 + 0.1 * Math.sin(t * 4));
    for (const q of sim.shots) {
      const x = X(q),
        y = Y(q),
        c = q.mine ? INK.mine : INK.theirs;
      F.glow(x, y, (q.mine ? 0.7 : 0.95) * s, c, 0.7);
      F.disc(x, y, (q.mine ? 0.16 : 0.24) * s, c);
    }
    g.fillStyle = '#fff3c4';
    for (const b of this.bits) {
      const r = 0.2 * s * b.t;
      g.fillRect(X(b) - r, Y(b) - r, r * 2, r * 2);
    }
  }

  // ---- figures
  #who(who, x, y, s, o) {
    // side-on; face 1 looks right
    const { g } = this.flat,
      F = this.flat;
    g.save();
    g.translate(x, y);
    g.scale(o.face, 1);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const main = o.hue === undefined ? null : `hsl(${o.hue * 360},65%,52%)`;
    if (who === 'foot') {
      const a = o.run * 2.0,
        sw = o.still ? 0 : Math.sin(a),
        legs = o.air
          ? [
              [0.28, -0.28],
              [-0.22, -0.18],
            ]
          : [0, Math.PI].map(q =>
              o.still
                ? [q ? 0.09 : -0.09, 0]
                : [Math.sin(a + q) * 0.36, -Math.max(0, Math.cos(a + q)) * 0.24],
            ),
        bob = o.still ? Math.sin(this.t * 2) * 0.012 : Math.abs(Math.cos(a)) * 0.05,
        hip = -0.82 - bob;
      const leg = ([fx, fy], c) => {
        g.strokeStyle = c;
        g.lineWidth = 0.17 * s;
        g.beginPath();
        g.moveTo(0, hip * s);
        g.quadraticCurveTo((fx * 0.5 + 0.17) * s, (hip * 0.48 + fy * 0.5) * s, fx * s, (fy - 0.08) * s);
        g.stroke();
        g.strokeStyle = '#3a2417';
        g.lineWidth = 0.13 * s;
        g.beginPath();
        g.moveTo(fx * s, (fy - 0.07) * s);
        g.lineTo((fx + 0.15) * s, (fy - 0.07) * s);
        g.stroke();
      };
      const arm = (k, c) => {
        g.strokeStyle = c;
        g.lineWidth = 0.13 * s;
        g.beginPath();
        g.moveTo(0, (hip - 0.45) * s);
        const e = o.air ? 0.5 * k : k * sw * 0.42;
        g.quadraticCurveTo(e * 0.5 * s, (hip - 0.18) * s, (e + 0.1) * s, (hip - (o.air ? 0.42 : 0.06)) * s);
        g.stroke();
      };
      arm(1, '#8c3d1f');
      leg(legs[1], '#26344a');
      leg(legs[0], '#31435f');
      g.fillStyle = main ?? '#d9572b';
      F.round(-0.2 * s, (hip - 0.62) * s, 0.42 * s, 0.72 * s, 0.16 * s);
      g.fill();
      g.strokeStyle = main ?? '#ffd166';
      g.lineWidth = 0.14 * s;
      g.beginPath();
      g.moveTo(-0.1 * s, (hip - 0.56) * s);
      g.quadraticCurveTo(
        -0.4 * s,
        (hip - 0.6 + 0.1 * Math.sin(this.t * 9)) * s,
        -(0.45 + (o.still ? 0 : 0.25)) * s,
        (hip - (o.still ? 0.3 : 0.55) + 0.08 * Math.sin(this.t * 11)) * s,
      );
      g.stroke();
      F.disc(0.03 * s, (hip - 0.83) * s, 0.235 * s, '#f0b98d');
      g.fillStyle = '#4a2c1a';
      g.beginPath();
      g.arc(0.0, (hip - 0.88) * s, 0.25 * s, 2.7, 6.0);
      g.fill();
      F.disc(0.14 * s, (hip - 0.83) * s, 0.035 * s, '#1b1210');
      arm(-1, main ?? '#c24a22');
    } else if (who === 'car') {
      g.rotate(-(o.tilt ?? 0) * o.face);
      g.fillStyle = main ?? '#e23b2e';
      F.round(-1.5 * s, -0.92 * s, 3 * s, 0.6 * s, 0.2 * s);
      g.fill();
      g.beginPath();
      g.moveTo(-0.95 * s, -0.88 * s);
      g.lineTo(-0.6 * s, -1.42 * s);
      g.lineTo(0.4 * s, -1.42 * s);
      g.lineTo(0.9 * s, -0.88 * s);
      g.fill();
      g.fillStyle = '#bfe3f2';
      g.beginPath();
      g.moveTo(-0.72 * s, -0.9 * s);
      g.lineTo(-0.48 * s, -1.31 * s);
      g.lineTo(-0.08 * s, -1.31 * s);
      g.lineTo(-0.08 * s, -0.9 * s);
      g.moveTo(0.04 * s, -0.9 * s);
      g.lineTo(0.04 * s, -1.31 * s);
      g.lineTo(0.34 * s, -1.31 * s);
      g.lineTo(0.68 * s, -0.9 * s);
      g.fill();
      F.round(1.36 * s, -0.8 * s, 0.16 * s, 0.17 * s, 0.05 * s);
      g.fillStyle = '#fff2b8';
      g.fill();
      g.fillStyle = '#00000022';
      g.fillRect(-1.46 * s, -0.5 * s, 2.92 * s, 0.16 * s);
      for (const w of [-0.9, 0.9]) {
        F.disc(w * s, -0.34 * s, 0.37 * s, '#16181d');
        F.disc(w * s, -0.34 * s, 0.18 * s, '#cfd5dd');
        g.strokeStyle = '#6b7280';
        g.lineWidth = 0.05 * s;
        const q = o.run / 0.37;
        g.beginPath();
        g.moveTo((w - Math.cos(q) * 0.17) * s, (-0.34 - Math.sin(q) * 0.17) * s);
        g.lineTo((w + Math.cos(q) * 0.17) * s, (-0.34 + Math.sin(q) * 0.17) * s);
        g.stroke();
      }
    } else {
      g.rotate(Math.max(-0.4, Math.min(0.4, -(o.up ?? 0) * 0.04)));
      const f = Math.sin(o.flap);
      g.fillStyle = '#1d4e9e';
      g.beginPath();
      g.moveTo(-0.6 * s, -0.45 * s);
      g.lineTo(-1.25 * s, -0.72 * s);
      g.lineTo(-1.15 * s, -0.3 * s);
      g.fill();
      g.fillStyle = main ?? '#2f7de1';
      g.beginPath();
      g.ellipse(0, -0.45 * s, 0.76 * s, 0.4 * s, 0, 0, 6.29);
      g.fill();
      g.fillStyle = '#eef6ff';
      g.beginPath();
      g.ellipse(0.12 * s, -0.33 * s, 0.52 * s, 0.24 * s, 0, 0, 6.29);
      g.fill();
      F.disc(0.58 * s, -0.7 * s, 0.3 * s, main ?? '#2f7de1');
      g.fillStyle = '#ffb020';
      g.beginPath();
      g.moveTo(0.84 * s, -0.8 * s);
      g.lineTo(1.2 * s, -0.66 * s);
      g.lineTo(0.84 * s, -0.57 * s);
      g.fill();
      F.disc(0.68 * s, -0.76 * s, 0.09 * s, '#fff');
      F.disc(0.7 * s, -0.76 * s, 0.05 * s, '#101318');
      g.fillStyle = '#174589';
      g.beginPath();
      g.moveTo(0.28 * s, -0.5 * s);
      g.quadraticCurveTo(-0.1 * s, (-0.5 - f * 1.1) * s, -0.72 * s, (-0.5 - f * 0.85) * s);
      g.quadraticCurveTo(-0.4 * s, (-0.4 - f * 0.2) * s, -0.25 * s, -0.36 * s);
      g.fill();
    }
    g.restore();
  }
  #top(who, x, y, s, o) {
    // from above; face as an angle, 0 up the screen
    const { g } = this.flat,
      F = this.flat,
      main = o.hue === undefined ? null : `hsl(${o.hue * 360},65%,52%)`,
      k = 1 + o.h * 0.045,
      lift = o.h * 0.4 * s;
    g.save();
    g.translate(x + o.h * 0.35 * s + 0.1 * s, y + o.h * 0.3 * s + 0.14 * s);
    g.rotate(-o.face);
    g.fillStyle = '#00000038';
    g.beginPath();
    if (who === 'car') g.rect(-0.85 * s, -1.5 * s, 1.7 * s, 3 * s);
    else g.ellipse(0, 0, (who === 'wings' ? 1.2 : 0.42) * s, 0.42 * s, 0, 0, 6.29);
    g.fill();
    g.restore();
    g.save();
    g.translate(x, y - lift);
    g.rotate(-o.face);
    g.scale(k, k);
    g.lineCap = 'round';
    if (who === 'foot') {
      const a = o.still ? 0 : Math.sin(o.run * 2) * 0.3;
      for (const q of [-1, 1]) {
        g.fillStyle = '#26344a';
        g.beginPath();
        g.ellipse(q * 0.16 * s, -q * a * s, 0.12 * s, 0.2 * s, 0, 0, 6.29);
        g.fill();
        g.strokeStyle = main ?? '#c24a22';
        g.lineWidth = 0.15 * s;
        g.beginPath();
        g.moveTo(q * 0.34 * s, 0);
        g.lineTo(q * 0.4 * s, (q * a * 0.9 - 0.12) * s);
        g.stroke();
        F.disc(q * 0.4 * s, (q * a * 0.9 - 0.16) * s, 0.085 * s, '#f0b98d');
      }
      g.fillStyle = main ?? '#d9572b';
      g.beginPath();
      g.ellipse(0, 0, 0.42 * s, 0.24 * s, 0, 0, 6.29);
      g.fill();
      g.strokeStyle = main ?? '#ffd166';
      g.lineWidth = 0.13 * s;
      g.beginPath();
      g.moveTo(0, 0.12 * s);
      g.quadraticCurveTo(
        0.1 * Math.sin(this.t * 8) * s,
        0.36 * s,
        0.14 * Math.sin(this.t * 8 + 1) * s,
        (o.still ? 0.4 : 0.66) * s,
      );
      g.stroke();
      F.disc(0, -0.03 * s, 0.23 * s, '#4a2c1a');
      F.disc(0, -0.14 * s, 0.15 * s, '#f0b98d');
      g.fillStyle = '#4a2c1a';
      g.beginPath();
      g.arc(0, -0.03 * s, 0.225 * s, 0, Math.PI);
      g.fill();
      F.disc(0, -0.02 * s, 0.17 * s, '#4a2c1a');
    } else if (who === 'car') {
      g.fillStyle = '#16181d';
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        g.save();
        g.translate(a * 0.82 * s, b * 0.95 * s);
        if (b < 0) g.rotate(-(o.steer ?? 0) * 0.4);
        g.fillRect(-0.14 * s, -0.36 * s, 0.28 * s, 0.72 * s);
        g.restore();
      }
      g.fillStyle = main ?? '#e23b2e';
      F.round(-0.84 * s, -1.55 * s, 1.68 * s, 3.1 * s, 0.35 * s);
      g.fill();
      g.fillStyle = '#20303f';
      F.round(-0.66 * s, -0.72 * s, 1.32 * s, 1.75 * s, 0.22 * s);
      g.fill();
      g.fillStyle = main ?? '#f0584c';
      F.round(-0.58 * s, -0.3 * s, 1.16 * s, 0.95 * s, 0.16 * s);
      g.fill();
      g.fillStyle = '#fff2b8';
      for (const q of [-1, 1]) {
        F.round((q * 0.58 - 0.17) * s, -1.55 * s, 0.34 * s, 0.17 * s, 0.05 * s);
        g.fill();
      }
    } else {
      const f = 0.75 + 0.25 * Math.sin(o.flap);
      g.fillStyle = '#1d4e9e';
      for (const q of [-1, 1]) {
        g.beginPath();
        g.moveTo(q * 0.15 * s, -0.35 * s);
        g.quadraticCurveTo(q * 1.0 * f * s, -0.55 * s, q * 1.55 * f * s, 0.12 * s);
        g.quadraticCurveTo(q * 0.8 * f * s, 0.18 * s, q * 0.15 * s, 0.35 * s);
        g.fill();
      }
      g.beginPath();
      g.moveTo(0, 0.4 * s);
      g.lineTo(-0.32 * s, 1.05 * s);
      g.lineTo(0.32 * s, 1.05 * s);
      g.fill();
      g.fillStyle = main ?? '#2f7de1';
      g.beginPath();
      g.ellipse(0, 0, 0.3 * s, 0.72 * s, 0, 0, 6.29);
      g.fill();
      F.disc(0, -0.68 * s, 0.25 * s, main ?? '#4a93ee');
      g.fillStyle = '#ffb020';
      g.beginPath();
      g.moveTo(-0.1 * s, -0.88 * s);
      g.lineTo(0, -1.2 * s);
      g.lineTo(0.1 * s, -0.88 * s);
      g.fill();
    }
    g.restore();
  }
  #foe(f, x, y, s, side) {
    if (f.hp <= 0 && f.gone > 0.25) return;
    const F = this.flat,
      { g } = F,
      k = (f.hp > 0 ? 1 + f.hit * 1.4 : 1 - f.gone * 4) * s,
      right = Math.sin(f.face) > 0 ? -1 : 1,
      white = f.hit > 0.12;
    g.save();
    g.translate(x, y);
    if (!side) {
      g.fillStyle = '#00000038';
      g.beginPath();
      g.ellipse(0.15 * s, 0.25 * s, 0.6 * k, 0.5 * k, 0, 0, 6.29);
      g.fill();
    }
    if (f.kind === 'crawl') {
      const q = 1 + 0.08 * Math.sin(f.t * 9),
        cy = side ? -0.48 * k : 0;
      g.fillStyle = '#8f1d3d';
      if (side)
        for (let i = -1; i < 2; i++) {
          g.beginPath();
          g.ellipse((i * 0.4 + 0.08 * Math.sin(f.t * 9 + i)) * k, -0.1 * k, 0.17 * k, 0.13 * k, 0, 0, 6.29);
          g.fill();
        }
      g.fillStyle = white ? '#fff' : INK.foe;
      g.beginPath();
      g.ellipse(0, cy, 0.66 * k, (side ? 0.5 : 0.62) * q * k, 0, 0, 6.29);
      g.fill();
      g.fillStyle = '#ffd9c2';
      for (const a of [-1, 1]) {
        g.beginPath();
        g.moveTo((a * 0.36 - 0.12) * k, cy - 0.36 * k);
        g.lineTo(a * 0.5 * k, cy - 0.82 * k);
        g.lineTo((a * 0.36 + 0.12) * k, cy - 0.32 * k);
        g.fill();
      }
      const ex = side ? right * 0.2 : -Math.sin(f.face) * 0.25,
        ey = side ? -0.1 : -Math.cos(f.face) * 0.25;
      for (const a of [-1, 1]) {
        F.disc((ex + a * 0.2) * k, cy + ey * k, 0.17 * k, '#fff');
        F.disc((ex * 1.25 + a * 0.2) * k, cy + ey * 1.2 * k, 0.085 * k, '#14070d');
      }
    } else {
      const cy = side ? -0.6 * k : 0;
      if (side) {
        g.strokeStyle = '#5a2bc0';
        g.lineWidth = 0.1 * k;
        for (let i = -1; i < 2; i++) {
          g.beginPath();
          g.moveTo(i * 0.22 * k, -0.25 * k);
          g.quadraticCurveTo((i * 0.25 + 0.1 * Math.sin(f.t * 5 + i)) * k, 0, i * 0.2 * k, 0.25 * k);
          g.stroke();
        }
      }
      F.disc(0, cy, 0.52 * k, white ? '#fff' : INK.float);
      g.strokeStyle = '#d9c8ff';
      g.lineWidth = 0.09 * k;
      g.beginPath();
      g.ellipse(0, cy, 0.8 * k, (side ? 0.2 : 0.8) * k, 0.12, 0, 6.29);
      g.stroke();
      const ex = side ? right * 0.17 : -Math.sin(f.face) * 0.2,
        ey = side ? 0 : -Math.cos(f.face) * 0.2;
      F.disc(ex * k, cy + ey * k, 0.25 * k, '#fff');
      F.disc(ex * 1.45 * k, cy + ey * 1.45 * k, 0.12 * k, '#ff4d2e');
    }
    g.restore();
  }
  // Drawn upright, for the side
  #grow(kind, x, y, s, a) {
    const F = this.flat,
      { g } = F,
      tri = (w, h, b, c) => {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(x - w * s, y - b * s);
        g.lineTo(x, y - (b + h) * s);
        g.lineTo(x + w * s, y - b * s);
        g.fill();
      },
      bar = (x0, y0, w, h, c, r = 0.2) => {
        g.fillStyle = c;
        F.round(x + x0 * s, y - (y0 + h) * s, w * s, h * s, r * s);
        g.fill();
      };
    if (kind === 'cactus') {
      bar(-0.28, 0, 0.56, 3.2, '#4d7a3a', 0.28);
      bar(0.2, 1.3, 0.9, 0.32, '#4d7a3a', 0.15);
      bar(0.82, 1.3, 0.34, 1.4, '#4d7a3a', 0.17);
      bar(-1.0, 0.9, 0.9, 0.3, '#4d7a3a', 0.15);
      bar(-1.0, 0.9, 0.32, 1.1, '#4d7a3a', 0.16);
      bar(-0.06, 0.2, 0.07, 2.7, '#6c9a53', 0.03);
    } else if (kind === 'rock') {
      g.fillStyle = LOOK[this.sim.mix.world].rock;
      g.beginPath();
      g.moveTo(x - 1.3 * s, y);
      g.lineTo(x - 0.95 * s, y - 0.8 * s);
      g.lineTo(x - 0.1 * s, y - 1.25 * s);
      g.lineTo(x + 0.8 * s, y - 0.8 * s);
      g.lineTo(x + 1.35 * s, y);
      g.fill();
      g.fillStyle = '#ffffff26';
      g.beginPath();
      g.moveTo(x - 0.95 * s, y - 0.8 * s);
      g.lineTo(x - 0.1 * s, y - 1.25 * s);
      g.lineTo(x - 0.25 * s, y - 0.4 * s);
      g.fill();
    } else if (kind === 'tree') {
      bar(-0.18, 0, 0.36, 2.4, '#6a4a30', 0.1);
      for (const [a1, b, r, c] of [
        [-0.8, 2.7, 1, '#3f7f2d'],
        [0.85, 2.6, 0.95, '#3f7f2d'],
        [0, 3.4, 1.35, '#4c8f35'],
        [-0.35, 3.8, 0.7, '#64ab46'],
      ])
        F.disc(x + a1 * s, y - b * s, r * s, c);
    } else if (kind === 'bush')
      for (const [a1, b, r, c] of [
        [-0.5, 0.35, 0.5, '#3d7a2c'],
        [0.55, 0.3, 0.48, '#3d7a2c'],
        [0, 0.55, 0.62, '#4f9238'],
      ])
        F.disc(x + a1 * s, y - b * s, r * s, c);
    else if (kind === 'pine') {
      bar(-0.15, 0, 0.3, 1, '#5b4030', 0.05);
      for (let i = 0; i < 4; i++) {
        tri(1.5 - i * 0.32, 1.7, 0.8 + i * 0.95, i % 2 ? '#2f5f4a' : '#28503f');
        tri(0.62 - i * 0.12, 0.72, 1.78 + i * 0.95, '#f3f8fc');
      }
    } else if (kind === 'palm') {
      const d = Math.cos(a) > 0 ? 1 : -1;
      g.strokeStyle = '#8d6a42';
      g.lineWidth = 0.32 * s;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 0.2 * d * s, y - 2.6 * s, x + 1.3 * d * s, y - 4.5 * s);
      g.stroke();
      for (let i = 0; i < 7; i++) {
        const q = -2.9 + i * 0.45,
          l = 1.9;
        g.strokeStyle = i % 2 ? '#3f8f3a' : '#57ad4a';
        g.lineWidth = 0.26 * s;
        g.beginPath();
        g.moveTo(x + 1.3 * d * s, y - 4.5 * s);
        g.quadraticCurveTo(
          x + (1.3 * d + Math.cos(q) * l * 0.7) * s,
          y - (4.5 - Math.sin(q) * l * 0.5 + 0.7) * s,
          x + (1.3 * d + Math.cos(q) * l) * s,
          y - (4.1 - Math.sin(q) * l * 0.35) * s,
        );
        g.stroke();
      }
    } else if (kind === 'lamp') {
      bar(-0.06, 0, 0.12, 5.2, '#2b3138', 0.05);
      bar(-0.06, 5.1, 1.1, 0.1, '#2b3138', 0.05);
      bar(0.7, 4.98, 0.5, 0.14, '#ffe9b0', 0.06);
    }
  }
  #growTop(q, x, y, s, shade) {
    const F = this.flat,
      { g } = F,
      tall = { tree: 3, pine: 3, palm: 3.4, cactus: 2, bush: 0.5, rock: 0.6, lamp: 0 }[q.kind],
      [a, b] = shade(tall * 0.6),
      blob = (dx, dy, r, c) => F.disc(x + dx * s, y + dy * s, r * s, c);
    if (tall)
      F.disc(
        x + a,
        y + b,
        { tree: 1.7, pine: 1.4, palm: 1.6, cactus: 0.5, bush: 0.8, rock: 1.1 }[q.kind] * s,
        '#0000002b',
      );
    if (q.kind === 'tree') {
      blob(0, 0, 1.75, '#3b7729');
      blob(-0.35, -0.35, 1.3, '#4c8f35');
      blob(-0.6, -0.6, 0.75, '#66ad48');
    } else if (q.kind === 'pine') {
      for (let i = 0; i < 4; i++) {
        g.fillStyle = ['#28503f', '#3a6b55', '#dfeaf3', '#ffffff'][i];
        g.beginPath();
        for (let k = 0; k < 16; k++) {
          const r = (1.5 - i * 0.38) * (k % 2 ? 0.72 : 1) * s,
            w = k * 0.3927 + q.a;
          g.lineTo(x + Math.cos(w) * r, y + Math.sin(w) * r);
        }
        g.fill();
      }
    } else if (q.kind === 'palm') {
      g.lineCap = 'round';
      for (let k = 0; k < 8; k++) {
        const w = q.a + k * 0.785;
        g.strokeStyle = k % 2 ? '#3f8f3a' : '#57ad4a';
        g.lineWidth = 0.42 * s;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(w) * 1.7 * s, y + Math.sin(w) * 1.7 * s);
        g.stroke();
      }
      blob(0, 0, 0.3, '#86653f');
    } else if (q.kind === 'cactus') {
      blob(0, 0, 0.42, '#3f6a2e');
      blob(-0.08, -0.08, 0.28, '#5f9147');
      blob(0.75, 0.1, 0.24, '#4d7a3a');
      blob(-0.65, -0.1, 0.22, '#4d7a3a');
    } else if (q.kind === 'bush') {
      blob(0, 0, 0.85, '#3d7a2c');
      blob(-0.2, -0.2, 0.55, '#58a03e');
    } else if (q.kind === 'rock') {
      g.fillStyle = LOOK[this.sim.mix.world].rock;
      g.beginPath();
      for (let k = 0; k < 7; k++) {
        const w = k * 0.8976 + q.a,
          r = (0.85 + 0.35 * hash(k, Math.round(q.a * 100), 98)) * s;
        g.lineTo(x + Math.cos(w) * r, y + Math.sin(w) * r);
      }
      g.fill();
      blob(-0.2, -0.22, 0.55, '#ffffff22');
    } else {
      g.fillStyle = '#2b3138';
      g.fillRect(x, y - 0.06 * s, 0.9 * s, 0.12 * s);
      blob(0.9, 0, 0.2, '#ffe9b0');
    }
  }
}
