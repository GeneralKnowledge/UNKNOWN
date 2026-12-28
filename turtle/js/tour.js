// What the test that plays by itself goes through, in order: from the nest to the deep water, past everything that hunts there.
// All of it happens on a practice beach in this page. Nothing of it reaches a server or anyone playing on one.
import { LAND, SWIM } from './shared/move.js';
import { KELP, waterAt, ground } from './shared/beach.js';
import { DIVEAT, CARRY, EAT, STUCK } from './shared/hunters.js';

const SEAWARD = -Math.PI / 2,
  me = r => [...r.players.values()].find(p => !p.bot),
  seal = r => r.beasts.find(b => b.seal);
export function tour({ pose, alone, over, small }) {
  const crowd = small ? 169 : 239,
    stop = (name, o, extra) => ({ name, set: () => pose({ T: 0.05, n: 40, ...o }), end: over, ...extra }),
    sea = (name, o, extra) =>
      stop(name, { state: SWIM, n: 60, spread: 26, pitch: -0.12, T: 0.06, ...o }, extra);
  // The gull has got hold of the player already, or is about to.
  const gull = f => r => {
    r.left = r.run - 20;
    r.step();
    const g = r.gulls[0],
      p = me(r);
    f(g, p, r);
  };
  const barrage = every => {
    let t = 0;
    return {
      act: () => {
        t = 0;
      },
      each: (room, dt) => {
        if ((t -= dt) > 0 || !room) return;
        t = every;
        const p = me(room);
        if (p)
          room.eggs.push({
            x: Math.min(-30, p.x + 6 + 14 * Math.random()),
            z: p.z + (Math.random() - 0.5) * 24,
            fuse: 0.4,
          });
      },
    };
  };
  const eggs = barrage(0.7),
    wash = { x: 40, z: -8 };
  return room => [
    stop(
      'The crawl, the whole beach together',
      { x: -200, n: crowd, spread: 34, T: 0.045 },
      { go: 'jog', seconds: 9 },
    ),
    {
      name: 'Hatching, from the count to the sand',
      go: 'jog',
      seconds: 12,
      set: () => alone({ hatch: 2 }),
      end: over,
    },
    stop('Footprints and driftwood', { x: -120, z: -80 }),
    stop('The sandcastle', { x: -186, z: -30 }),
    stop('A pool the tide left', { x: -106, z: -48 }),
    stop(
      'Eggs going off all round',
      { x: -190, z: 40, n: 90, spread: 18, act: eggs.act },
      { go: 'jog', seconds: 11, flash: true, each: dt => eggs.each(room(), dt) },
    ),
    stop('A crab', {
      x: -150,
      z: 80,
      n: 20,
      act: r => {
        const p = me(r);
        Object.assign(r.beasts[0], { x: p.x + 7, z: p.z + 4, hx: p.x + 7, hz: p.z + 4 });
      },
    }),
    stop(
      'Caught by a crab',
      {
        x: -150,
        z: 80,
        n: 20,
        act: r => {
          const c = r.beasts[0],
            p = me(r);
          Object.assign(c, { x: p.x + 1.5, z: p.z, hx: p.x + 16, hz: p.z, state: 3, t: 8, prey: p });
          r.hold(p, c, 'crab');
        },
      },
      { go: 'stay' },
    ),
    stop('The gull dives', {
      x: -120,
      z: 20,
      pitch: 0.12,
      act: gull((g, p) =>
        Object.assign(g, {
          x: p.x + 24,
          y: 19,
          z: p.z + 6,
          vx: -22,
          vy: -14,
          vz: -3,
          yaw: 1.7,
          pitch: -0.5,
          mark: p,
          state: DIVEAT,
          t: 5,
          speed: 9,
          fixed: null,
        }),
      ),
    }),
    stop(
      'Carried off by the gull',
      {
        x: -140,
        z: 20,
        act: gull((g, p, r) => {
          Object.assign(g, {
            x: p.x,
            y: p.y + 6,
            z: p.z,
            vx: -8,
            vy: 8,
            vz: 0,
            yaw: 1.57,
            state: CARRY,
            t: 3,
            prey: p,
            mark: null,
            spot: { x: p.x - 30, z: p.z + 20 },
          });
          r.hold(p, g, 'gull');
        }),
      },
      { go: 'stay', seconds: 8 },
    ),
    stop('A gull at breakfast, another stuck in the sand', {
      x: -140,
      z: 20,
      act: gull((g, p, r) => {
        const o = [...r.crawling].find(q => q.bot),
          at = (x, z) => ({
            x,
            z,
            y: ground(x, z) + 4.6,
            vx: 0,
            vy: 0,
            vz: 0,
            pitch: 0,
            roll: 0,
            mark: null,
          });
        if (r.gulls[1]) Object.assign(r.gulls[1], at(p.x + 18, p.z - 9), { state: STUCK, t: 9, yaw: 1.2 });
        Object.assign(g, at(p.x + 16, p.z + 8), { state: EAT, t: 9, prey: o, yaw: 1.9 });
        r.hold(o, g, 'gull');
      }),
    }),
    stop('The edge of the sea', { x: -34, z: -30, T: 0.07, t: 3 }, { go: 'jog', seconds: 12 }),
    sea('Under the breakers', wash, { go: 'jog' }),
    sea('Out at sea', { x: 100, n: 120 }),
    sea('In the kelp', { x: KELP[2].x - 6, z: KELP[2].z }),
    sea('Looking up at the light', { x: 120, z: 30, T: 0.08, pitch: 0.5 }, { go: 'stay' }),
    sea('Down along the bed', { x: 70, z: 60, pitch: -0.55 }, { go: 'jog', seconds: 9 }),
    sea(
      'A seal gives chase',
      {
        x: 110,
        n: 14,
        act: r => {
          const p = me(r);
          Object.assign(seal(r), { x: p.x - 16, z: p.z + 8, y: p.y, yaw: SEAWARD, state: 0 });
        },
      },
      { go: 'jog', seconds: 9 },
    ),
    sea(
      'Caught by a seal',
      {
        x: 110,
        n: 14,
        act: r => {
          const c = seal(r),
            p = me(r);
          Object.assign(c, { x: p.x - 8, z: p.z, y: p.y - 0.4, yaw: SEAWARD, state: 3, t: 9, prey: p });
          r.hold(p, c, 'seal');
        },
      },
      { go: 'stay' },
    ),
    sea('Reaching the deep water', { x: 160 }, { go: 'jog', seconds: 10 }),
    stop('The first light', { x: -230, T: 0.012 }),
    stop('Late, with the sun up', { x: -90, z: -10, T: 0.105 }),
    stop(
      'The end of a round',
      { x: -150 },
      {
        go: 'stay',
        seconds: 7,
        each: () => {
          const r = room();
          if (r?.phase === 'run') r.left = Math.min(r.left, 1);
        },
      },
    ),
  ];
}

// What is not right with where the player and the eye are. off: how far the picture is from where the turtle really is.
let astray = 0;
export function wrong({ state, eye, sunk, off }, dt) {
  if (![state.x, state.y, state.z, eye.x, eye.y, eye.z].every(Number.isFinite))
    return 'a place that is not a number';
  const g = ground(state.x, state.z);
  if ((state.state === LAND || state.state === SWIM) && state.y < g - 0.6) return 'under the sand';
  if (eye.y < ground(eye.x, eye.z) - 0.05) return 'the eye is under the sand';
  if (state.state === SWIM && state.y > waterAt(state.x, state.z, eye.beat) + 0.6)
    return 'swimming above the water';
  if (!sunk && eye.y < waterAt(eye.x, eye.z, eye.beat) - 0.1)
    return 'the eye is under water and does not know it';
  astray = Math.hypot(off.x, off.y, off.z) > 2.5 ? astray + dt : 0;
  return astray > 1.5 && 'the picture has come away from the turtle';
}
