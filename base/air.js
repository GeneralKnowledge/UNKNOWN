// Things between the eye and the land: shafts of sun under trees, pollen and fireflies, rain, and a sky that changes its mind.
import * as THREE from 'base/vendor/three.module.min.js';
import * as G from './glsl-green.js';
import { TOUCH } from './stage.js';
import { hash, smooth } from './random.js';
import { Lightning } from './storms.js';

const add = (stage, m, order) => {
  m.frustumCulled = false;
  m.renderOrder = order;
  stage.scene.add(m);
  return m;
};
export class Shafts {
  // where(x, z): how thick the leaves are overhead, 0..1
  constructor(stage, where, n = 54) {
    this.stage = stage;
    this.where = where;
    this.n = n;
    this.from = { value: new THREE.Vector3() };
    this.power = { value: 1 };
    const g = (this.g = new THREE.InstancedBufferGeometry());
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    this.seed = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    g.setAttribute('aAt', this.at);
    g.setAttribute('aSeed', this.seed);
    this.mesh = add(
      stage,
      new THREE.Mesh(
        g,
        stage.mat(
          G.shaftV,
          G.shaftF,
          { uFrom: this.from, uShaft: this.power },
          {
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneMinusSrcColorFactor,
          },
        ),
      ),
      11,
    );
    stage.before.push(() => this.update());
  }
  update() {
    const { eye } = this.stage,
      C = 13,
      ci = Math.floor(eye.x / C),
      cj = Math.floor(eye.z / C);
    this.mesh.visible = this.power.value > 0.02 && this.g.instanceCount > 0;
    this.from.value.set(-eye.x, -eye.y, -eye.z);
    if (this.ci === ci && this.cj === cj) return;
    this.ci = ci;
    this.cj = cj;
    let k = 0;
    const L = [];
    for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) L.push([Math.hypot(a, b), ci + a, cj + b]);
    L.sort((p, q) => p[0] - q[0]);
    for (const [, i, j] of L) {
      if (k >= this.n) break;
      if (hash(i, j, 610) > 0.62) continue;
      const x = (i + hash(i, j, 611)) * C,
        z = (j + hash(i, j, 612)) * C,
        w = this.where(x, z);
      if (w < 0.16 || w > 0.95) continue;
      this.at.setXYZW(k, x, this.stage.clip.h(x, z) - 0.3, z, 11 + 7 * hash(i, j, 613));
      this.seed.setX(k++, hash(i, j, 614));
    }
    this.g.instanceCount = k;
    this.at.needsUpdate = this.seed.needsUpdate = true;
  }
}
export class Motes {
  // seeds in the sun, and fireflies after it
  constructor(stage, n = TOUCH ? 260 : 420) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aR', new THREE.BufferAttribute(new Float32Array(n * 4).map(Math.random), 4));
    this.n = n;
    this.g = g;
    this.dusk = { value: 0 };
    this.px = { value: 2 };
    this.mesh = add(
      stage,
      new THREE.Points(
        g,
        stage.mat(
          G.moteV,
          G.moteF,
          { uPx: this.px, uDusky: this.dusk },
          { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending },
        ),
      ),
      12,
    );
    this.stage = stage;
  }
  update(rain) {
    const y = this.stage.sky.sun.y;
    this.dusk.value = 1 - smooth(-0.1, 0.02, y);
    this.px.value = this.stage.size.px * 2.2;
    this.mesh.visible = rain < 0.15;
  }
}
export class Rain {
  constructor(stage, n = TOUCH ? 1500 : 2600) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map(Math.random), 4));
    g.instanceCount = n;
    this.power = { value: 0 };
    this.mesh = add(
      stage,
      new THREE.Mesh(
        g,
        stage.mat(
          G.rainV,
          G.rainF,
          { uRain: this.power },
          { transparent: true, depthWrite: false, side: THREE.DoubleSide },
        ),
      ),
      13,
    );
    this.mesh.visible = false;
  }
  update(k) {
    this.power.value = k;
    this.mesh.visible = k > 0.01;
  }
}
// Mild weather: how much cloud there is, whether it rains, how hard it blows. It drifts from one kind to the next by itself.
export const KINDS = {
  storm: { cloud: 1, dull: 0.92, rain: 1, wind: 1.15, mist: 1.1, storm: 1 },
  clear: { cloud: 0.16, dull: 0, rain: 0, wind: 0.35, mist: 0.35 },
  fair: { cloud: 0.46, dull: 0.03, rain: 0, wind: 0.55, mist: 0.45 },
  broken: { cloud: 0.72, dull: 0.22, rain: 0, wind: 0.8, mist: 0.6 },
  rain: { cloud: 0.98, dull: 0.72, rain: 0.85, wind: 0.9, mist: 1.5 },
  misty: { cloud: 0.55, dull: 0.3, rain: 0, wind: 0.2, mist: 2.6 },
};
export class Skies {
  // storms: whether thunderstorms come by themselves, now and then. Give now.storm to Thunder.
  constructor(stage, { high = 1400, storms = false } = {}) {
    this.stage = stage;
    this.storms = storms;
    this.now = { ...KINDS.fair, storm: 0 };
    this.kind = 'fair';
    this.left = 260;
    this.wet = 0;
    this.held = false;
    stage.U.uCover.value.set(0.4, high, Math.random(), Math.random());
    this.rain = new Rain(stage);
    this.quality = 1;
  }
  set(kind, held = true) {
    this.kind = kind;
    this.left = 300;
    this.held = held;
  }
  jump() {
    Object.assign(this.now, { storm: 0 }, KINDS[this.kind]);
    this.wet = this.now.rain > 0.3 ? 1 : 0;
  }
  update(dt, f) {
    // f: the time of day, 0..1 from dawn
    const { stage, now } = this,
      to = KINDS[this.kind],
      k = 1 - Math.exp(-dt / 14),
      U = stage.U;
    if (!this.held && (this.left -= dt) < 0) {
      const r = Math.random();
      this.kind =
        r < 0.22
          ? 'clear'
          : r < 0.6
            ? 'fair'
            : r < 0.8
              ? 'broken'
              : r < 0.9
                ? this.storms && r > 0.84
                  ? 'storm'
                  : 'rain'
                : 'misty';
      this.left = 180 + 260 * Math.random();
    }
    for (const q in now) now[q] += ((to[q] ?? 0) - now[q]) * k;
    this.wet += ((now.rain > 0.3 ? 1 : 0) - this.wet) * (1 - Math.exp(-dt / (now.rain > 0.3 ? 12 : 70)));
    const c = U.uCover.value;
    c.x = now.cloud;
    c.z -= stage.U.uWind.value.x * dt * 0.0011 * (0.5 + now.wind);
    c.w -= stage.U.uWind.value.y * dt * 0.0011 * (0.5 + now.wind);
    stage.overcast = now.dull;
    U.uTurf && (U.uTurf.value.z = this.wet);
    if (U.uBreeze) {
      const b = U.uBreeze.value;
      b.z = now.wind;
      b.w += dt * (2.5 + 5 * now.wind);
      if (b.w > 1e5) b.w -= 1e5;
    }
    const morning = smooth(0.92, 0.99, f) + (1 - smooth(0.05, 0.16, f)) * (f < 0.5 ? 1 : 0),
      evening = smooth(0.55, 0.64, f) * (1 - smooth(0.72, 0.85, f));
    this.mist = now.mist * (0.45 + 1.7 * morning + 0.7 * evening);
    this.rain.update(now.rain > 0.25 ? now.rain : 0);
  }
}
// Lightning and thunder that belong to a rainstorm. The first strikes are far off; now and then one is close.
export class Thunder {
  // tall(x, z): something high near there that lightning would sooner strike, or null. bolts: a Lightning, if the game has one already; then whoever owns it keeps it going.
  constructor(stage, sound, { tall = () => null, bolts } = {}) {
    Object.assign(this, {
      stage,
      sound,
      tall,
      bolts: bolts ?? new Lightning(stage),
      own: !bolts,
      next: 3,
      n: 0,
      rolls: [],
    });
  }
  strike(near) {
    const { eye } = this.stage,
      a = eye.yaw + (Math.random() - 0.5) * (near ? 1.3 : 2.6),
      d = near ? 90 + 110 * Math.random() : 320 + 2400 * Math.random() ** 1.5,
      x = eye.x - Math.sin(a) * d,
      z = eye.z - Math.cos(a) * d,
      t = !near && Math.random() < 0.35 && this.tall(x, z),
      far = this.bolts.strike(t ? t.x : x, t ? t.z : z);
    this.bolts.power *= 1 - 0.55 * this.stage.sky.night; // after dark the eye is wide open
    this.rolls.push({ t: far / 340, d: far });
  }
  // power 0..1: how much of a storm it is. quiet: nothing new begins, as in a pause.
  update(dt, power, quiet) {
    if (power < 0.5) {
      this.next = Math.min(this.next, 4);
      this.n = 0;
    } else if (!quiet && (this.next -= dt) < 0) {
      this.n++;
      this.strike(this.n % 5 === 4);
      this.next = Math.random() < 0.22 ? 0.35 : 3.5 + 8 * Math.random();
    }
    if (this.own) this.bolts.update(dt);
    for (const q of [...this.rolls])
      if ((q.t -= dt) < 0) {
        this.sound.thunder(q.d);
        this.rolls.splice(this.rolls.indexOf(q), 1);
      }
  }
}
