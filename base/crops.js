// Corn in the fields of the nearest village: sown, green, ripe and cut as the year goes, thin after a blight or a drought.
import * as THREE from './vendor/three.module.min.js';
import { Cover, blades } from './plants.js';
import { smooth } from './random.js';
import { YEAR } from './world.js';

export class Crops {
  // homes(): the villages, each { x, z, world, id, wild, fields: [{ x, z, c, s, w, d, used }] }. The stage must have the greenery uniforms.
  constructor(stage, homes) {
    this.stage = stage;
    this.homes = homes;
    const F = (this.F = {
      uFieldA: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 1, 0)) },
      uFieldB: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
    });
    this.cover = new Cover(stage, {
      geometry: blades({
        n: 7,
        w: 0.022,
        lean: 0.22,
        r: 0.16,
        joints: 2,
        seed: 0.37,
        least: 0.8,
        head: 0.05,
      }),
      cell: 8,
      per: 230,
      reach: [0, 0, 60, 95],
      size: [0.75, 1.0, 1.0, -0.03],
      tell: 0.4,
      uniforms: F,
      head: 'uniform vec4 uFieldA[4],uFieldB[4],uTurf;',
      grows:
        'want=0.;for(int i=0;i<4;i++){vec4 A=uFieldA[i],B=uFieldB[i];if(B.x<=0.)continue;vec2 q=rel-A.xy;q=vec2(q.x*A.z-q.y*A.w,q.x*A.w+q.y*A.z);if(abs(q.x)<B.x-.6&&abs(q.y)<B.y-.6&&fract(q.x/.95)<.42){want=B.w;tall=B.z;}}tint=uTurf.w;',
      petal:
        'vec3 gr=mix(vec3(.030,.058,.014),vec3(.10,.165,.040),h),rp=mix(vec3(.20,.14,.05),vec3(.56,.42,.17),h);alb=mix(gr,rp,smoothstep(.95,1.5,vC.x+.2*h));',
    });
    stage.before.push(() => this.#rows());
  }
  update(day) {
    const { eye, U } = this.stage,
      y = ((day % YEAR) / YEAR) * 4,
      k = Math.floor(y),
      f = y - k,
      tall = k === 0 ? 0.05 + 0.35 * f : k === 1 ? 0.4 + 0.6 * f : k === 2 && f < 0.72 ? 1 : 0.12;
    U.uTurf.value.w =
      k === 0
        ? smooth(0.1, 1, f) * 0.45
        : k === 1
          ? 0.45 + 0.5 * f
          : k === 2
            ? f < 0.72
              ? 1 + smooth(0, 0.35, f)
              : 0
            : 0;
    const homes = this.homes();
    let field = null,
      fd = 1e9;
    for (const h of homes) {
      const e = Math.hypot(h.x - eye.x, h.z - eye.z);
      if (e < fd) {
        fd = e;
        field = h;
      }
    }
    this.field = field;
    if (!field) {
      this.cover.quiet = true;
      return;
    }
    const { s } = field.world,
      q = s.places[field.id];
    this.sown =
      field.wild < 0.6
        ? q.folk
          ? q.blight < 0.5
            ? 0.45
            : s.sky.rain < 0.6
              ? 0.6
              : 0.95
          : 0.25 * (1 - field.wild)
        : 0;
    this.tall = (q.folk ? tall : 0.8) * (q.blight < 0.5 || s.sky.rain < 0.6 ? 0.7 : 1);
    this.cover.quiet = this.sown <= 0 || (k === 3 && q.folk) || fd > 190;
  }
  #rows() {
    const { eye } = this.stage;
    const h = this.field;
    if (h)
      for (let i = 0; i < 4; i++) {
        const p = h.fields[i],
          A = this.F.uFieldA.value[i],
          B = this.F.uFieldB.value[i];
        if (!p?.used) {
          B.set(0, 0, 0, 0);
          continue;
        }
        A.set(h.x + p.x - eye.x, h.z + p.z - eye.z, p.c, p.s);
        B.set(p.w, p.d, this.tall, this.sown);
      }
  }
}
