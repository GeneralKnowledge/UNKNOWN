// Leaves and low growth. The pictures of leaves are painted here when a game starts; the small plants are put out by the
// graphics card itself, tile by tile round the eye, so walking costs the processor nothing.
import * as THREE from 'base/vendor/three.module.min.js';
import * as G from './glsl-green.js';
import { rng } from './random.js';

export const BROAD = 0,
  FINE = 1,
  NEEDLE = 2,
  FERN = 3,
  IVY = 4,
  WILLOW = 5;
// Red is how light a leaf is, green how yellow, and the last channel its shape.
function paint(n) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true }),
    all = new Uint8Array(n * n * 4 * 6),
    S = n / 512;
  const col = (l, y) =>
    `rgb(${Math.max(0, Math.min(255, l * 255))},${Math.max(0, Math.min(255, y * 255))},0)`;
  const leaf = (x, y, a, len, w, l, yel, lobes) => {
    g.save();
    g.translate(x * S, y * S);
    g.rotate(a);
    g.scale(S, S);
    const k = g.createLinearGradient(0, -w, 0, w);
    k.addColorStop(0, col(l * 1.12, yel));
    k.addColorStop(0.49, col(l * 0.95, yel));
    k.addColorStop(0.51, col(l * 0.7, yel));
    k.addColorStop(1, col(l * 0.86, yel));
    g.fillStyle = k;
    g.beginPath();
    g.moveTo(0, 0);
    if (lobes) {
      g.bezierCurveTo(-len * 0.12, -w * 1.5, len * 0.42, -w * 1.25, len * 0.45, -w * 0.62);
      g.bezierCurveTo(len * 0.6, -w * 0.7, len * 0.8, -w * 0.4, len, 0);
      g.bezierCurveTo(len * 0.8, w * 0.4, len * 0.6, w * 0.7, len * 0.45, w * 0.62);
      g.bezierCurveTo(len * 0.42, w * 1.25, -len * 0.12, w * 1.5, 0, 0);
    } else {
      g.quadraticCurveTo(len * 0.38, -w * 1.55, len, 0);
      g.quadraticCurveTo(len * 0.38, w * 1.55, 0, 0);
    }
    g.fill();
    g.restore();
  };
  const twig = (x0, y0, x1, y1, w) => {
    g.strokeStyle = col(0.22, 0.45);
    g.lineWidth = w * S;
    g.beginPath();
    g.moveTo(x0 * S, y0 * S);
    g.lineTo(x1 * S, y1 * S);
    g.stroke();
  };
  for (let L = 0; L < 6; L++) {
    g.clearRect(0, 0, n, n);
    const r = rng(0.13 + L * 0.17),
      R = (a, b) => a + (b - a) * r();
    if (L === BROAD || L === FINE || L === IVY) {
      // a round spray, thin at its edge, dark ones first
      const N = [430, 760, 60][L === IVY ? 2 : L],
        ln = [43, 26, 92][L === IVY ? 2 : L],
        P = [];
      for (let i = 0; i < 9; i++) {
        const a = R(0, 6.28);
        twig(256, 256, 256 + Math.cos(a) * 190, 256 + Math.sin(a) * 190, 4);
      }
      for (let i = 0; i < N; i++) {
        const a = R(0, 6.28),
          d = Math.sqrt(r()) * 205;
        P.push([256 + Math.cos(a) * d * R(0.8, 1), 256 + Math.sin(a) * d * R(0.8, 1), a + R(-1.1, 1.1)]);
      }
      P.forEach(([x, y, a], i) =>
        leaf(
          x - Math.cos(a) * ln * 0.5,
          y - Math.sin(a) * ln * 0.5,
          a,
          ln * R(0.75, 1.15),
          ln * (L === FINE ? 0.24 : L === IVY ? 0.36 : 0.25),
          0.22 + (0.62 * i) / N + R(-0.1, 0.12),
          R(0.1, 0.75),
          L === IVY,
        ),
      );
    } else if (L === NEEDLE)
      for (let k = 0; k < 13; k++) {
        const y0 = 40 + k * 34,
          q = k % 2 ? 1 : -1;
        for (const s of [-1, 1]) {
          const len = (1 - Math.abs(k - 5) / 14) * 215;
          twig(256, y0, 256 + s * len, y0 + 62, 4);
          for (let i = 0; i < 44; i++) {
            const t = i / 44,
              x = 256 + s * len * t,
              y = y0 + 62 * t;
            leaf(
              x,
              y,
              (s > 0 ? 0.6 : 2.54) + R(-1.0, 1.0) + q * 0.1,
              R(26, 44) * (1.1 - 0.5 * t),
              3.6,
              R(0.25, 0.85),
              R(0, 0.4),
            );
          }
        }
      }
    else if (L === FERN) {
      twig(256, 512, 256, 14, 7);
      for (let i = 0; i < 26; i++) {
        const t = i / 26,
          y = 496 - t * 470,
          len = 232 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) ** 0.8 + 10;
        for (const s of [-1, 1]) {
          const m = 15;
          for (let k = 0; k < m; k++) {
            const u = (k + 0.5) / m,
              x = 256 + s * len * u,
              yy = y - len * 0.22 * u;
            for (const v of [-1, 1])
              leaf(
                x,
                yy,
                (s > 0 ? 0 : Math.PI) + v * s * 1.15 - s * 0.2,
                (1 - u * 0.75) * 24 + 4,
                4.6,
                0.36 + 0.42 * u + R(-0.08, 0.12) + 0.08 * v,
                R(0.1, 0.5),
              );
          }
          twig(256, y, 256 + s * len, y - len * 0.22, 2.6);
        }
      }
    } else
      for (let k = 0; k < 15; k++) {
        const x0 = 34 + k * 32 + R(-9, 9),
          top = R(0, 60);
        twig(x0, top, x0 + R(-14, 14), R(400, 505), 2.6);
        for (let y = top; y < 490 - R(0, 80); y += 11)
          leaf(x0 + R(-3, 3), y, Math.PI / 2 + R(-0.75, 0.75), R(34, 56), 6, R(0.3, 0.9), R(0.1, 0.8));
      }
    const d = g.getImageData(0, 0, n, n).data,
      o = L * n * n * 4;
    let sr = 0,
      sg = 0,
      m = 0;
    for (let i = 0; i < d.length; i += 4)
      if (d[i + 3] > 200) {
        sr += d[i];
        sg += d[i + 1];
        m++;
      }
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      all[o + i] = a > 20 ? d[i] : sr / m;
      all[o + i + 1] = a > 20 ? d[i + 1] : sg / m;
      all[o + i + 3] = a;
    }
  }
  const t = new THREE.DataArrayTexture(all, n, n, 6);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
// What the Stage needs to know before it is made, for a world with things growing in it.
export const greenery = ({ snow = 900, detail = 512 } = {}) => ({
  tL: { value: paint(detail) },
  uBreeze: { value: new THREE.Vector4(1, 0, 0.5, 0) },
  uTurf: { value: new THREE.Vector4(1700, snow, 0, 0) },
});
export const TURF = { v: null, f: G.turfF };

function geometry(P, N, U, B, I) {
  const g = new THREE.InstancedBufferGeometry(),
    a = (d, k) => new THREE.BufferAttribute(new Float32Array(d), k);
  g.setAttribute('position', a(P, 3));
  g.setAttribute('normal', a(N, 3));
  g.setAttribute('uv', a(U, 2));
  g.setAttribute('aBlade', a(B, 4));
  g.setIndex(I);
  g.instanceCount = 0;
  return g;
}
// Shapes one unit high. n blades of w wide, leaning out by lean, spread over r. head: a flower or an ear on top.
export function blades({
  n = 7,
  w = 0.05,
  lean = 0.45,
  r = 0.5,
  joints = 2,
  seed = 0.3,
  least = 0.55,
  head = 0,
}) {
  const R = rng(seed),
    P = [],
    N = [],
    U = [],
    B = [],
    I = [];
  for (let b = 0; b < n; b++) {
    const a = R() * 6.283,
      d = r * Math.sqrt(R()),
      x = Math.cos(a) * d,
      z = Math.sin(a) * d,
      o = a + (R() - 0.5) * 2,
      h = least + (1 - least) * R(),
      k = lean * (0.4 + R()) * h,
      t = R() * 3.14,
      wx = (Math.cos(t) * w) / 2,
      wz = (Math.sin(t) * w) / 2,
      base = P.length / 3,
      nx = -Math.sin(t),
      nz = Math.cos(t);
    for (let j = 0; j <= joints; j++) {
      const u = j / joints,
        y = h * (u - 0.12 * u * u * lean),
        ox = x + Math.cos(o) * k * u * u,
        oz = z + Math.sin(o) * k * u * u,
        q = head ? 0.7 : 1 - u * 0.85,
        tip = j === joints && !head;
      for (const s of tip ? [0] : [-1, 1]) {
        P.push(ox + s * wx * q, y, oz + s * wz * q);
        N.push(nx + (s * 0.4 * wx) / w, 0.35, nz);
        U.push(s * 0.5 + 0.5, u);
        B.push(u * u * h, u * h, 0, 0);
      }
    }
    for (let j = 0; j < joints; j++) {
      const q = base + j * 2;
      if (j === joints - 1 && !head) I.push(q, q + 1, q + 2);
      else I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
    }
    if (head) {
      const X = x + Math.cos(o) * k,
        Z = z + Math.sin(o) * k,
        m = P.length / 3,
        p = 5;
      P.push(X, h * 1.0, Z);
      N.push(0, 1, 0);
      U.push(0.5, 0.5);
      B.push(h, 1, 0, 2);
      for (let i = 0; i < p * 2; i++) {
        const e = (i / p / 2) * 6.283,
          l = head * (i % 2 ? 0.45 : 1);
        P.push(X + Math.cos(e) * l, h + 0.35 * l, Z + Math.sin(e) * l);
        N.push(Math.cos(e) * 0.4, 1, Math.sin(e) * 0.4);
        U.push(0, 0);
        B.push(h, 1, 0, 1);
      }
      for (let i = 0; i < p * 2; i++) I.push(m, m + 1 + ((i + 1) % (p * 2)), m + 1 + i);
    }
  }
  return geometry(P, N, U, B, I);
}
// Arching fronds round a crown, or a bush of crossed sprays. layer: which picture.
export function fronds({ n = 7, w = 0.42, arch = 1, joints = 4, layer = FERN, seed = 0.2 }) {
  const R = rng(seed),
    P = [],
    N = [],
    U = [],
    B = [],
    I = [];
  for (let b = 0; b < n; b++) {
    const a = ((b + R() * 0.6) / n) * 6.283,
      c = Math.cos(a),
      s = Math.sin(a),
      len = 0.8 + 0.4 * R(),
      up = 0.75 + 0.35 * R(),
      base = P.length / 3;
    for (let j = 0; j <= joints; j++) {
      const u = j / joints,
        d = len * (0.1 * u + 0.95 * u * u * 0.8 + 0.12 * u),
        y = up * (1.75 * u - 1.05 * arch * u * u),
        k = w / 2;
      for (const q of [-1, 1]) {
        P.push(c * d - s * q * k, y - 0.1 * Math.abs(q) * u, s * d + c * q * k);
        N.push(-c * 0.5 * u - s * q * 0.25, 1, -s * 0.5 * u + c * q * 0.25);
        U.push(q * 0.5 + 0.5, u);
        B.push(u * u * 0.6, 0.35 + 0.65 * u, layer, 0);
      }
    }
    for (let j = 0; j < joints; j++) {
      const q = base + j * 2;
      I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
    }
  }
  return geometry(P, N, U, B, I);
}
export function bush({ n = 11, layer = FINE, size = 0.85, seed = 0.4 }) {
  const R = rng(seed),
    P = [],
    N = [],
    U = [],
    B = [],
    I = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.4,
      y = 0.22 + (0.62 * (i + 0.5)) / n,
      rr = 0.55 * Math.sqrt(1 - ((y - 0.35) / 0.75) ** 2),
      c = [Math.cos(a) * rr, y, Math.sin(a) * rr],
      e = new THREE.Euler(R() * 6.28, R() * 6.28, R() * 6.28),
      x = new THREE.Vector3(1, 0, 0).applyEuler(e),
      z = new THREE.Vector3(0, 1, 0).applyEuler(e),
      b = P.length / 3;
    for (const [p, q] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const v = [
        c[0] + ((x.x * p + z.x * q) * size) / 2,
        Math.max(0.02, c[1] + ((x.y * p + z.y * q) * size) / 2),
        c[2] + ((x.z * p + z.z * q) * size) / 2,
      ];
      P.push(...v);
      N.push(v[0], v[1] - 0.1, v[2]);
      U.push(p * 0.5 + 0.5, q * 0.5 + 0.5);
      B.push(0.25 * v[1], 0.25 + 0.75 * Math.min(1, v[1]), layer, 0);
    }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return geometry(P, N, U, B, I);
}

// One kind of plant over all the ground near the eye.
// cell: side of a tile, which should divide 512; per: how many to a tile; reach: [none before, all from, fewer from, none after];
// size: [least, most, width, lift]; grows: a line of shader that sets want (0..1), tall and tint from wood, wet, rock, ny, m, m2, W; petal: one that recolours.
// head, uniforms: anything more that grows wants to know.
export class Cover {
  constructor(
    stage,
    {
      geometry,
      cell,
      per,
      reach,
      size,
      grows,
      petal = '',
      leaves = false,
      tell = 0.45,
      order = 3,
      uniforms = {},
      head = '',
    },
  ) {
    this.stage = stage;
    this.cell = cell;
    this.per = per;
    this.reach = reach;
    this.amount = 1;
    this.max = 512;
    this.data = new Float32Array(this.max * 4);
    this.tex = new THREE.DataTexture(this.data, this.max, 1, THREE.RGBAFormat, THREE.FloatType);
    const u = (this.u = {
      uCell: { value: cell },
      uPer: { value: per },
      uReach: { value: new THREE.Vector4(...reach) },
      uSize: { value: new THREE.Vector4(...size) },
      uTell: { value: tell },
      tTile: { value: this.tex },
      ...uniforms,
    });
    const m = stage.mat(
      (leaves ? G.coverV : G.bladeV).replace('GROWS', grows).replace('void main(){', head + 'void main(){'),
      (leaves ? G.frondF : G.bladeF).replace('PETAL', petal),
      u,
      { side: THREE.DoubleSide, alphaToCoverage: false },
    );
    this.g = geometry;
    this.mesh = new THREE.Mesh(geometry, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    stage.scene.add(this.mesh);
    stage.before.push(() => this.update());
    this.box = new THREE.Box3();
  }
  update() {
    const { stage, cell, data, box } = this,
      { eye, frustum, clip } = stage,
      far = this.reach[3],
      n = Math.ceil(far / cell),
      cx = Math.floor(eye.x / cell),
      cz = Math.floor(eye.z / cell),
      per = Math.max(1, Math.round(this.per * this.amount));
    let k = 0;
    if (this.amount > 0 && !this.quiet && stage.lift < 90)
      for (let j = -n; j <= n; j++)
        for (let i = -n; i <= n; i++) {
          const x = (cx + i) * cell - eye.x,
            z = (cz + j) * cell - eye.z,
            d = Math.hypot(Math.max(x, -x - cell, 0), Math.max(z, -z - cell, 0));
          if (d > far || k >= this.max) continue;
          if (
            Math.hypot(Math.max(Math.abs(x), Math.abs(x + cell)), Math.max(Math.abs(z), Math.abs(z + cell))) <
            this.reach[0]
          )
            continue;
          const y = clip.h((cx + i + 0.5) * cell, (cz + j + 0.5) * cell) - eye.y,
            e = cell * 0.7 + 2;
          box.min.set(x - 1, y - e, z - 1);
          box.max.set(x + cell + 1, y + e, z + cell + 1);
          if (!frustum.intersectsBox(box)) continue;
          data[k * 4] = x;
          data[k * 4 + 1] = z;
          data[k * 4 + 2] = cx + i;
          data[k * 4 + 3] = cz + j;
          k++;
        }
    this.u.uPer.value = per;
    this.g.instanceCount = k * per;
    this.mesh.visible = k > 0;
    this.tex.needsUpdate = true;
  }
}
