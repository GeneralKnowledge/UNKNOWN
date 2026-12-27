// One sky over all of it: storms where there is sand, rain and mist where there are woods, and at a border a little of each.
import { Weather } from 'base/weather.js';
import { Skies, Shafts, Motes } from 'base/air.js';
import { lerp, smooth, hash } from 'base/random.js';

const wave = (t, s) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return hash(i, s, 60) * (1 - u) + hash(i + 1, s, 60) * u; };
const DUST = [[0.70, 0.45, 0.25], [0.48, 0.55, 0.56]];
export class Air {
  constructor(stage, sound, body, { wind, tall, under }) {
    Object.assign(this, { stage, body, dry: 0, over: 0, storm: 0, gust: 0.3, roar: 0, clear: true }); this.weather = new Weather(stage, sound, body, { wind, tall }); this.weather.next = 200; this.skies = new Skies(stage, { high: 1200 }); this.shafts = new Shafts(stage, under); this.motes = new Motes(stage);
  }
  get held() { return this.weather.held; }
  get rain() { return this.skies.now.rain * (1 - this.dry); }
  get mist() { return this.skies.mist * (1 - this.dry); }
  // share: how much of each land there is about here (lands.js). canopy: how thick the leaves are overhead.
  update(dt, { rate, now, playing, room, share, canopy, level }) {
    const { stage, weather, skies } = this, { U, sky } = stage, dry = this.dry = share[0] + share[1], wet = 1 - dry, f = now - Math.floor(now);
    skies.update(dt * Math.min(rate, 8), f); const dull = stage.overcast, S = stage.dome.material.uniforms; skies.rain.update(this.rain > 0.2 ? this.rain : 0); U.uCover.value.x *= wet; if (U.uCover.value.x < 0.02) U.uCover.value.x = 0; U.uTurf.value.z *= wet;
    if (dry > 0.03) {
      if (weather.now && dry < 0.35) weather.clear(); stage.overcast = this.over; weather.update(dt, rate, now, playing && dry > 0.75, room); this.over = stage.overcast; this.clear = false; this.storm = weather.storm * dry; this.gust = weather.gust; this.roar = weather.roar * dry;
      if (wet > 0) { for (const k of ['uCloud', 'uStormy', 'uStorm', 'uGust']) U[k].value *= dry; U.uWall.value.w *= dry; S.uAur.value *= dry; S.uHalo.value *= dry; stage.eclipse *= dry; weather.grains.mesh.visible &&= dry > 0.4; weather.plumes.mesh.visible &&= dry > 0.4; }
    } else if (!this.clear) { this.clear = true; weather.clear(); this.over = this.storm = this.roar = stage.eclipse = 0; for (const k of ['uCloud', 'uStormy', 'uStorm', 'uGust']) U[k].value = 0; S.uAur.value = S.uHalo.value = 0; stage.stars.material.uniforms.uVeil.value = 0; weather.grains.mesh.visible = weather.plumes.mesh.visible = false; this.body.wind = null; }
    stage.overcast = lerp(dull, this.over, dry);
    // how far one sees, and through what
    const m = Math.min(1, skies.mist * 0.35), L = share[0] * (5200 + 6500 * wave(now * 1.7, 5)) + share[1] * (9500 - 3500 * weather.storm) + share[2] * (15000 - 7000 * m) + share[3] * (5200 - 2600 * m); U.uHaze.value = 1 / L;
    U.uMist.value.set(lerp(0.0014, 0.0010, share[2]) * this.mist, level, 24, 0.10 + 0.22 * (1 - Math.min(1, sky.sun.y * 2.5)));
    U.uFrost.value = dry * share[0] * (smooth(0.86, 0.985, f) + (1 - smooth(0, 0.035, f))) * (now < 1 && f < 0.5 ? 0.3 : 1); U.uHeat.value = dry * smooth(0.12, 0.3, f) * (1 - smooth(0.42, 0.58, f)) * (1 - stage.overcast);
    stage.gain = lerp(lerp(1.9, 1.75, share[2] / (wet || 1)), 1, dry); for (let i = 0; i < 3; i++) stage.dust[i] = lerp(DUST[1][i], DUST[0][i], dry); sky.air(0.024 * dry + 0.007 * share[2] + 0.010 * share[3]);
    this.shafts.power.value = canopy < 0.02 && dry > 0.5 ? 0 : wet * (1 - stage.overcast) * (0.65 + 0.5 * Math.min(1, skies.mist)) * (sky.sun.y > 0.04 ? 1 : 0.15); this.motes.update(this.rain); if (dry > 0.6) this.motes.mesh.visible = false;
  }
}
