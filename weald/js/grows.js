// What grows where: oak on the heavy ground, beech where it is dry, fir up the hills, birch wherever there has been light.
import { KINDS as ANY, Grove } from 'base/trees.js';
import { Cover, blades, fronds, bush, FINE, BROAD } from 'base/plants.js';
import { noise, hash, smooth } from 'base/random.js';
import { sample, out, elder, eldest, OLD } from './land.js';
import { brook } from './shire.js';

const [oak, beech, fir] = ANY;
export const KINDS = [
  {
    ...oak,
    name: 'oak',
    high: 21,
    trunk: 0.66,
    bare: 0.27,
    limbs: 10,
    reach: 0.48,
    tint: [0x15260c, 0x5f7c2e],
    bark: [0.62, 0.62, 0.62],
  },
  {
    ...beech,
    name: 'beech',
    high: 31,
    trunk: 0.5,
    bare: 0.46,
    limbs: 14,
    reach: 0.22,
    tint: [0x1d3410, 0x86983e],
    bark: [0.86, 0.95, 0.98],
  },
  { ...fir, high: 32, bare: 0.2, bark: [0.66, 0.56, 0.5] },
  {
    ...beech,
    name: 'birch',
    high: 17,
    trunk: 0.19,
    bare: 0.34,
    limbs: 13,
    reach: 0.19,
    spray: 2.2,
    sprays: 4,
    droop: 0.05,
    tint: [0x2a3f14, 0x9aa94a],
    bark: [3.2, 3.6, 3.7],
  },
];
const patch = (x, z) => [noise(x / 620, z / 620, 61), noise(x / 540, z / 540, 62)];
export const deepness = (x, z) => {
  const [p, q] = patch(x, z);
  return smooth(0.02, 0.3, p) * smooth(0.3, 0, q);
}; // beech lets nothing grow under it
export const oaks = (x, z) => {
  const [p, q] = patch(x, z);
  return p < -0.12 && q < 0.1;
};
export function plant(x, z, a, b) {
  const old = elder(x, z);
  if (old && old.d < 17 && stands(old)) return null;
  const y = sample(x, z),
    wood = out.hue;
  if (out.rock > 0.05 || out.rock < -0.3) return null;
  const bd = brook(x, z).d,
    [p, q] = patch(x, z),
    clump = 0.72 + 0.4 * noise(x / 37, z / 37, 63);
  if (a > wood * clump * 0.96 + (wood > 0.03 && wood < 0.5 ? 0.02 : 0)) return null;
  let kind = q > 0.22 + 0.2 * b ? 2 : p > 0.05 + 0.25 * (b - 0.5) ? 1 : 0;
  if ((wood < 0.72 && b < 0.75) || b > 0.93) kind = 3;
  if (bd < 12) kind = b < 0.55 ? 3 : 0;
  const young = hash(Math.round(x * 7), Math.round(z * 7), 65);
  const size = kind === 3 ? 0.6 + 0.6 * young : young < 0.16 ? 0.34 + young : 0.72 + 0.5 * young ** 1.3;
  return { kind, size, y: y - 0.28 };
}
// The old ones: oaks that were old when the giants' road was dug. Each keeps a ring of ground to itself.
const stands = o => {
  sample(o.x, o.z);
  return out.hue > 0.6 && Math.abs(out.rock) < 0.02;
};
export function elders(x, z, size) {
  const l = [],
    o = OLD;
  for (let i = Math.floor(x / o); i <= Math.floor((x + size) / o); i++)
    for (let j = Math.floor(z / o); j <= Math.floor((z + size) / o); j++) {
      const e = eldest(i, j);
      if (e && e.x >= x && e.x < x + size && e.z >= z && e.z < z + size && stands(e))
        l.push({ x: e.x, z: e.z, y: sample(e.x, e.z) - 0.5, s: 1.7 + 0.5 * hash(i, j, 64), kind: 0 });
    }
  return l;
}
export function growing(stage) {
  const g = o => new Cover(stage, o),
    light =
      'want=smoothstep(.70,.82,ny)*(1.-smoothstep(.07,.17,rock))*(1.-smoothstep(.15,.5,wet))*mix(1.,.16,smoothstep(.35,.8,wood));tall=(.6+.9*m.x)*mix(1.,.55,smoothstep(.3,.7,wood));tint=smoothstep(.35,.75,textureLod(tN,W/257.,0.).x*.7+m2.y*.35);';
  return {
    grass: g({
      geometry: blades({ n: 9, w: 0.03, lean: 0.55, r: 0.42, joints: 2, seed: 0.31 }),
      cell: 4,
      per: 170,
      reach: [0, 0, 11, 17],
      size: [0.3, 0.78, 1, -0.05],
      grows: light,
    }),
    mid: g({
      geometry: blades({ n: 8, w: 0.075, lean: 0.5, r: 0.62, joints: 1, seed: 0.52 }),
      cell: 8,
      per: 170,
      reach: [10, 16, 36, 54],
      size: [0.38, 0.86, 1.25, -0.05],
      grows: light,
      tell: 0.3,
    }),
    flowers: g({
      geometry: blades({ n: 5, w: 0.018, lean: 0.4, r: 0.55, joints: 2, seed: 0.41, head: 0.075 }),
      cell: 8,
      per: 80,
      reach: [0, 0, 34, 48],
      size: [0.28, 0.6, 1, -0.03],
      grows:
        'want=smoothstep(.76,.86,ny)*(1.-smoothstep(.02,.15,rock+wet))*smoothstep(.52,.66,m.y*.6+textureLod(tN,W/190.,0.).x*.45)*mix(1.,.8,wood);tint=wood>.6?.62:floor(fract(m.x*3.+r2.y*.35)*4.)/3.;',
      petal:
        'if(vU.x+vU.y<.01&&h>.9||h>1.05){alb=vC.x<.2?vec3(.75,.72,.62):vC.x<.5?vec3(.62,.42,.05):vC.x<.8?vec3(.22,.20,.62):vec3(.62,.10,.13);}else alb=mix(vec3(.03,.06,.012),vec3(.09,.16,.03),h);',
    }), // under the trees they are all blue
    ferns: g({
      geometry: fronds({ n: 8, w: 0.46, arch: 1 }),
      cell: 8,
      per: 34,
      reach: [0, 0, 44, 62],
      size: [0.5, 1.2, 1.15, -0.05],
      leaves: true,
      tell: 0.6,
      grows:
        'want=smoothstep(.60,.72,ny)*(1.-smoothstep(.10,.2,rock))*(1.-smoothstep(.05,.3,wet))*smoothstep(.22,.50,wood)*smoothstep(.36,.60,m.y*.65+textureLod(tN,W/240.,0.).y*.4);tint=m2.x;',
    }),
    bushes: g({
      geometry: bush({ n: 20, layer: FINE, size: 0.62 }),
      cell: 16,
      per: 13,
      reach: [0, 0, 95, 135],
      size: [0.7, 2.1, 1.2, -0.1],
      leaves: true,
      tell: 0.85,
      grows:
        'want=smoothstep(.55,.70,ny)*(1.-smoothstep(.10,.2,rock))*(1.-smoothstep(.04,.2,wet))*smoothstep(.04,.24,wood)*(1.-.8*smoothstep(.6,.95,wood))*.9;tint=m.x;',
    }),
    broadleaf: g({
      geometry: bush({ n: 12, layer: BROAD, size: 0.72, seed: 0.7 }),
      cell: 16,
      per: 13,
      reach: [0, 0, 70, 100],
      size: [0.4, 1.3, 1.3, -0.05],
      leaves: true,
      tell: 0.8,
      grows:
        'want=smoothstep(.55,.70,ny)*(1.-smoothstep(.10,.2,rock))*smoothstep(.1,.3,wood)*smoothstep(.38,.62,m.x*.5+textureLod(tN,W/310.,0.).z*.5)*(1.-smoothstep(.2,.4,wet));tint=m2.y;',
    }),
  };
}
export const forest = (stage, far) =>
  new Grove(stage, { plant, also: elders, far, spacing: 7.4, kinds: KINDS });
