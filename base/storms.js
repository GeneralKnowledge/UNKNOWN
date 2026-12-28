// Weather that can be seen: grains, plumes off the crests, turning columns, lightning.
// These draw what they are told. When and where is up to the game.
import * as THREE from 'base/vendor/three.module.min.js';
import * as SH from './glsl.js';
import { TOUCH } from './stage.js';

const quad = p => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};
const add = (stage, mesh, order) => {
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  stage.scene.add(mesh);
  return mesh;
};
const inst = (n, k = 4) => {
  const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k);
  a.setUsage(THREE.DynamicDrawUsage);
  return a;
};

export class Grains {
  constructor(stage, n = TOUCH ? 1300 : 2400) {
    const g = quad([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
    g.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map(Math.random), 4));
    g.instanceCount = n;
    this.amount = { value: 0 };
    this.drift = { value: new THREE.Vector2() };
    this.mesh = add(
      stage,
      new THREE.Mesh(
        g,
        stage.mat(
          SH.dustV,
          SH.dustF,
          { uDust: this.amount, uDrift: this.drift },
          { transparent: true, depthWrite: false, side: THREE.DoubleSide },
        ),
      ),
      10,
    );
  }
  update(dt, wind, gust, storm) {
    const v = dt * (2 + 11 * gust);
    this.drift.value.x += wind[0] * v;
    this.drift.value.y += wind[1] * v;
    this.amount.value = 0.12 + 0.95 * gust * gust + storm;
  }
}

// Sand smoking off the tops of dunes and running low over the flats.
export class Plumes {
  constructor(stage, wind, n = TOUCH ? 90 : 150) {
    this.stage = stage;
    this.wind = wind;
    this.n = n;
    this.p = Array.from({ length: n }, () => ({ age: 9, life: 1 }));
    const g = quad([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
    this.at = inst(n);
    this.how = inst(n);
    g.setAttribute('aAt', this.at);
    g.setAttribute('aHow', this.how);
    this.from = { value: new THREE.Vector3() };
    this.g = g;
    this.mesh = add(
      stage,
      new THREE.Mesh(
        g,
        stage.mat(
          SH.plumeV,
          SH.plumeF,
          { uFrom: this.from },
          { transparent: true, depthWrite: false, side: THREE.DoubleSide },
        ),
      ),
      9,
    );
    this.next = 0;
  }
  // A curtain of sand coming off something high up.
  fall(x, y, z, size = 5) {
    const q = this.p.find(e => e.age >= e.life);
    if (q)
      Object.assign(q, {
        x,
        y,
        z,
        size: size * (0.7 + 0.6 * Math.random()),
        h: size * 1.3,
        v: 1.2,
        up: -9 - 4 * Math.random(),
        life: 2.4 + Math.random(),
        power: 0.9,
        crest: true,
        age: 0,
        seed: Math.random(),
      });
  }
  update(dt, gust, storm) {
    const { stage, wind: W, p } = this,
      { x: ex, y: ey, z: ez, yaw } = stage.eye,
      h = (x, z) => stage.sample(x, z, stage.clip.lv[0].T),
      blow = Math.max(0, gust - 0.16) / 0.84;
    this.next += dt * blow * 85;
    for (let tries = 0; this.next > 1 && tries < 7; tries++) {
      this.next -= 0.34;
      const a = yaw + (Math.random() - 0.5) * 2.6,
        d = 9 + 190 * Math.random() ** 1.7;
      let x = ex - Math.sin(a) * d,
        z = ez - Math.cos(a) * d,
        y = h(x, z),
        best = 0;
      for (let k = -2; k <= 2; k++) {
        const u = x + W[0] * k * 5,
          v = z + W[1] * k * 5,
          y0 = h(u, v),
          drop = y0 - h(u + W[0] * 6, v + W[1] * 6);
        if (drop > best) {
          best = drop;
          if (drop > 1.7) {
            x = u;
            z = v;
            y = y0;
          }
        }
      }
      const crest = best > 1.7;
      if (!crest && Math.random() > 0.3 + storm) continue;
      const q = p.find(e => e.age >= e.life);
      if (!q) {
        this.next = 0;
        break;
      }
      this.next -= 0.66;
      const far = 1 + d / 130;
      Object.assign(
        q,
        crest
          ? {
              x: x - W[0] * 2,
              y: y + 0.6,
              z: z - W[1] * 2,
              size: (5 + 6 * Math.random()) * far,
              h: (0.9 + 1.5 * Math.random() * (0.4 + blow)) * far,
              v: 6 + 9 * gust,
              up: 0.5,
              life: 2.2 + 2 * Math.random(),
              power: 0.5 + 0.7 * blow,
              crest,
            }
          : {
              x,
              y: y + 0.25,
              z,
              size: 9 + 10 * Math.random(),
              h: 0.55 + 0.9 * blow + 4 * storm,
              v: 7 + 10 * gust,
              up: 0.05,
              life: 2 + 2 * Math.random(),
              power: 0.22 + 0.4 * blow,
              crest,
            },
      );
      q.age = 0;
      q.seed = Math.random();
    }
    let n = 0;
    const A = this.at.array,
      H = this.how.array;
    for (const q of p) {
      if ((q.age += dt) >= q.life) continue;
      q.x += W[0] * q.v * dt;
      q.z += W[1] * q.v * dt;
      q.size += dt * 3.2;
      q.h += dt * 0.7;
      const g = h(q.x, q.z);
      if (q.crest) q.y += q.up * dt - Math.max(0, q.y - g - 1.5) * 0.35 * dt;
      else q.y = g + q.h * 0.55;
      A.set([q.x - ex, q.y - ey, q.z - ez, q.size], n * 4);
      H.set([q.age / q.life, q.seed, q.h, q.power], n * 4);
      n++;
    }
    this.at.needsUpdate = this.how.needsUpdate = true;
    this.g.instanceCount = n;
    this.mesh.visible = n > 0;
  }
}

const column = (stage, r, h, u) => {
  const g = new THREE.CylinderGeometry(r * 11.6, r * 4.4, h, 20, 6, false);
  g.translate(0, h / 2 - 2, 0);
  return new THREE.Mesh(g, stage.mat(SH.twistV, SH.twistF, u, { transparent: true, depthWrite: false }));
};
export class Twister {
  static rehearse(stage) {
    stage.rehearse(
      column(stage, 1, 1, {
        uFoot: { value: new THREE.Vector3() },
        uTw: { value: new THREE.Vector4(1, 1, 0, 0) },
      }),
    );
  }
  constructor(stage, r, h) {
    this.stage = stage;
    this.r = r;
    this.h = h;
    this.x = this.z = this.y = 0;
    this.power = 0;
    this.foot = { value: new THREE.Vector3() };
    this.tw = { value: new THREE.Vector4(r, h, 0, Math.random() * 9) };
    this.mesh = add(stage, column(stage, r, h, { uFoot: this.foot, uTw: this.tw }), 8);
  }
  update(dt) {
    const { eye, clip } = this.stage,
      g = this.stage.sample(this.x, this.z, clip.lv[0].T);
    this.y += (g - this.y) * (this.y ? Math.min(1, dt * 1.5) : 1);
    this.foot.value.set(this.x - eye.x, this.y - eye.y, this.z - eye.z);
    this.mesh.position.copy(this.foot.value);
    this.tw.value.z = this.power;
    this.mesh.visible = this.power > 0.01;
  }
  distance() {
    return Math.hypot(this.x - this.stage.eye.x, this.z - this.stage.eye.z);
  }
  end() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

const boltMat = () =>
  new THREE.ShaderMaterial({
    vertexShader: SH.boltV,
    fragmentShader: SH.boltF,
    uniforms: { uB: { value: 1 } },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
export class Lightning {
  constructor(stage) {
    this.stage = stage;
    const g = quad([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    g.instanceCount = 1;
    for (const k of ['aU', 'aB']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(4), 1));
    stage.rehearse(new THREE.Mesh(g, boltMat()));
    this.bolts = [];
    this.glow = 0;
  }
  // Strikes a point on the ground. Returns how far away it was, for the thunder.
  strike(x, z, top = 0) {
    const { stage } = this,
      { eye } = stage,
      y = stage.sample(x, z, stage.clip.lv[0].T),
      d = Math.hypot(x - eye.x, z - eye.z),
      up = top || Math.max(900, d * 1.1);
    return this.bolt(
      [x + (Math.random() - 0.5) * 380, y + up, z + (Math.random() - 0.5) * 380],
      [x, y - 0.5, z],
      { power: 1.15 / (1 + d / 700) },
    );
  }
  // From one place to another. power: how much light it throws on the land; detail: how finely it is broken (each one more doubles it);
  // branch: how long its side branches are; soft: it lights up once and fades, where an ordinary one flickers. For any that come often.
  bolt(from, [x, y, z], { power = 1, width = 1, detail = 6, branch = 1, rough = 0.42, soft = false } = {}) {
    const { stage } = this,
      { eye } = stage,
      d = Math.hypot(x - eye.x, z - eye.z),
      P = [],
      U = [],
      B = [],
      a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      s = new THREE.Vector3(),
      v = new THREE.Vector3();
    const path = (p, q, rough, w, br, depth) => {
      let L = [p, q];
      for (let i = 0; i < detail - depth; i++) {
        const M = [L[0]];
        for (let k = 1; k < L.length; k++) {
          const m = L[k - 1].clone().lerp(L[k], 0.4 + 0.2 * Math.random()),
            l = L[k].distanceTo(L[k - 1]) * rough;
          m.x += (Math.random() - 0.5) * l;
          m.y += (Math.random() - 0.5) * l * 0.4;
          m.z += (Math.random() - 0.5) * l;
          M.push(m, L[k]);
        }
        L = M;
      }
      for (let k = 1; k < L.length; k++) {
        a.copy(L[k - 1]);
        b.copy(L[k]);
        v.copy(a);
        s.subVectors(b, a).cross(v).normalize();
        const f = br * (1 - 0.6 * (depth ? k / L.length : 0)),
          w0 = w * (0.4 + a.length() * 0.0052),
          w1 = w * (0.4 + b.length() * 0.0052);
        const c = [
          a.clone().addScaledVector(s, -w0),
          a.clone().addScaledVector(s, w0),
          b.clone().addScaledVector(s, w1),
          b.clone().addScaledVector(s, -w1),
        ];
        for (const i of [0, 1, 2, 0, 2, 3]) {
          P.push(c[i].x, c[i].y, c[i].z);
          U.push(i === 0 || i === 3 ? -1 : 1);
          B.push(f);
        }
        if (depth < 2 && Math.random() < 0.085) {
          const l = (branch * (120 + 260 * Math.random())) / (1 + depth),
            e = b
              .clone()
              .add(
                new THREE.Vector3(
                  (Math.random() - 0.5) * 1.6,
                  -0.55 - 0.4 * Math.random(),
                  (Math.random() - 0.5) * 1.6,
                ).multiplyScalar(l),
              );
          path(b.clone(), e, 0.5, w * 0.6, f * 0.5, depth + 1);
        }
      }
    };
    path(
      new THREE.Vector3(from[0] - eye.x, from[1] - eye.y, from[2] - eye.z),
      new THREE.Vector3(x - eye.x, y - eye.y, z - eye.z),
      rough,
      width,
      1,
      0,
    );
    const g = new THREE.BufferGeometry(),
      f = (d0, k) => new THREE.BufferAttribute(new Float32Array(d0), k);
    g.setAttribute('position', f(P, 3));
    g.setAttribute('aU', f(U, 1));
    g.setAttribute('aB', f(B, 1));
    const m = new THREE.Mesh(g, boltMat());
    add(stage, m, 11);
    this.bolts.push({ m, soft, t: 0, x: eye.x, y: eye.y, z: eye.z });
    const F = stage.U.uFlash.value;
    F.set(x - eye.x, 260, z - eye.z, 0);
    const l = Math.hypot(F.x, F.y, F.z);
    F.x /= l;
    F.y /= l;
    F.z /= l;
    this.power = power;
    return d;
  }
  update(dt) {
    const { eye, U } = this.stage;
    let f = 0;
    for (const b of [...this.bolts]) {
      b.t += dt;
      const k = b.soft
        ? Math.min(1, b.t * 40) * Math.max(0, 1 - b.t / 0.45) ** 1.6
        : b.t < 0.07
          ? 1
          : b.t < 0.12
            ? 0.15
            : b.t < 0.2
              ? 0.9
              : Math.max(0, 0.9 - (b.t - 0.2) * 3.2);
      b.m.material.uniforms.uB.value = k;
      b.m.position.set(b.x - eye.x, b.y - eye.y, b.z - eye.z);
      f = Math.max(f, k);
      if (b.t > 0.5) {
        b.m.removeFromParent();
        b.m.geometry.dispose();
        b.m.material.dispose();
        this.bolts.splice(this.bolts.indexOf(b), 1);
      }
    }
    U.uFlash.value.w = f * (this.power ?? 0);
  }
}

// Shooting stars, now and then on a clear night. Most are faint; one in six is not.
export class Meteors {
  constructor(stage) {
    this.stage = stage;
    this.next = 14;
    this.age = 1;
    const v = () => ({ value: new THREE.Vector3(0, 1, 0) });
    this.u = { uA: v(), uB: v(), uAge: { value: 1 }, uPx: { value: 0.003 }, uGlow: { value: 1 } };
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0]),
        3,
      ),
    );
    g.setIndex([0, 1, 5, 0, 5, 4, 4, 5, 2, 4, 2, 3]);
    this.mesh = add(
      stage,
      new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          vertexShader: SH.meteorV,
          fragmentShader: SH.meteorF,
          uniforms: this.u,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      ),
      7,
    );
  }
  fall(yaw = Math.random() * 6.28) {
    const a = yaw + (Math.random() - 0.5) * 1.5,
      h = 0.45 + 0.5 * Math.random(),
      way = Math.random() < 0.5 ? -1 : 1,
      l = 0.22 + 0.4 * Math.random(),
      at = (o, a, h) => o.value.set(-Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h));
    at(this.u.uA, a, h);
    at(this.u.uB, a + way * l, h - l * (0.3 + 0.5 * Math.random()));
    const big = Math.random() < 0.17;
    this.u.uGlow.value = big ? 1.6 : 0.35 + 0.5 * Math.random();
    this.u.uPx.value = big ? 0.0042 : 0.0024;
    this.span = big ? 1.3 : 0.55 + 0.4 * Math.random();
    this.age = 0;
  }
  update(dt, clear) {
    if (clear > 0.6 && (this.next -= dt) < 0) {
      this.next = 12 + 45 * Math.random();
      this.fall(this.stage.eye.yaw + (Math.random() - 0.5) * 2.4);
    }
    this.age = Math.min(1, this.age + dt / (this.span ?? 1));
    this.u.uAge.value = this.age;
    this.mesh.visible = this.age < 1 && clear > 0.3;
  }
}
