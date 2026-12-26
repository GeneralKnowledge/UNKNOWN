// The people of the valley as someone walking through sees them: where each one is this moment and what they are at. The world
// (base/world.js) says who they are, where they live, what work they do and who is on the road. This only gives it a body.
import { Crowd, GEAR } from 'base/crowd.js';
import { hash, smooth } from 'base/random.js';
import { homes, setting } from './folk.js';
import { river, half, sites } from './land.js';
import { talk } from './talk.js';

const FOLKS = Object.keys(setting.folks), SLOT = 0.03, byId = Object.fromEntries(homes.map(h => [h.id, h])), wrap = a => a - 6.2831853 * Math.round(a / 6.2831853);
const LOOK = { farmer: [1, 0, GEAR.tool], woodcutter: [1, 0, GEAR.tool], digger: [1, 0, GEAR.tool], gatherer: [0.35, 0, GEAR.basket], guard: [0, 0, GEAR.spear], merchant: [0, 0, GEAR.none], 'keeping watch': [0, 0, GEAR.spear], 'by the fire': [0, 1, GEAR.none] };
export class People {
  constructor(stage, homesDrawn) { this.stage = stage; this.homes = homesDrawn; this.crowd = new Crowd(stage, { max: 72, uFolk: homesDrawn.U.uFolk, uFire: homesDrawn.U.uFire }); this.said = new Map(); this.near = 0; this.quiet = 0; this.list = []; }
  // A place to be, for someone doing something during one stretch of the day.
  #spot(p, h, doing, k) {
    const r = i => hash(p.id, k, 880 + i), a = r(1) * 6.283; switch (doing) {
      case 'farmer': { const f = h.fields[p.id % h.fields.length], g = h.fields.filter(q => q.used), q = g.length ? g[p.id % g.length] : f, u = (r(2) - 0.5) * 1.7 * q.w, v = (r(3) - 0.5) * 1.7 * q.d; return [q.x + u * q.c + v * q.s, q.z - u * q.s + v * q.c, 1]; }
      case 'woodcutter': { if (k % 3 === 0) return [h.pile.x + 1.6, h.pile.z + (r(2) - 0.5) * 2, 1]; const b = (h.side > 0 ? 0 : Math.PI) + (hash(p.id, Math.floor(k / 3), 890) - 0.5) * 2.4 + Math.PI / 2 * (p.id % 2 ? 1 : -1) * 0.8, q = 60 + 14 * r(3); return [Math.cos(b) * q, Math.sin(b) * q, 1]; }
      case 'digger': return [h.dig.x + Math.cos(a) * 2.3, h.dig.z + Math.sin(a) * 2, 1]; case 'gatherer': { const b = p.id * 1.3 + k * 0.35, q = 48 + 16 * r(2); return [Math.cos(b) * q, Math.sin(b) * q, 1]; }
      case 'guard': case 'keeping watch': { const b = p.id * 2.1 + k * 0.7; return [Math.cos(b) * 39, Math.sin(b) * 39, 0]; } case 'merchant': return [h.store.x + Math.cos(a) * 3, h.store.z + Math.sin(a) * 3, 0];
      case 'by the fire': { const b = (p.id * 0.618 % 1) * 6.283; return [Math.cos(b) * 2.75, Math.sin(b) * 2.75, 0]; } case 'child': return [Math.cos(a) * (5 + 14 * r(2)), Math.sin(a) * (5 + 14 * r(2)), 0]; case 'leader': return k % 2 ? [Math.cos(a) * 7, Math.sin(a) * 7, 0] : [Math.cos(a) * 24, Math.sin(a) * 24, 0];
      case 'asleep': case 'ill': { const m = h.plots[(p.partner ? Math.min(p.id, p.partner) : p.parents[0] ? Math.min(...p.parents) : p.id) % Math.max(1, Math.min(h.plots.length, h.drawn ?? 3))]; return [m.x - Math.sin(m.yaw) * (m.d / 2 + 0.3), m.z - Math.cos(m.yaw) * (m.d / 2 + 0.3), 0]; }
      default: return [Math.cos(a) * 9, Math.sin(a) * 9, 0];
    }
  }
  #inPlace(p, world, day) {
    const h = byId[p.home]; if (!h) return null; h.drawn = world.s.places[p.home].houses; const off = hash(p.id, 1, 895) * SLOT, k = Math.floor((day + off) / SLOT), t0 = k * SLOT - off, now = world.where(p, t0 + 1e-4).doing, was = world.where(p, t0 - SLOT * 0.5).doing; if (now === 'travelling' || was === 'travelling') return null;
    const A = this.#spot(p, h, was, k - 1), B = this.#spot(p, h, now, k), dx = B[0] - A[0], dz = B[1] - A[1], far = Math.hypot(dx, dz), gone = (day - t0) * 1800, v = Math.max(1.25, far / (SLOT * 1800 * 0.8)), u = far < 0.05 ? 1 : Math.min(1, gone * v / far); let x = A[0] + dx * u, z = A[1] + dz * u; const inside = now === 'asleep' || now === 'ill'; if (u >= 1 && inside) return null;
    if (u < 1) { for (const m of h.plots.slice(0, h.drawn)) { const c = Math.cos(m.yaw), s = Math.sin(m.yaw), ex = x - m.x, ez = z - m.z, a = ex * c - ez * s, b = ex * s + ez * c, W = m.w / 2 + 0.5, D = m.d / 2 + 0.6; if (Math.abs(a) < W && Math.abs(b) < D && !(inside && u > 0.9)) { const q = D - Math.abs(b) < W - Math.abs(a) ? [a, Math.sign(b || 1) * D] : [Math.sign(a || 1) * W, b]; x = m.x + q[0] * c + q[1] * s; z = m.z - q[0] * s + q[1] * c; } } const e = Math.hypot(x, z); if (e < 2.2 && now !== 'by the fire') { x *= 2.2 / (e || 1); z *= 2.2 / (e || 1); } }
    const yaw = u < 1 ? Math.atan2(-dx, -dz) : now === 'by the fire' ? Math.atan2(x, z) : hash(p.id, k, 896) * 6.283, L = LOOK[now] ?? [0, 0, GEAR.none]; return { x: h.x + x, z: h.z + z, yaw, work: u >= 1 && B[2] ? L[0] : 0, sit: u >= 1 ? L[1] : 0, gear: L[2], doing: now };
  }
  // Everyone near enough to be seen, and the carts and fires of those on the road.
  update(dt, world, day, st, playing) {
    const { eye, clip } = this.stage, list = [], carts = [], camps = [], s = world.s, seen = 260, span = sites.find(q => q.id === 'bridge'), hw = half(span.z) + 9, ground = (x, z) => { let y = clip.h(x, z); if (Math.abs(z - span.z) < 9 && Math.abs(x - span.x) < hw + 16) { const e = Math.abs(x - span.x), top = span.y + (e < hw ? 1.1 + 3.6 * Math.cos(e / hw * 1.45) : (1.1 + 3.6 * Math.cos(1.45)) * (1 - (e - hw) / 16)); y = Math.max(y, top); } return y; };
    const add = (p, o) => { const d = Math.hypot(o.x - eye.x, o.z - eye.z); if (d > seen) return; const a = world.age(p), tall = a < 16 ? 0.42 + 0.56 * smooth(0, 16, a) : 0.94 + 0.12 * hash(p.id, 2, 897); if (a < 1.5) return; list.push({ id: p.id, p, d, y: ground(o.x, o.z), tall, folk: FOLKS.indexOf(p.folk), tone: hash(p.id, 3, 897), hood: p.folk === 'covenant' || hash(p.id, 4, 897) < 0.3, stoop: 0.02 + 0.28 * smooth(52, 74, a) + (p.health < 0.6 ? 0.15 : 0), work: 0, sit: 0, gear: GEAR.none, ...o }); };
    for (const c of s.parties) {
      const w = world.along(c, day), d = Math.hypot(w.x - eye.x, w.z - eye.z); if (d > seen + 40) continue; const fx = -Math.sin(w.yaw), fz = -Math.cos(w.yaw), camp = w.still && !world.abroad(), side = hash(c.id, 1, 898) > 0.5 ? 1 : -1; let cx = w.x + fz * side * 7, cz = w.z - fx * side * 7; if (Math.abs(cx - river(cz)) < half(cz) + 3) { cx = w.x - fz * side * 7; cz = w.z + fx * side * 7; } if (camp) camps.push({ x: cx, y: clip.h(cx, cz), z: cz });
      const cart = ['trade', 'aid', 'founding', 'mend'].includes(c.kind); c.who.forEach((id, i) => { const p = s.people[id]; if (!p) return; if (camp) { const a = i / c.who.length * 6.283 + c.id; return add(p, { x: cx + Math.cos(a) * 1.7, z: cz + Math.sin(a) * 1.7, yaw: Math.atan2(Math.cos(a), Math.sin(a)), sit: 1, party: c, doing: 'camp' }); } const back = i * 1.7 + (cart && i > 0 ? 2.4 : 0), out = (i % 2 ? 0.55 : -0.35) + 0.8 * side; add(p, { x: w.x - fx * back - fz * out, z: w.z - fz * back + fx * out, yaw: w.yaw, gear: c.kind === 'raid' || c.kind === 'war' || c.kind === 'patrol' || p.job === 'guard' ? GEAR.spear : cart && i === 0 ? GEAR.none : GEAR.pack, party: c, doing: c.kind }); });
      if (cart && carts.length < 10) { const x = camp ? cx + 2.6 : w.x - fx * 1.6 - fz * (-0.35 + 0.8 * side), z = camp ? cz + 1 : w.z - fz * 1.6 + fx * (-0.35 + 0.8 * side); carts.push({ x, z, y: ground(x, z), yaw: w.yaw }); }
    }
    for (const r of setting.roads) if (r.crossing) s.roads[r.id].post.forEach((id, i) => { const p = s.people[id], g = r.gate, side = g[0] > river(g[1]) ? 1 : -1, night = day - Math.floor(day) > 0.7; if (!p || night && i % 2) return; const x = g[0] + side * (2.5 + 1.4 * i), z = g[1] + (i % 2 ? -2.4 : 2.6); add(p, { x, z, yaw: side > 0 ? Math.PI / 2 * -1 + i * 0.5 : Math.PI / 2 + i * 0.5, gear: GEAR.spear, doing: 'post', road: r.id }); });
    for (const h of homes) if (Math.hypot(h.x - eye.x, h.z - eye.z) < seen + 90) for (const p of world.at(h.id)) if (!p.away) { const o = this.#inPlace(p, world, day); if (o) add(p, o); }
    list.sort((a, b) => a.d - b.d); this.#meet(list, dt, world, st, playing); this.crowd.show(list, dt); this.list = list; this.carts = carts; this.camps = camps;
  }
  // Stand by someone and they look up; stay, and they say what is on their mind.
  #meet(list, dt, world, st, playing) {
    let who = null, best = 3.1; for (const o of list) { const d = Math.hypot(o.x - st.x, o.z - st.z); if (d < 7 && o.doing !== 'child' || d < 4) { const a = wrap(Math.atan2(-(st.x - o.x), -(st.z - o.z)) - o.yaw); o.look = Math.abs(a) < 2 ? -a : 0; if (d < best && playing) { best = d; who = o; } } }
    const slow = Math.hypot(st.x - (this.px ?? st.x), st.z - (this.pz ?? st.z)) < 0.9 * dt + 1e-4; this.px = st.x; this.pz = st.z; this.quiet = Math.max(0, this.quiet - dt); this.near = who && slow ? this.near + dt : 0; if (!who) { this.now = null; return; }
    if (this.near > 0.7 && this.quiet <= 0) { const n = this.said.get(who.id) ?? 0, line = talk(world, who, n); this.said.set(who.id, n + 1); this.now = who.id; this.quiet = 4.5 + line.length * 0.045; this.onSay?.(line, this.quiet - 0.4, who); }
    if (this.now === who.id && !who.party) { who.work = 0; who.yaw = who.sit ? who.yaw : Math.atan2(-(st.x - who.x), -(st.z - who.z)); who.look = 0; }
  }
}
