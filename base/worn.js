// What time and people do to a building. Nothing here is new: it has been walked on, leaned on, bumped into and helped itself to.
import { hash } from './random.js';
const OLD = 9,
  WOOD = 2;
// Steps going up towards +z, hollowed where most feet fall. People keep to one side, so the hollow is not in the middle.
// use: 0 as laid, 1 a thousand years of it. keep: which side they keep to, -1 to 1.
export function stair(
  b,
  x0,
  x1,
  y0,
  y1,
  z0,
  z1,
  n,
  { use = 0.8, keep = 0.45, mat = OLD, seed = 1, under = 1, ...o } = {},
) {
  const w = x1 - x0,
    m = Math.max(4, Math.min(9, Math.round(w / 0.42))),
    dy = (y1 - y0) / n,
    dz = (z1 - z0) / n,
    dip = u => {
      const a = u - (0.5 + keep * 0.32),
        c = u - (0.5 - keep * 0.34);
      return (
        use * Math.min(dy * 0.62, 0.13) * (Math.exp(-((a / 0.17) ** 2)) + 0.35 * Math.exp(-((c / 0.15) ** 2)))
      );
    };
  for (let i = 0; i < n; i++) {
    const y = y0 + dy * (i + 1),
      z = z0 + dz * i;
    for (let j = 0; j < m; j++) {
      const u0 = j / m,
        u1 = (j + 1) / m,
        a = x0 + w * u0,
        c = x0 + w * u1,
        k = 0.85 + 0.3 * hash(i, j, seed * 31),
        d0 = dip(u0) * k,
        d1 = dip(u1) * k,
        gone = hash(i, j, seed * 31 + 7) < 0.05 * use && (j === 0 || j === m - 1) ? dy * 0.7 : 0,
        lip = 0.45; // the front edge goes first
      b.hex(
        [
          [a, y0 - under, z],
          [c, y0 - under, z],
          [c, y0 - under, z1],
          [a, y0 - under, z1],
          [a, y - d0 * (1 + lip) - gone, z],
          [c, y - d1 * (1 + lip) - gone, z],
          [c, y - d1 * 0.55 - gone, z + dz + 0.02],
          [a, y - d0 * 0.55 - gone, z + dz + 0.02],
        ],
        { mat, course: 0, solid: false, seed: hash(i, 0, seed) * 0.9, ...o },
      );
    }
  }
  for (let i = 0; i < n; i++)
    b.solidOnly([
      [x0, y0 - under, z0 + dz * i],
      [x1, y0 - under, z0 + dz * i],
      [x1, y0 - under, z1],
      [x0, y0 - under, z1],
      [x0, y0 + dy * (i + 1) - 0.05, z0 + dz * i],
      [x1, y0 + dy * (i + 1) - 0.05, z0 + dz * i],
      [x1, y0 + dy * (i + 1) - 0.05, z1],
      [x0, y0 + dy * (i + 1) - 0.05, z1],
    ]);
}
// One side of a doorway, facing whoever comes: stones with their corners gone, worst at the height of an axle. in1: which way the opening is, 1 or -1.
export function jamb(
  b,
  x,
  y,
  z,
  w,
  h,
  d,
  in1,
  { chips = 0.6, seed = 1, mat = OLD, at = null, yaw = 0 } = {},
) {
  const n = Math.max(3, Math.round(h / 0.45)),
    c = Math.cos(yaw),
    s = Math.sin(yaw),
    ox = at?.[0] ?? 0,
    oz = at?.[1] ?? 0,
    put = (X, Y, Z, W, H, D, o) =>
      b.block(ox + X * c + Z * s, Y, oz - X * s + Z * c, W, H, D, { yaw, mat, course: 0, ...o });
  for (let i = 0; i < n; i++) {
    const r = hash(i, seed, 41),
      y0 = y + (h * i) / n,
      H = h / n,
      axle = Math.exp(-(((y0 + H / 2 - y - 0.75) / 0.4) ** 2)),
      cut = chips * (r < 0.3 + 0.5 * axle ? (0.04 + 0.16 * hash(i, seed, 42)) * (0.5 + axle) : 0.01);
    put(x - (in1 * cut) / 2, y0, z, w - cut, H - 0.012, d - cut * 0.7, {
      seed: r,
      tx: 0.99,
      tz: 0.985,
      solid: false,
    });
  }
  b.solidOnly(
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]
      .flatMap(([p, q]) => [[p, q]])
      .map(([p, q]) => {
        const X = x + (p * w) / 2,
          Z = z + (q * d) / 2;
        return [ox + X * c + Z * s, y, oz - X * s + Z * c];
      })
      .concat(
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([p, q]) => {
          const X = x + (p * w) / 2,
            Z = z + (q * d) / 2;
          return [ox + X * c + Z * s, y + h, oz - X * s + Z * c];
        }),
      ),
  );
}
// A wall that people have been taking stone from, from (x0, z0) to (x1, z1), as high as h where nobody could reach it. left(u): how
// much still stands along it, 0 to 1. What was dropped lies at its foot. scrawls: whether people have written on it.
export function quarried(
  b,
  x0,
  z0,
  x1,
  z1,
  y,
  h,
  t,
  { left = () => 0.7, course = 0.62, seed = 1, scrawls = true, rest = () => y, mat = OLD, heap = 1 } = {},
) {
  const L = Math.hypot(x1 - x0, z1 - z0),
    yaw = Math.atan2(-(z1 - z0), x1 - x0),
    n = Math.max(1, Math.round(L / 1.55)),
    w = L / n,
    rows = Math.round(h / course),
    top = Array.from({ length: n }, (_, i) =>
      Math.max(0, Math.min(rows, Math.round(rows * left((i + 0.5) / n) + (hash(i, seed, 51) - 0.5) * 2.2))),
    );
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n,
      X = x0 + (x1 - x0) * u,
      Z = z0 + (z1 - z0) * u,
      g = Math.min(rest(X, Z), y) - 0.8,
      m = Math.max(0, Math.min(top[i], top[i - 1] ?? 0, top[i + 1] ?? 0) - 1);
    if (m > 0)
      b.block(X, g, Z, w + 0.01, y + m * course - g, t, {
        yaw,
        mat,
        course,
        glyph: scrawls && hash(i, seed, 52) < 0.6 ? 1 : 0,
        seed: hash(Math.floor(i / 3), seed, 53),
      }); // one piece where nobody has got to yet
    for (let j = m; j < top[i]; j++)
      for (const s of [-1, 1]) {
        const last = j === top[i] - 1;
        if (last && hash(i * 2 + s, j + seed, 54) < 0.4) continue;
        const off = (hash(i * 2 + s, j, seed + 55) - 0.5) * (last ? 0.14 : 0.04),
          a = (s * w) / 4 + (j % 2 ? 0.12 : -0.12);
        b.block(
          X + Math.cos(yaw) * a,
          m ? y + j * course : j ? y + j * course : g,
          Z - Math.sin(yaw) * a,
          w / 2 - 0.015,
          j || m ? course - 0.012 : y + course - g,
          t * (0.93 + 0.1 * hash(i, j, seed + 56)),
          {
            yaw: yaw + off * 0.6,
            mat,
            course: 0,
            seed: hash(i * 3 + s, j, seed + 57),
            dz: 0,
            tx: 0.985,
            tz: 0.985,
          },
        );
      }
    if (hash(i, seed, 58) < 0.5 * heap) {
      const k = 1 + Math.floor(3 * hash(i, seed, 59));
      for (let q = 0; q < k; q++) {
        const a = (hash(i, q, seed + 60) - 0.5) * w * 1.4,
          o = (hash(i, q, seed + 61) > 0.5 ? 1 : -1) * (t / 2 + 0.4 + 1.5 * hash(i, q, seed + 62)),
          px = X + Math.cos(yaw) * a + Math.sin(yaw) * o,
          pz = Z - Math.sin(yaw) * a + Math.cos(yaw) * o;
        b.block(
          px,
          rest(px, pz) - 0.12,
          pz,
          0.5 + 0.5 * hash(i, q, seed + 63),
          0.3 + 0.2 * hash(q, i, seed + 64),
          0.45,
          {
            mat,
            course: 0,
            yaw: 6 * hash(i, q, seed + 65),
            roll: (hash(i, q, seed + 66) - 0.5) * 0.7,
            tx: 0.9,
            tz: 0.9,
            solid: q === 0,
          },
        );
      }
    }
  }
  return top.map(v => v * course);
}
// Stones already stacked to be carted off, a sledge, and the poles they were let down on.
export function takings(b, x, y, z, yaw, seed = 1) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    at = (u, v, w, W, H, D, o) =>
      b.block(x + u * c + w * s, y + v, z - u * s + w * c, W, H, D, { ...o, yaw: yaw + (o.yaw ?? 0) });
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 4 - j; i++)
      if (hash(i, j, seed + 70) > 0.15)
        at((i - (3 - j) / 2) * 0.72, j * 0.4 - 0.05, 0, 0.68, 0.39, 0.55, {
          mat: OLD,
          course: 0,
          seed: hash(i, j, seed + 71),
          yaw: (hash(i, j, seed + 72) - 0.5) * 0.14,
        });
  for (const u of [-0.5, 0.5]) at(2.6, 0, u, 2.3, 0.14, 0.14, { mat: WOOD, solid: false });
  for (let i = 0; i < 4; i++) at(1.9 + i * 0.5, 0.12, 0, 0.14, 0.07, 1.3, { mat: WOOD, solid: false });
  at(2.5, 0.19, 0, 0.7, 0.42, 0.6, { mat: OLD, course: 0, seed: 0.3 });
  for (const u of [-0.25, 0.25]) at(-2.1, 0, u, 0.09, 3.1, 0.09, { mat: WOOD, roll: -0.35, solid: false });
  for (let i = 0; i < 7; i++)
    at(-2.0 + i * 0.135, 0.3 + i * 0.4, 0, 0.05, 0.05, 0.6, { mat: WOOD, solid: false });
}
