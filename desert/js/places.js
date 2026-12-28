// What the vanished people built.
// Local space: y 0 is the ground the thing was placed on, -z is its front.
import { Mason, PALE, DARK, VOID, GREEN, ROCK } from 'base/blocks.js';
import { all, skin, egg } from 'base/forms.js';
import { noise } from 'base/random.js';
import { onGiant } from './giant.js';
import { worldToLocal, localToWorld, builtNear, sample, CORNERS, HOME, MIDDLE, placedType } from './world.js';

// A watcher. No face: where a head should be, a broken ring.
export function watcher(b, k, x = 0, y = 0, z = 0, o = {}) {
  const c = 1.1 * Math.max(1, k * 0.8),
    S = (px, py, pz, w, h, d, q) =>
      b.block(x + px * k, y + py * k, z + pz * k, w * k, h * k, d * k, { course: c, ...o, ...q });
  S(0, -1.5, 0, 4.6, 9.2, 3.8, { tx: 0.8, tz: 0.74 });
  S(0, 7.7, 0, 3.7, 4.2, 2.8, { tx: 1.36, tz: 1.02 });
  S(0, 11.9, 0, 5.0, 0.9, 2.86, { tx: 0.5, tz: 0.8, mat: DARK });
  S(-1.75, 3.2, -1.75, 1.0, 7.2, 0.9, { dx: 0.5, dz: 0.35 });
  S(1.75, 3.2, -1.75, 1.0, 7.2, 0.9, { dx: -0.5, dz: 0.35 });
  S(0, 2.5, -2.2, 3.4, 0.8, 1.2, { mat: DARK, course: 0 });
  S(0, 12.6, 0, 1.2, 0.9, 1.1, {});
  b.ring(x, y + 15.3 * k, z, 1.75 * k, 0.62 * k, 0.8 * k, {
    n: 22,
    gap: 0.3,
    from: Math.PI / 2,
    course: 0,
    solid: k > 1.5,
    ...o,
  });
}

// The mark: three rings and what lies between them, turned as the three places really lie. The one you stand in is filled.
export function mark(b, d, x, y, z, R, { self = d.type, thick = 0.05, mat = GREEN, middle = true } = {}) {
  for (const t of CORNERS) {
    const p = placedType(t),
      a = p.x - MIDDLE[0],
      c = p.z - MIDDLE[1],
      l = Math.hypot(a, c),
      [u, v] = worldToLocal(d, d.x + (a / l) * R, d.z + (c / l) * R),
      o = { mat, solid: false, course: 0 };
    b.ring(x + u, y, z + v, R * 0.22, R * 0.09, thick, { ...o, n: 24, gap: 0.3, pitch: Math.PI / 2 });
    if (self === t || self === 'all')
      b.ring(x + u, y, z + v, R * 0.07, R * 0.13, thick, { ...o, n: 12, gap: 0, pitch: Math.PI / 2 });
  }
  if (middle) b.block(x, y - thick / 2, z, R * 0.1, thick, R * 0.1, { mat: DARK, solid: false });
}
// The same cut small in an upright face, for those who know it. (x, y, z) is its middle, n the way the face looks: [0, 1] is +z.
export function smallMark(b, x, y, z, n, R) {
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + i * 2.0944,
      u = Math.cos(a) * R,
      w = R * 0.34;
    b.block(x + n[1] * u, y + Math.sin(a) * R - w / 2, z - n[0] * u, n[0] ? 0.03 : w, w, n[0] ? w : 0.03, {
      mat: DARK,
      solid: false,
    });
  }
}

const BUILD = {
  temple(b, d) {
    const xo = (y, s) => s * (69 - (7 * (y + 12)) / 26),
      zo = (y, s) => s * (89 - (7 * (y + 12)) / 26);
    // 'o' sides follow the slope of the outside wall
    const part = (x0, x1, y0, y1, z0, z1, e = {}, o = {}) => {
      const X = (v, y, k) => (e[k] ? xo(y, Math.sign(v)) : v),
        Z = (v, y, k) => (e[k] ? zo(y, Math.sign(v)) : v);
      const c = [];
      for (const y of [y0, y1])
        c.push(
          [X(x0, y, 'l'), y, Z(z0, y, 'f')],
          [X(x1, y, 'r'), y, Z(z0, y, 'f')],
          [X(x1, y, 'r'), y, Z(z1, y, 'b')],
          [X(x0, y, 'l'), y, Z(z1, y, 'b')],
        );
      b.hex(c, { course: 2.2, ...o });
    };
    part(-65, 28, -12, 14, -85, 85, { l: 1, f: 1, b: 1 });
    part(28, 65, -12, 14, -85, -12, { r: 1, f: 1 });
    part(28, 65, -12, 14, 12, 85, { r: 1, b: 1 });
    part(28, 65, 4, 14, -12, 12, { r: 1 });
    part(28, 65, -12, -6, -12, 12, { r: 1 });
    part(58, 65, -6, 4, -12, -2.2, { r: 1 });
    part(58, 65, -6, 4, 2.2, 12, { r: 1 });
    part(58, 65, 0.9, 4, -2.2, 2.2, { r: 1 }, { mat: DARK, course: 0 });
    // the stair, too high in the step for people like us
    for (let i = 0; i < 31; i++)
      b.box(-22, 22, i < 6 ? -4 : i * 0.48 - 3, 14 - (30 - i) * 0.48, -111 + i * 0.95, -80, {
        course: 0,
        seed: 0.3,
      });
    for (const s of [-1, 1]) {
      b.block(s * 25, -6, -96, 6, 20.6, 34, { course: 2, tx: 0.7 });
      watcher(b, 1.75, s * 25, 14.6, -104, {});
      // the two blades
      const X = q => q * s,
        c = [
          [2.6, 14, -72],
          [45, 14, -72],
          [45, 14, -54],
          [2.6, 14, -54],
          [2.6, 92, -66],
          [19, 88, -66],
          [19, 88, -58],
          [2.6, 92, -58],
        ].map(p => [X(p[0]), p[1], p[2]]);
      b.hex(c, { course: 2.6 });
      b.hex(
        [
          [2.5, 40, -70.2],
          [36.5, 40, -70.2],
          [36.5, 40, -55.8],
          [2.5, 40, -55.8],
          [2.5, 45, -69.9],
          [34.8, 45, -69.9],
          [34.8, 45, -56.1],
          [2.5, 45, -56.1],
        ].map(p => [X(p[0]), p[1], p[2]]),
        { mat: DARK, glyph: 4.6, course: 0 },
      );
      {
        const P = (x, y, z) => [X(x), y, z],
          bk = [X(20), 40, -63],
          q = { course: 2.6, depth: 0.7 };
        b.relief(P(2.6, 14, -72), P(45, 14, -72), P(36.5, 40, -70), P(2.6, 40, -70), bk, {
          ...q,
          density: 0.2,
        });
        b.relief(P(2.6, 45, -69.6), P(33, 45, -69.6), P(19, 88, -66), P(2.6, 91, -66), bk, {
          ...q,
          density: 0.14,
        });
        b.relief(P(45, 14, -72), P(45, 14, -54), P(20, 86, -58), P(20, 86, -66), bk, { ...q, density: 0.15 });
        b.relief(P(2.6, 14, -54), P(45, 14, -54), P(21, 84, -58.2), P(2.6, 88, -58.2), bk, {
          ...q,
          density: 0.13,
        });
        for (const x of [9, 18, 27])
          b.hex(
            [
              [x - 1.6, 14, -73.6],
              [x + 1.6, 14, -73.6],
              [x + 1.6, 14, -71],
              [x - 1.6, 14, -71],
              [x - 1.4, 39, -71.4],
              [x + 1.4, 39, -71.4],
              [x + 1.4, 39, -69],
              [x - 1.4, 39, -69],
            ].map(p => [X(p[0]), p[1], p[2]]),
            { course: 2.6 },
          );
        // the podium's long sides and front: buttresses, a ledge, stones pushed out by the years
        const bx = (y, e = 0) => s * (69 - (7 * (y + 12)) / 26 + e),
          pd = [0, 0, 0];
        b.relief([bx(-4), -4, -84], [bx(-4), -4, 84], [bx(13), 13, 80], [bx(13), 13, -80], pd, {
          course: 2.2,
          depth: 0.55,
          density: 0.17,
        });
        for (let z = -72; z <= 76; z += 18.5)
          if (Math.abs(z) > 9 || s < 0)
            b.hex(
              [
                [bx(-8, -1), -8, z - 2.6],
                [bx(-8, 1.7), -8, z - 2.6],
                [bx(-8, 1.7), -8, z + 2.6],
                [bx(-8, -1), -8, z + 2.6],
                [bx(12, -1), 12, z - 2.2],
                [bx(12, 0.8), 12, z - 2.2],
                [bx(12, 0.8), 12, z + 2.2],
                [bx(12, -1), 12, z + 2.2],
              ],
              { course: 2.2 },
            );
        b.box(s > 0 ? 61 : -63.3, s > 0 ? 63.3 : -61, 14, 15.1, -82, 82, { course: 0 });
        for (const w of [-1, 1])
          b.relief(
            [s * 28, -4, w * 87],
            [s * 66, -4, w * 87],
            [s * 62, 13, w * 82.3],
            [s * 28, 13, w * 82.3],
            pd,
            { course: 2.2, depth: 0.55, density: 0.18 },
          );
        b.relief([s * 34, 14.2, 3], [s * 34, 14.2, 62], [s * 34, 39.6, 62], [s * 34, 39.6, 3], [0, 20, 30], {
          course: 2.2,
          depth: 0.5,
          density: 0.16,
        });
        b.box(s > 0 ? 33.4 : -35.4, s > 0 ? 35.4 : -33.4, 38.2, 39.4, -3, 67, { course: 0 });
        for (let i = 0; i < 5; i++)
          b.box(s > 0 ? 28.4 : -29.2, s > 0 ? 29.2 : -28.4, 14, 38, 6 + i * 12.4, 9 + i * 12.4, {
            course: 1.8,
          });
      }
      // court walls, fallen in places
      for (let i = 0; i < 7; i++) {
        const h = [12, 12, 9.5, 5, 11, 12, 12][s < 0 ? i : 6 - i];
        b.box(s * 50 - 2, s * 50 + 2, 14, 14 + h, -54 + i * 8, -46.02 + i * 8, { course: 1.4, glyph: 0 });
      }
      for (const cx of [17, 33])
        for (let i = 0; i < 5; i++) {
          const z = -46 + i * 10.5,
            brk = b.r() < 0.3 && !(cx === 17 && i > 2),
            h = brk ? 5 + 9 * b.r() : 21;
          b.block(s * cx, 14, z, 4.4, 1, 4.4, { course: 0, mat: DARK });
          b.pillar(s * cx, 15, z, 1.25, brk ? 1.25 + h * 0.045 : 2.2, h, { course: 1.5 });
          if (!brk) b.block(s * cx, 36, z, 4.8, 1.1, 4.8, { course: 0 });
          else b.rubble(s * (cx + 3), 14.4, z + 2, 4, 5, 1.6);
        }
      b.box(s * 17 - 1.9, s * 17 + 1.9, 37.1, 40, -26.9, -1.8, { course: 0, glyph: 2.6 });
      // the hall
      const wall = (x0, x1, y0, y1, z0, z1, o) =>
        b.box(Math.min(s * x0, s * x1), Math.max(s * x0, s * x1), y0, y1, z0, z1, { course: 2.2, ...o });
      wall(29, 34, 17, 40, 2, 62);
      if (s < 0) wall(29, 34, 14, 17, 2, 62);
      else {
        wall(29, 34, 14, 17, 2, 48.2);
        wall(29, 34, 14, 17, 51.8, 62);
        wall(33.4, 34, 14, 17, 48.2, 51.8);
        wall(29, 30.2, 14, 17, 48.2, 49, { course: 0 });
        wall(29, 30.2, 14, 17, 51, 51.8, { course: 0 });
        wall(29, 30.2, 16.2, 17, 49, 51, { course: 0 });
      }
      // the walls are faced with great stones. One of them does not belong to the wall
      for (let j = 0; j < 3; j++)
        for (let z = 3; z < 61.9;) {
          const loose = s > 0 && j === 0,
            to = Math.min(62, z + 1.7 + 1.3 * b.r()),
            end = loose && z < 49 && to > 47.4 ? 49 : loose && z === 49 ? 51 : 62 - to < 1 ? 62 : to,
            out = 28.62 - 0.1 * b.r();
          if (loose && z === 49)
            b.slab = {
              id: 'temple',
              x0: 28.56,
              x1: 30.1,
              y0: 14,
              y1: 16.19,
              z0: 49.02,
              z1: 50.98,
              n: [1, 0],
            };
          else
            wall(out, 29.02, 14 + j * 2.2, 14 + (j + 1) * 2.2 - 0.015, z + 0.012, end - 0.012, { course: 0 });
          z = end;
        }
      b.box(s > 0 ? 3.6 : -34, s > 0 ? 34 : -3.6, 14, 40, -2, 3, { course: 2.2, glyph: 0 });
      b.box(s * 5.2 - 1.6, s * 5.2 + 1.6, 14, 33.4, -2.7, -1.9, { mat: DARK, course: 0, glyph: 2.4 });
      for (let i = 0; i < 4; i++) {
        b.block(s * 15, 14, 12 + i * 13, 4.6, 0.9, 4.6, { mat: DARK });
        b.pillar(s * 15, 14.9, 12 + i * 13, 1.4, 2.3, 25.1, { course: 1.6 });
      }
      b.box(s > 0 ? 2.9 : -34, s > 0 ? 34 : -2.9, 40, 43, -2, 66, { course: 2.4 });
    }
    b.box(-3.6, 3.6, 33, 40, -2, 3, { course: 0, mat: DARK, glyph: 3.4 });
    b.box(-3.4, 3.4, 39.9, 42.9, -2.1, 35, { course: 2.4 });
    b.box(-3.4, 3.4, 39.9, 42.9, 41, 66.1, { course: 2.4 }); // open to the sky over the basin
    b.box(-34, 34, 14, 40, 62, 66, { course: 2.2 });
    b.ring(0, 27.5, 61.2, 8.5, 2, 1.4, { mat: GREEN, n: 44, gap: 0.2, course: 0 });
    for (const s of [-1, 1])
      for (let j = 0; j < 3; j++)
        b.box(s * 20 - 5.5, s * 20 + 5.5, 16.5 + j * 6.4, 21.9 + j * 6.4, 61.6, 62.01, {
          mat: DARK,
          glyph: 1.35,
        });
    b.block(0, 14, 38, 8, 0.55, 8, { mat: DARK });
    b.block(0, 14.55, 38, 5.6, 0.5, 5.6, { mat: PALE, tx: 0.9, tz: 0.9 });
    mark(b, d, 0, 14.02, 9.5, 1.9);
    {
      b.block(32.35, 14, 50, 1.35, 0.7, 2.7, { mat: DARK, course: 0 });
      smallMark(b, 33.39, 16.1, 50, [-1, 0], 0.3);
    } // what the loose stone hides; figure.js lays something on the table
    // lines in the floor, each pointing at something a long way off
    const all = builtNear(...HOME, 3300, 6000)
      .filter(
        p =>
          p.type !== 'temple' &&
          ['ring', 'door', 'mountain', 'needle', 'village', 'statue', 'vault', 'blades'].includes(p.type),
      )
      .slice(0, 9);
    for (const p of all) {
      const [lx, lz] = worldToLocal(d, p.x, p.z),
        a = Math.atan2(lx, -lz),
        L = p.type === 'mountain' ? 20 : 11 + 5 * b.r();
      b.block(Math.sin(a) * (5 + L / 2), 14.0, 38 - Math.cos(a) * (5 + L / 2), 0.34, 0.035, L, {
        yaw: -a,
        mat: GREEN,
        solid: false,
      });
      b.ring(
        Math.sin(a) * (5.8 + L),
        14.02,
        38 - Math.cos(a) * (5.8 + L),
        p.type === 'mountain' ? 1.3 : 0.6,
        0.2,
        0.05,
        { n: 16, pitch: Math.PI / 2, mat: GREEN, solid: false },
      );
    }
    // the great broken ring behind it all, that can be seen for miles
    b.ring(0, 58, 76, 40, 7.5, 6, { n: 56, gap: 0.42, from: 1.05, course: 2.4, rough: 0.05 });
    b.block(-18, 14, 76, 13, 12, 10, { course: 2.2, tx: 0.7 });
    b.block(18, 14, 76, 13, 12, 10, { course: 2.2, tx: 0.7 });
    b.rubble(-26, 14.3, -40, 16, 16, 2.4, { course: 0 });
    b.rubble(36, 14.3, -20, 12, 10, 2);
    b.rubble(-74, 0, -40, 22, 14, 4);
    b.rubble(30, 0.4, -118, 30, 12, 3);
    b.rubble(28, 14.5, 80, 10, 9, 4.5);
    // the room under the podium: seven seats, one of them swept clean
    b.block(43, -6, 0, 5, 0.5, 5, { mat: DARK });
    b.ring(43, -2.6, 0, 1.9, 0.42, 0.4, { mat: GREEN, n: 28, gap: 0.3, yaw: Math.PI / 2 });
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.42 + Math.PI;
      b.block(43 + Math.cos(a) * 10, -6, Math.sin(a) * 9.4, 1.5, 1.1, 1.5, {
        yaw: -a,
        mat: i === 5 ? DARK : PALE,
      });
      b.block(43 + Math.cos(a) * 10.9, -6, Math.sin(a) * 10.2, 0.4, 2.7, 1.5, {
        yaw: -a,
        mat: i === 5 ? DARK : PALE,
      });
    }
    b.box(28.0, 28.3, -5, 3, -9, 9, { mat: DARK, glyph: 1.3 });
    b.box(30, 56, -5, 3, 11.7, 12, { glyph: 1.6 });
    b.box(30, 56, -5, 3, -12, -11.7, { glyph: 1.6 });
    b.rooms.push(
      { c: [0, 27, 32.5], h: [33.8, 13.05, 29.6], d: [0, 24, 2], k: 420 },
      { c: [43, -1, 0], h: [15.05, 5.05, 12.05], d: [60, -3, 0], k: 70 },
    );
    b.rooms[0].sky = true;
  },
  ring(b, d, rest) {
    const R = d.seed === 0.31 ? 44 : 14 + 34 * b.r(),
      roll = (b.r() - 0.5) * 0.5;
    b.ring(0, R * 0.78, 0, R, R * 0.16, R * 0.15, {
      n: 46,
      ...(d.seed === 0.31 ? { gap: 0.24, from: 0.75 } : { gap: 0.3 + 0.35 * b.r(), from: 0.4 + b.r() * 1.7 }),
      roll,
      pitch: 0.08 - 0.16 * b.r(),
      course: R * 0.05,
      rough: 0.05,
      glyph: R * 0.09,
    });
    b.rubble(R * 0.7, 7, 6, R * 0.35, 9, R * 0.07, { rest });
    b.block(0, 4, 0, R * 0.34, 5.6 + R * 0.02, R * 0.34, { mat: DARK, glyph: 1.8 });
  },
  blades(b) {
    const n = 5 + ((b.r() * 5) | 0),
      up = b.r() < 0.5;
    for (let i = 0; i < n; i++) {
      const h = 16 + 34 * (up ? i / n : 1 - i / n) + 5 * b.r(),
        bk = b.r() < 0.18;
      b.block((i - n / 2) * 11, -4, Math.sin(i * 0.5) * 6, 3.2, bk ? h * 0.4 : h, 15, {
        tz: bk ? 0.85 : 0.3,
        tx: 0.7,
        dz: bk ? 0 : 3.5,
        roll: (b.r() - 0.5) * 0.09,
        pitch: (b.r() - 0.5) * 0.08,
        course: 1.6,
        mat: i === n >> 1 ? DARK : PALE,
        glyph: i === n >> 1 ? 2.4 : 0,
      });
      if (bk)
        b.block((i - n / 2) * 11 + 6, 3, 9, 3, h * 0.55, 11, {
          pitch: 1.35,
          yaw: 0.5,
          tz: 0.35,
          course: 1.6,
        });
    }
  },
  stair(b) {
    // it climbs, and stops
    const n = 34 + ((b.r() * 26) | 0);
    for (let i = 0; i < n; i++)
      b.box(
        -5,
        5,
        i * 0.46 - (i < 12 ? 8 : 3.4),
        i * 0.46 + 0.46,
        -n * 0.45 + i * 0.95,
        -n * 0.45 + i * 0.95 + 1.02,
        { course: 0 },
      );
    for (let i = 4; i < n; i += 9)
      b.block(0, -6, -n * 0.45 + i * 0.95 + 2, 6.5, i * 0.46 + 4, 2.6, { course: 1.4 });
    const e = n * 0.5;
    b.rubble(3, 1.4, e + 6, 7, 8, 2);
    b.box(-5, 5, n * 0.46 - 1, n * 0.46 + 0.46, e, e + 5, { course: 0, mat: DARK });
  },
  statue(b, d, rest) {
    watcher(b, d.k);
    b.rubble(5 * d.k, d.sink, -3 * d.k, 4 * d.k, 7, 0.7 * d.k, { rest });
  },
  needle(b) {
    const h = 120 + 95 * b.r(),
      l = 9 * b.r();
    b.block(0, -8, 0, 15, 15, 15, { mat: DARK, tx: 0.85, tz: 0.85, glyph: 2.2 });
    b.block(0, 6, 0, 9.5, h, 9.5, { tx: 0.24, tz: 0.24, dx: l, course: 2.4 });
    b.box(-1.9, 1.9, 7, 11.4, -5.6, -3.9, { mat: DARK, glyph: 1.2, solid: false });
    b.box(-1.25, 1.25, 7, 10.2, -5.75, -4, { mat: VOID, solid: false });
    for (let i = 0; i < 16; i++)
      b.box(-3.2, 3.2, -6, 6.6 - i * 0.42, -8.6 - i * 0.9, -6.2, { course: 0, mat: DARK, seed: 0.3 });
    b.gates.push({ x: 0, w: 1.7, z0: -6.8, z1: -3 });
    b.ring(l * 1.05, h + 10, 0, 5.4, 1.1, 1.1, { n: 26, gap: 0.35, mat: DARK });
  },
  door(b, d, rest) {
    // From a mile away, a small black mark. The opening is fifty metres high.
    for (const s of [-1, 1]) {
      b.relief([s * 13, 6, -4], [s * 31, 6, -4], [s * 30.5, 56, -4], [s * 13, 56, -4], [0, 30, 10], {
        course: 3,
        depth: 0.8,
        density: 0.2,
      });
      b.relief([s * 31, 0, -4], [s * 31, 0, 30], [s * 30.5, 62, 30], [s * 30.5, 62, -4], [0, 30, 10], {
        course: 3,
        depth: 0.8,
        density: 0.16,
      });
    }
    b.box(-31, -13, -6, 66, -4, 30, { course: 3, tx: 0.94 });
    b.box(13, 31, -6, 66, -4, 30, { course: 3, tx: 0.94 });
    b.box(-31, 31, 56, 74, -4, 30, { course: 3, glyph: 7 });
    b.box(-13, 13, -2, 56, 26, 30, { mat: VOID, solid: true });
    b.box(-13.2, -13, 5, 56, 3, 26, { mat: VOID });
    b.box(13, 13.2, 5, 56, 3, 26, { mat: VOID });
    b.box(-13, 13, 55.6, 56, 3, 26, { mat: VOID });
    b.box(-13, 13, 5.5, 5.72, 3, 26, { mat: VOID });
    b.box(-36, 36, -4, 5.72, -14, 3, { course: 0 });
    for (let i = 0; i < 7; i++)
      b.box(-30, 30, -4, 5.4 - i * 0.45, -15.2 - i * 1.2, -13.9, { course: 0, seed: 0.4 });
    for (const s of [-1, 1]) watcher(b, 0.8, s * 21, 6.9, -9.5, { mat: DARK });
    b.gates.push({ x: 0, w: 13, z0: 21, z1: 27 });
    b.rubble(-38, 7, -8, 9, 8, 3, { rest });
  },
  village(b, d, rest) {
    const n = 7 + ((b.r() * 6) | 0);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + b.r() * 0.5,
        R = 16 + 20 * b.r(),
        cx = Math.cos(a) * R,
        cz = Math.sin(a) * R,
        w = 5 + 4 * b.r(),
        l = 5 + 5 * b.r(),
        yaw = b.r() * 6.28,
        c = Math.cos(yaw),
        s = Math.sin(yaw);
      const at = (x, z) => [cx + x * c + z * s, cz - x * s + z * c];
      const wall = (x0, z0, x1, z1) => {
        const L = Math.hypot(x1 - x0, z1 - z0),
          m = Math.ceil(L / 1.4);
        for (let j = 0; j < m; j++) {
          const t = (j + 0.5) / m,
            h = Math.max(0, 0.4 + 2.5 * (0.5 + 0.5 * Math.sin(j * 0.9 + i * 7)) * b.r() ** 0.4);
          if (b.r() < 0.1) continue;
          const [x, z] = at(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t);
          b.block(x, -1.2, z, L / m + 0.02, h + 1.2, 0.55, {
            yaw: yaw + Math.atan2(-(z1 - z0), x1 - x0),
            course: 0.34,
            tz: 0.85,
            mat: PALE,
          });
        }
      };
      wall(-w / 2, -l / 2, w / 2, -l / 2);
      wall(w / 2, -l / 2, w / 2, l / 2);
      wall(-w / 2, l / 2, w / 2, l / 2);
      wall(-w / 2, -l / 2, -w / 2, -l * 0.02);
      wall(-w / 2, l * 0.2, -w / 2, l / 2);
      // a hearth, a bench, a bed, jars: and always one bowl left out, right way up
      const [hx, hz] = at(0.4, 0.3);
      for (let k = 0; k < 7; k++)
        b.block(hx + Math.cos(k * 0.9) * 0.55, -0.12, hz + Math.sin(k * 0.9) * 0.55, 0.32, 0.3, 0.24, {
          yaw: -k * 0.9 + 1.57,
          mat: DARK,
        });
      const [bx, bz] = at(w / 2 - 0.9, -l / 2 + 1.4);
      b.block(bx, -0.3, bz, 0.9, 0.72, 2.1, { yaw, course: 0.3 });
      for (let k = 0; k < 4; k++) {
        const [jx, jz] = at(-w / 2 + 0.7 + k * 0.62, l / 2 - 0.75 - 0.2 * b.r());
        const t = b.r() < 0.3;
        b.pillar(jx, -0.1, jz, 0.15, 0.24, t ? 0.35 : 0.52, { course: 0, mat: ROCK });
        if (!t) b.pillar(jx, 0.42, jz, 0.24, 0.1, 0.2, { course: 0, mat: ROCK });
      }
    }
    {
      // one house is whole
      const y = rest(0, 5.4) - 0.1,
        w = 2.6,
        z0 = 5.6,
        z1 = 10.4,
        q = { course: 0.42 };
      for (const s of [-1, 1]) {
        b.box(s > 0 ? w - 0.5 : -w, s > 0 ? w : 0.5 - w, y - 2, y + 2.7, z0, z1, q);
        b.box(s > 0 ? 0.75 : 0.5 - w, s > 0 ? w - 0.5 : -0.75, y - 2, y + 2.7, z0, z0 + 0.5, q);
      }
      b.box(-0.75, 0.75, y + 2.05, y + 2.7, z0 - 0.06, z0 + 0.5, { mat: DARK });
      b.box(0.5 - w, w - 0.5, y - 2, y + 2.7, z1 - 0.5, z1, q);
      b.box(-w - 0.25, w + 0.25, y + 2.7, y + 3.05, z0 - 0.3, z1 + 0.25, { course: 0 });
      b.box(-0.75, 0.75, y - 1, y + 2.05, z0 + 0.35, z0 + 0.6, { mat: VOID, solid: false });
      b.box(0.5 - w, w - 0.5, y - 2, y + 0.02, z0 + 0.3, z1 - 0.5, { mat: VOID });
      b.gates.push({ x: 0, w: 0.75, z0: z0 - 0.15, z1: z0 + 2.4 });
    }
    b.block(0, -1, 0, 2.4, 2.1, 2.4, { mat: DARK, glyph: 0.9, tx: 0.9, tz: 0.9 });
    b.ring(0, 2.6, 0, 1.2, 0.3, 0.3, { mat: GREEN, n: 22, gap: 0.3 });
  },
  vault(b) {
    // a room under the sand, its roof level with the ground
    b.box(-9.5, 9.5, -8, -7, -9.5, 9.5, { course: 0 });
    for (const s of [-1, 1]) {
      b.box(s > 0 ? 8.2 : -10.4, s > 0 ? 10.4 : -8.2, -8, 0.7, -10.4, 10.4, { course: 1.2 });
      b.box(s > 0 ? 1.7 : -8.2, s > 0 ? 8.2 : -1.7, -8, 0.7, -10.4, -8.2, { course: 1.2 });
      b.box(s > 0 ? 1.7 : -3.3, s > 0 ? 3.3 : -1.7, -8, 0.9, -24.6, -10.4, { course: 1.2 });
    }
    b.box(-8.2, 8.2, -8, 0.7, 8.2, 10.4, { course: 1.2 });
    b.box(-1.7, 1.7, -2.6, 0.7, -10.4, -8.2, { mat: DARK });
    b.box(-10.4, 10.4, 0.7, 1.7, -10.4, -1.1, { course: 2 });
    b.box(-10.4, 10.4, 0.7, 1.7, 1.1, 10.4, { course: 2 });
    b.box(-10.4, -1.1, 0.7, 1.7, -1.1, 1.1, { course: 2 });
    b.box(1.1, 10.4, 0.7, 1.7, -1.1, 1.1, { course: 2 });
    for (let i = 0; i < 16; i++)
      b.box(-1.7, 1.7, -8, -0.1 - i * 0.44, -24.4 + i * 0.86, -23.5 + i * 0.86, { course: 0 });
    b.block(0, -7, 0, 2.6, 0.9, 2.6, { mat: DARK });
    b.block(0, -6.1, 0, 0.7, 1.9, 0.7, { mat: GREEN, tx: 0.5, tz: 0.5 });
    for (const s of [-1, 1]) {
      b.box(s * 8.05 - 0.15, s * 8.05 + 0.15, -6.2, -1, -6, 6, { mat: DARK, glyph: 1.25 });
      b.pillar(s * 4.6, -7, 4.6, 0.5, 0.8, 7.7, {});
      b.pillar(s * 4.6, -7, -4.6, 0.5, 0.8, 7.7, {});
    }
    b.box(-1.7, 1.7, -7, -3.2, 8.0, 8.3, { mat: GREEN, solid: false });
    b.box(-1.3, 1.3, -7, -3.8, 7.92, 8.3, { mat: VOID, solid: false });
    b.gates.push({ x: 0, w: 1.3, z0: 7.2, z1: 9 });
    b.rooms.push({ c: [0, -3.2, 0], h: [8.25, 3.95, 8.3], d: [0, 0.7, 0], k: 10 });
  },
  giant(b, d, rest) {
    onGiant(b, d, rest);
  },
  span(b, d, rest) {
    // a road through the air, for something with a longer stride. The middle has gone.
    const n = 13,
      gap = 84,
      h = 78;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * gap,
        y = rest(x, 0),
        lost = i === 7,
        low = i === 8;
      if (i === 3) continue;
      const H = lost ? 26 : low ? h - 9 : h;
      for (const s of [-1, 1])
        b.block(x, y - 14, s * 11, 15, H - y + 14, 9, {
          tx: 0.62,
          tz: 0.8,
          dz: -s * 3,
          course: 3,
          roll: lost ? 0.05 : 0,
        });
      if (lost) {
        b.rubble(x, 0, 0, 36, 16, 8, { rest });
        continue;
      }
      b.block(x, H - 6, 0, 21, 6, 24, { course: 0, mat: i % 4 ? PALE : DARK, glyph: i % 4 ? 0 : 3.4 });
      b.box(x - 5, x + 5, H * 0.45, H * 0.45 + 5, -9, 9, { course: 0 });
    }
    for (let i = 0; i < n - 1; i++) {
      const x0 = (i - (n - 1) / 2) * gap;
      if (i === 2 || i === 3 || i === 6 || i === 7 || i === 8) {
        if (i === 6) b.box(x0 - 0.4, x0 + 29, h, h + 7, -9, 9, { course: 3 });
        if (i === 8) b.box(x0 + 41, x0 + gap - 0.6, h, h + 7, -9, 9, { course: 3 });
        if (i === 2) b.box(x0 - 0.4, x0 + 37, h, h + 7, -9, 9, { course: 3 });
        if (i === 3) b.box(x0 + gap - 24, x0 + gap - 0.6, h, h + 7, -9, 9, { course: 3 });
        continue;
      }
      b.box(x0 - 0.4, x0 + gap - 0.6, h, h + 7, -9, 9, { course: 3 });
      for (const s of [-1, 1])
        for (let k = 0; k < 6; k++)
          if (b.r() > 0.25)
            b.box(x0 + k * 14 + 1, x0 + k * 14 + 9, h + 7, h + 9.4, s * 8.2 - 0.8, s * 8.2 + 0.8, {
              course: 0,
            });
    }
    b.block(-gap * 3.1, rest(-gap * 3.1, 14) - 6, 16, 64, 14, 17, {
      yaw: 0.35,
      roll: 0.16,
      pitch: 0.2,
      course: 3,
    });
    b.rubble(gap * 0.6, 0, 0, 50, 14, 6, { rest });
  },
  arena(b, d, rest) {
    // seats too high for us, round a floor with one mark on it
    for (let r = 0; r < 5; r++) {
      const R = 92 + r * 11.5,
        n = 30 + r * 4,
        H = 5.5 + r * 6.4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.28318,
          g = Math.abs(((a + 1.5708) % 3.14159) - 1.5708);
        if (g > 1.44 || b.r() < 0.05 + 0.035 * r) continue;
        const e = Math.sin(a * 1.5 + d.seed * 9) > 0.86 ? 0.45 + 0.3 * b.r() : 1;
        b.block(Math.cos(a) * R, -9, Math.sin(a) * R, 12, H * e + 9, ((6.28318 * R) / n) * 0.985, {
          yaw: -a,
          course: 2.6,
        });
      }
    }
    for (const s of [-1, 1])
      for (const w of [-1, 1]) {
        b.block(w * 15, -9, s * 104, 11, 62, 34, { tx: 0.7, tz: 0.8, course: 2.8 });
        b.box(w * 15 - 4, w * 15 + 4, 24, 32, s * 104 - 15.6, s * 104 + 15.6, {
          mat: DARK,
          glyph: 3.6,
          course: 0,
        });
      }
    b.box(-20, 20, 50, 60, 92, 116, { course: 2.8, glyph: 5 });
    b.ring(0, 0.2, 0, 46, 5, 2.2, { pitch: Math.PI / 2, n: 64, gap: 0.22, mat: DARK });
    b.block(0, -3, 0, 7, 5, 7, { mat: DARK, glyph: 1.6 });
    if (d.id === placedType('arena').id) mark(b, d, 0, -1.4, 0, 26, { thick: 4.6, middle: false });
    b.pillar(0, 2, 0, 1.1, 1.8, 13, { mat: GREEN, course: 0 });
    b.rubble(50, 0, -40, 50, 16, 5, { rest });
  },
  shaft(b, d, rest) {
    // rocks, like any others, until you are between them
    const parts = [],
      lie = (x, z, w, h, l, up = 0) => {
        const y = Math.min(rest(x, z), 0.5) + up,
          e = egg([x, y + h * 0.3, z], [w * 0.55, h * 0.72, l * 0.55]);
        parts.push(
          e,
          egg(
            [x + (b.r() - 0.5) * w * 0.7, y + h * 0.1, z + (b.r() - 0.5) * l * 0.6],
            [w * 0.5, h * 0.45, l * 0.5],
          ),
        );
        const a = w * 0.36,
          c = l * 0.36;
        b.solidOnly(
          [
            [x - a * 1.2, y - 2, z - c * 1.2],
            [x + a * 1.2, y - 2, z - c * 1.2],
            [x + a * 1.2, y - 2, z + c * 1.2],
            [x - a * 1.2, y - 2, z + c * 1.2],
            [x - a * 0.7, y + h * 0.95, z - c * 0.7],
            [x + a * 0.7, y + h * 0.95, z - c * 0.7],
            [x + a * 0.7, y + h * 0.95, z + c * 0.7],
            [x - a * 0.7, y + h * 0.95, z + c * 0.7],
          ],
          ROCK,
        );
      };
    lie(-5.6, -9, 5.6, 5.5, 7.5);
    lie(5.4, -10.4, 5.2, 3.6, 6.5);
    lie(-5.8, -1, 6.4, 8.5, 8);
    lie(6, -2, 6.6, 6.4, 8.5);
    lie(0.4, 6, 10.5, 10, 7.5);
    lie(-1.5, -21.5, 7, 4.2, 4.6);
    lie(12.5, 2, 4.6, 3, 5.4);
    lie(-13, -14, 5, 2.4, 4.4);
    parts.push(egg([0.2, 4.1, -2.2], [6.2, 1.6, 4.4]));
    b.skin(
      all(
        skin({
          parts,
          rough: (x, y, z) =>
            0.55 * noise(x / 3.1, (y + z) / 3.4, 71) +
            0.22 * noise((x + z) / 1.1, y / 1.1, 72) +
            0.16 * Math.sin(y * 3.1 + 2 * noise(x / 6, z / 6, 73)),
          most: 1,
          cell: 0.55,
          melt: 0.9,
          floor: -2,
        }),
      ).geometry,
    );
    b.rubble(0, 0, -6, 19, 18, 0.9, { rest, mat: ROCK });
    b.box(-1.25, 1.25, -7.4, 0.02, -15, -12.9, { course: 0 });
    for (let i = 0; i < 14; i++)
      b.box(-1.25, 1.25, -7.4, -0.05 - i * 0.44, -13 + i * 0.86, -12.12 + i * 0.86, { course: 0 });
    for (const s of [-1, 1])
      b.box(s > 0 ? 1.25 : -2.6, s > 0 ? 2.6 : -1.25, -7.6, 0.35, -14.6, 1.2, { course: 1.1 });
    b.box(-1.25, 1.25, -7.6, -5.75, -1.2, 1.2, { course: 0, mat: DARK });
    b.box(-1.25, 1.25, -2.9, 0.4, -2.4, 1.2, { course: 1.1 });
    b.box(-1.25, 1.25, -5.76, -2.9, 1.0, 1.3, { mat: VOID });
    b.ring(0, -4.35, -1.05, 1.42, 0.34, 0.5, { mat: DARK, n: 30, gap: 0.42, course: 0, solid: false });
    b.box(-1.25, 1.25, -5.75, -2.9, -0.3, -0.25, { mat: VOID, solid: false });
    b.gates.push({ x: 0, w: 1.2, z0: -0.7, z1: 0.8 });
  },
  bowl(b) {
    // rows of seats looking down at nothing
    for (let r = 0; r < 6; r++) {
      const R = 11 + r * 3.9,
        n = 14 + r * 4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283;
        if (Math.abs(((a + 1.571) % 6.283) - 3.1416) > 2.9 || b.r() < 0.12) continue;
        const y = -11 * (1 - (R / 34) ** 2);
        b.block(Math.cos(a) * R, y - 1, Math.sin(a) * R, 1.3, 1.9, ((6.283 * R) / n) * 0.93, {
          yaw: -a,
          course: 0,
        });
      }
    }
    b.block(0, -11.4, 0, 5, 1.2, 5, { mat: DARK });
    b.block(0, -10.2, 0, 0.9, 3.4, 0.9, { mat: DARK, tx: 0.6, tz: 0.6 });
    for (const s of [-1, 1]) b.block(s * 7, -4, -37, 3.4, 19, 4, { tx: 0.6, course: 1.4 });
  },
  dusk(b) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.283;
      b.block(Math.cos(a) * 26, -4, Math.sin(a) * 26, 3, 46 + 9 * b.r(), 3, {
        yaw: -a,
        tx: 0.45,
        tz: 0.45,
        course: 0,
        glyph: 2,
        mat: DARK,
      });
    }
    b.ring(0, 0.4, 0, 9, 1.2, 0.7, { pitch: Math.PI / 2, n: 32, gap: 0.3, mat: GREEN });
  },
  pillars(b) {
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++) {
        if (b.r() < 0.28) continue;
        const br = b.r() < 0.55,
          h = br ? 2 + 9 * b.r() : 19;
        b.pillar(i * 9 + b.r(), -4, j * 9 + b.r(), 1.1, br ? 1.4 : 2, h + 4, {
          course: 1.5,
          lean: br ? 0 : 3 * b.r() ** 3,
          leanTo: b.r() * 6,
        });
        if (br && b.r() < 0.4)
          b.block(i * 9 + 3, 0.4, j * 9 + 1, 2.4, 8, 2.4, { pitch: 1.5, yaw: b.r() * 6, course: 1.5 });
      }
    b.block(18, 14.6, 0, 4, 1.6, 40, { course: 0 });
  },
  arch(b) {
    // only stone and wind did this one
    const n = 15,
      R = 13 + 13 * b.r(),
      t = R * 0.42,
      sq = 0.8 + 0.5 * b.r(),
      pr = [];
    for (let i = 0; i <= n; i++) {
      const a = -0.25 + ((Math.PI + 0.5) * i) / n,
        e = 1 + 1.1 * Math.abs(i / n - 0.5) ** 1.5 * 2;
      pr.push([
        Math.cos(a) * R * (1 + 0.1 * b.r()),
        Math.sin(a) * R * sq,
        (b.r() - 0.5) * 4,
        a,
        t * e * (0.75 + 0.5 * b.r()),
      ]);
    }
    for (let i = 0; i < n; i++) {
      const e = q => {
        const c = (Math.cos(q[3]) * q[4]) / 2,
          s = (Math.sin(q[3]) * q[4]) / 2,
          w = q[4] * 0.55;
        return [
          [q[0] - c, q[1] - s, q[2] - w],
          [q[0] + c, q[1] + s, q[2] - w * 0.8],
          [q[0] + c, q[1] + s, q[2] + w * 0.8],
          [q[0] - c, q[1] - s, q[2] + w],
        ];
      };
      b.hex([...e(pr[i]), ...e(pr[i + 1])], { mat: ROCK });
    }
    b.rubble(0, 1.5, 0, R * 1.9, 16, R * 0.17, { mat: ROCK });
    for (let i = 0; i < 3; i++) {
      const a = b.r() * 6.28,
        q = R * (1.7 + b.r()),
        h = 5 + 12 * b.r();
      let y = -3,
        w = 5 + 3 * b.r();
      while (y < h) {
        const s = 1.5 + 2.5 * b.r();
        b.block(Math.cos(a) * q, y, Math.sin(a) * q, w * (0.7 + 0.5 * b.r()), s, w * (0.7 + 0.5 * b.r()), {
          yaw: b.r() * 6,
          mat: ROCK,
          tx: 0.86,
          tz: 0.9,
        });
        y += s * 0.96;
      }
    }
  },
  mountain(b) {
    // Buttress against buttress along a crooked ridge, until the outline is a mountain's.
    const peaks = [
      [-90 + 180 * b.r(), 400 + 70 * b.r(), 300],
      [-420 + 120 * b.r(), 210 + 70 * b.r(), 240],
      [360 + 130 * b.r(), 240 + 90 * b.r(), 260],
    ];
    const top = x =>
      Math.max(...peaks.map(p => p[1] * Math.max(0, 1 - Math.abs(x - p[0]) / (p[2] * 2.1)) ** 0.85));
    const N = 46;
    for (let i = 0; i < N; i++) {
      const x = -640 + (1280 * (i + b.r())) / N,
        z = (b.r() - 0.5) * 330 * (0.35 + top(x) / 420),
        f = Math.max(0.25, 1 - Math.abs(z) / 330),
        h = Math.max(34, top(x) * f * (0.72 + 0.36 * b.r()));
      const w = 90 + h * 0.52,
        l = 100 + h * 0.6,
        k = 0.02 + 0.13 * b.r();
      b.block(x, -40, z, w, h + 40, l, {
        tx: k,
        tz: k + 0.1 * b.r(),
        dx: (b.r() - 0.5) * w * 0.35,
        dz: (b.r() - 0.5) * l * 0.3,
        yaw: (b.r() - 0.5) * 0.5,
        course: 6 + 3 * b.r(),
        mat: b.r() < 0.16 ? DARK : PALE,
      });
    }
    // doors along the foot and above, each as high as a cathedral
    for (let j = 0; j < 7; j++) {
      const px = -430 + j * 140,
        z = -235 - 30 * Math.cos((j - 3) * 0.6);
      b.block(px, -30, z + 60, 74, 150, 150, { tx: 0.7, tz: 0.6, course: 6 });
      b.block(px, 26, z + 6, 34, 62, 44, { mat: DARK, tx: 0.8, course: 0, glyph: 9 });
      b.block(px, 22, z - 1, 17, 52, 44, { mat: VOID, tx: 0.8 });
      b.gates.push({ x: px, w: 8, z0: z - 25, z1: z - 20 });
    }
    b.ring(peaks[0][0], 95, -262, 34, 8, 12, {
      n: 40,
      gap: 0.5,
      from: 0.7,
      course: 0,
      mat: DARK,
      pitch: 0.35,
    });
    b.rubble(0, 24, -420, 330, 22, 22, { course: 5 });
  },
};

export function build(d, T = 0) {
  const b = new Mason(d.seed),
    rest = (x, z) => {
      const [u, v] = localToWorld(d, x, z);
      return sample(u, v, T) - d.y;
    }; // the sand there, that day
  BUILD[d.type](b, d, rest);
  return b;
}
