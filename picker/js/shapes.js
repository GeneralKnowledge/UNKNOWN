// The things in the 3D games, made of simple painted shapes. Forward is -z.
import * as THREE from 'base/vendor/three.module.min.js';
import { Toy } from 'base/toys.js';
import { INK } from './ink.js';
const T = () => new Toy();
export const car = () =>
  T()
    .box([0, 0.55, 0], [1.7, 0.45, 3.1], '#e23b2e')
    .box([0, 0.98, 0.25], [1.4, 0.5, 1.5], '#23303f')
    .box([0, 1.25, 0.25], [1.46, 0.08, 1.4], '#e23b2e')
    .box([0, 0.5, -1.62], [1.5, 0.22, 0.14], '#d9dde2')
    .box([0, 0.5, 1.6], [1.6, 0.25, 0.12], '#d9dde2')
    .ball([-0.55, 0.66, -1.56], [0.18, 0.14, 0.08], '#fff6cf', { glow: 1 })
    .ball([0.55, 0.66, -1.56], [0.18, 0.14, 0.08], '#fff6cf', { glow: 1 })
    .box([-0.6, 0.68, 1.56], [0.3, 0.12, 0.06], '#ff3b30', { glow: 1 })
    .box([0.6, 0.68, 1.56], [0.3, 0.12, 0.06], '#ff3b30', { glow: 1 });
export const wheel = () =>
  T()
    .tube([0, 0, 0], 0.4, 0.4, 0.3, '#15171b', { turn: [0, 0, Math.PI / 2] })
    .tube([0, 0, 0], 0.2, 0.2, 0.34, '#c9ced6', { turn: [0, 0, Math.PI / 2] })
    .box([0, 0, 0], [0.36, 0.5, 0.09], '#c9ced6');
export const bird = () =>
  T()
    .ball([0, 0.45, 0], [0.34, 0.32, 0.72], '#f4f1e8')
    .ball([0, 0.66, -0.62], [0.24, 0.24, 0.26], '#f4f1e8')
    .add(...cone([0, 0.62, -0.95], 0.1, 0.32, '#f2a01f'))
    .ball([-0.16, 0.74, -0.76], 0.05, '#101318')
    .ball([0.16, 0.74, -0.76], 0.05, '#101318')
    .box([0, 0.5, 0.82], [0.5, 0.05, 0.5], '#2f6fd6', { turn: [-0.2, 0, 0] });
export const wing = s =>
  T()
    .box([s * 0.62, 0, 0], [1.0, 0.07, 0.56], '#2f6fd6')
    .box([s * 1.3, 0, 0.08], [0.6, 0.05, 0.36], '#f4f1e8');
function cone(at, r, h, colour) {
  return [new THREE.ConeGeometry(r, h, 10), at, 1, colour, { turn: [-Math.PI / 2, 0, 0] }];
}
export const person = () =>
  T()
    .ball([0, 1.5, 0], [0.19, 0.22, 0.2], '#e0a47c')
    .tube([0, 0.98, 0], 0.27, 0.2, 0.72, '#3b82f6')
    .tube([-0.12, 0.32, 0], 0.09, 0.1, 0.64, '#26323f')
    .tube([0.12, 0.32, 0], 0.09, 0.1, 0.64, '#26323f')
    .ball([0, 1.6, 0.02], [0.21, 0.17, 0.22], '#3b2a20');
export const gem = () => T().gem([0, 0, 0], [0.3, 0.42, 0.3], INK.gem, { glow: 0.75 });
export const crawl = () => {
  const t = T().ball([0, 0.48, 0], [0.62, 0.5, 0.66], INK.foe);
  for (const s of [-1, 1]) {
    t.ball([s * 0.24, 0.68, -0.48], 0.17, '#ffffff', { glow: 0.6 })
      .ball([s * 0.24, 0.67, -0.62], 0.08, '#14070d')
      .add(new THREE.ConeGeometry(0.12, 0.4, 8), [s * 0.36, 1.0, 0], 1, '#ffd9c2', {
        turn: [0, 0, -s * 0.5],
      });
    for (const z of [-0.35, 0, 0.35]) t.ball([s * 0.55, 0.14, z], [0.14, 0.14, 0.12], '#8f1d3d');
  }
  return t;
};
export const float = () => {
  const t = T()
    .ball([0, 0.6, 0], 0.5, INK.float)
    .ball([0, 0.62, -0.38], 0.24, '#ffffff', { glow: 0.8 })
    .ball([0, 0.62, -0.57], 0.11, '#ff4d2e', { glow: 1 })
    .ring([0, 0.6, 0], 0.76, 0.06, '#d9c8ff', { turn: [Math.PI / 2 + 0.25, 0, 0], glow: 0.4 });
  for (let i = 0; i < 5; i++)
    t.tube([Math.cos(i * 1.257) * 0.25, 0.02, Math.sin(i * 1.257) * 0.25], 0.02, 0.07, 0.4, '#5a2bc0');
  return t;
};
export const shot = mine =>
  T().ball([0, 0, 0], mine ? 0.17 : 0.24, mine ? INK.mine : INK.theirs, { glow: 1 });
// A stone to step on, or a ring to fly through, with its number in dots over it.
export function stone(n, r, lit, air) {
  const c = lit ? INK.on : '#93a1b5',
    t = T();
  if (air) t.ring([0, 0, 0], r, 0.13, c, { glow: lit ? 1 : 0.25 });
  else
    t.tube([0, 0.04, 0], r, r * 0.9, 0.2, lit ? INK.on : '#4a5568', { glow: lit ? 0.8 : 0 }).ring(
      [0, 0.13, 0],
      r * 0.78,
      0.05,
      c,
      { turn: [Math.PI / 2, 0, 0], glow: lit ? 1 : 0.35 },
    );
  for (let i = 0; i <= n; i++)
    t.ball([(i - n / 2) * 0.52, air ? r + 0.55 : 2.5, 0], 0.19, lit ? INK.on : '#ffffff', { glow: 1 });
  return t;
}
export const arch = (half, now) => {
  const c = now ? INK.goal : '#7b8794',
    g = { glow: now ? 1 : 0.15 };
  return T()
    .ring([0, 0, 0], half, 0.2, c, { ...g, arc: Math.PI })
    .tube([-half, -1, 0], 0.2, 0.2, 2, c, g)
    .tube([half, -1, 0], 0.2, 0.2, 2, c, g);
};
export const goal = open => {
  const c = open ? INK.goal : '#7b8794',
    g = { glow: open ? 1 : 0.1 };
  const t = T()
    .tube([0, 0.05, 0], 1.7, 1.6, 0.16, '#39424e')
    .ring([0, 0.16, 0], 1.45, 0.07, c, { ...g, turn: [Math.PI / 2, 0, 0] })
    .tube([0, 2.3, 0], 0.07, 0.07, 4.6, '#e8ebef')
    .ball([0, 4.7, 0], 0.2, c, g);
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 4; i++)
      t.box(
        [0.27 + i * 0.4, 4.3 - j * 0.36, 0],
        [0.4, 0.36, 0.05],
        (i + j) % 2 ? '#14181d' : open ? INK.goal : '#c5ccd4',
        { glow: open && (i + j) % 2 === 0 ? 0.8 : 0 },
      );
  return t;
};
export const mark = () =>
  T()
    .lump([0, 0.9, 0], [0.7, 1.9, 0.6], '#5b6675')
    .ring([0, 1.7, -0.02], 0.42, 0.07, INK.on, { glow: 1 })
    .lump([0.9, 0.2, 0.4], 0.45, '#5b6675')
    .lump([-0.8, 0.15, -0.5], 0.4, '#5b6675');
export const bit = () => T().box([0, 0, 0], 0.16, '#fff3c4', { glow: 0.8 });
export const post = () =>
  T().tube([0, 0.5, 0], 0.12, 0.09, 1.3, '#c8b28a').ball([0, 1.2, 0], 0.13, '#fff0b8', { glow: 0.7 });
// What stands round about
export const grows = {
  cactus: () =>
    T()
      .tube([0, 1.5, 0], 0.32, 0.28, 3.2, '#4d7a3a')
      .ball([0, 3.1, 0], [0.28, 0.25, 0.28], '#4d7a3a')
      .tube([0.6, 1.6, 0], 0.17, 0.17, 0.9, '#44702f', { turn: [0, 0, 1.57] })
      .tube([1.0, 2.2, 0], 0.18, 0.16, 1.2, '#4d7a3a')
      .tube([-0.5, 1.1, 0], 0.15, 0.15, 0.8, '#44702f', { turn: [0, 0, 1.57] })
      .tube([-0.85, 1.6, 0], 0.16, 0.14, 1.0, '#4d7a3a'),
  rock: () => T().lump([0, 0.4, 0], [1.3, 0.95, 1.1], '#8a8378').lump([1.1, 0.15, 0.5], 0.55, '#7b7469'),
  tree: () =>
    T()
      .tube([0, 1.2, 0], 0.26, 0.17, 2.6, '#6a4a30')
      .lump([0, 3.3, 0], [1.65, 1.45, 1.6], '#4c8f35')
      .lump([0.9, 2.7, 0.4], 0.95, '#3f7f2d')
      .lump([-0.8, 2.9, -0.4], 1.0, '#5aa03e'),
  bush: () => T().lump([0, 0.4, 0], [0.9, 0.65, 0.8], '#4a8a36').lump([0.7, 0.3, 0.3], 0.5, '#3d7a2c'),
  pine: () => {
    const t = T().tube([0, 0.6, 0], 0.2, 0.15, 1.6, '#5b4030');
    for (let i = 0; i < 4; i++)
      t.add(
        new THREE.ConeGeometry(1.5 - i * 0.33, 1.6, 9),
        [0, 1.7 + i * 0.95, 0],
        1,
        i % 2 ? '#2f5f4a' : '#2a5542',
      ).add(new THREE.ConeGeometry(1.12 - i * 0.25, 0.7, 9), [0, 2.17 + i * 0.95, 0], 1, '#eef4fa');
    return t;
  },
  palm: () => {
    const t = T();
    for (let i = 0; i < 6; i++)
      t.tube(
        [(Math.sin(i * 0.2) * 0.5 * i) / 3, 0.4 + i * 0.78, 0],
        0.2 - i * 0.012,
        0.17 - i * 0.012,
        0.86,
        i % 2 ? '#93714a' : '#86653f',
        { turn: [0, 0, -0.1 * i] },
      );
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785;
      t.ball(
        [1.4 + Math.cos(a) * 1.0, 4.75, Math.sin(a) * 1.0],
        [1.15, 0.07, 0.3],
        i % 2 ? '#3f8f3a' : '#4fa544',
        { turn: [0, -a, -0.42] },
      );
    }
    return t.ball([1.35, 4.5, 0.2], 0.18, '#6b4a2a').ball([1.5, 4.5, -0.15], 0.18, '#6b4a2a');
  },
  lamp: () =>
    T()
      .tube([0, 2.6, 0], 0.09, 0.06, 5.2, '#2b3138')
      .box([0.5, 5.15, 0], [1.1, 0.08, 0.1], '#2b3138')
      .box([0.95, 5.05, 0], [0.5, 0.1, 0.24], '#ffe9b0', { glow: 1 }),
};
