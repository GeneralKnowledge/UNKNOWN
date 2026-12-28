// The 3D look: any mix on the shared Stage. Only what is this one's own is here; ground, sky, light and stone are the base's.
import * as THREE from 'base/vendor/three.module.min.js';
import { Stage, TOUCH } from 'base/stage.js';
import { Mason, PALE, DARK, ROCK } from 'base/blocks.js';
import { Traveller } from 'base/traveller.js';
import { Follow } from 'base/follow.js';
import { Water } from 'base/water.js';
import { greenery, Cover, blades } from 'base/plants.js';
import { sandV, sandF, builtV, builtF, FRAG } from 'base/glsl.js';
import { turfF } from 'base/glsl-green.js';
import { toyMesh, toyCrowd } from 'base/toys.js';
import { noise, smooth } from 'base/random.js';
import { BODY } from './level.js';
import * as S from './shapes.js';

const HOUR = { day: 0.17, sunset: 0.555, night: 4.8 };
// soil: what the ground is made of and how much that covers the sand; gain: how bright it is all shown; haze: how far you see, in metres.
const WORLDS = {
  desert: { soil: [0.6, 0.4, 0.24, 0], dust: [0.7, 0.45, 0.25], gain: 1, haze: 9000, hue: 0.42, mat: PALE },
  green: {
    soil: [0.1, 0.14, 0.04, 0],
    dust: [0.5, 0.55, 0.58],
    gain: 1.6,
    haze: 14000,
    hue: 0.03,
    mat: PALE,
    turf: true,
  },
  snow: {
    soil: [0.8, 0.86, 0.95, 0.94],
    dust: [0.75, 0.82, 0.92],
    gain: 0.78,
    haze: 6000,
    hue: 0.3,
    mat: DARK,
  },
  islands: {
    soil: [0.74, 0.62, 0.42, 0.75],
    dust: [0.55, 0.62, 0.68],
    gain: 1,
    haze: 16000,
    hue: 0.2,
    mat: PALE,
  },
  city: {
    soil: [0.15, 0.155, 0.165, 0.96],
    dust: [0.45, 0.47, 0.52],
    gain: 1.5,
    haze: 5000,
    hue: 0.3,
    mat: DARK,
  },
  moon: { soil: [0.36, 0.36, 0.37, 0.93], dust: [0.02, 0.02, 0.02], gain: 1, haze: 1e7, hue: 0.3, mat: DARK },
};
const soilF = (src, at, now) => {
  const s = src.replace(at, now);
  if (s === src) throw Error('the ground shader has changed: look at picker/js/solid.js');
  return 'uniform vec4 uSoil;\n' + s;
};
const towerF = `${FRAG}
varying vec3 vP,vN,vL;varying vec4 vF;flat varying vec4 vM;uniform float uLit;
void main(){
  float d=length(vP);vec3 n=normalize(vN);vec2 c=vF.xy/vec2(2.2,3.1),i=floor(c),f=fract(c);float side1=step(abs(n.y),.5),fw=max(fwidth(c.x),fwidth(c.y));
  float win=step(.18,f.x)*step(f.x,.82)*step(.24,f.y)*step(f.y,.80)*side1*step(vF.y,vF.w-1.2),h=hash12(i+vM.z*91.),blur=smoothstep(.35,1.1,fw);
  vec3 wall=mix(vec3(.20,.20,.22),vec3(.42,.36,.31),hash11(vM.z*17.))*(.85+.3*texture2D(tN,vF.xy/19.).x),alb=mix(wall,vec3(.05,.07,.10),mix(win,.38*side1,blur));
  float nl=sat(dot(n,uLight)),sh=nl>0.?builtShadow(vP,n):0.;vec3 col=alb*(uLightCol*nl*sh*.34+mix(uAmbSide,uAmbUp,sat(n.y*.5+.5))*.38);
  if(win>.5)col+=skyAt(reflect(vP/d,n))*.22;col=film(air(col,vP));
  vec3 lamp=mix(vec3(1.,.80,.46),vec3(.75,.88,1.),step(.8,fract(h*7.)));col=mix(col,lamp*(.7+.3*fract(h*13.)),uLit*mix(win*step(.52,h),.18*side1,blur)*exp(-d*.0012));
  gl_FragColor=vec4(col,1.);
}`;

export class Solid {
  constructor(canvas) {
    this.sim = null;
    const out = (this.out = { h: 0, rock: 0, hue: 0.3 });
    this.world = 'desert';
    this.land = () => 0;
    const sample = (this.sample = (x, z) => {
      const W = WORLDS[this.world];
      out.rock = W.turf || this.world === 'city' ? 0 : Math.max(0, noise(x / 60, z / 60, 31) - 0.35) * 0.7;
      out.hue = W.turf ? 0.04 : W.hue + 0.2 * noise(x / 150, z / 150, 32);
      return (out.h = this.land(x, z));
    });
    this.soil = { value: new THREE.Vector4() };
    const stage = (this.stage = new Stage(canvas, {
      sample,
      out,
      haze: 0.012,
      tall: 260,
      uniforms: { uSoil: this.soil },
      land: {
        v: sandV,
        f: soilF(sandF, 'sand*=.90+.2*n1.x;', 'sand=mix(sand,uSoil.rgb,uSoil.a);sand*=.90+.2*n1.x;')
          .replace(
            'vec3 stone=mix(vec3(.25,.165,.115),vec3(.56,.40,.28),tt)',
            'vec3 stone=mix(mix(vec3(.25,.165,.115),vec3(.56,.40,.28),tt),vec3(.30,.31,.33)*(.6+.8*tt),uSoil.a)',
          )
          .replace('c=mix(c,vec3(.70,.50,.31)*', 'c=mix(c,mix(vec3(.70,.50,.31),uSoil.rgb,uSoil.a)*'),
      },
    }));
    this.sandy = stage.land.material;
    const built = stage.stone;
    built.fragmentShader = soilF(
      built.fragmentShader,
      'alb=mix(alb,vec3(.63,.46,.29),sd',
      'alb=mix(alb,mix(vec3(.63,.46,.29),uSoil.rgb,uSoil.a),sd',
    );
    built.fragmentShader = soilF(
      built.fragmentShader,
      'alb=mix(vec3(.27,.18,.125),vec3(.60,.43,.30),q.y)*(.5+.8*q.x);',
      'alb=mix(mix(vec3(.27,.18,.125),vec3(.60,.43,.30),q.y),vec3(.20,.205,.215)+vec3(.26)*q.y,uGrey)*(.5+.8*q.x);',
    ).replace('uniform vec4 uSoil;', 'uniform float uGrey;');
    built.uniforms.uSoil = this.soil;
    built.uniforms.uGrey = this.grey = { value: 0 };
    this.tower = stage.mat(builtV, towerF, { uLit: (this.lit = { value: 0 }) });
    stage.rehearse(new THREE.Mesh(new Mason(0.5).block(0, 0, 0, 1, 1, 1).geometry(), this.tower));
    this.follow = new Follow(stage.eye);
    this.placed = [];
    this.spin = 0;
    this.fresh = true;
    this.shapes = {};
    this.bits = [];
    this.fence = null;
    this.one = new Traveller(stage);
    this.oneAt = stage.put(this.one.mesh, { x: 0, y: 0, z: 0 });
    this.car = this.#group([S.car()]);
    this.wheels = [
      [-0.85, 0.4, -1.0],
      [0.85, 0.4, -1.0],
      [-0.85, 0.4, 1.0],
      [0.85, 0.4, 1.0],
    ].map(p => {
      const m = toyMesh(stage, S.wheel());
      m.position.fromArray(p);
      this.car.add(m);
      return m;
    });
    this.bird = this.#group([S.bird()]);
    this.wings = [-1, 1].map(s => {
      const m = toyMesh(stage, S.wing(s));
      m.position.set(s * 0.25, 0.55, -0.05);
      this.bird.add(m);
      return m;
    });
    this.carAt = stage.put(this.car, { x: 0, y: 0, z: 0 });
    this.birdAt = stage.put(this.bird, { x: 0, y: 0, z: 0 });
    const pool = (n, t) =>
      Array.from({ length: n }, () => {
        const m = toyMesh(stage, t);
        m.visible = false;
        return { m, at: stage.put(m, { x: 0, y: 0, z: 0 }, false).at };
      });
    this.mine = pool(12, S.shot(true).geometry());
    this.theirs = pool(12, S.shot(false).geometry());
    this.spray = pool(TOUCH ? 24 : 40, S.bit().geometry());
    this.fellows = new Map();
    this.body = { strideNow: 1.6, due: 0, side: 1, slide: 0, vx: 0, vz: 0 };
    this.earth = null;
  }
  #group(toys) {
    const g = new THREE.Group();
    for (const t of toys) g.add(toyMesh(this.stage, t));
    return g;
  }
  #put(object, at, casts = true) {
    const e = this.stage.put(object, at, casts);
    this.placed.push(e);
    return e;
  }
  #toy(key, make) {
    return (this.shapes[key] ??= make().geometry());
  }
  #green() {
    // the first time only: grass takes a moment to paint
    if (this.grass) return;
    const { stage } = this,
      u = greenery({ snow: 900, detail: 128 });
    Object.assign(stage.U, u);
    u.uBreeze.value.set(0.45, 0.89, 0.4, 0);
    this.turf = stage.mat(sandV, turfF);
    const meadow = 'want=smoothstep(.72,.84,ny)*(1.-smoothstep(.10,.30,rock));tall=.5+.8*m.x;tint=m2.y*.6;';
    this.grass = [
      new Cover(stage, {
        geometry: blades({ n: 9, w: 0.032, lean: 0.55, r: 0.42, seed: 0.31 }),
        cell: 4,
        per: TOUCH ? 90 : 150,
        reach: [0, 0, 11, 17],
        size: [0.18, 0.42, 1, -0.05],
        grows: meadow,
      }),
      new Cover(stage, {
        geometry: blades({ n: 8, w: 0.09, lean: 0.5, r: 0.7, joints: 1, seed: 0.52 }),
        cell: 8,
        per: TOUCH ? 90 : 150,
        reach: [10, 16, 36, 54],
        size: [0.24, 0.5, 1.3, -0.05],
        grows: meadow,
        tell: 0.3,
      }),
      new Cover(stage, {
        geometry: blades({ n: 5, w: 0.018, lean: 0.4, r: 0.55, seed: 0.41, head: 0.075 }),
        cell: 8,
        per: 50,
        reach: [0, 0, 34, 48],
        size: [0.25, 0.5, 1, -0.03],
        grows:
          'want=smoothstep(.76,.86,ny)*smoothstep(.50,.66,m.y);tint=floor(fract(m.x*3.+r2.y*.35)*4.)/3.;',
        petal:
          'if(vU.x+vU.y<.01&&h>.9||h>1.05){vec3 q=vC.x<.2?vec3(.75,.72,.62):vC.x<.5?vec3(.62,.42,.05):vC.x<.8?vec3(.30,.16,.52):vec3(.62,.10,.13);alb=q;}else alb=mix(vec3(.03,.06,.012),vec3(.09,.16,.03),h);',
      }),
    ];
  }
  // Clears the last place away and puts up this one. A little at a time, so that the list stays quick; done() is true once all is there.
  async show(sim, { now = false } = {}) {
    const job = (this.job = {}),
      { stage } = this,
      L = sim.level,
      W = WORLDS[L.mix.world],
      wait = async () => {
        if (!now) await new Promise(r => setTimeout(r));
        return job !== this.job;
      };
    this.next = sim; // someone may tick on while this goes on
    if (W.turf) {
      this.#green();
      if (await wait()) return false;
    }
    const again = !this.sim || this.world !== L.mix.world || this.sim.level.h !== L.h;
    this.world = L.mix.world;
    this.land = L.h;
    this.sim = sim;
    this.ready = false;
    stage.eye.x = sim.st.x;
    stage.eye.z = sim.st.z;
    if (again)
      for (let l = stage.clip.lv.length - 1; l >= 0; l--) {
        stage.settle(0, l);
        if (await wait()) return false;
      }
    for (const e of this.placed) {
      stage.take(e);
      if (e.own) e.object.geometry.dispose();
    }
    this.placed = [];
    this.soil.value.set(...W.soil);
    this.grey.value = L.mix.world === 'desert' || L.mix.world === 'islands' ? 0 : 1;
    Object.assign(stage, {
      frame: 0,
      dust: W.dust,
      gain: W.gain * { day: 1, sunset: 1.15, night: 1 }[L.mix.time],
    });
    stage.U.uHaze.value = 1 / W.haze;
    stage.land.material = W.turf ? this.turf : this.sandy;
    if (this.grass) for (const g of this.grass) g.amount = W.turf ? 1 : 0;
    this.T = this.world === 'moon' ? HOUR.night : HOUR[L.mix.time];
    this.lit.value = L.mix.time === 'night' ? 1 : L.mix.time === 'sunset' ? 0.55 : 0;
    const own = (o, at, casts) => {
        const e = this.#put(o, at, casts);
        e.own = true;
        return e;
      },
      zero = L.start;
    // stands, walls and rocks
    const b = new Mason(L.seed),
      o = L.boxes[0] ? { x: L.start.x, y: 0, z: L.start.z, yaw: 0 } : null;
    if (o) {
      for (const q of L.boxes) {
        const w = q.x1 - q.x0,
          d = q.z1 - q.z0,
          x = (q.x0 + q.x1) / 2 - o.x,
          z = (q.z0 + q.z1) / 2 - o.z;
        if (q.kind === 'rock') {
          const mat = this.world === 'city' ? DARK : ROCK,
            course = this.world === 'city' ? 1.1 : 0,
            c = Math.min(0.35, w * 0.16, d * 0.16),
            a = 1 - (2 * c) / w,
            e = 1 - (2 * c) / d;
          b.block(x, q.y0, z, w, q.y1 - c - q.y0, d, { mat, course, tx: 0.97, tz: 0.97 }).block(
            x,
            q.y1 - c,
            z,
            w * 0.97,
            c,
            d * 0.97,
            { mat, tx: a, tz: e },
          );
        } else if (q.kind === 'wall') b.block(x, q.y0, z, w, q.y1 - q.y0, d, { mat: W.mat, course: 1.1 });
        else {
          b.block(x, q.y1 - 0.5, z, w, 0.5, d, { mat: W.mat, course: 0 });
          b.block(x, q.y0, z, w * 0.86, q.y1 - 0.5 - q.y0, d * 0.86, {
            mat: W.mat,
            course: 0.9,
            glyph: q.x1 - q.x0 > 8 ? 2.2 : 0,
          });
        }
      }
      const m = new THREE.Mesh(b.geometry(), stage.stone);
      m.renderOrder = 1;
      own(m, o);
    }
    this.things = o ? [{ d: o, solids: b.solids }] : [];
    if (await wait()) return false;
    // what grows round about
    const kinds = {};
    for (const q of L.scenery)
      (kinds[q.kind] ??= []).push({ ...q, x: q.x - zero.x, z: q.z - zero.z, y: q.y - 0.1 });
    for (const k in kinds) own(toyCrowd(stage, S.grows[k](), kinds[k]), { x: zero.x, y: 0, z: zero.z });
    if (this.world === 'city') {
      const R = L.rect,
        t = new Mason(L.seed + 0.1),
        r = t.r;
      let n = 0;
      for (let x = R.x0 - 130; x < R.x1 + 130; x += 26)
        for (let z = R.z0 - 130; z < (L.side ? R.z0 - 4 : R.z1 + 130); z += 26) {
          if (
            (!L.side && x > R.x0 - 15 && x < R.x1 + 15 && z > R.z0 - 15 && z < R.z1 + 15) ||
            (L.side && z > R.z0 - 9)
          )
            continue;
          if (++n > 260) break;
          const far = Math.max(R.x0 - x, x - R.x1, R.z0 - z, z - R.z1),
            h = 9 + r() * (18 + Math.max(0, far) * 0.42);
          t.block(x - zero.x, -2, z - zero.z, 13 + r() * 6, h, 13 + r() * 6);
        }
      const m = new THREE.Mesh(t.geometry(), this.tower);
      m.renderOrder = 1;
      m.frustumCulled = false;
      own(m, { x: zero.x, y: 0, z: zero.z });
    }
    if (L.sea !== null) {
      if (!stage.U.uTurf) {
        this.#green();
        for (const g of this.grass) g.amount = 0;
      }
      this.water ??= new Water(stage);
      const e = this.water.disc(zero.x, L.sea, zero.z, 5200, () => 0, 26);
      e.own = true;
      this.placed.push(e);
    }
    if (this.world === 'moon') {
      const m = toyMesh(
        stage,
        this.#toy('earth', () =>
          new (S.gem().constructor)()
            .ball([0, 0, 0], 230, '#3f7fd8', { glow: 1 })
            .ball([40, 60, 28], [190, 120, 206], '#e9f2fb', { glow: 1 }),
        ),
      );
      m.frustumCulled = false;
      this.earth = this.#put(m, { x: 0, y: 0, z: 0 }, false).at;
    } else this.earth = null;
    if (L.fence && !L.side) {
      const F = L.fence,
        list = [],
        step = 8 * BODY[L.mix.who].size ** 0.5,
        add = (x, z) => list.push({ x: x - zero.x, y: L.h(x, z) - 0.1, z: z - zero.z });
      for (let x = F.x0; x < F.x1; x += step) {
        add(x, F.z0);
        add(x, F.z1);
      }
      for (let z = F.z0; z < F.z1; z += step) {
        add(F.x0, z);
        add(F.x1, z);
      }
      own(toyCrowd(stage, S.post(), list), { x: zero.x, y: 0, z: zero.z });
    }
    // everything that is played with
    const toy = (key, make, at, casts) => {
        const m = toyMesh(stage, this.#toy(key, make));
        return { m, at: this.#put(m, at, casts).at };
      },
      wings = sim.wings;
    this.gems = sim.gems.map(g => ({ ...toy('gem', S.gem, { x: g.x, y: g.y, z: g.z }), g }));
    this.foes = sim.foes.map(f => ({ ...toy(f.kind, S[f.kind], { x: f.x, y: f.y, z: f.z }), f }));
    this.stones = sim.stones.map(s => ({
      s,
      a: toy(`stone${s.n}${s.r}`, () => S.stone(s.n, s.r, false, wings), { x: s.x, y: s.y, z: s.z }),
      b: toy(`stone${s.n}${s.r}lit`, () => S.stone(s.n, s.r, true, wings), { x: s.x, y: s.y, z: s.z }),
    }));
    for (const s of this.stones) if (L.side && wings) for (const m of [s.a.m, s.b.m]) m.rotation.y = 0;
    this.arches = L.arches.map((a, i) => {
      const p = L.arches[i - 1] ?? L.start,
        q = L.arches[i + 1] ?? L.finish,
        t = Math.atan2(q.x - p.x, q.z - p.z),
        at = { x: a.x, y: a.y + 1.7, z: a.z },
        half = a.half,
        r = [
          toy(`arch${half}`, () => S.arch(half, false), at),
          toy(`arch${half}on`, () => S.arch(half, true), at),
        ];
      for (const e of r) e.m.rotation.y = t;
      return r;
    });
    this.marks = sim.marks.map(m => toy('mark', S.mark, { x: m.x, y: m.y, z: m.z }));
    this.goals = L.open ? null : [false, true].map(v => toy(`goal${v}`, () => S.goal(v), { ...L.finish }));
    if (this.goals && L.side) for (const g of this.goals) g.m.rotation.y = 0;
    this.one.mesh.visible = this.car.visible = this.bird.visible = false;
    this.one.place(sim.st, sim.p.face);
    this.camera0 = true;
    this.ready = true;
    this.fresh = true;
    stage.frame = 0;
    stage.dirty();
    return true;
  }
  burst(at, n = 8, up = 4) {
    for (const b of this.spray) {
      if (b.t > 0) continue;
      if (n-- <= 0) break;
      b.t = 0.7;
      Object.assign(b.at, { x: at.x, y: at.y + 0.5, z: at.z });
      b.v = [(Math.random() - 0.5) * 7, up * (0.4 + Math.random()), (Math.random() - 0.5) * 7];
    }
  }
  // Others who are here: a list of { id, x, y, z, face, hue }.
  others(list) {
    const { stage } = this,
      seen = new Set();
    for (const o of list) {
      seen.add(o.id);
      let f = this.fellows.get(o.id);
      if (!f || f.who !== o.who) {
        if (f) stage.take(f.e);
        const c = new THREE.Color().setHSL(o.hue, 0.65, 0.5),
          g = new THREE.Group(),
          t = { foot: S.person, car: S.car, wings: S.bird }[o.who];
        g.add(toyMesh(stage, this.#toy('other' + o.who, t), [c.r, c.g, c.b, 0.55]));
        f = { who: o.who, e: stage.put(g, { x: o.x, y: o.y, z: o.z }), g };
        this.fellows.set(o.id, f);
      }
      f.to = o;
    }
    for (const [id, f] of this.fellows)
      if (!seen.has(id)) {
        stage.take(f.e);
        this.fellows.delete(id);
      }
  }
  update(dt) {
    const { stage, sim, one } = this;
    if (!sim || !this.ready) return;
    const { st, p, B, level: L } = sim,
      { eye, U } = stage,
      view = L.mix.view,
      first = view === 'first',
      who = L.mix.who,
      moon = this.world === 'moon';
    this.spin += dt;
    U.uTime.value = (U.uTime.value + dt) % 3600;
    if (U.uBreeze) U.uBreeze.value.w += dt * 1.2;
    // where it is seen from
    const wide = innerWidth / innerHeight,
      back = Math.max(1, Math.min(1.9, 1.15 / Math.max(0.3, wide))),
      k = B.size ** 0.55,
      e3 = c => (this.camera0 ? 1 : 1 - Math.exp(-dt * c)),
      c = (this.cam ??= { x: 0, y: 0, z: 0 });
    let seen = true;
    if (first) {
      eye.x = st.x;
      eye.z = st.z;
      const up =
        who === 'foot' ? 1.62 + Math.abs(Math.sin(p.moved * 1.9)) * 0.045 : who === 'car' ? 1.5 : 0.8;
      c.y += (st.y - c.y) * (Math.abs(st.y - c.y) > 2 ? 1 : e3(22));
      eye.y = c.y + up;
      eye.yaw = st.yaw;
      eye.pitch = st.pitch;
      eye.roll = who === 'wings' ? 0 : 0;
      seen = false;
    } else if (view === 'third') {
      const f = this.follow;
      f.far = { foot: 6.2, car: 9.5, wings: 8 }[who];
      f.height = { foot: 0.6, car: 1.6, wings: 1 }[who];
      if (this.camera0) f.snap();
      const near = f.update(dt, st, st.yaw, st.pitch, L.h, this.things);
      seen = near > 0.8;
      eye.roll = 0;
      if (L.sea !== null) eye.y = Math.max(eye.y, L.sea + 0.5);
    } else if (view === 'above') {
      c.x += (st.x + p.vx * 0.28 - c.x) * e3(4);
      c.z += (st.z + p.vz * 0.28 - c.z) * e3(4);
      c.y += (st.y - c.y) * e3(3);
      const H = 19 * k * back;
      Object.assign(eye, { x: c.x, y: c.y + H, z: c.z + H * 0.42, yaw: 0, pitch: -1.16, roll: 0 });
    } else {
      c.x += (st.x + Math.sign(p.vx) * Math.min(3, Math.abs(p.vx) * 0.4) - c.x) * e3(3.4);
      c.y += (st.y - c.y) * e3(Math.abs(st.y - c.y) > 3 ? 7 : 3.4);
      const D = 14.5 * k * back;
      Object.assign(eye, {
        x: c.x,
        y: Math.max(L.h(c.x, D) + 1.2, c.y + 2.9 * k),
        z: D,
        yaw: 0,
        pitch: -0.1,
        roll: 0,
      });
    }
    // whoever is playing
    const blink = p.hurt > 0 && this.spin % 0.2 < 0.09 && sim.over === null;
    one.mesh.visible = stage.bodySeen = seen && who === 'foot' && !blink;
    stage.body = who === 'foot' ? one.mesh : null;
    this.car.visible = seen && who === 'car' && !blink;
    this.bird.visible = seen && who === 'wings' && !blink;
    U.uMan.value.set(st.x - eye.x, st.y - eye.y, st.z - eye.z, who === 'foot' && p.ground ? 1 : 0);
    if (who === 'foot') {
      const b = this.body,
        v = p.speed;
      b.vx = p.vx;
      b.vz = p.vz;
      b.strideNow = Math.max(0.5, 0.5 + 0.205 * v);
      b.due += p.ground ? v * dt : 0;
      if (b.due > b.strideNow) {
        b.due = 0;
        b.side *= -1;
        if (p.ground && v > 0.6) this.onStep?.(b.side);
      }
      one.yaw = p.face;
      Object.assign(this.oneAt.at, { x: st.x, y: st.y, z: st.z });
      one.update(dt, st, b, {
        under: (x, z, y) => {
          const f = sim.floor(x, z, y);
          return f < y - 0.7 ? y : f;
        },
        air: !p.ground,
        wind: [1.5, 0.5],
      });
    }
    if (who === 'car') {
      const at = this.carAt.at,
        f = a => sim.floor(st.x - Math.sin(p.face) * a, st.z - Math.cos(p.face) * a, st.y + 0.3),
        t = p.ground
          ? Math.max(-0.5, Math.min(0.5, Math.atan2(f(1.2) - f(-1.2), 2.4)))
          : Math.max(-0.4, Math.min(0.4, p.vy * 0.04));
      this.tilt = (this.tilt ?? 0) + (t - (this.tilt ?? 0)) * e3(12);
      Object.assign(at, { x: st.x, y: st.y, z: st.z });
      this.car.rotation.set(this.tilt, p.face, 0, 'YXZ');
      this.wheels.forEach((w, i) =>
        w.rotation.set(-p.moved / 0.4, i < 2 ? (p.steer ?? 0) * 0.45 : 0, 0, 'YXZ'),
      );
    }
    if (who === 'wings') {
      Object.assign(this.birdAt.at, { x: st.x, y: st.y + Math.sin(this.spin * 3) * 0.06, z: st.z });
      const l = (this.level0 = (this.level0 ?? 0) + (p.vy * 0.05 - (this.level0 ?? 0)) * e3(6));
      this.bird.rotation.set(Math.max(-0.5, Math.min(0.5, l)), p.face, 0, 'YXZ');
      this.wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * Math.sin(p.flap) * (p.held ? 0.7 : 0.3)));
    }
    for (const [i, g] of this.gems.entries()) {
      g.m.visible = !g.g.got;
      g.m.rotation.y = this.spin * 2 + i;
      g.at.y = g.g.y + Math.sin(this.spin * 2.4 + i) * 0.1;
    }
    for (const { m, at, f } of this.foes) {
      m.visible = f.hp > 0 || f.gone < 0.25;
      const q = f.hp > 0 ? 1 + f.hit * 1.4 : Math.max(0.01, 1 - f.gone * 4);
      Object.assign(at, { x: f.x, y: f.y, z: f.z });
      m.rotation.y = f.face;
      m.scale.set(q, q * (f.kind === 'crawl' ? 1 + 0.07 * Math.sin(f.t * 9) : 1), q);
    }
    for (const s of this.stones) {
      s.a.m.visible = !s.s.lit;
      s.b.m.visible = s.s.lit;
    }
    this.arches.forEach(([a, b], i) => {
      a.m.visible = i > sim.arch;
      b.m.visible = i === sim.arch;
    });
    if (this.goals) {
      const o = sim.open;
      this.goals[0].m.visible = !o;
      this.goals[1].m.visible = o;
    }
    const show = (pool, l) =>
      pool.forEach((s, i) => {
        s.m.visible = !!l[i];
        if (l[i]) Object.assign(s.at, { x: l[i].x, y: l[i].y, z: l[i].z });
      });
    show(
      this.mine,
      sim.shots.filter(s => s.mine),
    );
    show(
      this.theirs,
      sim.shots.filter(s => !s.mine),
    );
    for (const b of this.spray) {
      if (!(b.t > 0)) {
        b.m.visible = false;
        continue;
      }
      b.t -= dt;
      b.v[1] -= 12 * dt;
      b.at.x += b.v[0] * dt;
      b.at.y += b.v[1] * dt;
      b.at.z += b.v[2] * dt;
      b.m.visible = b.t > 0;
      b.m.scale.setScalar(Math.max(0.05, b.t * 1.4));
      b.m.rotation.set(b.t * 9, b.t * 7, 0);
    }
    for (const f of this.fellows.values()) {
      const a = f.e.at,
        t = f.to,
        q = 1 - Math.exp(-dt * 12);
      a.x += (t.x - a.x) * q;
      a.y += (t.y - a.y) * q;
      a.z += (t.z - a.z) * q;
      f.g.rotation.y = t.face;
    }
    if (this.earth)
      Object.assign(this.earth, { x: eye.x + (L.side ? 300 : 700), y: eye.y + 950, z: eye.z - 2900 });
    this.camera0 = false;
    stage.light(this.T, dt);
    if (moon) {
      const l = stage.sky.light;
      l.set(0.45, L.mix.time === 'sunset' ? 0.22 : 0.62, 0.55).normalize();
      const v = L.mix.time === 'night' ? 0.35 : 1;
      stage.sky.lightCol.setRGB(3.2 * v, 3.1 * v, 3.0 * v);
      U.uAmbUp.value.setRGB(0.1, 0.11, 0.14);
      U.uAmbSide.value.setRGB(0.13, 0.13, 0.15);
      U.uNight.value = 0.35;
      U.uExp.value = 1.25;
    } else if (L.mix.time === 'night') {
      stage.sky.light.set(0.42, 0.66, 0.5).normalize();
      stage.sky.lightCol.setRGB(0.95, 1.2, 1.75);
      U.uAmbUp.value.setRGB(0.13, 0.18, 0.32);
      U.uAmbSide.value.setRGB(0.12, 0.15, 0.26);
      U.uNight.value = 0.45;
      U.uExp.value = 0.95 * stage.gain;
    }
  }
  draw(full) {
    if (!this.ready) return;
    if (this.fresh) {
      full = true;
      this.fresh = false;
    }
    this.stage.draw(0, { full });
  }
}
