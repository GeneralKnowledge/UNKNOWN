// Which land lies where. The four games' own country is laid on one map: the mountains and their valley in the north, a lake where the
// river comes out, forest to the west, the desert people live in to the south-east, and the old empty one to the north-east. Further off
// the map goes on for ever in lands of about 12.8 km, each one of the three that have no end.
// This file comes before any of the four is loaded, because it tells them where they are.
import { where } from 'base/where.js';
import { hash, noise, smooth, lerp } from 'base/random.js';

export const ERG = 0,
  ASHLAR = 1,
  VERDURE = 2,
  WEALD = 3,
  NAMES = ['erg', 'ashlar', 'verdure', 'weald'];
export const AT = { erg: [8960, -1536], ashlar: [0, 3200], weald: [-2560, 2560] };
export const LAKE = { x: 92, z: 2150, r: 175 },
  RING = { x: 920, z: 2180, flat: 36, wide: 95 }; // RING: where the storm circle stands, on ground made level for it
// Where the two great cities stand (city.js), a day's walk apart, one in the sand and one in the forest: each a round hill in three terraces, with a way up them in eight places. rise(): how much higher than its foot, r from the middle, in direction a.
export const CITIES = [
    { id: 'meridian', x: 1600, y: null, z: 3900, flat: 262, wide: 470 },
    { id: 'hartholm', x: -1800, y: null, z: 2700, flat: 262, wide: 430 },
  ],
  cityAt = (x, z, r = 0) => CITIES.find(c => Math.hypot(x - c.x, z - c.z) < 240 + r);
export function rise(r, a) {
  if (r > 176) return 0;
  const e = Math.PI / 4,
    l = Math.round(a / e),
    v = Math.abs(a - l * e) * r,
    way = v < (l % 2 ? 4 : 8);
  if (r > 100) return way ? 6 * smooth(172, 139, r) : r < 140 ? 6 : 0;
  return 6 + 8 * (way ? smooth(98, 69, r) : r < 70 ? 1 : 0);
}
const LAND = 12800,
  HALF = 330,
  STRAY = 250; // how wide a land is, half the width of a border, and how far a border strays from its line
const LINE = 3200; // the old desert and the lived-in one meet here, in the first land to the east
const step = (d, w) => smooth(-w, w, d),
  middle = z => 190 * Math.sin(z / 790 + 0.3) + 70 * Math.sin(z / 311 + 1);
function land(i, j) {
  // which one a land is
  if (i === 0 && j === 0) return ASHLAR;
  if (i === 0 && j === -1) return ERG;
  if (i === -1 && (j === 0 || j === -1)) return WEALD;
  const k = hash(i, j, 700);
  return k < 0.4 ? WEALD : k < 0.72 ? ASHLAR : ERG;
}
// Away from where the game begins the squares are pulled out of shape, by up to some four kilometres, so that from high up nobody sees
// squares. In the middle, where places and roads were put by hand, nothing is moved. bend() leaves in U and V where a place counts as being.
const bent = { U: 0, V: 0 };
export function bend(x, z) {
  const k = smooth(6500, 14500, Math.hypot(x - 3000, z - 1000));
  bent.U = x;
  bent.V = z;
  if (k > 0) {
    bent.U += k * (3600 * noise(x / 14000, z / 14000, 706) + 700 * noise(x / 4100, z / 4100, 707));
    bent.V += k * (3600 * noise(x / 14000, z / 14000, 708) + 700 * noise(x / 4100, z / 4100, 709));
  }
  return bent;
}
// How much of each land there is at a place, adding up to 1. wide: borders this much wider, for what reaches further than the ground does.
function weigh(W, x, z, wide) {
  W[0] = W[1] = W[2] = W[3] = 0;
  const w = HALF + wide,
    R = w + STRAY * 1.3,
    { U, V } = bend(x, z),
    i = Math.round(U / LAND),
    j = Math.round(V / LAND),
    nx = Math.abs(U - i * LAND) < R,
    nz = Math.abs(V - j * LAND) < R,
    line = U > -R && U < LAND + R && Math.abs(V - LINE) < R,
    v = Math.abs(x) < 4600 + wide && z < 3500 + wide && z > -7600 - wide;
  let X = U,
    Z = V;
  if (nx || nz || line || v) {
    X += STRAY * noise(x / 900, z / 900, 701) + 0.3 * STRAY * noise(x / 210, z / 210, 702);
    Z += STRAY * noise(x / 900, z / 900, 703) + 0.3 * STRAY * noise(x / 210, z / 210, 704);
  }
  const add = (a, b, k) => {
    if (k <= 0) return;
    const q = land(a, b);
    if (a === 0 && b === 0) {
      const s = step(Z - LINE, w);
      W[ERG] += k * (1 - s);
      W[ASHLAR] += k * s;
    } else W[q] += k;
  };
  const a = nx ? step(X - i * LAND, w) : U > i * LAND ? 1 : 0,
    b = nz ? step(Z - j * LAND, w) : V > j * LAND ? 1 : 0;
  add(i - 1, j - 1, (1 - a) * (1 - b));
  add(i, j - 1, a * (1 - b));
  add(i - 1, j, (1 - a) * b);
  add(i, j, a * b);
  if (v) {
    // the mountains
    const s = smooth(900, 1700, Z),
      d = Math.abs(X - middle(z)) + 620 * noise(z / 2100, x > 0 ? 3 : 9, 705) * (1 - s),
      k =
        (1 - smooth(lerp(1900, 640, s) - wide * 0.3, lerp(3600, 1330, s) + wide, d)) *
        (1 - smooth(2470 - wide * 0.3, 3090 + wide, Z)) *
        smooth(-7200 - wide, -5400 + wide * 0.3, Z);
    if (k > 0) {
      for (let q = 0; q < 4; q++) W[q] *= 1 - k;
      W[VERDURE] += k;
    }
  }
  return W;
}
const near = [0, 0, 0, 0],
  far = [0, 0, 0, 0];
let nx = NaN,
  nz = NaN,
  fx = NaN,
  fz = NaN;
export function shares(x, z) {
  if (x !== nx || z !== nz) {
    weigh(near, x, z, 0);
    nx = x;
    nz = z;
  }
  return near;
}
export function reach(x, z) {
  if (x !== fx || z !== fz) {
    weigh(far, x, z, 700);
    fx = x;
    fz = z;
  }
  return far;
} // the same, with borders some 2 km wide
export const most = (x, z) => {
  const w = shares(x, z);
  let b = 0;
  for (let i = 1; i < 4; i++) if (w[i] > w[b]) b = i;
  return b;
};

where.at = AT;
where.more = {
  verdure: { end: LAKE.z - 120, open: [1250, 2050] },
  weald: { cult: (i, j, k) => (i === 0 && j === 1) || k < 0.16 },
}; // cult: in which squares of the forest the people of the open hand have made one of the clearings
where.fits = (game, x, z, r) => {
  const g = NAMES.indexOf(game),
    ok = (a, b) => shares(a, b)[g] > 0.97;
  return ok(x, z) && (!r || (ok(x + r, z) && ok(x - r, z) && ok(x, z + r) && ok(x, z - r)));
};
where.taken = (x, z, r) =>
  CITIES.some(c => Math.hypot(x - c.x, z - c.z) < c.wide + r + 30) ||
  Math.hypot(x - RING.x, z - RING.z) < RING.wide + r; // no lake there
// 1 well inside a land, 0 before its border begins. A border is 330 m either way, and at that distance the wide one still holds back a fifth.
where.inner = (game, x, z) => {
  const g = NAMES.indexOf(game);
  if (shares(x, z)[g] < 0.9999) return 0;
  return smooth(0.8, 0.93, reach(x, z)[g]);
};
