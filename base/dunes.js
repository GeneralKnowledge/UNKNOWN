// Dunes, stone breaking through them, and flat-topped hills: ground for any desert, as a function of place and time.
import { noise, smooth, lerp } from './random.js';

// The wind that built the dunes. Slip faces point down it.
export const WIND = [Math.cos(0.62), Math.sin(0.62)];
const dir = a => [Math.cos(a), Math.sin(a)];
const W1 = dir(0.62),
  W2 = dir(0.98),
  W3 = dir(0.35),
  W4 = dir(1.75);

// One dune across the wind: long climb, sharp crest, slip face at the angle sand rests at.
function dune(u, lee) {
  const f = u - Math.floor(u),
    k = 1 - lee;
  if (f < k) {
    const a = f / k;
    return 0.36 * (1 - Math.cos(Math.PI * a)) + 0.28 * a;
  }
  return Math.pow((1 - f) / lee, 1.12);
}

export const out = { h: 0, rock: 0, hue: 0 };

// near: 1 where it should be all sand and gentle, as round a place where someone starts. deep: how high the dunes stand, against 1.
export function bare(x, z, T, near = 0, deep = 1) {
  const n1 = noise(x / 3100, z / 3100, 1),
    n2 = noise(x / 910, z / 910, 2);
  const roll = 24 * n1 + 8 * n2;
  let sup = smooth(-0.55, 0.05, noise(x / 4300, z / 4300, 3) + 0.35 * noise(x / 1300, z / 1300, 4));
  sup = Math.max(sup, near);

  // sand
  const wa = noise(x / 1500, z / 1500, 5),
    wb = noise(x / 430, z / 430, 6);
  const amp = 0.68 + 0.42 * noise(x / 1150, z / 1150, 7);
  const star = smooth(0.05, 0.55, noise(x / 5200, z / 5200, 8));
  const big = dune((x * W1[0] + z * W1[1]) / 540 + 0.9 * wa + 0.2 * wb - T * 0.005, 0.18);
  let sand = big * 66 * amp * deep;
  if (star > 0) {
    const b2 = dune((x * W4[0] + z * W4[1]) / 610 + 0.7 * wb + 0.5 * n1 - T * 0.004, 0.2);
    sand = lerp(sand, Math.max(sand, b2 * 74 * amp * deep), star);
  }
  const wc = noise(x / 170, z / 170, 9),
    a2 = noise(x / 260, z / 260, 10);
  const mid = dune((x * W2[0] + z * W2[1]) / 92 + 0.42 * wc + 0.5 * wb - T * 0.24, 0.16);
  const small = dune(
    (x * W3[0] + z * W3[1]) / 27 + 0.4 * noise(x / 46, z / 46, 11) + 0.5 * wc - T * 0.5,
    0.26,
  );
  const midA = 5.2 * smooth(-0.5, 0.7, a2);
  sand = sand * sup + (mid * midA + small * 0.75 * (0.5 + 0.5 * wc)) * (0.25 + 0.75 * sup);
  sand += 0.85 * noise(x / 34, z / 34, 21) + 0.3 * noise(x / 10.5, z / 10.5, 22);
  const S = roll + sand - (1 - sup) * 5;
  // hollows the wind has swept down to stones
  const swept =
    smooth(0.05, 0.5, noise(x / 150, z / 150, 23) + 0.45 * noise(x / 39, z / 39, 24)) *
    (1 - smooth(3, 17, sand));

  // stone under it, breaking through as pavements and as flat-topped hills with steps in their sides
  let R = roll - 7 + 3.2 * noise(x / 120, z / 120, 12);
  const m =
    noise(x / 1750, z / 1750, 13) +
    0.4 * noise(x / 560, z / 560, 14) +
    0.17 * noise(x / 150, z / 150, 15) +
    0.05 * noise(x / 41, z / 41, 16) -
    near * 1.2;
  if (m > 0.5) {
    const t = m - 0.5,
      top = 62 + 44 * noise(x / 2300, z / 2300, 17);
    let e = Math.min(1, t / 0.24);
    const steps = 4,
      q = e * steps,
      fq = q - Math.floor(q);
    e = (Math.floor(q) + smooth(0.55, 0.95, fq) * 0.82 + fq * 0.18) / steps;
    R += e * top;
  }
  if (R > S - 4) R += 1.1 * noise(x / 9, z / 9, 18) + 0.4 * noise(x / 2.7, z / 2.7, 19);
  if (m > 0.5 && R > S - 6) {
    const L = 3.4,
      q = R / L + 0.35 * noise(x / 60, z / 60, 25),
      f = q - Math.floor(q);
    R += (smooth(0.35, 0.9, f) - f) * L * 0.62;
  } // ledges
  out.rock = Math.max(smooth(-0.25, 0.5, R - S), swept * 0.3);
  out.h = R > S ? R : S;
  out.hue = 0.5 + 0.5 * noise(x / 6100, z / 6100, 20) * 0.75 + 0.13 * n2;
  return out.h;
}
