// Birds. Each flock has a place it goes round and a mood: sitting, off in a hurry, wheeling about, coming down.
// Every bird keeps its distance, keeps with the others and keeps its line; the wings beat on the graphics card.
import * as THREE from 'base/vendor/three.module.min.js';
import * as G from './glsl-green.js';

const LOOKS = { white: 0, dark: 1, bright: 2 };
function body() {
  // a bird a metre across the wings, flying towards -z
  const P = [],
    N = [],
    W = [],
    I = [],
    v = (x, y, z, k = 0, s = 0) => {
      P.push(x, y, z);
      const l = Math.hypot(x, y) || 1;
      N.push(x / l, y / l, 0);
      W.push(k, s);
      return P.length / 3 - 1;
    };
  const rings = [
    [-0.3, 0.012],
    [-0.235, 0.035],
    [-0.1, 0.062],
    [0.08, 0.05],
    [0.2, 0.022],
  ].map(([z, r]) =>
    [0, 1, 2, 3].map(i => v(Math.cos(i * 1.5708 + 0.785) * r, Math.sin(i * 1.5708 + 0.785) * r, z)),
  );
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      const a = rings[j][i],
        b = rings[j][(i + 1) % 4],
        c = rings[j + 1][i],
        d = rings[j + 1][(i + 1) % 4];
      I.push(a, b, c, b, d, c);
    }
  const t0 = v(0, 0.01, 0.17),
    t1 = v(-0.07, 0.01, 0.37),
    t2 = v(0.07, 0.01, 0.37);
  I.push(t0, t1, t2);
  for (const s of [-1, 1]) {
    const q = [
      [0.0, -0.11, 0.09],
      [0.24, -0.15, 0.05],
      [0.45, -0.12, 0.05],
      [0.72, -0.05, 0.08],
      [1, 0.07, 0.1],
    ].map(([k, a, b]) => [v(0, 0, a, k, s), v(0, 0, b, k, s)]);
    for (let j = 0; j < 4; j++) I.push(q[j][0], q[j][1], q[j + 1][0], q[j][1], q[j + 1][1], q[j + 1][0]);
  }
  const g = new THREE.InstancedBufferGeometry(),
    f = (d, n) => new THREE.BufferAttribute(new Float32Array(d), n);
  g.setAttribute('position', f(P, 3));
  g.setAttribute('normal', f(N, 3));
  g.setAttribute('aWing', f(W, 2));
  g.setIndex(I);
  return g;
}
const R = (a, b) => a + (b - a) * Math.random();
export class Birds {
  // ground(x, z): height; perches(x, z, r, n): places to sit; call(kind, x, y, z, loud): a sound
  constructor(stage, { max = 160, ground, perches, call = () => {} }) {
    Object.assign(this, {
      stage,
      max,
      ground,
      perches,
      call,
      flocks: [],
      from: { value: new THREE.Vector3() },
      amount: 1,
    });
    const g = (this.g = body()),
      a = n => {
        const q = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n);
        q.setUsage(THREE.DynamicDrawUsage);
        return q;
      };
    this.at = a(4);
    this.how = a(4);
    this.fold = a(2);
    g.setAttribute('aAt', this.at);
    g.setAttribute('aHow', this.how);
    g.setAttribute('aFold', this.fold);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(
      g,
      stage.mat(G.birdV, G.birdF, { uFrom: this.from }, { side: THREE.DoubleSide }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    stage.scene.add(this.mesh);
  }
  // home: { x, z, r } the ground they keep to. high: how far above it they fly. shy: how near someone may come. sits: whether they come down.
  flock({
    n = 14,
    look = 'dark',
    size = 0.5,
    home,
    high = 24,
    shy = 26,
    sits = true,
    speed = 9,
    spread = 1,
  }) {
    const f = {
      look: LOOKS[look],
      kind: look,
      size,
      home,
      high,
      shy,
      sits,
      speed,
      spread,
      mood: sits ? 'sit' : 'fly',
      left: R(20, 60),
      goal: { x: home.x, y: 0, z: home.z },
      turn: R(0, 6),
      birds: [],
    };
    for (let i = 0; i < n; i++)
      f.birds.push({
        x: home.x + R(-9, 9),
        y: this.ground(home.x, home.z) + high * R(0.7, 1.1),
        z: home.z + R(-9, 9),
        vx: R(-1, 1) * speed,
        vy: 0,
        vz: R(-1, 1) * speed,
        beat: R(0, 6),
        fold: 0,
        spot: null,
        wait: 0,
        yaw: 0,
        roll: 0,
        pitch: 0,
        seed: Math.random(),
      });
    if (sits) this.#settle(f, true);
    this.flocks.push(f);
    return f;
  }
  #settle(f, now) {
    const { home } = f,
      a = R(0, 6.28),
      d = f.home.r * Math.sqrt(Math.random()) * 0.8,
      P = this.perches(home.x + Math.cos(a) * d, home.z + Math.sin(a) * d, 34 * f.spread, f.birds.length);
    if (!P.length) {
      f.mood = 'fly';
      f.left = R(12, 30);
      return;
    }
    f.birds.forEach((b, i) => {
      b.spot = P[i % P.length];
      b.spot = { ...b.spot, x: b.spot.x + R(-0.4, 0.4), z: b.spot.z + R(-0.4, 0.4) };
      b.wait = R(0, 3);
      if (now) {
        Object.assign(b, {
          x: b.spot.x,
          y: b.spot.y,
          z: b.spot.z,
          vx: 0,
          vy: 0,
          vz: 0,
          fold: 1,
          yaw: R(0, 6.28),
          down: true,
        });
      } else b.down = false;
    });
    f.mood = now ? 'sit' : 'land';
    f.left = R(25, 90);
  }
  // Up and away from a place.
  #startle(f, p) {
    f.mood = 'fly';
    f.left = R(16, 38);
    this.call('alarm', f.birds[0].x, f.birds[0].y, f.birds[0].z, f);
    f.birds.forEach(b => {
      b.wait = R(0, 0.55) + 0.02 * Math.hypot(b.x - p.x, b.z - p.z);
      b.up = 1.6;
      b.away = [b.x - p.x, b.z - p.z];
      b.spot = null;
    });
    const a = Math.atan2(f.birds[0].x - p.x, f.birds[0].z - p.z),
      h = f.home;
    f.goal = { x: f.birds[0].x + Math.sin(a) * 60, y: 0, z: f.birds[0].z + Math.cos(a) * 60 };
    if (Math.hypot(f.goal.x - h.x, f.goal.z - h.z) > h.r * 1.6) f.goal = { x: h.x, y: 0, z: h.z };
    f.hold = 5;
  }
  // p: whoever they are wary of. busy 0..1: how lively it is out (rain and night keep them down).
  update(dt, p, busy = 1) {
    dt = Math.min(dt, 0.05);
    let k = 0;
    const { eye } = this.stage,
      A = this.at.array,
      H = this.how.array,
      F = this.fold.array,
      from = this.from.value.set(-eye.x, -eye.y, -eye.z),
      v = (this.v ??= new THREE.Sphere());
    const most = Math.round(this.max * this.amount);
    for (const f of this.flocks) {
      const far = Math.hypot(f.home.x - eye.x, f.home.z - eye.z) - f.home.r;
      if (far > 900) continue;
      const B = f.birds;
      f.left -= dt;
      f.hold = (f.hold ?? 0) - dt;
      if (f.mood === 'sit') {
        let near = 1e9;
        for (const b of B) near = Math.min(near, Math.hypot(b.x - p.x, (b.y - p.y) * 0.8, b.z - p.z));
        if (near < f.shy * (0.6 + 0.4 * Math.min(1, (p.v ?? 2) / 4))) this.#startle(f, p);
        else if (f.left < 0 && Math.random() < busy) {
          f.mood = 'fly';
          f.left = R(18, 45);
          B.forEach(b => {
            b.wait = R(0, 2.5);
            b.up = 1;
            b.spot = null;
            b.away = null;
          });
        } else if (Math.random() < dt * 0.12 * busy) {
          const b = B[Math.floor(Math.random() * B.length)];
          this.call('song', b.x, b.y, b.z, f);
        }
      } else if (f.mood === 'fly' && f.left < 0) {
        if (f.sits) this.#settle(f);
        else f.left = 60;
      } else if (f.mood === 'land' && B.every(b => b.down)) f.mood = 'sit';
      if (f.mood === 'fly' && f.hold < 0) {
        f.turn += (dt * f.speed) / (f.home.r * 0.55 + 14);
        const r = f.home.r * (0.55 + 0.3 * Math.sin(f.turn * 0.37));
        f.goal.x = f.home.x + Math.cos(f.turn) * r;
        f.goal.z = f.home.z + Math.sin(f.turn * 0.86) * r;
      }
      f.goal.y = this.ground(f.goal.x, f.goal.z) + f.high * (1 + 0.25 * Math.sin(f.turn * 1.7));
      let cx = 0,
        cy = 0,
        cz = 0,
        ax = 0,
        ay = 0,
        az = 0,
        m = 0;
      for (const b of B)
        if (!b.down) {
          cx += b.x;
          cy += b.y;
          cz += b.z;
          ax += b.vx;
          ay += b.vy;
          az += b.vz;
          m++;
        }
      if (m) {
        cx /= m;
        cy /= m;
        cz /= m;
        ax /= m;
        ay /= m;
        az /= m;
      }
      for (let i = 0; i < B.length; i++) {
        const b = B[i];
        if (b.wait > 0 && (b.fold > 0.5 || f.mood !== 'land')) {
          b.wait -= dt;
        } else if ((f.mood !== 'sit' && !b.down) || f.mood === 'fly') {
          b.down = false;
          b.fold += (0 - b.fold) * Math.min(1, dt * 12);
          let tx,
            ty,
            tz,
            want = f.speed,
            pull = 1.3;
          if (b.spot) {
            const dx = b.spot.x - b.x,
              dy = b.spot.y - b.y,
              dz = b.spot.z - b.z,
              d = Math.hypot(dx, dy, dz);
            want = Math.min(f.speed, 1.2 + d * 0.75);
            pull = d < 14 ? 5 : 1.8;
            tx = (dx / d) * want;
            ty = ((dy + Math.min(3, d * 0.12)) / d) * want;
            tz = (dz / d) * want;
            if (d < 0.35) {
              Object.assign(b, {
                x: b.spot.x,
                y: b.spot.y,
                z: b.spot.z,
                vx: 0,
                vy: 0,
                vz: 0,
                down: true,
                fold: 1,
                roll: 0,
                pitch: 0,
              });
            }
          } else {
            const dx = f.goal.x - b.x,
              dy = f.goal.y - b.y,
              dz = f.goal.z - b.z,
              d = Math.hypot(dx, dy, dz) || 1;
            tx = (dx / d) * want;
            ty = (dy / d) * want;
            tz = (dz / d) * want;
            tx += (cx - b.x) * 0.22 + (ax - b.vx) * 0.7;
            ty += (cy - b.y) * 0.18 + (ay - b.vy) * 0.5;
            tz += (cz - b.z) * 0.22 + (az - b.vz) * 0.7;
            for (let j = 0; j < B.length; j++)
              if (j !== i) {
                const o = B[j],
                  X = b.x - o.x,
                  Y = b.y - o.y,
                  Z = b.z - o.z,
                  q = X * X + Y * Y + Z * Z,
                  s = 2.2 * f.size + 1.1 * f.spread;
                if (q < s * s * 4 && q > 1e-4) {
                  const w = 5 / (q / (s * s) + 0.15);
                  const l = Math.sqrt(q);
                  tx += (X / l) * w;
                  ty += (Y / l) * w * 0.7;
                  tz += (Z / l) * w;
                }
              }
            if (b.up > 0) {
              b.up -= dt;
              ty += 7;
              if (b.away) {
                const l = Math.hypot(...b.away) || 1;
                tx += (b.away[0] / l) * 8;
                tz += (b.away[1] / l) * 8;
              }
            }
            tx += Math.sin(f.turn * 5 + b.seed * 40) * 1.4;
            tz += Math.cos(f.turn * 4.3 + b.seed * 50) * 1.4;
          }
          if (!b.down) {
            const e = 1 - Math.exp(-dt * pull),
              vx = b.vx,
              vz = b.vz;
            b.vx += (tx - b.vx) * e;
            b.vy += (ty - b.vy) * e;
            b.vz += (tz - b.vz) * e;
            const sp = Math.hypot(b.vx, b.vy, b.vz),
              top = f.speed * 1.45;
            if (sp > top) {
              b.vx *= top / sp;
              b.vy *= top / sp;
              b.vz *= top / sp;
            }
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.z += b.vz * dt;
            const g = this.ground(b.x, b.z) + 0.6;
            if (!b.spot && b.y < g) {
              b.y = g;
              b.vy = Math.abs(b.vy);
            }
            b.yaw = Math.atan2(-b.vx, -b.vz);
            const across = (vx * b.vz - vz * b.vx) / (dt * Math.max(4, sp));
            b.roll += (Math.max(-1, Math.min(1, across * 0.16)) - b.roll) * Math.min(1, dt * 5);
            b.pitch = Math.atan2(b.vy, Math.hypot(b.vx, b.vz)) * 0.8;
            const glide = b.vy < 0.3 && !b.spot && f.size > 0.7 && Math.sin(f.turn * 3 + b.seed * 30) > -0.1;
            b.beat +=
              dt *
              (glide ? 0.4 : (b.up > 0 || b.spot ? 21 : 13 + (3 * b.vy) / f.speed) / Math.sqrt(f.size * 1.7));
            if (glide) b.beat += (0.25 - Math.sin(b.beat)) * dt * 2;
          }
        }
        if (k >= most) continue;
        v.center.set(b.x + from.x, b.y + from.y, b.z + from.z);
        v.radius = 2;
        if (!this.stage.frustum.intersectsSphere(v)) continue;
        A.set([b.x, b.y, b.z, f.size * (0.9 + 0.2 * b.seed)], k * 4);
        H.set([b.yaw, b.pitch, b.roll, b.beat], k * 4);
        F.set([b.fold, f.look], k * 2);
        k++;
      }
    }
    this.g.instanceCount = k;
    this.mesh.visible = k > 0;
    this.at.needsUpdate = this.how.needsUpdate = this.fold.needsUpdate = true;
  }
}
