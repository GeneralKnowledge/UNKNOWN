// Ground heights kept in ten nested squares around the walker, each twice as wide
// and half as fine as the last. Rows are added at the edges as the walker moves,
// and whole squares are quietly redone as the dunes move.
import * as THREE from 'base/vendor/three.module.min.js';
import { far } from './lanes.js';

export const N = 256,
  LEVELS = 12,
  WALK = 10,
  S0 = 0.25; // on foot ten squares are kept; the two widest, out to 65 km, only for somebody in the air
const M = N - 1,
  half = THREE.DataUtils.toHalfFloat;

export class Clip {
  // sample(x, z, T) returns the height and leaves rock and hue in out.
  constructor(sample, out) {
    this.sample = sample;
    this.out = out;
    this.H = new Float32Array(N * N * LEVELS);
    this.RK = new Float32Array(N * N * LEVELS * 2);
    this.A = new Uint16Array(N * N * LEVELS * 4);
    this.lv = [];
    this.low = 0;
    this.top = WALK;
    this.want = 0; // the squares in use: from low up to, but not including, top
    for (let i = 0; i < LEVELS; i++) this.lv.push({ s: S0 * 2 ** i, cx: null, cz: null, T: 0 });
    const t = (data, fmt, type, f) => {
      const x = new THREE.DataArrayTexture(data, N, N, LEVELS);
      x.format = fmt;
      x.type = type;
      x.minFilter = x.magFilter = f;
      x.wrapS = x.wrapT = THREE.RepeatWrapping;
      x.needsUpdate = true;
      return x;
    };
    this.tH = t(this.H, THREE.RedFormat, THREE.FloatType, THREE.NearestFilter);
    this.tA = t(this.A, THREE.RGBAFormat, THREE.HalfFloatType, THREE.LinearFilter);
    this.job = null;
    this.next = 0;
    this.bH = new Float32Array(N * N);
    this.bR = new Float32Array(N * N * 2);
    this.bA = new Uint16Array(N * N * 4);
  }
  // The height kept nearest to a place, for things that only need it roughly: far quicker than sample().
  h(x, z) {
    let l = Math.max(1, this.low);
    while (
      l < this.top - 1 &&
      Math.max(Math.abs(x / this.lv[l].s - this.lv[l].cx), Math.abs(z / this.lv[l].s - this.lv[l].cz)) > 124
    )
      l++;
    const s = this.lv[l].s;
    return this.H[l * N * N + (Math.round(z / s) & M) * N + (Math.round(x / s) & M)];
  }
  touch(l) {
    for (const t of [this.tH, this.tA]) {
      t.addLayerUpdate(l);
      t.needsUpdate = true;
    }
  }
  row(l, iz, x0, x1, T, H, R, o) {
    const { sample, out } = this,
      s = this.lv[l].s,
      z = iz * s,
      r = (iz & M) * N;
    far.on = s >= 32;
    for (let ix = x0; ix < x1; ix++) {
      const k = r + (ix & M);
      H[o + k] = sample(ix * s, z, T);
      R[(o + k) * 2] = out.rock;
      R[(o + k) * 2 + 1] = out.hue;
    }
    far.on = false;
  }
  slopes(l, x0, x1, z0, z1, H = this.H, A = this.A, RK = this.RK, o = l * N * N) {
    const g = 1 / (2 * this.lv[l].s);
    for (let iz = z0; iz < z1; iz++)
      for (let ix = x0; ix < x1; ix++) {
        const k = o + (iz & M) * N + (ix & M);
        const nx = (H[o + (iz & M) * N + ((ix - 1) & M)] - H[o + (iz & M) * N + ((ix + 1) & M)]) * g;
        const nz = (H[o + ((iz - 1) & M) * N + (ix & M)] - H[o + ((iz + 1) & M) * N + (ix & M)]) * g;
        const q = 1 / Math.sqrt(1 + nx * nx + nz * nz);
        A[k * 4] = half(nx * q);
        A[k * 4 + 1] = half(nz * q);
        A[k * 4 + 2] = half(RK[k * 2]);
        A[k * 4 + 3] = half(RK[k * 2 + 1]);
      }
  }
  fill(l, x0, x1, z0, z1) {
    const o = l * N * N,
      T = this.lv[l].T;
    for (let iz = z0; iz < z1; iz++) this.row(l, iz, x0, x1, T, this.H, this.RK, o);
    this.slopes(l, x0 - 1, x1 + 1, z0 - 1, z1 + 1);
    this.touch(l);
  }
  // The walker has gone on while a square was redone: one more row or column on the side they went to. False once it has caught up.
  // Without this the whole strip would have to be made up in one go when the new square takes over, which can be felt at a run.
  follow(j) {
    const h = N / 2,
      v = this.lv[j.l],
      dx = Math.sign(v.cx - j.cx),
      dz = Math.sign(v.cz - j.cz);
    if (!dx && !dz) return false;
    if (dx) {
      const x = dx > 0 ? j.cx + h : j.cx - h - 1;
      for (let i = 0; i < N; i++) this.row(j.l, j.cz - h + i, x, x + 1, j.T, this.bH, this.bR, 0);
      j.cx += dx;
    }
    if (dz) {
      this.row(j.l, dz > 0 ? j.cz + h : j.cz - h - 1, j.cx - h, j.cx + h, j.T, this.bH, this.bR, 0);
      j.cz += dz;
    }
    return true;
  }
  // How fine the ground has to be for an eye this far above it, and how far out it has to go. now: the finer squares are made at once,
  // and not in the background while somebody comes down.
  span(lift, top = this.top, now = false) {
    this.want = lift > 0 ? Math.max(0, Math.min(LEVELS - 5, Math.floor(Math.log2(lift / 13)))) : 0;
    this.top = top;
    if (now || this.want > this.low) this.low = this.want;
    if (this.job && (this.job.l < this.low - 1 || this.job.l >= top)) this.job = null;
  }
  // The land itself has changed somewhere, such as a floor laid under a new house: every square is made again in the background, the finest
  // first. Making them all at once would stop the picture for most of a second.
  stale() {
    for (const v of this.lv) v.old = true;
  }
  // Everything at once: used when the walker arrives somewhere new.
  reset(l, x, z, T) {
    const v = this.lv[l],
      h = N / 2;
    v.cx = Math.round(x / v.s);
    v.cz = Math.round(z / v.s);
    v.T = T;
    v.old = false;
    this.fill(l, v.cx - h, v.cx + h, v.cz - h, v.cz + h);
    if (this.job?.l === l) this.job = null;
  }
  update(x, z, T, ms) {
    const h = N / 2,
      t0 = performance.now();
    const { low, top } = this;
    if (low) {
      this.lv[0].T = T;
      if (this.job?.l === low - 1)
        Object.assign(this.lv[low - 1], {
          cx: Math.round(x / this.lv[low - 1].s),
          cz: Math.round(z / this.lv[low - 1].s),
        });
    } // a finer square on its way: where it has to catch up to
    for (let l = low; l < top; l++) {
      const v = this.lv[l],
        cx = Math.round(x / v.s),
        cz = Math.round(z / v.s),
        dx = cx - v.cx,
        dz = cz - v.cz;
      if (!dx && !dz) continue;
      if (Math.abs(dx) > 90 || Math.abs(dz) > 90) {
        this.reset(l, x, z, T);
        continue;
      }
      if (dx) {
        const [a, b] = dx > 0 ? [v.cx + h, cx + h] : [cx - h, v.cx - h];
        this.fill(l, a, b, v.cz - h, v.cz + h);
        v.cx = cx;
      }
      if (dz) {
        const [a, b] = dz > 0 ? [v.cz + h, cz + h] : [cz - h, v.cz - h];
        this.fill(l, cx - h, cx + h, a, b);
        v.cz = cz;
      }
    }
    // Redo one square at a time in the background, the most out of date first.
    if (low > this.want && this.job?.l !== low - 1) {
      const v = this.lv[low - 1];
      Object.assign(v, { old: false, cx: Math.round(x / v.s), cz: Math.round(z / v.s) });
      this.job = { l: low - 1, cx: v.cx, cz: v.cz, T, i: 0 };
    }
    if (!this.job) {
      let worst = 1,
        pick = -1;
      for (let l = low; l < top; l++) {
        const q = this.lv[l].old ? 1e9 - l : Math.abs(T - this.lv[l].T) / (0.0016 * 1.7 ** l);
        if (q > worst) {
          worst = q;
          pick = l;
        }
      }
      if (pick >= 0) {
        const v = this.lv[pick];
        v.old = false;
        this.job = { l: pick, cx: v.cx, cz: v.cz, T, i: 0 };
      }
    }
    const j = this.job;
    while (j && this.job && performance.now() - t0 < ms) {
      if (j.i < N) this.row(j.l, j.cz - h + j.i, j.cx - h, j.cx + h, j.T, this.bH, this.bR, 0);
      else if (j.i === N && this.follow(j)) continue;
      else
        this.slopes(
          j.l,
          j.cx - h,
          j.cx + h,
          j.cz - h + j.i - N,
          j.cz - h + j.i - N + 1,
          this.bH,
          this.bA,
          this.bR,
          0,
        );
      if (++j.i === 2 * N) {
        const o = j.l * N * N,
          v = this.lv[j.l];
        this.H.set(this.bH, o);
        this.RK.set(this.bR, o * 2);
        this.A.set(this.bA, o * 4);
        v.cx = j.cx;
        v.cz = j.cz;
        v.T = j.T;
        this.touch(j.l);
        if (j.l < low) this.low = j.l;
        this.job = null;
      }
    }
  }
}
