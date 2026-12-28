// Adjoining. An endless building, walked through one door at a time. The three layers meet only here:
// topology.js (which door leads where), rooms.js (what rooms look like), and what people know and did: atlas.js, works.js.
import * as THREE from 'base/vendor/three.module.min.js';
import { Indoors, Bakery, pack, ALBEDO, DOOR } from 'base/indoors.js';
import { Shell } from 'base/shell.js';
import { Walker } from 'base/walker.js';
import { Bench, show } from 'base/bench.js';
import { Tour } from 'base/tour.js';
import { Topology } from './topology.js';
import { KINDS, WARDS } from './catalogue.js';
import { build, look, leaf, figure, words } from './rooms.js';
import { Atlas } from './atlas.js';
import { MapSheet } from './map.js';
import { Halls } from './sound.js';
import { Works, CARRY } from './works.js';
import { Tend, letterSign } from './tend.js';

const $ = id => document.getElementById(id),
  T = new Topology(),
  works = new Works(T),
  stage = new Indoors($('view')),
  bakery = new Bakery(),
  letter = i => String.fromCharCode(65 + i),
  TAU = Math.PI * 2;
const st = { room: T.home, x: 0, y: 0, z: 4, yaw: 0, pitch: 0, t: 0 },
  body = new Walker(st);
body.walk = 2.7;
body.jog = 4.9;
const TIDE = 600;
let tide = 0,
  marks = {},
  torch = 'auto',
  torchK = 0; // restless doors may change every ten minutes of play

// ---------------------------------------------------------------- what the map may ask
const names = id => {
  const r = T.room(id, 0),
    a = T.address(id),
    w = WARDS[r.theme],
    c = look(r).dado,
    k = v => Math.min(255, Math.round(v * 1.15 + 18));
  return {
    title: id === T.home ? KINDS[r.kind].name : `${KINDS[r.kind].name} ${a.room}`,
    kind: KINDS[r.kind].name,
    room: a.room,
    ward: a.ward,
    theme: w.name.toLowerCase(),
    colour: `rgb(${k(c >> 16)} ${k((c >> 8) & 255)} ${k(c & 255)})`,
  };
};
const memo = f => {
  const m = new Map();
  return id => {
    let v = m.get(id);
    if (v === undefined) {
      v = f(id);
      m.set(id, v);
      if (m.size > 3000) m.delete(m.keys().next().value);
    }
    return v;
  };
};
const plan = memo(id => {
    const b = build(T.room(id, 0));
    return {
      rects: b.zones.map(z => [z.x0, z.x1, z.z0, z.z1]),
      doors: b.doors.map(d => ({ x: d.x, y: d.y, z: d.z, q: d.q })),
      edges: b.edges,
      size: b.size,
    };
  }),
  named = memo(names),
  title = id => named(id).title;
const atlas = new Atlas(plan);
atlas.shut = (id, i) => {
  const to = atlas.link(id, i)?.to;
  return !!(works.side(id, i).bar || (to && works.side(...to).bar));
};

// ---------------------------------------------------------------- rooms, kept ready a couple of doors ahead
let pinned = false;
const cells = new Map(),
  links = new Map();
const linkKey = (id, i, to) => {
  const a = `${id}:${i}`,
    b = `${to.room}:${to.door}`;
  return a < b ? a + '|' + b : b + '|' + a;
};
const link = (id, i, to) => {
  const k = linkKey(id, i, to);
  let l = links.get(k);
  if (!l)
    links.set(
      k,
      (l = { open: to.open ? 1 : 0, want: 0, into: null, always: to.open, restless: to.restless, n: -1 }),
    );
  if (l.n !== works.n) {
    const s = works.door(id, i, to);
    Object.assign(l, {
      n: works.n,
      restless: to.restless,
      fast: s.barred || s.locked,
      wedge: s.wedged && !(s.barred || s.locked),
    });
  }
  return l;
};
function paintSigns(c, n, id) {
  // plates over the doors, and chalk beside them
  const g = c.getContext('2d'),
    a = T.address(id);
  g.clearRect(0, 0, 512, 512);
  for (let i = 0; i < n; i++) {
    const x = (i % 2) * 256,
      y = (i >> 1) * 76.8;
    g.save();
    g.translate(x, y);
    g.scale(1, 0.6);
    g.fillStyle = '#efe7d2';
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#1a2523';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '900 104px Overpass, Arial, sans-serif';
    g.fillText(letter(i), 70, 72);
    g.fillRect(134, 22, 5, 84);
    g.font = '400 27px Overpass, Arial, sans-serif';
    g.fillText('Room', 196, 38);
    g.font = '700 58px Overpass, Arial, sans-serif';
    g.fillText(a.room, 196, 87);
    g.restore();
    const m = marks[`${id}:${i}`];
    if (!m) continue;
    const X = (i % 4) * 128,
      Y = 307.2 + (i >> 2) * 102.4;
    g.save();
    g.translate(X + 64, Y + 51);
    g.scale(1, 0.8);
    g.strokeStyle = '#fbf8ee';
    g.lineCap = 'round';
    g.lineWidth = 9;
    g.setLineDash([21, 2.5, 34, 1.5]);
    g.beginPath();
    if (m === 1) {
      g.moveTo(-38, 3);
      g.lineTo(36, -2);
      g.moveTo(12, -28);
      g.lineTo(38, -2);
      g.lineTo(13, 27);
    } else if (m === 2) {
      g.moveTo(-32, -33);
      g.lineTo(33, 32);
      g.moveTo(31, -34);
      g.lineTo(-33, 33);
    } else g.arc(0, 0, 36, 0.3, 6.4);
    g.stroke();
    g.restore();
  }
}
const strip = q => ({
  o: q.o,
  u: q.u,
  v: q.v,
  n: q.n,
  m: q.m,
  c: q.c,
  e: q.e,
  round: q.round,
  lx: q.lx,
  ly: q.ly,
  lw: q.lw,
  lh: q.lh,
});
// Draws a room up, with what people did there, and sends it to be lit. If it is changed again meanwhile, it is done once more.
function drawUp(c) {
  const { id, rec } = c,
    built = (c.built = build(rec, i => T.room(rec.doors[i].room), works.at(id)));
  if (c.busy) {
    c.again = true;
    return;
  }
  c.busy = true;
  c.again = false;
  const W = pack(built.quads);
  const probes = built.doors.map(d => ({
    p: [d.x - Math.sin(d.yaw) * 0.5, d.y + 1.2, d.z - Math.cos(d.yaw) * 0.5],
    n: [-Math.sin(d.yaw), 0, -Math.cos(d.yaw)],
  }));
  for (const d of built.doors)
    probes.push({ p: [d.x - Math.sin(d.yaw) * 1.4, d.y + 1.1, d.z - Math.cos(d.yaw) * 1.4], n: [0, 1, 0] });
  const signs = (works.at(id)?.put ?? []).filter(t => t.k === 'sign');
  for (const t of signs) {
    const a = (t.q * Math.PI) / 2,
      n = [Math.sin(a), 0, Math.cos(a)];
    probes.push({ p: [t.x + n[0] * 0.06, t.y, t.z + n[2] * 0.06], n });
  }
  bakery.light(
    {
      quads: built.quads.filter(q => !q.of).map(strip),
      blocks: new Float32Array(built.blocks),
      lights: built.lights,
      size: W,
      albedo: ALBEDO,
      probes,
    },
    () => c.rank,
    light => {
      if (cells.get(id) !== c) return;
      c.busy = false;
      if (c.again) return drawUp(c);
      c.fresh = { built, W, light, signs };
    },
  );
}
function need(id, rank) {
  let c = cells.get(id);
  if (c) {
    c.rank = rank;
    return c;
  }
  const rec = works.room(id, tide);
  c = {
    id,
    rec,
    rank,
    cell: null,
    on: 0,
    used: performance.now(),
    flick: (rec.seed >>> 7) % 17 === 0 && !look(rec).dead,
  };
  cells.set(id, c);
  drawUp(c);
  return c;
}
// A room was changed. What is gone is no longer drawn from this moment, what can be bumped into changes at once, and the light follows.
function redo(id, { gone, own, sign } = {}) {
  const c = cells.get(id);
  if (!c) return;
  const at = works.at(id);
  if (at && at.gain === undefined && c.gain) at.gain = +c.gain.toFixed(3); // lamps are not trimmed again because someone brought another
  if (c.cell) {
    const it = own ? c.shown.items.find(i => i.own === own) : gone !== undefined ? c.shown.items[gone] : null;
    if (it) stage.hide(c.cell, it.from[0], it.to[0]);
    for (const o of [...c.cell.scene.children])
      if ((own && o.own === own) || (sign && o.own === sign)) {
        o.removeFromParent();
        o.geometry.dispose();
        o.material.uniforms.tS.value?.dispose();
        o.material.dispose();
      }
  }
  c.rec = works.room(id, tide);
  drawUp(c);
  if (id === st.room) thing.solids = c.built.solids;
  map.changed();
}
// Only one room a frame goes to the graphics card.
function dress() {
  let best = null;
  for (const c of cells.values()) if (c.fresh && (!best || c.rank < best.rank)) best = c;
  if (!best) return false;
  const c = best,
    {
      fresh: { built, W, light, signs },
      rec,
      cell: old,
    } = c,
    L = built.look,
    n = rec.doors.length,
    sign = Object.assign(document.createElement('canvas'), { width: 512, height: 512 });
  paintSigns(sign, n, c.id);
  c.sign = sign;
  let m = [0, 0, 0];
  for (let i = 0; i < n; i++) m = m.map((v, k) => v + light.seen[n + i][k] / n);
  const haze = L.theme === 'bathhouse' ? 0.03 : L.theme === 'works' ? 0.02 : 0.012;
  const lum = m[0] * 0.3 + m[1] * 0.6 + m[2] * 0.1;
  c.fresh = null;
  c.shown = built;
  c.gain = L.dead
    ? 1
    : (works.at(c.id)?.gain ?? Math.max(0.75, Math.min(2.6, (0.95 / (lum + 0.02)) ** 0.62)));
  c.mean = m; // lamps are trimmed so that no lit room is murky or glaring
  c.cell = stage.room(built, W, light, sign, { fog: m.map(v => v * 0.35), thick: haze });
  c.cell.id = c.id;
  c.light = { seen: light.seen };
  built.quads = null;
  c.cell.on = old?.on ?? 0;
  if (old) stage.drop(old);
  c.leaves = null;
  leaves(c);
  signs.forEach((t, k) => {
    const o = stage.mover(words(), letterSign(t.text ?? ''));
    o.own = t;
    o.swing.makeRotationY((t.q * Math.PI) / 2).setPosition(t.x, t.y, t.z);
    for (const u of ['uFlat', 'uBack']) o.material.uniforms[u].value.set(...light.seen[2 * n + k]);
    stage.put(c.cell, o);
  });
  return true;
}
function leaves(c) {
  c.leaves?.forEach(l => {
    if (l) {
      l.removeFromParent();
      l.geometry.dispose();
      l.material.dispose();
    }
  });
  c.leaves = c.rec.doors.map((to, i) => {
    if (to.open) return null;
    const o = stage.mover(leaf(c.built.look.leaf, look(T.room(to.room, tide)).leaf)),
      U = o.material.uniforms;
    U.uFlat.value.set(...c.light.seen[i]);
    U.uBack.value.set(...c.light.seen[i]);
    stage.put(c.cell, o);
    return o;
  });
}
function around() {
  // what should be ready, nearest first; what can be let go
  const at = new Map([[st.room, 0]]),
    q = [st.room];
  for (const id of q) {
    const d = at.get(id);
    if (d >= 3) continue;
    const c = need(id, d);
    for (const to of c.rec.doors) {
      const e = d + (to.open ? 0.6 : 1);
      if (e <= 2.3 && (!at.has(to.room) || at.get(to.room) > e)) {
        at.set(to.room, e);
        q.push(to.room);
      }
    }
  }
  for (const [id, d] of at) need(id, d);
  const now = performance.now();
  for (const [id, c] of cells) {
    if (at.has(id)) c.used = now;
    else c.rank = 9;
  }
  if (!pinned && cells.size > 34)
    for (const c of [...cells.values()]
      .filter(c => !at.has(c.id))
      .sort((a, b) => a.used - b.used)
      .slice(0, cells.size - 30)) {
      if (c.cell) stage.drop(c.cell);
      cells.delete(c.id);
    }
}
const here = () => cells.get(st.room);
function wire() {
  // tells each doorway what is behind it now
  for (const c of cells.values()) {
    if (!c.cell) continue;
    c.cell.doors.forEach((p, i) => {
      const to = c.rec.doors[i],
        l = link(c.id, i, to),
        o = cells.get(to.room);
      p.open = l.open;
      p.to = o?.cell ? { cell: o.cell, door: o.cell.doors[to.door] } : null;
      const f = c.leaves[i];
      if (f) {
        f.visible = l.open <= 0 || l.into === `${c.id}:${i}`;
        const e = l.open,
          a = 1.78 * e * e * (3 - 2 * e);
        f.swing
          .makeRotationY(a)
          .setPosition(-DOOR.w / 2 + 0.01, 0, 0)
          .premultiply(p.f);
        if (o?.light?.seen && o.cell) f.material.uniforms.uBack.value.set(...o.light.seen[to.door]);
      }
    });
  }
}

// What sound may know: doorways, and how open they are. Rooms not built yet still carry it.
const sound = new Halls({
  doors: id => {
    const r = works.room(id, tide),
      p = cells.get(id)?.built ?? plan(id);
    return r.doors.map((to, i) => ({
      x: p.doors[i].x,
      y: p.doors[i].y + 1.2,
      z: p.doors[i].z,
      to: to.room,
      door: to.door,
      open: links.get(linkKey(id, i, to))?.open ?? (to.open ? 1 : 0),
    }));
  },
});
const middle = id => {
  const p = plan(id);
  return {
    id,
    kind: T.room(id, tide).kind,
    x: (p.size[0] + p.size[1]) / 2,
    y: 0,
    z: (p.size[2] + p.size[3]) / 2,
  };
};
let noisy = [];
function abroad() {
  const at = new Map([[st.room, 0]]),
    q = [st.room];
  for (const id of q) {
    if (at.get(id) >= 4) continue;
    for (const d of works.room(id, tide).doors)
      if (!at.has(d.room) && q.length < 40) {
        at.set(d.room, at.get(id) + 1);
        q.push(d.room);
      }
  }
  noisy = q.slice(1).map(middle);
  sound.going(
    q
      .filter(id => at.get(id) < 4)
      .map(middle)
      .filter(r => ['plant', 'baths'].includes(r.kind) && !look(T.room(r.id)).dead)
      .slice(0, 4),
  );
}

// ---------------------------------------------------------------- the walker, as others would see them
const man = figure(),
  limbs = [
    ['body', 0, 0, 0],
    ['leg', -0.1, 0.82, 0],
    ['leg', 0.1, 0.82, 3.1416],
    ['arm', -0.28, 1.38, 3.1416],
    ['arm', 0.28, 1.38, 0],
  ].map(([k, x, y, ph]) => {
    const o = stage.mover(man[k]);
    o.shared = true;
    return { o, x, y, ph, still: k === 'body' };
  }),
  M4 = new THREE.Matrix4(),
  P4 = new THREE.Matrix4();
stage.guest = (cell, depth) => {
  for (const l of limbs) l.o.visible = depth > 0 && cell.id === st.room;
};
function pose() {
  const c = here();
  if (!c?.cell) return;
  P4.makeRotationY(st.yaw).setPosition(st.x, st.y + Math.abs(Math.sin(body.bob)) * 0.03, st.z);
  const v = Math.min(1, Math.hypot(body.vx, body.vz) / 2.5);
  for (const l of limbs) {
    if (l.o.parent !== c.cell.scene) {
      stage.put(c.cell, l.o);
      for (const u of ['uFlat', 'uBack']) l.o.material.uniforms[u].value.set(...c.mean.map(q => q * 0.8));
    }
    M4.makeRotationX(l.still ? 0 : Math.sin(body.bob + l.ph) * 0.55 * v).setPosition(l.x, l.y, 0);
    l.o.swing.copy(P4).multiply(M4);
  }
}

// ---------------------------------------------------------------- doors
const local = (d, x, z) => {
  const s = Math.sin(d.yaw),
    c = Math.cos(d.yaw),
    a = x - d.x,
    b = z - d.z;
  return [a * c - b * s, a * s + b * c];
}; // across the doorway, and out through it
const shut = { d: { x: 0, y: 0, z: 0, yaw: 0 }, solids: [] },
  thing = { d: { x: 0, y: 0, z: 0, yaw: 0 }, solids: null };
function doors(dt) {
  const c = here(),
    used = new Set();
  shut.solids = [];
  if (!c) return;
  c.rec.doors.forEach((to, i) => {
    const l = link(c.id, i, to),
      d = c.built.doors[i],
      [ax, az] = local(d, st.x, st.z),
      level = Math.abs(st.y - d.y) < 1.2;
    used.add(l);
    const far = Math.hypot(ax, az),
      facing = Math.sin(st.yaw) * -Math.sin(d.yaw) + Math.cos(st.yaw) * -Math.cos(d.yaw);
    if (l.fast) {
      l.want = 0;
      shut.solids.push(slab(d));
    } else if (!l.always) {
      const ready = cells.get(to.room)?.cell;
      if (level && ready && (far < 1.0 || (far < 2.3 && facing > 0.25))) {
        if (!l.want && l.open <= 0) {
          l.into = `${to.room}:${to.door}`;
          if (shell.playing)
            sound.latch({ room: c.id, x: d.x, y: d.y + 1, z: d.z }, c.built.look.theme === 'works');
        }
        l.want = 1;
      } else if (far > 3.4 || !level) l.want = 0;
      if (l.wedge && ready) {
        l.want = 1;
        l.into ??= `${to.room}:${to.door}`;
      }
      if (l.open < 0.62) shut.solids.push(slab(d));
    } else if (!cells.get(to.room)?.cell) shut.solids.push(slab(d));
    if (far < 9 && az < 0.1 && facing > 0.2 && level) atlas.see(c.id, i);
    else if (far < 9 && facing > 0.55) atlas.see(c.id, i);
  });
  for (const [k, l] of links) {
    if (l.always) continue;
    if (!used.has(l)) l.want = l.wedge ? 1 : 0;
    if (l.want && !l.into) l.into = k.split('|')[0];
    const was = l.open;
    l.open = Math.max(0, Math.min(1, l.open + (l.want ? 1.7 : -1.1) * dt));
    if (was > 0 && l.open <= 0 && shell.playing) {
      const [id, i] = l.into.split(':').map(Number),
        d = plan(id).doors[i];
      sound.close({ room: id, x: d.x, y: d.y + 1, z: d.z });
    }
    if (!used.has(l) && (l.open <= 0 || l.wedge) && links.size > 200) links.delete(k);
  }
}
function slab(d) {
  const s = Math.sin(d.yaw),
    c = Math.cos(d.yaw),
    X = (Math.abs(c) * DOOR.w) / 2 + Math.abs(s) * 0.05,
    Z = (Math.abs(s) * DOOR.w) / 2 + Math.abs(c) * 0.05,
    lo = [d.x - X, d.y - 0.1, d.z - Z],
    hi = [d.x + X, d.y + DOOR.h, d.z + Z];
  return {
    lo,
    hi,
    planes: [
      [1, 0, 0, hi[0]],
      [-1, 0, 0, -lo[0]],
      [0, 1, 0, hi[1]],
      [0, -1, 0, -lo[1]],
      [0, 0, 1, hi[2]],
      [0, 0, -1, -lo[2]],
    ],
  };
}
// Over the threshold: the same step, carried on in the next room's own space.
function cross() {
  const c = here();
  for (let i = 0; i < c.rec.doors.length; i++) {
    const d = c.built.doors[i],
      [ax, az] = local(d, st.x, st.z);
    if (az < 0 || az > 0.7 || Math.abs(ax) > DOOR.w / 2 || Math.abs(st.y - d.y) > 1) continue;
    const to = c.rec.doors[i],
      n = cells.get(to.room);
    if (!n?.cell) {
      st.x -= Math.sin(d.yaw) * (az + 0.01);
      st.z -= Math.cos(d.yaw) * (az + 0.01);
      return false;
    }
    const e = n.built.doors[to.door],
      S = Math.sin(e.yaw),
      C = Math.cos(e.yaw),
      x = -ax,
      z = -az - 1e-4,
      a = e.yaw + Math.PI - d.yaw,
      s = Math.sin(a),
      k = Math.cos(a),
      { vx, vz } = body;
    st.x = e.x + x * C + z * S;
    st.z = e.z - x * S + z * C;
    st.y += e.y - d.y;
    st.yaw = (st.yaw + a) % TAU;
    body.vx = vx * k + vz * s;
    body.vz = -vx * s + vz * k;
    st.room = to.room;
    entered(atlas.walk(c.id, i, to.room, to.door, tide), i);
    return true;
  }
  return false;
}
const metres = v => `${Math.max(1, Math.round(v))} ${Math.round(v) <= 1 ? 'metre' : 'metres'}`;
function entered(said, i) {
  around();
  label();
  guide();
  const f = said.fold;
  if (said.moved !== undefined)
    shell.hint(`Door ${letter(i)} used to lead to ${title(said.moved)}. Not any more.`, 8);
  else if (f) {
    const flat = Math.hypot(f.x, f.z),
      up = Math.abs(f.y) > 0.6 ? `${metres(Math.abs(f.y))} ${f.y < 0 ? 'below' : 'above'} it` : '',
      off = flat > 0.8 ? `${metres(flat)} away from it` : '',
      way =
        up || off
          ? `By your own steps you should be ${[up, off].filter(Boolean).join(' and ')}.`
          : 'You came back facing the wrong way round.';
    shell.hint(`This is ${title(st.room)} again. ${way}`, 9);
  } else if (atlas.rooms.size === 4 && said.first)
    shell.hint(
      shell.hands.touch
        ? 'The map draws itself as you walk. Tap Map to look.'
        : 'The map draws itself as you walk. M opens it.',
      7,
    );
}
function label() {
  $('where').firstChild.textContent = title(st.room);
  const n = named(st.room);
  $('where').lastChild.textContent = `${n.ward}, ${n.theme}`;
}

// ---------------------------------------------------------------- finding the way
function guide() {
  const w = $('way'),
    to = map.way;
  let i = -1;
  if (to !== null && to !== undefined) {
    const r = atlas.route(st.room, to);
    if (r?.length) {
      i = r[0].door;
      w.textContent = `${title(to)}: door ${letter(i)}` + (r.length > 1 ? `, ${r.length} doors` : '');
    } else {
      if (r) shell.hint(`${title(to)}. You found the way.`, 5);
      else shell.hint('The way you knew is gone.', 6);
      map.way = null;
    }
  }
  w.hidden = i < 0;
  for (const c of cells.values()) if (c.cell) c.cell.m.uniforms.uWay.value = c.id === st.room ? i + 1 : 0;
}
let markAt = null;
function nearDoor() {
  const c = here();
  markAt = null;
  let best = 2.6;
  c?.built.doors.forEach((d, i) => {
    const f = Math.hypot(...local(d, st.x, st.z));
    if (Math.abs(st.y - d.y) < 1.2 && f < best) {
      best = f;
      markAt = { i, d, far: f, to: c.rec.doors[i] };
    }
  });
  return markAt;
}
function chalk(i = markAt?.i) {
  if (i === undefined || !shell.playing || map.open) return;
  const k = `${st.room}:${i}`,
    c = here();
  marks[k] = ((marks[k] ?? 0) + 1) % 4;
  if (!marks[k]) delete marks[k];
  if (c.sign) {
    paintSigns(c.sign, c.rec.doors.length, c.id);
    c.cell.tS.needsUpdate = true;
  }
  sound.chalk();
}
// Sleeping lets the loose doors move at once.
function sleep() {
  shell.blink(() => {
    st.t = (tide + 1) * TIDE + 1;
    for (const l of links.values()) if (l.restless) l.open = l.want = 0;
    turnTide();
    shell.hint('You slept. Somewhere, doors have moved.', 6);
  });
}

// ---------------------------------------------------------------- one frame
const ground = { h: () => -1e4, rock: () => 1 },
  onStep = ({ jog, side }) => {
    const b = here().built,
      wet = b.water && st.y < -0.1;
    sound.step(wet ? 'gravel' : 'stone', b.soft ? 0.35 : wet ? 0.8 : 1, { jog, side });
  };
let slow = 0,
  lamp = 0;
function update(dt) {
  st.t += dt;
  dress();
  const moving = shell.playing && !map.open && !tend.open;
  doors(dt);
  if (moving) {
    const c = here();
    thing.solids = c.built.solids;
    for (let left = dt; left > 1e-4; left -= 0.02) {
      body.step(Math.min(left, 0.02), shell.hands.want(), { ground, around: () => [thing, shut], onStep });
      cross();
      if (thing.solids !== here().built.solids) {
        thing.solids = here().built.solids;
        doors(0);
      }
    }
    if (st.y < Math.min(...c.built.zones.map(z => z.y0)) - 4) place(st.room);
  }
  if ((slow -= dt) < 0) {
    slow = 0.25;
    around();
    tend.look();
    const c = here(),
      L = c.built.look,
      B = c.built,
      vol = (B.size[1] - B.size[0]) * (B.size[3] - B.size[2]) * B.tall;
    sound.room({
      lit: L.dead ? 0 : L.theme === 'lodgings' ? 0.25 : 1,
      big: Math.min(1, vol / 1500),
      damp: B.soft ? 0.9 : 0.1,
    });
    if (moving) {
      abroad();
      sound.distant(0.25, noisy);
    }
    turnTide();
  }
  for (const c of cells.values())
    if (c.cell) {
      const s = st.t + (c.id % 97);
      c.on = Math.min(1, c.on + dt * 1.8);
      let k = c.on < 1 ? c.on * c.on * (Math.sin(c.on * 40) > 0.3 ? 1 : 0.65) : 1;
      if (c.flick)
        k *= Math.sin(s * 1.3) + Math.sin(s * 2.9) > 1.2 ? 0.35 + 0.5 * Math.abs(Math.sin(s * 37)) : 1;
      c.cell.on = k * c.gain;
    }
  tend.carry();
  const dead = here()?.built.look.dead && !works.at(st.room)?.put.some(t => t.k === 'lamp'),
    want = torch === 'on' || (torch === 'auto' && dead) ? 1 : 0;
  torchK += (want - torchK) * Math.min(1, dt * 5);
  lamp = torchK < 0.01 ? 0 : torchK;
  stage.U.uTorch.value = lamp;
  stage.U.uTime.value = st.t % 1000;
  pose();
  wire();
  sound.listen(dt, st);
}
function turnTide() {
  const n = Math.floor(st.t / TIDE);
  if (n === tide || [...links.values()].some(l => l.restless && l.open > 0)) return;
  tide = n;
  for (const c of cells.values()) {
    if (!c.rec.doors.some(d => d.restless)) continue;
    c.rec = works.room(c.id, tide);
    if (c.cell) leaves(c);
  }
  around();
}
const eye = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
function draw() {
  const c = here();
  if (!c?.cell) return;
  Object.assign(eye, {
    x: st.x,
    z: st.z,
    y: st.y + 1.64 + Math.abs(Math.sin(body.bob)) * 0.035,
    yaw: st.yaw,
    pitch: st.pitch,
  });
  stage.draw(eye, c.cell);
}
// Stands the walker in a room, just inside door i, looking in. The Landing has a better place.
function place(id, i = 0) {
  st.room = id;
  const c = need(id, 0),
    d = c.built.doors[i];
  if (id === T.home) Object.assign(st, { x: 3.1, y: 0, z: 4.4, yaw: 0.5, pitch: 0.02 });
  else
    Object.assign(st, {
      x: d.x - Math.sin(d.yaw) * 1.1,
      y: d.y,
      z: d.z - Math.cos(d.yaw) * 1.1,
      yaw: d.yaw,
      pitch: 0,
    });
  Object.assign(body, { vx: 0, vz: 0, vy: 0 });
  around();
}
const ready = async (n = 2.4) => {
  for (;;) {
    around();
    while (dress());
    if ([...cells.values()].every(c => c.cell || c.rank > n)) break;
    await new Promise(r => setTimeout(r, 15));
  }
  for (const c of cells.values()) c.on = 1;
  wire();
};

// ---------------------------------------------------------------- title, menu, map and saving
document.body.insertAdjacentHTML(
  'beforeend',
  '<div id="where"><b></b><span></span></div><div id="way" hidden role="status"></div>',
);
const fresh = () => {
    atlas.clear();
    works.clear();
    tend.drop();
    cells.forEach(c => c.cell && stage.drop(c.cell));
    cells.clear();
    links.clear();
    marks = {};
    st.t = 0;
    tide = 0;
    map.way = null;
    place(T.home);
    atlas.start(T.home);
    label();
    guide();
  },
  home = () => {
    const b = works.bed,
      to = b && atlas.rooms.has(b.room) ? b.room : T.home;
    if (atlas.here !== to) {
      atlas.here = to;
      atlas.steps = { ...atlas.rooms.get(to).steps };
    }
    place(to);
    if (to !== T.home || b?.room === to) {
      const [x, y, z, yaw] = b.spot;
      Object.assign(st, { x, y, z, yaw, pitch: 0 });
    }
    label();
    guide();
  };
const scenes = () => {
  const go = (name, f, yaw, x, z) => ({
      name,
      set: () => {
        f();
        if (yaw !== undefined) Object.assign(st, { yaw });
        if (x !== undefined) Object.assign(st, { x, z });
        for (const l of links.values()) if (!l.always) l.open = l.want = 0;
      },
      each: () => {},
    }),
    find = f => [...cells.keys()].concat([...seen]).find(id => f(T.room(id))),
    seen = new Set();
  const q = [T.home];
  for (const id of q) {
    if (q.length > 400) break;
    for (const d of T.room(id).doors)
      if (!seen.has(d.room)) {
        seen.add(d.room);
        q.push(d.room);
      }
  }
  const kind = (k, name, f = () => true) => {
    const id = find(r => r.kind === k && f(r));
    return id === undefined ? null : go(name, () => place(id));
  };
  return [
    go('The Landing', () => place(T.home)),
    kind('corridor', 'loop', r => r.oddity === 'loop'),
    kind('corner', 'three corners', r => r.oddity === 'turns'),
    kind('stairs', 'falling stairs', r => r.oddity === 'falling'),
    ...[
      'hall',
      'office',
      'archive',
      'baths',
      'plant',
      'store',
      'well',
      'sitting',
      'bedroom',
      'washroom',
      'waiting',
      'junction',
      'corridor',
    ].map(k => kind(k, k, r => !look(r).dead)),
  ].filter(Boolean);
};
const bench = new Bench({
  stage,
  scenes: [],
  update: dt => {
    while (dress());
    for (const c of cells.values()) c.on = 1;
    update(dt);
  },
  draw,
  keep: () => {
    const s = { ...st },
      w = shell.playing;
    return () => {
      Object.assign(st, s);
      shell.playing = w;
      around();
    };
  },
});
// Every room a scene shows is lit before anything is timed, and none is let go until the end.
bench.run = async o => {
  pinned = true;
  try {
    bench.scenes = scenes().filter(s =>
      ['The Landing', 'loop', 'three corners', 'hall', 'archive', 'store', 'baths'].includes(s.name),
    );
    stage.hold = () => {};
    for (const s of bench.scenes) {
      s.set();
      await ready(1.1);
    }
    return await Bench.prototype.run.call(bench, o);
  } finally {
    pinned = false;
  }
};
// The automatic test walks about like anybody, so all it did is undone: the map it drew, the doors it opened, the time that passed.
const keep = () => {
  const was = structuredClone({ st, atlas: atlas.save(), works: works.save(), marks }),
    { way } = map,
    light = torch;
  return async () => {
    atlas.load(was.atlas);
    works.load(was.works);
    marks = was.marks;
    torch = light;
    map.way = way;
    Object.assign(st, was.st);
    Object.assign(body, { vx: 0, vz: 0, vy: 0 });
    tide = Math.floor(st.t / TIDE);
    cells.forEach(c => c.cell && stage.drop(c.cell));
    cells.clear();
    links.clear();
    around();
    await ready(0.5);
    label();
    guide();
  };
};
// Makes for one door after another, as somebody exploring would. When something is in the way it is turned round by the test, and tries another door.
let passed = 0;
function wander() {
  let t = 0,
    room = null,
    sx = 0,
    sz = 0,
    came = -1,
    aim = 0,
    near = false,
    off = 0,
    yaw = 0;
  passed = 0;
  return dt => {
    if ((t += dt) < 3.2) {
      yaw = st.yaw;
      sx = st.x;
      sz = st.z;
      return;
    }
    const c = here(),
      l = c.built.doors;
    if (room !== st.room || Math.hypot(st.x - sx, st.z - sz) > 1.5) {
      if (room !== null) passed++;
      room = st.room;
      came = l.reduce(
        (b, d, i) => (Math.hypot(d.x - st.x, d.z - st.z) < Math.hypot(l[b].x - st.x, l[b].z - st.z) ? i : b),
        0,
      );
      aim = -1;
      yaw = st.yaw;
    }
    sx = st.x;
    sz = st.z;
    const pick = () => {
      const q = l
        .map((_, i) => i)
        .filter(i => i !== came && i !== aim && !link(c.id, i, c.rec.doors[i]).fast);
      aim = q.length ? q[Math.floor(Math.random() * q.length)] : came;
      near = false;
    };
    if (aim < 0) pick();
    if (Math.abs(st.yaw - yaw) > 1) {
      off = 1.4;
      pick();
    }
    yaw = st.yaw;
    if ((off -= dt) > 0) return;
    const d = l[aim],
      [ax, az] = local(d, st.x, st.z);
    near ||= Math.abs(ax) < 0.35 && az > -2.2;
    const out = near ? 0.8 : -1.4,
      x = d.x + Math.sin(d.yaw) * out,
      z = d.z + Math.cos(d.yaw) * out,
      want = Math.atan2(st.x - x, st.z - z),
      turn = want - st.yaw - TAU * Math.round((want - st.yaw) / TAU);
    yaw = st.yaw += Math.max(-4 * dt, Math.min(4 * dt, turn));
  };
}
const lost = () => {
  const c = here(),
    z = c?.built?.size;
  return !z
    ? ''
    : st.x < z[0] - 1 || st.x > z[1] + 1 || st.z < z[2] - 1 || st.z > z[3] + 1
      ? 'outside the walls'
      : st.y < Math.min(...c.built.zones.map(q => q.y0)) - 1 && 'fell through the floor';
};
const speed = async () => {
  if (map.open) closeMap();
  shell.hands.stop();
  shell.playing = false;
  const s = { ...st };
  await show(bench);
  Object.assign(st, s);
  around();
  shell.playing = true;
  shell.pause();
};
const shell = new Shell({
  id: 'adjoining-1',
  rest: false,
  title: 'Adjoining',
  line: 'An endless building. Every door leads somewhere, and hardly ever to the room next door.',
  touchHow:
    'Left thumb walks, push further to hurry. Right thumb looks. Doors open as you reach them. The button on the right does what it says.',
  keysHow:
    'W A S D to walk, Shift to hurry. The mouse looks. Doors open as you reach them. E does what the button says, B builds, M is the map, C chalks a mark by a door, L is your light. Escape pauses.',
  look: (dx, dy) => {
    st.yaw -= dx;
    st.pitch = Math.max(-1.45, Math.min(1.45, st.pitch - dy));
  },
  onPlay: () => {
    sound.vol = shell.prefs.vol;
    sound.start();
    label();
  },
  onPause: () => {
    sound.mute(true);
    tend.shut();
    $('home').textContent = works.bed ? 'Back to your bed' : 'Back to the Landing';
  },
  test: () => tester,
  report: () => {
    const t = atlas.counts();
    return `${t.rooms} rooms found, ${t.folds} places that cannot be, ${works.count()} things built. ${stage.report()}`;
  },
  extras: [
    {
      label: 'Your light',
      buttons: [
        [
          'When it is dark',
          () => {
            torch = 'auto';
          },
          () => torch === 'auto',
        ],
        [
          'Always on',
          () => {
            torch = 'on';
          },
          () => torch === 'on',
        ],
        [
          'Off',
          () => {
            torch = 'off';
          },
          () => torch === 'off',
        ],
      ],
    },
    {
      label: 'Try the building',
      fold: true,
      buttons: [
        [
          'Fill my pockets',
          () => {
            works.pack = { wood: 14, metal: 12, cloth: 8, wire: 6 };
            works.n++;
            shell.hint(`You carry ${CARRY} pieces, for trying things out.`, 4);
          },
        ],
        ['Measure the speed', () => setTimeout(speed, 50)],
      ],
    },
  ],
});
const map = new MapSheet(atlas, {
  names: named,
  you: () => st,
  onClose: () => closeMap(),
  onWay: id => {
    map.way = id;
    guide();
  },
  far: id => T.apart(st.room, id),
  works,
});
map.way = null;
document.body.insertAdjacentHTML('beforeend', '<button class="hud" id="mapgo">Map</button>');
$('mapgo').onclick = () => openMap();
const tend = new Tend({
  stage,
  st,
  works,
  here,
  redo,
  relink: () => {
    for (const l of links.values()) l.n = -1;
    guide();
  },
  door: nearDoor,
  chalk,
  marked: (id, i) => marks[`${id}:${i}`] ?? 0,
  title,
  shell,
  sound,
  sleep,
  says: (id, i) => {
    const to = atlas.link(id, i)?.to;
    return to ? title(to[0]) : null;
  },
});
function openMap() {
  if (!shell.playing) return;
  tend.shut();
  shell.hands.stop();
  map.toggle(true);
}
function closeMap() {
  map.toggle(false);
  if (shell.playing) shell.hands.start();
}
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.repeat) return;
  if (tend.open) return tend.key(e.code);
  if (['KeyE', 'KeyB', 'KeyR', 'KeyX'].includes(e.code) && shell.playing && !map.open) tend.key(e.code);
  else if (e.code === 'KeyM') map.open ? closeMap() : openMap();
  else if (e.code === 'Escape' && map.open) closeMap();
  else if (e.code === 'KeyC') chalk();
  else if (e.code === 'KeyL') torch = lamp > 0.5 ? 'off' : 'on';
});
const tester = new Tour({
  game: 'adjoining',
  shell,
  bench,
  keep,
  wrong: lost,
  at: () => [st.x, st.z],
  more: () => ({ passed, rooms: cells.size, seen: stage.drawn }),
  stops: () => {
    const go = s => ({
        ...s,
        async set() {
          passed = 0;
          s.set();
          await begin();
        },
      }),
      begin = async () => {
        atlas.clear();
        atlas.start(st.room);
        map.way = null;
        label();
        await ready(1.1);
      },
      all = scenes(),
      lit = on => () => {
        torch = on;
      };
    return [
      ...all.map(go),
      {
        name: 'By your own light',
        async set() {
          place(T.home);
          torch = 'on';
          await begin();
        },
        end: lit(torch),
      },
      {
        ...go(all[0]),
        name: 'When the doors have moved',
        async set() {
          st.t = (tide + 1) * TIDE + 1;
          await go(all[0]).set();
          turnTide();
          await ready(1.1);
        },
      },
      {
        ...go(all[0]),
        name: 'A long run from room to room',
        go: 'jog',
        seconds: 40,
        async set() {
          await go(all[0]).set();
          this.each = wander();
        },
      },
    ];
  },
});
shell.onVolume = v => sound.setVolume(v);
shell.state = () => ({ st: { ...st }, atlas: atlas.save(), works: works.save(), marks, torch, way: map.way });
await Promise.race([
  document.fonts?.load('900 40px Overpass') ?? 0,
  new Promise(r => setTimeout(r, 1500)),
]).catch(() => 0);
const s = shell.load();
fresh();
if (s?.atlas && atlas.load(s.atlas)) {
  works.load(s.works);
  Object.assign(st, s.st);
  marks = s.marks ?? {};
  torch = s.torch ?? 'auto';
  tide = Math.floor(st.t / TIDE);
  cells.clear();
  map.way = s.way ?? null;
  around();
  label();
}
await ready(0.5);
guide();
stage.mark('ready');
shell.open({
  saved: !!s?.atlas && atlas.rooms.size > 1,
  go: 'Go in',
  home: 'Back to the Landing',
  onGo: () => {
    if (atlas.rooms.size < 2) shell.hint('Every door has a letter over it. Pick one.', 8);
  },
  onAgain: () => {
    fresh();
    shell.hint('Every door has a letter over it. Pick one.', 8);
  },
  onHome: home,
});
window.game = {
  tester,
  T,
  st,
  stage,
  shell,
  body,
  atlas,
  works,
  tend,
  map,
  cells,
  links,
  update,
  draw,
  ready,
  place,
  bench,
  scenes,
  openMap,
  closeMap,
  chalk,
  speed,
  tideTo: n => {
    st.t = n * TIDE + 1;
    turnTide();
  },
  tide: () => tide,
  settled: async () => {
    for (;;) {
      while (dress());
      if (![...cells.values()].some(c => c.busy || c.fresh)) return;
      await new Promise(r => setTimeout(r, 15));
    }
  },
  set: async o => {
    if (o.room !== undefined && o.room !== st.room) place(o.room, o.door ?? 0);
    Object.assign(st, o);
    await ready(2.3);
    update(0.001);
    draw();
  },
};
let idle = 0;
if (!window.BASE_TEST)
  stage.run(dt => {
    if (shell.paused) return false;
    if (!shell.playing && !$('title').hidden) {
      idle += dt;
      const y = st.yaw;
      st.yaw += Math.sin(idle * 0.12) * 0.25;
      update(dt);
      draw();
      st.yaw = y;
      return false;
    }
    update(dt);
    if (map.open) return false;
    draw();
  });
if (new URLSearchParams(location.search).has('bench')) {
  shell.play();
  setTimeout(speed, 400);
}
