// The people of a world as someone walking through sees them: where each one is this moment and what they are at. The world
// (base/world.js) says who they are, where they live, what work they do and who is on the road. This only gives it a body.
import { Crowd, GEAR, WEAR } from './crowd.js';
import { colours } from './homes.js';
import { hash, smooth } from './random.js';
import { talk } from './talk.js';

const SLOT = 0.03,
  KIND = { human: 0, machine: 2, old: 3 },
  FIGHTS = new Set([
    'raid',
    'assault',
    'taken',
    'skirmish',
    'robbed',
    'feud',
    'rising',
    'fight at the crossing',
  ]),
  wrap = a => a - 6.2831853 * Math.round(a / 6.2831853);
const LOOK = {
  farmer: [1, 0, GEAR.tool],
  woodcutter: [1, 0, GEAR.tool],
  digger: [1, 0, GEAR.tool],
  gatherer: [0.35, 0, GEAR.basket],
  guard: [0, 0, GEAR.spear],
  merchant: [0, 0, GEAR.none],
  'keeping watch': [0, 0, GEAR.spear],
  'by the fire': [0, 1, GEAR.none],
};
export class People {
  // land: { up(x, z) what is underfoot there, posts: [{ world, road, at(i) }] where crossings are kept, clear(x, z) whether one can camp there }. day: seconds in one.
  constructor(stage, homes, land, { day = 1800, max = 72 } = {}) {
    Object.assign(this, {
      stage,
      homes,
      land,
      secs: day,
      near: 0,
      quiet: 0,
      list: [],
      fray: new Map(),
      lying: [],
      heard: new Map(),
      said: new Map(),
    });
    this.crowd = new Crowd(stage, {
      max,
      uFolk: homes.U.uFolk,
      uFire: homes.U.uFire,
      uBounce: homes.U.uBounce,
    });
  }
  // A place to be, for someone doing something during one stretch of the day.
  #spot(p, h, doing, k) {
    const r = i => hash(p.id, k, 880 + i),
      a = r(1) * 6.283;
    switch (doing) {
      case 'farmer': {
        if (!h.fields.length) return [h.store.x + 3, h.store.z, 1];
        const f = h.fields[p.id % h.fields.length],
          g = h.fields.filter(q => q.used),
          q = g.length ? g[p.id % g.length] : f,
          u = (r(2) - 0.5) * 1.7 * q.w,
          v = (r(3) - 0.5) * 1.7 * q.d;
        return [q.x + u * q.c + v * q.s, q.z - u * q.s + v * q.c, 1];
      }
      case 'woodcutter': {
        if (k % 3 === 0) return [h.pile.x + 1.6, h.pile.z + (r(2) - 0.5) * 2, 1];
        const b =
            (h.side > 0 ? 0 : Math.PI) +
            (hash(p.id, Math.floor(k / 3), 890) - 0.5) * 2.4 +
            (Math.PI / 2) * (p.id % 2 ? 1 : -1) * 0.8,
          q = 60 + 14 * r(3);
        return [Math.cos(b) * q, Math.sin(b) * q, 1];
      }
      case 'digger':
        return [h.dig.x + Math.cos(a) * 2.3, h.dig.z + Math.sin(a) * 2, 1];
      case 'gatherer': {
        const b = p.id * 1.3 + k * 0.35,
          q = 48 + 16 * r(2);
        return [Math.cos(b) * q, Math.sin(b) * q, 1];
      }
      case 'guard':
      case 'keeping watch': {
        const b = p.id * 2.1 + k * 0.7;
        return [Math.cos(b) * 39, Math.sin(b) * 39, 0];
      }
      case 'merchant':
        return [h.store.x + Math.cos(a) * 3, h.store.z + Math.sin(a) * 3, 0];
      case 'by the fire': {
        const b = ((p.id * 0.618) % 1) * 6.283;
        return [Math.cos(b) * 2.75, Math.sin(b) * 2.75, 0];
      }
      case 'child':
        return [Math.cos(a) * (5 + 14 * r(2)), Math.sin(a) * (5 + 14 * r(2)), 0];
      case 'leader':
        return k % 2 ? [Math.cos(a) * 7, Math.sin(a) * 7, 0] : [Math.cos(a) * 24, Math.sin(a) * 24, 0];
      case 'asleep':
      case 'ill': {
        const m =
          h.plots[
            (p.partner ? Math.min(p.id, p.partner) : p.parents[0] ? Math.min(...p.parents) : p.id) %
              Math.max(1, Math.min(h.plots.length, h.drawn ?? 3))
          ];
        return [m.x - Math.sin(m.yaw) * (m.d / 2 + 0.3), m.z - Math.cos(m.yaw) * (m.d / 2 + 0.3), 0];
      }
      default:
        return [Math.cos(a) * 9, Math.sin(a) * 9, 0];
    }
  }
  #inPlace(p, h, world, day) {
    const rite = world.rite?.(p, day);
    if (rite) return this.#rite(p, h, rite, day);
    h.drawn = world.s.places[p.home].houses;
    const off = hash(p.id, 1, 895) * SLOT,
      k = Math.floor((day + off) / SLOT),
      t0 = k * SLOT - off,
      fire = q => (q.k === undefined ? q.doing : 'by the fire'),
      now = fire(world.where(p, t0 + 1e-4)),
      was = fire(world.where(p, t0 - SLOT * 0.5));
    if (now === 'travelling' || was === 'travelling') return null;
    const A = this.#spot(p, h, was, k - 1),
      B = this.#spot(p, h, now, k),
      dx = B[0] - A[0],
      dz = B[1] - A[1],
      far = Math.hypot(dx, dz),
      gone = (day - t0) * this.secs,
      v = Math.max(1.25, far / (SLOT * this.secs * 0.8)),
      u = far < 0.05 ? 1 : Math.min(1, (gone * v) / far);
    let x = A[0] + dx * u,
      z = A[1] + dz * u;
    const inside = now === 'asleep' || now === 'ill';
    if (u >= 1 && inside) {
      if (!this.fray.has(this.id(world, p))) return null;
      return { x: h.x + x, z: h.z + z, yaw: 0, gear: (LOOK[p.job] ?? [0, 0, GEAR.none])[2], doing: now };
    } // hurt or roused from bed, they are still about
    if (u < 1) {
      for (const m of h.plots.slice(0, h.drawn)) {
        const c = Math.cos(m.yaw),
          s = Math.sin(m.yaw),
          ex = x - m.x,
          ez = z - m.z,
          a = ex * c - ez * s,
          b = ex * s + ez * c,
          W = m.w / 2 + 0.5,
          D = m.d / 2 + 0.6;
        if (Math.abs(a) < W && Math.abs(b) < D && !(inside && u > 0.9)) {
          const q =
            D - Math.abs(b) < W - Math.abs(a) ? [a, Math.sign(b || 1) * D] : [Math.sign(a || 1) * W, b];
          x = m.x + q[0] * c + q[1] * s;
          z = m.z - q[0] * s + q[1] * c;
        }
      }
      const e = Math.hypot(x, z);
      if (e < 2.2 && now !== 'by the fire') {
        x *= 2.2 / (e || 1);
        z *= 2.2 / (e || 1);
      }
    }
    const yaw =
        u < 1 ? Math.atan2(-dx, -dz) : now === 'by the fire' ? Math.atan2(x, z) : hash(p.id, k, 896) * 6.283,
      L = LOOK[now] ?? [0, 0, GEAR.none];
    return {
      x: h.x + x,
      z: h.z + z,
      yaw,
      work: u >= 1 && B[2] ? L[0] : 0,
      sit: u >= 1 ? L[1] : 0,
      gear: L[2],
      doing: now,
    };
  }
  // On the way to where their people go at night, or back from it; nobody sees them while they are there.
  #rite(p, h, { k, back, way, doing }, day) {
    if (k >= 1) return null;
    const long = way.reduce(
        (a, q, i) => a + (i ? Math.hypot(q[0] - way[i - 1][0], q[1] - way[i - 1][1]) : 0),
        0,
      ),
      at = m => {
        m = Math.max(0, Math.min(long, m));
        for (let i = 1; ; i++) {
          const A = way[i - 1],
            B = way[i],
            l = Math.hypot(B[0] - A[0], B[1] - A[1]);
          if (m <= l || i === way.length - 1)
            return [A[0] + ((B[0] - A[0]) * m) / l, A[1] + ((B[1] - A[1]) * m) / l];
          m -= l;
        }
      };
    const a = at(k * long - 1.2),
      b = at(k * long + 1.2),
      c = at(k * long),
      s = back ? -1 : 1,
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      off = (p.id % 2 ? 0.45 : -0.45) * smooth(1, 0.95, k),
      [fx, fz] = this.#spot(p, h, 'by the fire', 0),
      e = 1 - smooth(0, 0.14, k);
    return {
      x: c[0] - ((b[1] - a[1]) / l) * off + (h.x + fx - way[0][0]) * e,
      z: c[1] + ((b[0] - a[0]) / l) * off + (h.z + fz - way[0][1]) * e,
      yaw: Math.atan2(-(b[0] - a[0]) * s, -(b[1] - a[1]) * s),
      work: 0,
      sit: 0,
      gear: GEAR.none,
      doing,
      light: p.id % 3 === 0,
    };
  }
  // How someone looks: whose colours, how old, and what a people puts on those who guard it.
  look(world, p, o = {}) {
    const a = world.age(p),
      kin = world.kin(p),
      d = world.def(p.folk),
      old = kin === 'old',
      tall =
        a < 16
          ? 0.42 + 0.56 * smooth(0, 16, a)
          : (old ? 1.22 : kin === 'machine' ? 1.04 : 0.94) + 0.12 * hash(p.id, 2, 897),
      arms = p.job === 'guard' || (p.job === 'leader' && d.chooses === 'strength'),
      steel = d.arms ?? 0.5;
    let gear = o.gear ?? GEAR.none,
      wear = 0;
    if (arms || o.armed) {
      if ((gear === GEAR.none && o.armed) || gear === GEAR.spear)
        gear = hash(p.id, 5, 897) < steel * 0.7 ? GEAR.sword : GEAR.spear;
      if (hash(p.id, 6, 897) < steel) wear += WEAR.helmet;
      if (hash(p.id, 7, 897) < steel - 0.2) wear += WEAR.plates;
    }
    return {
      id: (world.tag ?? 0) * 1e5 + p.id,
      p,
      world,
      tall,
      folk: p.dye ?? colours(world, p.folk).dye,
      tone: hash(p.id, 3, 897),
      hood: d.robe ? 4 : KIND[kin] || +(d.hoods || hash(p.id, 4, 897) < 0.3),
      stoop: kin === 'human' ? 0.02 + 0.28 * smooth(52, 74, a) + (p.health < 0.6 ? 0.15 : 0) : 0,
      work: 0,
      sit: 0,
      ...o,
      gear,
      wear,
    };
  }
  // Everyone near enough to be seen, and the carts and fires of those on the road.
  update(dt, day, st, playing) {
    const { eye } = this.stage,
      { up } = this.land,
      list = [],
      carts = [],
      camps = [],
      seen = 260,
      worlds = (this.worlds = [...new Set(this.homes.list.map(h => h.world))]),
      add = (world, p, o) => {
        const d = Math.hypot(o.x - eye.x, o.z - eye.z);
        if (d > seen || world.age(p) < 1.5) return;
        list.push({ ...this.look(world, p, o), d, y: up(o.x, o.z) });
      };
    for (const world of worlds) {
      const { s } = world;
      this.#listen(world, day);
      for (const c of s.parties) {
        const w = world.along(c, day),
          d = Math.hypot(w.x - eye.x, w.z - eye.z);
        if (d > seen + 40) continue;
        const fx = -Math.sin(w.yaw),
          fz = -Math.cos(w.yaw),
          camp = w.still && !world.abroad(),
          side = c.free ? 0.15 : hash(c.id, 1, 898) > 0.5 ? 1 : -1;
        let cx = w.x + fz * side * 7,
          cz = w.z - fx * side * 7;
        if (this.land.clear && !this.land.clear(cx, cz)) {
          cx = w.x - fz * side * 7;
          cz = w.z + fx * side * 7;
        }
        if (camp) camps.push({ x: cx, y: up(cx, cz), z: cz });
        const cart = ['trade', 'aid', 'founding', 'mend'].includes(c.kind);
        c.who.forEach((id, i) => {
          const p = s.people[id];
          if (!p) return;
          if (camp) {
            const a = (i / c.who.length) * 6.283 + c.id;
            return add(world, p, {
              x: cx + Math.cos(a) * 1.7,
              z: cz + Math.sin(a) * 1.7,
              yaw: Math.atan2(Math.cos(a), Math.sin(a)),
              sit: 1,
              party: c,
              doing: 'camp',
            });
          }
          const back = i * 1.7 + (cart && i > 0 ? 2.4 : 0),
            out = (i % 2 ? 0.55 : -0.35) + 0.8 * side,
            armed = c.kind === 'raid' || c.kind === 'war' || c.kind === 'patrol' || c.kind === 'band';
          add(world, p, {
            x: w.x - fx * back - fz * out,
            z: w.z - fz * back + fx * out,
            yaw: w.yaw,
            armed,
            gear: armed || p.job === 'guard' ? GEAR.spear : cart && i === 0 ? GEAR.none : GEAR.pack,
            party: c,
            doing: c.kind,
          });
        });
        if (cart && carts.length < 10) {
          const x = camp ? cx + 2.6 : w.x - fx * 1.6 - fz * (-0.35 + 0.8 * side),
            z = camp ? cz + 1 : w.z - fz * 1.6 + fx * (-0.35 + 0.8 * side);
          carts.push({ x, z, y: up(x, z), yaw: w.yaw });
        }
      }
    }
    const night = day - Math.floor(day) > 0.7;
    for (const g of this.land.posts ?? [])
      g.world().s.roads[g.road].post.forEach((id, i) => {
        const p = g.world().s.people[id];
        if (p && !(night && i % 2))
          add(g.world(), p, { ...g.at(i), gear: GEAR.spear, doing: 'post', road: g.road });
      });
    for (const h of this.homes.list)
      if (Math.hypot(h.x - eye.x, h.z - eye.z) < seen + 90)
        for (const p of h.world.at(h.id))
          if (!p.away) {
            const o = this.#inPlace(p, h, h.world, day);
            if (o) add(h.world, p, o);
          }
    this.more?.(add, day, seen); // whoever else a game has about, who live in no village
    for (const f of this.fray.values())
      if (f.dies) add(f.world, f.p, { x: f.x, z: f.z, yaw: f.yaw, armed: true, gear: GEAR.spear });
    this.#fight(list, dt, st, playing);
    this.lying = this.lying.filter(l => day - l.day < 1.2);
    for (const l of this.lying) {
      const d = Math.hypot(l.x - eye.x, l.z - eye.z);
      if (d < seen)
        list.push({
          ...l.how,
          d,
          x: l.x,
          y: up(l.x, l.z),
          z: l.z,
          yaw: l.yaw,
          work: 0,
          sit: 0,
          down: true,
          dead: true,
        });
    }
    list.sort((a, b) => a.d - b.d);
    this.#meet(list, dt, st, playing);
    this.crowd.show(list, dt);
    this.list = list;
    this.carts = carts;
    this.camps = camps;
  }

  // ---------------------------------------------------------------- blows
  // A fight that happens in the world while someone is there to see it is fought out in front of them, and its dead are left lying until the next day.
  #listen(world, day) {
    const { eye } = this.stage,
      last = this.heard.get(world) ?? 0,
      { log, people } = world.s;
    if (!log.length) return;
    this.heard.set(world, log.at(-1).id);
    if (log.at(-1).id === last) return;
    for (let i = log.length - 1; i >= 0 && log[i].id > last; i--) {
      const e = log[i];
      if (!FIGHTS.has(e.kind) || world.day - e.day > 1) continue;
      const h = this.homes.list.find(h => h.world === world && h.id === e.place),
        at = e.at && Array.isArray(e.at) ? e.at : h && [h.x, h.z];
      if (!at || Math.hypot(at[0] - eye.x, at[1] - eye.z) > 240) continue;
      const a = hash(e.id, 1, 899) * 6.283,
        R = e.at ? 0 : 17,
        X = at[0] + Math.cos(a) * R,
        Z = at[1] + Math.sin(a) * R,
        spot = k => [X + Math.cos(k * 2.4) * (1.5 + k * 0.7), Z + Math.sin(k * 2.4) * (1.5 + k * 0.7)];
      const fell = log.filter(o => o.kind === 'died' && o.why.includes(e.id)).map(o => o.who[0]),
        shown = last && e.sides;
      fell.forEach(
        (o, k) => people[o] && !shown && this.lie(world, people[o], ...spot(k), world.day - (last ? 0 : 0.3)),
      );
      if (!last) continue;
      const c = world.s.parties.find(c => c.last === e.id),
        A = (e.sides?.[0] ?? c?.who ?? []).map(i => people[i]).filter(Boolean),
        B = (
          e.sides
            ? e.sides[1].map(i => people[i]).filter(Boolean)
            : e.at
              ? world.s.parties
                  .filter(o => o !== c && o.last === e.id)
                  .flatMap(o => o.who)
                  .map(i => people[i])
              : h
                ? world.fighters(h.id).filter(p => p.folk !== c?.folk)
                : []
        ).slice(0, 6),
        n = Math.min(A.length, B.length);
      for (let k = 0; k < Math.max(A.length, B.length) && n; k++) {
        const p = A[k % A.length],
          q = B[k % B.length],
          [x, z] = spot(k);
        if (A[k]) this.brawl(world, p, q, x, z, fell.includes(p.id));
        if (B[k]) this.brawl(world, q, p, x + 1.2, z + 0.5, fell.includes(q.id));
      }
    }
  }
  id(world, p) {
    return (world.tag ?? 0) * 1e5 + p.id;
  }
  // dies: the world has already said so. They fight for a while, and then fall.
  brawl(world, p, foe, x, z, dies = false) {
    const was = this.list.find(o => o.id === this.id(world, p));
    if (was) {
      x = was.x;
      z = was.z;
    }
    this.fray.set(this.id(world, p), {
      world,
      p,
      dies,
      x,
      z,
      yaw: 0,
      mode: 'fight',
      foe: this.id(world, foe),
      t: 0,
      next: Math.random(),
      end: dies ? 6 + 9 * Math.random() : 16 + 8 * Math.random(),
    });
  }
  lie(world, p, x, z, day = world.day, yaw = hash(p.id, 9, 899) * 6.283) {
    this.fray.delete(this.id(world, p));
    if (!this.lying.some(l => l.how.p === p && l.how.world === world))
      this.lying.push({ how: this.look(world, p, { armed: p.job === 'guard' }), x, z, yaw, day: day + 0.0 });
    if (this.lying.length > 16) this.lying.shift();
  }
  // Everyone near who is on the side of whoever was struck: some come at the one who did it, the others run.
  alarm(world, folk, x, z, r = 32) {
    for (const o of this.list)
      if (o.world === world && o.p.folk === folk && !o.dead && Math.hypot(o.x - x, o.z - z) < r)
        this.rouse(o);
  }
  rouse(o, how) {
    const k = o.id,
      was = this.fray.get(k);
    if (was && was.foe === 'you' && was.mode !== 'back') return;
    const age = o.world.age(o.p),
      brave =
        o.p.job === 'guard' ||
        o.p.job === 'leader' ||
        o.world.kin(o.p) === 'machine' ||
        (o.p.bold > 0.55 && age < 60);
    this.fray.set(k, {
      x: o.x,
      z: o.z,
      yaw: o.yaw,
      mode: how ?? (age > 15 && brave && o.p.health > 0.35 ? 'fight' : 'flee'),
      foe: 'you',
      t: 0,
      next: 0.6 + Math.random(),
      end: 40,
    });
  }
  // A blow from the one who is playing. Returns who it reached, if anyone. Children are never reached.
  struck(st, yaw, reach, hurt) {
    let who = null,
      best = reach;
    for (const o of this.list) {
      if (o.dead || o.world.age(o.p) < 16) continue;
      const dx = o.x - st.x,
        dz = o.z - st.z,
        d = Math.hypot(dx, dz),
        a = Math.abs(wrap(Math.atan2(-dx, -dz) - yaw));
      if (d < best && (a < 0.85 || d < 0.7)) {
        best = d;
        who = o;
      }
    }
    if (!who) return null;
    const { world, p } = who,
      led = Object.values(world.s.folks).some(F => F.leader === p.id),
      stop = who.wear >= WEAR.plates ? 0.55 : who.wear ? 0.8 : 1,
      down = this.fray.get(who.id)?.mode === 'down',
      dead = world.strike(p, hurt * stop * (down ? 2 : 1));
    this.alarm(world, p.folk, st.x, st.z);
    if (dead) {
      this.lie(world, p, who.x, who.z, world.s.hour / 24, who.yaw);
      this.onDeath?.(who, led);
    } else {
      const f = this.fray.get(who.id);
      if (f) {
        f.back = 0.35;
        f.bx = (who.x - st.x) / (best || 1);
        f.bz = (who.z - st.z) / (best || 1);
        if (p.health < 0.28) {
          f.mode = 'down';
          f.t = 0;
        }
      }
    }
    return { who, dead, led };
  }
  #fight(list, dt, st, playing) {
    const at = new Map(list.map(o => [o.id, o])),
      { up } = this.land;
    for (const o of list)
      if (
        playing &&
        !this.fray.has(o.id) &&
        o.d < 20 &&
        (o.p.job === 'guard' || (o.party && ['raid', 'war', 'patrol', 'band'].includes(o.party.kind))) &&
        (o.world.you(o.p.folk) < -0.45 ||
          (o.world.def(o.p.folk).wants.apart && o.d < 9 && o.world.you(o.p.folk) < 0.2)) &&
        !st.out
      )
        this.rouse(o, 'fight');
    this.hunted = 0;
    for (const [id, f] of this.fray) {
      const o = at.get(id);
      f.t += dt;
      if (!o || (o.p.dead && !f.dies) || f.t > f.end + 30) {
        this.fray.delete(id);
        continue;
      }
      if (f.dies && f.t > f.end) {
        this.lie(f.world, f.p, f.x, f.z, f.world.s.hour / 24, f.yaw);
        o.d = 1e9;
        continue;
      }
      let tx = o.x,
        tz = o.z,
        v = 0;
      const foe = f.foe === 'you' ? st : (this.fray.get(f.foe) ?? at.get(f.foe)),
        D = foe ? Math.hypot(foe.x - f.x, foe.z - f.z) : 99;
      o.doing = f.mode === 'fight' ? 'fighting' : f.mode;
      if (f.gear === undefined)
        f.gear =
          o.gear === GEAR.spear || o.gear === GEAR.sword || o.gear === GEAR.tool
            ? o.gear
            : hash(o.p.id, 5, 897) < 0.5
              ? GEAR.sword
              : GEAR.tool;
      if (f.mode === 'fight') {
        if (!foe || D > 45 || f.t > f.end || (f.foe === 'you' && st.out)) f.mode = 'back';
        else {
          if (f.foe === 'you') this.hunted++;
          tx = foe.x;
          tz = foe.z;
          v = D > 1.65 ? 4.1 : 0;
          o.gear = f.gear;
          f.yaw = Math.atan2(-(foe.x - f.x), -(foe.z - f.z));
          o.work = D < 2.6 ? 1 : 0;
          if (D < 2 && f.next - dt < 0.45) {
            f.wind = 0.45;
          }
          o.wind = f.wind;
          if (D < 2 && (f.next -= dt) < 0) {
            f.wind = 0;
            f.next = 1.1 + 0.9 * Math.random();
            if (f.foe === 'you') {
              o.x = f.x;
              o.z = f.z;
              this.onBlow?.(o, (o.world.kin(o.p) === 'old' ? 0.26 : 0.13) * (0.7 + 0.6 * Math.random()));
            } else if (foe) {
              foe.back = 0.25;
              foe.bx = (foe.x - f.x) / D;
              foe.bz = (foe.z - f.z) / D;
              this.onClash?.(f.x, f.z);
            }
          }
        }
      }
      if (f.mode === 'flee') {
        if (f.t > 14 || D > 60) f.mode = 'back';
        else {
          tx = f.x + ((f.x - st.x) / (D || 1)) * 9 + Math.sin(id + f.t) * 3;
          tz = f.z + ((f.z - st.z) / (D || 1)) * 9;
          v = 4.7;
        }
      }
      if (f.mode === 'down') {
        o.down = true;
        if (f.t > 20) {
          f.mode = 'flee';
          f.t = 0;
        }
      }
      if (f.mode === 'back') {
        v = 1.5;
        if (Math.hypot(tx - f.x, tz - f.z) < 0.6 || f.t > f.end + 25) {
          this.fray.delete(id);
          continue;
        }
      }
      o.stung = f.back > 0;
      if (f.back > 0) {
        f.back -= dt;
        f.x += f.bx * 2.6 * dt;
        f.z += f.bz * 2.6 * dt;
      } else if (v) {
        let dx = tx - f.x,
          dz = tz - f.z;
        const d = Math.hypot(dx, dz) || 1;
        dx /= d;
        dz /= d;
        for (const [k, g] of this.fray)
          if (k !== id) {
            const a = f.x - g.x,
              b = f.z - g.z,
              e = Math.hypot(a, b);
            if (e < 1.1 && e > 0.01) {
              dx += (a / e) * 0.8;
              dz += (b / e) * 0.8;
            }
          }
        const go = Math.min(v * dt, d);
        f.x += dx * go;
        f.z += dz * go;
        if (f.mode !== 'fight') f.yaw = Math.atan2(-dx, -dz);
      }
      o.x = f.x;
      o.z = f.z;
      o.y = up(f.x, f.z);
      o.yaw = f.yaw;
      o.sit = 0;
      o.fray = f.mode;
      if (f.mode !== 'fight') o.work = 0;
    }
  }
  // Stand by someone and they look up; stay, and they say what is on their mind.
  #meet(list, dt, st, playing) {
    let who = null,
      best = 3.1;
    for (const o of list) {
      if (o.dead) continue;
      const d = Math.hypot(o.x - st.x, o.z - st.z);
      if ((d < 7 && o.doing !== 'child') || d < 4) {
        const a = wrap(Math.atan2(-(st.x - o.x), -(st.z - o.z)) - o.yaw);
        o.look = Math.abs(a) < 2 ? -a : 0;
        if (d < best && playing && !o.fray) {
          best = d;
          who = o;
        }
      }
    }
    const slow = Math.hypot(st.x - (this.px ?? st.x), st.z - (this.pz ?? st.z)) < 0.9 * dt + 1e-4;
    this.px = st.x;
    this.pz = st.z;
    this.quiet = Math.max(0, this.quiet - dt);
    this.near = who && slow ? this.near + dt : 0;
    if (!who) {
      this.now = null;
      return;
    }
    if (this.near > 0.7 && this.quiet <= 0) {
      const n = this.said.get(who.id) ?? 0,
        line = who.world.talk?.(who, n) ?? talk(who.world, who, n);
      this.said.set(who.id, n + 1);
      this.now = who.id;
      this.quiet = 4.5 + line.length * 0.045;
      this.onSay?.(line, this.quiet - 0.4, who);
    }
    if (this.now === who.id && !who.party && !who.fray) {
      who.work = 0;
      who.yaw = who.sit ? who.yaw : Math.atan2(-(st.x - who.x), -(st.z - who.z));
      who.look = 0;
    }
  }
}
