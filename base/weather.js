// When the sky does something. Long quiet stretches, then one thing at a time.
import { Twister, Lightning, Grains, Plumes } from './storms.js';
import { smooth, hash } from './random.js';
import { Mason, DARK } from './blocks.js';

const wave = (t, s) => {
  const i = Math.floor(t),
    f = t - i,
    u = f * f * (3 - 2 * f);
  return hash(i, s, 60) * (1 - u) + hash(i + 1, s, 60) * u;
};
const rise = (t, a, b, life) => smooth(0, a, t) * (1 - smooth(life - b, life, t));

export class Weather {
  // wind: which way it blows over the sand. tall(x, z): something high within a few hundred metres of there, that lightning would sooner strike.
  constructor(stage, sound, body, { wind: W, tall = () => null } = {}) {
    this.W = W;
    this.tall = tall;
    Object.assign(this, {
      stage,
      sound,
      body,
      t: 0,
      now: null,
      next: 100,
      n: 0,
      gust: 0.3,
      storm: 0,
      roar: 0,
      twisters: [],
      thunder: [],
      glass: [],
      held: null,
    });
    this.bolts = new Lightning(stage);
    this.grains = new Grains(stage);
    this.plumes = new Plumes(stage, W);
    Twister.rehearse(stage);
  }
  // the first is only a dust devil, far off
  pick(night) {
    if (this.n === 1) return 'devil';
    if (this.n === 2) return 'wall';
    const r = Math.random();
    if (this.n > 4 && r < 0.2) return night ? 'aurora' : Math.random() < 0.5 ? 'eclipse' : 'seven';
    return r < 0.42 ? 'wall' : r < 0.58 ? 'devil' : r < 0.78 ? 'thunder' : 'tornado';
  }
  start(kind, quick) {
    this.clear();
    const e = this.stage.eye,
      night = this.stage.sky.night > 0.5;
    if (kind === 'strange') kind = night ? 'aurora' : ['eclipse', 'seven'][(this.odd = 1 - (this.odd ?? 1))];
    const ev = (this.now = { kind, t: 0, x: e.x, z: e.z });
    if (kind === 'wall') {
      ev.from = quick ? -1500 : -2900;
      ev.speed = 21;
      ev.deep = 2300;
      ev.life = (ev.deep - ev.from + 1500) / ev.speed;
    }
    if (kind === 'devil') {
      ev.life = 100;
      this.spin(ev, 4.2, 85, quick ? 130 : 320, 6.5, 26);
    }
    if (kind === 'tornado') {
      ev.life = 230;
      this.spin(ev, 21, 640, quick ? 620 : 1300, 10.5, quick ? 0 : 60);
      ev.strike = 6;
    }
    if (kind === 'thunder') {
      ev.life = 190;
      ev.strike = quick ? 7 : 22;
    }
    if (kind === 'eclipse') ev.life = 105;
    if (kind === 'aurora') ev.life = 200;
    if (kind === 'seven') {
      ev.life = 95;
      for (let i = 0; i < 7; i++) this.twisters.push(Object.assign(new Twister(this.stage, 3.4, 70), { i }));
    }
    return ev;
  }
  // a column that starts d away, in front of the walker, and passes to one side
  spin(ev, r, h, d, speed, miss) {
    const e = this.stage.eye,
      a = e.yaw + (Math.random() - 0.5) * 0.5,
      t = Object.assign(new Twister(this.stage, r, h), {
        x: e.x - Math.sin(a) * d,
        z: e.z - Math.cos(a) * d,
      }),
      side = Math.random() < 0.5 ? -1 : 1;
    const tx = e.x + Math.cos(a) * miss * side - t.x,
      tz = e.z - Math.sin(a) * miss * side - t.z,
      l = Math.hypot(tx, tz);
    Object.assign(t, { dx: tx / l, dz: tz / l, speed });
    this.twisters.push(t);
  }
  clear() {
    for (const t of this.twisters) t.end();
    this.twisters.length = 0;
    this.now = null;
    this.stage.U.uWall.value.w = 0;
    this.next = 150 + 200 * Math.random();
    this.held = null;
  }
  strike(near) {
    const e = this.stage.eye,
      a = e.yaw + (Math.random() - 0.5) * (near ? 1.2 : 3.4),
      d = near ? 45 + 60 * Math.random() : 180 + 2300 * Math.random() ** 1.6;
    let x = e.x - Math.sin(a) * d,
      z = e.z - Math.cos(a) * d;
    const tall = !near && Math.random() < 0.3 && this.tall(x, z);
    if (tall) {
      x = tall.x;
      z = tall.z;
    }
    const far = this.bolts.strike(x, z);
    this.thunder.push({ t: far / 340, d: far });
    if (!tall && far < 260) this.fuse(x, z);
  }
  // where lightning strikes sand it leaves glass, in the shape of the strike
  fuse(x, z) {
    const b = new Mason(Math.random()),
      n = 6 + 5 * Math.random();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + b.r(),
        l = 0.35 + 1.5 * b.r() ** 1.5;
      b.block(Math.cos(a) * 0.22, -0.25, Math.sin(a) * 0.22, 0.15, l + 0.25, 0.12, {
        mat: DARK,
        tx: 0.15,
        tz: 0.2,
        pitch: (b.r() - 0.5) * 1.3,
        roll: (b.r() - 0.5) * 1.3,
        yaw: a,
        solid: false,
      });
    }
    const T = this.stage.clip.lv[0].T;
    this.glass.push(this.stage.mesh(b, { x, y: this.stage.sample(x, z, T), z }));
    if (this.glass.length > 8) {
      const g = this.glass.shift();
      this.stage.take(g);
      g.object.geometry.dispose();
    }
  }
  update(dt, rate, T, playing, inside) {
    const { W } = this;
    const { stage, U = stage.U } = this,
      w = dt * Math.min(rate, 5);
    this.t += w;
    if (playing) {
      if (this.now) this.now.t += w;
      else if ((this.next -= w) < 0) {
        this.n++;
        this.start(this.pick(stage.sky.night > 0.5));
      }
    }
    const ev = this.now,
      e = stage.eye;
    let cloud = 0.42 * smooth(0.42, 0.8, wave(T * 2.3, 11)),
      stormy = 0,
      storm = 0,
      ecl = 0,
      aur = 0,
      pull = 0,
      roar = 0;
    this.body.wind = null;
    if (ev) {
      const { t, life, kind } = ev;
      if (kind === 'wall') {
        const f = ev.from + ev.speed * t - ((e.x - ev.x) * W[0] + (e.z - ev.z) * W[1]);
        U.uWall.value.set(
          f,
          ev.deep,
          520,
          0.021 * smooth(0, 14, t) * (1 - smooth(life - 25, life, t)) * (inside ? 0.12 : 1),
        );
        storm = smooth(-60, 160, f) * (1 - smooth(ev.deep - 500, ev.deep + 50, f));
        roar = Math.max(storm, 0.55 * smooth(-1100, -40, f) * (f < 0));
        stormy = 0.25 * smooth(-700, 0, f) * (1 - smooth(ev.deep, ev.deep + 700, f));
        cloud = Math.max(cloud, stormy);
      }
      if (kind === 'thunder' || kind === 'tornado') {
        stormy = rise(t, 26, 30, life);
        cloud = Math.max(cloud, stormy);
        if (playing && t < life - 32 && (ev.strike -= w) < 0) {
          ev.count = (ev.count ?? 0) + 1;
          this.strike(kind === 'thunder' && ev.count % 6 === 3);
          if (Math.random() < 0.25) ev.strike = 0.25;
          else ev.strike = kind === 'thunder' ? 2.5 + 7 * Math.random() : 8 + 12 * Math.random();
        }
      }
      if (kind === 'eclipse') ecl = rise(t, 22, 20, life) * smooth(0.05, 0.2, stage.sky.sun.y);
      if (kind === 'aurora') aur = rise(t, 30, 40, life);
      for (const s of this.twisters) {
        if (kind === 'seven') {
          const a = (s.i / 7) * 6.283 + t * 0.1,
            R = 300 - 225 * smooth(5, 50, t) + 420 * smooth(78, 95, t);
          s.x = e.x + Math.cos(a) * R;
          s.z = e.z + Math.sin(a) * R;
        } else {
          const sway = Math.sin(t * 0.31 + s.r) * 0.55;
          s.x += (s.dx - s.dz * sway) * s.speed * w;
          s.z += (s.dz + s.dx * sway) * s.speed * w;
        }
        s.power = rise(t, kind === 'tornado' ? 22 : 8, 14, life);
        s.update(w);
        const D = s.distance(),
          big = s.r > 10;
        roar = Math.max(roar, s.power * (1 - smooth(s.r * 3, s.r * 24, D)) * (big ? 1 : 0.55));
        storm = Math.max(storm, s.power * (1 - smooth(s.r * 1.1, s.r * 4, D)) * (big ? 0.85 : 0.5));
        if (D < s.r * 7 && playing && !inside) {
          const k = s.power * (1 - D / (s.r * 7)) ** 1.5 * (big ? 4.6 : 2),
            a = (s.x - e.x) / D,
            b = (s.z - e.z) / D;
          this.body.wind = [k * (a * 0.8 - b * 0.7), k * (b * 0.8 + a * 0.7)];
        }
        if (big && D < s.r * 0.95 && s.power > 0.7 && !this.held && !ev.took && playing && !inside) {
          ev.took = true;
          this.held = { t: 0, s, a: Math.atan2(e.z - s.z, e.x - s.x), y: this.body.p.y };
        }
      }
      if (t > life) this.clear();
    }
    // taken up, carried round, and let go
    if (this.held) {
      const h = this.held,
        p = this.body.p;
      h.t += dt;
      h.a += dt * (1.6 + h.t * 0.25);
      const R = h.s.r * (0.95 - 0.35 * Math.min(1, h.t / 3));
      p.x = h.s.x + Math.cos(h.a) * R;
      p.z = h.s.z + Math.sin(h.a) * R;
      p.y = h.y + 62 * smooth(0, 5.5, h.t) + Math.sin(h.t * 2.1) * 2;
      p.yaw -= dt * 0.9;
      this.body.vx = this.body.vz = 0;
      if (h.t > 7) {
        const a = h.a + 1.57;
        this.body.vx = Math.cos(a) * 24;
        this.body.vz = Math.sin(a) * 24;
        this.body.vy = 9;
        this.body.ground = false;
        this.held = null;
      }
    }
    this.bolts.update(dt);
    for (const q of [...this.thunder])
      if ((q.t -= dt) < 0) {
        this.sound.thunder(q.d);
        this.thunder.splice(this.thunder.indexOf(q), 1);
      }
    const base =
      0.16 +
      0.95 * wave(this.t / 21, 1) * (0.35 + 0.65 * wave(this.t / 67 + 9, 2)) +
      0.16 * wave(this.t / 3.5, 3);
    this.gust = Math.min(1, base + 0.5 * stormy + 0.8 * roar) * (1 - 0.75 * ecl);
    this.storm = storm;
    this.roar = roar;
    stage.overcast += (stormy * 0.92 - stage.overcast) * Math.min(1, dt * 1.5);
    stage.eclipse = ecl;
    U.uCloud.value = cloud;
    U.uStormy.value = smooth(0, 0.5, stormy);
    U.uStorm.value = ev?.kind === 'wall' ? 0 : 0.02 * storm ** 2;
    U.uGust.value = this.gust;
    const D = stage.dome.material.uniforms;
    D.uAur.value = aur;
    D.uHalo.value = 0.1 * smooth(0.55, 0.8, wave(T * 3.1, 12)) * (1 - stormy) * (1 - ecl);
    stage.stars.material.uniforms.uVeil.value = Math.min(1, stormy * 1.1);
    this.grains.update(dt, W, this.gust, storm);
    this.plumes.update(dt, this.gust, storm);
    this.grains.mesh.visible = !inside;
    if (inside) this.plumes.mesh.visible = false;
  }
}
