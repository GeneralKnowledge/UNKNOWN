// What any way of drawing a game needs around it: the frame loop, sharpness that gives way before the frame rate
// does, and a record of how it runs. Stage (open ground) and Indoors (rooms) are both built on it.
import { summary } from './bench.js';

export const TOUCH = matchMedia('(pointer:coarse)').matches;

export class Frame {
  marks = {};
  size = { w: 0, h: 0, px: 0, scale: 1, ms: 16 };
  times = new Float32Array(240);
  timeN = 0;
  mark(name) {
    this.marks[name] = Math.round(performance.now());
  } // when each part of starting up was done, ms after the page opened
  // Runs step(dt) every frame, and draws a little coarser when the machine is struggling, finer when it is not.
  // A step that returns false (paused, on the title) is not counted. hold, when set, takes the frames instead: the speed test. watch, when set, is told how long each took: the test that plays by itself.
  run(step) {
    let last = 0;
    const s = this.size;
    const loop = t => {
      requestAnimationFrame(loop);
      const raw = t - last;
      last = t;
      if (this.hold) {
        s.since = 0;
        return this.hold(raw);
      }
      const from = performance.now(),
        on = step(Math.min(0.05, raw / 1000)) !== false;
      this.watch?.(raw, performance.now() - from);
      const counts = on && this.on && !document.hidden;
      this.on = on;
      if (!counts) return;
      this.times[this.timeN++ % 240] = raw;
      const jolt = raw > 100 && !s.jolted;
      s.jolted = raw > 100;
      if (jolt) return;
      /* one long wait, as after a jump, does not mean it is slow */ s.ms +=
        (raw - s.ms) * Math.min(0.5, raw / 550);
      s.since = (s.since ?? 0) + raw;
      if (s.since > 1000) {
        s.since = 0;
        if (s.ms > 21) s.scale = Math.max(0.55, s.scale * (s.ms > 33 ? 0.8 : 0.9));
        else if (s.ms < 17.4 && s.scale < 1) s.scale = Math.min(1, s.scale * 1.04);
      }
    };
    requestAnimationFrame(t => {
      last = t;
      loop(t);
    });
  }
  // How it has been running over the last few seconds, in words.
  report() {
    const a = [...this.times.slice(0, Math.min(240, this.timeN))];
    if (a.length < 30) return '';
    const q = summary(a);
    return `${q.fps} frames a second, ${q.low} in the slowest hundredth, longest frame ${q.max} ms, sharpness ${Math.round(this.size.scale * 100)}%`;
  }
}
