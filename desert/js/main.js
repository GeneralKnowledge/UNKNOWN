// The desert. What every game shares is in base/; this file is only what is this one's own.
import * as THREE from 'base/vendor/three.module.min.js';
import { Stage } from 'base/stage.js';
import { Shell } from 'base/shell.js';
import { Walker } from 'base/walker.js';
import { Prints } from 'base/prints.js';
import { Scatter } from 'base/scatter.js';
import { Sound } from 'base/sound.js';
import { Mason } from 'base/blocks.js';
import { hash, smooth } from 'base/random.js';
import { sample, out, builtNear, WIND } from './world.js';
import { build } from './places.js';
import { stops } from './visit.js';
import { Weather } from './weather.js';
import { Bench, show } from 'base/bench.js';
import { scenes } from './scenes.js';

const DAY = 2400, START = { x: 27, z: 0, yaw: Math.PI / 2, pitch: 0.02, T: 0.055 }; // a day is forty minutes
const st = { ...START, y: 60, walked: 0, played: 0, far: 0, seen: {}, night: null };
const stage = new Stage(document.getElementById('view'), { sample, out, wind: WIND }), { eye, U, sky } = stage, sound = new Sound(), body = new Walker(st), prints = new Prints(stage), scatter = new Scatter(stage, sample, out), weather = new Weather(stage, sound, body);
// How far the desert has gone from being only beautiful. Nothing at all for most of the first hour.
const odd = () => Math.max(smooth(2700, 7200, st.played) * 0.8, smooth(3800, 11000, st.far)) * smooth(900, 2400, st.played);

// ------------------------------------------------------------------ what was built
const live = new Map(), home = builtNear(0, 0, 10, 10)[0];
function tend(all) {
  const near = builtNear(st.x, st.z, 4300, 17000), keep = new Set(near.map(d => d.id));
  for (const [id, e] of live) if (!keep.has(id)) { stage.take(e.on); e.mesh.geometry.dispose(); if (e.mesh.material !== stage.stone) e.mesh.material.dispose(); live.delete(id); }
  near.sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z));
  for (const d of near) if (!live.has(d.id)) {
    const b = build(d, st.T), mesh = new THREE.Mesh(b.geometry(), b.rooms.length || d.type === 'dusk' ? stage.stoneMat(b.rooms) : stage.stone); mesh.rotation.y = d.yaw; mesh.renderOrder = 1;
    live.set(d.id, { d, mesh, solids: b.solids, rooms: b.rooms, on: stage.put(mesh, d) }); if (!all) break;
  }
}
{ // the walker, who is only ever seen as a shadow
  const b = new Mason(0.5); b.block(-0.12, 0, 0, 0.17, 0.85, 0.2); b.block(0.12, 0, 0, 0.17, 0.85, 0.2); b.block(0, 0.75, 0, 0.62, 0.72, 0.4, { tx: 0.78 }); b.block(0, 1.42, 0, 0.27, 0.36, 0.28, { tx: 0.8 });
  stage.body = new THREE.Mesh(b.geometry(), stage.stone); stage.body.visible = false; stage.put(stage.body, st);
}

// ------------------------------------------------------------------ walking
const T0 = () => stage.clip.lv[0].T, ground = { h: (x, z) => sample(x, z, T0()), rock: () => out.rock };
const around = r => { const L = []; for (const e of live.values()) if (Math.hypot(e.d.x - st.x, e.d.z - st.z) < r + e.mesh.geometry.boundingSphere.radius) L.push(e); return L; };
function onStep({ stone, rock, up, jog, side, heading }) { sound.step(stone ? 'stone' : rock > 0.14 ? 'gravel' : 'sand', 1, { jog, up, side }); if (!stone) prints.add(st.x + Math.cos(heading) * 0.13 * side, st.z - Math.sin(heading) * 0.13 * side, heading, -side); }
let rate = 1;
function walk(dt, want = shell.hands.want()) { if (weather.held) return; st.walked += body.step(dt, want, { ground, around, onStep, onLand: v => v > 3 && sound.step('sand', 2.2), still: shell.hands.resting }); st.far = Math.max(st.far, Math.min(st.walked, Math.hypot(st.x, st.z))); } // only what was walked: jumping about does not make the desert strange sooner

// ------------------------------------------------------------------ things that are not quite right
let other = 200;
const facing = (x, z) => Math.cos(Math.atan2(-(x - st.x), -(z - st.z)) - st.yaw) > 0.2;
function unease(dt) {
  const o = odd(); stage.stars.material.uniforms.uGone.value = 0.45 * smooth(0.45, 1, o); if (o < 0.12) return;
  // The watchers turn, but never while looked at.
  for (const e of live.values()) if (e.d.type === 'statue' && e.d.k < 1.5) {
    const D = Math.hypot(e.d.x - st.x, e.d.z - st.z); if (D < 25 || D > 900 || facing(e.d.x, e.d.z)) continue;
    const want = Math.atan2(e.d.x - st.x, e.d.z - st.z), a = ((want - e.d.yaw + 9.42478) % 6.28319) - 3.14159; e.d.yaw += Math.sign(a) * Math.min(Math.abs(a), dt * 0.05); e.mesh.rotation.y = e.d.yaw;
  }
  // Now and then your trail, when you turn round, is two trails.
  other -= dt;
  if (o > 0.3 && other < 0 && body.ground && !body.room && Math.hypot(body.vx, body.vz) > 3) {
    const h = Math.atan2(body.vx, body.vz), sx = Math.cos(h), sz = -Math.sin(h); if (!facing(st.x + Math.sin(h) * 20, st.z + Math.cos(h) * 20)) return; other = 420 + 500 * Math.random();
    const side = Math.random() < 0.5 ? -1 : 1; for (let i = 0; i < 90; i++) { const b = 11 + i * 0.95, w = side * (2.6 + 0.13 * (i % 2 * 2 - 1) + Math.sin(i * 0.07)); prints.add(st.x - Math.sin(h) * b + sx * w, st.z - Math.cos(h) * b + sz * w, h, i % 2 ? 1 : -1, 1); }
  }
}
let arrive = 0;
function noticing(dt) {
  if ((arrive -= dt) > 0) return; arrive = 1;
  for (const e of live.values()) { const D = Math.hypot(e.d.x - st.x, e.d.z - st.z), r = e.d.type === 'mountain' ? 750 : 75; if (D < r && !st.seen[e.d.id]) { st.seen[e.d.id] = Math.round(st.T * 100) / 100; if (e.d.type !== 'arch') { const a = Math.atan2(e.d.x - st.x, -(e.d.z - st.z)) + st.yaw; sound.tune(0.13, Math.sin(a) * 0.6, odd() > 0.4); } } }
}

// ------------------------------------------------------------------ one frame
const wave = (t, s) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return hash(i, s, 60) * (1 - u) + hash(i + 1, s, 60) * u; };
const look = { inside: 0, sit: 0 }; let clock = 0, shake = 0;
// Night walk: the sky stays at night while the desert's own time goes on. The hour drifts a little back and
// forth, so the stars still turn, and the night chosen is the next one with a good moon.
const lit = d => { sky.place(d + 0.8); return sky.moon.y > 0.35 && sky.moonBright > 0.45; };
function nightWalk(on) { if (!on) st.night = null; else if (st.night === null) { let d = Math.floor(st.T); for (let i = 0; i < 9 && !lit(d); i++) d++; st.night = d; } }
let hour = null; // the time the sky shows
function skyTime(dt) {
  const want = st.night === null ? st.T : st.night + 0.80 + 0.05 * Math.sin(st.T * 6.28318);
  if (hour === null || dt === 0) return hour = want; if (Math.abs(want - hour) < 0.004) return hour = want;
  let from = Math.floor(want) + hour - Math.floor(hour); if (from > want + 0.004) from -= 1; // always forwards, through at most one day
  return hour = from + Math.max(Math.min(want - from, dt * 0.004), (want - from) * (1 - Math.exp(-dt * 1.1)));
}
function update(dt) {
  const resting = shell.hands.resting, playing = shell.playing; clock += dt; rate += ((resting ? 75 : 1) - rate) * (1 - Math.exp(-dt * 0.9)); st.T += dt * rate / DAY;
  if (playing) { st.played += dt; walk(dt); unease(dt); noticing(dt); }
  const now = skyTime(dt), f = now - Math.floor(now); U.uTime.value = clock % 3600;
  weather.update(dt, rate, now, playing, body.room);
  U.uHaze.value = 1 / (5200 + 6500 * wave(st.T * 1.7, 5)); U.uFrost.value = smooth(0.86, 0.985, f) + (1 - smooth(0, 0.035, f)); if (st.T < 1) U.uFrost.value *= f < 0.5 ? 0.3 : 1; U.uHeat.value = smooth(0.12, 0.3, f) * (1 - smooth(0.42, 0.58, f)) * (1 - stage.overcast);
  look.inside += (body.room - look.inside) * (1 - Math.exp(-dt / 1.1)); look.sit += ((resting ? 1 : 0) - look.sit) * (1 - Math.exp(-dt * 2.2)); body.dip *= Math.exp(-dt * 5); shake = weather.roar * (body.room ? 0.2 : 1);
  eye.x = st.x; eye.z = st.z; eye.y = st.y + 1.68 - body.dip - look.sit * 0.78 + Math.abs(Math.sin(body.bob)) * 0.045 - body.slide * 0.1;
  eye.yaw = st.yaw + shake * 0.0022 * Math.sin(clock * 23); eye.pitch = st.pitch + shake * 0.0022 * Math.sin(clock * 31 + 1); eye.roll = Math.sin(body.bob) * 0.0016 + shake * 0.003 * Math.sin(clock * 17) + (weather.held ? 0.22 * Math.sin(clock * 1.3) : 0);
  stage.light(now, dt, { inside: look.inside, storm: weather.storm });
  for (const e of live.values()) if (e.d.type === 'dusk') { const y = sky.sun.y, u = e.mesh.material.uniforms; u.uSeen.value = Math.max(stage.eclipse, smooth(-0.32, -0.16, y) * (1 - smooth(0.05, 0.13, y))); u.uCarve.value = 0.8 * (1 - smooth(-0.08, 0.02, y)); e.mesh.visible = u.uSeen.value > 0.01; }
  prints.update(dt, (0.6 + 1.2 * weather.gust + 40 * weather.storm ** 2) * rate); scatter.update(T0());
  const o = odd(); sound.update({ gust: weather.gust, storm: Math.max(weather.storm, weather.roar * 0.8), inside: look.inside, slide: body.slide * Math.min(1, Math.hypot(body.vx, body.vz) / 3), hum: body.slide * 0.8 + 0.5 * smooth(0.35, 0.9, o) * smooth(0.62, 0.95, wave(clock / 90, 7)) + 0.7 * stage.eclipse, high: smooth(-6, 10, st.y - sample(st.x + 40, st.z + 40, st.T)) });
  if (playing) sound.quiet(dt * Math.min(rate, 3), o);
}
function draw(full) { if (full || stage.frame % 20 === 0) tend(full); stage.draw(st.T, { full, budget: shell.hands.resting ? 9 : 2.5, fast: rate > 3 }); }
function settle(filled) { eye.x = st.x; eye.z = st.z; look.inside = 0; if (!filled) stage.settle(st.T); hour = null; update(0); scatter.update(T0(), true); draw(true); }

// ------------------------------------------------------------------ beginning
const shell = new Shell({
  id: 'erg-1', title: 'Erg', line: 'You wake in a temple. Outside, there is sand in every direction.',
  touchHow: 'Left thumb walks, and further out goes faster. Right thumb looks. Tap the left side twice to keep walking. Hold Rest and time passes.', keysHow: 'W A S D to walk, Shift to go faster, F to keep walking. The mouse looks. Hold R to rest while time passes. Escape pauses.',
  look: (dx, dy) => { st.yaw -= dx; st.pitch = Math.max(-1.5, Math.min(1.5, st.pitch - dy)); },
  onPlay: () => { sound.vol = shell.prefs.vol; sound.start(); }, onPause: () => sound.mute(true), report: () => stage.report(),
  extras: [{ label: 'Go to', fold: true, buttons: stops.map(([n, find]) => [n, () => shell.blink(() => visit(find(st)))]) }, { label: 'The sky', buttons: [['Day and night', () => nightWalk(false), () => st.night === null], ['Night walk', () => nightWalk(true), () => st.night !== null]] }, { label: 'Call up the weather', buttons: [['Dust storm', 'wall'], ['Tornado', 'tornado'], ['Lightning', 'thunder'], ['Dust devil', 'devil'], ['Something stranger', 'strange']].map(([n, k]) => [n, () => weather.start(k, true)]) }, { label: 'How fast it runs here', buttons: [['Speed test, about two minutes', () => show(bench)]] }],
});
shell.onVolume = v => sound.setVolume(v); shell.state = () => { const { x, y, z, yaw, pitch, T, walked, played, far, seen, night } = st; return { x, y, z, yaw, pitch, T, walked, played, far, seen, night }; };
function wake() { const { T, ...p } = START; Object.assign(st, p); st.y = home.y + 14; Object.assign(body, { vx: 0, vz: 0, vy: 0, ground: true }); }
function visit(p) { if (!p) { wake(); weather.clear(); return settle(); } weather.clear(); Object.assign(st, p); Object.assign(body, { vx: 0, vz: 0, vy: 0, ground: true, bob: 0, dip: 0 }); settle(); }
const teach = () => setTimeout(() => shell.hint(shell.how, 11), 2500);
async function begin() {
  const s = shell.load(), saved = s && typeof s.x === 'number' && s.played > 20; wake(); if (saved) for (const k of Object.keys(shell.state())) st[k] = s[k] ?? st[k];
  eye.x = st.x; eye.z = st.z; const programs = stage.compile(); // the card builds its programs while the ground is worked out
  for (let l = stage.clip.lv.length - 1; l >= 0; l--) { stage.settle(st.T, l); await new Promise(r => setTimeout(r)); }
  stage.mark('ground'); await programs; stage.mark('programs'); stage.frame = 0; settle(true); stage.mark('first picture');
  shell.open({ saved, go: 'Walk', home: 'Wake in the temple', onGo: () => { if (!saved && st.played < 5) teach(); }, onAgain: () => { weather.clear(); weather.n = 0; weather.next = 100; Object.assign(st, { T: START.T, walked: 0, played: 0, far: 0, seen: {}, night: null }); prints.n = 0; wake(); settle(); teach(); }, onHome: () => { weather.clear(); wake(); settle(); } });
  if (!window.BASE_TEST) stage.run(dt => { if (!shell.paused) { update(dt); draw(false); } return shell.playing; });
  if (/[?&]bench/.test(location.search)) { shell.play(); show(bench); }
}
// Puts everything back as it was after the speed test.
function keep() {
  const was = { ...st, seen: { ...st.seen } }, { n, next, t } = weather, ready = shell.ready; shell.ready = false; shell.playing = true; document.body.classList.remove('play');
  return () => { weather.clear(); Object.assign(weather, { n, next, t }); for (const k of Object.keys(st)) st[k] = was[k]; Object.assign(body, { vx: 0, vz: 0, vy: 0, ground: true }); prints.n = 0; settle(); shell.ready = ready; document.body.classList.add('play'); };
}
const bench = new Bench({ stage, update, draw, keep, scenes: scenes({ st, body, weather, shell, stage, update, settle, sample, home }) });
// For the test tools: put the walker anywhere, at any hour, and draw.
window.game = window.erg = { nightWalk, visit, stops, sound, scatter, get hour() { return hour; }, bench, st, stage, U, sky, live, eye, body, weather, prints, shell, walk, update, draw, settle, builtNear, sample, odd, home, clip: stage.clip, set: o => { Object.assign(st, o); if (o.y === undefined) st.y = sample(st.x, st.z, st.T); settle(); } };
begin();
