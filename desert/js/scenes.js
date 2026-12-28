// The views that are measured and looked at after every change to how things are drawn.
// Used by the speed test in the pause menu and by base/tools/bench.mjs and look.mjs.
export function scenes({ st, body, weather, shell, stage, update, settle, sample, home }) {
  const at = (x, z, yaw, pitch, T, y) => {
    Object.assign(st, { x, z, yaw, pitch, T, night: null, y: y ?? sample(x, z, T) });
    Object.assign(body, { vx: 0, vz: 0, vy: 0, ground: true, room: 0 });
  };
  const scene = (name, pose, { sky, ahead = 0, each } = {}) => ({
    name,
    set() {
      weather.clear();
      weather.next = 1e9;
      weather.t = 40;
      stage.overcast = 0;
      at(...pose());
      settle();
      if (sky) {
        weather.start(sky, true);
        for (let i = 0; i < ahead * 10; i++) {
          update(0.1);
          at(...pose());
        }
        stage.exposure = stage.U.uExp.value;
        settle();
      }
    },
    each:
      each ??
      (() => {
        const [x, z] = pose();
        st.x = x;
        st.z = z;
      }),
    end() {
      weather.clear();
    },
  });
  const dunes = T => () => [-600, 100, 0.6, 0.06, T];
  return [
    scene('Daytime', dunes(0.2)),
    scene('Sunset', () => [-600, 100, 1.35, 0.06, 0.618]),
    scene('Clear night', () => [-170, 60, -1.35, 0.3, 0.8]),
    scene('Night with aurora', () => [-600, 100, 0.6, 0.35, 0.86], { sky: 'aurora', ahead: 60 }),
    scene('Dust storm', dunes(0.3), { sky: 'wall', ahead: 90 }),
    scene('Distant structures', () => [-600, 300, -0.62, 0.05, 0.12]),
    scene('Inside the temple', () => [20, 4, Math.PI / 2, 0.05, 0.2, home.y + 14]),
    scene('Tornado', dunes(0.25), { sky: 'tornado', ahead: 35 }),
    scene('Jogging', () => [-300, 200, 0.9, 0, 0.3], {
      each: () => {
        st.yaw = 0.9;
        body.step(
          1 / 60,
          { x: 0, z: -1, jog: true },
          {
            ground: { h: (x, z) => sample(x, z, stage.clip.lv[0].T), rock: () => 0 },
            around: () => [],
            onStep() {},
            still: false,
          },
        );
      },
    }),
  ];
}
