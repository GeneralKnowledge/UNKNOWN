// What grows where. Meadow by the water, ferns under the trees, reeds with wet feet, forest up the sides until it gets too high.
import { Cover, blades, fronds, bush, FINE, BROAD } from 'base/plants.js';
import { Grove } from 'base/trees.js';
import { noise, hash, smooth } from 'base/random.js';
import { sample, out, river, half, middle, floorWide } from './land.js';

// The rule for one tree. a, b: chance.
export function plant(x, z, a, b) {
  const y = sample(x, z),
    wood = out.hue,
    rock = out.rock;
  if (rock > 0.28 || rock < -0.04) return null;
  const clump = 0.55 + 0.6 * noise(x / 41, z / 41, 61);
  const lone = wood > 0.02 && a > 0.988;
  if (a > wood * clump * 0.96 && !lone) return null;
  const e = 2.5,
    gx = (sample(x + e, z) - y) / e,
    gz = (sample(x, z + e) - y) / e,
    slope = Math.hypot(gx, gz);
  if (slope > 1.25) return null;
  const rel = y + 0.006 * z,
    dr = Math.abs(x - river(z)) - half(z),
    d = Math.abs(x - middle(z)) - floorWide(z),
    patch = noise(x / 150, z / 150, 62);
  let kind;
  if (dr < 26) kind = b < 0.72 ? 3 : 1;
  else if (rel > 330 + 90 * patch) kind = 2;
  else if (d > 40 && b < 0.1 + 0.5 * smooth(120, 330, rel)) kind = 2;
  else kind = patch > 0.15 ? (b < 0.62 ? 1 : 0) : b < 0.78 ? 0 : b < 0.9 ? 1 : 3;
  const size =
    (lone ? 1.15 : 0.62 + 0.62 * hash(Math.round(x * 7), Math.round(z * 7), 63) ** 1.4) *
    (1 - 0.35 * smooth(420, 760, rel));
  return { kind, size, y: y - 0.25 - 0.5 * slope };
}
export function growing(stage) {
  const g = o => new Cover(stage, o),
    meadow =
      'want=smoothstep(.72,.84,ny)*(1.-smoothstep(.07,.17,rock))*(1.-smoothstep(.12,.45,wet))*mix(1.,.30,smoothstep(.25,.6,wood));tall=(.55+.95*m.x)*mix(1.,.62,smoothstep(.2,.6,wood));tint=smoothstep(.35,.75,textureLod(tN,W/257.,0.).x*.7+m2.y*.35);';
  const L = {
    grass: g({
      geometry: blades({ n: 9, w: 0.03, lean: 0.55, r: 0.42, joints: 2, seed: 0.31 }),
      cell: 4,
      per: 190,
      reach: [0, 0, 11, 17],
      size: [0.3, 0.78, 1, -0.05],
      grows: meadow,
    }),
    mid: g({
      geometry: blades({ n: 8, w: 0.075, lean: 0.5, r: 0.62, joints: 1, seed: 0.52 }),
      cell: 8,
      per: 190,
      reach: [10, 16, 36, 54],
      size: [0.38, 0.86, 1.25, -0.05],
      grows: meadow,
      tell: 0.3,
    }),
    wide: g({
      geometry: blades({ n: 7, w: 0.2, lean: 0.45, r: 0.95, joints: 1, seed: 0.77 }),
      cell: 16,
      per: 170,
      reach: [32, 52, 110, 165],
      size: [0.42, 0.95, 1.7, -0.06],
      grows: meadow,
      tell: 0.2,
    }),
    reeds: g({
      geometry: blades({ n: 9, w: 0.035, lean: 0.25, r: 0.4, joints: 2, seed: 0.13 }),
      cell: 8,
      per: 60,
      reach: [0, 0, 55, 80],
      size: [1.0, 2.1, 0.8, -0.2],
      grows:
        'want=smoothstep(.03,.12,wet)*(1.-smoothstep(.42,.62,wet))*smoothstep(.42,.56,m.y)*.95;tint=.35;',
    }),
    flowers: g({
      geometry: blades({ n: 5, w: 0.018, lean: 0.4, r: 0.55, joints: 2, seed: 0.41, head: 0.075 }),
      cell: 8,
      per: 70,
      reach: [0, 0, 34, 48],
      size: [0.35, 0.85, 1, -0.03],
      grows:
        'want=smoothstep(.76,.86,ny)*(1.-smoothstep(.02,.15,rock+wet))*(1.-smoothstep(.12,.40,wood))*smoothstep(.50,.66,m.y*.6+textureLod(tN,W/330.,0.).x*.45);tint=floor(fract(m.x*3.+r2.y*.35)*4.)/3.;',
      petal:
        'if(vU.x+vU.y<.01&&h>.9||h>1.05){vec3 q=vC.x<.2?vec3(.75,.72,.62):vC.x<.5?vec3(.62,.42,.05):vC.x<.8?vec3(.30,.16,.52):vec3(.62,.10,.13);alb=q;}else alb=mix(vec3(.03,.06,.012),vec3(.09,.16,.03),h);',
    }),
    ferns: g({
      geometry: fronds({ n: 8, w: 0.46, arch: 1 }),
      cell: 8,
      per: 26,
      reach: [0, 0, 42, 60],
      size: [0.45, 1.05, 1.15, -0.05],
      leaves: true,
      tell: 0.6,
      grows:
        'want=smoothstep(.60,.72,ny)*(1.-smoothstep(.25,.5,rock))*(1.-smoothstep(.05,.2,wet))*smoothstep(.22,.50,wood)*smoothstep(.30,.52,m.y);tint=m2.x;',
    }),
    bushes: g({
      geometry: bush({ n: 20, layer: FINE, size: 0.62 }),
      cell: 16,
      per: 17,
      reach: [0, 0, 120, 165],
      size: [0.7, 2.0, 1.2, -0.1],
      leaves: true,
      tell: 0.85,
      grows:
        'want=smoothstep(.55,.70,ny)*(1.-smoothstep(.30,.55,rock))*(1.-smoothstep(.04,.2,wet))*smoothstep(.04,.24,wood)*(1.-.55*smoothstep(.5,.9,wood))*.85;tint=m.x;',
    }),
    broadleaf: g({
      geometry: bush({ n: 12, layer: BROAD, size: 0.72, seed: 0.7 }),
      cell: 16,
      per: 10,
      reach: [0, 0, 70, 100],
      size: [0.4, 1.1, 1.3, -0.05],
      leaves: true,
      tell: 0.8,
      grows:
        'want=smoothstep(.55,.70,ny)*(1.-smoothstep(.35,.6,rock))*smoothstep(.02,.15,wood+wet*.5)*(1.-smoothstep(.2,.4,wet));tint=m2.y;',
    }),
  };
  return L;
}
export const forest = (stage, far) => new Grove(stage, { plant, far });
