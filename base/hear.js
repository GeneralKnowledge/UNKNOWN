// Sound that finds its way through doorways. A noise in another room is heard from the last doorway it came
// through, as far off as the walk is long, and duller for every closed door and every turn on the way.
// Knows nothing about any game: rooms are ids, and a graph says what doors each has.
//
// graph.doors(room): [{ x, y, z, to, door, open }]: where each doorway is in that room's own space, the room and
// door behind it, and how open it is, 0 to 1. Rooms need not share a space, or make sense together.

// The way a sound takes from source to ear, both { room, x, y, z }. Null when it is too far to hear.
// Gives metres walked, how many shut doors it passed (shut, in whole doors), how many doorways (doors), and
// where it seems to come from (at), in the ear's room.
export function carry(graph, source, ear, { reach = 60, wall = 14, most = 400 } = {}) {
  if (source.room === ear.room)
    return {
      metres: Math.hypot(source.x - ear.x, source.y - ear.y, source.z - ear.z),
      shut: 0,
      doors: 0,
      at: [source.x, source.y, source.z],
      first: -1,
    };
  const queue = [
      {
        room: ear.room,
        x: ear.x,
        y: ear.y,
        z: ear.z,
        cost: 0,
        metres: 0,
        shut: 0,
        doors: 0,
        first: -1,
        at: null,
      },
    ],
    done = new Set();
  let best = null;
  for (let n = 0; queue.length && n < most; n++) {
    let k = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i].cost < queue[k].cost) k = i;
    const p = queue.splice(k, 1)[0];
    if (best && p.cost >= best.cost) break;
    const key = p.room + ':' + p.in;
    if (done.has(key)) continue;
    done.add(key);
    if (p.room === source.room && p.doors) {
      const m = Math.hypot(source.x - p.x, source.y - p.y, source.z - p.z),
        c = p.cost + m;
      if (!best || c < best.cost) best = { ...p, cost: c, metres: p.metres + m };
    }
    graph.doors(p.room).forEach((d, i) => {
      if (i === p.in) return;
      const m = Math.hypot(d.x - p.x, d.y - p.y, d.z - p.z),
        shut = 1 - d.open,
        cost = p.cost + m + wall * shut;
      if (cost > reach + wall * 2) return;
      const o = graph.doors(d.to)[d.door];
      queue.push({
        room: d.to,
        in: d.door,
        x: o.x,
        y: o.y,
        z: o.z,
        cost,
        metres: p.metres + m,
        shut: p.shut + shut,
        doors: p.doors + 1,
        first: p.doors ? p.first : i,
        at: p.doors ? p.at : [d.x, d.y, d.z],
      });
    });
  }
  return best && best.metres <= reach
    ? { metres: best.metres, shut: best.shut, doors: best.doors, at: best.at, first: best.first }
    : null;
}

export class Ears {
  // out: where to play. verb: a reverb to share, if there is one.
  constructor(ctx, out, verb, graph, { hrtf = !matchMedia('(pointer:coarse)').matches } = {}) {
    Object.assign(this, { ctx, out, verb, graph, hrtf });
    this.voices = new Set();
    this.ear = { room: null, x: 0, y: 0, z: 0, yaw: 0 };
    this.due = 0;
  }
  // A place to play something from: connect sources to .in. It follows the doors until stop(). near: metres at which it is at full strength.
  voice(source, { gain = 1, near = 2, reach = 60 } = {}) {
    const c = this.ctx,
      v = {
        source,
        gain,
        near,
        reach,
        in: c.createGain(),
        dull: c.createBiquadFilter(),
        loud: c.createGain(),
        place: c.createPanner(),
        wet: c.createGain(),
      };
    v.dull.type = 'lowpass';
    v.loud.gain.value = 0;
    Object.assign(v.place, {
      panningModel: this.hrtf ? 'HRTF' : 'equalpower',
      distanceModel: 'linear',
      rolloffFactor: 0,
    });
    v.wet.gain.value = 0;
    v.in.connect(v.dull);
    v.dull.connect(v.loud);
    v.loud.connect(v.place);
    v.place.connect(this.out);
    if (this.verb) {
      v.loud.connect(v.wet);
      v.wet.connect(this.verb);
    }
    v.stop = (after = 0) => {
      v.until = c.currentTime + after;
    };
    this.voices.add(v);
    this.#tune(v, true);
    return v;
  }
  // Every frame; it only does the sums eight times a second.
  update(dt, ear) {
    Object.assign(this.ear, ear);
    if ((this.due -= dt) > 0) return;
    this.due = 0.12;
    for (const v of this.voices) {
      if (v.until !== undefined && this.ctx.currentTime > v.until) {
        v.in.disconnect();
        v.place.disconnect();
        v.wet.disconnect();
        this.voices.delete(v);
      } else this.#tune(v);
    }
  }
  #tune(v, now) {
    const t = this.ctx.currentTime,
      set = (p, x) => (now ? p.setValueAtTime(x, t) : p.setTargetAtTime(x, t, 0.09)),
      w = (v.way = carry(this.graph, v.source, this.ear, { reach: v.reach }));
    if (!w) {
      set(v.loud.gain, 0);
      return;
    }
    const e = this.ear,
      dx = w.at[0] - e.x,
      dy = w.at[1] - (e.y + 1.6),
      dz = w.at[2] - e.z,
      C = Math.cos(e.yaw),
      S = Math.sin(e.yaw),
      x = dx * C - dz * S,
      z = dx * S + dz * C,
      l = Math.hypot(x, dy, z),
      k = l < 0.3 ? 0 : 1 / l; // turned so that ahead is -z, as the listener has it
    const P = v.place;
    if (P.positionX) {
      set(P.positionX, x * k);
      set(P.positionY, dy * k);
      set(P.positionZ, k ? z * k : -1);
    } else P.setPosition(x * k, dy * k, k ? z * k : -1);
    const g =
      (v.gain / (1 + Math.max(0, w.metres - v.near) / (v.near * 1.6))) * 0.5 ** w.shut * 0.88 ** w.doors;
    set(v.loud.gain, g);
    set(v.dull.frequency, Math.max(170, (15000 * 0.16 ** w.shut * 0.72 ** w.doors) / (1 + w.metres / 45)));
    set(v.wet.gain, Math.min(0.9, 0.15 + 0.12 * w.doors + w.metres / 70));
  }
}
