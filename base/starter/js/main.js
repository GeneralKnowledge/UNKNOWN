// The smallest game on the base: some ground, one thing standing on it, and a walk.
// Copy it with: node base/tools/new-game.mjs my-game "My game"
import { Stage } from 'base/stage.js';
import { Shell } from 'base/shell.js';
import { Walker } from 'base/walker.js';
import { Prints } from 'base/prints.js';
import { Scatter } from 'base/scatter.js';
import { Sound } from 'base/sound.js';
import { Mason, DARK } from 'base/blocks.js';
import { Bench, show } from 'base/bench.js';
import { Tour } from 'base/tour.js';
import { noise } from 'base/random.js';

// 1. The ground: a height for every place. out.rock (0..1) lays bare stone, out.hue tints the sand.
const out = { h: 0, rock: 0, hue: 0.5 };
function sample(x, z) {
  out.rock = Math.max(0, noise(x / 90, z / 90, 1)) ** 2;
  out.hue = 0.5;
  return (out.h =
    14 * noise(x / 260, z / 260, 2) + 3 * noise(x / 60, z / 60, 3) + 0.4 * noise(x / 9, z / 9, 4));
}
const st = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, T: 0.12 };
const stage = new Stage(document.getElementById('view'), { sample, out }),
  sound = new Sound(),
  body = new Walker(st),
  prints = new Prints(stage),
  scatter = new Scatter(stage, sample, out);

// 2. What stands on it.
const b = new Mason(0.4);
b.block(0, -1, 0, 5, 1.4, 5, { mat: DARK }).ring(0, 6, 0, 5, 1, 1, { gap: 0.3, course: 0.8 });
const d = { x: 0, z: -30, y: sample(0, -30), yaw: 0.3 },
  thing = { d, solids: b.solids };
stage.mesh(b, d).object.rotation.y = d.yaw;

// 3. One frame.
const ground = { h: (x, z) => sample(x, z), rock: () => out.rock };
function onStep({ stone, side, heading, up, jog }) {
  sound.step(stone ? 'stone' : 'sand', 1, { up, jog, side });
  if (!stone)
    prints.add(
      st.x + Math.cos(heading) * 0.13 * side,
      st.z - Math.sin(heading) * 0.13 * side,
      heading,
      -side,
    );
}
function update(dt) {
  st.T += dt / 1200;
  if (shell.playing)
    body.step(dt, shell.hands.want(), { ground, around: () => [thing], onStep, still: shell.hands.resting });
  Object.assign(stage.eye, {
    x: st.x,
    z: st.z,
    y: st.y + 1.68 + Math.abs(Math.sin(body.bob)) * 0.045,
    yaw: st.yaw,
    pitch: st.pitch,
  });
  stage.U.uTime.value += dt;
  stage.light(st.T, dt);
  prints.update(dt, 1);
  scatter.update(0);
  sound.update({ gust: 0.3, storm: 0, inside: 0, slide: body.slide, hum: 0, high: 0.5 });
}
const draw = full => stage.draw(0, { full });
function settle() {
  stage.eye.x = st.x;
  stage.eye.z = st.z;
  stage.settle(0);
  update(0);
  scatter.update(0, true);
  draw(true);
}

// 4. Title, menu and saving.
const shell = new Shell({
  id: 'starter-1',
  title: 'Starter',
  line: 'A place to begin.',
  touchHow: 'Left thumb walks. Right thumb looks.',
  keysHow: 'W A S D to walk, Shift to go faster. The mouse looks. Escape pauses.',
  look: (dx, dy) => {
    st.yaw -= dx;
    st.pitch = Math.max(-1.5, Math.min(1.5, st.pitch - dy));
  },
  onPlay: () => {
    sound.vol = shell.prefs.vol;
    sound.start();
  },
  onPause: () => sound.mute(true),
  report: () => stage.report(),
  test: () => tester,
  extras: [
    {
      label: 'For testing',
      fold: true,
      buttons: [['Speed test', () => setTimeout(() => show(bench).then(() => shell.pause()), 50)]],
    },
  ],
});
shell.onVolume = v => sound.setVolume(v);
shell.state = () => ({ ...st });
const home = () => {
  Object.assign(st, { x: 0, z: 0, yaw: 0, pitch: 0 });
  st.y = sample(0, 0);
  settle();
};
const s = shell.load();
home();
const saved = Number.isFinite(s?.x);
if (saved) {
  Object.assign(st, { x: s.x, y: s.y, z: s.z, yaw: s.yaw, T: s.T });
  settle();
}
// 5. The views that are timed and looked at after every change, and that the automatic test on the phone goes round. Add one for
// each new sight. go: 'jog' runs, 'stay' only looks; seconds is how long; end() clears up.
const view = (name, x, z, yaw, T) => ({
  name,
  set: () => {
    Object.assign(st, { x, z, yaw, T, y: sample(x, z) });
    settle();
  },
});
const scenes = [
  view('Morning', 0, 0, 0, 0.12),
  view('Night', 40, 20, 2, 0.8),
  view('Among the stones', 0, -30, 0.3, 0.3),
  { ...view('A long run', 0, 40, 2, 0.2), go: 'jog', seconds: 15 },
];
const bench = new Bench({
  stage,
  scenes,
  update,
  draw,
  keep: () => {
    const was = { ...st };
    return () => {
      Object.assign(st, was);
      settle();
    };
  },
});
const tester = new Tour({
  game: 'starter',
  shell,
  bench,
  at: () => [st.x, st.z],
  wrong: () => st.y < sample(st.x, st.z) - 1.2 && 'under the ground',
});
window.game = {
  tester,
  bench,
  st,
  stage,
  body,
  shell,
  update,
  draw,
  settle,
  sample,
  set: o => {
    Object.assign(st, o);
    if (o.y === undefined) st.y = sample(st.x, st.z);
    settle();
  },
};
shell.open({ saved, go: 'Walk', home: 'Back to the start', onAgain: home, onHome: home });
if (!window.BASE_TEST)
  stage.run(dt => {
    if (!shell.paused) {
      update(dt);
      draw(false);
    }
  });
