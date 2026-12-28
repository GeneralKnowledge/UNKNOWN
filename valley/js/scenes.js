// The views that are measured and looked at after every change to how things are drawn.
export function scenes({ st, body, skies, STOPS, visit, one, camera }) {
  const stop = n => STOPS.find(s => s[0] === n)[1](),
    scene = (name, at, T, sky = 'fair', each) => ({
      name,
      set() {
        skies.set(sky);
        skies.jump();
        const p = at();
        if (!p) visit(null);
        st.T = T;
        visit({ ...p, T });
        this.p = { x: st.x, y: st.y, z: st.z, yaw: st.yaw, pitch: st.pitch };
      },
      each:
        each ??
        function () {
          Object.assign(st, this.p);
          one.yaw = st.yaw;
          body.vx = body.vz = 0;
        },
    });
  return [
    scene('Over the valley', () => stop('The gate'), 0.1),
    scene('In the meadow', () => stop('Under the aqueduct'), 0.16),
    scene('The temple in the tree', () => stop('The temple in the tree'), 0.13),
    scene('Deep in the wood', () => ({ x: st.x, z: st.z, ...stop('The ring in the wood') }), 0.2),
    scene('The great fall', () => stop('The great fall'), 0.14),
    scene('Sunset by the river', () => stop('The bridge'), 0.605),
    scene('Rain', () => stop('Under the aqueduct'), 0.25, 'rain'),
    scene('Mist at sunrise', () => stop('The bridge'), 0.02, 'misty'),
    scene('Night', () => stop('The gate'), 0.8),
  ];
}
