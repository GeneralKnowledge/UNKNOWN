// What stood here before anyone who lives here now, as it is after a thousand years of being walked on, leaned on, camped in, fought
// over, written on and carried off. Everything is in its own frame: y 0 is the ground, +z faces the town that has been taking it.
import { Mason } from 'base/blocks.js';
import { OLD, WOOD, IRON, BURNT, cloth } from 'base/homes.js';
import { stair, jamb, quarried, takings } from 'base/worn.js';
import { hash, smooth } from 'base/random.js';

const wall = (b, x, y, z, w, h, d, o = {}) => b.block(x, y, z, w, h, d, { mat: OLD, course: 0.62, ...o });
const fire = (b, x, y, z, s) => {
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + s;
    b.block(x + Math.cos(a) * 0.5, y - 0.1, z + Math.sin(a) * 0.5, 0.3, 0.24, 0.26, {
      mat: 0,
      yaw: a,
      tx: 0.8,
      tz: 0.8,
      solid: false,
    });
  }
  b.block(x, y, z, 0.6, 0.08, 0.12, { mat: BURNT, yaw: s, solid: false }).block(
    x,
    y + 0.03,
    z,
    0.5,
    0.08,
    0.1,
    { mat: BURNT, yaw: s + 1.3, solid: false },
  );
}; // somebody slept here
// An arch between two piers, in wedges. Those near the top may have gone.
function arch(b, X, Z, yaw, y, r, d, lost = 0, seed = 1) {
  const n = 9,
    c = Math.cos(yaw),
    s = Math.sin(yaw),
    at = (u, v, q) => [X + u * c + q * s, y + v, Z - u * s + q * c];
  for (let i = 0; i < n; i++) {
    if (hash(i, seed, 601) < lost) continue;
    const a = (Math.PI * i) / n,
      e = (Math.PI * (i + 1)) / n - 0.012,
      r1 = r + 0.75;
    b.hex(
      [
        at(Math.cos(a) * r, Math.sin(a) * r, -d / 2),
        at(Math.cos(e) * r, Math.sin(e) * r, -d / 2),
        at(Math.cos(e) * r, Math.sin(e) * r, d / 2),
        at(Math.cos(a) * r, Math.sin(a) * r, d / 2),
        at(Math.cos(a) * r1, Math.sin(a) * r1, -d / 2),
        at(Math.cos(e) * r1, Math.sin(e) * r1, -d / 2),
        at(Math.cos(e) * r1, Math.sin(e) * r1, d / 2),
        at(Math.cos(a) * r1, Math.sin(a) * r1, d / 2),
      ],
      { mat: OLD, seed: hash(i, seed, 602) },
    );
  }
}

const MAKE = {
  // A place for thousands to sit round something. The side nearest the town is down to its footings, and that is where the town's walls came from.
  ring(b, q, g) {
    const R = 37,
      n = 34,
      up = 5.4,
      tiers = 3,
      k = (q.seed * 99) | 0;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * 6.283,
        toward = Math.sin(a),
        left = Math.max(
          0.04,
          Math.min(
            1,
            0.62 - 0.72 * toward + 0.3 * (hash(i >> 1, k, 611) - 0.5) + 0.16 * (hash(i, k, 612) - 0.5),
          ),
        ),
        yaw = Math.PI / 2 - a,
        x = Math.cos(a) * R,
        z = Math.sin(a) * R,
        w = (6.283 * R) / n,
        high = left * tiers,
        C = Math.cos(yaw),
        S = Math.sin(yaw),
        P = (u, v) => [x + u * C + v * S, z - u * S + v * C];
      for (let t = 0; t < tiers; t++) {
        const f = Math.max(0, Math.min(1, high - t));
        if (f < 0.08) break;
        const y = t * up,
          h = f * up,
          base = t ? y : g(x, z) - 0.8;
        for (const s of [-1, 1]) {
          const [px, pz] = P(s * (w / 2 - 0.55), 0);
          b.block(px, base, pz, 1.1, y + Math.min(h, f > 0.72 ? 2.36 : 3.0) - base, 3.2, {
            mat: OLD,
            course: 0.62,
            yaw,
            seed: hash(i, t, k),
            glyph: t ? 0 : 1,
          });
        } // piers
        if (f > 0.72) {
          arch(b, x, z, yaw, y + 2.34, w / 2 - 1.1, 3.2, t === tiers - 1 ? 0.25 : 0.04, i * 7 + t);
          const [bx, bz] = P(0, 0);
          b.block(bx, y + 4.65, bz, w + 0.05, 0.75, 3.6, {
            mat: OLD,
            course: 0,
            yaw,
            seed: hash(i, t, k + 1),
          });
        } else if (f > 0.4) {
          const [ex, ez] = P((hash(i, t, 613) - 0.5) * w * 0.5, 0);
          b.block(ex, y + 2.9, ez, w * 0.35, h - 2.9, 3, { mat: OLD, course: 0.62, yaw, tx: 0.6, seed: 0.3 });
        }
      }
      if (high > 0.75)
        for (let s = 0; s < 6; s++) {
          const rr = R - 3.4 - s * 1.7,
            y1 = 4.3 - s * 0.66;
          if (hash(i, s, 614) < 0.14 + 0.5 * smooth(0.6, -0.2, left)) continue;
          const [sx, sz] = [Math.cos(a) * rr, Math.sin(a) * rr],
            ww = (6.283 * rr) / n;
          b.block(sx, g(sx, sz) - 0.6, sz, ww + 0.02, y1 + 0.6 - g(sx, sz), 1.72, {
            mat: OLD,
            course: 0.62,
            yaw,
            seed: hash(i, s, k + 3),
          });
        } // where they sat, worn into dishes
      if (left < 0.5)
        for (let s = 0; s < 3; s++)
          if (hash(i, s, 615) < 0.6) {
            const rr = R + (hash(i, s, 616) - 0.4) * 9,
              aa = a + (hash(i, s, 617) - 0.5) * 0.2,
              X = Math.cos(aa) * rr,
              Z = Math.sin(aa) * rr;
            b.block(X, g(X, Z) - 0.15, Z, 0.7 + 0.6 * hash(i, s, 618), 0.45, 0.6, {
              mat: OLD,
              yaw: 6 * hash(i, s, 619),
              roll: (hash(i, s, 620) - 0.5) * 0.6,
              tx: 0.92,
              tz: 0.92,
            });
          }
    }
    takings(b, 9, g(9, 48), 47, 0.3, k);
    takings(b, -13, g(-13, 45), 44, 2.6, k + 5);
    fire(b, 4, g(4, -6), -6, 1);
    for (const x of [-7, 3, 15])
      b.block(x, g(x, 40) - 0.2, 40, 0.12, 7, 0.12, { mat: WOOD, roll: (0.05 * x) / 7, solid: false });
    b.block(-2, 6.4, 40, 11, 0.12, 0.12, { mat: WOOD, roll: 0.05, solid: false }).block(
      -2,
      3.1,
      40.2,
      10.6,
      0.08,
      0.9,
      { mat: WOOD, solid: false },
    ); // the scaffold they take it down from
  },
  hall(b, q, g) {
    const k = (q.seed * 99) | 0,
      W = 15,
      L = 24;
    stair(b, -5, 5, g(0, L + 3) - 0.05, 1.6, -(L + 4.2), -L, 8, {
      use: 0.95,
      keep: q.seed > 0.5 ? 0.6 : -0.6,
      seed: k + 1,
      under: 1.4,
    }); // it faces away from the town, so that side is still whole
    wall(b, 0, -1.4, 0, W * 2, 3.0, L * 2, { seed: 0.2 });
    for (const s of [-1, 1])
      for (let i = 0; i < 7; i++) {
        const z = -L + 2.6 + (i * (L * 2 - 5.2)) / 6,
          h = i > 3 ? 1.2 + 4 * hash(i, s + 2, k) : 6.4 + 2.6 * (hash(i, s + 2, k) - 0.3);
        b.pillar(s * (W - 3), 1.6, z, 0.95, 0.8, Math.min(9, h), {
          mat: OLD,
          course: 0.9,
          seed: hash(i, s + 5, k),
        });
        if (i < 3 && hash(i, s, 621) > 0.35)
          wall(b, s * (W - 3), 1.6 + Math.min(9, h), z + 3.3, 1.7, 0.95, 6.6, { course: 0 });
      }
    quarried(b, -W, L - 0.8, W, L - 0.8, 1.6, 7.5, 1.5, {
      left: u => 0.08 + 0.35 * Math.abs(u - 0.5),
      seed: k + 2,
      rest: g,
    });
    quarried(b, -W + 0.7, -L + 14, -W + 0.7, L - 1, 1.6, 7.5, 1.4, {
      left: u => 0.85 - 0.75 * u,
      seed: k + 3,
      rest: g,
    });
    quarried(b, W - 0.7, -L + 10, W - 0.7, L - 1, 1.6, 7.5, 1.4, {
      left: u => 0.7 - 0.66 * u,
      seed: k + 4,
      rest: g,
    });
    for (let i = 0; i < 11; i++) {
      const x = (hash(i, 1, k) - 0.5) * 20,
        z = (hash(i, 2, k) - 0.3) * 34;
      b.block(x, 1.5, z, 1.3 + hash(i, 3, k), 0.8, 1.2, {
        mat: OLD,
        yaw: 6 * hash(i, 4, k),
        roll: (hash(i, 5, k) - 0.5) * 0.5,
        tx: 0.92,
        tz: 0.94,
      });
    }
    fire(b, 5, 1.62, -8, 2);
    takings(b, -4, g(-4, L + 7), L + 6, 0.4, k);
  },
  wall(b, q, g) {
    // too long to have been worth finishing, and too heavy to take all of
    const k = (q.seed * 99) | 0;
    quarried(b, -33, 0, -3.4, 0, 0, 6.2, 2.6, {
      left: u => 0.25 + 0.75 * smooth(0, 0.7, u) * (0.75 + 0.5 * hash((u * 9) | 0, k, 631)),
      seed: k + 1,
      rest: g,
    });
    quarried(b, 3.4, 0, 33, 0, 0, 6.2, 2.6, {
      left: u => 0.95 - 0.8 * smooth(0.25, 1, u),
      seed: k + 2,
      rest: g,
    });
    for (const s of [-1, 1]) jamb(b, s * 2.6, -0.4, 0, 1.7, 5.4, 3, -s, { chips: 1, seed: k + s });
    b.block(0, 5, 0, 7.4, 1.1, 2.9, { mat: OLD, course: 0, seed: 0.4 });
    stair(b, -14, -11.4, 0, 5.2, 1.4, 8.6, 14, { use: 0.9, keep: 0.8, seed: k + 3 });
    for (const z of [-0.2, 0.3])
      b.block(0, g(0, 0) - 0.42, z * 8, 5, 0.5, 3.6, { mat: OLD, course: 0, seed: 0.7 + z * 0.1 });
    fire(b, 9, g(9, 2.6), 2.6, 1);
    b.block(8, g(8, 3) - 0.1, 4.6, 0.09, 2.4, 0.09, { mat: WOOD, roll: 0.2, solid: false }).block(
      11,
      g(11, 3) - 0.1,
      4.6,
      0.09,
      2.2,
      0.09,
      { mat: WOOD, roll: -0.1, solid: false },
    );
    b.hex(
      [
        [7.4, 2.9, 1.3],
        [11.4, 2.7, 1.3],
        [11.3, 2.1, 4.7],
        [7.6, 2.2, 4.7],
        [7.4, 2.93, 1.3],
        [11.4, 2.73, 1.3],
        [11.3, 2.13, 4.7],
        [7.6, 2.23, 4.7],
      ],
      { mat: 10 + ((k * 7) % 16), glyph: 1 + (k % 9), solid: false },
    ); // an awning somebody left tied to it
  },
  gate(b, q, g) {
    // a great doorway with nothing on either side
    const k = (q.seed * 99) | 0;
    for (const s of [-1, 1]) {
      wall(b, s * 6.6, -1, 0, 4.6, 12 + s * 2.4 * q.seed, 5.4, {
        tx: 0.9,
        tz: 0.86,
        glyph: 1,
        seed: hash(k, s + 1, 632),
      });
      jamb(b, s * 3.5, -0.4, 0, 1.6, 7.4, 5.0, -s, { chips: 1, seed: k + s * 3 });
    }
    b.block(0, 7, 0, 12.4, 1.7, 4.4, { mat: OLD, course: 0, seed: 0.31, glyph: 1 }).block(
      0.4,
      8.7,
      0,
      9.4,
      1.2,
      3.9,
      { mat: OLD, course: 0, seed: 0.52 },
    );
    b.block(0, g(0, 0) - 0.55, 0, 5.4, 0.62, 5, { mat: OLD, course: 0, seed: 0.8, tx: 0.99 });
    for (let i = 0; i < 12; i++) {
      const a = hash(i, k, 633) * 6.283,
        d = 9 + 8 * hash(i, k, 634),
        x = Math.cos(a) * d,
        z = Math.sin(a) * d;
      b.block(x, g(x, z) - 0.25, z, 0.7 + 1.1 * hash(i, k, 635), 0.6, 0.8, {
        mat: OLD,
        yaw: a * 3,
        roll: (hash(i, k, 636) - 0.5) * 0.6,
        tx: 0.9,
        tz: 0.9,
      });
    }
  },
  stair(b, q, g) {
    // up to where a floor used to be
    const k = (q.seed * 99) | 0,
      n = 26,
      H = 9.4;
    stair(b, -5.5, 5.5, g(0, -15), H, -15, 5, n, {
      use: 1,
      keep: q.seed > 0.5 ? 0.7 : -0.7,
      seed: k,
      under: 2,
    });
    wall(b, 0, -1.6, 9, 11, H + 1.6, 8, { seed: 0.6, glyph: 1 });
    for (const s of [-1, 1])
      quarried(b, s * 6.6, -14.5, s * 6.6, 13, 0, H + 1.2, 1.7, {
        left: u => (s > 0 ? 0.45 : 0.75) * smooth(-0.15, 0.6, u),
        seed: k + s,
        rest: g,
      });
    const c = cloth({ def: () => ({ dye: (k * 5) % 16, sign: k % 9 }) }, 'x');
    for (const s of [-1, 1]) {
      b.block(s * 4, H, 11, 0.12, 3.4, 0.12, { mat: WOOD, solid: false });
    }
    b.block(0, H + 3.2, 11, 8.2, 0.08, 0.08, { mat: WOOD, solid: false });
    for (let i = 0; i < 7; i++)
      b.block(-3.3 + i * 1.1, H + 2.3 + 0.3 * hash(i, k, 637), 11, 0.4, 0.9, 0.03, { ...c, solid: false });
    b.block(0, H, 11.5, 1.3, 0.8, 0.9, { mat: OLD, course: 0, tx: 0.95 }); // something has been made of it since
  },
  tower(b, q, g) {
    const k = (q.seed * 99) | 0,
      h = 17 + 7 * q.seed;
    for (const s of [-1, 1])
      wall(b, s * 4.1, -1, 0, 2.6, h * (s > 0 ? 1 : 0.62), 10.6, {
        tx: 0.86,
        tz: 0.86,
        dx: -s * 0.4,
        glyph: 1,
        seed: hash(k, s + 1, 638),
      });
    wall(b, 0, -1, 4.2, 5.8, h * 0.85, 2.4, { tz: 0.8, dz: -0.4, glyph: 1, seed: 0.15 });
    wall(b, 0, 3.4, -4.1, 5.8, h * 0.5 - 4.4, 2.4, { seed: 0.44 });
    for (const s of [-1, 1]) jamb(b, s * 1.9, -0.3, -4.1, 1.9, 3.8, 2.5, -s, { chips: 0.9, seed: k + s });
    for (let i = 0; i < 9; i++)
      b.block(1.6 - (i % 2) * 0.1, 0.3 + i * 0.62, 2.2 - i * 0.55, 2.4, 0.3, 0.56, {
        mat: OLD,
        course: 0,
        seed: 0.1 * i,
      });
    quarried(b, -9, 7, 8, 9, 0, 3, 1.6, { left: u => 0.5 * hash((u * 5) | 0, k, 639), seed: k + 9, rest: g });
    fire(b, 0, g(0, 0) + 0.02, 1, 0.4);
    for (let i = 0; i < 5; i++) {
      const y = 4 + i * 2.6;
      b.block(0, y, -5.5, 0.16, 0.16, 2, { mat: WOOD, yaw: 0.1 * (i - 2), solid: false });
    }
  },
  arches(b, q, g) {
    const k = (q.seed * 99) | 0,
      n = 6,
      w = 12.5;
    for (let i = 0; i <= n; i++) {
      const x = (i - n / 2) * w,
        lost = hash(i, k, 641) < 0.2 && i > 0 && i < n,
        h = lost ? 2 + 4 * hash(i, k, 642) : 9.5,
        y = g(x, 0);
      wall(b, x, y - 1.2, 0, 3.4, h + 1.2 - y, 3.8, { tx: 0.92, tz: 0.92, glyph: 1, seed: hash(i, k, 643) });
      if (i < n && !lost && hash(i + 1, k, 641) >= 0.2 && hash(i, k, 644) > 0.22) {
        arch(b, x + w / 2, 0, 0, 9.5, w / 2 - 1.55, 3.2, 0, i);
        b.block(x + w / 2, 14.9, 0, w + 0.1, 1.2, 3.3, { mat: OLD, course: 0, seed: hash(i, k, 645) });
      } else if (i < n)
        for (let j = 0; j < 4; j++) {
          const X = x + w * (0.2 + 0.6 * hash(i, j, k)),
            Z = (hash(j, i, k) - 0.5) * 6;
          b.block(X, g(X, Z) - 0.4, Z, 1.6, 1.1, 1.3, {
            mat: OLD,
            yaw: 5 * hash(i, j, 646),
            roll: (hash(i, j, 647) - 0.5) * 0.7,
            tx: 0.9,
            tz: 0.9,
          });
        }
    }
    const c = 10 + ((k * 3) % 16);
    for (let i = 0; i < 4; i++)
      b.block(-w / 2 + 2 + i * 2.6, 5.1 - 0.5 * Math.sin(((i + 0.5) / 4) * 3.14), 0, 1.0, 1.4, 0.03, {
        mat: c,
        glyph: 1 + ((k + i) % 9),
        solid: false,
      });
    b.block(-w / 2 + 6, 6.4, 0, w - 3, 0.05, 0.05, { mat: WOOD, solid: false }); // washing, or flags: it is hard to say
  },
  colossus(b, q, g) {
    // somebody it was important to look up at. The face has been used for practice
    const k = (q.seed * 99) | 0;
    b.block(0, -1.2, 0, 7, 6, 11, {
      mat: OLD,
      course: 1.4,
      pitch: 0.12,
      tx: 0.72,
      tz: 0.8,
      seed: 0.3,
      glyph: 1,
    })
      .block(0, 0.4, -8.4, 4.2, 4.6, 4.6, { mat: OLD, course: 0, roll: 0.34, tx: 0.82, tz: 0.8, seed: 0.62 })
      .block(0.6, 2.2, -10.6, 1.0, 1.5, 1.3, { mat: OLD, course: 0, roll: 0.34, tx: 0.7, seed: 0.62 })
      .block(7, -0.6, 1, 2.6, 2.4, 9, {
        mat: OLD,
        course: 0,
        yaw: 0.35,
        pitch: -0.06,
        tx: 0.85,
        tz: 0.9,
        seed: 0.4,
      })
      .block(-7.2, -1, -2, 2.4, 2.8, 7, { mat: OLD, course: 0, yaw: -0.5, tx: 0.8, seed: 0.5 });
    for (let i = 0; i < 4; i++)
      b.block(9.4 + i * 0.75, 0.0, 6.2 + 0.3 * i, 0.62, 0.7, 2.2 - 0.2 * i, {
        mat: OLD,
        course: 0,
        yaw: 0.3,
        pitch: -0.2,
        seed: 0.4,
      });
    for (let i = 0; i < 9; i++) {
      const a = hash(i, k, 651) * 6.28,
        x = Math.cos(a) * 12,
        z = Math.sin(a) * 12;
      b.block(x, g(x, z) - 0.3, z, 1.1, 0.7, 0.9, {
        mat: OLD,
        yaw: a,
        roll: 0.3 * Math.sin(i),
        tx: 0.85,
        tz: 0.85,
      });
    }
    for (let i = 0; i < 9; i++)
      b.block(3.75 - 0.05 * i, i * 0.55, 3.2, 0.7, 0.07, 0.07, { mat: WOOD, yaw: 1.57, solid: false });
    for (const z of [2.9, 3.5])
      b.block(3.85, -0.2, z, 0.08, 5.3, 0.08, { mat: WOOD, roll: 0.1, solid: false });
    takings(b, -3, g(-3, 10), 10, 0.7, k);
  },
  engine(b, q, g) {
    // nobody can tell what it did. The iron is good
    const k = (q.seed * 99) | 0;
    b.ring(0, 3.4, 0, 7.2, 1.5, 3.2, {
      mat: IRON,
      n: 26,
      gap: 0.5,
      roll: 0.5 + q.seed,
      pitch: 0.16,
      lost: 0.12,
    });
    b.ring(0, 3.2, 0, 4.4, 0.8, 4.2, { mat: IRON, n: 20, gap: 0.2, roll: 2, pitch: 0.16, lost: 0.2 });
    b.block(0, -1, 0, 3, 4.6, 6.4, { mat: IRON, tx: 0.7, seed: 0.3 });
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + k,
        x = Math.cos(a) * (6 + 6 * hash(i, k, 652)),
        z = Math.sin(a) * (6 + 6 * hash(i, k, 653)),
        y = g(x, z);
      b.block(x, y - 0.7, z, 0.5, 2 + 3.4 * hash(i, k, 654), 0.9, {
        mat: IRON,
        yaw: a,
        pitch: (hash(i, k, 655) - 0.5) * 1.1,
        roll: hash(i, k, 656) - 0.5,
        tx: 0.8,
      });
    }
    for (let i = 0; i < 5; i++)
      b.block(-9 + i * 1.1, g(-9, 7) - 0.1, 7 + 0.4 * i, 0.9, 0.2, 1.5, {
        mat: IRON,
        yaw: 0.2 * i,
        solid: false,
      });
    takings(b, 8, g(8, 11), 11, 0.2, k);
    fire(b, -5, g(-5, 9), 9, 1);
  },
};
export function build(q, sample) {
  const c = Math.cos(q.yaw),
    s = Math.sin(q.yaw),
    b = new Mason(q.seed),
    g = (x, z) => sample(q.x + x * c + z * s, q.z - x * s + z * c) - q.y;
  MAKE[q.type](b, q, g);
  return b;
}
