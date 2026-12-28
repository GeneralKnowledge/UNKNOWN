// Fighting, and being laid out: who takes what, where one wakes, and what is said about it.
import { FRAG } from 'base/glsl.js';
import { Fight } from 'base/fight.js';
import { most, ERG, ASHLAR, VERDURE, WEALD } from '../lands.js';

const WAKE = {
  [ERG]: 'You wake in the sand.',
  [ASHLAR]: 'You wake in the sand. Whoever it was has lost interest.',
  [VERDURE]: 'You wake in the long grass. Somebody dragged you out here.',
  [WEALD]: 'You wake among the ferns. Somebody has dragged you off the path and left you.',
};

export function beaten(g) {
  const { stage, st, one, sound, crowd, roads, cities, here, folk, villages, craft } = g;
  const fight = new Fight(stage, crowd, st, one, {
    frag: FRAG,
    sound,
    onOut: o =>
      g.shell.blink(() => {
        // whoever did it takes what they want and leaves
        st.T += 0.35 + 0.3 * Math.random();
        const lost = [];
        if (st.sword === 1 && Math.random() < 0.6) {
          st.sword = 0;
          lost.push('sword');
        }
        if (st.wear && Math.random() < 0.4) {
          st.wear = 0;
          lost.push('armour');
        }
        const words = !o?.says && roads.beaten(o);
        for (const p of folk()) p.advance();
        fight.wake();
        const h = villages().reduce(
            (a, b) => (!a || Math.hypot(b.x - st.x, b.z - st.z) < Math.hypot(a.x - st.x, a.z - st.z) ? b : a),
            null,
          ),
          a = h && Math.hypot(h.x - st.x, h.z - st.z) < 110 ? Math.atan2(st.x - h.x, st.z - h.z) : null,
          r = Math.random() * 6.283,
          gate = cities
            .filter(here)
            .map(c => c.outside(st.x, st.z))
            .find(Boolean);
        g.visit(
          gate ??
            (a === null
              ? { x: st.x + Math.sin(r) * 60, z: st.z + Math.cos(r) * 60, yaw: r, pitch: 0 }
              : { x: h.x + Math.sin(a) * 118, z: h.z + Math.cos(a) * 118, yaw: a + Math.PI, pitch: 0 }),
        );
        g.shell.hint(
          o?.says
            ? o.says
            : gate
              ? 'You wake outside the gate, in the dust. Nobody has come to help you up.'
              : words
                ? `You wake where they left you. ${words}`
                : lost.length
                  ? `${WAKE[most(st.x, st.z)].split('.')[0]}. Your ${lost.join(' and ')} ${lost.length > 1 ? 'are' : 'is'} gone.`
                  : o?.world?.kin(o.p) === 'machine'
                    ? 'You wake where you fell. You have been put down neatly, with your hands folded.'
                    : WAKE[most(st.x, st.z)],
          7,
        );
      }),
  });

  fight.onAir = (yaw, hands, more) => craft.chop(yaw, hands, more);
  return { fight };
}
