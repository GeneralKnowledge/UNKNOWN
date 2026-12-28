// Many people at a distance or near by: one shape, posed by the graphics card. A game says each frame who is where and what they do,
// and the crowd sees to steps, turning and sitting down so that nobody jumps from one thing to another.
import * as THREE from 'base/vendor/three.module.min.js';
import * as G from './glsl-folk.js';
import { Mover, PART, PARTS, poses } from './moves.js';
const CLOTH = 0,
  HOSE = 1,
  SKIN = 2,
  BOOT = 3,
  WOOD = 4,
  HAIR = 5,
  IRON = 6,
  wrap = a => a - 6.2831853 * Math.round(a / 6.2831853);

// moved: for a body posed by clips (moves.js), whose limbs bend smoothly and where every point says which two parts carry it.
export function shape(moved = false, far = false) {
  const P = [],
    N = [],
    S = [],
    I = [];
  // Rings [x, y, z, half width, half depth] of n points, closed at both ends if they are small there. lean: which way along the tube is up its rings.
  const tube = (bone, mat, rings, n = 7, flat = false) => {
    if (far) {
      if (bone === 10 || (bone > 11 && bone < 15) || bone === 21) return;
      n = bone === 0 ? 6 : bone === 11 ? 3 : 4;
    }
    if (moved && !far && !flat && bone < 9)
      rings = rings.flatMap((r, i) => {
        const q = rings[i + 1],
          k = q ? Math.min(3, Math.floor(Math.abs(q[1] - r[1]) / 0.075)) : 0;
        return [
          r,
          ...Array.from({ length: k }, (_, j) => r.map((v, c) => v + ((q[c] - v) * (j + 1)) / (k + 1))),
        ];
      });
    const b0 = P.length / 3;
    rings.forEach(([x, y, z, a, b], j) => {
      const p = rings[Math.max(0, j - 1)],
        q = rings[Math.min(rings.length - 1, j + 1)],
        len = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1,
        g = -(q[3] - p[3]) / len;
      for (let i = 0; i <= n; i++) {
        const t = (i / n) * 6.2831853,
          c = Math.cos(t),
          s = Math.sin(t);
        if (flat) {
          P.push(x + c * a, y + s * b, z);
          N.push(c, s, g);
        } else {
          P.push(x + c * a, y, z + s * b);
          N.push(c, g * Math.sign(q[1] - p[1] || 1), s);
        }
        S.push(bone, mat, i / n, y);
      }
    });
    for (let j = 0; j < rings.length - 1; j++)
      for (let i = 0; i < n; i++) {
        const a = b0 + j * (n + 1) + i,
          b = a + 1,
          c = a + n + 1,
          d = c + 1;
        I.push(a, b, c, b, d, c);
      }
  };
  for (const s of [-1, 1]) {
    const o = s < 0 ? 0 : 1,
      x = s * 0.09;
    tube(1 + o, HOSE, [
      [x, 0.95, 0, moved ? 0.055 : 0.085, moved ? 0.06 : 0.09],
      [x, 0.7, 0, moved ? 0.066 : 0.078, moved ? 0.07 : 0.085],
      [x, 0.46, 0, 0.058, 0.062],
    ]);
    tube(3 + o, BOOT, [
      [x, 0.5, 0, 0.056, 0.06],
      [x, 0.34, 0.012, 0.056, 0.064],
      [x, 0.1, 0.01, 0.042, 0.05],
      [x, 0.05, 0.01, 0.045, 0.06],
      [x, 0, 0.0, 0.03, 0.05],
    ]);
    tube(
      3 + o,
      BOOT,
      [
        [x, 0.04, 0.05, 0.04, 0.035],
        [x, 0.045, -0.06, 0.046, 0.04],
        [x, 0.03, -0.15, 0.04, 0.026],
        [x, 0.025, -0.18, 0.01, 0.01],
      ],
      7,
      true,
    );
    tube(5 + o, CLOTH, [
      [s * 0.17, 1.46, 0, 0.03, 0.03],
      [s * 0.2, 1.41, 0, 0.062, 0.066],
      [s * 0.215, 1.27, 0, 0.056, 0.06],
      [s * 0.225, 1.11, 0, 0.05, 0.052],
    ]);
    tube(7 + o, CLOTH, [
      [s * 0.225, 1.15, 0, 0.049, 0.051],
      [s * 0.228, 1.02, 0, 0.044, 0.046],
      [s * 0.23, 0.92, 0, 0.04, 0.042],
    ]);
    tube(
      7 + o,
      SKIN,
      [
        [s * 0.23, 0.93, 0, 0.028, 0.032],
        [s * 0.23, 0.86, 0, 0.024, 0.042],
        [s * 0.23, 0.79, 0, 0.008, 0.014],
      ],
      6,
    );
  }
  tube(
    0,
    CLOTH,
    [
      [0, 0.56, 0, 0.215, 0.195],
      [0, 0.75, 0, 0.185, 0.155],
      [0, 0.98, 0, 0.15, 0.11],
      [0, 1.06, 0, 0.142, 0.104],
      [0, 1.22, 0, 0.168, 0.118],
      [0, 1.38, 0, 0.175, 0.108],
      [0, 1.46, 0, 0.12, 0.085],
      [0, 1.5, 0, 0.058, 0.056],
    ],
    11,
  );
  tube(
    0,
    BOOT,
    [
      [0, 1.0, 0, 0.15, 0.112],
      [0, 1.005, 0, 0.158, 0.119],
      [0, 1.05, 0, 0.152, 0.114],
      [0, 1.055, 0, 0.14, 0.1],
    ],
    11,
  );
  tube(
    9,
    SKIN,
    [
      [0, 1.46, 0, 0.05, 0.05],
      [0, 1.53, -0.005, 0.05, 0.052],
      [0, 1.56, -0.02, 0.062, 0.078],
      [0, 1.64, -0.015, 0.073, 0.092],
      [0, 1.71, -0.005, 0.066, 0.085],
      [0, 1.755, 0, 0.02, 0.03],
    ],
    9,
  );
  tube(
    9,
    HAIR,
    [
      [0, 1.5, 0.045, 0.085, 0.06],
      [0, 1.58, 0.035, 0.09, 0.075],
      [0, 1.66, 0.022, 0.088, 0.088],
      [0, 1.73, 0.012, 0.076, 0.085],
      [0, 1.785, 0.012, 0.02, 0.03],
    ],
    9,
  );
  const pole = (bone, x, z, y0, y1, r) =>
      tube(
        bone,
        WOOD,
        [
          [x, y0, z, r, r],
          [x, y1, z, r, r],
        ],
        5,
      ),
    bar = (bone, mat, x0, x1, y, z0, z1, h) => {
      const b = P.length / 3;
      for (const [f, u, v] of [
        [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ],
        [
          [0, 1, 0],
          [0, 0, 1],
          [1, 0, 0],
        ],
        [
          [0, 0, 1],
          [1, 0, 0],
          [0, 1, 0],
        ],
      ])
        for (const s of [-1, 1]) {
          const k = P.length / 3,
            c = [(x0 + x1) / 2, y, (z0 + z1) / 2],
            e = [(x1 - x0) / 2, h / 2, (z1 - z0) / 2];
          for (const [i, j] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ]) {
            for (let m = 0; m < 3; m++) P.push(c[m] + e[m] * (f[m] * s + u[m] * i + v[m] * j));
            N.push(f[0] * s, f[1] * s, f[2] * s);
            S.push(bone, mat, i, j);
          }
          I.push(...(s > 0 ? [k, k + 1, k + 2, k, k + 2, k + 3] : [k, k + 2, k + 1, k, k + 3, k + 2]));
        }
      void b;
    };
  tube(
    10,
    WOOD,
    [
      [0.23, 0.84, 0.35, 0.016, 0.016],
      [0.23, 0.84, -0.8, 0.016, 0.016],
    ],
    5,
    true,
  );
  bar(10, IRON, 0.215, 0.245, 0.72, -0.84, -0.76, 0.3); // hoe, axe or pick: from where one stands they are much alike
  pole(11, 0.25, -0.03, 0.0, 2.05, 0.014);
  tube(
    11,
    IRON,
    [
      [0.25, 2.0, -0.03, 0.02, 0.012],
      [0.25, 2.1, -0.03, 0.03, 0.01],
      [0.25, 2.26, -0.03, 0.003, 0.003],
    ],
    5,
  );
  tube(
    12,
    WOOD,
    [
      [0, 0.98, 0.2, 0.1, 0.06],
      [0, 1.02, 0.22, 0.17, 0.11],
      [0, 1.32, 0.23, 0.18, 0.13],
      [0, 1.5, 0.21, 0.13, 0.09],
      [0, 1.53, 0.21, 0.02, 0.02],
    ],
    9,
  );
  tube(
    12,
    BOOT,
    [
      [-0.24, 1.48, 0.21, 0.055, 0.055],
      [0.24, 1.48, 0.21, 0.055, 0.055],
    ].map(([x, y, z, a]) => [x, y + 0.05, z, a, 0.05]),
    6,
  );
  tube(
    14,
    IRON,
    [
      [0.23, 0.84, 0.1, 0.022, 0.022],
      [0.23, 0.84, -0.02, 0.022, 0.022],
      [0.23, 0.84, -0.03, 0.1, 0.022],
      [0.23, 0.84, -0.055, 0.1, 0.022],
      [0.23, 0.84, -0.06, 0.008, 0.034],
      [0.23, 0.84, -0.8, 0.007, 0.028],
      [0.23, 0.84, -0.93, 0.002, 0.003],
    ],
    6,
    true,
  );
  tube(
    20,
    IRON,
    [
      [0, 1.6, 0.012, 0.1, 0.118],
      [0, 1.66, 0.008, 0.098, 0.114],
      [0, 1.74, 0.004, 0.08, 0.094],
      [0, 1.8, 0.002, 0.03, 0.036],
      [0, 1.835, 0.002, 0.004, 0.004],
    ],
    9,
  );
  tube(
    20,
    IRON,
    [
      [0, 1.52, 0.06, 0.098, 0.066],
      [0, 1.6, 0.05, 0.1, 0.08],
    ],
    8,
  );
  tube(
    21,
    IRON,
    [
      [0, 1.06, 0, 0.155, 0.118],
      [0, 1.22, 0, 0.18, 0.134],
      [0, 1.36, 0, 0.186, 0.126],
      [0, 1.44, 0, 0.15, 0.1],
    ],
    11,
  );
  for (const s of [-1, 1])
    tube(
      21,
      IRON,
      [
        [s * 0.2, 1.34, 0, 0.082, 0.09],
        [s * 0.2, 1.42, 0, 0.078, 0.084],
        [s * 0.18, 1.475, 0, 0.04, 0.05],
      ],
      7,
    );
  tube(
    13,
    WOOD,
    [
      [0.0, 0.96, -0.3, 0.1, 0.08],
      [0, 1.0, -0.3, 0.16, 0.12],
      [0, 1.14, -0.3, 0.19, 0.15],
      [0, 1.14, -0.3, 0.15, 0.11],
      [0, 1.08, -0.3, 0.02, 0.02],
    ],
    9,
  );
  const g = new THREE.InstancedBufferGeometry(),
    a = (d, k) => new THREE.BufferAttribute(new Float32Array(d), k);
  g.setAttribute('position', a(P, 3));
  g.setAttribute('normal', a(N, 3));
  g.setAttribute('aSkin', a(S, 4));
  g.setIndex(I);
  if (moved) g.setAttribute('aTwo', a(carried(P, S), 3));
  return g;
}
// Which two parts of moves.js carry each point of the shape, and how much the second does.
function carried(P, S) {
  const o = [],
    r = (a, b, x) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
  for (let i = 0; i < S.length / 4; i++) {
    const b = S[i * 4],
      x = P[i * 3],
      y = P[i * 3 + 1],
      z = P[i * 3 + 2],
      R = x > 0 ? 1 : 0;
    let q;
    if (b === 0)
      q =
        y < 0.97
          ? [PART.hips, PART.thighL + R, r(0.97, 0.62, y) * r(0, 0.13, Math.abs(x)) * 0.85]
          : y > 1.36 && Math.abs(x) > 0.1
            ? [PART.chest, PART.armL + R, 0.25]
            : [PART.hips, PART.chest, r(0.98, 1.32, y)];
    else if (b < 5)
      q =
        b > 2 && (z < -0.07 || y < 0.045)
          ? [PART.footL + R, 0, 0]
          : y > 0.6
            ? [PART.thighL + R, PART.hips, r(0.84, 0.95, y) * 0.5]
            : y > 0.25
              ? [PART.thighL + R, PART.shinL + R, r(0.55, 0.4, y)]
              : [PART.shinL + R, PART.footL + R, r(0.13, 0.06, y)];
    else if (b < 9)
      q =
        y > 1.3
          ? [PART.armL + R, PART.chest, r(1.38, 1.47, y) * 0.6]
          : y > 1.0
            ? [PART.armL + R, PART.foreL + R, r(1.2, 1.06, y)]
            : [PART.foreL + R, PART.handL + R, r(0.93, 0.86, y)];
    else if (b === 9) q = [PART.head, PART.chest, S[i * 4 + 1] === SKIN ? r(1.53, 1.47, y) * 0.7 : 0];
    else
      q = [
        b === 20 ? PART.head : b === 21 ? PART.chest : b === 12 || b === 13 ? PART.chest : PART.grip,
        0,
        0,
      ];
    if (b === 21 && Math.abs(x) > 0.15 && y > 1.3) q = [PART.chest, PART.armL + R, 0.4];
    o.push(...q);
  }
  return o;
}
export const GEAR = { none: -1, tool: 0, spear: 1, pack: 2, basket: 3, sword: 4 },
  WEAR = { helmet: 16, plates: 32 };
export class Crowd {
  // uFolk: { value: [colour of each people] }; uFire: { value: Vector4 }, the nearest fire and how strong it is.
  constructor(
    stage,
    { max = 64, uFolk, uFire, uBounce = { value: new THREE.Vector3(0.035, 0.035, 0.035) } },
  ) {
    this.stage = stage;
    this.max = max;
    this.moves = stage.moves;
    this.g = shape(!!this.moves);
    this.from = { value: new THREE.Vector3() };
    this.known = new Map();
    this.n = 0;
    this.tick = 0;
    const at = (this.at = {});
    for (const k of ['aAt', 'aHow', 'aDo', 'aWho']) {
      at[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(
        THREE.DynamicDrawUsage,
      );
      this.g.setAttribute(k, at[k]);
    }
    this.g.instanceCount = 0;
    const u = { uFrom: this.from, uFolk, uFire, uBounce },
      defines = { FOLKS: uFolk.value.length };
    if (this.moves) {
      this.pose = new Float32Array(max * PARTS * 8);
      u.tPose = { value: (this.poses = poses(this.pose, max)) };
      defines.MOVES = 1;
    }
    this.mesh = new THREE.Mesh(this.g, stage.mat(G.crowdV, G.crowdF, u, { side: THREE.DoubleSide, defines }));
    this.shadow = new THREE.Mesh(
      this.g,
      stage.mat(G.crowdShadeV, 'void main(){gl_FragColor=vec4(1.);}', u, {
        side: THREE.DoubleSide,
        defines: this.moves ? { MOVES: 1 } : {},
      }),
    );
    for (const m of [this.mesh, this.shadow]) m.frustumCulled = false;
    this.mesh.renderOrder = 1;
    stage.scene.add(this.mesh);
    stage.shade.add(this.shadow);
    this.base = { x: 0, y: 0, z: 0 };
    stage.before.push(() =>
      this.from.value.set(this.base.x - stage.eye.x, this.base.y - stage.eye.y, this.base.z - stage.eye.z),
    );
  }
  // list: [{ id, x, y, z, yaw, tall, folk, tone, hood, stoop, work, sit, gear, look }]. dt in seconds. Returns nothing; what each is doing now is in `known`.
  show(list, dt) {
    const { eye } = this.stage;
    this.tick++;
    let n = 0;
    this.base = { x: eye.x, y: eye.y, z: eye.z };
    const { aAt: A, aHow: H, aDo: D, aWho: W } = this.at,
      e = k => 1 - Math.exp(-dt * k);
    for (const p of list) {
      if (n >= this.max) break;
      let k = this.known.get(p.id);
      if (!k || Math.hypot(p.x - k.x, p.z - k.z) > 5)
        this.known.set(
          p.id,
          (k = {
            x: p.x,
            z: p.z,
            y: p.y,
            yaw: p.yaw,
            ph: p.id * 1.7,
            go: 0,
            work: p.work,
            sit: p.sit,
            look: 0,
          }),
        );
      k.seen = this.tick;
      const dx = p.x - k.x,
        dz = p.z - k.z,
        moved = Math.hypot(dx, dz),
        v = dt > 0 ? moved / dt : 0,
        tall = p.tall ?? 1;
      k.x = p.x;
      k.z = p.z;
      k.y += (p.y - k.y) * (moved > 0 ? e(12) : 1);
      k.go += (Math.min(this.moves ? 4 : 1.6, v / (1.35 * tall)) - k.go) * e(7);
      k.ph += (moved / (0.68 * tall * (0.55 + 0.45 * Math.max(0.6, k.go)))) * 3.14159 * (v > 0.05 ? 1 : 0);
      k.yaw += wrap(p.yaw - k.yaw) * e(5);
      const still = k.go < 0.25 ? 1 : 0;
      k.work += ((p.down ? 2 : p.work * still) - k.work) * e(p.down ? 9 : 5);
      k.sit += (p.sit * still - k.sit) * e(3);
      k.look += (Math.max(-1.1, Math.min(1.1, p.look ?? 0)) - k.look) * e(4);
      A.setXYZW(n, k.x - eye.x, k.y - eye.y, k.z - eye.z, tall);
      H.setXYZW(n, k.yaw, k.ph, k.go, p.stoop ?? 0);
      D.setXYZW(
        n,
        k.work,
        k.sit,
        (this.moves && k.sit > 0.5 && p.gear !== 4 ? -1 : (p.gear ?? -1)) + (p.wear ?? 0),
        (p.id * 0.618) % 1,
      );
      W.setXYZW(n, p.folk, p.tone ?? 0.5, +(p.hood ?? 0), k.look);
      if (this.moves)
        (k.mover ??= new Mover(p.id)).show(
          this.moves,
          p,
          k.go * 1.35 * tall,
          dt,
          this.stage.U.uTime.value,
          this.pose,
          n * PARTS * 8,
        );
      n++;
    }
    this.n = this.g.instanceCount = n;
    for (const k in this.at) this.at[k].needsUpdate = true;
    if (this.moves) this.poses.needsUpdate = true;
    if (this.tick % 240 === 0)
      for (const [id, k] of this.known) if (k.seen < this.tick - 200) this.known.delete(id);
  }
}

// Hundreds more, further off: the same people drawn with a tenth of the points and posed from a table made beforehand, so that each costs next to nothing.
// uFolk, uFire, uBounce as for the crowd; clips: the names of those there may be.
export class Throng {
  constructor(
    stage,
    moves,
    clips,
    { max = 1000, uFolk, uFire, uBounce = { value: new THREE.Vector3(0.035, 0.035, 0.035) } },
  ) {
    this.stage = stage;
    this.max = max;
    this.moves = moves;
    this.table = moves.table(clips);
    this.g = shape(true, true);
    this.from = { value: new THREE.Vector3() };
    this.n = 0;
    const at = (this.at = {});
    for (const k of ['aAt', 'aHow', 'aDo', 'aWho']) {
      at[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(
        THREE.DynamicDrawUsage,
      );
      this.g.setAttribute(k, at[k]);
    }
    this.g.instanceCount = 0;
    this.mesh = new THREE.Mesh(
      this.g,
      stage.mat(
        G.crowdV,
        G.crowdF,
        { uFrom: this.from, uFolk, uFire, uBounce, tPose: { value: this.table.texture } },
        { side: THREE.DoubleSide, defines: { FOLKS: uFolk.value.length, MOVES: 1, TABLE: 1 } },
      ),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    stage.scene.add(this.mesh);
    this.base = { x: 0, y: 0, z: 0 };
    stage.before.push(() =>
      this.from.value.set(this.base.x - stage.eye.x, this.base.y - stage.eye.y, this.base.z - stage.eye.z),
    );
  }
  begin() {
    const { eye } = this.stage;
    this.n = 0;
    this.base = { x: eye.x, y: eye.y, z: eye.z };
  }
  // One more. clip: what they do; t: how many seconds into it.
  add(x, y, z, yaw, tall, clip, t, folk, tone, hood, gear) {
    const { at, base: b, n } = this;
    if (n >= this.max) return;
    const [first, rows, long] = this.table.at[clip] ?? this.table.at['idle-a'],
      u = t / long;
    at.aAt.setXYZW(n, x - b.x, y - b.y, z - b.z, tall);
    at.aHow.setXYZW(n, yaw, first + Math.floor((u - Math.floor(u)) * rows), 0, 0);
    at.aDo.setXYZW(n, 0, 0, gear, tone);
    at.aWho.setXYZW(n, folk, tone, hood, 0);
    this.n = n + 1;
  }
  end() {
    this.g.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    for (const k in this.at) {
      const a = this.at[k];
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * 4);
      a.needsUpdate = true;
    }
  }
}
