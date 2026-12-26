// What the people of the valley have built, over and above what base/homes.js draws anywhere: the crossings, the timber span over the
// old bridge, the crop in the fields, and the wild coming back over places that are left.
import * as THREE from 'base/vendor/three.module.min.js';
import { Mason } from 'base/blocks.js';
import { Homes as Any, house, WOOD } from 'base/homes.js';
import { Cover, blades } from 'base/plants.js';
import { hash, smooth } from 'base/random.js';
import { YEAR } from 'base/world.js';
import { homes, setting } from './folk.js';
import { sample, lived, river, half, sites } from './land.js';

export class Homes extends Any {
  constructor(stage) {
    super(stage, { homes, sample, road: lived.road, dry: (x, z) => [Math.abs(x - river(z)) < half(z) + 5 ? river(z) + Math.sign(x - river(z)) * (half(z) + 9) : x, z] });
    const F = this.F = { uFieldA: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 1, 0)) }, uFieldB: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) } };
    this.crop = new Cover(stage, { geometry: blades({ n: 7, w: 0.022, lean: 0.22, r: 0.16, joints: 2, seed: 0.37, least: 0.8, head: 0.05 }), cell: 8, per: 230, reach: [0, 0, 60, 95], size: [0.75, 1.0, 1.0, -0.03], tell: 0.4, uniforms: F, head: 'uniform vec4 uFieldA[4],uFieldB[4],uTurf;',
      grows: 'want=0.;for(int i=0;i<4;i++){vec4 A=uFieldA[i],B=uFieldB[i];if(B.x<=0.)continue;vec2 q=rel-A.xy;q=vec2(q.x*A.z-q.y*A.w,q.x*A.w+q.y*A.z);if(abs(q.x)<B.x-.6&&abs(q.y)<B.y-.6&&fract(q.x/.95)<.42){want=B.w;tall=B.z;}}tint=uTurf.w;', petal: 'vec3 gr=mix(vec3(.030,.058,.014),vec3(.10,.165,.040),h),rp=mix(vec3(.20,.14,.05),vec3(.56,.42,.17),h);alb=mix(gr,rp,smoothstep(.95,1.5,vC.x+.2*h));' });
    stage.before.push(() => this.#rows());
  }
  more(all, may) { const { s } = homes[0].world; for (const r of setting.roads) if (r.crossing) { const q = s.roads[r.id], sig = [q.holder, q.post.length > 0, Math.ceil(q.whole * 6)].join(); if (r.sig === sig || !may()) continue; r.sig = sig; this.crossing(r, q); } }
  // The ground under a place, before it is drawn afresh: dug fields, and the wild coming back.
  ground() { let same = true; for (const h of homes) { const { world } = h, q = world.s.places[h.id], w = q.folk ? 0 : q.left === null ? 1 : smooth(0.1, 2.2, (world.day - q.left) / YEAR), n = Math.ceil(world.at(h.id).filter(p => p.job === 'farmer').length / 3) || (q.folk ? 1 : 0); if (Math.abs(h.wild - w) > 0.03) { h.wild = w; same = false; } h.fields.forEach((f, i) => { const used = q.folk ? i < Math.max(n, f.used ? 1 : 0) : f.used; if (used !== f.used) { f.used = used; same = false; } }); } return !same; }
  crossing(r, q) {
    const id = 'road ' + r.id, b = new Mason(0.62), g = r.gate, side = g[0] > river(g[1]) ? 1 : -1, y = sample(g[0] + side * 5, g[1] + 6), d = { x: g[0] + side * 5, y, z: g[1] + 6, yaw: 0 }, flags = [];
    if (q.holder && q.post) { // a hut, a pole across the way, and whose it is
      house(b, { x: 0, z: 2.5, w: 3.4, d: 3, h: 1.9, yaw: side > 0 ? 0.1 : -0.1, seed: 0.62, r: 3 }, {}); for (const z of [-8.6, -3.4]) b.block(-side * 2, -0.4 + 0 * z, z, 0.2, 1.7, 0.2, { mat: WOOD }); b.block(-side * 2, 0.95, -4.9, 0.12, 0.12, 3.6, { mat: WOOD, pitch: 0.55, solid: false }); b.block(1.8 * side, -0.4, -1.4, 0.15, 5.6, 0.15, { mat: WOOD, tx: 0.7, tz: 0.7 }); b.block(1.8 * side, 4.8, -1.4, 1.3, 0.08, 0.08, { mat: WOOD, solid: false }); flags.push({ at: { x: d.x + 1.8 * side, y: y + 4.78, z: d.z - 1.34 }, w: 1.05, h: 2.1, yaw: 0.5, folk: q.holder, world: this.list[0].world });
    }
    this.thing(id, d, b, { flags, reach: 14 }); if (r.crossing !== 'bridge') return;
    // The middle of the old bridge fell long ago. What spans it now is timber, and timber has to be looked after.
    const s = sites.find(o => o.id === 'bridge'), hw = half(s.z) + 9, top = z => 1.1 + 3.6 * Math.cos(z / hw * 1.45), c = new Mason(0.7), L = hw * 0.3, n = 30, w = q.whole; for (let i = 0; i < n; i++) { const z = -L + 2 * L * (i + 0.5) / n, k = hash(i, 5, 861); if (w < 0.35 ? Math.abs(z) < L * 0.72 || k < 0.35 : k > w + 0.28) continue; c.block((hash(i, 6, 861) - 0.5) * 0.3, top(z) - 0.17, z, 5.2, 0.14, 2 * L / n * 0.92, { mat: WOOD, yaw: (hash(i, 7, 861) - 0.5) * 0.05 * (2 - w), solid: false }); }
    if (w >= 0.35) { for (let i = 0; i < 6; i++) { const z0 = -L + 2 * L * i / 6, z1 = z0 + 2 * L / 6; c.solidOnly([[-2.6, top(z0) - 0.4, z0], [2.6, top(z0) - 0.4, z0], [2.6, top(z1) - 0.4, z1], [-2.6, top(z1) - 0.4, z1], [-2.6, top(z0) - 0.03, z0], [2.6, top(z0) - 0.03, z0], [2.6, top(z1) - 0.03, z1], [-2.6, top(z1) - 0.03, z1]]); for (const x of [-2.2, 2.2]) c.hex([[x - 0.16, top(z0) - 0.55, z0], [x + 0.16, top(z0) - 0.55, z0], [x + 0.16, top(z1) - 0.55, z1], [x - 0.16, top(z1) - 0.55, z1], [x - 0.16, top(z0) - 0.17, z0], [x + 0.16, top(z0) - 0.17, z0], [x + 0.16, top(z1) - 0.17, z1], [x - 0.16, top(z1) - 0.17, z1]], { mat: WOOD, solid: false }); } for (const x of [-2.5, 2.5]) for (let i = 0; i < 5; i++) { const z = -L + 2 * L * (i + 0.5) / 5; if (hash(i, x > 0 ? 1 : 2, 862) < w + 0.2) c.block(x, top(z) - 0.1, z, 0.12, 1.05, 0.12, { mat: WOOD, solid: false }); if (i < 4 && hash(i, x > 0 ? 3 : 4, 862) < w) c.block(x, top(z + L / 5) + 0.75, z + L / 5, 0.09, 0.09, 2 * L / 5, { mat: WOOD, solid: false }); } }
    else for (let i = 0; i < 7; i++) c.block((hash(i, 1, 863) - 0.5) * 9, -2.2 + 1.7 * hash(i, 2, 863), (hash(i, 3, 863) - 0.5) * L * 2.4, 0.3, 0.26, 3 + 3 * hash(i, 4, 863), { mat: WOOD, yaw: hash(i, 5, 863) * 3, pitch: (hash(i, 6, 863) - 0.5) * 1.1, solid: false });
    this.thing('span', { x: s.x, y: s.y, z: s.z, yaw: s.yaw }, c, { reach: hw });
  }
  also(dt, day) {
    const { eye, U } = this.stage, y = (day % YEAR) / YEAR * 4, k = Math.floor(y), f = y - k, tall = k === 0 ? 0.05 + 0.35 * f : k === 1 ? 0.4 + 0.6 * f : k === 2 && f < 0.72 ? 1 : 0.12; U.uTurf.value.w = k === 0 ? smooth(0.1, 1, f) * 0.45 : k === 1 ? 0.45 + 0.5 * f : k === 2 ? (f < 0.72 ? 1 + smooth(0, 0.35, f) : 0) : 0;
    let field = homes[0], fd = 1e9; for (const h of homes) { const e = Math.hypot(h.x - eye.x, h.z - eye.z); if (e < fd) { fd = e; field = h; } } this.field = field; const { s } = field.world, q = s.places[field.id]; this.sown = field.wild < 0.6 ? q.folk ? (q.blight < 0.5 ? 0.45 : s.sky.rain < 0.6 ? 0.6 : 0.95) : 0.25 * (1 - field.wild) : 0; this.tall = (q.folk ? tall : 0.8) * (q.blight < 0.5 || s.sky.rain < 0.6 ? 0.7 : 1); this.crop.quiet = this.sown <= 0 || k === 3 && q.folk || fd > 190;
  }
  #rows() {
    const { eye } = this.stage;
    const h = this.field; if (h) for (let i = 0; i < 4; i++) { const p = h.fields[i], A = this.F.uFieldA.value[i], B = this.F.uFieldB.value[i]; if (!p?.used) { B.set(0, 0, 0, 0); continue; } A.set(h.x + p.x - eye.x, h.z + p.z - eye.z, p.c, p.s); B.set(p.w, p.d, this.tall, this.sown); }
  }
}
