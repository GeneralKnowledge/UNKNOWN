// Things somebody has built with their own hands, drawn as far as they have got: a plan of pegs and string, then what stands of it. What
// there is, whose it is and who lives in it is in the ledger (ledger.js); this draws what is near and says what can be bumped into.
import { Mason } from './blocks.js';
import { house, cart, STONE, DAUB, WOOD, THATCH, STRAW, GLOW, BURNT, EARTH, IRON } from './homes.js';
import { hash } from './random.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  part = (k, a, b) => clamp((k - a) / (b - a));
function pegs(b, w, d) {
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      b.block((x * w) / 2, -0.2, (z * d) / 2, 0.09, 0.85, 0.09, { mat: WOOD, solid: false });
  for (const s of [-1, 1]) {
    b.block(0, 0.5, (s * d) / 2, w, 0.025, 0.025, { mat: STRAW, solid: false });
    b.block((s * w) / 2, 0.5, 0, 0.025, 0.025, d, { mat: STRAW, solid: false });
  }
}
function logs(b, x, z, n, yaw = 0) {
  for (let i = 0; i < Math.min(n, 12); i++) {
    const row = i % 4,
      up = Math.floor(i / 4);
    b.block(
      x + Math.cos(yaw) * (row - 1.5 + up * 0.4) * 0.34,
      up * 0.28 - 0.05,
      z - Math.sin(yaw) * (row - 1.5 + up * 0.4) * 0.34,
      0.3,
      0.28,
      2.6,
      { mat: WOOD, yaw, tx: 0.8, solid: i === 1 },
    );
  }
}
function fence(b, pts, h, gap) {
  for (let i = 1; i < pts.length; i++) {
    const [x0, z0] = pts[i - 1],
      [x1, z1] = pts[i],
      L = Math.hypot(x1 - x0, z1 - z0),
      n = Math.round(L / 2.2),
      yaw = Math.atan2(-(z1 - z0), x1 - x0);
    for (let k = 0; k < n; k++) {
      if (gap?.(i, k, n)) continue;
      const u = (k + 0.5) / n,
        x = x0 + (x1 - x0) * u,
        z = z0 + (z1 - z0) * u,
        y = h(x, z),
        y1 = h(x + (x1 - x0) / n, z + (z1 - z0) / n);
      b.block(
        x0 + ((x1 - x0) * k) / n,
        h(x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n) - 0.4,
        z0 + ((z1 - z0) * k) / n,
        0.13,
        1.45,
        0.13,
        { mat: WOOD, yaw, solid: false },
      );
      for (const q of [0.35, 0.8])
        b.block(x, y + q, z, L / n + 0.1, 0.1, 0.07, {
          mat: WOOD,
          yaw,
          roll: Math.atan2(y1 - y, L / n),
          solid: false,
        });
    }
  }
}
// Each kind: wood it takes, how much room it needs, and how it looks when it is `k` done. h(x, z): how high the ground is there, from where it stands.
export const WORKS = {
  fire: {
    name: 'a fire',
    wood: 1,
    room: 1.4,
    quick: true,
    draw(b, k, o) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.283;
        b.block(Math.cos(a) * 0.62, -0.1, Math.sin(a) * 0.62, 0.34, 0.27, 0.26, {
          mat: STONE,
          yaw: -a,
          tx: 0.8,
          tz: 0.8,
          solid: false,
        });
      }
      for (let i = 0; i < 4; i++)
        b.block(0, 0.04 + i * 0.05, 0, 0.8, 0.1, 0.11, {
          mat: o.lit === false ? BURNT : i % 2 ? GLOW : BURNT,
          yaw: i * 0.8,
          solid: false,
        });
      if (o.lit !== false)
        for (let i = 0; i < 5; i++) {
          const a = i * 1.257;
          b.block(Math.cos(a) * 0.2, 0.02, Math.sin(a) * 0.2, 0.07, 0.62, 0.07, {
            mat: BURNT,
            pitch: Math.sin(a) * -0.45,
            roll: Math.cos(a) * 0.45,
            solid: false,
          });
        }
    },
  },
  cabin: {
    name: 'a cabin',
    wood: 12,
    room: 5,
    w: 5.4,
    d: 4.4,
    draw(b, k, o) {
      const w = 5.4,
        d = 4.4,
        h = 2.35;
      if (k < 1) pegs(b, w + 0.6, d + 0.6);
      if (k < 1 && k > 0) logs(b, w / 2 + 1.7, 0, Math.ceil(6 * (1 - k)) + 1);
      if (k <= 0) return;
      const s = part(k, 0, 0.25);
      for (const [x, z, a, c] of [
        [0, -d / 2, w, 0.4],
        [0, d / 2, w, 0.4],
        [-w / 2, 0, 0.4, d],
        [w / 2, 0, 0.4, d],
      ])
        b.block(x, -0.9, z, a, 0.9 + 0.35 * s, c, { mat: STONE });
      const n = Math.floor(9 * part(k, 0.2, 0.72)),
        t = 0.25;
      for (let i = 0; i < n; i++) {
        const y = 0.35 + i * t * 0.98,
          long = i % 2 ? 0.35 : 0;
        b.block(0, y, d / 2, w + long, t, 0.24, { mat: WOOD, tz: 0.8 });
        for (const q of [-1, 1]) {
          const a = (w / 2 - 0.62) / 2 + long / 4;
          if (i < 8) b.block(q * (0.62 + a), y, -d / 2, a * 2, t, 0.24, { mat: WOOD, tz: 0.8 });
          else b.block((q * w) / 4, y, -d / 2, w / 2, t, 0.24, { mat: WOOD, tz: 0.8 });
          b.block((q * w) / 2, y, 0, 0.24, t, d + (i % 2 ? 0 : 0.35), { mat: WOOD, tx: 0.8 });
        }
      }
      if (k > 0.72) {
        const r = part(k, 0.72, 1),
          ridge = h + 0.35 + 1.55,
          rows = Math.ceil(7 * r);
        for (const q of [-1, 1])
          b.block(q * (w / 2 - 0.1), h + 0.3, 0, 0.18, 1.55, d, {
            mat: r > 0.4 ? WOOD : DAUB,
            tz: 0.02,
            solid: false,
          });
        b.block(0, ridge - 0.1, 0, w + 0.9, 0.18, 0.18, { mat: WOOD, solid: false });
        for (const q of [-1, 1])
          for (let i = 0; i < rows; i++) {
            const u = (i + 0.5) / 7;
            b.block(0, h + 0.12 + u * 1.75, q * (d / 2 + 0.5) * (1 - u), w + 0.9, 0.16, 0.56, {
              mat: THATCH,
              pitch: q * 0.62,
              solid: false,
            });
          }
        if (r >= 1)
          b.solidOnly([
            [-w / 2, h + 0.3, -d / 2],
            [w / 2, h + 0.3, -d / 2],
            [w / 2, h + 0.3, d / 2],
            [-w / 2, h + 0.3, d / 2],
            [-w / 2, ridge, -0.1],
            [w / 2, ridge, -0.1],
            [w / 2, ridge, 0.1],
            [-w / 2, ridge, 0.1],
          ]);
      }
      if (k >= 1) {
        b.block(-w / 2 + 1.0, 0.05, d / 2 - 1.05, 1.0, 0.4, 1.9, { mat: STRAW });
        b.block(w / 2 - 0.9, 0, d / 2 - 0.8, 1.1, 0.75, 0.7, { mat: WOOD });
        b.block(1.5, 1.2, -d / 2 - 0.02, 0.5, 0.5, 0.3, { mat: GLOW, solid: false });
        if (o.lives?.length) {
          logs(b, w / 2 + 1.2, 0.4, 7);
          for (let i = 0; i < 6; i++)
            b.block(-w / 2 - 1.8 + (i % 2) * 0.7, -0.1, -1.6 + i * 0.6, 0.35, 0.3, 0.35, {
              mat: i % 3 ? EARTH : STRAW,
              tx: 0.4,
              tz: 0.4,
              solid: false,
            });
        }
      }
    },
  },
  farm: {
    name: 'a farm',
    wood: 18,
    room: 13,
    w: 22,
    d: 18,
    draw(b, k, o, h) {
      if (k <= 0) return pegs(b, 22, 18);
      if (k < 1) pegs(b, 22, 18);
      const f = part(k, 0.6, 1),
        P = {
          x: -5.2,
          z: 4.6,
          yaw: 0,
          w: 6.2,
          d: 4.4,
          h: 2.3,
          seed: 0.35 + 0.3 * hash(Math.round(o.x), 3, 861),
        };
      if (k > 0.55) house(b, P, { gone: k < 0.8 ? 0.5 : 0 });
      else {
        logs(b, -5, 4.6, Math.ceil(10 * k) + 2);
        b.block(-5.2, -0.9, 4.6, 6.2, 0.9 + 0.4 * part(k, 0.1, 0.5), 4.4, { mat: STONE });
      }
      if (k > 0.3)
        for (let r = 0; r < 7; r++)
          for (let i = 0; i < 6; i++) {
            const x = 1.2 + r * 1.35,
              z = -7 + i * 2.4;
            b.block(x, h(x, z) - 0.22, z, 0.8, 0.34, 2.5, { mat: EARTH, tx: 0.5, solid: false });
            if (f > 0.5)
              for (let q = 0; q < 3; q++)
                b.block(
                  x + 0.15 * (q - 1),
                  h(x, z) + 0.08,
                  z - 0.8 + q * 0.8,
                  0.22,
                  0.45 + 0.35 * hash(r * 7 + i, q, 862),
                  0.22,
                  { mat: STRAW, tx: 0.3, tz: 0.3, solid: false },
                );
          }
      if (f > 0) {
        fence(
          b,
          [
            [-11, -9],
            [11, -9],
            [11, 9],
            [-11, 9],
            [-11, -9],
          ].slice(0, 2 + Math.ceil(3 * f)),
          h,
          (i, q, n) => i === 4 && Math.abs(q - n / 2) < 1.2,
        );
        b.block(-6, h(-6, -4.5) - 0.2, -4.5, 2.4, 2.2, 2.4, { mat: STRAW, tx: 0.75, tz: 0.75 });
        b.block(-6, h(-6, -4.5) + 2, -4.5, 1.9, 1, 1.9, { mat: STRAW, tx: 0.1, tz: 0.1, solid: false });
      }
    },
  },
  bridge: {
    name: 'a bridge',
    wood: 10,
    room: 3,
    draw(b, k, o) {
      // from one bank to the other: o.long metres, level at o.top above where it stands
      const L = o.long ?? 8,
        y = o.top ?? 0.4,
        n = Math.round(L / 0.42),
        m = Math.floor(n * part(k, 0.3, 0.9));
      if (k <= 0) return pegs(b, 2.4, L);
      for (const x of [-0.85, 0.85]) {
        b.block(x, y - 0.32, 0, 0.3, 0.3, L * part(k, 0, 0.3) + 0.2, { mat: WOOD, solid: k > 0.9 });
        for (const z of [-0.45, -0.15, 0.15, 0.45])
          if (k > 0.2) b.block(x, y - 3, z * L, 0.26, 2.9, 0.26, { mat: WOOD, solid: false });
      }
      for (let i = 0; i < m; i++)
        b.block(0, y - 0.04, -L / 2 + ((i + 0.5) * L) / n, 2.2, 0.09, 0.36, {
          mat: WOOD,
          yaw: (hash(i, 4, 863) - 0.5) * 0.04,
          solid: false,
        });
      if (k > 0.9) {
        b.solidOnly([
          [-1.1, y - 0.3, -L / 2],
          [1.1, y - 0.3, -L / 2],
          [1.1, y - 0.3, L / 2],
          [-1.1, y - 0.3, L / 2],
          [-1.1, y + 0.05, -L / 2],
          [1.1, y + 0.05, -L / 2],
          [1.1, y + 0.05, L / 2],
          [-1.1, y + 0.05, L / 2],
        ]);
        for (const e of [-1, 1])
          b.solidOnly([
            [-1.1, y - 1.5, e * (L / 2)],
            [1.1, y - 1.5, e * (L / 2)],
            [1.1, y - 1.5, e * (L / 2 + 1.6)],
            [-1.1, y - 1.5, e * (L / 2 + 1.6)],
            [-1.1, y + 0.05, (e * L) / 2],
            [1.1, y + 0.05, (e * L) / 2],
            [1.1, y - 0.75, e * (L / 2 + 1.6)],
            [-1.1, y - 0.75, e * (L / 2 + 1.6)],
          ]);
        for (const x of [-1.05, 1.05]) {
          for (let i = 0; i <= 4; i++)
            b.block(x, y - 0.1, (i / 4 - 0.5) * L, 0.1, 1.1, 0.1, { mat: WOOD, solid: false });
          b.block(x, y + 0.9, 0, 0.08, 0.08, L, { mat: WOOD, solid: false });
        }
      }
    },
  },
  stump: {
    name: 'a stump',
    wood: 0,
    room: 0.8,
    draw(b, k, o) {
      const r = o.r ?? 0.45;
      b.pillar(0, -0.5, 0, r * 1.25, r, 0.95, { mat: WOOD });
      b.block(0, 0.42, 0, r * 1.3, 0.06, r * 1.3, { mat: STRAW, yaw: 0.5, solid: false });
      for (let i = 0; i < 6; i++) {
        const a = i * 1.1 + (o.yaw ?? 0);
        b.block(Math.cos(a) * r * 1.9, 0, Math.sin(a) * r * 1.9, 0.2, 0.05, 0.1, {
          mat: STRAW,
          yaw: a * 2,
          solid: false,
        });
      }
    },
  },
  grain: {
    name: 'spilt grain',
    wood: 0,
    room: 0.6,
    draw(b, k, o, h) {
      for (let i = 0; i < 7; i++) {
        const x = hash(i, 1, 866) * 1.6 - 0.8,
          z = hash(i, 2, 866) * 1.6 - 0.8;
        b.block(x, h(x, z) - 0.02, z, 0.16 + 0.2 * hash(i, 3, 866), 0.07, 0.14, {
          mat: STRAW,
          yaw: i,
          tx: 0.5,
          tz: 0.5,
          solid: false,
        });
      }
    },
  },
  // What is left of a cart that was robbed, with whatever is still on it, and where a gang lives: a fire, two lean-tos and what they took.
  wreck: {
    name: 'a broken cart',
    wood: 0,
    room: 2,
    draw(b, k, o) {
      let n = 0;
      for (const g in o.load ?? {}) n += o.load[g];
      cart(b, 0, 0, 0, 0, { broken: true });
      for (let i = 0; i < Math.min(8, Math.ceil(n / 3)); i++)
        b.block(
          -1.1 + (i % 4) * 0.55,
          -0.02 + Math.floor(i / 4) * 0.3,
          1.5 + (i % 2) * 0.35,
          0.5,
          0.36,
          0.55,
          { mat: i % 3 ? STRAW : WOOD, yaw: i, tx: 0.75, tz: 0.8, solid: false },
        );
      for (let i = 0; i < 5; i++)
        b.block(hash(i, 1, 865) * 5 - 2.5, 0, hash(i, 2, 865) * 5 - 2.5, 0.5, 0.05, 0.09, {
          mat: WOOD,
          yaw: i * 1.7,
          solid: false,
        });
    },
  },
  camp: {
    name: 'a camp',
    wood: 0,
    room: 6,
    draw(b, k, o, h) {
      WORKS.fire.draw(b, 1, {});
      for (const [x, z, yaw] of [
        [-3.6, -1.6, 1.1],
        [3.4, -2.2, -1.0],
        [0.4, 4.2, 3.1],
      ]) {
        const c = Math.cos(yaw),
          s = Math.sin(yaw),
          at = (u, v, w) => [x + u * c + w * s, h(x, z) + v, z - u * s + w * c];
        for (const u of [-1.1, 1.1]) {
          const [X, Y, Z] = at(u, 0, 0.7);
          b.block(X, Y - 0.2, Z, 0.1, 1.75, 0.1, { mat: WOOD, yaw, solid: false });
        }
        const [X, Y, Z] = at(0, 0.05, -0.35);
        b.block(X, Y, Z, 2.7, 0.1, 2.6, { mat: THATCH, yaw, pitch: -0.72, solid: false });
        const [p, q, r] = at(0, 0, -0.1);
        b.block(p, q, r, 1.9, 0.14, 1.0, { mat: STRAW, yaw, solid: false });
      }
      const n = Math.min(12, Math.ceil((o.hoard ?? 0) / 3));
      for (let i = 0; i < n; i++)
        b.block(
          4.4 + (i % 4) * 0.6,
          h(4.4, 1.5) - 0.05 + Math.floor(i / 8) * 0.4,
          1.2 + (Math.floor(i / 4) % 2) * 0.62,
          0.52,
          0.45,
          0.55,
          { mat: i % 3 === 0 ? WOOD : STRAW, tx: 0.85, tz: 0.85, yaw: i * 0.4 },
        );
      for (let i = 0; i < 9; i++)
        b.block(-5 + hash(i, 3, 865) * 10, h(0, 0) - 0.03, -5 + hash(i, 4, 865) * 10, 0.12, 0.08, 0.3, {
          mat: i % 2 ? WOOD : STONE,
          yaw: i,
          solid: false,
        });
    },
  },
  house: {
    name: 'a house',
    wood: 14,
    room: 5,
    w: 6,
    d: 4.6,
    draw(b, k, o) {
      const P = {
        x: 0,
        z: 0,
        yaw: 0,
        w: 5.6,
        d: 4.4,
        h: 2.3,
        seed: 0.3 + 0.4 * hash(Math.round(o.x), 5, 861),
      };
      if (k < 1) {
        pegs(b, 6.2, 5);
        if (k > 0) {
          logs(b, 4.4, 0, Math.ceil(8 * (1 - k)) + 1);
          b.block(0, -0.9, 0, 5.6, 0.9 + 0.7 * part(k, 0, 0.5), 4.4, { mat: STONE });
        }
        if (k > 0.5) house(b, P, { gone: 0.95 - 0.6 * part(k, 0.5, 1) });
      } else house(b, P, {});
    },
  },
};
export class Works {
  // homes: Homes, whose materials and list of drawn things are used. ground(x, z): how high the ground is.
  constructor(homes, ledger, ground) {
    Object.assign(this, { homes, ledger, ground, near: [], sigs: new Map(), wait: 0 });
  }
  tend(dt, at, day, all) {
    if ((this.wait -= dt) > 0 && !all) return;
    this.wait = 0.4;
    const { homes } = this,
      book = this.ledger(),
      keep = new Set();
    this.near = [...book.made(at.x, at.z, 420), ...(this.also?.(at) ?? [])].sort(
      (a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z),
    );
    let left = all ? 99 : 1;
    for (const o of this.near) {
      const id = 'work' + o.id;
      keep.add(id);
      const sig = [
        Math.round(o.done * 20),
        o.load ? Object.values(o.load).reduce((a, v) => a + v, 0) | 0 : 0,
        Math.ceil((o.hoard ?? 0) / 3),
        o.lives?.length ? 1 : 0,
        o.lit === false ? 0 : 1,
        o.long,
      ].join();
      if (this.sigs.get(id) === sig || left <= 0) continue;
      left--;
      this.sigs.set(id, sig);
      this.draw(id, o);
    }
    for (const id of [...this.sigs.keys()])
      if (!keep.has(id)) {
        homes.drop(id);
        this.sigs.delete(id);
      }
    for (const id in book.s.made) {
      const o = book.s.made[id];
      if (o.kind === 'fire' && day - o.day > 0.55) {
        if (o.lit !== false) {
          o.lit = false;
          book.touch();
        }
        if (day - o.day > 20) book.raze(id);
      } else if (o.kind === 'wreck' && day - o.day > 25) book.raze(id);
    }
  }
  draw(id, o) {
    const y = o.y ?? this.ground(o.x, o.z),
      c = Math.cos(o.yaw),
      s = Math.sin(o.yaw),
      b = new Mason(hash(Math.round(o.x), Math.round(o.z), 864)),
      k = WORKS[o.kind];
    k.draw(b, o.done, o, (x, z) => this.ground(o.x + x * c + z * s, o.z - x * s + z * c) - y);
    this.homes.thing(id, { x: o.x, y, z: o.z, yaw: o.yaw }, b, {
      reach: Math.max(k.room + 2, (o.long ?? 0) / 2 + 3),
    });
  }
  // Fires that burn within r of a place.
  fires(x, z, r) {
    return this.near.filter(o => o.kind === 'fire' && o.lit !== false && Math.hypot(o.x - x, o.z - z) < r);
  }
}
