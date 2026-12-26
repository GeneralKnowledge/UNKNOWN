// How a hatchling moves. The server runs this for everyone; each page also runs it for its own turtle, ahead of the
// answer, so that it moves the moment you push. Both must get the same result from the same input.
import { ground, waterAt, flow, thingsAt, away, gap, beat, SIDE, BACK } from './beach.js';

export const STEP = 1 / 30, SPRINT = 1, DIVE = 2, BITE = 4;
export const NEST = 0, LAND = 1, SWIM = 2, AIR = 3, STUN = 4, HELD = 5, DEAD = 6, SAFE = 7; // what a turtle is doing
const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)), G = 15, f = { x: 0, z: 0 };

export const newborn = (p = {}) => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: -Math.PI / 2, wind: 1, dig: 0, stun: 0, state: NEST, tired: 0, was: 0, under: 0, ...p });
export const FIELDS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'wind', 'dig', 'stun', 'tired', 'under']; // what has to be the same on both sides (with state and was)

// in: { x, z: which way in the world, up to 1 long; bits }. now: the time on the server's clock.
export function move(t, inp, now) {
  const dt = STEP, bits = inp.bits, s = t.state, fresh = bits & DIVE && !(t.was & DIVE); t.was = bits; t.landed = 0;
  if (s === NEST || s === HELD || s >= DEAD) return;
  const b = beat(now);
  if (s === AIR) {
    t.vy -= G * dt; t.x += t.vx * dt; t.y += t.vy * dt; t.z += t.vz * dt; t.yaw += 3 * dt; fence(t); solid(t, 1);
    const g = ground(t.x, t.z), w = waterAt(t.x, t.z, b);
    if (w - g > 0.5 && t.y < w) { t.landed = -t.vy; t.state = SWIM; t.y = w; t.vx *= 0.3; t.vz *= 0.3; t.vy = 0; }
    else if (t.y <= g) { t.y = g; t.landed = -t.vy; if (t.vy < -7) { t.vy *= -0.32; t.vx *= 0.55; t.vz *= 0.55; } else { t.vy = 0; t.state = t.stun > 0 ? STUN : LAND; } }
    return;
  }
  const m = Math.min(1, Math.hypot(inp.x, inp.z)), g0 = ground(t.x, t.z), w = waterAt(t.x, t.z, b), deep = w - g0, swim = deep > 0.42;
  if (s === STUN) { t.stun -= dt * (fresh ? 7 : 1); if (t.stun <= 0) { t.stun = 0; t.state = LAND; } drift(t, swim, deep, b, dt, 6); return settle(t, b); }
  t.state = swim ? SWIM : LAND;
  // breath, which sprinting and staying under both use
  const run = bits & SPRINT && m > 0.3 && !t.tired && !t.dig; let use = run ? 0.24 : -0.15;
  if (swim) { const down = bits & DIVE && !t.tired; t.under += ((down ? 1 : 0) - t.under) * (1 - Math.exp(-dt * 5)); if (down) use = run ? 0.34 : 0.17; t.dig = 0; }
  else { t.under *= 0.8; const hide = bits & DIVE && deep < 0.12; t.dig = Math.max(0, Math.min(1, t.dig + dt * (hide ? 1.7 : -3.4))); if (t.dig > 0) use = -0.10; }
  t.wind = Math.max(0, Math.min(1, t.wind - use * dt)); if (t.wind <= 0) t.tired = 1; else if (t.wind > 0.3) t.tired = 0;
  // it turns towards where it wants to go, and only gets along well when it faces that way
  let sp = 0; if (m > 0.05) { const off = wrap(Math.atan2(-inp.x, -inp.z) - t.yaw), most = (swim ? 3.4 : run ? 3.6 : 4.6) * dt; t.yaw = wrap(t.yaw + Math.max(-most, Math.min(most, off * 0.35))); sp = m * Math.max(0.15, Math.cos(off)) * (swim ? run ? 8.6 : 5.4 : run ? 6.6 : 3.7); }
  if (t.dig > 0.05) sp *= 0.12; if (t.tired) sp *= 0.72; if (!swim && deep > 0.1) sp *= 0.7;
  let slow = 1; for (const q of thingsAt(t.x, t.z)) if (q.kind === 'weed' && away(q, t.x, t.z) < 0) slow = 0.55;
  t.drive = sp * slow; drift(t, swim, deep, b, dt, swim ? 3.2 : 11); settle(t, b);
}
function drift(t, swim, deep, b, dt, grip) {
  const sp = t.state === STUN ? 0 : t.drive; let wx = -Math.sin(t.yaw) * sp, wz = -Math.cos(t.yaw) * sp;
  const e = 0.6, h = ground(t.x, t.z), gx = (ground(t.x + e, t.z) - h) / e, gz = (ground(t.x, t.z + e) - h) / e, sl = Math.hypot(gx, gz);
  if (!swim && sl > 0.02) { const up = (wx * gx + wz * gz) / (sp || 1), k = up > 0 ? 1 / (1 + 1.3 * up) : 1 - 0.5 * Math.max(-0.7, up); wx *= k; wz *= k; if (sl > 0.42) { const q = Math.min(5, (sl - 0.42) * 9) / sl; wx -= gx * q; wz -= gz * q; } } // steep sand gives way
  if (deep > 0.06) { flow(t.x, t.z, b, t.under > 0.5, f); const k = Math.min(1, deep * 2.4) * (t.dig > 0.6 ? 0.1 : 1); wx += f.x * k; wz += f.z * k; }
  const k = 1 - Math.exp(-dt * grip); t.vx += (wx - t.vx) * k; t.vz += (wz - t.vz) * k; t.x += t.vx * dt; t.z += t.vz * dt; fence(t); solid(t, 0);
}
function settle(t, b) { const g = ground(t.x, t.z), w = waterAt(t.x, t.z, b), y = w - g > 0.42 ? Math.max(g + 0.1, w - 0.12 - 1.5 * t.under) : g; t.y = t.state === LAND && y < t.y ? Math.max(y, t.y - 9 * STEP) : y; }
function fence(t) { t.x = Math.max(BACK, Math.min(300, t.x)); t.z = Math.max(-SIDE, Math.min(SIDE, t.z)); }
function solid(t, high) { for (const q of thingsAt(t.x, t.z)) { if (q.kind === 'weed' || q.kind === 'shell' && q.r < 1.2) continue; if (high && t.y > ground(q.x, q.z) + q.h) continue; const d = away(q, t.x, t.z) - 0.42; if (d < 0) { t.x -= gap.nx * d; t.z -= gap.nz * d; const v = t.vx * gap.nx + t.vz * gap.nz; if (v < 0) { t.vx -= gap.nx * v; t.vz -= gap.nz * v; } } } }
// Thrown: by an egg, a beak, a wave.
export function launch(t, vx, vy, vz, stun) { t.state = AIR; t.vx = vx; t.vy = vy; t.vz = vz; t.y += 0.1; t.dig = 0; t.stun = Math.max(t.stun, stun); }
