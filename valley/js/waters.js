// The river, its falls and pools, the high fall off the western cliff, and the white air that hangs about them.
import { Water, Puffs } from 'base/water.js';
import { hash, smooth } from 'base/random.js';
import { END, FALLS, SIDE, brook, river, half, level, lip, middle, floorWide } from './land.js';
import { TOUCH } from 'base/stage.js';

const REACH = 192;
export class Waters {
  constructor(stage) {
    this.stage = stage;
    const w = (this.w = new Water(stage)),
      spray = (this.spray = new Puffs(stage, TOUCH ? 70 : 110, 10));
    this.reaches = new Map();
    this.marks = []; // marks: where falling water can be heard
    for (const [f, h] of FALLS) {
      const big = h > 20,
        rx = river(f),
        hw = half(f) + (big ? 4 : 2),
        n = big ? 46 : 18,
        edge = [];
      for (let i = 0; i < n; i++) {
        const u = ((i / (n - 1)) * 2 - 1) * hw,
          z = lip(f, h, u);
        edge.push([rx + u, level(z - 3, u) + 0.12, z + 0.5]);
      }
      const drop = level(f - 60) - level(f + 40) - 60 * 0 + 0.8;
      w.fall(edge, drop, [0, 1], big ? 13 : 2.6, big ? 0.8 : 0.95, 0.2, 0.02);
      w.fall(
        edge.map(([x, y, z]) => [x, y - 0.4, z + 0.4]),
        drop,
        [0, 1],
        big ? 9 : 1.4,
        0.95,
        0.7,
        0.0,
      );
      const foot = level(f + 40);
      this.marks.push({ x: rx, y: foot + h * 0.3, z: f + 8, loud: big ? 1 : 0.35, r: big ? 130 : 26 });
      for (let i = 0; i < (big ? 26 : 5); i++) {
        const u = (hash(i, 3, 90) * 2 - 1) * hw * 0.95;
        spray.add({
          x: rx + u,
          y: foot + (big ? 1 : 0.2),
          z: lip(f, h, u) + (big ? 15 + 12 * hash(i, 4, 90) : 3.4),
          w: big ? 13 + 9 * hash(i, 5, 90) : 3.2,
          h: big ? 9 + 7 * hash(i, 6, 90) : 1.5,
          thick: big ? 0.3 : 0.22,
          climb: big ? 26 : 1.6,
          far: big ? 5000 : 260,
          seed: hash(i, 7, 90),
        });
      }
    }
    {
      const s = SIDE,
        top = s.pool + s.high - 3.4,
        edge = Array.from({ length: 9 }, (_, i) => [s.x - 5.5, top, s.z - 4 + i]),
        drop = s.high - 3;
      w.fall(edge, drop, [1, 0], 9, 0.72, 0.1, 0.9);
      w.fall(
        edge.map(([x, y, z]) => [x - 0.3, y - 0.2, z * 0.7 + s.z * 0.3]),
        drop,
        [1, 0],
        7,
        0.92,
        0.55,
        0.35,
      );
      w.disc(s.x + 6, s.pool, s.z, s.r + 6, (x, z) => 0.75 * Math.exp(-((x + 3) ** 2 + z * z) / 60));
      this.marks.push({ x: s.x + 5, y: s.pool + 14, z: s.z, loud: 0.8, r: 70 });
      for (let i = 0; i < 12; i++)
        spray.add({
          x: s.x + 4 + 7 * hash(i, 1, 91),
          y: s.pool + 0.5,
          z: s.z + (hash(i, 2, 91) - 0.5) * 16,
          w: 6 + 5 * hash(i, 3, 91),
          h: 5 + 4 * hash(i, 4, 91),
          thick: 0.26,
          climb: 15,
          far: 2500,
          seed: hash(i, 5, 91),
        });
      const rows = [];
      for (let i = 1; i < brook.length; i++)
        for (let k = 0; k < 6; k++) {
          const a = brook[i - 1],
            b = brook[i],
            t = k / 6,
            m = (p, q) => p + (q - p) * t,
            y = m(a[2], b[2]);
          rows.push({
            x: m(a[0], b[0]),
            z: m(a[1], b[1]),
            y: () => y,
            half: m(a[3], b[3]),
            dx: b[0] - a[0],
            dz: b[1] - a[1],
            speed: 2.2,
            white: () => 0.18,
          });
        }
      w.ribbon(rows, 7, 2);
    }
    // clouds caught against the slopes
    this.banks = new Puffs(stage, TOUCH ? 22 : 34, 6);
    this.bankList = [];
    for (let i = 0; i < 40; i++) {
      const side = i % 2 ? 1 : -1,
        z = -5200 + i * 230 + 160 * hash(i, 1, 92),
        off = floorWide(z) + 420 + 900 * hash(i, 2, 92);
      this.bankList.push({
        x: middle(z) + side * off,
        z,
        z0: z,
        y: 250 + 330 * hash(i, 3, 92) - 0.006 * z,
        w: 210 + 260 * hash(i, 4, 92),
        h: 34 + 46 * hash(i, 5, 92),
        base: 0.4 + 0.4 * hash(i, 6, 92),
        thick: 0,
        seed: hash(i, 7, 92),
      });
    }
    this.banks.add(...this.bankList);
    // mist lying along the river
    this.low = new Puffs(stage, TOUCH ? 14 : 24, 9);
    this.lowList = [];
    for (let i = 0; i < 24; i++)
      this.lowList.push({
        k: i,
        x: 0,
        y: 0,
        z: 0,
        w: 26 + 26 * hash(i, 1, 93),
        h: 2.6 + 2.6 * hash(i, 2, 93),
        thick: 0,
        seed: hash(i, 3, 93),
      });
    this.low.add(...this.lowList);
  }
  #reach(i) {
    const z0 = i * REACH,
      z1 = Math.min(END, z0 + REACH),
      Z = [];
    for (let z = z0; z <= z1; z += 4) Z.push(z);
    for (const [f, h] of FALLS)
      if (f > z0 - 60 && f < z1 + 60)
        for (let z = f - (h > 20 ? 30 : 6); z < f + 5; z += 0.8) if (z > z0 && z < z1) Z.push(z);
    Z.sort((a, b) => a - b);
    return this.w.ribbon(
      Z.map(z => {
        const x = river(z),
          e = 0.5;
        let white = () => 0,
          speed = 1.0 + 7 / half(z);
        for (const [f, h] of FALLS) {
          const big = h > 20,
            q = z - f;
          if (q > -8 && q < (big ? 90 : 26)) {
            const s = big ? 34 : 9;
            white = u => {
              const t = z - lip(f, h, u) - (big ? 10 : 2);
              return Math.abs(z - lip(f, h, u)) < (big ? 4 : 2.5)
                ? 1
                : t < -8
                  ? 0
                  : Math.min(1, Math.exp(-((t / s) ** 2)) * 1.05);
            };
            speed = 2.4;
          }
        }
        return {
          x,
          z,
          y: u => level(z, u),
          half: half(z),
          dx: river(z + e) - river(z - e),
          dz: 2 * e,
          speed,
          white,
          across: true,
        };
      }),
      15,
      4,
    );
  }
  update(dt, st, mist) {
    const { stage } = this,
      c = Math.floor(st.z / REACH);
    if (c !== this.c) {
      this.c = c;
      const keep = new Set();
      for (let i = c - 11; i <= c + 11; i++) if (i * REACH < END) keep.add(i);
      for (const [i, e] of this.reaches)
        if (!keep.has(i)) {
          stage.take(e);
          e.object.geometry.dispose();
          this.reaches.delete(i);
        }
      for (const i of keep) if (!this.reaches.has(i)) this.reaches.set(i, this.#reach(i));
    }
    const t = stage.U.uTime.value;
    for (const b of this.bankList) {
      b.z = b.z0 + ((t * 1.6 + b.seed * 400) % 700) - 350;
      b.thick =
        b.base *
        Math.min(1, 0.45 + 0.5 * mist) *
        smooth(350, 180, Math.abs(((t * 1.6 + b.seed * 400) % 700) - 350));
    }
    for (const p of this.lowList) {
      const k = Math.round((st.z - 300) / 36) + p.k,
        z = k * 36 + 20 * hash(k, 5, 94);
      p.x = river(z) + (hash(k, 6, 94) - 0.5) * half(z) * 1.6;
      p.z = z;
      p.y = level(z) + p.h * 0.45;
      p.thick = z > END ? 0 : 0.34 * smooth(0.55, 2.2, mist) * smooth(320, 220, Math.abs(z - st.z));
    }
  }
}
