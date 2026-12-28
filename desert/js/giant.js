// The Buried One. From the temple it is a low range of hills. It lies on its back in the sand, one knee
// raised, one arm flung out across a valley, and people once built on it, and chained it.
// Whether it is alive is never settled: what it does, it does at a distance, or while no one is looking.
import * as THREE from 'base/vendor/three.module.min.js';
import { skin, capsule as cap, egg, Footing } from 'base/forms.js';
import { Mason, PALE, DARK, VOID, GREEN, ROCK } from 'base/blocks.js';
import { noise, hash, smooth, lerp } from 'base/random.js';
import * as SH from 'base/glsl.js';
import { worldToLocal } from './world.js';
import { smallMark } from './places.js';

const ELBOW = [-205, 9, 232],
  WRIST = [-150, 4, 350],
  SHOULDER = [-188, 18, 98];
// Its shape, n stirrings in. x runs from head to feet, y 0 is about where the sand lies.
export function bones(n, seed) {
  const r = k => hash(n, k, 90 + Math.round(seed * 100)),
    curl = n ? r(1) : 0.35,
    turn = n ? (r(2) - 0.35) * 0.9 : 0,
    knee = n ? (r(3) - 0.5) * 16 : 0,
    P = [];
  const H = (x, y, z) => {
    const a = x + 262,
      b = y - 30,
      c = Math.cos(turn),
      s = Math.sin(turn);
    return [-262 + a, 30 + b * c - z * s, -6 + b * s + z * c];
  }; // the head rolls about its neck
  P.push(
    egg(H(-292, 32, 0), [43, 38, 32]),
    egg(H(-259, 58, 0), [13, 13, 12]),
    egg(H(-270, 52, 0), [20, 13, 21]),
    egg(H(-289, 73, 0), [7, 11, 6]),
    cap(H(-303, 70, 0), H(-289, 78, 0), 5, 6.5),
    egg(H(-276, 67, 0), [4.5, 6, 9]),
    egg(H(-309, 64, 0), [9, 8, 21]),
    cap([-262, 26, -3], [-200, 14, 0], 21, 30),
  );
  P.push(
    egg([-155, 8, 0], [85, 57, 86]),
    egg([-160, 47, 41], [42, 20, 37]),
    egg([-160, 47, -41], [42, 20, 37]),
    egg([-50, 2, 0], [92, 41, 62]),
    egg([32, 2, 0], [57, 47, 71]),
    cap([-215, 48, -14], [-196, 50, -84], 9, 12),
    cap([-215, 48, 14], [-196, 50, 84], 9, 12),
  );
  P.push(
    cap([42, 12, -40], [168, 138 + knee, -46], 38, 26),
    cap([168, 138 + knee, -46], [252, -8, -52], 25, 16),
    egg([170, 141 + knee, -46], [27, 25, 27]),
    cap([252, -4, -52], [300, -2, -58], 15, 11),
    cap([42, 4, 40], [192, 10, 56], 36, 25),
    cap([192, 10, 56], [335, -6, 62], 24, 15),
    cap([336, -6, 62], [350, 46, 64], 13, 8),
  );
  P.push(
    egg([-188, 20, 96], [34, 30, 34]),
    cap(SHOULDER, ELBOW, 27, 20),
    cap(ELBOW, WRIST, 20, 12.5),
    egg([-139, 8, 376], [21, 11, 25]),
    cap([-120, 8, 366], [-92, 20, 390], 7, 5.5),
    cap([-92, 20, 390], [-88, 26, 412], 5.5, 4.5),
  );
  for (let i = 0; i < 4; i++) {
    const x = -154 + i * 11,
      up = 12 + 26 * curl - Math.abs(i - 1.5) * 3,
      k = [x - 3 + i * 3, up, 398 + 24 * (1 - curl * 0.3)],
      t = [x - 2 + i * 4, up - 6 + 20 * curl, k[2] + 23 * (1 - curl * 1.1)];
    P.push(cap([x, 12, 396], k, 7, 6), { ...cap(k, t, 6, 4.4), tip: true });
  }
  P.push(
    egg([-188, 18, -96], [33, 29, 33]),
    cap([-188, 18, -98], [-88, 24, -152], 26, 20),
    cap([-88, 24, -152], [-62, 55, -46], 19, 12.5),
    egg([-58, 52, -26], [19, 9, 24]),
    ...[0, 1, 2, 3].map(i =>
      cap([-72 + i * 10, 51, -8], [-74 + i * 11, 42 - Math.abs(i - 1.5) * 2, 16], 6, 4.5),
    ),
  );
  return P;
}
const rough = (x, y, z) =>
  2.3 * noise(x / 38, (z + y * 1.7) / 38, 71) +
  0.9 * noise((x + y) / 13, (z - y) / 13, 72) +
  0.75 * Math.sin((y + 5 * noise(x / 70, z / 70, 73)) * 0.55);
// Written on its skin: bands round the arm, a band across the brow, a field over the heart.
function mark(p, n) {
  const live =
      p[2] > 398 && p[0] > -175 && p[0] < -95
        ? smooth(402, 446, p[2])
        : -Math.max(0, 1 - Math.hypot((p[0] + 140) / 95, p[2] / 85)),
    a = p[2] - SHOULDER[2];
  if (a > 24 && a < 100 && p[0] < -150 && Math.floor(a / 9) % 3 !== 2)
    return { live, glyph: 9, u: Math.atan2(p[0] + 196, p[1] - 12) * 24, v: Math.floor(a / 9) % 3 ? a : a };
  if (n[1] > 0.55 && Math.hypot(p[0] + 178, p[2] + 44) < 30)
    return { live, glyph: 12, u: p[0], v: p[2] + 90 };
  if (p[0] < -308 && p[1] > 44) return { live, glyph: 7, u: p[2] + 40, v: p[1] };
  return { live };
}
// The top of it over a point, from above.
export function crown(P, x, z) {
  let y = 190;
  for (let i = 0; i < 60 && y > -30; i++) {
    let d = 1e9;
    for (const p of P) d = Math.min(d, p.d(x, y, z));
    if (d < 0.3) return y;
    y -= Math.max(0.3, d * 0.9);
  }
  return -30;
}

// Where the house without a door stands, and the way in once its stone has gone. y: from the ground the giant was laid on.
export const HOUSE = { x: -160, z: 39 },
  sill = P =>
    Math.max(
      ...[-2.6, -1, 0, 1, 2.6].flatMap(u => [-1.2, 0, 2].map(v => crown(P, HOUSE.x + u, HOUSE.z + v))),
    ) + 1.2;
export function doorOn(d) {
  return { x: HOUSE.x, w: 0.85, z0: HOUSE.z + 0.9, z1: HOUSE.z + 3, y: d.y + sill(bones(0, d.seed)) + 0.1 };
}

// What was built on it and round it.
export function onGiant(b, d, rest) {
  const P = bones(0, d.seed),
    top = (x, z) => crown(P, x, z);
  {
    const y = top(-150, 0) - 1.2;
    b.box(-160, -140, y - 9, y + 2.2, -10, 10, { course: 1.4 });
    b.box(-157.5, -142.5, y + 2.2, y + 2.6, -7.5, 7.5, { course: 0, mat: DARK });
    for (const s of [-1, 1])
      for (const t of [-1, 1]) b.pillar(-150 + s * 6, y + 2.6, t * 6, 0.7, 1.1, 12, { course: 1.3 });
    for (const t of [-1, 1])
      b.box(-158.5, -141.5, y + 14.8, y + 16.6, t * 6 - 1.3, t * 6 + 1.3, { course: 0 });
    b.ring(-150, y + 8.4, 0, 3.6, 0.8, 0.7, { mat: GREEN, n: 30, gap: 0.3, yaw: Math.PI / 2 });
    for (let i = 0; i < 30; i++)
      b.box(-140.3 + i * 1.1, -138.9 + i * 1.1, y - 19, y + 1.85 - i * 0.42, -4, 4, { course: 0 });
  }
  {
    // the stair up to the elbow, and the way along the arm
    const h = top(-205, 226),
      n = Math.ceil((h + 6) / 0.46);
    for (let i = 0; i < n; i++)
      b.box(
        -209 - (n - i) * 0.95,
        -208 - (n - i) * 0.95,
        Math.max(-14, i * 0.46 - 14),
        i * 0.46 - 6,
        222,
        230,
        { course: 0, seed: 0.3 },
      );
    b.box(-210, -200, h - 8, h + 0.4, 221, 231, { course: 1.4 });
    for (let i = 0; i < 7; i++) {
      const t = i / 6,
        x = lerp(-203, -191, t),
        z = lerp(212, 116, t),
        y = Math.min(top(x - 7, z), top(x + 7, z));
      for (const s of [-1, 1])
        if (hash(i, s, 17) > 0.18)
          b.block(x + s * 7, y - 3, z, 1.9, 9 + 2 * b.r(), 1.9, {
            tx: 0.6,
            tz: 0.6,
            mat: i % 3 ? PALE : DARK,
            glyph: i % 3 ? 0 : 1.2,
          });
    }
  }
  {
    // every house here has a door but this one
    const { x, z } = HOUSE,
      y = sill(P),
      q = { course: 0.8 };
    for (const s of [-1, 1]) {
      b.box(s > 0 ? x + 1.9 : x - 2.6, s > 0 ? x + 2.6 : x - 1.9, y - 5, y + 3.3, z + 0.6, z + 5.6, q);
      b.box(s > 0 ? x + 0.88 : x - 2.62, s > 0 ? x + 2.62 : x - 0.88, y - 5, y + 2.35, z, z + 0.9, {
        course: 0,
      });
      b.box(s > 0 ? x + 0.88 : x - 1.9, s > 0 ? x + 1.9 : x - 0.88, y - 1, y + 2.4, z + 0.9, z + 5, {
        mat: VOID,
      });
    }
    b.box(x - 2.62, x + 2.62, y + 2.36, y + 3.3, z, z + 0.9, { course: 0 });
    b.box(x - 1.9, x + 1.9, y + 2.4, y + 3.3, z + 0.9, z + 5.6, q);
    b.box(x - 1.9, x + 1.9, y - 1, y + 2.4, z + 4.8, z + 5.6, q);
    b.box(x - 2.9, x + 2.9, y + 3.3, y + 3.65, z - 0.25, z + 5.85, { course: 0 });
    b.box(x - 1.9, x + 1.9, y - 5, y + 0.1, z - 0.4, z + 4.8, { course: 0 });
    b.box(x - 1.5, x + 1.5, y - 4, y - 0.28, z - 1.5, z - 0.4, { course: 0 });
    b.box(x - 0.88, x + 0.88, y + 0.1, y + 0.13, z + 0.9, z + 4.8, { mat: VOID });
    b.box(x - 0.88, x + 0.88, y, y + 2.4, z + 3.2, z + 3.4, { mat: VOID });
    b.slab = {
      id: 'giant',
      x0: x - 0.86,
      x1: x + 0.86,
      y0: y + 0.11,
      y1: y + 2.34,
      z0: z - 0.03,
      z1: z + 0.8,
      n: [0, 1],
    };
    b.gates.push({ x, w: 0.85, z0: z + 0.9, z1: z + 3 });
  }
  {
    // it was held: a band round the wrist, links, and a stone to hold the links
    const y = Math.atan2(WRIST[0] - ELBOW[0], WRIST[2] - ELBOW[2]);
    b.ring(-158, 5, 333, 21, 4.4, 9, {
      yaw: y,
      n: 40,
      gap: 0.12,
      from: 2.4,
      course: 2.2,
      rough: 0.05,
      glyph: 2.6,
    });
    for (let i = 0; i < 6; i++)
      b.ring(-128 + i * 15, 6 - i * 0.6 + rest(-128 + i * 15, 322) * 0.5, 322 - i * 3, 9, 2.6, 2.6, {
        n: 22,
        gap: i === 3 ? 0.55 : 0,
        pitch: i % 2 ? Math.PI / 2 : 0.25,
        yaw: 0.1,
        course: 0,
        mat: DARK,
      });
    b.block(-24, -12, 302, 26, 40, 26, { tx: 0.8, tz: 0.8, course: 2.6 });
    b.box(-37.4, -10.6, 6, 16, 288.8, 315.2, { mat: DARK, glyph: 4.4, course: 0 });
  }
  for (let i = 0; i < 16; i++) {
    // people lived here
    const x = lerp(-86, 34, b.r()),
      z = (b.r() - 0.5) * 62,
      y = top(x, z),
      w = 4 + 3 * b.r(),
      l = 4 + 3 * b.r(),
      h = 3 + 2.4 * b.r(),
      yaw = Math.floor(b.r() * 4) * 1.571 + 0.2 * b.r();
    if (Math.abs(x + 60) < 26 && z < 10) continue;
    b.block(x, y - 4, z, w, h + 4, l, { yaw, course: 0.8, tx: 0.95, tz: 0.95 });
    if (h > 3.6) {
      const s = Math.sin(yaw),
        c = Math.cos(yaw);
      b.block(x - s * l * 0.475, y - 0.5, z - c * l * 0.475, 1.3, 2.7, 0.5, { yaw, mat: VOID, solid: false });
    }
  }
  for (let i = 0; i < 9; i++) {
    const z = -64 + i * 16,
      x = -372 - 9 * Math.sin((i / 8) * Math.PI),
      y = rest(x, z),
      h = [31, 31, 12, 31, 31, 24, 31, 7, 31][i];
    b.pillar(x, y - 6, z, 2.4, 3.4, h + 6, { course: 2.2 });
    if (h === 31 && i % 2) b.block(x, y + 31, z, 7, 2.4, 15.8, { course: 0 });
  } // a row of columns before its face
  b.rubble(-352, 0, 20, 30, 14, 3.2, { rest });
  b.rubble(-110, 0, 250, 40, 12, 3, { rest });
  b.rubble(90, 0, -130, 60, 12, 3.5, { rest });
}

const FAR = 9.5,
  NEAR = 3.4;
export class Giants {
  constructor(stage) {
    this.stage = stage;
    this.live = new Map();
    this.stir = { value: new THREE.Vector3() };
    this.next = 150;
    this.t = 0;
    this.now = 0;
    this.shudder = 0;
    const m = o =>
      stage.mat(
        SH.builtV,
        SH.builtF,
        {
          uRoomA: { value: [new THREE.Vector4(), new THREE.Vector4()] },
          uRoomB: { value: [new THREE.Vector4(), new THREE.Vector4()] },
          uDoor: { value: [new THREE.Vector4(), new THREE.Vector4()] },
          uSeen: { value: 1 },
          uCarve: { value: 0 },
          uStir: this.stir,
        },
        o,
      );
    this.mat = m({ defines: { LIVE: 1 } });
    const g = new Mason(0.5).block(0, 0, 0, 1, 1, 1).geometry();
    g.setAttribute('aLive', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
    stage.rehearse(new THREE.Mesh(g, this.mat)); // or the first one met would stop the picture
  }
  add(d, count) {
    const e = { d, n: count(d.id), job: null, near: null, feet: null, since: 0 };
    this.#reshape(e);
    this.live.set(d.id, e);
    return e;
  }
  // A new pose. The old skin stays until the new one is ready.
  #reshape(e) {
    e.parts = bones(e.n, e.d.seed);
    e.farJob = skin({ parts: e.parts, rough, cell: FAR, floor: -16, mark, melt: 9 });
    e.job = null;
  }
  #work(job, now) {
    const t = performance.now();
    for (;;) {
      const r = job.next();
      if (r.done) return r.value.geometry;
      if (!now && performance.now() - t > 2.5) return null;
    }
  }
  #mesh(g, d) {
    const m = new THREE.Mesh(g, this.mat);
    m.rotation.y = d.yaw;
    m.renderOrder = 1;
    return this.stage.put(m, d);
  }
  #drop(on) {
    if (on) {
      this.stage.take(on);
      on.object.geometry.dispose();
    }
  }
  remove(id) {
    const e = this.live.get(id);
    if (!e) return;
    this.#drop(e.far);
    this.#drop(e.near);
    this.live.delete(id);
  }
  // Brings the close skin in when someone is near, a few milliseconds at a time (now: all at once).
  tend(st, now) {
    for (const e of this.live.values()) {
      const D = Math.hypot(e.d.x - st.x, e.d.z - st.z);
      if (D > 1900 && e.near) {
        this.#drop(e.near);
        e.near = e.feet = null;
        e.far.object.visible = true;
      }
      if (e.farJob) {
        const g = this.#work(e.farJob, now);
        if (!g) continue;
        this.#drop(e.far);
        this.#drop(e.near);
        e.near = e.feet = e.farJob = null;
        e.far = this.#mesh(g, e.d);
        if (!now) continue;
      }
      if (D < 1500 && !e.near) {
        e.job ??= skin({ parts: e.parts, rough, cell: NEAR, floor: -14, mark, melt: 9 });
        const g = this.#work(e.job, now);
        if (g) {
          e.near = this.#mesh(g, e.d);
          e.feet = new Footing(g);
          e.far.object.visible = false;
          e.job = null;
        }
      }
    }
  }
  // The height of its skin at a place in the world, for feet near height y. -Infinity off it.
  h(x, z, y) {
    let best = -Infinity;
    for (const { d, feet } of this.live.values())
      if (feet && Math.hypot(x - d.x, z - d.z) < 520) {
        const [a, b] = worldToLocal(d, x, z);
        best = Math.max(best, feet.h(a, b, y - d.y) + d.y);
      }
    return best;
  }
  // facing(x, z): is that in view. Returns how strongly it is felt here, 0..1.
  update(dt, st, facing, count) {
    let felt = 0;
    this.t += dt;
    const breath = Math.sin((this.t * 6.2832) / 46);
    for (const e of this.live.values()) {
      const D = Math.hypot(e.d.x - st.x, e.d.z - st.z);
      e.since += dt;
      const near = 1 - smooth(420, 1500, D);
      // a slow breath, that stops when you come close enough to be sure of it
      this.stir.value.y = 1.5 * breath * smooth(330, 700, D);
      if ((this.next -= dt) < 0 && D < 1700) {
        this.next = 170 + 260 * Math.random();
        this.now = 0.001;
      } // a hand shifts
      if (this.now > 0) {
        this.now += dt / 15;
        const k = this.now >= 1 ? 0 : Math.sin(Math.PI * smooth(0, 1, this.now));
        this.stir.value.x = 7.5 * k;
        this.stir.value.z = this.now * 9;
        const beat = this.now >= 1 ? 0 : 4 * k * (1 - k) + 0.3 * k;
        felt = Math.max(felt, beat * near);
        if (this.now >= 1) this.now = 0;
      }
      if (e.since > 90 && !e.farJob && (D > 2600 || (D > 1500 && !facing(e.d.x, e.d.z))) && this.now === 0) {
        e.since = 0;
        e.n = count(e.d.id, 1);
        this.#reshape(e);
      } // and is not quite as it was
    }
    return (this.shudder = felt);
  }
}
