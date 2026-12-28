// What is heard: the wind, the water, the leaves and the fire, as loud as they are from here.
import { smooth } from 'base/random.js';
import { sample } from '../map.js';
import { ERG, LAKE } from '../lands.js';

export function hearing(g) {
  const { st, body, sound, weather, skies, air, look, ring, old, folk, inside, cult } = g;
  function hear(dt, playing, deep, room) {
    let river = 0,
      fall = 0,
      leaves = deep || room ? 0 : Math.min(1, 0.35 + 0.65 * look.shade) * skies.now.wind * (1 - air.dry);
    for (const p of folk()) {
      const s = !deep && p.sound();
      if (s) {
        river = Math.max(river, s.river);
        fall = Math.max(fall, s.fall);
        if (room) leaves = s.leaves;
      }
    }
    if (!deep && !room) {
      const d = Math.max(0, Math.hypot(st.x - LAKE.x, st.z - LAKE.z) - LAKE.r);
      river = Math.max(river, 0.35 / (1 + (d / 14) ** 2));
    }
    const o = g.share[ERG] > 0.5 ? old.odd() : 0,
      green = 0.12 + 0.24 * skies.now.wind,
      still = 1 - 0.85 * ring.calm;
    sound.outdoors({ river, fall, leaves, rain: inside() ? 0 : air.rain * (1 + 0.8 * air.wild) });
    sound.burn(st.sword === 2 && !g.flight.on ? 0.8 : 0);
    sound.update({
      gust: Math.max((air.gust * air.dry + green * (1 - air.dry)) * still, 0.8 * ring.roar),
      storm: Math.max(Math.max(air.storm, air.roar * 0.8) * still, 0.55 * ring.roar ** 2),
      inside: look.inside,
      slide: air.dry * body.slide * Math.min(1, Math.hypot(body.vx, body.vz) / 3),
      hum:
        air.dry * body.slide * 0.8 +
        (old.on ? old.hum(g.clock) * g.share[ERG] : 0) +
        0.55 * (inside() ? 0 : ring.calm),
      high: air.dry > 0.5 ? smooth(-6, 10, st.y - sample(st.x + 40, st.z + 40)) : 0.3,
    });
    if (playing && !cult.here && !weather.now && air.storm < 0.1 && ring.dark < 0.3)
      sound.quiet(dt * Math.min(g.rate, 3), o);
  }
  return { hear };
}
