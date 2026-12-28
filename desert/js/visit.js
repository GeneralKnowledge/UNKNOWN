// Places to jump to from the pause menu, and where to stand so that each can be seen.
import { HOME, sample, builtNear, placedAt, localToWorld } from './world.js';

const FROM = {
    temple: 210,
    ring: 85,
    blades: 85,
    village: 75,
    stair: 60,
    statue: 70,
    door: 60,
    dusk: 75,
    vault: 34,
    needle: 95,
    giant: 1250,
    span: 330,
    arena: 175,
    shaft: 60,
    mountain: 1150,
    pillars: 60,
    arch: 45,
    bowl: 48,
  },
  TALL = {
    temple: 60,
    ring: 30,
    blades: 30,
    village: 5,
    stair: 14,
    statue: 12,
    door: 14,
    dusk: 25,
    vault: 2,
    needle: 45,
    giant: 60,
    span: 70,
    arena: 40,
    shaft: 5,
    mountain: 230,
    pillars: 10,
    arch: 8,
    bowl: 0,
  };
// Stands off its front, or as near to that as gives a clear view over the dunes.
function before(d, T) {
  const r = FROM[d.type] * (d.type === 'statue' ? Math.max(1, d.k * 0.45) : 1),
    top = d.y + (d.sink ?? 0) + TALL[d.type] * (d.type === 'statue' ? d.k * 0.6 : 1);
  let best = null;
  for (let i = 0; i < 16; i++)
    for (const f of [1, 0.8, 1.25]) {
      const a = ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 8,
        [x, z] = localToWorld(d, Math.sin(a) * r * f, -Math.cos(a) * r * f),
        eye = sample(x, z, T) + 1.7;
      let clear = 9;
      for (let k = 1; k < 24; k++) {
        const q = k / 24;
        clear = Math.min(clear, eye + (top - eye) * q - sample(x + (d.x - x) * q, z + (d.z - z) * q, T));
      }
      const slope =
          Math.hypot(sample(x + 1, z, T) - sample(x - 1, z, T), sample(x, z + 1, T) - sample(x, z - 1, T)) /
          2,
        crowd = builtNear(x, z, 400).some(o => o !== d && Math.hypot(o.x - x, o.z - z) < 70) ? 6 : 0;
      const score = Math.min(clear, 4) - Math.abs(a) * 0.8 - Math.max(0, slope - 0.3) * 12 - crowd;
      if (!best || score > best.score) best = { score, x, z, eye };
    }
  const { x, z, eye } = best,
    D = Math.hypot(d.x - x, d.z - z);
  return {
    x,
    z,
    y: eye - 1.7,
    yaw: Math.atan2(x - d.x, z - d.z),
    pitch: Math.max(-0.25, Math.min(0.3, Math.atan2(top - eye, D) * 0.6)),
  };
}
const place = i => st => before(placedAt(i), st.T);
// They stand only while the light goes, so going there also moves the day on to its dusk.
function dusk(st) {
  const T = Math.floor(st.T) + 0.662 + (st.T % 1 > 0.672 ? 1 : 0);
  return { ...before(placedAt(7), T), T, night: null };
}
// Somewhere a long way off that nobody chose.
function far(st) {
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * 6.28318,
      r = 4000 + 9000 * Math.random(),
      L = builtNear(HOME[0] + Math.cos(a) * r, HOME[1] + Math.sin(a) * r, 1500).filter(
        d => FROM[d.type] && d.type !== 'dusk' && Math.hypot(d.x - HOME[0], d.z - HOME[1]) > 2500,
      );
    if (L.length) return before(L[Math.floor(Math.random() * L.length)], st.T);
  }
  return place(1)(st);
}
// At the top of the stair by its elbow.
function onArm(st) {
  const d = placedAt(11),
    [x, z] = localToWorld(d, -205, 226);
  return { x, z, y: d.y + 60, yaw: d.yaw, pitch: -0.05, drop: true };
}
export const stops = [
  ['Inside the temple', () => null],
  ['The temple, from outside', place(0)],
  ['The broken ring', place(1)],
  ['The blades', place(2)],
  ['The village', place(3)],
  ['The stair', place(4)],
  ['The buried watcher', place(5)],
  ['The door', place(6)],
  ['The vault', place(8)],
  ['The needle', place(9)],
  ['The mountain', place(10)],
  ['The buried one', place(11)],
  ["On the buried one's arm", onArm],
  ['The broken road', place(12)],
  ['The arena', place(13)],
  ['The posts that come at dusk', dusk],
  ['Somewhere far away', far],
  [
    'Secret: the loose stone',
    st => {
      const d = placedAt(0),
        [x, z] = localToWorld(d, 24, 50);
      return { x, z, y: d.y + 14, yaw: d.yaw - Math.PI / 2, pitch: 0 };
    },
  ],
  [
    'Secret: the middle of the three',
    st => {
      const d = placedAt(14),
        [x, z] = localToWorld(d, 6, -34);
      return { x, z, y: sample(x, z, st.T), yaw: d.yaw + Math.PI, pitch: 0 };
    },
  ],
  [
    'Secret: the house without a door',
    st => {
      const d = placedAt(11),
        [x, z] = localToWorld(d, -160, 28);
      return { x, z, y: d.y + 90, yaw: d.yaw + Math.PI, pitch: 0, drop: true };
    },
  ],
];
