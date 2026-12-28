// The towns: what people have made out of what they found. Brick and mud on robbed stone for people, cones and ribbons for those who
// believe, plate and pylons for the machines, and one old tower with a light in it for those who were here first.
import { Mason } from 'base/blocks.js';
import { Homes, STONE, DAUB, WOOD, BURNT, GLOW, STRAW, IRON, EARTH, OLD, cloth, layOut } from 'base/homes.js';
import { stair, jamb, quarried, takings } from 'base/worn.js';
import { hash, smooth } from 'base/random.js';
import { sample, road, extra } from './land.js';

const frame = (b, p) => {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw);
  return (x, y, z, W, H, D, m = {}) =>
    b.block(p.x + x * c + z * s, y, p.z - x * s + z * c, W, H, D, { ...m, yaw: p.yaw + (m.yaw ?? 0) });
};
// A place from the realm, made ready to be drawn and lived in.
export function town(p, world, sort) {
  const h = {
    id: p.id,
    x: p.x,
    z: p.z,
    y: p.y,
    side: hash(Math.round(p.x), Math.round(p.z), 701) > 0.5 ? 1 : -1,
    sort,
    pad: p.R,
    world,
    wild: 0,
    tag: world.tag,
    fields: Array.from({ length: p.fields }, (_, i) => {
      const a = 1.2 + i * 2.1 + hash(Math.round(p.x), i, 702);
      return {
        x: Math.cos(a) * 58,
        z: Math.sin(a) * 58,
        w: 11,
        d: 8,
        c: Math.cos(a),
        s: Math.sin(a),
        used: true,
      };
    }),
  };
  h.spots = [{ x: 0, z: 0, r: 6 }];
  layOut(h, road, 13);
  h.well = { x: 5.5 * h.side, z: -4.5 };
  if (sort === 'old') {
    h.plots = h.plots.slice(0, 1);
    Object.assign(h.plots[0], { x: 0, z: -13, r: 9, w: 10, d: 10, yaw: Math.PI });
    h.fire = false;
    h.lamps = [
      [-3.2, 2.2, -5.4, 0.9],
      [3.2, 2.2, -5.4, 0.9],
      [0, 13, -13, 1.6],
    ];
  }
  if (sort === 'zealot')
    h.lamps = [
      [0, 9.2, -9, 1.4, 1.4],
      ...Array.from({ length: 5 }, (_, i) => [Math.cos(i * 1.26) * 6.4, 0.5, Math.sin(i * 1.26) * 6.4, 0.45]),
    ];
  if (sort === 'machine') {
    h.fire = true;
    h.lamps = [
      [8, 7.6, 8, 1.1],
      [-10, 9.6, 3, 1.1],
    ];
  }
  const path = (x, z, w, k) => [h.x + Math.sign(x) * 0.5, h.z, h.x + x, h.z + z, w, k, 0, 1];
  h.trodden = [
    [h.x, h.z, h.x + 0.1, h.z, sort === 'old' ? 7 : 12.5, 0.8, 0, 1],
    ...h.plots
      .slice(0, 9)
      .map(p =>
        path(p.x - Math.sin(p.yaw) * (p.d / 2 + 0.8), p.z - Math.cos(p.yaw) * (p.d / 2 + 0.8), 0.8, 0.7),
      ),
    ...(sort === 'old' ? [] : [path(h.graves.x, h.graves.z, 0.6, 0.5)]),
  ];
  return h;
}
// A house of mud brick on a footing of stones from somewhere better.
function adobe(b, p, o) {
  const at = frame(b, p),
    { w, d, seed } = p,
    k = Math.round(seed * 9999),
    H = 2.6 + 0.5 * seed + (p === o.first ? 0.6 : 0),
    foot = 0.62 * (1 + Math.floor(2.6 * hash(k, 1, 711))),
    gone = o.gone ?? 0,
    wall = o.burnt ? 1.1 + seed : gone > 0.6 ? H * 0.6 : H,
    door = (seed - 0.5) * w * 0.4,
    X = (x, z) => {
      const c = Math.cos(p.yaw),
        s = Math.sin(p.yaw);
      return [p.x + x * c + z * s, p.z - x * s + z * c];
    },
    dark = o.burnt ? { mat: BURNT } : {};
  at(0, -1, 0, w, 1 + foot, d, { mat: OLD, course: 0.5, seed: hash(k, 2, 711), glyph: 1 });
  at(0, foot, 0, w - 0.14, wall - foot, d - 0.14, {
    mat: DAUB,
    tx: 0.975,
    tz: 0.965,
    seed: hash(k, 3, 711),
    glyph: hash(k, 4, 711) < 0.7 ? 1 : 0,
    ...dark,
  });
  if (!o.burnt && gone < 0.6) {
    for (const [x, z, W, D] of [
      [0, -d / 2 + 0.18, w - 0.3, 0.3],
      [0, d / 2 - 0.18, w - 0.3, 0.3],
      [-w / 2 + 0.22, 0, 0.3, d - 0.4],
      [w / 2 - 0.22, 0, 0.3, d - 0.4],
    ])
      at(x, wall - 0.02, z, W, 0.34 + 0.12 * hash(k, Math.round(x * 3 + z), 712), D, {
        mat: DAUB,
        seed: 0.3,
        tx: 0.98,
      });
    for (let i = 0; i < 5; i++)
      at(
        -w / 2 + 0.6 + (i * (w - 1.2)) / 4,
        wall - 0.34,
        -d / 2 - 0.04,
        0.16,
        0.16,
        0.7 + 0.3 * hash(k, i, 713),
        { mat: WOOD, solid: false },
      );
  }
  // the doorway: two stones that were never meant to be a doorway, knocked about by everything that has been carried through it
  for (const s of [-1, 1]) {
    const [jx, jz] = [door + s * 0.72, -d / 2 - 0.06];
    jamb(b, jx, -0.1, jz, 0.42, 2.05, 0.5, -s, {
      chips: 0.9,
      seed: (k % 97) + s,
      at: [p.x, p.z],
      yaw: p.yaw,
    });
  }
  at(door, 1.95, -d / 2 - 0.06, 2.0, 0.34, 0.52, {
    mat: OLD,
    course: 0,
    seed: hash(k, 5, 711),
    solid: false,
  });
  at(door, -0.05, -d / 2 - 0.02, 1.02, 2.0, 0.12, { mat: o.burnt || gone ? BURNT : WOOD, solid: false });
  at(door, -0.16, -d / 2 - 0.55, 1.5, 0.22, 0.7, { mat: OLD, course: 0, tz: 0.9, seed: 0.2, solid: false });
  if (o.burnt) {
    for (let i = 0; i < 4; i++)
      at((hash(k, i, 714) - 0.5) * w * 0.8, wall - 0.3, (hash(k, i, 715) - 0.5) * d * 0.7, 0.18, 0.18, 2.6, {
        mat: BURNT,
        yaw: 3 * hash(k, i, 716),
        pitch: 0.5 * hash(k, i, 717),
        solid: false,
      });
    return;
  }
  const lit = !gone;
  for (const x of [door + 1.7, door - 1.7])
    if (Math.abs(x) < w / 2 - 0.4) {
      at(x, 1.5, -d / 2 + 0.02, 0.34, 0.46, 0.1, { mat: lit ? GLOW : BURNT, solid: false });
      at(x, 1.38, -d / 2 - 0.02, 0.56, 0.12, 0.2, { mat: OLD, course: 0, solid: false });
    }
  if (gone) return;
  if (hash(k, 6, 711) < 0.45) {
    const [sx, sz] = X(w / 2 + 0.55, -d / 2 + 0.2);
    const m = new Mason(seed);
    stair(m, -0.5, 0.5, -0.1, wall, 0, d - 0.6, 9, {
      use: 0.8,
      keep: 0.5,
      seed: k % 89,
      mat: OLD,
      under: 0.3,
    });
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw);
    for (let i = 0; i < m.p.length; i += 3) {
      const x = m.p[i],
        z = m.p[i + 2],
        u = m.n[i],
        v = m.n[i + 2];
      b.p.push(sx + x * c + z * s, m.p[i + 1], sz - x * s + z * c);
      b.n.push(u * c + v * s, m.n[i + 1], -u * s + v * c);
    }
    b.f.push(...m.f);
    b.m.push(...m.m);
    for (let i = 0; i < 4; i++)
      at(
        w / 2 + 0.55,
        -0.4,
        -d / 2 + 0.2 + ((i + 0.5) * (d - 0.6)) / 4,
        1,
        0.4 + (wall * (i + 0.6)) / 4,
        (d - 0.6) / 4,
        { mat: OLD, course: 0.4, seed: 0.5 },
      );
  } // up to the roof, where people sleep in summer
  if (hash(k, 7, 711) < 0.6) {
    const c = o.cloth,
      y0 = wall - 0.35,
      L = w * 0.6,
      z0 = -d / 2,
      z1 = -d / 2 - 1.9;
    for (const s of [-1, 1]) at(door + (s * L) / 2, -0.2, z1, 0.08, 2.15, 0.08, { mat: WOOD, solid: false });
    const q = (x, y, z) => {
        const [a, e] = X(x, z);
        return [a, y, e];
      },
      A = [
        q(door - L / 2, y0, z0),
        q(door + L / 2, y0, z0),
        q(door + L / 2, 1.95, z1),
        q(door - L / 2, 1.95, z1),
      ];
    b.hex([...A, ...A.map(v => [v[0], v[1] + 0.03, v[2]])], { ...c, glyph: -1, solid: false });
  }
  for (let i = 0; i < 4; i++)
    if (hash(k, i, 718) < 0.7) {
      const x = -w / 2 + 0.4 + (w - 0.8) * hash(k, i, 719),
        r = 0.24 + 0.2 * hash(k, i, 720);
      if (Math.abs(x - door) < 1.1) continue;
      at(x, -0.05, -d / 2 - 0.5, r, r * 1.5, r, { mat: EARTH, tx: 0.62, tz: 0.62, yaw: i, solid: false });
    } // jars
  if (hash(k, 8, 711) < 0.5) at(-w / 2 - 0.4, -0.05, 0.4, 0.5, 0.8, 1.6, { mat: WOOD, solid: false });
  if (hash(k, 9, 711) < 0.4)
    at(w * 0.2, wall, 0.3, 1.2, 0.7, 1.2, { mat: STRAW, tx: 0.7, tz: 0.7, solid: false });
}
function cone(b, p, o) {
  const at = frame(b, p),
    k = Math.round(p.seed * 9999),
    r = p.d * 0.62,
    H = 5.2 + 2.2 * p.seed;
  if (o.burnt || o.gone > 0.6) {
    // its footing, and what stands of the poles
    for (let i = 0; i < 9; i++)
      if (hash(k, i, 733) < 0.8) {
        const a = (i / 9) * 6.283;
        at(Math.cos(a) * r * 0.8, -0.6, Math.sin(a) * r * 0.8, r * 0.6, 0.8 + 0.7 * hash(k, i, 734), 0.55, {
          mat: OLD,
          course: 0.4,
          yaw: Math.PI / 2 - a,
          seed: hash(k, i, 735),
        });
      }
    at(0, -0.1, 0, r * 1.3, 0.16, r * 1.3, { mat: BURNT, tx: 0.7, tz: 0.7, solid: false });
    for (let i = 0; i < 6; i++)
      at(
        (hash(k, i, 736) - 0.5) * r,
        -0.2,
        (hash(k, i, 737) - 0.5) * r,
        0.15,
        1.6 + 2.6 * hash(k, i, 738),
        0.15,
        {
          mat: o.burnt ? BURNT : WOOD,
          pitch: (hash(k, i, 739) - 0.5) * 0.9,
          roll: (hash(k, i, 740) - 0.5) * 0.9,
          solid: false,
        },
      );
    return;
  }
  for (const y of [0, Math.PI / 4]) {
    at(0, -0.8, 0, r * 1.62, 1.6, r * 1.62, {
      mat: OLD,
      course: 0.4,
      yaw: y,
      tx: 0.97,
      tz: 0.97,
      glyph: 1,
      seed: hash(k, 1, 731),
    });
    at(0, 0.8, 0, r * 1.56, H - 0.8, r * 1.56, {
      mat: 15,
      yaw: y,
      tx: 0.16,
      tz: 0.16,
      seed: hash(k, 2, 731),
      glyph: -1,
    });
  }
  at(0, -0.1, -r * 0.84, 1.0, 1.7, 0.6, { mat: OLD, course: 0, tx: 0.7 });
  at(0, 0.02, -r * 0.84 - 0.28, 0.6, 1.35, 0.1, { mat: o.gone ? BURNT : GLOW, tx: 0.7, solid: false });
  at(0, H - 0.1, 0, 0.07, 1.5, 0.07, { mat: WOOD, solid: false });
  at(0.02, H + 0.5, 0, 0.5, 0.9, 0.03, { ...o.cloth, solid: false });
}
function shed(b, p, o) {
  const at = frame(b, p),
    k = Math.round(p.seed * 9999),
    { w, d } = p,
    H = 3.4 + 1.6 * p.seed,
    iron = { mat: o.burnt ? BURNT : IRON };
  at(0, -0.8, 0, w + 0.5, 1.2, d + 0.5, { mat: OLD, course: 0.6, seed: 0.3, glyph: 0 });
  if (o.burnt) {
    for (const [x, z, W, D] of [
      [-w / 2, 0, 0.2, d],
      [w / 2, 0, 0.2, d * 0.7],
      [0, d / 2, w, 0.2],
      [-w * 0.3, -d / 2, w * 0.35, 0.2],
    ])
      at(x, 0.4, z, W, 0.7 + 1.9 * hash(k, Math.round(x * 3 + z), 742), D, {
        mat: IRON,
        seed: hash(k, Math.round(x + z), 743),
      });
    for (let i = 0; i < 4; i++)
      at((hash(k, i, 744) - 0.5) * w * 0.7, 0.45, (hash(k, i, 745) - 0.5) * d * 0.6, 0.2, 0.2, 2.8, {
        mat: BURNT,
        yaw: 3 * hash(k, i, 746),
        pitch: 0.4 * hash(k, i, 747),
        solid: false,
      });
    return;
  }
  at(0, 0.4, 0, w, H - 0.4, d, { ...iron, tx: 0.94, tz: 0.9, seed: hash(k, 1, 741) });
  at(0, H, 0, w * 0.9, 0.9, d * 0.86, { ...iron, tz: 0.35, seed: 0.6 });
  for (let i = 0; i < 5; i++)
    at(-w / 2 + 0.3 + (i * (w - 0.6)) / 4, 0.3, -d / 2 - 0.02, 0.14, H - 0.4, 0.2, {
      ...iron,
      tz: 0.6,
      solid: false,
    });
  at(0.2, 0.35, -d / 2 - 0.06, 1.5, 2.3, 0.14, { mat: BURNT, solid: false });
  at(0.2, 2.75, -d / 2 - 0.1, 1.5, 0.12, 0.14, { mat: o.gone ? BURNT : GLOW, solid: false });
  at(w / 2 - 0.5, H, 0.4, 0.4, 2.4 + 2 * hash(k, 2, 741), 0.4, { ...iron, tx: 0.8 });
  for (let i = 0; i < 3; i++)
    at(w / 2 + 0.6, -0.1, -1 + i * 0.9, 0.8, 0.5 + 0.7 * hash(k, i, 742), 0.7, {
      ...iron,
      yaw: i,
      roll: 0.2,
      solid: i < 1,
    });
}
function seat(b, p, o) {
  // older than the ruins, or the only one that was looked after
  const { g } = o;
  for (const s of [-1, 1]) {
    b.block(s * 3.6, -1.2, -13, 2.8, 17, 9, { mat: OLD, course: 0.8, tx: 0.84, tz: 0.8, seed: 0.3 });
    b.block(s * 3.4, 0, -7.6, 0.5, 1.8, 0.5, { mat: OLD, course: 0, tx: 0.8 });
    b.block(s * 3.2, 1.8, -5.6, 0.36, 0.5, 0.36, { mat: GLOW, tx: 0.6, tz: 0.6, solid: false });
    b.block(s * 3.2, -0.3, -5.6, 0.6, 2.1, 0.6, { mat: OLD, course: 0, tx: 0.7, tz: 0.7 });
  }
  b.block(0, -1.2, -15.6, 5, 14.6, 3, { mat: OLD, course: 0.8, tz: 0.8, seed: 0.5 });
  b.block(0, 4.6, -10.4, 4.6, 9, 3, { mat: OLD, course: 0.8, tx: 0.9, seed: 0.7 });
  b.block(0, 12, -13, 2, 1.6, 2, { mat: GLOW, solid: false });
  b.block(0, 15.8, -13, 8.4, 0.9, 8.4, { mat: OLD, course: 0, tx: 0.8, tz: 0.8 });
  stair(b, -2.6, 2.6, g(0, -4) - 0.05, 0.9, -5.0, -8.4, 5, { use: 0.15, keep: 0, seed: 4 });
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * 6.283 + 0.12,
      R = 27,
      x = Math.cos(a) * R,
      z = Math.sin(a) * R;
    if (road(o.h.x + x, o.h.z + z) < 4.2) continue;
    b.block(x, g(x, z) - 0.9, z, 5.4, 3.1 + 0.5 * hash(i, 3, 751), 0.9, {
      mat: OLD,
      course: 0.6,
      yaw: Math.PI / 2 - a,
      seed: hash(i, 4, 751),
    });
  }
  for (let i = 0; i < 12; i++) {
    const x = ((i % 4) - 1.5) * 5.2,
      z = 4 + Math.floor(i / 4) * 5;
    b.block(x, g(x, z) - 0.3, z, 0.6, 1.5, 0.35, { mat: OLD, course: 0, tx: 0.7, seed: hash(i, 5, 751) });
  } // one stone for each of those who stopped
}
const STYLE = { human: adobe, zealot: cone, machine: shed, old: seat };

export class Towns extends Homes {
  constructor(stage) {
    super(stage, {
      homes: [],
      road,
      sample,
      daub: 0x8a705a,
      bare: 1,
      bounce: [0.135, 0.095, 0.06],
      smoke: 0.4,
    });
    this.U.uOld.value.setHex(0x8f7450);
  }
  home(h, q, world, away) {
    const { sort } = h,
      b = new Mason(hash(Math.round(h.x), 3, 761)),
      d = { x: h.x, y: h.y, z: h.z, yaw: 0 },
      on = q.folk,
      gone = away > 0 ? Math.min(0.95, 0.2 + away * 0.35) : away < 0 && !on ? 0.9 : 0,
      flags = [],
      g = (x, z) => sample(h.x + x, h.z + z) - h.y,
      c = on ? cloth(world, on) : { mat: EARTH },
      put = STYLE[sort],
      n = Math.max(q.houses, on ? 0 : 3);
    h.plots.forEach((p, i) => {
      const o = { gone, cloth: c, first: h.plots[0], g, h };
      if (i < n) put(b, p, o);
      else if (i < n + q.burnt) put(b, p, { ...o, burnt: true });
      else if (sort !== 'old' && i < n + q.burnt + 4) {
        // left long ago by whoever was here before, and used for its stones
        const c1 = Math.cos(p.yaw),
          s1 = Math.sin(p.yaw),
          P = (x, z) => [p.x + x * c1 + z * s1, p.z - x * s1 + z * c1],
          W = p.w / 2,
          D = p.d / 2,
          k = Math.round(p.seed * 99);
        for (const [a, e, l, r] of [
          [[-W, D], [W, D], 0.9, 0.3],
          [[-W, -D], [-W, D], 0.4, 0.9],
          [[W, D], [W, -D], 0.5, 0.05],
        ])
          quarried(b, ...P(...a), ...P(...e), g(p.x, p.z), 2.7, 0.5, {
            left: u => l + (r - l) * u,
            course: 0.45,
            seed: k + l * 9,
            rest: g,
            heap: 0.7,
          });
      }
    });
    // low walls between one household and the next
    if (sort === 'human')
      for (let i = 1; i < Math.min(n, 8); i++) {
        const p = h.plots[i],
          q1 = h.plots
            .slice(0, n)
            .filter(o => o !== p)
            .sort((a, e) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(e.x - p.x, e.z - p.z))[0];
        if (!q1 || hash(i, Math.round(h.x), 767) < 0.35 || Math.hypot(q1.x - p.x, q1.z - p.z) > 19) continue;
        const L = Math.hypot(q1.x - p.x, q1.z - p.z) - 5.5,
          X = (p.x + q1.x) / 2,
          Z = (p.z + q1.z) / 2;
        if (L < 1.5 || road(h.x + X, h.z + Z) < 4 || Math.hypot(X, Z) < 9) continue;
        b.block(X, g(X, Z) - 0.5, Z, L, 1.75, 0.34, {
          mat: DAUB,
          yaw: Math.atan2(-(q1.z - p.z), q1.x - p.x),
          tz: 0.8,
          glyph: 1,
          seed: hash(i, 4, 768),
        });
      }
    if (h.fire !== false) {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * 6.283;
        b.block(Math.cos(a) * 0.85, g(0, 0) - 0.1, Math.sin(a) * 0.85, 0.42, 0.34, 0.32, {
          mat: OLD,
          course: 0,
          yaw: -a,
          tx: 0.8,
          tz: 0.8,
          solid: false,
        });
      }
      if (on) {
        for (let i = 0; i < 4; i++)
          b.block(0, 0.05 + i * 0.06, 0, 0.9, 0.12, 0.14, {
            mat: i % 2 ? GLOW : BURNT,
            yaw: i * 0.9,
            solid: false,
          });
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * 6.283 + 0.5;
          b.block(Math.cos(a) * 2.7, -0.05, Math.sin(a) * 2.7, 1.4, 0.42, 0.5, {
            mat: OLD,
            course: 0,
            yaw: -a + Math.PI / 2,
            tx: 0.95,
            tz: 0.9,
            seed: hash(i, 1, 762),
          });
        }
      }
    }
    if (sort !== 'old') {
      // the well: the reason any of this is here. The rope has cut into its rim
      const { x, z } = h.well;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.283,
          dip = 0.13 * hash(i, 2, 763);
        b.block(x + Math.cos(a) * 1.05, -0.3, z + Math.sin(a) * 1.05, 0.7, 1.05 - dip, 0.36, {
          mat: OLD,
          course: 0,
          yaw: Math.PI / 2 - a,
          seed: hash(i, 3, 763),
          tx: 0.95,
        });
      }
      b.block(x, -0.3, z, 1.7, 0.75, 1.7, { mat: BURNT, solid: false });
      for (const s of [-1, 1]) b.block(x + s * 1.2, -0.3, z, 0.16, 2.7, 0.16, { mat: WOOD });
      b.block(x, 2.2, z, 2.8, 0.14, 0.14, { mat: WOOD, solid: false })
        .block(x + 0.2, 0.9, z, 0.03, 1.3, 0.03, { mat: STRAW, solid: false })
        .block(x + 0.2, 0.7, z, 0.3, 0.32, 0.3, { mat: WOOD, tx: 1.1, tz: 1.1, solid: false })
        .block(x + 1.9, -0.1, z + 0.9, 1.5, 0.42, 0.6, { mat: OLD, course: 0, seed: 0.4 });
      takings(b, h.pile.x, g(h.pile.x, h.pile.z), h.pile.z, 0.8 * h.side, Math.round(h.x) % 97);
    }
    if (on && sort !== 'old') {
      const { store: s } = h,
        stacks = Math.min(6, Math.round(world.days(h.id) / 14));
      if (sort === 'machine') {
        for (const x of [-10, 8]) {
          const z = x < 0 ? 3 : 8,
            H = x < 0 ? 9 : 7;
          for (const u of [-1, 1])
            for (const v of [-1, 1])
              b.block(x + u, -0.5, z + v, 0.2, H, 0.2, { mat: IRON, pitch: -v * 0.09, roll: u * 0.09 });
          b.block(x, H - 0.4, z, 1.1, 0.8, 1.1, { mat: GLOW, solid: false });
        }
      } else if (sort === 'zealot') {
        b.block(0, -0.4, -9, 1.6, 0.9, 1.6, { mat: OLD, course: 0, tx: 0.9, tz: 0.9 }).block(
          0,
          0.4,
          -9,
          0.3,
          8.6,
          0.3,
          { mat: WOOD, tx: 0.6, tz: 0.6 },
        );
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * 6.283,
            x0 = Math.cos(a) * 8,
            z0 = -9 + Math.sin(a) * 8;
          b.hex(
            [
              [0, 8.6, -9],
              [0.04, 8.6, -9],
              [x0 + 0.04, 2.2, z0],
              [x0, 2.2, z0],
              [0, 8.63, -9],
              [0.04, 8.63, -9],
              [x0 + 0.04, 2.23, z0],
              [x0, 2.23, z0],
            ],
            { mat: STRAW, solid: false },
          );
          for (let j = 1; j < 5; j++) {
            const t = j / 5;
            b.block(x0 * t, 8.6 - 6.4 * t - 0.5, -9 + (z0 + 9) * t, 0.26, 0.5, 0.02, {
              mat: (i + j) % 3 ? c.mat : 15,
              glyph: -1,
              yaw: a,
              solid: false,
            });
          }
        }
        for (let i = 0; i < 5; i++)
          b.block(Math.cos(i * 1.26) * 6.4, -0.1, Math.sin(i * 1.26) * 6.4, 0.14, 0.4, 0.14, {
            mat: GLOW,
            solid: false,
          });
      }
      for (const u of [-1, 1])
        for (const v of [-1, 1]) b.block(s.x + u * 1.9, -0.3, s.z + v * 1.5, 0.12, 2.5, 0.12, { mat: WOOD });
      b.block(s.x, 2.15, s.z, 4.4, 0.05, 3.6, { ...c, glyph: -1, pitch: 0.07, solid: false });
      b.block(s.x, -0.1, s.z + 1, 3.4, 0.9, 0.8, { mat: WOOD });
      for (let i = 0; i < 7; i++)
        b.block(
          s.x - 1.5 + i * 0.5,
          0.8,
          s.z + 1 + 0.2 * (hash(i, 1, 764) - 0.5),
          0.26,
          0.2 + 0.2 * hash(i, 2, 764),
          0.26,
          { mat: [EARTH, STRAW, IRON, EARTH][i % 4], tx: 0.7, tz: 0.7, solid: false },
        );
      for (let i = 0; i < stacks; i++)
        b.block(s.x - 1.4 + (i % 3) * 0.95, -0.05 + Math.floor(i / 3) * 0.55, s.z - 0.8, 0.8, 0.6, 0.7, {
          mat: STRAW,
          tx: 0.75,
          tz: 0.8,
          yaw: 0.2 * i,
        });
      const p = h.pole;
      b.block(p.x, -0.4, p.z, 0.16, 7.6, 0.16, { mat: WOOD, tx: 0.7, tz: 0.7 });
      b.block(p.x, 6.75, p.z, 1.5, 0.09, 0.09, { mat: WOOD, solid: false });
      flags.push({
        at: { x: h.x + p.x, y: h.y + 6.74, z: h.z + p.z + 0.07 },
        w: 1.2,
        h: 2.5,
        yaw: 0.6 * h.side,
        folk: on,
        world,
      });
      const m = h.plots[0];
      if (m) {
        const C = Math.cos(m.yaw),
          S = Math.sin(m.yaw);
        flags.push({
          at: {
            x: h.x + m.x - (m.d / 2 + 0.3) * S + 2.6 * C,
            y: h.y + 2.9,
            z: h.z + m.z - (m.d / 2 + 0.3) * C - 2.6 * S,
          },
          w: 0.8,
          h: 1.4,
          yaw: m.yaw,
          folk: on,
          world,
        });
      }
    }
    const e = h.graves;
    for (let i = 0; i < Math.min(26, q.graves); i++) {
      const x = e.x + ((i % 6) - 2.5) * 1.6 + 0.4 * hash(i, 1, 852),
        z = e.z + (Math.floor(i / 6) - 1.5) * 2.2 + 0.3 * hash(i, 2, 852),
        y = g(x, z);
      b.block(x, y - 0.3, z, 0.44, 0.8 + 0.5 * hash(i, 3, 852), 0.2, {
        mat: sort === 'machine' ? IRON : OLD,
        course: 0,
        yaw: (hash(i, 4, 852) - 0.5) * 0.5,
        roll: (hash(i, 5, 852) - 0.5) * (0.2 + gone * 0.5),
        tx: 0.8,
        seed: hash(i, 6, 852),
      });
      b.block(x, y - 0.12, z + 0.75, 0.7, 0.26, 1.3, { mat: STONE, tx: 0.6, tz: 0.8, solid: false });
    }
    for (const [i, f] of h.fields.entries())
      if (on && f.used)
        for (let r = 0; r < 6; r++)
          for (let j = 0; j < 9; j++) {
            const u = (r - 2.5) * 2.4,
              v = (j - 4) * 1.7,
              x = f.x + u * f.c + v * f.s,
              z = f.z - u * f.s + v * f.c;
            if (road(h.x + x, h.z + z) < 3 || hash(r * 9 + j, i, 765) < 0.12) continue;
            const y = g(x, z),
              H = 0.5 + 0.6 * hash(r * 9 + j, i, 766) * smooth(0, 1, world.season === 3 ? 0.4 : 1);
            b.block(x, y - 0.1, z, 0.75, H, 0.75, { mat: STRAW, tx: 0.12, tz: 0.12, yaw: j, solid: false });
          } // what will grow
    for (let i = 0; i < 48 && sort !== 'old'; i++) {
      const a = (i / 48) * 6.283,
        R = 50,
        x = Math.cos(a) * R,
        z = Math.sin(a) * R,
        k = hash(i >> 2, 5, 853),
        top = [0, 0.5, 0.8, 1.1];
      if (
        (k <= top[q.wall] && q.wall) ||
        k > top[q.walled ?? 0] ||
        !q.walled ||
        road(h.x + x, h.z + z) < 4.5 ||
        hash(i, 8, 854) < 0.18
      )
        continue;
      const low = 0.25 + 1.1 * hash(i, 9, 854) ** 2;
      b.block(x, g(x, z) - 0.8, z, 4.2 + 2.4 * hash(i, 10, 854), 0.8 + low, 0.8, {
        mat: i % 3 ? DAUB : OLD,
        course: 0.6,
        yaw: Math.PI / 2 - a,
        tx: 0.86,
        tz: 0.7,
        seed: hash(i, 2, 855),
      });
      if (low > 0.6)
        b.block(x * 1.045, g(x * 1.045, z * 1.045) - 0.12, z * 1.045, 0.9, 0.5, 0.6, {
          mat: i % 3 ? DAUB : OLD,
          yaw: 6 * hash(i, 11, 854),
          roll: 0.2,
          tx: 0.9,
          tz: 0.9,
        });
    } // what is left of a wall that came down
    if (q.wall && sort !== 'old')
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * 6.283,
          R = 50,
          x = Math.cos(a) * R,
          z = Math.sin(a) * R;
        if (
          hash(i >> 2, 5, 853) > [0, 0.5, 0.8, 1.1][q.wall] ||
          road(h.x + x, h.z + z) < 4.5 ||
          (gone && hash(i, 7, 854) < gone)
        )
          continue;
        b.block(x, g(x, z) - 0.8, z, 6.6, 2.2 + 0.45 * q.wall + 0.4 * hash(i, 1, 855), 0.8, {
          mat: i % 3 ? DAUB : OLD,
          course: 0.6,
          yaw: Math.PI / 2 - a,
          tz: 0.7,
          glyph: 1,
          seed: hash(i, 2, 855),
        });
      }
    this.thing(h.id, d, b, { flags, reach: 80 });
  }
}
