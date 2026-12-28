// How a figure seen from behind answers the thumb: it turns before it goes, leans into a run, and the look swings slowly round after it.
const wrap = a => a - 6.2831853 * Math.round(a / 6.2831853);
export const PACE = [
  { walk: 2.1, jog: 5.4, stride: v => Math.max(0.46, 0.5 + 0.205 * v), runAt: 1.55 },
  { walk: 3.6, jog: 7, stride: null, runAt: 1 },
]; // from behind, through its eyes
// st: { yaw, first }; one: the figure; body: the Walker. looked: seconds since the player last moved the look. Returns what to give body.step().
export function gait(dt, want, { st, one, body, looked = 9 }) {
  const P = PACE[+st.first];
  Object.assign(body, { walk: P.walk, jog: P.jog, stride: P.stride });
  if (st.first) {
    body.grip = 9;
    one.yaw = st.yaw;
    return want;
  }
  const m = Math.min(1, Math.hypot(want.x, want.z)),
    v = Math.hypot(body.vx, body.vz);
  if (m < 0.01) {
    body.grip = 5;
    return { x: 0, z: 0, jog: false, yaw: one.yaw };
  }
  const to = st.yaw + Math.atan2(-want.x, -want.z),
    off = wrap(to - one.yaw),
    most = (v < 0.6 ? 6 : v < 3 ? 4.2 : 2.7) * dt;
  one.yaw += Math.max(-most, Math.min(most, off * (1 - Math.exp(-dt * 9))));
  body.grip = want.jog ? 2.4 : v > 3 ? 1.8 : 4.5;
  const round = wrap(one.yaw - st.yaw);
  if (looked > 1.4 && want.z < 0.3 && Math.abs(round) < 2.2) st.yaw += Math.sin(round) * 0.42 * m * dt;
  return { x: 0, z: -m * Math.max(0.12, Math.cos(off)), jog: want.jog, yaw: one.yaw };
}
