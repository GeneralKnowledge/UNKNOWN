// Lays out a place to play from a mix and a seed. Metres; y is up; yaw 0 looks along -z.
// Side-on games run along +x with z always 0. The others run towards -z.
// Nothing here draws or moves: sim.js plays it, solid.js and paper.js show it.
import { rng, noise, smooth } from 'base/random.js';

export const BODY = {
  foot: { r: 0.4, h: 1.7, v: 7, jump: 8.4, grip: 11, air: 5, size: 1 },
  car: { r: 0.95, h: 1.3, v: 15, jump: 9, grip: 1.7, air: 1.2, size: 2 },
  wings: { r: 0.6, h: 0.9, v: 10, jump: 0, grip: 2.6, air: 2.6, size: 1.35 },
};
const LEVEL = { easy: 0, medium: 1, hard: 2 };
export const TOP = 15; // as high as anything flies
const box = (x, y0, z, hx, y1, hz, kind = 'pad') => ({
  x0: x - hx,
  x1: x + hx,
  y0,
  y1,
  z0: z - hz,
  z1: z + hz,
  kind,
});
// How high the land goes away from where you play, and how it lies inside.
const FAR = {
  desert: (x, z) => 26 * Math.abs(noise(x / 210, z / 260, 3)) + 5 * noise(x / 60, z / 60, 4) + 6,
  green: (x, z) => 60 * Math.max(0, noise(x / 330, z / 330, 5) + 0.25) + 7 * noise(x / 70, z / 70, 6),
  snow: (x, z) =>
    190 * Math.max(0, noise(x / 420, z / 420, 7) + 0.2) ** 1.4 +
    9 * noise(x / 80, z / 80, 8) +
    14 * Math.abs(noise(x / 130, z / 130, 9)),
  islands: (x, z) => -7 + 34 * Math.max(0, noise(x / 190, z / 190, 11) - 0.22) * 1.6,
  city: () => 0,
  moon: (x, z) => 16 * noise(x / 200, z / 200, 13) + 3 * noise(x / 40, z / 40, 14),
};

export function build(mix, seed) {
  const r = rng(seed),
    does = k => mix.does.includes(k),
    side = mix.view === 'side',
    B = BODY[mix.who],
    hard = LEVEL[mix.hard],
    wings = mix.who === 'wings',
    car = mix.who === 'car',
    flatFly = wings && mix.view === 'above',
    g = mix.world === 'moon' ? 10.5 : 20,
    k = B.size;
  const pads = does('jump') && !wings,
    L = {
      mix,
      seed,
      g,
      side,
      flatFly,
      boxes: [],
      pads: null,
      gems: [],
      foes: [],
      stones: [],
      arches: [],
      marks: [],
      scenery: [],
      hearts: [6, 5, 4][hard],
      fallHurts: hard === 2,
    };
  const at = (s, l) => (side ? { x: s, z: 0 } : { x: l, z: -s }); // s along the way, l across it
  const put = (x, z, up = 0) => ({ x, y: L.h(x, z) + up, z });
  const span = (a, b) => a + (b - a) * r();
  let rect;
  const hills = side && !pads ? (wings ? 2.6 : 1.7) : 0.7,
    wave = side ? 17 * k : 24;
  // Land: gentle inside the rectangle that is played in, itself beyond it. Under a course of platforms the sea or a hollow.
  L.h = (x, z) => {
    const d = Math.hypot(Math.max(rect.x0 - x, 0, x - rect.x1), Math.max(rect.z0 - z, 0, z - rect.z1)),
      out = smooth(side ? 10 : 6, side ? 95 : 130, d) * (side && z > 0 ? 0.12 : 1),
      water = mix.world === 'islands';
    const inside = pads
      ? water
        ? -5
        : 0.6 * noise(x / 14, z / 14, 21)
      : mix.world === 'city' && !side
        ? 0
        : (water ? 0.9 : 0) + hills * noise(x / wave, side ? 0.5 : z / wave, 22);
    if (water)
      return pads
        ? inside + out * Math.max(0, FAR.islands(x, z) + 7)
        : inside + smooth(0, 30, d) * (FAR.islands(x, z) - inside);
    return inside * (1 - out) + out * FAR[mix.world](x, z);
  };
  L.sea = mix.world === 'islands' ? -0.9 : null;

  if (pads) {
    // one stand after another, over nothing
    const air = (2 * B.jump) / g,
      reach = B.v * air,
      gap = reach * [0.26, 0.36, 0.46][hard],
      rise = (B.jump ** 2 / (2 * g)) * 0.5,
      n = 15,
      small = (car ? 5.2 : 1.9) - (car ? 0.5 : 0.3) * hard,
      big = car ? 11 : 5.6;
    let s = 0,
      l = 0,
      y = 4,
      turn = 0;
    const P = [];
    for (let i = 0; i < n; i++) {
      const wide = i === 0 || i === n - 1 || i % 4 === 3,
        h = wide ? big : small * span(0.9, 1.35),
        was = P[i - 1];
      if (was) {
        const G = gap * span(0.75, 1),
          dy = span(-rise, rise);
        y = Math.max(3.2, Math.min(10, y + dy));
        const ways = side || car ? [0] : r() < 0.5 ? [turn, 0] : [r() < 0.5 ? -1 : 1, 0];
        let done = false;
        for (const w of ways) {
          const S = was.s + (w ? span(-0.3, 0.3) * was.h : was.h + G + h),
            Q = side ? 0 : was.l + (w ? w * (was.h + G + h) : span(-0.35, 0.35) * was.h);
          if (
            P.slice(0, -1).some(p => Math.abs(p.s - S) < p.h + h + 1.5 && Math.abs(p.l - Q) < p.h + h + 1.5)
          )
            continue;
          s = S;
          l = Q;
          turn = w;
          done = true;
          break;
        }
        if (!done) {
          s = Math.max(...P.map(p => p.s + p.h)) + G + h;
          l = was.l;
          turn = 0;
          if (s - was.s > was.h + G + h + 0.1) {
            s = was.s + was.h + G + h;
          }
        }
      }
      const q = at(s, l);
      P.push({ i, s, l, y, h, wide, x: q.x, z: q.z });
    }
    L.pads = P;
    const X = P.flatMap(p => [p.x - p.h, p.x + p.h]),
      Z = P.flatMap(p => [p.z - p.h, p.z + p.h]);
    rect = { x0: Math.min(...X) - 9, x1: Math.max(...X) + 9, z0: Math.min(...Z) - 9, z1: Math.max(...Z) + 9 };
    for (const p of P)
      L.boxes.push({
        ...box(p.x, L.h(p.x, p.z) - 3, p.z, p.h, p.y, side ? Math.max(1.6, p.h * 0.7) : p.h),
        pad: p.i,
      });
    L.start = { x: P[0].x, y: P[0].y, z: P[0].z };
    L.finish = { x: P[n - 1].x, y: P[n - 1].y, z: P[n - 1].z, pad: n - 1 };
    if (side) L.finish.x += big * 0.4;
    else L.finish.z -= big * 0.4;
    const on = (p, a, b, up = 0) => ({
      x: p.x + a * p.h,
      y: p.y + up,
      z: side ? 0 : p.z + b * p.h,
      pad: p.i,
    });
    if (does('collect'))
      for (const p of P.slice(1, -1)) {
        if (!p.wide) L.gems.push(on(p, 0, 0, 1));
        else if (p.i !== 7)
          for (const a of [-0.6, 0.6]) L.gems.push(on(p, a, side ? 0 : r() < 0.5 ? -0.5 : 0.5, 1));
      }
    if (does('fight'))
      for (const p of [P[3], P[11]])
        for (let i = 0; i < 2 + (hard > 0 && !car); i++)
          L.foes.push({
            ...on(p, span(-0.5, 0.6), span(-0.5, 0.5)),
            kind: i % 2 ? 'float' : 'crawl',
            home: { x0: p.x - p.h * 0.85, x1: p.x + p.h * 0.85, z0: p.z - p.h * 0.85, z1: p.z + p.h * 0.85 },
          });
    if (does('puzzle')) stones(P[7].x, P[7].z, P[7].y, P[7].h * (side ? 0.72 : 0.66), 7);
    L.long = P.reduce((a, p, i) => a + (i ? Math.hypot(p.x - P[i - 1].x, p.z - P[i - 1].z) : 0), 0);
  } else if (wings && does('jump')) {
    // walls to fly through
    const step = 17,
      n = 9,
      W = side ? 0 : 13;
    rect = side
      ? { x0: -8, x1: step * (n + 1) + 8, z0: -12, z1: 12 }
      : { x0: -W, x1: W, z0: -step * (n + 1) - 8, z1: 8 };
    L.fence = rect;
    const half = [2.9, 2.4, 2][hard];
    L.holes = [];
    for (let i = 1; i <= n; i++) {
      const c = at(i * step, 0),
        y0 = L.h(c.x, c.z) - 3,
        T = TOP + 3,
        hy = flatFly ? 0 : span(half + 1.2, TOP - half - 3),
        hl = side ? 0 : span(-W + half + 1, W - half - 1),
        t = 0.7,
        w = (a, b, l0, l1) => {
          if (b - a < 0.05 || l1 - l0 < 0.05) return;
          L.boxes.push(
            side
              ? { x0: c.x - t, x1: c.x + t, y0: a, y1: b, z0: -1.6, z1: 1.6, kind: 'wall' }
              : { x0: l0, x1: l1, y0: a, y1: b, z0: c.z - t, z1: c.z + t, kind: 'wall' },
          );
        };
      if (flatFly) {
        w(y0, 5, -W, hl - half);
        w(y0, 5, hl + half, W);
      } else if (side) {
        w(y0, hy - half, 0, 1);
        w(hy + half, T, 0, 1);
      } else {
        w(y0, hy - half, hl - half, hl + half);
        w(hy + half, T, hl - half, hl + half);
        w(y0, T, -W, hl - half);
        w(y0, T, hl + half, W);
      }
      L.holes.push({ x: side ? c.x : hl, y: flatFly ? null : hy, z: c.z, s: i * step });
    }
    L.start = put(0, 0);
    const f = at(step * (n + 1), 0);
    L.finish = put(f.x, f.z);
    L.long = step * (n + 1);
    const mid = i => at((i + 0.5) * step, 0),
      loose = (i, up) => {
        const c = mid(i),
          l = side ? 0 : span(-W * 0.6, W * 0.6);
        return { x: c.x + l, z: c.z, y: L.h(c.x + l, c.z) + (flatFly ? 1.5 : up), room: i };
      };
    if (does('collect')) {
      for (const [i, q] of L.holes.entries())
        if (i % 2 === 0) L.gems.push({ x: q.x, y: flatFly ? L.h(q.x, q.z) + 1.5 : q.y, z: q.z, room: i + 1 });
      for (let i = 1; i < n; i++) L.gems.push(loose(i, span(2, 9)));
    }
    if (does('fight'))
      for (let i = 1; i < n; i += 3 - hard) {
        const q = loose(i, span(2, 8)),
          c = mid(i);
        L.foes.push({
          ...q,
          kind: 'float',
          home: side
            ? { x0: c.x - 5, x1: c.x + 5, z0: 0, z1: 0 }
            : { x0: -W + 2, x1: W - 2, z0: c.z - 5, z1: c.z + 5 },
        });
      }
    if (does('puzzle')) {
      const c = mid(4);
      stones(c.x, c.z, null, side ? 5 : 5.2, undefined, 4);
    }
  } else if (side) {
    // a long walk over the hills
    const len = 100 * k,
      step = 6.5 * k;
    rect = { x0: -9, x1: len + 9, z0: -10, z1: 10 };
    L.fence = rect;
    L.start = put(0, 0);
    L.finish = put(len, 0);
    L.long = len;
    const taken = [];
    const zone = does('puzzle') ? len * 0.5 : null;
    if (zone) stones(zone, 0, null, 6.5 * k);
    const clear = x => zone === null || Math.abs(x - zone) > 9 * k;
    if (!wings)
      for (let s = 12 * k; s < len - 10 * k; s += span(9, 15) * k)
        if (clear(s)) {
          const w = span(0.8, 1.7) * k,
            h = span(0.7, 1.15) * (car ? 1.05 : 1);
          L.boxes.push({
            ...box(s, L.h(s, 0) - 2, 0, w, Math.max(L.h(s - w, 0), L.h(s + w, 0)) + h, 1.6 * k),
            kind: 'rock',
          });
          taken.push([s, w]);
        }
    if (does('collect'))
      for (let i = 1; i <= 13; i++) {
        const x = (len * i) / 14 + span(-1, 1),
          b = L.boxes.find(q => x > q.x0 - 0.3 && x < q.x1 + 0.3);
        L.gems.push({ x, y: (b ? b.y1 : L.h(x, 0)) + (wings ? span(1.2, 8) : i % 3 ? 1 : 2.1), z: 0 });
      }
    if (does('fight'))
      for (let i = 0; i < 4 + hard; i++) {
        const x = (len * (i + 1.2)) / (5 + hard);
        let q = clear(x) ? x : x + 11 * k;
        while (L.boxes.some(b => q > b.x0 - 1.5 && q < b.x1 + 1.5)) q += 1;
        L.foes.push({
          ...put(q, 0, wings ? 2.5 : 0),
          kind: i % 2 || wings ? 'float' : 'crawl',
          home: { x0: q - step, x1: q + step, z0: 0, z1: 0 },
        });
      }
  } else {
    // an open field
    const R = 40 * k;
    rect = { x0: -R, x1: R, z0: -R, z1: R };
    L.fence = rect;
    L.start = put(0, R * 0.84);
    L.finish = put(0, -R * 0.84);
    L.long = R * 1.7;
    const used = [
      [0, R * 0.84, 7 * k],
      [0, -R * 0.84, 7 * k],
    ];
    const spot = (gap, edge = 0.86) => {
      for (let t = 0; t < 200; t++) {
        const x = span(-R, R) * edge,
          z = span(-R, R) * edge;
        if (used.every(u => Math.hypot(u[0] - x, u[1] - z) > u[2] + gap)) {
          used.push([x, z, gap]);
          return { x, z };
        }
      }
      return null;
    };
    if (does('puzzle')) {
      stones(0, 0, null, 6 * k);
      used.push([0, 0, 9 * k]);
    }
    if (does('race'))
      for (let i = 0; i < 6; i++) {
        const z = R * (0.6 - 0.235 * i),
          x = (i % 2 ? 1 : -1) * R * span(0.28, 0.62);
        L.arches.push({ ...put(x, z), half: 3.1 * k });
        used.push([x, z, 5 * k]);
      }
    if (does('race'))
      L.long = L.arches.concat([L.finish]).reduce(
        (a, q) => {
          a.d += Math.hypot(q.x - a.x, q.z - a.z);
          a.x = q.x;
          a.z = q.z;
          return a;
        },
        { d: 0, x: 0, z: L.start.z },
      ).d;
    if (does('collect'))
      for (let i = 0; i < 12; i++) {
        const q = spot(3 * k);
        if (q) L.gems.push(put(q.x, q.z, flatFly ? 1.5 : wings ? span(1.2, 9) : 1));
      }
    if (does('fight'))
      for (let i = 0; i < 5 + hard; i++) {
        const q = spot(5);
        if (q)
          L.foes.push({
            ...put(q.x, q.z, wings ? (flatFly ? 1.5 : 2.5) : 0),
            kind: i % 2 || wings ? 'float' : 'crawl',
            home: {
              x0: Math.max(-R, q.x - 14 * k),
              x1: Math.min(R, q.x + 14 * k),
              z0: Math.max(-R, q.z - 14 * k),
              z1: Math.min(R, q.z + 14 * k),
            },
          });
      }
    if (!mix.does.length)
      for (let i = 0; i < 5; i++) {
        const q = spot(9 * k);
        if (q) L.marks.push(put(q.x, q.z));
      }
    for (let i = 0; i < 24; i++) {
      const w = span(0.8, 2.6) * k ** 0.6,
        q = spot(w * 1.5 + B.r + 1);
      if (!q) continue;
      const y = L.h(q.x, q.z),
        H = span(1.1, 4.2) * (r() < 0.2 ? 2 : 1);
      L.boxes.push({ ...box(q.x, y - 1.5, q.z, w, y + H, w * span(0.6, 1.1)), kind: 'rock' });
    }
  }
  if (!pads && !L.marks.length && !mix.does.length)
    for (let i = 0; i < 5; i++) L.marks.push(put(...(q => [q.x, q.z])(at(((i + 0.8) * L.long) / 5, 0))));
  // The order of the stones is on the stones: one mark, two marks, three.
  function stones(x, z, y, R, pad, room) {
    const n = hard ? 4 : 3,
      order = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (order.every((v, i) => v === i)) order.reverse();
    order.forEach((v, i) => {
      const a = Math.PI / 4 + (i * Math.PI) / 2,
        X = side ? x + ((i / (n - 1)) * 2 - 1) * R : x + Math.cos(a) * R,
        Z = side ? 0 : z + Math.sin(a) * R;
      L.stones.push({
        n: v,
        x: X,
        z: Z,
        y: (y ?? L.h(X, Z)) + (wings ? (flatFly ? 0.7 : 1.6 + (i % 2) * 2.4) : 0),
        r: wings ? 1.5 : car ? 1.8 : 0.95,
        pad,
        room,
      });
    });
    L.stones.sort((a, b) => a.n - b.n);
  }
  // What grows or stands round about. It is out of reach, so it is only ever looked at.
  const KINDS = {
      desert: ['cactus', 'rock', 'cactus'],
      green: ['tree', 'tree', 'bush', 'rock'],
      snow: ['pine', 'pine', 'rock'],
      islands: ['palm', 'palm', 'bush'],
      city: ['lamp'],
      moon: ['rock'],
    }[mix.world],
    wide = rect.x1 - rect.x0 + (rect.z1 - rect.z0);
  for (let i = 0, n = Math.min(150, 50 + wide / 3); i < n; i++) {
    const far = 3 + 60 * r() ** 1.6,
      x = span(rect.x0 - 45, rect.x1 + 45),
      z = side ? rect.z0 - far + 5 : span(rect.z0 - 45, rect.z1 + 45),
      y = L.h(x, z),
      kind = KINDS[Math.floor(r() * KINDS.length)],
      size = span(0.75, 1.35),
      a = r() * 6.28;
    if (!side && x > rect.x0 - 2.5 && x < rect.x1 + 2.5 && z > rect.z0 - 2.5 && z < rect.z1 + 2.5) continue;
    if (L.sea !== null && y < L.sea + 0.5) continue;
    L.scenery.push({ kind, x, y, z, size, a });
  }
  L.rect = rect;
  L.need = {
    gems: Math.ceil(L.gems.length * [0.6, 0.8, 1][hard]),
    foes: L.foes.length,
    stones: L.stones.length,
    arches: L.arches.length,
  };
  L.open = !mix.does.length; // nothing to win
  // Time to beat: a steady pace, and a while for each thing to be done on the way.
  if (does('race'))
    L.time = Math.ceil(
      ((L.long / B.v) * (pads ? 3.4 : wings && does('jump') ? 2.6 : 2) +
        L.need.gems * (pads || side ? 1.2 : 5) +
        L.foes.length * 5 +
        L.stones.length * 6 +
        6) *
        [1.6, 1.25, 1][hard],
    );
  L.facing = side ? -Math.PI / 2 : 0;
  return L;
}
