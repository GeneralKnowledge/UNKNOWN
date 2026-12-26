// The desert itself: one function of place and time gives the ground, and every
// other part of the game (drawing, walking, building) asks it.
// Units are metres. T is time in days since the first dawn.

import { hash, noise, smooth, lerp } from 'base/random.js';

// The wind that built the dunes. Slip faces point down it.
export const WIND = [Math.cos(0.62), Math.sin(0.62)];
const dir = a => [Math.cos(a), Math.sin(a)];
const W1 = dir(0.62), W2 = dir(0.98), W3 = dir(0.35), W4 = dir(1.75);

// One dune across the wind: long climb, sharp crest, slip face at the angle sand rests at.
function dune(u, lee) {
  const f = u - Math.floor(u), k = 1 - lee;
  if (f < k) { const a = f / k; return 0.36 * (1 - Math.cos(Math.PI * a)) + 0.28 * a; }
  return Math.pow((1 - f) / lee, 1.12);
}

export const out = { h: 0, rock: 0, hue: 0 };

// The ground before anything was built on it.
function bare(x, z, T) {
  const far = Math.hypot(x, z);
  const n1 = noise(x / 3100, z / 3100, 1), n2 = noise(x / 910, z / 910, 2);
  const roll = 24 * n1 + 8 * n2;
  let sup = smooth(-0.55, 0.05, noise(x / 4300, z / 4300, 3) + 0.35 * noise(x / 1300, z / 1300, 4));
  const near = 1 - smooth(900, 2200, far);
  sup = Math.max(sup, near);

  // sand
  const wa = noise(x / 1500, z / 1500, 5), wb = noise(x / 430, z / 430, 6);
  const amp = 0.68 + 0.42 * noise(x / 1150, z / 1150, 7);
  const star = smooth(0.05, 0.55, noise(x / 5200, z / 5200, 8));
  const big = dune((x * W1[0] + z * W1[1]) / 540 + 0.9 * wa + 0.2 * wb - T * 0.005, 0.18);
  let sand = big * 66 * amp;
  if (star > 0) {
    const b2 = dune((x * W4[0] + z * W4[1]) / 610 + 0.7 * wb + 0.5 * n1 - T * 0.004, 0.2);
    sand = lerp(sand, Math.max(sand, b2 * 74 * amp), star);
  }
  const wc = noise(x / 170, z / 170, 9), a2 = noise(x / 260, z / 260, 10);
  const mid = dune((x * W2[0] + z * W2[1]) / 92 + 0.42 * wc + 0.5 * wb - T * 0.24, 0.16);
  const small = dune((x * W3[0] + z * W3[1]) / 27 + 0.4 * noise(x / 46, z / 46, 11) + 0.5 * wc - T * 0.5, 0.26);
  const midA = 5.2 * smooth(-0.5, 0.7, a2);
  sand = sand * sup + (mid * midA + small * 0.75 * (0.5 + 0.5 * wc)) * (0.25 + 0.75 * sup);
  sand += 0.85 * noise(x / 34, z / 34, 21) + 0.3 * noise(x / 10.5, z / 10.5, 22);
  const S = roll + sand - (1 - sup) * 5;
  // hollows the wind has swept down to stones
  const swept = smooth(0.05, 0.5, noise(x / 150, z / 150, 23) + 0.45 * noise(x / 39, z / 39, 24)) * (1 - smooth(3, 17, sand));

  // stone under it, breaking through as pavements and as flat-topped hills with steps in their sides
  let R = roll - 7 + 3.2 * noise(x / 120, z / 120, 12);
  const m = noise(x / 1750, z / 1750, 13) + 0.4 * noise(x / 560, z / 560, 14) + 0.17 * noise(x / 150, z / 150, 15)
    + 0.05 * noise(x / 41, z / 41, 16) - near * 1.2;
  if (m > 0.5) {
    const t = m - 0.5, top = 62 + 44 * noise(x / 2300, z / 2300, 17);
    let e = Math.min(1, t / 0.24);
    const steps = 4, q = e * steps, fq = q - Math.floor(q);
    e = (Math.floor(q) + smooth(0.55, 0.95, fq) * 0.82 + fq * 0.18) / steps;
    R += e * top;
  }
  if (R > S - 4) R += 1.1 * noise(x / 9, z / 9, 18) + 0.4 * noise(x / 2.7, z / 2.7, 19);
  if (m > 0.5 && R > S - 6) { const L = 3.4, q = R / L + 0.35 * noise(x / 60, z / 60, 25), f = q - Math.floor(q); R += (smooth(0.35, 0.9, f) - f) * L * 0.62; } // ledges
  out.rock = Math.max(smooth(-0.25, 0.5, R - S), swept * 0.3);
  out.h = R > S ? R : S;
  out.hue = 0.5 + 0.5 * noise(x / 6100, z / 6100, 20) * 0.75 + 0.13 * n2;
  return out.h;
}

function ground0(x, z, r) {
  let s = 0;
  for (let i = 0; i < 9; i++) {
    const a = i * 0.785, d = i ? r : 0;
    s += bare(x + Math.cos(a) * d, z + Math.sin(a) * d, 0);
  }
  return s / 9;
}

// ------------------------------------------------------------------ what was built
const CELL = 950, BIGCELL = 7600;

// Placed by hand, so the first walks have a shape: a ring a few minutes out,
// a black mark on a far dune, a mountain that is not one.
const PLACED = [
  { type: 'temple', x: 0, z: 0, yaw: Math.PI / 2, r: 60, sink: 0 },
  { type: 'ring', x: -1120, z: -330, yaw: 1.25, seed: 0.31, sink: 9 },
  { type: 'blades', x: -520, z: 760, yaw: 0.7, seed: 0.12, sink: 5 },
  { type: 'village', x: -1750, z: 900, yaw: 0.3, seed: 0.77, sink: 0 },
  { type: 'stair', x: 640, z: -900, yaw: -2.997, /* it climbs towards the shaft */ seed: 0.5, sink: 2 },
  { type: 'statue', x: -2300, z: -820, yaw: 1.9, seed: 0.9, k: 5.2, sink: 38 },
  { type: 'door', x: -3050, z: -2450, yaw: -2.25, seed: 0.42, sink: 6 },
  { type: 'dusk', x: -900, z: 1900, yaw: 0, seed: 0.2, sink: 3 },
  { type: 'vault', x: 1500, z: 700, yaw: 0.9, seed: 0.6, sink: 0 },
  { type: 'needle', x: 2100, z: -1700, yaw: 0.2, seed: 0.25, sink: 6 },
  { type: 'mountain', x: -4350, z: 3500, yaw: -0.89, seed: 0.66, sink: 25 },
  { type: 'giant', x: 1500, z: 3650, yaw: 0.35, seed: 0.5, r: 300, sink: 2 },
  { type: 'span', x: 3300, z: 250, yaw: 1.2, seed: 0.37, r: 200, sink: 8 },
  { type: 'arena', x: -422, z: -2669, yaw: 0.6, seed: 0.58, r: 120, sink: 3 },
  { type: 'shaft', x: 559, z: -1456, yaw: 2.2, seed: 0.71, sink: 0 }, // in the middle of the three below; to look at, only rocks
];
// The temple, the needle and the arena stand at the corners of a triangle with equal sides, and each has it cut in its floor.
export const CORNERS = ['temple', 'needle', 'arena'], MIDDLE = [559, -1456];
export const placedType = t => getPlaced().find(p => p.type === t);
const BIG = new Set(['mountain', 'temple', 'giant', 'span', 'arena', 'needle', 'door']); // seen from much further off
export const placedAt = i => getPlaced()[i];
const REACH = { giant: 800, span: 700, arena: 330, shaft: 70, mountain: 1000, temple: 480, door: 170, village: 110, vault: 90, ring: 130, needle: 80, bowl: 130, blades: 110, statue: 90, stair: 90, dusk: 60, pillars: 110, arch: 90 };
const KINDS = [ // type, how common near the temple, how common far away
  ['arch', 5, 2.5], ['pillars', 3, 2], ['ring', 1.2, 1.5], ['blades', 1.6, 1.6], ['village', 2.4, 1], ['stair', 1.4, 1.6],
  ['statue', 1, 3.2], ['vault', 1.1, 1.8], ['needle', 0.7, 1.4], ['bowl', 1, 1], ['door', 0.25, 1.3], ['dusk', 0.6, 1.4],
];

function finish(d) {
  d.id = d.type + ':' + Math.round(d.x) + ':' + Math.round(d.z);
  d.seed ??= hash(Math.round(d.x), Math.round(d.z), 40);
  d.k ??= 1;
  d.y = ground0(d.x, d.z, d.r ?? 45) - (d.sink ?? 0);
  d.reach = REACH[d.type];
  d.mods = modsFor(d);
  return d;
}
let placed = null;
const getPlaced = () => placed ??= PLACED.map(p => finish({ ...p }));
const cells = new Map(), bigCells = new Map();

function inCell(ix, iz) {
  const key = ix + ',' + iz;
  let c = cells.get(key);
  if (c !== undefined) return c;
  c = null;
  const x = (ix + 0.18 + 0.64 * hash(ix, iz, 30)) * CELL, z = (iz + 0.18 + 0.64 * hash(ix, iz, 31)) * CELL;
  const far = Math.hypot(x, z);
  if (far > 1300 && hash(ix, iz, 32) < 0.5 && !getPlaced().some(p => Math.hypot(p.x - x, p.z - z) < (p.type === 'mountain' ? 1500 : p.type === 'giant' ? 900 : p.type === 'span' ? 800 : 620))) {
    const f = smooth(1500, 9000, far);
    let tot = 0; for (const k of KINDS) tot += lerp(k[1], k[2], f);
    let r = hash(ix, iz, 33) * tot, type = 'arch';
    for (const k of KINDS) { r -= lerp(k[1], k[2], f); if (r <= 0) { type = k[0]; break; } }
    const s = hash(ix, iz, 34), d = { type, x, z, yaw: hash(ix, iz, 35) * 6.283, seed: s, sink: 2 };
    if (type === 'statue') { d.k = s < 0.55 ? 1 : 2 + 5 * hash(ix, iz, 36) * f; d.sink = d.k > 1.5 ? d.k * (3 + 6 * hash(ix, iz, 37)) : 1; }
    if (type === 'ring') d.sink = 5 + 22 * hash(ix, iz, 37);
    if (type === 'village' || type === 'vault') d.sink = 0;
    if (type === 'door') d.sink = 6;
    c = finish(d);
  }
  cells.set(key, c);
  return c;
}
function inBigCell(ix, iz) {
  const key = ix + ',' + iz;
  let c = bigCells.get(key);
  if (c !== undefined) return c;
  c = null;
  const x = (ix + 0.2 + 0.6 * hash(ix, iz, 50)) * BIGCELL, z = (iz + 0.2 + 0.6 * hash(ix, iz, 51)) * BIGCELL;
  if (Math.hypot(x, z) > 8500 && hash(ix, iz, 52) < 0.62)
  { const k = hash(ix, iz, 55), type = k < 0.4 ? 'mountain' : k < 0.62 ? 'giant' : k < 0.82 ? 'span' : 'arena', o = { mountain: { sink: 25 }, giant: { r: 300, sink: 2 }, span: { r: 200, sink: 8 }, arena: { r: 120, sink: 3 } }[type]; c = finish({ type, x, z, yaw: hash(ix, iz, 53) * 6.283, seed: hash(ix, iz, 54), ...o }); }
  bigCells.set(key, c);
  return c;
}
// Everything built within r of a place; mountains are found from further off.
export function builtNear(x, z, r, rBig = r) {
  const L = [];
  for (const p of getPlaced()) if (Math.hypot(p.x - x, p.z - z) < (BIG.has(p.type) ? rBig : r)) L.push(p);
  for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
    for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
      const c = inCell(i, j); if (c && Math.hypot(c.x - x, c.z - z) < r) L.push(c);
    }
  for (let i = Math.floor((x - rBig) / BIGCELL); i <= Math.floor((x + rBig) / BIGCELL); i++)
    for (let j = Math.floor((z - rBig) / BIGCELL); j <= Math.floor((z + rBig) / BIGCELL); j++) {
      const c = inBigCell(i, j); if (c && Math.hypot(c.x - x, c.z - z) < rBig) L.push(c);
    }
  return L;
}

// ------------------------------------------------------------------ how buildings shape the sand
const toWorld = (d, x, z) => { const c = Math.cos(d.yaw), s = Math.sin(d.yaw); return [d.x + x * c + z * s, d.z - x * s + z * c]; };
export const localToWorld = toWorld;
export const worldToLocal = (d, x, z) => { const c = Math.cos(d.yaw), s = Math.sin(d.yaw), a = x - d.x, b = z - d.z; return [a * c - b * s, a * s + b * c]; };

const flat = (d, x, z, r0, r1, y, keep) => { const p = toWorld(d, x, z); return { k: 0, x: p[0], z: p[1], r0, r1, y: d.y + y, keep, R: r1 }; };
const pit = (d, x, z, hx, hz, y) => { const p = toWorld(d, x, z); return { k: 1, x: p[0], z: p[1], c: Math.cos(d.yaw), s: Math.sin(d.yaw), hx, hz, y: d.y + y, R: Math.hypot(hx, hz) }; };
const heap = (d, x, z, r, a, fn) => { const p = toWorld(d, x, z); return { k: 2, x: p[0], z: p[1], r, a, fn, R: r * 2.4 }; };
// Wind digs in front of a thing and piles sand behind it.
const lee = (d, r, a) => [
  { k: 2, x: d.x + WIND[0] * r * 1.1, z: d.z + WIND[1] * r * 1.1, r: r, a: a, R: r * 2.4 },
  { k: 2, x: d.x - WIND[0] * r * 0.9, z: d.z - WIND[1] * r * 0.9, r: r * 0.6, a: -a * 0.7, R: r * 1.5 },
];
// The sand against the temple's side drains away over the first days.
export const drained = T => smooth(0.5, 3.2, T);

function modsFor(d) {
  switch (d.type) {
    case 'temple': return [flat(d, 0, 0, 105, 330, 0, 0.3), heap(d, 78, 0, 30, -7.2, drained), pit(d, 43.5, 0, 20.5, 15, -6.3)];
    case 'mountain': return [flat(d, 0, 0, 520, 1000, 30, 0.45)];
    case 'giant': return [flat(d, 0, 60, 330, 780, 0, 0.16)];
    case 'span': return [flat(d, 0, 0, 90, 620, 0, 0.45)];
    case 'arena': return [flat(d, 0, 0, 150, 330, 0, 0.12)];
    case 'ring': return lee(d, 26, 5);
    case 'door': return [flat(d, 0, -34, 16, 70, 6, 0.1), pit(d, 0, 13, 17, 17, 5.2)];
    case 'village': return [flat(d, 0, 0, 34, 105, 0, 0.25)];
    case 'vault': return [flat(d, 0, 0, 22, 85, 0, 0.12), pit(d, 0, 0, 9.5, 9.5, -7.2), pit(d, 0, -16, 2.6, 8, -8.2)];
    case 'shaft': return [flat(d, 0, -4, 16, 75, 0, 0.15), pit(d, 0, -6.2, 2.5, 7.6, -7)];
    case 'bowl': return [flat(d, 0, 0, 34, 120, 0, 0.1), { k: 3, x: d.x, z: d.z, r: 34, a: 11, R: 40, y: d.y }];
    case 'needle': return lee(d, 14, 4);
    case 'statue': return lee(d, 5 + 4 * d.k, 1 + 0.9 * d.k);
    case 'blades': return lee(d, 20, 3);
    default: return [];
  }
}
const TILE = 512, tiles = new Map();
function modsAt(tx, tz) {
  const key = tx * 73856093 + tz;
  let m = tiles.get(key);
  if (m !== undefined) return m;
  if (tiles.size > 60000) tiles.clear();
  const cx = (tx + 0.5) * TILE, cz = (tz + 0.5) * TILE, h = TILE * 0.71;
  m = null;
  for (const d of builtNear(cx, cz, h + 180, h + 1000))
    for (const q of d.mods) if (Math.hypot(q.x - cx, q.z - cz) < q.R + h) (m ??= []).push(q);
  m?.sort((a, b) => (a.k === 1) - (b.k === 1));
  tiles.set(key, m);
  return m;
}
let lx = 1e9, lz = 1e9, lm = null;

export function sample(x, z, T) {
  let h = bare(x, z, T);
  const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE);
  if (tx !== lx || tz !== lz) { lm = modsAt(tx, tz); lx = tx; lz = tz; }
  if (lm) for (let i = 0; i < lm.length; i++) {
    const q = lm[i], dx = x - q.x, dz = z - q.z;
    if (dx > q.R || dx < -q.R || dz > q.R || dz < -q.R) continue;
    if (q.k === 0) {
      const w = 1 - smooth(q.r0, q.r1, Math.sqrt(dx * dx + dz * dz));
      if (w > 0) { h = lerp(h, q.y + (h - q.y) * q.keep, w); out.rock *= 1 - w; }
    } else if (q.k === 1) {
      const a = dx * q.c - dz * q.s, b = dx * q.s + dz * q.c;
      if (Math.abs(a) < q.hx && Math.abs(b) < q.hz && h > q.y) h = q.y;
    } else if (q.k === 2) {
      const r2 = (dx * dx + dz * dz) / (q.r * q.r);
      if (r2 < 5.7) h += q.a * (q.fn ? q.fn(T) : 1) * Math.exp(-r2) * (1 - r2 / 5.7);
    } else {
      const r = Math.sqrt(dx * dx + dz * dz) / q.r;
      if (r < 1.12) h = Math.min(h, q.y - q.a * (1 - r * r));
    }
  }
  out.h = h;
  return h;
}
