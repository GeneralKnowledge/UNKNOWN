// The people of the open hand, for the one who plays: their hill with a way down in it, what lives there and in the wood round it after
// dark, and what it is to belong to them. That they farm, trade, marry and quarrel like everybody else is the world's doing (base/world.js,
// weald/js/shire.js), and that they walk to the hill at nightfall is a rite in their setting. Nothing here is told to anybody: it is found.
import * as THREE from 'base/vendor/three.module.min.js';
import { Climber } from 'base/creatures.js';
import { glowV, glowF } from 'base/glsl-folk.js';
import { DYES } from 'base/homes.js';
import { shiresNear } from 'weald/js/shire.js';
import { smooth } from 'base/random.js';
import { Cave, floor, middle, SEATS, GATE, KNEEL, CHAMBER } from './cave.js';
import { Chant } from './chant.js';

const DYE = DYES[13],
  TAKEN = 'You wake among the ferns, a long way from the hill. There are finger marks on both your arms.';
const place = (d, x, z) => {
  const c = Math.cos(d.yaw),
    s = Math.sin(d.yaw);
  return [d.x + x * c + z * s, d.z - x * s + z * c];
};
export class Cult {
  constructor(g) {
    const { stage, st, body, one, sound, woods, fight, grove, sample, standing, hint, date } = g;
    Object.assign(this, { stage, st, body, one, sound, woods, fight, grove, sample, standing, hint, date });
    this.rooms = g.vale.rooms;
    this.dens = new Map();
    this.chant = new Chant(g.sound);
    this.looking = 0;
    this.cave = null;
    this.belong = new Map();
    this.sung = 0;
    this.wild = null;
    this.blow = 0;
    this.held = 0;
    this.colour = g.one.outside.uniforms.uCloth.value;
    this.own = this.colour.clone();
    this.robe = new THREE.Color(DYE);
    const q = (this.glow = new THREE.InstancedBufferGeometry());
    q.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    q.setIndex([0, 1, 2, 0, 2, 3]);
    q.setAttribute('aAt', (this.at = new THREE.InstancedBufferAttribute(new Float32Array(16 * 4), 4)));
    q.setAttribute('aSeed', (this.how = new THREE.InstancedBufferAttribute(new Float32Array(16), 1)));
    q.instanceCount = 0;
    this.from = { value: new THREE.Vector3() };
    const m = new THREE.Mesh(
      q,
      g.stage.mat(
        glowV,
        glowF,
        { uFrom: this.from },
        { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true },
      ),
    );
    m.frustumCulled = false;
    m.renderOrder = 8;
    g.woods.stage.scene.add(m);
    this.dress();
  }
  get here() {
    return this.rooms.now?.den ?? null;
  }
  mid(z) {
    return middle(z);
  }
  // Whether what lives there lets somebody by: they are one of them, or as good as.
  get safe() {
    const d = this.here ?? this.near;
    return !!this.st.cult || (!!d && (this.#world(d)?.you(d.folk) ?? 0) > 0.5);
  }
  // On one's knees before the Great One time goes at its own pace.
  get kneeling() {
    return !!this.here && this.st.z - this.rooms.now.at.z > KNEEL - 6;
  }
  dress() {
    const { st, colour, robe, own } = this;
    this.worn = !!st.cult;
    if (st.cult) colour.set(robe.r, robe.g, robe.b);
    else colour.copy(own);
  }
  #world(d) {
    return this.woods.realms.live.get(d.key)?.world;
  }
  // The hills near enough to matter, each with its door. all: also begin at once with what is under them.
  tend(dt, all) {
    if (this.here || ((this.looking -= dt) > 0 && !all)) return;
    this.looking = 0.6;
    const { eye } = this.stage,
      near = shiresNear(eye.x, eye.z, 700).flatMap(r => r.ruins.filter(q => q.hidden).map(q => [r, q]));
    this.near = null;
    let least = 1e9;
    for (const [r, q] of near) {
      const e = Math.hypot(q.x - eye.x, q.z - eye.z);
      let d = this.dens.get(q.id);
      if (!d) {
        const [x, z] = place(q, 0, -8.3);
        d = {
          id: q.id,
          key: r.key,
          q,
          x,
          z,
          folk: Object.keys(r.folks).find(f => r.folks[f].sort === 'cult'),
        };
        const door = { x, y: q.y, z, yaw: q.yaw, z0: 0.6, w: 0.95, tall: 3 };
        d.w = this.rooms.add(door, null, () => this.#down(d));
        this.dens.set(q.id, d);
      }
      if (e < least) {
        least = e;
        this.near = d;
      }
    }
    for (const [k, d] of this.dens)
      if (!near.some(([, q]) => q.id === k)) {
        this.rooms.drop(d.w);
        this.dens.delete(k);
      }
    this.far = least;
  }
  #ready(ms) {
    this.cave ??= new Cave(this.stage, { dye: DYE, slap: (p, k) => this.#slap(p, k), plenty: 1 });
    const done = this.cave.build(ms);
    if (done && !this.warm) {
      this.warm = true;
      this.stage.renderer.compileAsync(this.cave.group, this.stage.cam, this.stage.scene).catch(() => {});
    }
    return done;
  }
  #slap(p, k, at = this.rooms.now?.at) {
    if (!at) return;
    const { eye } = this.stage,
      dx = at.x + p[0] - eye.x,
      dy = at.y + p[1] - eye.y,
      dz = at.z + p[2] - eye.z,
      d = Math.hypot(dx, dy, dz);
    if (d < 26)
      this.sound.slap?.(
        k / (1 + (d / 4) ** 2),
        Math.max(-1, Math.min(1, (dx * Math.cos(eye.yaw) - dz * Math.sin(eye.yaw)) / (d + 1))),
      );
  }
  #down(d) {
    this.#ready();
    const { cave } = this;
    cave.eye = 0;
    cave.climber.mood = null;
    this.held = 0;
    this.#count(d);
    this.#away();
    return {
      group: cave.group,
      solids: cave.solids,
      floor,
      den: d,
      bright: 0.72,
      near: { x: 0, y: 0, z: 0, w: 0.95 },
      far: null,
      ambient: [0.02, 0.033, 0.042],
      fog: [0.006, 0.008, 0.009],
      thick: 0.014,
      lamps: cave.lamps,
      left: () => {
        this.held = 0;
      },
    };
  }
  // Whoever has come down is down here, and nobody else.
  #count(d) {
    const w = this.#world(d),
      day = this.date();
    this.many = w ? w.at(d.q.near.id).filter(p => w.rite(p, day)?.k >= 1).length : 0;
    this.cave.fill(Math.min(1, this.many / SEATS));
  }
  // Every frame, wherever one is. kneel: how far down on one's knees, 0 to 1.
  update(dt, { playing, kneel, rate }) {
    const { st, rooms } = this,
      d = this.here;
    if (this.worn !== !!st.cult) this.dress();
    dt = Math.min(dt, 0.1);
    this.#standing();
    if (!d) {
      if (this.near && this.far < 420 && playing) this.#ready(5);
      this.#lights();
      this.#wood(dt * Math.min(rate, 3), playing);
      return;
    }
    const { cave } = this,
      { at, lit } = rooms.now,
      p = [st.x - at.x, st.y - at.y, st.z - at.z],
      z = p[2];
    if ((this.told = (this.told ?? 0) - dt) < 0) {
      this.told = 2;
      this.#count(d);
    }
    const { taken, near } = cave.update(dt, p, {
      h: Math.atan2(-Math.sin(st.yaw), -Math.cos(st.yaw)),
      one: this.safe,
      kneeling: this.kneeling ? kneel : 0,
    });
    cave.lamps.forEach((l, i) => {
      lit[i].at = [at.x + l.at[0], at.y + l.at[1], at.z + l.at[2]];
      lit[i].c = l.c;
      lit[i].r = l.r;
    });
    this.blow -= dt;
    if (taken && playing) this.#seize(cave.climber.p, at);
    this.fight.feel(dt, !this.safe && near > 0);
    if (z > 80 && !this.hinted && !st.cult) {
      this.hinted = true;
      this.hint('They have left a place for you. Rest, and you are on your knees among them.', 7);
    }
    this.held = this.kneeling && kneel > 0.8 ? this.held + dt : 0;
    if (this.held > 9 && !st.cult && (this.#world(d)?.own(d.folk) ?? 0) > -0.35) this.join();
  }
  #seize(p, at) {
    if (this.blow > 0 || this.st.out) return;
    this.blow = 1.25;
    this.woods.people.onBlow?.(
      {
        x: at.x + p[0] + (this.st.x - at.x - p[0]) * 0.8,
        z: at.z + p[2] + (this.st.z - at.z - p[2]) * 0.8,
        says: TAKEN,
      },
      0.3,
    );
    this.sound.thud?.(0.6);
  }
  join() {
    const { st } = this;
    st.cult = true;
    this.dress();
    this.standing.add('hand', 1 - (this.standing.fame.hand ?? 0));
    this.belong.clear();
    this.#standing();
    this.sound.thud?.(1);
    this.hint(
      'It has seen you. You get up in their colour, and nothing in the dark will lay a hand on you.',
      9,
    );
  }
  leave(f, world) {
    this.st.cult = false;
    this.held = 0;
    world.s.you[f] = Math.min(world.own(f), -0.45);
    this.dress();
    this.standing.add('hand', -1.3);
    this.belong.clear();
    this.hint(
      'You have struck one of your own. They take the robe back, and the wood is not safe any more.',
      8,
    );
  }
  // To them one of them is a friend, always, unless they raise a hand against them.
  #standing() {
    const { st, belong } = this;
    if (!st.cult) return;
    for (const { r, world } of this.woods.realms.live.values())
      for (const f in r.folks)
        if (r.folks[f].sort === 'cult') {
          const k = r.key + f,
            was = belong.get(k),
            v = world.own(f);
          if (was !== undefined && v < was - 0.1) return this.leave(f, world);
          world.s.you[f] = 0.95;
          belong.set(k, 0.95);
        }
  }
  #lights() {
    const { eye } = this.stage,
      l = this.woods.people.list.filter(o => o.light && !o.fray).slice(0, 16);
    l.forEach((o, i) => {
      this.at.setXYZW(
        i,
        o.x - eye.x - 0.24 * Math.sin(o.yaw) + 0.2 * Math.cos(o.yaw),
        o.y - eye.y + 1.15,
        o.z - eye.z - 0.24 * Math.cos(o.yaw) - 0.2 * Math.sin(o.yaw),
        0.55,
      );
      this.how.setX(i, 0.55);
    });
    this.glow.instanceCount = l.length;
    this.at.needsUpdate = this.how.needsUpdate = true;
    this.from.value.set(0, 0, 0);
  }

  // ---------------------------------------------------------------- the wood at night
  #away() {
    const w = this.wild;
    if (!w) return;
    this.stage.take(w.on);
    this.wild = null;
  }
  #out(d) {
    const { stage, sample } = this,
      o = { x: d.x, y: 0, z: d.z },
      h = (x, z) => sample(o.x + x, o.z + z) - 0,
      up = (z, x) => {
        const y = h(x, z),
          a = (h(x + 0.3, z) - y) / 0.3,
          b = (h(x, z + 0.3) - y) / 0.3;
        return { p: [x, y, z], n: unit3([-a, 1, -b]), s: unit3([0, b, 1]), t: unit3([1, a, 0]) };
      };
    const land = { wide: () => 1, at: up, find: p => [p[2], p[0]] },
      group = new THREE.Group(),
      c = (this.beast ??= new Climber(
        (v, f, m) => stage.mat(v, f, { uSkin: { value: 0 } }, { defines: { PALE: '.35', ...m } }),
        land,
      ));
    c.surface = land;
    c.slap = (p, k) => this.#slap(p, k * 0.7, o);
    for (const m of c.meshes) group.add(m);
    const [fx, fz] = place(d.q, 0, -12),
      a = Math.atan2(fx - d.x, fz - d.z);
    c.put(fz - d.z, fx - d.x, 0);
    c.h = a;
    this.wild = { d, o, c, on: stage.put(group, o, false), to: [fx - o.x, fz - o.z], wait: 0, blow: 0 };
  }
  #wood(dt, playing) {
    const { st, near: d } = this,
      t = this.date() % 1,
      dark = t > 0.69 && t < 0.965,
      w = this.wild;
    if (!d || this.far > 190 || !this.woods.stage.on) return this.#away();
    if (!w) {
      if (dark && this.far > 14) this.#out(d);
      return;
    }
    if (w.d !== d) return this.#away();
    const { c, o } = w,
      x = c.v,
      z = c.u,
      me = [st.x - o.x, st.z - o.z],
      D = Math.hypot(me[0] - x, me[1] - z),
      hunts = playing && !this.safe && dark && !st.out && D < 34 && Math.hypot(...me) < 120;
    let speed = 0;
    if (hunts) {
      w.to = me;
      speed = D < 1.25 ? 0 : D > 13 ? 1.5 : 4.4;
      w.wait = 2;
    } else {
      if (!dark) w.to = place(d.q, 0, -8).map((v, i) => v - (i ? o.z : o.x));
      if (Math.hypot(w.to[0] - x, w.to[1] - z) < 1) {
        if (!dark) return this.#away();
        w.wait -= dt;
        if (w.wait < 0) {
          w.wait = 5 + 12 * Math.random();
          const a = Math.random() * 6.283,
            r = 14 + 34 * Math.random();
          w.to =
            this.safe && D < 60 && Math.random() < 0.5
              ? [me[0] + 4 * Math.sin(a), me[1] + 4 * Math.cos(a)]
              : [r * Math.sin(a), r * Math.cos(a)];
        }
      } else speed = dark ? 0.9 : 1.6;
    }
    let dx = w.to[0] - x,
      dz = w.to[1] - z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    for (const e of this.grove.around(o.x + x, o.z + z, 3)) {
      const a = o.x + x - e.d.x,
        b = o.z + z - e.d.z,
        q = Math.hypot(a, b) || 1;
      if (q < 2.6) {
        const k = 1.5 * (1 - q / 2.6);
        dx += (a / q) * k - (b / q) * k * 0.7;
        dz += (b / q) * k + (a / q) * k * 0.7;
      }
    }
    c.update(dt, Math.atan2(dx, dz), speed, D < 22 ? [me[0], st.y + 1.6, me[1]] : null);
    this.blow -= dt;
    if (hunts && D < 1.7) this.#seize([x, 0, z], o);
    this.hunted = hunts;
  }
  // ---------------------------------------------------------------- the singing
  hear(on) {
    const d = this.here;
    if (d && on) {
      const z = this.st.z - this.rooms.now.at.z,
        k = smooth(0, 78, z),
        full = Math.min(1, 0.45 + this.many / 26);
      return this.chant.hear(
        this.many ? (0.05 + 0.85 * k ** 1.6 + 0.25 * this.cave.eye) * full : 0,
        smooth(48, 76, z),
        0.35 + 0.65 * k,
      );
    }
    const n = this.near,
      t = this.date() % 1;
    if (!on || !n || this.far > 260 || t < 0.75 || t > 0.885) return this.chant.hear(0);
    const e = Math.hypot(n.x - this.st.x, n.z - this.st.z);
    this.chant.hear(0.16 * Math.exp(-e / 38), 0, 0.12);
  }
  // ---------------------------------------------------------------- for the menu and the tests
  stops(d) {
    const T = t => {
        this.st.T = Math.floor(this.st.T) + t;
      },
      near = () => {
        const q = this.#nearest(d);
        return q;
      },
      walk = (k, t) => () => {
        const { way } = near(),
          i = Math.floor(k * (way.length - 1)),
          [a, b] = [way[i], way[i + 1]],
          r = k * (way.length - 1) - i,
          x = a[0] + (b[0] - a[0]) * r,
          z = a[1] + (b[1] - a[1]) * r,
          l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (t) T(t);
        return {
          x: x + ((b[1] - a[1]) / l) * 6,
          z: z - ((b[0] - a[0]) / l) * 6,
          yaw: Math.atan2(-(a[0] - x) - ((b[1] - a[1]) / l) * -6, -(a[1] - z) + ((b[0] - a[0]) / l) * -6),
          pitch: -0.02,
        };
      };
    const front = (r, t) => {
        const q = near(),
          [x, z] = place(q, 1.5, -8.3 - r);
        if (t) T(t);
        return { x, z, yaw: Math.atan2(x - q.x, z - q.z), pitch: 0.02 };
      },
      inside = (z, t) => () => ({
        inside: 0,
        z,
        side: middle(z),
        from: front(6, t),
        door: () => this.dens.get(near().id).w,
      });
    return [
      [
        `${near().near.name}, where they wear one colour`,
        () => {
          const { x, z } = near().near;
          return { x: x + 26, z: z + 14, yaw: Math.atan2(26, 14), pitch: 0 };
        },
      ],
      ['Secret: following them at nightfall', walk(0.45, 0.715)],
      ['Secret: the hill', () => front(9, 0.12)],
      ['Secret: the way down', inside(5)],
      ['Secret: what lives in the wall', inside(CHAMBER[0] - 3)],
      ['Secret: the gate', inside(GATE - 6)],
      ['Secret: what they pray to', inside(78, 0.8)],
    ];
  }
  #nearest([x, z]) {
    return (this.found ??= shiresNear(x, z, 5200)
      .flatMap(r => r.ruins)
      .filter(q => q.hidden)
      .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]);
  }
}
const unit3 = a => {
  const l = Math.hypot(...a) || 1;
  return a.map(v => v / l);
};
