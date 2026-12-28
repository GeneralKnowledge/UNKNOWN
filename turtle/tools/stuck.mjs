// Can a turtle always get on? node turtle/tools/stuck.mjs. From all over the beach one thumb pushes it straight at the sea, at a
// walk and at a sprint, with nothing hunting it. It must never stand still for long, must reach safety, and every direction
// must answer in the sand and in the surf. Exits with 1 if not.
import '../server/base.mjs';
const { ground, nest, HOME, SIDE, thingsAt, away, waterAt, beat } = await import('../js/shared/beach.js'),
  { newborn, move, STEP, SPRINT, DIVE, LAND, SWIM, STUN } = await import('../js/shared/move.js');
let bad = 0;
const say = (ok, what) => {
  console.log(`${ok ? 'fine ' : 'FAULT'} ${what}`);
  if (!ok) bad++;
};
for (const [how, bits] of [
  ['walking', 0],
  ['sprinting all the way', SPRINT],
]) {
  let slow = 0,
    lost = 0,
    worst = 0,
    sum = 0,
    n = 0,
    where = [];
  for (let i = 0; i < 400; i++) {
    const s =
      i < 300 ? nest(i) : { x: -230 + (i - 300) * 2.2, z: (((i * 0.618) % 1) - 0.5) * 2 * (SIDE - 30) };
    if (i >= 300 && thingsAt(s.x, s.z).some(q => q.kind !== 'weed' && away(q, s.x, s.z) < 1)) continue;
    const t = newborn({ x: s.x, z: s.z, y: ground(s.x, s.z), state: LAND });
    let now = i * 1.37,
      far = t.x,
      since = 0,
      most = 0,
      at = null,
      T = 0;
    n++;
    while (t.x < HOME && T < 240) {
      move(t, { x: 1, z: 0, bits }, now);
      now += STEP;
      T += STEP;
      if (t.x > far + 0.5) {
        far = t.x;
        since = 0;
      } else if ((since += STEP) > most) {
        most = since;
        at = [Math.round(t.x), Math.round(t.z)];
      }
    }
    if (t.x < HOME) {
      lost++;
      where.push(at.join(' '));
    } else sum += T;
    if (most > 4) slow++;
    worst = Math.max(worst, most);
  }
  say(
    !lost,
    `${how}: ${n - lost} of ${n} reach safety, in ${Math.round(sum / Math.max(1, n - lost))} s on average${lost ? `; stopped at ${where.slice(0, 8).join(', ')}` : ''}`,
  );
  say(!slow, `${how}: ${slow} gained nothing for more than 4 s, the longest ${worst.toFixed(1)} s`);
}
// Pushed each way for a second and a half, does it go that way?
for (const [where, x0, x1] of [
  ['on the sand', -230, -30],
  ['in the shallows', 2, 30],
  ['in deep water', 40, 160],
]) {
  let no = 0,
    n = 0;
  for (let i = 0; i < 240; i++) {
    const x = x0 + (x1 - x0) * ((i * 0.7548) % 1),
      z = (((i * 0.5698) % 1) - 0.5) * 300;
    if (thingsAt(x, z).some(q => away(q, x, z) < 7)) continue;
    const a = ((i % 8) * Math.PI) / 4,
      t = newborn({ x, z, y: ground(x, z), state: LAND, wind: 0, tired: 1 });
    let now = i * 2.3;
    for (let k = 0; k < 45; k++) {
      move(t, { x: Math.cos(a), z: Math.sin(a), bits: SPRINT }, now);
      now += STEP;
    }
    n++;
    if ((t.x - x) * Math.cos(a) + (t.z - z) * Math.sin(a) < 1) no++;
  }
  say(!no, `${where}, out of breath: ${n - no} of ${n} pushes get somewhere`);
}
// In the sea it swims: off the bed and under the surface when nobody steers it up or down, and it goes where it is steered.
{
  let low = 0,
    high = 0,
    n = 0,
    deaf = 0,
    tries = 0;
  const wet = (x, z) => !thingsAt(x, z).some(q => away(q, x, z) < 9);
  for (let i = 0; i < 60; i++) {
    const z = (i / 59 - 0.5) * 320,
      t = newborn({ x: 12, z, y: ground(12, z), state: LAND });
    let now = i * 1.9;
    while (t.x < HOME && now < i * 1.9 + 120) {
      move(t, { x: 1, z: 0, rise: 0, bits: 0 }, now);
      now += STEP;
      if (t.x < 34 || t.state !== SWIM) continue;
      const g = ground(t.x, t.z),
        w = waterAt(t.x, t.z, beat(now));
      n++;
      if (t.y < g + 0.8) low++;
      if (t.y > w - 0.7) high++;
    }
  }
  say(
    low + high < n * 0.02,
    `at sea, not steered: ${(100 * (1 - (low + high) / n)).toFixed(1)}% of the time clear of the bed and the surface`,
  );
  for (let i = 0; i < 80; i++) {
    const x = 50 + ((i * 0.618) % 1) * 110,
      z = (((i * 0.5698) % 1) - 0.5) * 300;
    if (!wet(x, z)) continue;
    for (const [how, rise, bits] of [
      ['up', 1, 0],
      ['down', -1, 0],
      ['dive', 0, DIVE],
    ]) {
      const t = newborn({ x, z, y: ground(x, z) / 2, state: SWIM }),
        y = t.y;
      let now = i * 2.7;
      for (let k = 0; k < 24; k++) {
        move(t, { x: how === 'dive' ? 0 : 0.5, z: 0, rise, bits }, now);
        now += STEP;
      }
      tries++;
      if ((t.y - y) * (how === 'up' ? 1 : -1) < 1.2) deaf++;
    }
  }
  say(!deaf, `at sea: ${tries - deaf} of ${tries} times it goes up or down when told`);
}
{
  // Knocked over before it has ever taken a step, it must still be somewhere when it gets up.
  const t = newborn({ x: -200, y: ground(-200, 0), z: 0, state: STUN, stun: 0.3 });
  for (let k = 0; k < 30; k++) move(t, { x: 0, z: 0, rise: 0, bits: 0 }, k * STEP);
  say(
    Number.isFinite(t.x + t.y + t.z) && t.state === LAND,
    'knocked over before its first step, it gets up again',
  );
}
process.exit(bad ? 1 : 0);
