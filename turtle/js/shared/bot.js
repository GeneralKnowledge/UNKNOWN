// A hatchling with nobody at the controls. For playing alone, and for loading the server in tests. Never put among real
// players: it says on its card that it is one.
import { covered, swash, beat, thingsAt, away, gap } from './beach.js';
import { VERSION } from './wire.js';
import { SPRINT, DIVE, HELD, STUN, SWIM, LAND } from './move.js';
export class Bot {
  constructor(r = Math.random) {
    Object.assign(this, {
      r,
      a: 0,
      want: 0,
      t: 0,
      dig: 0,
      pace: 0.8 + 0.2 * r(),
      nerve: r(),
      still: 0,
      x: 0,
      side: r() < 0.5 ? -1 : 1,
    });
  }
  // me: { x, z, state, wind }. hunted: whether the gull is coming for it.
  think(dt, me, now, hunted) {
    this.t -= dt;
    this.dig -= dt;
    if (me.state === HELD || me.state === STUN) return { x: 0, z: 0, bits: this.r() < 0.12 ? DIVE : 0 };
    if (this.t < 0) {
      this.t = 0.8 + 2.5 * this.r();
      this.want = (this.r() - 0.5) * (this.nerve < 0.1 ? 2.2 : 0.8) - me.z * 0.0035;
      this.rest = this.r() < 0.03;
      if (Math.abs(me.x - this.x) < 0.4) this.want += this.side * 1.4;
      this.x = me.x;
      if (this.r() < 0.06) this.side *= -1;
    }
    let bits = 0;
    if (hunted && me.state === LAND) {
      if (this.nerve > 0.6 && this.dig < 0) this.dig = 1.6;
      else if (this.dig < 0) {
        bits = SPRINT;
        this.want += dt * 5 * this.side;
      }
    }
    if (this.dig > 0 && me.state === LAND) return { x: 0, z: 0, bits: DIVE };
    if (this.rest && me.state === LAND) return { x: 0, z: 0, bits: 0 };
    if (me.x > -26 && me.x < 4 && swash(me.z, beat(now + 0.5)) > swash(me.z, beat(now)) && this.nerve > 0.85)
      return { x: 0, z: 0, bits: DIVE }; // hold on until the wave turns
    for (const q of thingsAt(me.x, me.z))
      if (q.h > 1 && away(q, me.x, me.z) < 2.4 && gap.nx < 0) this.want = this.side * 1.35;
    this.a += (this.want - this.a) * Math.min(1, dt * 3);
    if ((this.run = me.wind > (this.run ? 0.35 : 0.85))) bits |= SPRINT;
    return {
      x: Math.cos(this.a) * this.pace,
      z: Math.sin(this.a) * this.pace,
      rise:
        me.state === SWIM && me.x > 30
          ? 0.45 * Math.sin(now * (0.25 + 0.3 * this.nerve) + this.nerve * 40)
          : 0,
      bits,
    };
  }
}
const NAMES = [
  'Biscuit',
  'Pebble',
  'Captain Flap',
  'Mildred',
  'Wet Gerald',
  'Nugget',
  'Big Kev',
  'Doris',
  'Crumpet',
  'Tiny Tim',
  'Sandra',
  'Flipper',
  'Lord Slow',
  'Pickle',
  'Brian',
  'Moist',
  'Susan',
  'Turbo',
  'Hank',
  'Beans',
  'Olive',
  'Wobble',
  'Clive',
  'Noodle',
  'Peaches',
  'Gravy',
  'Dave',
  'Button',
  'Sprout',
  'Marge',
  'Chip',
  'Bubbles',
];
// n of them in a room in this same process. size(n): make them more or fewer, a few at a time.
export function company(room, n) {
  const add = i => {
      const c = room.join(() => {}),
        p = c.player;
      p.bot = true;
      c.hear({
        t: 'hello',
        v: VERSION,
        name: NAMES[i % NAMES.length],
        look: [(Math.random() * 10) | 0, (Math.random() * 3) | 0, (Math.random() * 5) | 0],
      });
      return { p, b: new Bot(), n: 0, leave: c.leave };
    },
    all = Array.from({ length: n }, (_, i) => add(i));
  return {
    all,
    size(n) {
      while (all.length > n) all.pop().leave();
      for (let k = 0; all.length < n && k < 20; k++) all.push(add(all.length));
    },
    step(dt) {
      for (const a of all) {
        const p = a.p;
        if (p.state >= 6) continue;
        if (p.queue.length < 2)
          p.queue.push({
            n: (a.n = (a.n + 1) & 65535),
            ...a.b.think(
              dt,
              p,
              room.now,
              room.gulls.some(g => g.mark === p && g.state === 2),
            ),
          });
      }
    },
  };
}
