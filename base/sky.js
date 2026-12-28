// Air, sun, moon and stars. The colour of the sky is worked out from how light
// scatters in air and dust, then kept in a small table that the sky, the haze and
// the shaded sides of things all read from.
import * as THREE from 'base/vendor/three.module.min.js';
import { rng, smooth } from 'base/random.js';

const RG = 6360,
  RT = 6440,
  HR = 8,
  HM = 1.4; // kilometres
const BR = [5.8e-3, 13.5e-3, 33.1e-3],
  BO = [0.65e-3, 1.88e-3, 0.085e-3];
const DUST = [0.95, 0.86, 0.7]; // dust takes the blue out of light
const W = 40,
  H = 40,
  TW = 64,
  TH = 24;

const B4 = new Uint16Array(W * H * 4); // the table being worked out
const trans = new Float32Array(TW * TH * 3);
function makeTrans(bm) {
  for (let j = 0; j < TH; j++)
    for (let i = 0; i < TW; i++) {
      const h = (j / (TH - 1)) ** 2 * (RT - RG),
        mu = -0.25 + 1.25 * (i / (TW - 1)),
        r = RG + h;
      const len = -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + RT * RT));
      let a = 0,
        b = 0,
        c = 0;
      const n = 40,
        ds = len / n;
      let hit = false;
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) * ds,
          y = Math.sqrt(r * r + t * t + 2 * r * mu * t) - RG;
        if (y < -12) hit = true;
        const yy = Math.max(0, y);
        a += Math.exp(-yy / HR) * ds;
        b += Math.exp(-yy / HM) * ds;
        c += Math.max(0, 1 - Math.abs(yy - 25) / 15) * ds;
      }
      for (let q = 0; q < 3; q++)
        trans[(j * TW + i) * 3 + q] = hit
          ? 0
          : Math.exp(-(BR[q] * a + bm * (1.6 - 0.6 * DUST[q]) * 1.1 * b + BO[q] * c));
    }
}
function T(h, mu, o) {
  const x = Math.min(TW - 1.001, Math.max(0, ((mu + 0.25) / 1.25) * (TW - 1))),
    y = Math.min(TH - 1.001, Math.sqrt(Math.max(0, h) / (RT - RG)) * (TH - 1));
  const i = x | 0,
    j = y | 0,
    u = x - i,
    v = y - j,
    k = (j * TW + i) * 3,
    d = TW * 3;
  for (let q = 0; q < 3; q++)
    o[q] =
      (trans[k + q] * (1 - u) + trans[k + 3 + q] * u) * (1 - v) +
      (trans[k + d + q] * (1 - u) + trans[k + d + 3 + q] * u) * v;
  return o;
}

export class Sky {
  constructor(haze = 0.024) {
    // haze: how much dust the air carries
    this.bm = haze;
    makeTrans(this.bm);
    this.data = new Uint16Array(W * H * 4).fill(0);
    this.tex = new THREE.DataTexture(this.data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
    this.lin = new Float32Array(W * H * 3);
    this.sun = new THREE.Vector3();
    this.moon = new THREE.Vector3();
    this.light = new THREE.Vector3();
    this.lightCol = new THREE.Color();
    this.ambUp = new THREE.Color();
    this.ambSide = new THREE.Color();
    this.sunDisc = new THREE.Color();
    this.moonBright = 1;
    this.last = 9;
    this.exposure = 1;
    this.night = 0;
  }
  // Other air: over woods there is less dust than over sand. The sky follows within a second or two.
  air(haze) {
    if (Math.abs(haze - this.bm) < 0.0012) return;
    this.bm = haze;
    makeTrans(haze);
    this.last = 9;
  }
  // Where the sun and moon stand. The sun rises over +x and sets, exactly, over -x.
  place(time) {
    const f = time - Math.floor(time);
    // Two thirds of the day is light.
    const a = f < 0.64 ? (f / 0.64) * Math.PI : Math.PI + ((f - 0.64) / 0.36) * Math.PI;
    const tilt = 0.38;
    this.sun.set(Math.cos(a), Math.sin(a) * Math.cos(tilt), Math.sin(a) * Math.sin(tilt)).normalize();
    const b = a + Math.PI + 0.35 - (time * Math.PI) / 4; // later every night, and from full to new and back in eight days
    const m = this.moon
      .set(Math.cos(b), Math.sin(b) * Math.cos(0.6), -Math.sin(b) * Math.sin(0.6))
      .normalize();
    this.moonBright = 0.06 + 0.94 * Math.pow(0.5 - 0.5 * m.dot(this.sun), 1.5);
  }
  update(time, force) {
    this.place(time);
    const sy = this.sun.y,
      t = [0, 0, 0];
    const day = smooth(-0.03, 0.02, sy);
    T(0.05, Math.max(sy, -0.02), t);
    const I = 21;
    this.sunDisc.setRGB(t[0], t[1], t[2]).multiplyScalar(day);
    this.night = 1 - smooth(-0.22, -0.02, sy);
    const mk = this.night * smooth(-0.02, 0.12, this.moon.y) * this.moonBright;
    if (day > 0.001) {
      this.light.copy(this.sun);
      if (this.light.y < 0.012) {
        this.light.y = 0.012;
        this.light.normalize();
      }
      this.lightCol.setRGB(t[0], t[1], t[2]).multiplyScalar(I * day);
    } else {
      this.light.copy(this.moon);
      if (this.light.y < 0.03) {
        this.light.y = 0.03;
        this.light.normalize();
      }
      this.lightCol.setRGB(0.046, 0.068, 0.108).multiplyScalar(mk * 4.4);
    }
    // The table takes several milliseconds, so it is worked out a few rows a frame, more when time runs fast.
    const lag = Math.abs(this.last - time);
    if (force) {
      this.last = time;
      this.job = this.begin(I);
      this.rows(H);
    } else if (this.job) this.rows(Math.min(H, Math.ceil(Math.abs(this.job.time - time) / 0.0002) + 1));
    else if (lag > 0.0004) {
      this.last = time;
      this.job = this.begin(I);
      this.rows(Math.min(H, Math.ceil(lag / 0.0002)));
    }
    // eyes adapting
    const lum =
      0.35 *
        (this.lightCol.r * 0.3 + this.lightCol.g * 0.6 + this.lightCol.b * 0.1) *
        Math.max(0.12, this.light.y) +
      (this.ambUp.r * 0.3 + this.ambUp.g * 0.6 + this.ambUp.b * 0.1);
    this.targetExposure = Math.min(7, (0.52 * (1 + 0.8 * this.night)) / Math.pow(lum + 0.004, 0.66));
  }
  begin(I) {
    return {
      I,
      time: this.last,
      sy: this.sun.y,
      moonY: this.moon.y,
      night: this.night,
      moonBright: this.moonBright,
      j: 0,
      up: [0, 0, 0],
      side: [0, 0, 0],
      wu: 0,
      ws: 0,
    };
  }
  rows(count) {
    const job = this.job,
      { I, sy, moonY, night, moonBright, up, side } = job,
      end = Math.min(H, job.j + count);
    let { wu, ws } = job;
    const sxz = Math.sqrt(Math.max(0, 1 - sy * sy)),
      t = [0, 0, 0],
      v = [0, 0, 0];
    const g = 0.74,
      bm = this.bm;
    for (let j = job.j; j < end; j++) {
      const e = ((j / (H - 1)) ** 2 * Math.PI) / 2,
        mu = Math.sin(e),
        ce = Math.cos(e);
      const r = RG + 0.05,
        len = -r * mu + Math.sqrt(r * r * (mu * mu - 1) + RT * RT);
      for (let i = 0; i < W; i++) {
        const az = (i / (W - 1)) ** 1.5 * Math.PI,
          c = mu * sy + ce * sxz * Math.cos(az);
        const pr = 0.0597 * (1 + c * c),
          pm = (0.1194 * (1 - g * g) * (1 + c * c)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * c, 1.5));
        let A = 0,
          B = 0,
          C = 0,
          R = 0,
          G = 0,
          L = 0,
          p = 0;
        const n = 18;
        for (let k = 0; k < n; k++) {
          const q = len * ((k + 1) / n) ** 2,
            ds = q - p,
            m = p + ds * 0.5;
          p = q;
          const rr = Math.sqrt(r * r + m * m + 2 * r * mu * m),
            h = rr - RG,
            ms = (r * sy + m * c) / rr;
          const dR = Math.exp(-h / HR),
            dM = Math.exp(-h / HM) * bm,
            dO = Math.max(0, 1 - Math.abs(h - 25) / 15);
          T(h, ms, t);
          // light that has bounced more than once, roughly
          const more = 0.055 * smooth(-0.16, 0.25, ms + h * 0.002);
          for (let w = 0; w < 3; w++) {
            const sr = BR[w] * dR,
              sm = dM * DUST[w],
              ex = sr + dM * 1.1 + BO[w] * dO;
            const od = w === 0 ? A : w === 1 ? B : C,
              tr = Math.exp(-od - ex * ds * 0.5);
            v[w] =
              tr *
              ds *
              (t[w] * (sr * pr + sm * pm) + more * (sr + sm) * (w === 2 ? 1.1 : w === 1 ? 1 : 0.95));
            if (w === 0) A += ex * ds;
            else if (w === 1) B += ex * ds;
            else C += ex * ds;
          }
          R += v[0];
          G += v[1];
          L += v[2];
        }
        // starlight and airglow: never quite black
        const ng = 0.001 + 0.0016 * (1 - mu);
        R = R * I + ng * 0.3;
        G = G * I + ng * 0.55;
        L = L * I + ng * 1.5;
        const mk = night * moonBright * smooth(-0.05, 0.3, moonY) * 0.006;
        R += mk * 0.26;
        G += mk * 0.52;
        L += mk * 1.25;
        const k = j * W + i,
          hf = THREE.DataUtils.toHalfFloat;
        B4[k * 4] = hf(R);
        B4[k * 4 + 1] = hf(G);
        B4[k * 4 + 2] = hf(L);
        B4[k * 4 + 3] = hf(1);
        const da = (i + 0.5) ** 0.5 * ce * (j + 0.5);
        const a = da * mu;
        up[0] += R * a;
        up[1] += G * a;
        up[2] += L * a;
        wu += a;
        const b = da * ce * ce;
        side[0] += R * b;
        side[1] += G * b;
        side[2] += L * b;
        ws += b;
      }
    }
    job.j = end;
    job.wu = wu;
    job.ws = ws;
    if (end < H) return;
    this.job = null;
    this.data.set(B4);
    const dark = 1 + night * (0.35 + 2.6 * (1 - moonBright * smooth(-0.05, 0.2, moonY))); // eyes open wider when there is no moon
    this.ambUp.setRGB(up[0] / wu, up[1] / wu, up[2] / wu).multiplyScalar(2.6 * dark);
    this.ambSide.setRGB(side[0] / ws, side[1] / ws, side[2] / ws).multiplyScalar(1.7 * dark);
    this.tex.needsUpdate = true;
  }
}

export function makeStars() {
  const r = rng(0.137),
    n = 7000,
    p = new Float32Array(n * 3),
    c = new Float32Array(n * 4);
  const pole = new THREE.Vector3(0.3, 0.55, 0.78).normalize(),
    v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    do {
      v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
    } while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
    v.normalize();
    if (r() < 0.45) {
      v.addScaledVector(pole, -v.dot(pole) * (0.75 + 0.2 * r())).normalize();
    } // thicker along the river of stars
    v.toArray(p, i * 3);
    const m = Math.pow(r(), 5.5),
      w = r();
    c[i * 4] = w < 0.2 ? 1 : 0.82;
    c[i * 4 + 1] = w < 0.2 ? 0.8 : 0.9;
    c[i * 4 + 2] = w < 0.2 ? 0.62 : 1;
    c[i * 4 + 3] = 0.1 + 0.9 * m;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('aC', new THREE.BufferAttribute(c, 4));
  return { geometry: g, pole };
}
