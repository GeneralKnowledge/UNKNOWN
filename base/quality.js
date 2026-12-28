// How much a phone is asked to do, in four parts that can each be turned up or down without touching the others.
// When frames come late, parts are given up one at a time, the ones least missed first, and taken back when there is time to spare.
export const PRESETS = {
  low: { plants: 0.35, shadows: 0.5, sharp: 0.7, clouds: 0.3 },
  medium: { plants: 0.65, shadows: 0.75, sharp: 0.85, clouds: 0.65 },
  high: { plants: 1, shadows: 1, sharp: 1, clouds: 1 },
};
const LEAST = { plants: 0.25, shadows: 0.4, clouds: 0.2 };
export class Quality {
  // apply: { plants(v), shadows(v), clouds(v) }, each called with 0..1. want: frames a second to hold.
  constructor(stage, apply, { want = 60, start = 'high' } = {}) {
    Object.assign(this, {
      stage,
      apply,
      want,
      set: { ...PRESETS[start] },
      auto: true,
      cut: { plants: 1, shadows: 1, clouds: 1 },
      wait: 4,
      name: start,
      calm: 1.5,
      since: 99,
    });
  }
  use(name) {
    this.name = name;
    Object.assign(this.set, PRESETS[name]);
    this.cut = { plants: 1, shadows: 1, clouds: 1 };
    this.push();
  }
  put(part, v) {
    this.set[part] = v;
    this.name = 'own';
    if (part !== 'sharp') this.cut[part] = 1;
    this.push();
  }
  now(part) {
    return this.set[part] * (this.cut[part] ?? 1);
  }
  push() {
    this.stage.sharp = this.set.sharp;
    for (const k in this.apply) this.apply[k](this.now(k));
  }
  // Once a frame. ms: how long frames have been taking.
  // After a storm everything is back within half a minute. If that was too soon it waits longer the next time, or it would go up and down for ever.
  update(dt, ms = this.stage.size.ms) {
    this.since += dt;
    if (!this.auto || (this.wait -= dt) > 0) return;
    this.wait = 2.5;
    const { cut, stage } = this,
      goal = 1000 / this.want,
      late = ms > goal * 1.22,
      early = ms < goal * 1.05;
    if (late && stage.size.scale < 0.78) {
      const k = ['clouds', 'plants', 'shadows']
        .filter(k => this.now(k) > LEAST[k] + 0.01)
        .sort((a, b) => this.now(b) - this.now(a))[0];
      if (k) {
        this.calm = this.since < 12 ? Math.min(40, this.calm * 2.5) : Math.max(1.5, this.calm * 0.8);
        cut[k] *= 0.8;
        if (this.now(k) < LEAST[k]) cut[k] = LEAST[k] / this.set[k];
        this.push();
        this.wait = 4;
      }
    } else if (early && stage.size.scale > 0.97) {
      const k = Object.keys(cut).sort((a, b) => cut[a] - cut[b])[0];
      if (cut[k] < 1) {
        cut[k] = Math.min(1, cut[k] * 1.25);
        this.push();
        this.wait = this.calm;
        this.since = 0;
      }
    }
  }
}
