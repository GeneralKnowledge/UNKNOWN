// One beach and everyone on it. This is the server: it alone says where a turtle is, who was eaten and who got away.
// It runs the same in Node with hundreds on the line, and inside a page when somebody plays alone.
import { HOME, NESTS, SIDE, nest, ground, covered, beat, thingsAt, away } from './beach.js';
import {
  STEP,
  DIVE,
  BITE,
  NEST,
  LAND,
  SWIM,
  AIR,
  STUN,
  HELD,
  DEAD,
  SAFE,
  newborn,
  move,
  launch,
} from './move.js';
import { packSnap, readInput, packVoice, VERSION, INPUT, VOICE } from './wire.js';
import { Gull, Crab, Seal, beak, CARRY } from './hunters.js';
import { Near, hearers } from 'base/net/near.js';

const R = (a, b) => a + (b - a) * Math.random(),
  hyp = Math.hypot,
  IDLE = { x: 0, z: 0, bits: 0 },
  CELL = 12,
  OWED = 15;
export const EARSHOT = 36,
  VOICES = 7,
  CALLS = 6; // how far a voice carries, how many can be heard at once, how many set calls there are
const SEND = 3; // steps between two sendings to the same player: ten a second
export const clean = s =>
  [
    ...String(s ?? '')
      .normalize('NFC')
      .replace(/[^\p{L}\p{N}\p{P}\p{Zs}]/gu, '')
      .trim(),
  ]
    .slice(0, 16)
    .join('') || 'Hatchling';

export class Room {
  // hatch: seconds in the nest. run: longest a round may last. keen: how soon the gull is hungry again. most: players.
  constructor({ hatch = 12, run = 420, end = 13, keen = 1, most = 300, gulls = 0, solo = false } = {}) {
    Object.assign(this, {
      hatch,
      run,
      end,
      keen,
      most,
      solo,
      wantGulls: gulls,
      now: 0,
      tick: 0,
      players: new Map(),
      crawling: new Set(),
      cells: new Map(),
      eggs: [],
      gulls: [],
      beasts: [],
      next: 1,
      round: 0,
      order: 0,
      late: [],
      focus: { x: -200, z: 0 },
      log: [],
    });
    this.near = new Near([
      { r: 46, every: 1, most: 48 },
      { r: 130, every: 4, most: 90 },
      { r: 900, every: 12, most: 500 },
    ]);
    this.cost = 0;
    this.#begin();
  }
  full() {
    let n = 0;
    for (const p of this.players.values()) if (!p.bot) n++;
    return n >= this.most;
  }
  status() {
    return {
      game: 'Turtle Day',
      players: [...this.players.values()].filter(p => !p.bot).length,
      led: [...this.players.values()].filter(p => p.bot).length,
      most: this.most,
      round: this.round,
      phase: this.phase,
      left: Math.round(this.left),
      crawling: this.crawling.size,
      tickMs: +this.cost.toFixed(2),
    };
  }

  // ---- players
  join(send) {
    let id = this.next;
    while (this.players.has(id) || id === 0) id = (id % 65000) + 1;
    this.next = (id % 65000) + 1;
    const p = {
      ...newborn(),
      id,
      send,
      name: 'Hatchling',
      look: [0, 0, 0],
      opus: false,
      ready: false,
      queue: [],
      ack: 0,
      last: IDLE,
      idle: 0,
      bits: 0,
      free: 0,
      need: 1,
      by: null,
      born: 0,
      hunted: -99,
      loud: -99,
      bit: -99,
      dodge: 0,
      bites: 0,
      watch: 0,
      stats: {},
      said: 0,
      codec: true,
      bot: false,
    };
    p.state = DEAD;
    this.players.set(id, p);
    return { player: p, hear: m => this.#hear(p, m), leave: () => this.#leave(p) };
  }
  #leave(p) {
    if (this.players.get(p.id) !== p) return;
    this.#drop(p);
    this.players.delete(p.id);
    this.crawling.delete(p);
    this.news({ t: 'gone', id: p.id });
  }
  #hear(p, m) {
    if (m instanceof Uint8Array) {
      if (m[0] === INPUT) {
        const r = readInput(m);
        if (r)
          for (const [i, s] of r.steps.entries()) {
            const n = (r.first + i) & 65535,
              ahead = (n - p.got) & 65535;
            if (p.got !== undefined && (ahead === 0 || ahead > 32767)) continue;
            p.got = n;
            const l = Math.hypot(s.x, s.z);
            if (l > 1) {
              s.x /= l;
              s.z /= l;
            }
            p.queue.push({ n, ...s });
            if (p.queue.length > 20) p.queue.shift();
          }
      } else if (m[0] === VOICE && m.length > 4 && m.length < 700) this.#voice(p, m[1], m.subarray(2));
      return;
    }
    if (m.t === 'hello' && !p.ready) {
      if (m.v !== VERSION) {
        p.send(JSON.stringify({ t: 'old' }));
        return;
      }
      const l = Array.isArray(m.look) ? m.look : [];
      p.name = clean(m.name);
      p.look = [0, 1, 2].map(i => Math.max(0, Math.min(15, l[i] | 0)));
      p.opus = m.opus === true;
      p.ready = true;
      p.said = this.now;
      p.ghost = m.ghost === true; // a ghost only looks on, and nobody is told of it
      p.send(
        JSON.stringify({
          t: 'welcome',
          id: p.id,
          now: this.now,
          solo: this.solo,
          ...this.#stage(),
          all: [...this.players.values()].filter(q => q.ready && !q.ghost).map(q => this.#card(q)),
          holes: this.holes,
        }),
      );
      if (p.ghost) return;
      this.news({ t: 'came', p: this.#card(p) }, p);
      if (this.phase === 'hatch' || (this.phase === 'run' && this.left > this.run * 0.45)) this.#lay(p); // too late in the round: watch, and hatch in the next
    } else if (!p.ready) return;
    else if (m.t === 'call' && !p.ghost && p.state !== DEAD && this.now - p.said > 0.7) {
      p.said = this.now;
      p.loud = this.now;
      const n = Math.max(0, Math.min(CALLS - 1, m.n | 0));
      for (const q of this.players.values())
        if (q.ready && hyp(this.#ear(q).x - p.x, this.#ear(q).z - p.z) < 70)
          q.send(JSON.stringify({ t: 'call', id: p.id, n }));
    } else if (m.t === 'watch') p.watch = m.id | 0;
    else if (m.t === 'ping') p.send(JSON.stringify({ t: 'pong', c: +m.c || 0 }));
  }
  #card(p) {
    return { id: p.id, name: p.name, look: p.look, bot: p.bot };
  }
  #stage() {
    return { phase: this.phase, left: +this.left.toFixed(2), run: this.run, round: this.round };
  }
  #ear(p) {
    return p.state >= DEAD ? (this.players.get(p.watch) ?? p) : p;
  }
  news(m, but) {
    const s = JSON.stringify(m);
    for (const p of this.players.values()) if (p.ready && p !== but) p.send(s);
    this.log.push(m);
    if (this.log.length > 60) this.log.shift();
  }
  // The living hear the living; those who are out are heard only by others who are out.
  #voice(p, codec, data) {
    if (!p.ready || codec > 1) return;
    const n = Math.floor(this.now);
    if (p.vt !== n) {
      p.vt = n;
      p.vn = 0;
    }
    if (++p.vn > 60) return;
    if (p.ghost) return;
    const out = p.state === DEAD,
      at = this.#ear(p);
    if (!out) p.loud = this.now;
    const l = hearers({ x: at.x, z: at.z }, this.players.values(), EARSHOT, 40, q =>
        q !== p && q.ready && (!out || q.state >= DEAD) ? this.#ear(q) : null,
      ),
      m = packVoice(codec, data, p.id);
    let all = true;
    for (const q of l) {
      q.hears ??= new Map();
      for (const [k, t] of q.hears) if (this.now - t > 0.6) q.hears.delete(k);
      if (!q.hears.has(p.id) && q.hears.size >= VOICES) continue;
      q.hears.set(p.id, this.now);
      if (codec === 1 && !q.opus) {
        all = false;
        continue;
      }
      if (!q.opus) all = false;
      q.send(m);
    }
    if (all !== p.codec && this.now - (p.ct ?? -9) > 1) {
      p.codec = all;
      p.ct = this.now;
      p.send(JSON.stringify({ t: 'codec', opus: all }));
    } // somebody near cannot play Opus: speak plainer
  }
  stat(p, k, n = 1) {
    p.stats[k] = (p.stats[k] ?? 0) + n;
  }

  // ---- a round
  #begin() {
    this.round++;
    this.phase = 'hatch';
    this.left = this.hatch;
    this.order = 0;
    this.home = 0;
    this.out = 0;
    this.hatched = 0;
    this.crawling.clear();
    this.late.length = 0;
    this.first = null;
    this.fire = 7;
    this.gulls = [];
    this.eggs = [];
    for (let i = 0; i < 60; i++) this.#plant(true);
    this.beasts = [];
    let id = 1;
    for (let i = 0; i < 13; i++) {
      for (let k = 0; k < 40; k++) {
        const x = R(-215, -28),
          z = R(-160, 160);
        if (covered(x, z) || this.beasts.some(b => hyp(b.x - x, b.z - z) < 28)) continue;
        this.beasts.push(new Crab(this, id++, x, z));
        break;
      }
    }
    for (const [x, z] of [
      [76, -28],
      [80, 62],
      [84, -112],
      [108, 14],
      [116, 116],
      [138, -62],
      [146, 48],
    ])
      this.beasts.push(new Seal(this, id++, x, z));
    this.holes = this.beasts.filter(b => !b.seal).map(b => [+b.x.toFixed(1), +b.z.toFixed(1)]);
    for (const p of this.players.values()) if (p.ready && !p.ghost) this.#lay(p);
    this.news({ t: 'round', ...this.#stage(), holes: this.holes });
  }
  #lay(p) {
    const n = nest(this.order++ + this.round * 131),
      again = p.state;
    Object.assign(p, newborn({ x: n.x, y: ground(n.x, n.z), z: n.z, yaw: n.yaw }), {
      free: 0,
      need: 1,
      by: null,
      hunted: -99,
      bit: -99,
      loud: -99,
      stats: {},
      upAt: null,
      dodge: 0,
      born: this.now,
      began: this.now,
      watch: 0,
      bites: 0,
    });
    this.hatched++;
    if (this.phase === 'run') this.#hatch(p, R(1.2, 2));
    p.send(JSON.stringify({ t: 'laid', ...this.#stage(), holes: this.holes, again: again === DEAD }));
  }
  #hatch(p, after = 0) {
    this.late.push([
      this.now + after,
      () => {
        if (!this.players.has(p.id) || p.state !== NEST) return;
        this.crawling.add(p);
        p.born = this.now;
        const a = p.yaw;
        launch(p, -Math.sin(a) * 2.4, 6.5, -Math.cos(a) * 2.4, 0);
        this.news({ t: 'hatch', id: p.id });
      },
    ]);
  }
  #plant(early) {
    for (let i = 0; i < 20; i++) {
      const x = R(NESTS[1] + (early ? 26 : 10), -26),
        z = R(-165, 165);
      let bad = false;
      for (const t of thingsAt(x, z)) if (away(t, x, z) < 2) bad = true;
      if (bad || this.around(x, z, 10).length) continue;
      this.eggs.push({ x, z, fuse: 0 });
      return;
    }
  }
  #close() {
    this.phase = 'end';
    this.left = this.end;
    const L = [...this.players.values()].filter(p => p.ready && p.stats),
      top = (k, least) => {
        let b = null;
        for (const p of L) if ((p.stats[k] ?? 0) >= least && (!b || p.stats[k] > b.stats[k])) b = p;
        return b && { id: b.id, name: b.name, n: Math.round(b.stats[k]) };
      };
    this.news({
      t: 'end',
      left: this.end,
      home: this.home,
      of: this.hatched,
      first: this.first,
      awards: {
        flown: top('flown', 12),
        hunted: top('dives', 2),
        helper: top('helped', 1),
        blown: top('blown', 2),
        breakfast: this.breakfast ?? null,
      },
    });
    this.breakfast = null;
  }

  // ---- what can happen to a turtle
  hold(p, by, how) {
    if (p.state === HELD) this.#drop(p);
    p.state = HELD;
    p.by = by;
    p.free = 0;
    p.need = (how === 'gull' ? 1 : 0.6) + 0.35 * p.bites++;
    p.dig = p.under = 0;
    p.stun = 0;
    p.upAt = { x: p.x, z: p.z };
    this.news({ t: 'grab', who: p.id, by: how, gull: how === 'gull' ? by.id : undefined });
  }
  #drop(p) {
    if (p.by) {
      const b = p.by;
      p.by = null;
      b.loose();
    }
  }
  free(p, why, by) {
    if (p.state !== HELD) return;
    const b = p.by;
    p.by = null;
    launch(
      p,
      (b.vx ?? 0) * 0.5 + R(-3, 3),
      4,
      (b.vz ?? 0) * 0.5 + R(-3, 3),
      p.y - ground(p.x, p.z) > 4 ? 1 : 0.2,
    );
    p.hunted = this.now;
    b.loose();
    this.news({ t: 'free', who: p.id, why, by: by?.id });
  }
  die(p, how) {
    p.state = DEAD;
    p.by = null;
    p.watch = 0;
    this.crawling.delete(p);
    this.out++;
    this.breakfast ??= { id: p.id, name: p.name, how };
    this.news({ t: 'dead', id: p.id, how, left: this.crawling.size, x: +p.x.toFixed(1), z: +p.z.toFixed(1) });
  }
  around(x, z, r) {
    const L = [],
      a = Math.floor((x - r) / CELL),
      b = Math.floor((x + r) / CELL),
      c = Math.floor((z - r) / CELL),
      d = Math.floor((z + r) / CELL);
    for (let i = a; i <= b; i++)
      for (let j = c; j <= d; j++) {
        const q = this.cells.get(i * 1000 + j);
        if (q) for (const t of q) if ((t.x - x) ** 2 + (t.z - z) ** 2 < r * r) L.push(t);
      }
    return L;
  }
  #boom(e) {
    const near = this.around(e.x, e.z, 11.5);
    for (const t of near) {
      if (
        t.state === HELD ||
        (t.state === SWIM && t.under > 0.7) ||
        (t.state === AIR && t.y > ground(t.x, t.z) + 4)
      )
        continue;
      const dx = t.x - e.x,
        dz = t.z - e.z,
        d = hyp(dx, dz) || 0.1,
        k = (1 - d / 12.5) * (t.dig > 0.7 ? 0.35 : 1) * R(0.85, 1.25),
        a = R(-0.5, 0.5),
        ux = (dx * Math.cos(a) - dz * Math.sin(a)) / d,
        uz = (dx * Math.sin(a) + dz * Math.cos(a)) / d;
      launch(t, ux * (4 + 11 * k), 5 + 13 * k, uz * (4 + 11 * k), 0.6 + 1.1 * k);
      t.blownAt = this.now;
      t.upAt = { x: t.x, z: t.z };
      this.stat(t, 'blown');
    }
    for (const g of this.gulls)
      if (hyp(g.x - e.x, g.z - e.z) < 13 && g.y < ground(e.x, e.z) + 13) {
        if (g.prey) this.free(g.prey, 'egg');
        g.mark = null;
        g.set(6, 2);
        g.vy = 16;
      }
    this.news({ t: 'boom', x: +e.x.toFixed(1), z: +e.z.toFixed(1), n: near.length });
  }
  #bite(p) {
    // help whoever is caught near by, or put someone back on their feet
    if (this.now - (p.nip ?? -9) < 0.4) return;
    p.nip = this.now;
    let best = null,
      d0 = 1e9;
    for (const h of [...this.gulls, ...this.beasts]) {
      if (!h.prey || h.prey === p) continue;
      const y = h instanceof Gull ? h.y - 4.6 : h.y;
      const d = Math.min(hyp(h.x - p.x, h.z - p.z), hyp(h.prey.x - p.x, h.prey.z - p.z));
      if (d < (h.seal ? 8 : 5.5) && Math.abs(y - p.y) < 3.5 && d < d0) {
        d0 = d;
        best = h;
      }
    }
    if (best) {
      best.prey.free += 0.26;
      p.bit = this.now;
      this.stat(p, 'nips');
      this.news({ t: 'nip', id: p.id, who: best.prey.id });
      if (best.prey.free >= best.prey.need) {
        this.stat(p, 'helped');
        this.free(best.prey, 'friend', p);
      }
      return;
    }
    for (const t of this.around(p.x, p.z, 2.6))
      if (t !== p && t.state === STUN) {
        t.stun = 0;
        t.state = LAND;
        this.stat(p, 'helped');
        this.news({ t: 'flip', id: p.id, who: t.id });
        return;
      }
  }

  // ---- time
  step() {
    const t0 = performance.now(),
      dt = STEP;
    this.now += dt;
    this.tick++;
    this.left -= dt;
    this.cells.clear();
    let fx = 0,
      fz = 0,
      n = 0;
    for (const p of this.crawling) {
      const k = Math.floor(p.x / CELL) * 1000 + Math.floor(p.z / CELL),
        q = this.cells.get(k);
      q ? q.push(p) : this.cells.set(k, [p]);
      if (p.x < 60) {
        fx += p.x;
        fz += p.z;
        n++;
      }
    }
    if (n) {
      const k = dt * 0.4;
      this.focus.x += (fx / n - this.focus.x) * k;
      this.focus.z += (fz / n - this.focus.z) * k;
    }
    if (this.late.length) {
      const due = this.late.filter(l => l[0] <= this.now);
      if (due.length) {
        this.late = this.late.filter(l => l[0] > this.now);
        for (const l of due) l[1]();
      }
    }
    for (const p of this.players.values()) this.#player(p);
    this.#crowd();
    if (this.phase === 'run') {
      for (const g of this.gulls) g.step(dt);
      for (const b of this.beasts) b.step(dt);
      for (const p of this.crawling)
        if (p.state === HELD) {
          p.free = Math.max(0, p.free - 0.05 * dt);
          if (p.free >= p.need) this.free(p, 'wriggle');
        }
      if (this.tick % 6 === 0)
        for (const e of this.eggs)
          if (!e.fuse && Math.random() < 0.16) {
            const l = this.around(e.x, e.z, 3.4);
            if (l.some(t => t.state === LAND && this.now - t.born > 5)) this.#light(e);
          }
      if (this.tick % 30 === 0 && Math.random() < 0.1 && this.eggs.length) {
        const e = this.eggs[Math.floor(Math.random() * this.eggs.length)];
        if (!e.fuse && this.around(e.x, e.z, 30).length) this.#light(e);
      } // some go off by themselves
      for (const e of this.eggs)
        if (e.fuse && (e.fuse -= dt) <= 0) {
          e.gone = true;
          this.#boom(e);
        }
      if (this.eggs.some(e => e.gone)) {
        const old = this.eggs.filter(e => e.gone && !e.fired).length;
        this.eggs = this.eggs.filter(e => !e.gone);
        for (let i = 0; i < old; i++)
          this.late.push([this.now + 18, () => this.phase === 'run' && this.#plant()]);
      }
      if ((this.fire -= dt) < 0) this.#barrage();
      const flock =
        this.wantGulls ||
        (this.crawling.size > 200 ? 4 : this.crawling.size > 120 ? 3 : this.crawling.size > 55 ? 2 : 1);
      if (this.gulls.length < flock && this.left < this.run - 5)
        this.gulls.push(new Gull(this, this.gulls.length + 1));
      if (this.left <= 0 || (!this.crawling.size && this.hatched && !this.late.length)) {
        this.left <= 0 && this.news({ t: 'late', n: this.crawling.size });
        this.#close();
      }
    } else if (this.left <= 0) {
      if (this.phase === 'end') this.#begin();
      else if (!this.players.size) this.left = this.hatch;
      else {
        this.phase = 'run';
        this.left = this.run;
        this.news({ t: 'run', ...this.#stage() });
        let i = 0;
        for (const p of this.players.values())
          if (p.state === NEST) this.#hatch(p, i++ ? R(0, Math.min(4, this.players.size * 0.08)) : 0);
      }
    }
    for (const p of this.players.values())
      if (p.ready && !p.bot && (this.tick + p.id) % SEND === 0) this.#tell(p);
    this.cost += (performance.now() - t0 - this.cost) * 0.02;
  }
  // The beach is full of last year's eggs, and once a crowd is on it they go off all along it, in salvos. Always a fuse to run
  // from, and nobody who has just been thrown is thrown again at once.
  #barrage() {
    const L = [...this.crawling].filter(t => t.x < 14),
      full = Math.min(1, this.crawling.size / 120);
    this.fire = (R(0.5, 1.5) / (0.35 + 0.65 * full)) * (Math.sin(this.now * 0.35) > 0.2 ? 0.55 : 1.3);
    if (!L.length) return;
    const real = L.filter(t => !t.bot),
      who = real.length && Math.random() < 0.3 ? real : L,
      t = who[Math.floor(Math.random() * who.length)];
    const x = Math.min(26, t.x + R(-6, 28)),
      z = Math.max(-SIDE + 8, Math.min(SIDE - 8, t.z + R(-20, 20)));
    if (this.around(x, z, 9).some(q => this.now - (q.blownAt ?? -99) < 9)) return;
    const e = { x, z, fuse: 0, fired: true };
    this.eggs.push(e);
    this.#light(e);
  }
  #light(e) {
    e.fuse = 1.5;
    this.news({ t: 'fuse', x: +e.x.toFixed(1), z: +e.z.toFixed(1), s: e.fuse });
  }
  #player(p) {
    // One step of input each step, two when they have piled up. Each step of the world earns one step of movement and no more
    // than half a second is ever owed, so a rough line catches up and nobody runs faster by sending more. When none has come
    // for half a second the world goes on without it.
    p.owed = Math.min(OWED, (p.owed ?? 0) + 1);
    let n = Math.min(p.owed, p.queue.length > 3 ? 2 : 1);
    if (!p.queue.length) {
      p.idle += STEP;
      if (p.idle < 0.5) return;
      p.last = IDLE;
    } else p.idle = 0;
    do {
      p.owed--;
      const q = p.queue.shift(),
        was = p.bits;
      if (q) {
        p.last = q;
        p.ack = q.n;
      }
      const i = p.last;
      p.bits = i.bits;
      if (p.state >= DEAD) continue;
      if (p.state === HELD) {
        if (i.bits & DIVE && !(was & DIVE)) p.free += 0.05;
        p.was = i.bits;
        continue;
      }
      if (i.bits & BITE && !(was & BITE)) this.#bite(p);
      const s = p.state;
      move(p, i, this.now);
      if (p.landed && p.upAt) {
        const d = hyp(p.x - p.upAt.x, p.z - p.upAt.z);
        p.stats.flown = Math.max(p.stats.flown ?? 0, d);
        if (p.landed > 5) this.news({ t: 'thud', id: p.id, d: Math.round(d) });
        p.upAt = null;
      }
      if (p.state === SWIM && p.x > 6 && !p.stats.wet) {
        p.stats.wet = 1;
        this.news({ t: 'wet', id: p.id });
      }
      if (p.x > HOME && p.state === SWIM) {
        p.state = SAFE;
        this.crawling.delete(p);
        this.home++;
        const e = { id: p.id, name: p.name, s: Math.round(this.now - p.began), n: this.home };
        this.first ??= e;
        this.news({ t: 'home', ...e, left: this.crawling.size });
      }
    } while (--n > 0 && p.queue.length);
  }
  #crowd() {
    // they shoulder each other aside, but gently; one led by the computer makes way for a player
    for (const [k, a] of this.cells)
      for (const o of [0, 1, 999, 1000, 1001]) {
        const b = this.cells.get(k + o);
        if (!b) continue;
        for (let i = 0; i < a.length; i++)
          for (let j = o ? 0 : i + 1; j < b.length; j++) {
            const p = a[i],
              q = b[j],
              dx = q.x - p.x,
              dz = q.z - p.z,
              d = dx * dx + dz * dz;
            if (
              d > 0.72 ||
              d < 1e-6 ||
              (p.state !== LAND && p.state !== SWIM && p.state !== STUN) ||
              (q.state !== LAND && q.state !== SWIM && q.state !== STUN)
            )
              continue;
            const l = Math.sqrt(d),
              s = ((0.85 - l) * 0.09) / l,
              a1 = p.bot === q.bot ? 1 : p.bot ? 2 : 0,
              a2 = 2 - a1;
            p.x -= dx * s * a1;
            p.z -= dz * s * a1;
            q.x += dx * s * a2;
            q.z += dz * s * a2;
          }
      }
  }
  #tell(p) {
    const at = this.#ear(p),
      turn = ((this.tick + p.id) / SEND) | 0;
    this.list ??= [];
    if (this.listAt !== this.tick) {
      this.listAt = this.tick;
      this.list = [...this.players.values()].filter(q => q.ready && q.state !== DEAD);
    }
    const turtles = this.near.pick(at, this.list, turn, null),
      beasts = this.beasts.filter(b => {
        const d = hyp(b.x - at.x, b.z - at.z);
        return d < 60 || (d < 220 && (turn + b.id) % 4 === 0);
      });
    p.send(
      packSnap({
        now: this.now,
        ack: p.ack,
        me: p,
        free: p.free,
        need: p.need,
        gulls: this.gulls.map(g => ({ ...g, target: g.prey?.id ?? g.target })),
        beasts,
        turtles,
      }),
    );
  }
}
